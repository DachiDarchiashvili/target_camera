package expo.modules.cameranative

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.net.wifi.WifiManager
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import com.facebook.react.HeadlessJsTaskService
import com.facebook.react.bridge.Arguments
import com.facebook.react.jstasks.HeadlessJsTaskConfig

/**
 * Keeps the app watching the target while it is off the screen, under a notification that can stop it.
 *
 * Android freezes a background app, and React Native stops JavaScript timers, unless a foreground
 * service runs with a headless task. The task itself does nothing: JavaScript ends it when watching ends.
 */
class WatchService : HeadlessJsTaskService() {
  private var watching = false
  private var wifiLock: WifiManager.WifiLock? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (intent?.action == ACTION_STOP) {
      end()
      return START_NOT_STICKY
    }
    text = intent?.getStringExtra(EXTRA_TITLE).orEmpty() to intent?.getStringExtra(EXTRA_TEXT).orEmpty()
    ServiceCompat.startForeground(
      this, NOTIFICATION_ID, notification(this), ServiceInfo.FOREGROUND_SERVICE_TYPE_CONNECTED_DEVICE,
    )
    if (!watching) {
      watching = true
      running = true
      keepWifiAwake()
      // Also holds a wake lock, so the processor keeps going with the screen off.
      startTask(HeadlessJsTaskConfig(TASK, Arguments.createMap(), 0, true))
    }
    // Once Android has killed the app there is no session left to go on with.
    return START_NOT_STICKY
  }

  /** The app was swiped away from the recent apps: that ends the session too. */
  override fun onTaskRemoved(rootIntent: Intent?) = end()

  /** Only `unwatch`, the Stop button and a swipe end the service, not a finished task. */
  override fun onHeadlessJsTaskFinish(taskId: Int) = Unit

  override fun onDestroy() {
    running = false
    wifiLock?.let { if (it.isHeld) it.release() }
    super.onDestroy()
  }

  private fun end() {
    onStopped?.invoke()
    stopSelf()
  }

  @Suppress("DEPRECATION")
  private fun keepWifiAwake() {
    val wifi = applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager
    wifiLock = wifi.createWifiLock(WifiManager.WIFI_MODE_FULL_HIGH_PERF, "target-camera-video").apply {
      setReferenceCounted(false)
      acquire()
    }
  }

  companion object {
    private const val TASK = "WatchTarget"
    private const val CHANNEL = "watching"
    private const val NOTIFICATION_ID = 1
    private const val ACTION_STOP = "expo.modules.cameranative.STOP_WATCHING"
    private const val EXTRA_TITLE = "title"
    private const val EXTRA_TEXT = "text"

    @Volatile private var running = false
    private var text = "" to ""

    /** Called on the main thread when the user ends the session from outside the app's screens. */
    var onStopped: (() -> Unit)? = null

    /** Starts watching, or changes the notification while already watching. Starting needs the app on screen. */
    fun show(context: Context, title: String, body: String) {
      if (running) {
        text = title to body
        manager(context).notify(NOTIFICATION_ID, notification(context))
        return
      }
      val intent = Intent(context, WatchService::class.java).putExtra(EXTRA_TITLE, title).putExtra(EXTRA_TEXT, body)
      ContextCompat.startForegroundService(context, intent)
    }

    fun stop(context: Context) {
      context.stopService(Intent(context, WatchService::class.java))
    }

    private fun manager(context: Context) =
      context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

    private fun notification(context: Context): Notification {
      manager(context).createNotificationChannel(
        // Low: always visible, never a sound.
        NotificationChannel(CHANNEL, "Watching the target", NotificationManager.IMPORTANCE_LOW),
      )
      val open = context.packageManager.getLaunchIntentForPackage(context.packageName)?.let {
        PendingIntent.getActivity(context, 0, it, PendingIntent.FLAG_IMMUTABLE)
      }
      val stop = PendingIntent.getService(
        context, 0, Intent(context, WatchService::class.java).setAction(ACTION_STOP), PendingIntent.FLAG_IMMUTABLE,
      )
      return NotificationCompat.Builder(context, CHANNEL)
        .setSmallIcon(R.drawable.camera_native_watching)
        .setContentTitle(text.first)
        .setContentText(text.second)
        .setContentIntent(open)
        .addAction(0, "Stop", stop)
        .setOngoing(true)
        .setOnlyAlertOnce(true)
        .setShowWhen(false)
        .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
        .build()
    }
  }
}
