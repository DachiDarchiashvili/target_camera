# Live View Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A live view that is mostly target and group results, with zoom wherever the target is shown, a corner menu, tap-to-show Add hit and Undo, hit effects, stream audio and a setup reset.

**Architecture:** Zoom maths and visibility rules are plain TypeScript in `src/domain`, tested with Vitest. One `Zoomable` component carries the gestures and is reused by every screen. Settings and reset go through the existing reducer. Sound is two small functions in the `camera-native` module.

**Tech Stack:** Expo SDK 58, React Native 0.88, react-native-gesture-handler 3, Reanimated 4, react-native-svg, Kotlin (Expo module), Vitest.

**Spec:** [docs/superpowers/specs/2026-12-26-live-view-redesign-design.md](../specs/2026-12-26-live-view-redesign-design.md). Boards: the "Screens" page of the design canvas; the spec lists them by part.

## Global Constraints

- Android only. Read https://docs.expo.dev/versions/v58.0.0/ before writing code.
- `StyleSheet.create` for styles; `Pressable` with `android_ripple`; colours from `src/constants/theme.ts`.
- Business logic in plain TypeScript under `src/`, no React imports.
- Zoom 1× to `MAX_ZOOM` (6); double tap switches between 1× and 3×.
- Quick buttons hide after 4000 ms; at least 48 dp; 4 dp apart; Add hit above Undo.
- Hit effects: `'off' | 'visual' | 'audio'` (`'audio'` means visual and audio), default `'visual'`. Stream audio default `false`.
- Settings saved by v2.0.0 must still load; the settings `version` stays 1.
- Copy, exact: "Show all", "New hit · Show all", "Reset setup", "Camera has no sound", "Aim at the centre", "Shoot a group first."
- Commit on `main`, no branches. Do not push.
- Each task ends with `npm test && npm run typecheck && npm run lint` passing.

## Review Focus

- A tap while zoomed and panned must land on the hole under the finger (Task 1).
- The viewport shrinking (banner appears, keyboard opens) must not leave the picture off screen (Task 1).
- Settings from v2.0.0, or with a nonsense `hitEffect`, must load with defaults (Task 2).
- Reset with no shots must not save an empty session (Task 3).
- A detected hit that is then undone or deleted must not pulse or show "New hit" (Task 2).

---

### Task 1: Viewport and quick-button rules

**Files:**
- Create: `src/domain/viewport.ts`, `src/domain/quickButtons.ts`
- Test: `src/domain/__tests__/viewport.test.ts`, `src/domain/__tests__/quickButtons.test.ts`

**Interfaces:**
- Consumes: `clampZoom`, `clampOffset`, `zoomAround` from `@/domain/zoom`; `Point`, `Size` from `@/domain/geometry`.
- Produces (`view` = viewport size, `content` = picture size at zoom 1, centred in it; `x`/`y` = offset from centre):
  - `type Pose = { zoom: number; x: number; y: number }`, `const HOME: Pose`, `const DOUBLE_TAP_ZOOM = 3`, `const DOUBLE_TAP_MS = 320`
  - `clampPose(pose: Pose, content: Size, view: Size): Pose`
  - `panBy(pose: Pose, dx: number, dy: number, content: Size, view: Size): Pose`
  - `pinchBy(pose: Pose, factor: number, focal: Point, content: Size, view: Size): Pose` (`focal` in viewport coordinates)
  - `toggleZoom(pose: Pose, at: Point, content: Size, view: Size): Pose`
  - `contentPoint(pose: Pose, at: Point, content: Size, view: Size): Point`
  - `isVisible(pose: Pose, p: Point, content: Size, view: Size): boolean`
  - `isDoubleTap(previous: number | null, now: number): boolean`
  - `const QUICK_MS = 4000`; `quickVisible(s: { tappedAt: number | null; now: number; busy: boolean; screenReader: boolean }): boolean` (`busy` = menu, popup or awaited tap)

- [ ] **Step 1: Write the failing tests**

```ts
const content = { width: 300, height: 300 }, view = { width: 300, height: 400 };
it('maps a tap at 1x into the centred picture', () =>
  expect(contentPoint(HOME, { x: 150, y: 200 }, content, view)).toEqual({ x: 150, y: 150 }));
it('maps a tap while zoomed and panned', () =>
  expect(contentPoint({ zoom: 3, x: 90, y: -60 }, { x: 150, y: 200 }, content, view)).toEqual({ x: 120, y: 170 }));
it('keeps the point under the fingers while pinching', () => {
  const at = { x: 200, y: 250 };
  const next = pinchBy(HOME, 2, at, content, view);
  expect(contentPoint(next, at, content, view)).toEqual(contentPoint(HOME, at, content, view));
});
it('limits zoom to 6', () => expect(pinchBy(HOME, 50, { x: 150, y: 200 }, content, view).zoom).toBe(6));
it('pulls the picture back when the viewport shrinks', () =>
  expect(clampPose({ zoom: 2, x: 500, y: 500 }, content, { width: 300, height: 250 })).toEqual({ zoom: 2, x: 150, y: 175 }));
it('toggles between whole and 3x', () => {
  const near = toggleZoom(HOME, { x: 150, y: 200 }, content, view);
  expect(near.zoom).toBe(3);
  expect(toggleZoom(near, { x: 10, y: 10 }, content, view)).toEqual(HOME);
});
it('tells whether a point is on screen', () => {
  expect(isVisible(HOME, { x: 10, y: 10 }, content, view)).toBe(true);
  expect(isVisible({ zoom: 3, x: 0, y: 0 }, { x: 10, y: 10 }, content, view)).toBe(false);
});
it('counts two taps within 320 ms', () => {
  expect(isDoubleTap(1000, 1319)).toBe(true);
  expect(isDoubleTap(1000, 1320)).toBe(false);
  expect(isDoubleTap(null, 1000)).toBe(false);
});

const base = { tappedAt: 1000, now: 1000, busy: false, screenReader: false };
it('shows for 4 s after a touch', () => {
  expect(quickVisible(base)).toBe(true);
  expect(quickVisible({ ...base, now: 4999 })).toBe(true);
  expect(quickVisible({ ...base, now: 5000 })).toBe(false);
});
it('hides while busy, and before any tap', () => {
  expect(quickVisible({ ...base, busy: true })).toBe(false);
  expect(quickVisible({ ...base, tappedAt: null })).toBe(false);
});
it('stays with a screen reader', () => expect(quickVisible({ ...base, tappedAt: null, screenReader: true })).toBe(true));
```

- [ ] **Step 2:** Run `npx vitest run src/domain`. Expected: FAIL, modules not found.
- [ ] **Step 3:** Implement the two modules with the signatures above.
- [ ] **Step 4:** Run `npx vitest run src/domain`. Expected: PASS.
- [ ] **Step 5:** Commit `feat: add viewport and quick button rules`.

### Task 2: New settings and detected hits

**Files:**
- Modify: `src/store/reducer.ts`, `src/domain/saved.ts`, `src/store/AppStore.tsx`, `src/store/WatchProvider.tsx`
- Test: `src/domain/__tests__/saved.test.ts`, `src/store/__tests__/reducer.test.ts`

**Interfaces:**
- Produces: `type HitEffect = 'off' | 'visual' | 'audio'` (in `reducer.ts`); `AppState.hitEffect`, `AppState.streamAudio: boolean`, `AppState.detectedId: number | null` (not saved); actions `{ type: 'hitEffectSet'; value: HitEffect }`, `{ type: 'streamAudioSet'; value: boolean }`; `hitAdded` gains `detected?: boolean`.

- [ ] **Step 1: Write the failing tests** (build states the way each test file already does)

```ts
it('loads v2.0.0 settings without the new fields', () => {
  const out = parseSettings('{"version":1,"perGroup":4}');
  expect(out).toEqual({ perGroup: 4 });
});
it('ignores a nonsense hit effect', () =>
  expect(parseSettings('{"version":1,"hitEffect":"loud","streamAudio":"yes"}')).toEqual({}));
it('keeps the new settings', () =>
  expect(parseSettings('{"version":1,"hitEffect":"audio","streamAudio":true}')).toEqual({ hitEffect: 'audio', streamAudio: true }));

it('remembers a detected hit', () =>
  expect(reducer(calibrated, { type: 'hitAdded', point, detected: true }).detectedId).toBe(1));
it('ignores hits added by hand', () =>
  expect(reducer(calibrated, { type: 'hitAdded', point }).detectedId).toBeNull());
it('forgets a detected hit that is undone, deleted or cleared', () => {
  const hit = reducer(calibrated, { type: 'hitAdded', point, detected: true });
  for (const action of [{ type: 'undone' }, { type: 'hitDeleted', id: 1 }, { type: 'cleared' }] as const) {
    expect(reducer(hit, action).detectedId).toBeNull();
  }
});
```

- [ ] **Step 2:** Run `npm test`. Expected: the new tests FAIL.
- [ ] **Step 3:** Implement. `hitDetected` also sets `detectedId`. Add both settings to `SavedSettings` and to the save effect in `AppStore.tsx`. `WatchProvider` dispatches `detected: true`.
- [ ] **Step 4:** Run `npm test`. Expected: PASS.
- [ ] **Step 5:** Commit `feat: add hit effect and stream audio settings`.

### Task 3: Reset setup

**Files:**
- Modify: `src/store/reducer.ts`, `src/camera/connector.ts`, `src/camera/types.ts`, `src/camera/create.ts`, `src/camera/simulated.ts`, `src/persistence/storage.ts`, `src/store/AppStore.tsx`
- Test: `src/store/__tests__/reducer.test.ts`, `src/camera/__tests__/connectorSaved.test.ts`

**Interfaces:**
- Produces: action `{ type: 'setupReset'; id: string; now: string; imageUri: string | null }`; `Connector.forget(): void` and `CameraSource.forget(): void`; `forgetCamera(): Promise<void>` in `storage.ts`. `camera.forget()` ends the video, drops the found camera and stream, and deletes the stored login.

- [ ] **Step 1: Write the failing tests**

```ts
it('saves the shots, then forgets the setup', () => {
  const next = reducer(withHits, { type: 'setupReset', id: 's1', now: '2026-12-26T10:00:00Z', imageUri: null });
  expect(next.history).toHaveLength(1);
  expect(next).toMatchObject({ setup: null, calibration: null, strings: [], aims: [], notes: '' });
  expect(next.log.hits).toEqual([]);
});
it('saves no empty session', () =>
  expect(reducer(calibrated, { type: 'setupReset', id: 's1', now: '2026-12-26T10:00:00Z', imageUri: null }).history).toEqual([]));
it('keeps the shooter’s choices', () => {
  const next = reducer({ ...withHits, perGroup: 4, hitEffect: 'off', streamAudio: true },
    { type: 'setupReset', id: 's1', now: '2026-12-26T10:00:00Z', imageUri: null });
  expect(next).toMatchObject({ perGroup: 4, hitEffect: 'off', streamAudio: true, click: withHits.click });
});
```

In `connectorSaved.test.ts`, following its setup: `it('forgets the camera and ends the video')` asserts that after a successful run, `forget()` calls `video.stop`, and `connector.stream` and `connector.frameSize` are `null`.

- [ ] **Step 2:** Run `npm test`. Expected: the new tests FAIL.
- [ ] **Step 3:** Implement. `setupReset` reuses `sessionFinished`, so the session is built before calibration is dropped. In `AppStore.tsx` the camera's `known` is cleared along with `forgetCamera()`. The simulated camera's `forget` does nothing.
- [ ] **Step 4:** Run `npm test`. Expected: PASS.
- [ ] **Step 5:** Commit `feat: add setup reset`.

### Task 4: Stream audio and hit beep (native)

**Files:**
- Modify: `modules/camera-native/android/src/main/java/expo/modules/cameranative/CameraNativeModule.kt`, `.../VideoStream.kt`, `src/native/cameraNative.ts`, `src/store/WatchProvider.tsx`
- Create: `modules/camera-native/android/src/main/res/raw/hit_beep.wav`

**Interfaces:**
- Consumes: `AppState.streamAudio`, `hitEffect`, `detectedId` (Task 2).
- Produces: `setStreamAudio(on: boolean): Promise<void>`, `streamHasAudio(): Promise<boolean>`, `playBeep(): Promise<void>` on `cameraNative`; `Watch.hasAudio: boolean | null` (`null` until video plays) from `useWatchSession`.

- [ ] **Step 1:** Make the beep: a 180 ms, 1320 Hz mono 16-bit 44.1 kHz WAV with 10 ms fades, written with Python's `wave` module.
- [ ] **Step 2:** `VideoStream` sets `volume = if (audioOn) 1f else 0f` when the player is built and when changed; the module keeps `audioOn` so a reconnected stream keeps it. `hasAudio` is true when a `C.TRACK_TYPE_AUDIO` group is supported. `playBeep` uses `SoundPool` with `USAGE_ASSISTANCE_SONIFICATION`.
- [ ] **Step 3:** `WatchProvider` applies `streamAudio` whenever it or the link changes, reads `hasAudio` once the link is live, and calls `playBeep()` when `detectedId` changes to a number and `hitEffect === 'audio'`. It runs on every screen and in the background.
- [ ] **Step 4:** Build: `npx expo prebuild --platform android --no-install`, then in `android/`: `ANDROID_HOME=/home/dachi/Android/Sdk JAVA_HOME=/home/dachi/.local/jdks/jdk-21.0.13.1+2 ./gradlew :app:assembleDebug -PreactNativeArchitectures=x86_64`. Expected: `BUILD SUCCESSFUL`.
- [ ] **Step 5:** On the emulator against the real camera (ask the owner for the login), log `streamHasAudio()` once and report the answer to the owner.
- [ ] **Step 6:** Commit `feat: add stream audio switch and hit beep`.

### Task 5: Zoomable component

**Files:**
- Create: `src/components/Zoomable.tsx`
- Modify: `src/components/TargetView.tsx`, `src/components/Crosshair.tsx`

**Interfaces:**
- Consumes: Task 1's `viewport.ts`.
- Produces:
  - `Zoomable(props: { view: Size; content: Size; label: string; onTap?: (p: Point) => void; onTouch?: () => void; onInteracting?: (on: boolean) => void; watch?: Point | null; children: (zoom: number) => ReactNode; ref?: Ref<ZoomHandle> })`
  - `type ZoomHandle = { reset(): void; content: RefObject<View | null> }`
  - `onTap` and `watch` use content coordinates. `children` gets the settled zoom, for sharpness and mark size.
  - `TargetView` gains `markScale?: number` (default 1) scaling markers and strokes; `Crosshair` the same.

- [ ] **Step 1:** Implement `Zoomable`, moving the pan, pinch and 2× detail drawing from `ZoomView.tsx` and adding a tap gesture. Double tap is found with `isDoubleTap`, so a single tap is reported at once. It draws the "3.0× · Show all" chip when zoomed, and "New hit · Show all" when `watch` changes to a point that is not visible.
- [ ] **Step 2:** Pass `markScale` through. Children use `markScale = 1 / zoom` so marks keep their screen size.
- [ ] **Step 3:** Run the checks. Expected: PASS.
- [ ] **Step 4:** Commit `feat: add zoomable target component`.

### Task 6: Live view

**Files:**
- Modify: `src/app/live.tsx`, `src/components/Screen.tsx`, `src/components/live/GroupList.tsx`
- Create: `src/components/live/QuickButtons.tsx`, `src/components/live/HitBar.tsx`, `src/components/live/LiveMenu.tsx`, `src/components/live/LivePopups.tsx`, `src/components/live/HitPulse.tsx`
- Delete: `src/components/live/LiveControls.tsx`, `src/components/ZoomView.tsx`

**Interfaces:**
- Consumes: Tasks 1, 2, 3, 4, 5.
- Produces: `Screen` gains `fixed?: ReactNode` (between header and scroll area); `type TapMode = 'add' | 'move' | null` moves to `HitBar.tsx`.

- [ ] **Step 1:** Put the target in `Screen`'s `fixed` slot inside `Zoomable`, height leaving at least one group card. Request `warpFor(calibration, ZOOM_PIXELS)` while zoom > 1. Reset zoom on Clear and Recalibrate. Keep the hint row (and "Test shot"), `LiveBanner` and the header. Remove the checkbox, the Zoom button and the magnifier inset. Hint at rest: "Tap for Add hit and Undo. Pinch or double tap to zoom."
- [ ] **Step 2:** `QuickButtons`: Add hit over Undo, right centre of the target, translucent; visibility from `quickVisible`; Undo disabled when `log.past` is empty; screen reader state from `AccessibilityInfo`.
- [ ] **Step 3:** `HitBar`: Earlier, Move, Delete, Later along the bottom for the selected hit.
- [ ] **Step 4:** `LiveMenu`: rounded square button bottom right; panel Clear, Sight adjustment, Options; Options has a back row, Group size, Last group only, Stream audio ("Camera has no sound" and disabled when `hasAudio === false`), Hit effects, Recalibrate, a divider, red Reset setup. The menu button cancels an awaited tap. Android back closes popup, then submenu, then menu, then behaves as today.
- [ ] **Step 5:** `LivePopups`: group size (− value +), hit effects (Off, Visual, Visual & audio; choosing previews it), Clear (today's text), Reset setup. The reset popup reads "The camera and its login, distance, caliber and calibration are set up again from the start. Saved sessions are kept, and the hits on this target are saved first." Reset confirms with: capture `ZoomHandle.content` with `captureRef` and `keepImage` (on failure, no picture), dispatch `setupReset`, `camera.forget()`, `router.dismissAll()` then `router.replace('/')`.
- [ ] **Step 6:** `HitPulse`: three yellow pulses over about 2.4 s on the hit with `detectedId`, only when it changes while mounted and `hitEffect !== 'off'`; with reduced motion, a still ring for the same time. Pass the same hit as `watch`.
- [ ] **Step 7:** `GroupList`: the first card gets a 2 dp accent border and accent title.
- [ ] **Step 8:** Run the checks. On the emulator compare with boards `Live`, `LiveQuick`, `LiveZoom`, `LiveEdit`, `LiveNewHit`, `Moved`, `LiveMenu`, `LiveOptions`, `LiveGroup`, `LiveEffects`, `LiveClear`, `LiveReset`; try tap to add while zoomed, the 4 s hide, and Reset setup.
- [ ] **Step 9:** Commit `feat: redesign the live view`.

### Task 7: Sight adjustment

**Files:**
- Modify: `src/app/sight.tsx`

**Interfaces:**
- Consumes: `Zoomable` (Task 5); actions `aimSet`, `clickSet`.

- [ ] **Step 1: Write the test that pins aiming before the first shot** in `reducer.test.ts`:

```ts
it('takes an aim before the first shot', () =>
  expect(reducer(calibrated, { type: 'aimSet', point }).aims).toEqual([{ fromShot: 0, point }]));
```

Run `npm test`. Expected: PASS (existing behaviour, now relied on).

- [ ] **Step 2:** Title "Sight adjustment". Tabs Correction / Set aim. Correction keeps today's content, with one "Scope click" row opening a sheet of the six `CLICK_PRESETS`; "Shoot a group first." shows only on this tab. Set aim: tap dispatches `aimSet`, "Aim at the centre" button, crosshair on the aim for the next group, hint "Tap where you are aiming. Applies from the next group." The target is in `Zoomable`, on the frozen `photo`.
- [ ] **Step 3:** Run the checks; compare with board `Sight` on the emulator.
- [ ] **Step 4:** Commit `feat: set the aim on the sight screen`.

### Task 8: Zoom on the other screens, and documents

**Files:**
- Modify: `src/app/sessions.tsx`, `src/app/calibrate/position.tsx`, `src/app/calibrate/size.tsx`, `docs/requirements.md`, `README.md`
- Create: `src/components/ImageViewer.tsx`

**Interfaces:**
- Consumes: `Zoomable` (Task 5).
- Produces: `ImageViewer(props: { uri: string | null; title: string; onClose: () => void })`, a full-screen modal, closed by Android back.

- [ ] **Step 1:** Wrap the current target in Sessions, the position picture and the size preview in `Zoomable`, turning off screen scrolling through `onInteracting`. The shared and saved picture must show the whole target: capture the card after `ZoomHandle.reset()` and one frame.
- [ ] **Step 2:** Tapping a saved session's picture opens `ImageViewer`; rows without a picture do not open.
- [ ] **Step 3:** Update `docs/requirements.md` (aim is set on Sight adjustment; zoom wherever the target is shown; Reset setup, stream audio, hit effects) and any README lines naming the old buttons.
- [ ] **Step 4:** Run the checks. On the emulator: share a zoomed session and confirm the picture shows the whole target; open a saved picture. Compare with boards `Sessions` and `SessionPicture`.
- [ ] **Step 5:** Commit `feat: zoom wherever the target is shown`.
