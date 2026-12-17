package expo.modules.cameranative

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.wifi.WifiManager
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.InetAddress
import java.net.SocketTimeoutException

class CameraNativeModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("CameraNative")

    // Runs off the main thread. Returns every reply heard until the time is up.
    AsyncFunction("probeOnvif") { message: String, timeoutMs: Int ->
      probe(message, timeoutMs)
    }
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
