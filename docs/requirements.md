# Target Camera requirements

Source: [Target Camera Android app requirements](https://claude.ai/artifact/QbtgV6SeSXkGodDQddokKD)
(copied 2026-12-17). Update this file when the source changes.

## Overview

The app is a shooting companion: it shows a live, perspective-corrected view of
the target from an IP camera, numbers each new bullet hole and measures group
size.

The first version covers camera connection, target calibration, hit detection
with manual correction, and grouping. The main user shoots 6.5 Creedmoor at
200–300 m now, and 500–600 m later.

## Camera and connection

The camera is a [Tenda IT7-PCS](https://www.tendacn.com/us/product/specification/IT7-PCS):
2560 × 1440, 1–25 fps, H.264 or H.265, RTSP and ONVIF, 4 mm or 6 mm lens. It is
powered by PoE or 12 V. The app assumes the user's Wi-Fi setup links it to the
phone.

- ONVIF discovery finds the camera on the same local network, so the user need
  not know its IP.
- After login, ONVIF returns the stream address, so no stream path needs typing.
- The app saves the camera's identity, address and login, and can find it again
  if its IP changes.
- Manual entry (IP or stream URL, username, password) is the fallback.
- Test H.264 and H.265 with the smart "+" mode off, which may blur small new
  holes.

### Camera placement

How close the camera sits to the target decides how clear a hole is. Estimates
for a 6.7 mm bullet, using the main stream and the published horizontal field of
view:

| Camera to target | 4 mm lens, pixels per hole | 6 mm lens, pixels per hole |
| --- | --- | --- |
| 1 m | about 10 | about 18 |
| 2 m | about 5 | about 9 |

The app warns after calibration if a hole would be under about 8 pixels wide.

The camera will sit about 1 m from the target. The picture then covers about
165 × 79 cm with a 4 mm lens, or 93 × 49 cm with 6 mm. A taller target may need
the camera turned 90°. The lens is not yet known, and either gives enough detail
at 1 m.

## Initialization and splash screen

The splash screen is one attractive, informative page: an SVG progress
navigation on top, with the steps scrolling up below it as they complete. Popups
appear on the same page.

The user types camera details only if the automatic steps fail:

```mermaid
flowchart TD
    saved["1. Check saved camera<br/>is the stored address reachable?"]
    discover["2. Discover with ONVIF<br/>ask for login if needed"]
    manual["3. Manual entry popup<br/>retries until video arrives"]
    frames["4. Confirm video frames<br/>connected is not enough"]
    setup["5. Shooting setup popup<br/>distance and caliber"]

    saved -->|works: skip ahead| frames
    saved -->|fails| discover
    discover -->|found: skip ahead| frames
    discover -->|fails| manual
    manual -->|details entered| frames
    frames --> setup
```

- Each step shows waiting, working, done or failed, with a plain explanation and
  a retry.
- The setup popup asks for target distance in metres (required).
- Caliber is optional and defaults to 6.5 Creedmoor. The list also allows a
  custom bullet diameter.
- Last used values are prefilled.

## Language

- The app is in English and Georgian. The user chooses on the first run, before the
  splash screen page, and is not asked again.
- **Language** in Options changes it at any time, and the whole app switches at once.
- **Reset setup** keeps the language.
- Units, dates, connection messages and the notification are translated. mrad, MOA,
  caliber names and the data handed to Biallistics are not.
- Adding a language takes one translated file: see [Translating](translating.md).

## Target calibration

Width and height in centimetres are enough for scale, provided the user places
four known points accurately. The blue 5 cm tape mark is therefore not needed
(see [open questions](#open-questions)).

1. The app captures one still frame.
2. The user picks a shape: square, rectangle, circle, or a person silhouette
   (square-cornered or rounded).
3. The user drags the shape over the target and warps it with four handles,
   using a magnifier.
4. The user enters width and height in centimetres.
5. The app shows the corrected target for confirmation, then the user taps
   **Start camera**.

- Square and rectangle: handles go on the four corners.
- Circle: handles go on the top, right, bottom and left edge points. Small marks
  there improve accuracy.
- Person silhouette (two types: all right angles, or round head and shoulders):
  handles go on the four corners of the box around the figure, and the figure's
  outline is drawn inside the box to line it up. The user enters the box's width
  and height.
- Perspective correction does not remove lens curve. Keep the target near the
  centre of the picture, and test accuracy with a measured grid.
- Calibration is saved and can be reused if the camera has not moved.

## Live view and hit detection

The live view shows only the corrected target, with each hit as a numbered red
dot at 50% opacity, and the group results under it.

### Zoom

Wherever the target is shown, it can be pinched (1× to 6×), dragged and double
tapped: on the live view, Sight adjustment, Sessions (the running target and,
opened full screen, a saved picture), Position the camera and the Real size
preview. Match the target is the exception: dragging there moves the handles, and
it has a magnifier. A shared or saved picture always shows the whole target. A
hit detected outside the visible part is announced on the live view.

### Detection

- Each frame is compared with a stable reference image, at about 10 fps (to be
  confirmed by testing).
- Software stabilization aligns every frame to the reference to cancel wind
  shake.
- A change counts as a hole only if it persists for several frames and fits the
  bullet size.
- After a hit is accepted, the reference updates to include it.
- Large changes, such as a person at the target or a sudden light shift, pause
  detection.
- If the camera or target moves too far to correct, the app warns and offers
  realignment.

### Manual correction

- Add, delete, move and reorder hits, including overlapping holes.
- Undo the last action.

### Controls

- **Clear:** for patched or replaced paper. After the user confirms the target
  is ready, the app saves the hits to the session, takes a new reference and
  restarts numbering. Calibration is kept.
- **Recalibrate:** returns to target calibration.
- **Reset setup:** after confirmation, saves the hits as a finished session, keeps
  saved sessions, forgets the camera and its login, distance, caliber and
  calibration, and returns to the start screen.
- **Stream audio:** plays the camera's sound while watching; off by default.
- **Hit effects:** off, visual (the new marker pulses; the default), or visual and
  audio (with a short beep), for detected holes.
- The newest hit is highlighted.

## Groups, sight correction and sessions

Hits group automatically every N shots, in firing order. N defaults to 5 and the
user can change it.

Each group shows shot count, size (widest centre-to-centre distance, in mm) and
MOA. MOA = size in mm ÷ (distance in m × 0.2909).

| Distance | Size of 1 MOA |
| --- | --- |
| 200 m | 58 mm |
| 300 m | 87 mm |
| 500 m | 145 mm |
| 600 m | 175 mm |

Also in the first version:

- **Aim and sight correction:** the user sets the aim point on the Sight adjustment
  screen at any time; a new aim starts a new group. Each group is measured against
  the aim set before it: miss in cm, angular error in mrad and MOA, and clicks up, down,
  left or right for the scope's click value (default 0.1 mrad; presets for other mrad and
  MOA scopes). All inputs and calculations are metric.
- **Sessions:** save the target image with hits, groups, distance, caliber and
  notes, and share it.

## Devices and quality

- Android phones and tablets, portrait only, designed for a phone screen first.
- Android 10 or newer.
- Readable in bright sunlight, with large touch targets.
- The screen stays on during a session.
- Detection goes on when another screen or app is shown or the screen is off, until the user stops
  it, so that Biallistics reads current data.
- Works without internet.
- A lost stream reconnects automatically without losing hits.
- Proposed target: a new hit appears within 2 seconds, not counting camera
  network delay.

## Later features

Not in the first version: ring scoring, voice callouts, rifle and ammunition
comparison, video replay.

## Open questions

- Which lens does the camera have, 4 mm or 6 mm? This does not block design.
- The tape step was dropped. Should it stay as an optional accuracy check?
  (Raised in a comment on the source document.)
