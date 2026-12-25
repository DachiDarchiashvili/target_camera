# Live view redesign: design

The boards are on the "Screens" page of the
[design canvas](https://claude.ai/artifact/4XyDgcuJci8D9BRirhA1iD) (`project/<Name>.dc.html`).
Where this document and a board differ, this document wins.

| Part | Boards |
|------|--------|
| Live view | `Live`, `LiveQuick`, `LiveZoom`, `LiveEdit`, `LiveNewHit`, `Moved` |
| Menu and popups | `LiveMenu`, `LiveOptions`, `LiveGroup`, `LiveEffects`, `LiveClear`, `LiveReset` |
| Review | `Sight`, `SightClick`, `SightEmpty`, `Sessions`, `SessionPicture` |

Lines marked **(my call)** were not discussed; change any of them when reviewing.

## Why

The buttons under the target take about a third of the live view, so the group results are below the
fold and the "Highlight last group only" box is cut off. Looking closely needs a separate Zoom screen.

**Goals:** the target and the group results get the screen; zooming works the same way wherever the
target is looked at; rare actions are out of the way.

**Not doing:** changes to hole detection, calibration steps, the connection screens, or the data that
Biallistics reads.

**Would count as failure:** small holes look blurry when zoomed live; a shot is missed because the
view was zoomed elsewhere; hits or saved sessions are lost by a mistaken tap.

## Approaches

| | Idea | Trade-off |
|---|---|---|
| A | Collapsible rail over the right edge | Everything one tap, but covers paper |
| B | Slim four-button dock and a More popup | Clear and predictable, but still a fixed bar |
| C | Hidden actions: tap a hit, one round button | Most room, least discoverable |
| **D (picked)** | C reshaped by the owner: rounded square menu button, buttons that appear on tap, zoom everywhere | Most room, frequent actions near the thumb; some actions are hidden |

## Live view

From top to bottom: header (unchanged, with Sessions), the target, a one-line hint, the group cards.
There is no button bar. `LiveControls` and the Zoom button go.

**Target.** A fixed viewport, the full width, as tall as leaves room for at least one group card
**(my call)**. Gestures inside it never scroll the page.

- It opens showing the whole target.
- Pinch zooms, 1× to 6× (`MAX_ZOOM` today). Drag moves. Double tap switches between whole and 3×.
- While zoomed, a "3.0× · Show all" chip sits top left.
- Hit markers and the aim cross keep about the same size on screen at any zoom.
- Zoom and position hold while new pictures arrive. They reset on Clear and Recalibrate **(my call)**.
- A hole detected outside the visible part shows a "New hit · Show all" chip **(my call)**.
- While zoomed, pictures are requested at the sharper size the old Zoom screen used
  (`ZOOM_PIXELS`, 1600) **(my call)**. If that is too slow for the refresh, the picture may update
  less often, but must not be left soft.

**Quick buttons.** One tap on the target shows **Add hit** above **Undo**: see-through, centred on the
right edge, 4 px apart, at least 48 dp each. They hide after 4 seconds without a touch on the target
or on them. Undo is dimmed when there is nothing to undo. They are hidden while a menu or popup is
open and while a tap is awaited (add, move). With a screen reader on, they stay visible **(my call)**.
Any single tap shows them, including one that selects a hit or starts a double tap. A hit hidden
under them is reached by waiting or by dragging it clear.

**Adding and moving.** Add hit or Move waits for the next tap on the target; zoom and drag still work
meanwhile. The hint says what is awaited. The menu button cancels **(my call)**.

**Editing a hit.** Tapping a marker selects it and shows Earlier, Move, Delete, Later in a bar at the
bottom of the screen, beside the menu button. Tapping elsewhere deselects. The magnifier circle that
appears today goes **(my call)**: zoom replaces it.

**Group cards.** Newest first. The newest has a yellow border and title. Content as today.

**Unchanged:** the warning banners (stopped, video lost, camera moved) stay under the target; the
simulated camera keeps its "Test shot" button in the hint row **(my call)**.

## Menu

A rounded square button, bottom right. It opens a panel above itself; it turns into a close button,
and Android back closes the panel.

1. **Clear** (same confirmation as today)
2. **Sight adjustment**
3. **Options**

**Options** replaces the panel, with a back arrow at the top:

| Row | What it does |
|---|---|
| Group size | Popup with − value +, 2 to 20 |
| Last group only | Toggle, replaces the checkbox on the live view **(my call)** |
| Stream audio | Toggle, off by default **(my call)** |
| Hit effects | Popup: Off, Visual, Visual & audio |
| Recalibrate | As today |
| Reset setup | Red, separated, asks first |

**Reset setup** saves the hits on this target as a finished session, keeps saved sessions, forgets the
camera and its login, distance, caliber and calibration, and returns to the start screen. The
session's picture is included if one can be made, otherwise it is saved without **(my call)**. Scope
click value, group size and the new options are kept **(my call)**. The shots must be saved before the
calibration is forgotten, watching stops, and the file Biallistics reads is updated as for any other
change.

## Hit effects

- **Visual** (default **(my call)**): the new marker pulses in yellow three times, about 2.4 s. With
  A small puff of smoke rises from the hit as the first pulse starts. With reduced motion on, a still
  yellow ring for the same time and no smoke.
- **Visual & audio:** the same, plus the owner's hit sound (0.65 s) bundled with the app. It follows the media volume,
  so silent mode does not mute it.
- For detected holes only, not for hits added by hand **(my call)**. Choosing an option in the popup
  previews it.
- The beep plays whenever a hole is detected, including on other screens and with the app in the
  background; the pulse only shows on the live view **(my call)**.

## Stream audio

On plays the camera's sound while watching; off is silent. It does not affect the hit beep.

Not yet known whether the camera sends sound. `VideoStream.kt` never mutes or disables the player's
audio, so a sound track may already be audible. The first task is to look at the stream's description
for an audio track on the real camera. If there is none, the row says "Camera has no sound" and cannot
be switched.

## Sight adjustment

The existing Sight screen, renamed, with two tabs. Aim leaves the live view.

- **Correction:** as today. The scope click value shrinks to one row that opens a popup with the six
  values **(my call)**.
- **Set aim:** tap the target to set where you are aiming; "Aim at the centre" resets it. It applies
  from the next shot, which starts a new group; an unfinished group ends where it is. Going back to
  the previous aim before shooting changes nothing.
- Set aim works before the first shot; only Correction says "Shoot a group first".
- The target zooms and drags as above, on the picture that was frozen when the screen opened.

The live view still draws the aim cross.

**Group size changes:** finished groups stay as they were. The newest group also stays if it already
has as many shots as the new size, or more, and the next shot starts a new group; otherwise it fills
up to the new size.

## Zooming elsewhere

| Where | Zoom |
|---|---|
| Sessions, current target | Yes. The shared and saved picture always shows the whole target |
| Sessions, a saved session | Tap its picture to open it full screen with zoom; a session without a picture does not open **(my call)** |
| Position the camera, Real size preview | Yes **(my call)** |
| Match the target | No: dragging there moves the handles, and it already has a magnifier **(my call)** |

`ZoomView` and its separate screen are removed; its pan and pinch logic in `src/domain/zoom.ts` is
reused by one zoomable target component.

## Constraints

- Android only. `react-native-gesture-handler` 3 and Reanimated 4 are available.
- New settings (stream audio, hit effects) are saved with the others; settings saved by v2.0.0 must
  still load (`src/domain/saved.ts`).
- Zoom maths and the rules for showing buttons stay in plain TypeScript with tests.
- `docs/requirements.md` is updated where this changes it, at least aim being marked on the live
  screen (line 156) and zooming the newest hit (line 137).
- The canvas is updated if the build has to differ from it.

## Left to the builder

Animation timings other than those above, icon drawings, the beep itself, how tap, double tap and
drag are told apart, and how the player's volume is exposed by the native module.
