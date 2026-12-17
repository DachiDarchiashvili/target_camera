# App screens with a simulated camera

## Intent

Build all eight screens of the
[Target Camera design](https://claude.ai/artifact/4XyDgcuJci8D9BRirhA1iD) so the
whole flow can be tried on an Android phone before any camera code exists.
Product behaviour comes from [requirements](../../requirements.md). The design
gives the layout, colours and wording. Where they differ, see
[Gaps in the design](#gaps-in-the-design).

## Goals

- The full flow works by touch: connect, set up, calibrate, shoot, sight
  correction, sessions.
- Perspective correction, grouping, MOA, sight clicks and hit editing are real,
  tested code that the camera version keeps.
- The camera and hit detection can be replaced without rewriting screens.

## Non-goals

- No ONVIF, RTSP, video or hit detection.
- Nothing is saved across app restarts: camera, calibration, last used setup and
  sessions live in memory.
- No image sharing yet. The share button is shown disabled, marked as coming
  later.
- No stabilization, realignment or paused-detection states. The design has no
  screens for them.

## Anti-goals

- Simulated data that looks real. Screens fed by it say "Simulated".
- Mockup shortcuts in the app, such as the "Preview: camera found" link.

## Approaches

| Approach | Trade-off |
| --- | --- |
| **Real logic behind a simulated camera (chosen)** | More work now; little is thrown away |
| Hard-coded screens, like the mockups | Quickest; mostly rewritten later |
| Fake video with real hit detection | Most realistic; needs native image processing now |

The user chose the scope (all screens, simulated data) and left the approach to
the builder.

## Structure

- `src/domain/`: plain TypeScript, no React. Homography, calibration, grouping,
  MOA, sight clicks, calibers, hit editing with undo, session records.
- `src/camera/`: a camera interface (connection steps with their status, the
  captured frame, new hits) and its simulated implementation. Plain TypeScript.
- `src/store/`: a reducer and React context holding app state. No state library.
- `src/components/`: progress header, step card, bottom sheet, buttons, fields,
  target drawing.
- `src/app/`: routes.

| Route | Design screens |
| --- | --- |
| `index` | 1–3: splash, with manual entry and setup as popups on the same page |
| `calibrate/shape` | 4 |
| `calibrate/size` | 5 |
| `live` | 6, including the Clear popup |
| `sight` | 7 |
| `sessions` | 8 |

Android back closes an open popup first, then goes to the previous screen. From
`live` it does not return to the splash screen.

## Simulation

- **Connecting:** the saved camera fails, discovery finds a camera, video frames
  arrive, then the setup popup opens. Each step takes a second or two. "Enter
  camera details" opens manual entry, which always succeeds.
- **Frame:** a flat target drawn at an angle, as in screen 4. Because its true
  shape is known, the corrected preview and live view are computed from the
  user's handles, so badly placed handles give a visibly skewed target.
- **Hits:** a "Test shot" button on the live view adds a hit near a fixed point
  off centre. The live view starts empty.
- **Sessions:** the three example sessions from the design, labelled as example
  data, plus the current one.

## Behaviour

- **Setup:** distance is required and positive. Calibration cannot start without
  it. Calibers: 6.5 Creedmoor 6.7 mm (default), .223 Remington 5.7 mm, .308
  Winchester 7.8 mm, .22 LR 5.7 mm, or a custom diameter.
- **Shape:** square, rectangle (corner handles) or circle (top, right, bottom,
  left). A magnifier shows while dragging. Handles that would cross into an
  impossible shape are refused.
- **Size:** width and height in cm, required and positive. A square keeps them
  equal. The sharpness message is computed from the handles, size and caliber on
  a 2560 px wide frame, and warns under 8 pixels per hole.
- **Groups:** every N shots in firing order, N from 2 to 20, default 5. Size is
  the widest centre-to-centre distance. MOA = mm ÷ (metres × 0.2909).
- **Editing:** add, delete, move, move earlier or later, and undo, as in screen 6.
- **Clear:** after confirmation, the hits go into the current session, numbering
  restarts, calibration stays.
- **Sight:** uses the newest full group, or the newest group if none is full.
  Click values are 1/4 MOA or 0.1 MRAD. Clicks are rounded to whole numbers and
  the direction words follow the offset.

## Gaps in the design

These are additions or changes to the design.

- **Aim point:** tap the target on the sight screen to set it. It starts at the
  centre.
- **Zooming the newest hit:** selecting a hit shows a magnified view of it.
- **Screen stays on** while the live view is open (`expo-keep-awake`).
- **Empty sight screen:** with no hits, it says to shoot first.

## Look

- Dark only, with the design's colours (`#0f1311` background, `#ffb000` accent).
  This replaces the pure black rule in `AGENTS.md`, which gets updated.
- Space Grotesk and Inter are bundled with the app, so it works offline.
- Touch targets are at least 44 px. The target views scale to the screen width,
  so tablets work.
- Progress header animation respects the reduce motion setting.

## Testing

- Unit tests (Vitest) for `src/domain/` and `src/camera/`, written first.
- Typecheck and lint pass.
- The flow is walked through on an Android emulator or phone. If neither is
  available, that is reported rather than assumed to work.

## Left to the builder

Component boundaries, the store's shape, new package versions (matching Expo SDK
58), and the exact simulated timings and hit scatter.
