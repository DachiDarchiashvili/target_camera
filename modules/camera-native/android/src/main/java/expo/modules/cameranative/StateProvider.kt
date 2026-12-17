package expo.modules.cameranative

import android.content.ContentProvider
import android.content.ContentValues
import android.content.Context
import android.content.pm.ApplicationInfo
import android.database.Cursor
import android.database.MatrixCursor
import android.net.Uri
import java.io.File
import java.io.IOException

/** The latest shooting snapshot, as a file the provider can read even when the JavaScript app is not running. */
object StateStore {
  private const val FILE_NAME = "biallistics-state.json"
  const val EMPTY = """{"version":1,"available":false}"""

  fun write(context: Context, json: String) {
    val target = File(context.filesDir, FILE_NAME)
    val temp = File(context.filesDir, "$FILE_NAME.tmp")
    temp.writeText(json)
    // Replacing the file in one step means a reader never sees half a snapshot.
    if (!temp.renameTo(target)) {
      temp.delete()
      throw IOException("Could not save the shooting state")
    }
  }

  fun read(context: Context): String =
    try {
      File(context.filesDir, FILE_NAME).readText()
    } catch (_: IOException) {
      EMPTY
    }
}

/**
 * Lets Biallistics read the shooting snapshot: one row, one column `json`. Read-only, and only for
 * the callers in [allowedCallers].
 */
class StateProvider : ContentProvider() {
  override fun onCreate() = true

  override fun query(
    uri: Uri,
    projection: Array<String>?,
    selection: String?,
    selectionArgs: Array<String>?,
    sortOrder: String?,
  ): Cursor {
    val context = context ?: throw IllegalStateException("Not attached to an app")
    val caller = callingPackage
    if (caller == null || caller !in allowedCallers(context)) {
      throw SecurityException("$caller may not read the shooting state")
    }
    return MatrixCursor(arrayOf("json")).apply { addRow(arrayOf(StateStore.read(context))) }
  }

  private fun allowedCallers(context: Context): Set<String> {
    val allowed = mutableSetOf(context.packageName, BIALLISTICS)
    // Lets `adb shell content query` test the contract, in debug builds only.
    if (context.applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE != 0) allowed += "com.android.shell"
    return allowed
  }

  override fun getType(uri: Uri) = "vnd.android.cursor.item/vnd.com.dachi.targetcamera.state"
  override fun insert(uri: Uri, values: ContentValues?): Uri? = null
  override fun delete(uri: Uri, selection: String?, selectionArgs: Array<String>?) = 0
  override fun update(uri: Uri, values: ContentValues?, selection: String?, selectionArgs: Array<String>?) = 0

  private companion object {
    const val BIALLISTICS = "com.dachi.biallistics"
  }
}
