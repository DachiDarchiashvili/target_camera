# Reading the shooting state from Target Camera (for Biallistics)

Target Camera keeps a snapshot of the current shooting state and exposes it through a read-only content provider. Reading it is silent: no app switch, and it works while Target Camera is in the background or closed (you get the last snapshot; check `updatedAt`).

## Access
- URI: `content://com.dachi.targetcamera.state/state` (authority is `<applicationId>.state`).
- One row, one column `json`, holding the snapshot as text.
- Only these callers may read it: `com.dachi.biallistics`, Target Camera itself, and in debuggable builds `com.android.shell` (so `adb shell content query --uri content://com.dachi.targetcamera.state/state` works). Anyone else gets a `SecurityException`. The check is on the caller's package name, not its signing key.
- On Android 11 and later Biallistics must declare the provider in its manifest, or the lookup fails:

```xml
<queries>
  <provider android:authorities="com.dachi.targetcamera.state" />
</queries>
```

Kotlin sketch:

```kotlin
val uri = Uri.parse("content://com.dachi.targetcamera.state/state")
context.contentResolver.query(uri, arrayOf("json"), null, null, null)?.use { c ->
  if (c.moveToFirst()) JSONObject(c.getString(0)) else null
}
```

A `null` cursor means Target Camera is not installed.

## Snapshot (version 1)
All lengths are millimetres. On the target, `x` runs right and `y` runs down from its top-left corner. Offsets from the aim are **right positive, up positive**.

```json
{
  "version": 1,
  "updatedAt": "2026-12-17T13:47:08.050Z",
  "available": true,
  "distanceM": 200,
  "caliber": { "name": "6.5 Creedmoor", "bulletMm": 6.7 },
  "target": { "widthMm": 105, "heightMm": 140 },
  "aim": { "x": 32.75, "y": 68.59 },
  "group": {
    "number": 1, "shotCount": 3, "perGroup": 5, "complete": false,
    "centre": { "x": 30.4, "y": 72.3, "rightMm": -2.3, "upMm": -3.7, "distanceMm": 4.4,
                "mrad": { "right": -0.012, "up": -0.019 }, "moa": { "right": -0.040, "up": -0.064 } },
    "sizeMm": 15.1, "moa": 0.26,
    "shots": [ { "number": 1, "x": 22.9, "y": 72.8, "rightMm": -9.8, "upMm": -4.2, "distanceMm": 10.7,
                 "mrad": { "right": -0.049, "up": -0.021 }, "moa": { "right": -0.169, "up": -0.072 } } ]
  }
}
```

- `available: false` means no session is calibrated yet; no other fields are present.
- `aim` is the aim point in force for the last group (for the next shot if there are no shots yet).
- `group` is the group of the newest shot, complete or not; `null` before the first shot. `shots` lists all of its shots; `number` counts shots across the whole session.
- `sizeMm` and `moa` (group size) are `null` for a one-shot group.
- Angles are the offset divided by the distance. The correction needed at the scope is the opposite of the group centre's offset.
- Changes reach the file about half a second after they happen in Target Camera, also while it works in the background.
- `updatedAt` is when something last changed, not when the camera was last looked at: it stays the same between shots.
