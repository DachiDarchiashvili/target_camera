# Bullet hole detection: design

## Intent
Number each new bullet hole on its own, so the shooter never taps the screen between shots.
Product behaviour is fixed in `docs/requirements.md` (live view and hit detection); this says how it is built.

## Goals
- Find new dark holes on light paper in the straightened target picture, about 10 times a second.
- Ignore wind shake, a person passing, and lighting shifts. Never count the same hole twice.
- All detection logic is plain TypeScript under `src/domain`, unit-tested with generated pictures.

## Non-goals (this round)
- Light holes on dark backing, and splitting overlapping holes (the user adds those by hand).
- Saving camera logins, groups/MOA changes, multi-camera.

## Approaches
1. **JS on JPEG captures** (what `useCapture` does today). Simple, but JPEG encode and file read at 10 fps is too slow and lossy. Rejected.
2. **Everything native (Kotlin).** Fast, but untestable here without the emulator, and the maths would be written twice if iOS ever mattered. Rejected.
3. **Native sends small grey pictures, TypeScript detects.** One new native call `captureGray(warp, width, height)` returns the straightened target as raw 8-bit grey bytes. The detector is pure TS. **Chosen.**

## Design
- **Grid:** the grey picture is sized so a hole of the chosen caliber is about 8 pixels wide (capped to 400 on the long side). Calibration already knows millimetres per pixel.
- **Reference:** the average of the first few steady frames. Holes accepted later are painted into it.
- **Per frame:** (1) estimate a small shift (±3 px search) and a brightness offset against the reference and cancel them; (2) mark pixels darker than the reference by a threshold; (3) group them into blobs; (4) keep blobs whose area and roundness fit the caliber.
- **Persistence:** a blob must show at the same place (within half a hole) for 4 frames in a row before it becomes a hit.
- **Pause:** if more than 15% of pixels changed, or the best shift is at the edge of the search, detection pauses until frames are steady again, and the screen says why.
- **Output:** a hit position in target millimetres, fed to the existing hit log, so manual add/move/delete/undo keep working.
- **Live screen:** uses the detector when the camera is real, and keeps the simulated shots otherwise.

## Constraints
Android only. Works on the 2560×1440 H.265 stream already playing. Thresholds are constants in one config object so they can be tuned.

## Testing
Unit tests on generated pictures: noise only (no hits), one dot, two dots, shifted frame, brightness change, a large moving blob (pause), a dot that vanishes in 2 frames (ignored). Then on the emulator against the real camera with marker dots (about 6–7 mm) on white paper.

## Left to the builder
Exact thresholds (start: 25 grey levels darker, area 0.4–2.5× a hole, circularity above 0.6) and how the native side converts the Y plane through the warp.
