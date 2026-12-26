package expo.modules.cameranative

/**
 * A failure the app words itself. JavaScript translates it by `code`; the English message is for logs.
 * Errors from Android, the player or the camera are not of this kind and reach the screen as they are.
 */
class AppError(val code: String, message: String, val seconds: Long? = null) : IllegalStateException(message) {
  companion object {
    /** For everything that is not an AppError. */
    const val RAW = "E_VIDEO"

    fun appNotReady() = AppError("E_VIDEO_APP_NOT_READY", "The app is not ready to play video yet")
    fun notStarted() = AppError("E_VIDEO_NOT_STARTED", "The video did not start")
    fun notPlaying() = AppError("E_VIDEO_NOT_PLAYING", "The video has not started")
    fun unplayable() = AppError("E_VIDEO_UNPLAYABLE", "The video could not be played")
    fun noSize() = AppError("E_VIDEO_NO_SIZE", "The camera did not say how big its picture is")
    fun noVideo() = AppError("E_VIDEO_NO_FRAMES", "No video arrived from the camera")
    fun stalled(seconds: Long) = AppError("E_VIDEO_STALLED", "No picture has arrived for $seconds seconds", seconds)
    fun behind(seconds: Long) = AppError("E_VIDEO_BEHIND", "The video has fallen $seconds seconds behind", seconds)
    fun stopped() = AppError("E_VIDEO_STOPPED", "The video stopped")
    fun noNewPicture() = AppError("E_NO_NEW_PICTURE", "No new picture arrived from the camera")
    fun noPicture() = AppError("E_NO_PICTURE", "No picture")
    fun graySize() = AppError("E_GRAY_SIZE", "The grey picture size is not usable")
    fun targetShape() = AppError("E_TARGET_SHAPE", "The target corners do not make a shape")
  }
}

/** The code JavaScript gets for this failure. */
val Throwable.code: String
  get() = (this as? AppError)?.code ?: AppError.RAW
