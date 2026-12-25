package expo.modules.cameranative

import android.content.Context
import android.media.AudioAttributes
import android.media.SoundPool
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.wifi.WifiManager
import android.os.Handler
import android.os.Looper
import expo.modules.kotlin.Promise
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.InetAddress
import java.net.SocketTimeoutException

class CameraNativeModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("CameraNative")

    // onStreamLost: once when a playing stream stops sending pictures or fails, so the app can reconnect.
    // onWatchStopped: the user ended the session from the notification or the recent apps.
    Events("onStreamLost", "onWatchStopped")

    OnCreate {
      // Loading takes a moment, so the beep is loaded long before the first hit.
      appContext.reactContext?.let { loadBeep(it.applicationContext) }
      WatchService.onStopped = {
        stopStream()
        sendEvent("onWatchStopped")
      }
    }

    // Runs off the main thread. Returns every reply heard until the time is up.
    AsyncFunction("probeOnvif") { message: String, timeoutMs: Int ->
      probe(message, timeoutMs)
    }

    // The player belongs to the main thread, so these run there.
    AsyncFunction("startStream") { url: String, expectedWidth: Int, expectedHeight: Int, promise: Promise ->
      val context = appContext.reactContext
      if (context == null) {
        reject(promise, AppError.appNotReady())
        return@AsyncFunction
      }
      stream?.stop()
      lateinit var next: VideoStream
      next = VideoStream(context.applicationContext, appContext.cacheDirectory, wifiNetwork(context)) { failure ->
        // A stream that was already replaced must not announce its end.
        if (stream === next) {
          sendEvent(
            "onStreamLost",
            mapOf("code" to failure.code, "message" to failure.message, "seconds" to (failure as? AppError)?.seconds),
          )
        }
      }
      stream = next
      next.audioOn = audioOn
      next.start(url, expectedWidth, expectedHeight) { result ->
        result.fold(
          { size -> promise.resolve(mapOf("width" to size.first, "height" to size.second)) },
          { error -> reject(promise, error, AppError.notStarted()) },
        )
      }
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("stopStream") {
      stopStream()
    }.runOnQueue(Queues.MAIN)

    // Kept here too, so that a stream started later is as loud as the last one.
    AsyncFunction("setStreamAudio") { on: Boolean ->
      audioOn = on
      stream?.audioOn = on
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("streamHasAudio") {
      stream?.hasAudio == true
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("playBeep") {
      beeper?.play(beep, 1f, 1f, 1, 0, 1f)
      Unit
    }

    AsyncFunction("captureFrame") { src: List<Double>, dst: List<Double>, outWidth: Int, outHeight: Int, promise: Promise ->
      val current = stream
      if (current == null) {
        reject(promise, AppError.notPlaying())
        return@AsyncFunction
      }
      current.capture(
        src.map { it.toFloat() }.toFloatArray(),
        dst.map { it.toFloat() }.toFloatArray(),
        outWidth,
        outHeight,
      ) { result ->
        result.fold(
          { file ->
            promise.resolve(mapOf("uri" to "file://${file.path}", "width" to file.width, "height" to file.height))
          },
          { error -> reject(promise, error, AppError.noPicture()) },
        )
      }
    }

    // The straightened target as raw 8-bit grey, for finding bullet holes.
    AsyncFunction("captureGray") { src: List<Double>, dst: List<Double>, outWidth: Int, outHeight: Int, promise: Promise ->
      val current = stream
      if (current == null) {
        reject(promise, AppError.notPlaying())
        return@AsyncFunction
      }
      current.captureGray(
        src.map { it.toFloat() }.toFloatArray(),
        dst.map { it.toFloat() }.toFloatArray(),
        outWidth,
        outHeight,
      ) { result ->
        result.fold(
          { bytes -> promise.resolve(bytes) },
          { error -> reject(promise, error, AppError.noPicture()) },
        )
      }
    }

    // Saves the shooting snapshot for the content provider Biallistics reads.
    AsyncFunction("publishState") { json: String ->
      val context = appContext.reactContext ?: throw IllegalStateException("The app is not ready yet")
      StateStore.write(context.applicationContext, json)
    }

    // Keeps the app running off the screen, under a notification with these words.
    AsyncFunction("showWatching") { title: String, text: String, channelName: String, stopLabel: String ->
      val context = appContext.reactContext ?: throw IllegalStateException("The app is not ready yet")
      WatchService.show(context.applicationContext, title, text, channelName, stopLabel)
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("endWatching") {
      appContext.reactContext?.let { WatchService.stop(it.applicationContext) }
    }.runOnQueue(Queues.MAIN)

    // A timer that does not depend on the screen. React Native runs JavaScript timers on the screen's
    // refresh signal, which Samsung stops for apps in the background, even with a foreground service.
    AsyncFunction("wait") { ms: Double, promise: Promise ->
      timers.postDelayed({ promise.resolve(null) }, ms.toLong())
    }

    // Leaves the app without closing its screen, however the app was opened.
    AsyncFunction("moveToBackground") {
      appContext.currentActivity?.moveTaskToBack(true)
    }.runOnQueue(Queues.MAIN)

    OnDestroy {
      timers.removeCallbacksAndMessages(null)
      WatchService.onStopped = null
      appContext.reactContext?.let { WatchService.stop(it.applicationContext) }
      stopStream()
      beeper?.release()
      beeper = null
    }
  }

  /** Rejects with the failure's code and message; `unexplained` speaks for a failure without a message. */
  private fun reject(promise: Promise, error: Throwable, unexplained: AppError? = null) {
    val shown = if (error.message == null && unexplained != null) unexplained else error
    promise.reject(shown.code, shown.message, error)
  }

  private var audioOn = false
  private var beeper: SoundPool? = null
  private var beep = 0

  private fun loadBeep(context: Context) {
    val attributes = AudioAttributes.Builder()
      .setUsage(AudioAttributes.USAGE_MEDIA)
      .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
      .build()
    val pool = SoundPool.Builder().setMaxStreams(1).setAudioAttributes(attributes).build()
    beep = pool.load(context, R.raw.hit_beep, 1)
    beeper = pool
  }

  private val timers = Handler(Looper.getMainLooper())

  @Volatile private var stream: VideoStream? = null

  private fun stopStream() {
    stream?.stop()
    stream = null
  }

  private fun probe(message: String, timeoutMs: Int): List<String> {
    val context = appContext.reactContext
      ?: throw IllegalStateException("The app is not ready to search yet")
    val wifi = context.applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager

    // Without the lock many phones drop multicast replies to save power.
    val lock = wifi.createMulticastLock("target-camera-onvif")
    lock.setReferenceCounted(false)
    lock.acquire()
    try {
      val replies = mutableListOf<String>()
      DatagramSocket().use { socket ->
        // Stay on Wi-Fi even when mobile data is on, since the camera is on the local network.
        wifiNetwork(context)?.bindSocket(socket)
        socket.soTimeout = POLL_MS

        val bytes = message.toByteArray(Charsets.UTF_8)
        val group = InetAddress.getByName(ONVIF_GROUP)
        val buffer = ByteArray(MAX_REPLY_BYTES)
        val start = System.currentTimeMillis()
        val deadline = start + timeoutMs
        // UDP loses packets, so ask again twice.
        val sendAt = longArrayOf(0, timeoutMs / 3L, 2 * timeoutMs / 3L)
        var sent = 0

        while (System.currentTimeMillis() < deadline) {
          if (sent < sendAt.size && System.currentTimeMillis() - start >= sendAt[sent]) {
            socket.send(DatagramPacket(bytes, bytes.size, group, ONVIF_PORT))
            sent++
          }
          try {
            val packet = DatagramPacket(buffer, buffer.size)
            socket.receive(packet)
            replies.add(String(packet.data, 0, packet.length, Charsets.UTF_8))
          } catch (_: SocketTimeoutException) {
            // Nothing arrived in this slice; keep waiting.
          }
        }
      }
      return replies
    } finally {
      if (lock.isHeld) lock.release()
    }
  }

  @Suppress("DEPRECATION")
  private fun wifiNetwork(context: Context): Network? {
    val connectivity = context.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
    return connectivity.allNetworks.firstOrNull { network ->
      connectivity.getNetworkCapabilities(network)?.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) == true
    }
  }

  private companion object {
    const val ONVIF_GROUP = "239.255.255.250"
    const val ONVIF_PORT = 3702
    const val POLL_MS = 250
    const val MAX_REPLY_BYTES = 65535
  }
}
