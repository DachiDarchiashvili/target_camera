package expo.modules.cameranative

import android.content.Context
import android.graphics.Bitmap
import android.graphics.ImageFormat
import android.graphics.Matrix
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
import androidx.media3.exoplayer.ExoPlaybackException
import androidx.media3.exoplayer.DefaultRenderersFactory
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.mediacodec.MediaCodecSelector
import androidx.media3.exoplayer.rtsp.RtspMediaSource
import java.io.File
import java.io.FileOutputStream
import java.io.OutputStream
import java.nio.ByteBuffer

/** One playing RTSP stream, and the ability to save its next picture as a JPEG file. */
@OptIn(UnstableApi::class)
class VideoStream(
  private val context: Context,
  cacheRoot: File,
  private val network: Network?,
  /** Called once on the main thread when a stream that was playing stops sending pictures or fails. */
  private val onLost: (Throwable) -> Unit = {},
) {
  // Frames live in their own folder so they can be cleaned up without touching anything else.
  private val cacheDir = File(cacheRoot, "camera-frames").apply {
    mkdirs()
    listFiles()?.forEach { it.delete() }
  }
  private val main = Handler(Looper.getMainLooper())
  private val worker = HandlerThread("camera-frames").apply { start() }
  private val workerHandler = Handler(worker.looper)

  private var player: ExoPlayer? = null
  private var reader: ImageReader? = null
  private var onStarted: ((Result<Pair<Int, Int>>) -> Unit)? = null
  @Volatile private var started = false
  private var released = false
  private var lost = false
  @Volatile private var lastFrameAt = 0L
  // How old the picture on screen is, as the clock minus the frame's own time. Only its growth means anything.
  @Volatile private var leastAge = Long.MAX_VALUE
  @Volatile private var age = 0L
  private var width = 0
  private var height = 0
  private var audioFailed = false

  /** Whether the stream carries sound that can be played. Known once it plays. Main thread only. */
  var hasAudio = false
    private set

  /** Whether the stream's sound is heard. Main thread only. */
  var audioOn = false
    set(value) {
      field = value
      player?.volume = volumeFor(value)
    }

  private fun volumeFor(on: Boolean) = if (on) 1f else 0f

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

  // The rest belongs to the frame thread, which also closes the reader: nothing can be asked of, or
  // read from, a stream that has ended.
  private val saved = ArrayDeque<File>()

  // Every screen that wants a picture waits here, and the next picture answers all of them.
  private val pending = mutableListOf<Request>()
  private val grayPending = mutableListOf<GrayRequest>()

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
    // The sound track is always selected, since RTSP picks its tracks only once; off means silent.
    // No audio focus is asked for, so other apps keep playing.
    exo.volume = volumeFor(audioOn)
    exo.addListener(object : Player.Listener {
      override fun onTracksChanged(tracks: Tracks) {
        hasAudio = !audioFailed && tracks.groups.any { it.type == C.TRACK_TYPE_AUDIO && it.isSupported }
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
          fail(AppError.noSize())
          return
        }
        attachReader()
      }

      override fun onPlayerError(error: PlaybackException) {
        if (!audioFailed && isFromAudio(exo, error)) {
          playWithoutAudio(exo)
          return
        }
        val message = error.message
        val failure = if (message == null) AppError.unplayable() else IllegalStateException(message)
        if (started) lose(failure) else fail(failure)
      }
    })
    exo.setMediaSource(factory.createMediaSource(MediaItem.fromUri(url)))
    exo.playWhenReady = true
    exo.prepare()
    // Give up when no picture has arrived in time.
    main.postDelayed({ if (!started) fail(AppError.noVideo()) }, FIRST_FRAME_MS)
  }

  private fun isFromAudio(exo: ExoPlayer, error: PlaybackException): Boolean =
    error is ExoPlaybackException &&
      error.type == ExoPlaybackException.TYPE_RENDERER &&
      exo.getRendererType(error.rendererIndex) == C.TRACK_TYPE_AUDIO

  /** The picture matters more than the sound: starts the same stream again with the sound track left out. */
  private fun playWithoutAudio(exo: ExoPlayer) {
    audioFailed = true
    hasAudio = false
    exo.trackSelectionParameters =
      exo.trackSelectionParameters.buildUpon().setTrackTypeDisabled(C.TRACK_TYPE_AUDIO, true).build()
    // The stream starts over, and its frame times with it.
    leastAge = Long.MAX_VALUE
    exo.prepare()
  }

  private fun attachReader() {
    val imageReader = ImageReader.newInstance(width, height, ImageFormat.YUV_420_888, 3)
    reader = imageReader
    imageReader.setOnImageAvailableListener({ r -> onImage(r) }, workerHandler)
    player?.setVideoFrameMetadataListener { presentationUs, _, _, _ -> onFrameTime(presentationUs) }
    player?.setVideoSurface(imageReader.surface)
  }

  /** Runs on the player's own thread, once for each frame it shows. */
  private fun onFrameTime(presentationUs: Long) {
    val now = android.os.SystemClock.elapsedRealtime() - presentationUs / 1000
    if (now < leastAge) leastAge = now
    age = now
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
        grayPending.clear()
        for (request in waitingGray) request.done(runCatching { toGray(image, request) })
      }
      if (pending.isEmpty()) return
      val waiting = pending.toList()
      pending.clear()
      for (request in waiting) request.done(runCatching { save(image, request) })
    } finally {
      image.close()
    }
  }

  /** Asks for the next picture. [done] runs on the frame thread. */
  fun capture(src: FloatArray, dst: FloatArray, outWidth: Int, outHeight: Int, done: (Result<CapturedFile>) -> Unit) {
    if (!started) {
      done(Result.failure(AppError.notPlaying()))
      return
    }
    ask(pending, Request(src, dst, outWidth, outHeight, done), done)
  }

  /** Puts a request in line for the next picture. Its caller always gets an answer. */
  private fun <R, T> ask(line: MutableList<R>, request: R, done: (Result<T>) -> Unit) {
    val asked = workerHandler.post {
      line.add(request)
      // A stalled stream must not leave the caller waiting forever.
      workerHandler.postDelayed({
        if (line.remove(request)) done(Result.failure(AppError.noNewPicture()))
      }, CAPTURE_MS)
    }
    if (!asked) done(Result.failure(AppError.stopped()))
  }

  /** Asks for the next picture as raw grey bytes. [done] runs on the frame thread. */
  fun captureGray(src: FloatArray, dst: FloatArray, outWidth: Int, outHeight: Int, done: (Result<ByteArray>) -> Unit) {
    if (!started) {
      done(Result.failure(AppError.notPlaying()))
      return
    }
    if (outWidth <= 0 || outHeight <= 0 || outWidth * outHeight > MAX_GRAY_PIXELS) {
      done(Result.failure(AppError.graySize()))
      return
    }
    ask(grayPending, GrayRequest(src, dst, outWidth, outHeight, done), done)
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
    val m = backTo(src, dst)
    val plane = image.planes[0]
    val luma = bytesOf(plane.buffer)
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
            sum += luma[py * stride + px].toInt() and 0xFF
          }
        }
        out[oy * ow + ox] = (sum / (steps * steps)).toByte()
      }
    }
    return out
  }

  private fun save(image: Image, request: Request): CapturedFile {
    val file = File.createTempFile("frame", ".jpg", cacheDir)
    saved.addLast(file)
    // Only the newest few pictures are kept; the screens show the latest one.
    while (saved.size > KEEP_FILES) saved.removeFirst().delete()

    if (request.src.size != 8 || request.dst.size != 8 || request.outWidth <= 0 || request.outHeight <= 0) {
      FileOutputStream(file).use { writeWhole(image, it) }
      return CapturedFile(file.absolutePath, image.width, image.height)
    }
    val flat = straighten(image, request)
    FileOutputStream(file).use { flat.compress(Bitmap.CompressFormat.JPEG, JPEG_QUALITY, it) }
    flat.recycle()
    return CapturedFile(file.absolutePath, request.outWidth, request.outHeight)
  }

  /** The target cut out of the picture in colour, its corners moved to the corners of the output. */
  private fun straighten(image: Image, request: Request): Bitmap {
    val w = image.width
    val h = image.height
    val ow = request.outWidth
    val oh = request.outHeight
    val m = backTo(request.src, request.dst)
    val (yPlane, uPlane, vPlane) = image.planes
    val luma = bytesOf(yPlane.buffer)
    val u = bytesOf(uPlane.buffer)
    val v = bytesOf(vPlane.buffer)
    val stride = yPlane.rowStride
    val pixels = IntArray(ow * oh)
    for (oy in 0 until oh) {
      val y = oy + 0.5f
      for (ox in 0 until ow) {
        val x = ox + 0.5f
        val d = m[6] * x + m[7] * y + m[8]
        // Brightness is blended from the four nearest pixels, whose centres are half a pixel in.
        val sx = ((m[0] * x + m[1] * y + m[2]) / d - 0.5f).coerceIn(0f, w - 1.001f)
        val sy = ((m[3] * x + m[4] * y + m[5]) / d - 0.5f).coerceIn(0f, h - 1.001f)
        val px = sx.toInt()
        val py = sy.toInt()
        val fx = sx - px
        val fy = sy - py
        val at = py * stride + px
        val top = (luma[at].toInt() and 0xFF) * (1 - fx) + (luma[at + 1].toInt() and 0xFF) * fx
        val bottom = (luma[at + stride].toInt() and 0xFF) * (1 - fx) + (luma[at + stride + 1].toInt() and 0xFF) * fx
        val light = top * (1 - fy) + bottom * fy
        // Colour comes at half size, so the nearest value is enough.
        val cb = (u[(py / 2) * uPlane.rowStride + (px / 2) * uPlane.pixelStride].toInt() and 0xFF) - 128
        val cr = (v[(py / 2) * vPlane.rowStride + (px / 2) * vPlane.pixelStride].toInt() and 0xFF) - 128
        val r = (light + 1.402f * cr).toInt().coerceIn(0, 255)
        val g = (light - 0.344f * cb - 0.714f * cr).toInt().coerceIn(0, 255)
        val b = (light + 1.772f * cb).toInt().coerceIn(0, 255)
        pixels[oy * ow + ox] = (0xFF shl 24) or (r shl 16) or (g shl 8) or b
      }
    }
    return Bitmap.createBitmap(pixels, ow, oh, Bitmap.Config.ARGB_8888)
  }

  /** A plane's bytes in an array, which is much quicker to read one by one than the camera's buffer. */
  private fun bytesOf(buffer: ByteBuffer): ByteArray =
    buffer.duplicate().run { rewind(); ByteArray(remaining()).also { get(it) } }

  /** The 3x3 matrix that maps a point of the flat output (`dst`) back to the camera picture (`src`). */
  private fun backTo(src: FloatArray, dst: FloatArray): FloatArray {
    val matrix = Matrix()
    if (!matrix.setPolyToPoly(dst, 0, src, 0, 4)) throw AppError.targetShape()
    return FloatArray(9).also { matrix.getValues(it) }
  }

  /** Writes the whole camera picture as a JPEG. */
  private fun writeWhole(image: Image, out: OutputStream) {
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
    YuvImage(nv21, ImageFormat.NV21, w, h, null).compressToJpeg(Rect(0, 0, w, h), JPEG_QUALITY, out)
  }

  /** Reports a stream that was playing and no longer is. Runs on the main thread, at most once. */
  private fun lose(failure: Throwable) {
    if (released || lost) return
    lost = true
    onLost(failure)
  }

  /**
   * Raises the alarm when pictures stop arriving without the player noticing, as when Wi-Fi drops,
   * or when they keep coming but are old: after a hiccup the player does not catch up by itself,
   * and a shooter would be looking at the past.
   */
  private fun watchForStall() {
    if (released || lost) return
    if (android.os.SystemClock.elapsedRealtime() - lastFrameAt > STALL_MS) {
      lose(AppError.stalled(STALL_MS / 1000))
      return
    }
    val behind = if (leastAge == Long.MAX_VALUE) 0 else age - leastAge
    if (behind > BEHIND_MS) {
      lose(AppError.behind(behind / 1000))
      return
    }
    main.postDelayed({ watchForStall() }, STALL_CHECK_MS)
  }

  private fun fail(failure: Throwable) {
    val callback = onStarted
    onStarted = null
    if (callback != null) main.post { callback(Result.failure(failure)) }
  }

  /** Stops playback and frees everything. Everyone still waiting is told. Call on the main thread. */
  fun stop() {
    if (released) return
    released = true
    main.removeCallbacksAndMessages(null)
    onStarted?.invoke(Result.failure(AppError.stopped()))
    onStarted = null
    player?.release()
    player = null
    val ending = reader
    reader = null
    workerHandler.post {
      ending?.close()
      pending.forEach { it.done(Result.failure(AppError.stopped())) }
      pending.clear()
      grayPending.forEach { it.done(Result.failure(AppError.stopped())) }
      grayPending.clear()
      // Not the whole folder: a stream that replaces this one is already saving there.
      saved.forEach { it.delete() }
    }
    worker.quitSafely()
  }

  private companion object {
    const val FIRST_FRAME_MS = 15000L
    const val CAPTURE_MS = 4000L
    const val STALL_MS = 5000L
    const val STALL_CHECK_MS = 1000L
    const val BEHIND_MS = 5000L
    const val KEEP_FILES = 3
    const val MAX_GRAY_PIXELS = 400 * 400
    const val JPEG_QUALITY = 92
  }
}
