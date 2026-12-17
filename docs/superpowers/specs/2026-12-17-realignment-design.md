# Realignment when the camera or target moves: design

## Intent
Requirements: "If the camera or target moves too far to correct, the app warns and offers
realignment." Detection already pauses on a big change but says only "paused, something moved",
and nothing tells a person at the target from a camera that has been knocked.

## Telling the two apart
A person or a shadow keeps changing from frame to frame. A moved camera or target gives a picture
that is steady but no longer matches the reference. So: while paused, compare each frame with the
one before. If the picture stays steady (fewer than 1% of pixels clearly different) for 10 seconds
(100 frames) and still does not match the reference, the target has moved.

## What the user sees
A banner on the live view, in the style of "Video lost": "The camera or target seems to have moved.
Detection is paused." with three choices:

- **Recalibrate**: opens the calibration screens, as the existing button does.
- **Nothing moved, carry on**: learns a new reference from the current picture. Hits are kept.
  For a person who stood still, a changed light, or a target that was patched.
- Closing the banner is not needed: it disappears when detection resumes.

## Where it lives
- `src/domain/detector.ts`: a `stuck` count and the previous frame while paused; `isMoved(detector)`.
  Plain TypeScript, tested with generated pictures.
- `src/hooks/useDetection.ts`: returns `moved` and `relearn()`.
- `src/app/live.tsx`: the banner.

## Left out
Estimating how far it moved, or re-fitting the calibration automatically. The user redraws the
handles, which is the existing Recalibrate flow.
