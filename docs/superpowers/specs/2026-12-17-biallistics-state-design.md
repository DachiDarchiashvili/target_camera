# Sharing the shooting state with Biallistics: design

## Intent
Biallistics (`com.dachi.biallistics`, a separate app on the same phone) asks Target Camera for the current shooting state and gets it silently, with no app switch: the aim point, the last group's shots, and for every shot and the group its distance from the aim.

## Goals
- Read-only, silent, works while Target Camera is in the background or closed (it answers with the last snapshot and says when it was taken).
- Only Biallistics can read it.
- All values metric, plus angular error (mrad and MOA) so Biallistics can compare with its own solutions.

## Non-goals
Writing back to Target Camera, a Biallistics-side client (separate repo, not touched), push notifications when a shot lands, history of older groups.

## Approaches
1. **Activity result** (Biallistics opens Target Camera, which returns the data). Needs an app switch. Rejected: the user wants silent reads.
2. **Bound service.** Works, but needs more plumbing than a read-only snapshot deserves.
3. **Content provider over a snapshot file. Chosen.** The app writes the snapshot whenever its state changes; the provider reads the file, so it also answers when the JavaScript app is not running.

## Design
- **Authority and URI:** `<applicationId>.state`, i.e. `content://com.dachi.targetcamera.state/state`. One row, one column `json` (a string).
- **Who may read:** the provider checks the caller's package with `Binder.getCallingUid()`. Allowed: `com.dachi.biallistics` and the app itself. In a debuggable build `com.android.shell` is also allowed so the contract can be tested with `adb shell content query`. Others get a `SecurityException`. (Package check, not signature, because dev and EAS builds are signed with different keys.)
- **Snapshot (version 1):** built by a pure function `handoffSnapshot(...)` from the app state.
  - `version`, `updatedAt` (ISO time), `available` (false until a setup and calibration exist)
  - `distanceM`, `caliber: { name, bulletMm }`, `target: { widthMm, heightMm }`
  - `aim: { x, y }` in mm from the target's top-left (x right, y down), the aim in force for the last group, or for the next shot if there are no shots yet
  - `group`: null with no shots, else `{ number, shotCount, perGroup, complete, centre, sizeMm, moa, shots[] }`
  - `centre` and each shot carry `x, y` (mm, top-left origin) and offsets from the aim: `rightMm`, `upMm` (right and up positive), `distanceMm`, `mrad: { right, up }`, `moa: { right, up }`. Each shot also has `number` (overall shot number).
  - The last group is the group of the newest shot, complete or not.
- **Publishing:** a native `publishState(json)` writes `filesDir/biallistics-state.json` atomically. The app calls it, debounced by 500 ms, when the snapshot text changes.

## Testing
Unit tests for the snapshot (signs, partial group, no shots, not calibrated, aim choice). On the emulator, `adb shell content query` against the debug build returns the JSON.
