package expo.modules.cameranative

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.ImageFormat
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.Rect
import android.graphics.YuvImage
import android.media.Image
import android.media.ImageReader
import android.net.Network
import android.os.Handler
import android.os.HandlerThread
import android.os.Looper
import androidx.annotation.OptIn
import androidx.media3.common.MediaItem
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.Tracks
import androidx.media3.common.C
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.DefaultRenderersFactory
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.mediacodec.MediaCodecSelector
import androidx.media3.exoplayer.rtsp.RtspMediaSource
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileOutputStream

/** One playing RTSP stream, and the ability to save its next picture as a JPEG file. */
@OptIn(UnstableApi::class)
class VideoStream(
  private val context: Context,
  cacheRoot: File,
  private val network: Network?,
  /** Called once on the main thread when a stream that was playing stops sending pictures or fails. */
  private val onLost: (String) -> Unit = {},
) {
  // Frames live in their own folder so they can be cleaned up without touching anything else.
  private val cacheDir = File(cacheRoot, "camera-frames").apply {
    mkdirs()
    listFiles()?.forEach { it.delete() }
  }
  private val saved = ArrayDeque<File>()
  private val main = Handler(Looper.getMainLooper())
  private val worker = HandlerThread("camera-frames").apply { start() }
  private val workerHandler = Handler(worker.looper)

  private var player: ExoPlayer? = null
  private var reader: ImageReader? = null
  private var onStarted: ((Result<Pair<Int, Int>>) -> Unit)? = null
  private var started = false
  private var released = false
  private var lost = false
  @Volatile private var lastFrameAt = 0L
  private var width = 0
  private var height = 0

  private class Request(
    val src: FloatArray,
    val dst: FloatArray,
    val outWidth: Int,
    val outHeight: Int,
    val done: (Result<CapturedFile>) -> Unit,
  )

  /** A request for the straightened target as raw 8-bit grey, row by row. */
  class GrayRequest(
    val src: FloatArray,
    val dst: FloatArray,
    val outWidth: Int,
    val outHeight: Int,
    val done: (Result<ByteArray>) -> Unit,
  )

  data class CapturedFile(val path: String, val width: Int, val height: Int)

  // Every screen that wants a picture waits here, and the next picture answers all of them.
  private val pending = java.util.concurrent.CopyOnWriteArrayList<Request>()
  private val grayPending = java.util.concurrent.CopyOnWriteArrayList<GrayRequest>()

  /** Must be called on the main thread. [done] runs once, on the main thread. */
  fun start(url: String, expectedWidth: Int, expectedHeight: Int, done: (Result<Pair<Int, Int>>) -> Unit) {
    onStarted = done
    width = expectedWidth
    height = expectedHeight

    val factory = RtspMediaSource.Factory()
      // TCP carries the video through routers and Wi-Fi power saving better than UDP.
      .setForceUseRtpTcp(true)
      .setTimeoutMs(8000)
    network?.let { factory.setSocketFactory(it.socketFactory) }

    // Pictures are read by the CPU, so the decoder must write buffers the CPU can map. Some phones' hardware
    // decoders (a Galaxy S24, for one) do not, and reading them aborts the whole app. Software decoders
    // always do, so they go first. The emulator's own decoder ("goldfish") fails on real camera streams, so it goes last.
    val selector = MediaCodecSelector { mime, secure, tunneling ->
      MediaCodecSelector.DEFAULT.getDecoderInfos(mime, secure, tunneling).sortedBy {
        when {
          it.name.startsWith("c2.goldfish") -> 2
          it.name.startsWith("c2.android.") || it.name.startsWith("OMX.google.") -> 0
          else -> 1
        }
      }
    }
    val exo = ExoPlayer.Builder(context, DefaultRenderersFactory(context).setMediaCodecSelector(selector)).build()
    player = exo
    exo.addListener(object : Player.Listener {
      override fun onTracksChanged(tracks: Tracks) {
        if (reader != null) return
        val format = tracks.groups
          .filter { it.type == C.TRACK_TYPE_VIDEO && it.length > 0 }
          .map { it.getTrackFormat(0) }
          .firstOrNull()
        if (format != null && format.width > 0 && format.height > 0) {
          width = format.width
          height = format.height
        }
        if (width <= 0 || height <= 0) {
          fail("The camera did not say how big its picture is")
          return
        }
        attachReader()
      }

      override fun onPlayerError(error: PlaybackException) {
        val message = error.message ?: "The video could not be played"
        if (started) lose(message) else fail(message)
      }
    })
    exo.setMediaSource(factory.createMediaSource(MediaItem.fromUri(url)))
    exo.playWhenReady = true
    exo.prepare()
    // Give up when no picture has arrived in time.
    main.postDelayed({ if (!started) fail("No video arrived from the camera") }, FIRST_FRAME_MS)
  }

  private fun attachReader() {
    val imageReader = ImageReader.newInstance(width, height, ImageFormat.YUV_420_888, 3)
    reader = imageReader
    imageReader.setOnImageAvailableListener({ r -> onImage(r) }, workerHandler)
    player?.setVideoSurface(imageReader.surface)
  }

  private fun onImage(r: ImageReader) {
    val image = try { r.acquireLatestImage() } catch (_: IllegalStateException) { null } ?: return
    try {
      lastFrameAt = android.os.SystemClock.elapsedRealtime()
      if (!started) {
        started = true
        main.post { watchForStall() }
        val size = Pair(image.width, image.height)
        main.post { onStarted?.invoke(Result.success(size)); onStarted = null }
      }
      if (grayPending.isNotEmpty()) {
        val waitingGray = grayPending.toList()
        grayPending.removeAll(waitingGray)
        for (request in waitingGray) request.done(runCatching { toGray(image, request) })
      }
      if (pending.isEmpty()) return
      val waiting = pending.toList()
      pending.removeAll(waiting)
      // One JPEG serves everyone; each request then cuts its own picture out of it.
      val jpeg = runCatching { toJpeg(image) }
      for (request in waiting) {
        request.done(jpeg.mapCatching { save(it, image.width, image.height, request) })
      }
    } finally {
      image.close()
    }
  }

  /** Asks for the next picture. [done] runs on the frame thread. */
  fun capture(src: FloatArray, dst: FloatArray, outWidth: Int, outHeight: Int, done: (Result<CapturedFile>) -> Unit) {
    if (!started) {
      done(Result.failure(IllegalStateException("The video has not started")))
      return
    }
    val request = Request(src, dst, outWidth, outHeight, done)
    pending.add(request)
    // A stalled stream must not leave the caller waiting forever.
    workerHandler.postDelayed({
      if (pending.remove(request)) {
        request.done(Result.failure(IllegalStateException("No new picture arrived from the camera")))
      }
    }, CAPTURE_MS)
  }

  /** Asks for the next picture as raw grey bytes. [done] runs on the frame thread. */
  fun captureGray(src: FloatArray, dst: FloatArray, outWidth: Int, outHeight: Int, done: (Result<ByteArray>) -> Unit) {
    if (!started) {
      done(Result.failure(IllegalStateException("The video has not started")))
      return
    }
    if (outWidth <= 0 || outHeight <= 0 || outWidth * outHeight > MAX_GRAY_PIXELS) {
      done(Result.failure(IllegalArgumentException("The grey picture size is not usable")))
      return
    }
    val request = GrayRequest(src, dst, outWidth, outHeight, done)
    grayPending.add(request)
    workerHandler.postDelayed({
      if (grayPending.remove(request)) {
        request.done(Result.failure(IllegalStateException("No new picture arrived from the camera")))
      }
    }, CAPTURE_MS)
  }

  /**
   * The target as grey bytes. Each output pixel averages a 3x3 grid of samples from the luma plane,
   * so a big target squeezed into a small grid does not alias. With no warp the whole frame is used.
   */
  private fun toGray(image: Image, r: GrayRequest): ByteArray {
    val w = image.width
    val h = image.height
    val ow = r.outWidth
    val oh = r.outHeight
    val warp = r.src.size == 8 && r.dst.size == 8
    val src = if (warp) r.src else floatArrayOf(0f, 0f, w.toFloat(), 0f, w.toFloat(), h.toFloat(), 0f, h.toFloat())
    val dst = if (warp) r.dst else floatArrayOf(0f, 0f, ow.toFloat(), 0f, ow.toFloat(), oh.toFloat(), 0f, oh.toFloat())
    // Maps a point of the flat output back to the camera picture.
    val matrix = Matrix()
    if (!matrix.setPolyToPoly(dst, 0, src, 0, 4)) throw IllegalArgumentException("The target corners do not make a shape")
    val m = FloatArray(9)
    matrix.getValues(m)
    val plane = image.planes[0]
    val buffer = plane.buffer
    val stride = plane.rowStride
    val out = ByteArray(ow * oh)
    val steps = 3
    for (oy in 0 until oh) {
      for (ox in 0 until ow) {
        var sum = 0
        for (sy in 0 until steps) {
          for (sx in 0 until steps) {
            val x = ox + (sx + 0.5f) / steps
            val y = oy + (sy + 0.5f) / steps
            val d = m[6] * x + m[7] * y + m[8]
            val px = ((m[0] * x + m[1] * y + m[2]) / d).toInt().coerceIn(0, w - 1)
            val py = ((m[3] * x + m[4] * y + m[5]) / d).toInt().coerceIn(0, h - 1)
            sum += buffer.get(py * stride + px).toInt() and 0xFF
          }
        }
        out[oy * ow + ox] = (sum / (steps * steps)).toByte()
      }
    }
    return out
  }

  private fun save(jpeg: ByteArray, imageWidth: Int, imageHeight: Int, request: Request): CapturedFile {
    val file = File.createTempFile("frame", ".jpg", cacheDir)
    try {
      return write(file, jpeg, imageWidth, imageHeight, request)
    } catch (e: Exception) {
      file.delete()
      throw e
    } finally {
      // Only the newest few pictures are kept; the screens show the latest one.
      synchronized(saved) {
        saved.addLast(file)
        while (saved.size > KEEP_FILES) saved.removeFirst().delete()
      }
    }
  }

  private fun write(file: File, jpeg: ByteArray, imageWidth: Int, imageHeight: Int, request: Request): CapturedFile {
    if (request.src.size != 8 || request.dst.size != 8 || request.outWidth <= 0) {
      FileOutputStream(file).use { it.write(jpeg) }
      return CapturedFile(file.absolutePath, imageWidth, imageHeight)
    }
    val source = BitmapFactory.decodeByteArray(jpeg, 0, jpeg.size)
    val out = Bitmap.createBitmap(request.outWidth, request.outHeight, Bitmap.Config.ARGB_8888)
    val matrix = Matrix()
    // Corners of the target in the picture go to the corners of the flat output.
    matrix.setPolyToPoly(request.src, 0, request.dst, 0, 4)
    Canvas(out).drawBitmap(source, matrix, Paint(Paint.FILTER_BITMAP_FLAG))
    source.recycle()
    FileOutputStream(file).use { out.compress(Bitmap.CompressFormat.JPEG, 92, it) }
    out.recycle()
    return CapturedFile(file.absolutePath, request.outWidth, request.outHeight)
  }

  private fun toJpeg(image: Image): ByteArray {
    val w = image.width
    val h = image.height
    val nv21 = ByteArray(w * h * 3 / 2)
    val (y, u, v) = image.planes
    // Luma, one row at a time because rows can be padded.
    var pos = 0
    for (row in 0 until h) {
      y.buffer.position(row * y.rowStride)
      y.buffer.get(nv21, pos, w)
      pos += w
    }
    // Chroma: NV21 wants V then U, interleaved, half size in both directions.
    for (row in 0 until h / 2) {
      for (col in 0 until w / 2) {
        nv21[pos++] = v.buffer.get(row * v.rowStride + col * v.pixelStride)
        nv21[pos++] = u.buffer.get(row * u.rowStride + col * u.pixelStride)
      }
    }
    val out = ByteArrayOutputStream()
    YuvImage(nv21, ImageFormat.NV21, w, h, null).compressToJpeg(Rect(0, 0, w, h), 92, out)
    return out.toByteArray()
  }

  /** Reports a stream that was playing and no longer is. Runs on the main thread, at most once. */
  private fun lose(message: String) {
    if (released || lost) return
    lost = true
    onLost(message)
  }

  /** Raises the alarm when pictures stop arriving without the player noticing, as when Wi-Fi drops. */
  private fun watchForStall() {
    if (released || lost) return
    if (android.os.SystemClock.elapsedRealtime() - lastFrameAt > STALL_MS) {
      lose("No picture has arrived for ${STALL_MS / 1000} seconds")
      return
    }
    main.postDelayed({ watchForStall() }, STALL_CHECK_MS)
  }

  private fun fail(message: String) {
    val callback = onStarted
    onStarted = null
    if (callback != null) main.post { callback(Result.failure(IllegalStateException(message))) }
  }

  /** Stops playback and frees everything. Call on the main thread. */
  fun stop() {
    released = true
    main.removeCallbacksAndMessages(null)
    player?.release()
    player = null
    reader?.close()
    reader = null
    pending.toList().forEach { it.done(Result.failure(IllegalStateException("The video stopped"))) }
    pending.clear()
    grayPending.toList().forEach { it.done(Result.failure(IllegalStateException("The video stopped"))) }
    grayPending.clear()
    worker.quitSafely()
    cacheDir.listFiles()?.forEach { it.delete() }
  }

  private companion object {
    const val FIRST_FRAME_MS = 15000L
    const val CAPTURE_MS = 4000L
    const val STALL_MS = 5000L
    const val STALL_CHECK_MS = 1000L
    const val KEEP_FILES = 3
    const val MAX_GRAY_PIXELS = 400 * 400
  }
}
