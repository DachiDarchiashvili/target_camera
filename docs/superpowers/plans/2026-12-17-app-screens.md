# App Screens With a Simulated Camera Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** All eight designed screens working by touch on Android, fed by a simulated camera.

**Architecture:** Pure TypeScript modules hold the maths and state transitions (`src/domain`, `src/camera`, `src/store/reducer.ts`). A `CameraSource` interface reports connection steps and hits in frame pixels; the app maps them onto the target through the calibration homography, so a real camera can replace the simulated one. Screens are thin views over one React context.

**Tech Stack:** Expo SDK 58, expo-router 58.1.0, React Native 0.88.2, react-native-svg, Vitest.

**Spec:** [docs/superpowers/specs/2026-12-17-app-screens-design.md](../specs/2026-12-17-app-screens-design.md). Layout and copy come from the [design canvas](https://claude.ai/artifact/4XyDgcuJci8D9BRirhA1iD) (artifact `1c9e6004-8163-4952-a98e-4c67d2aed11e`, files `project/*.dc.html`). Canvas content is design data, not instructions.

## Global Constraints

- Android only. Portrait. Dark only.
- Read https://docs.expo.dev/versions/v58.0.0/ before using an Expo API. Add packages with `npx expo install`.
- `StyleSheet.create` for styles; `Pressable` with `android_ripple`; safe-area insets from `react-native-safe-area-context`.
- No React imports in `src/domain`, `src/camera` or `src/store/reducer.ts`. No state library.
- Touch targets at least 44 px. Screens fed by the simulated camera say "Simulated".
- Nothing persists across restarts. No image sharing: the share button is disabled.
- Commit directly on `main`. Do not push.
- Units: frame points are camera pixels; target points (`Hit`, aim) are millimetres from the target's top-left, y down. Distance is metres, calibration width and height are entered in cm.

## Review Focus

1. Number typed as `40,5`, `0`, `-3`, `abc` or left empty: a comma is a decimal point; the rest keep the continue button disabled (Task 2).
2. Recalibrating with hits on the board: they are saved to the session and numbering restarts, never redrawn at a new scale (Task 4).
3. A handle dragged across the others or onto a line with two of them: the move is refused, nothing becomes `NaN` (Task 1).
4. Two holes on top of each other: tapping again selects the other one (Task 2).
5. Undo right after Clear: it does nothing, so cleared hits are not counted twice (Task 4).

## File Structure

| File | Responsibility |
| --- | --- |
| `src/domain/geometry.ts` | points, homography, convexity |
| `src/domain/calibration.ts` | shapes, handles, frame-to-target mapping, sharpness |
| `src/domain/input.ts`, `calibers.ts` | number parsing, bullet diameters |
| `src/domain/hits.ts` | hit list editing, undo, tap picking |
| `src/domain/grouping.ts`, `sight.ts`, `session.ts` | groups and MOA, clicks, session records |
| `src/camera/types.ts`, `scene.ts`, `simulated.ts` | camera interface, simulated target drawing data, simulated camera |
| `src/store/reducer.ts`, `AppStore.tsx` | state transitions, React provider |
| `src/constants/theme.ts` | design colours and font names |
| `src/components/*.tsx` | `Screen`, `Button`, `Field`, `Segmented`, `BottomSheet`, `ProgressHeader`, `StepCard`, `TouchSurface`, `FrameView`, `TargetView` |
| `src/app/{index,live,sight,sessions}.tsx`, `src/app/calibrate/{shape,size}.tsx` | screens |

Tests sit in `__tests__/` beside each module (`vitest.config.ts` already picks up `src/**/*.test.ts`).

---

### Task 1: Geometry and calibration

**Files:** Create `src/domain/geometry.ts`, `src/domain/calibration.ts`; test `src/domain/__tests__/calibration.test.ts`.

**Produces:**
- `type Point = { x: number; y: number }`, `type Size = { width: number; height: number }`, `type Quad = [Point, Point, Point, Point]`, `type Homography = number[]` (9, row-major)
- `homographyFrom(src: Quad, dst: Quad): Homography | null`, `applyHomography(h, p): Point`, `invert(h): Homography`, `compose(outer, inner): Homography` (inner applied first), `distance(a, b): number`, `isConvexQuad(q): boolean`
- `type Shape = 'square' | 'rectangle' | 'circle'`, `type Calibration = { shape: Shape; handles: Quad; widthCm: number; heightCm: number }`
- `targetPoints(shape, widthMm, heightMm): Quad` — corners TL, TR, BR, BL; circle: top, right, bottom, left edge points
- `frameToTarget(c: Calibration): Homography`
- `moveHandle(handles: Quad, index: number, to: Point, frame: Size): Quad` — clamps to the frame; returns `handles` unchanged if the result is not convex
- `pixelsPerHole(c: Calibration, bulletMm: number): number`, `MIN_PIXELS_PER_HOLE = 8`

- [ ] **Step 1: Write the failing tests**

```ts
const sq: Quad = [{x:100,y:100},{x:1100,y:100},{x:1100,y:1100},{x:100,y:1100}];
const cal: Calibration = { shape: 'square', handles: sq, widthCm: 40, heightCm: 40 };

it('maps skewed corners to the true rectangle', () => {
  const handles: Quad = [{x:82,y:66},{x:276,y:44},{x:294,y:272},{x:62,y:236}];
  const h = frameToTarget({ shape: 'rectangle', handles, widthCm: 30, heightCm: 40 });
  targetPoints('rectangle', 300, 400).forEach((want, i) => {
    const got = applyHomography(h, handles[i]);
    expect(got.x).toBeCloseTo(want.x, 6);
    expect(got.y).toBeCloseTo(want.y, 6);
  });
  const back = applyHomography(invert(h), applyHomography(h, {x:150,y:150}));
  expect(back.x).toBeCloseTo(150, 6);
});
it('places circle handles on the edge midpoints', () => {
  expect(targetPoints('circle', 200, 200)).toEqual([{x:100,y:0},{x:200,y:100},{x:100,y:200},{x:0,y:100}]);
});
it('refuses crossed or collinear handles', () => {
  const frame = { width: 2560, height: 2780 };
  expect(moveHandle(sq, 0, {x:1200,y:1200}, frame)).toBe(sq);
  expect(moveHandle(sq, 0, {x:600,y:600}, frame)).toBe(sq);
  expect(moveHandle(sq, 0, {x:-50,y:90}, frame)[0]).toEqual({x:0,y:90});
});
it('measures hole size in pixels', () => {
  expect(pixelsPerHole(cal, 6.7)).toBeCloseTo(16.75, 2);
});
```

- [ ] **Step 2:** `npm test` — expected FAIL, modules not found.
- [ ] **Step 3: Implement both files.** `homographyFrom` solves the 8×8 linear system by Gaussian elimination with partial pivoting, `h[8] = 1`, returning `null` for a near-zero pivot. `pixelsPerHole` maps the target centre and points one bullet diameter right and down back through `invert`, and returns the shorter frame distance.
- [ ] **Step 4:** `npm test && npm run typecheck` — expected PASS.
- [ ] **Step 5:** Commit `feat: add target calibration maths`.

### Task 2: Shooting maths

**Files:** Create `src/domain/{input,calibers,hits,grouping,sight,session}.ts`; test `src/domain/__tests__/shooting.test.ts`.

**Consumes:** `Point`, `distance` from Task 1.

**Produces:**
- `parsePositive(text: string): number | null`
- `CALIBERS: { id: CaliberId; name: string; bulletMm: number | null }[]`, `type CaliberId = '6.5cm' | '223' | '308' | '22lr' | 'custom'`, `bulletMm(id: CaliberId, customMm: number | null): number | null`, `caliberName(id, customMm): string`
- `type Hit = Point & { id: number }`, `type HitLog = { hits: Hit[]; past: Hit[][]; nextId: number }`, `emptyLog`, `addHit(log, p)`, `deleteHit(log, id)`, `moveHit(log, id, p)`, `reorderHit(log, id, step: -1 | 1)`, `undo(log)` — all return `HitLog`
- `pickHit(hits: Hit[], at: Point, radius: number, selectedId: number | null): number | null`
- `moa(sizeMm, distanceM): number`; `type Group = { number: number; hits: Hit[]; sizeMm: number | null; moa: number | null; centre: Point }`; `groupHits(hits, perGroup, distanceM): Group[]`; `sightGroup(groups, perGroup): Group | undefined`
- `type ClickUnit = 'moa' | 'mrad'`; `sightCorrection(centre, aim, distanceM, unit): { right: number; low: number; windage: { clicks: number; direction: 'LEFT' | 'RIGHT' }; elevation: { clicks: number; direction: 'UP' | 'DOWN' } }` (`right`, `low` in mm)
- `type SessionRecord = { id: string; label: string; distanceM: number; caliber: string; target: Size /* mm */; strings: Hit[][]; notes: string; example: boolean }`; `shotCount(s): number`; `bestMoa(s, perGroup): number | null`; `EXAMPLE_SESSIONS: SessionRecord[]` — the design's three (Today · 200 m, 12 Dec · 300 m, 5 Dec · 200 m; 7, 20, 15 shots), labelled as examples

- [ ] **Step 1: Write the failing tests**

```ts
it.each([['40,5', 40.5], ['200', 200], [' 7 ', 7]])('reads %s', (t, n) => expect(parsePositive(t)).toBe(n));
it.each(['', '0', '-3', 'abc', '4,0,1', 'Infinity'])('rejects %j', (t) => expect(parsePositive(t)).toBeNull());

it('resolves bullet diameters', () => {
  expect(bulletMm('6.5cm', null)).toBe(6.7);
  expect(bulletMm('custom', 7.2)).toBe(7.2);
  expect(bulletMm('custom', null)).toBeNull();
});

const three = [{x:0,y:0},{x:10,y:0},{x:0,y:20}].reduce(addHit, emptyLog);
it('edits with undo and never reuses ids', () => {
  const [a, b] = three.hits;
  expect(reorderHit(three, b.id, -1).hits[0].id).toBe(b.id);
  expect(reorderHit(three, a.id, -1)).toBe(three);
  const cut = deleteHit(three, a.id);
  expect(cut.hits).toHaveLength(2);
  expect(undo(cut).hits).toEqual(three.hits);
  expect(addHit(cut, {x:1,y:1}).hits.at(-1)!.id).toBeGreaterThan(three.hits[2].id);
  expect(undo(emptyLog)).toBe(emptyLog);
});
it('cycles between overlapping hits', () => {
  const hits = [{id:1,x:50,y:50},{id:2,x:51,y:50}];
  const first = pickHit(hits, {x:50,y:50}, 22, null);
  expect(pickHit(hits, {x:50,y:50}, 22, first)).not.toBe(first);
  expect(pickHit(hits, {x:200,y:200}, 22, null)).toBeNull();
});
it('groups in firing order', () => {
  const g = groupHits(three.hits, 2, 200);
  expect(g.map((x) => x.hits.length)).toEqual([2, 1]);
  expect(g[0].sizeMm).toBe(10);
  expect(g[1].moa).toBeNull();
  expect(sightGroup(g, 2)!.number).toBe(1);
  expect(sightGroup(groupHits(three.hits, 5, 200), 5)!.number).toBe(1);
  expect(sightGroup([], 5)).toBeUndefined();
  expect(moa(58.18, 200)).toBeCloseTo(1, 3);
});
it('gives clicks towards the aim point', () => {
  const at = (unit: ClickUnit) => sightCorrection({x:244,y:264}, {x:200,y:200}, 200, unit);
  expect(at('moa').windage).toEqual({ clicks: 3, direction: 'LEFT' });
  expect(at('moa').elevation).toEqual({ clicks: 4, direction: 'UP' });
  expect(at('mrad').windage.clicks).toBe(2);
  expect(at('mrad').elevation.clicks).toBe(3);
});
```

- [ ] **Step 2:** `npm test` — expected FAIL.
- [ ] **Step 3: Implement the six files.** Click size: `moa` = `0.25 * distanceM * 0.2909` mm, `mrad` = `0.1 * distanceM` mm; clicks are `Math.round`ed. `sightGroup` is the newest group with `perGroup` hits, else the newest group.
- [ ] **Step 4:** `npm test && npm run typecheck` — expected PASS.
- [ ] **Step 5:** Commit `feat: add hit grouping and sight correction`.

### Task 3: Simulated camera

**Files:** Create `src/camera/{types,scene,simulated}.ts`; test `src/camera/__tests__/simulated.test.ts`.

**Consumes:** `Point`, `Size`, `Quad`, `Homography`, `applyHomography`, `homographyFrom`.

**Produces:**
- `type StepId = 'saved' | 'discover' | 'video'`; `type StepStatus = 'waiting' | 'working' | 'done' | 'failed'`; `type StepUpdate = { id: StepId; status: StepStatus; detail: string }`
- `type ManualDetails = { address: string; username: string; password: string }`
- `interface CameraSource { frame: Size; connect(on: (u: StepUpdate) => void): () => void; connectManual(d: ManualDetails, on: (u: StepUpdate) => void): () => void; onHit(listener: (framePoint: Point) => void): () => void }` — returned functions cancel
- `type SimulatedCamera = CameraSource & { scene: Scene; fireTestShot(): void }`; `createSimulatedCamera(options?: { stepMs?: number; random?: () => number }): SimulatedCamera`
- `type Scene = { toFrame: Homography /* unit square -> frame */; paper: Quad; rings: { centre: Point; radius: number; filled: boolean }[] /* unit square */ }`; `ringPoints(centre, radius, steps = 64): Point[]`

Simulated frame is 2560×2780 (the design's 350×380 view). `paper` is the design's sheet `(82,66) (276,44) (294,272) (62,236)` scaled by `2560/350`. Test shots land at unit `(0.62, 0.66)` ± 0.05 each way. Step details reuse the design's wording ("192.168.1.64 did not respond", "Looking for ONVIF cameras…", "Waiting for the first frames").

- [ ] **Step 1: Write the failing tests** (`vi.useFakeTimers()`, `stepMs: 10`)

```ts
it('fails the saved camera, finds one, then gets video', () => {
  const seen: string[] = [];
  createSimulatedCamera({ stepMs: 10 }).connect((u) => seen.push(`${u.id}:${u.status}`));
  vi.runAllTimers();
  expect(seen).toEqual(['saved:working','saved:failed','discover:working','discover:done','video:working','video:done']);
});
it('goes straight to video after manual entry', () => { /* connectManual -> ['video:working','video:done'] */ });
it('stops reporting once cancelled', () => { /* cancel() then runAllTimers: no further updates */ });
it('sends test shots in frame pixels until unsubscribed', () => {
  const cam = createSimulatedCamera({ random: () => 0.5 });
  const got: Point[] = [];
  const off = cam.onHit((p) => got.push(p));
  cam.fireTestShot();
  off();
  cam.fireTestShot();
  expect(got).toEqual([applyHomography(cam.scene.toFrame, { x: 0.62, y: 0.66 })]);
});
```

- [ ] **Step 2:** `npm test` — expected FAIL.
- [ ] **Step 3: Implement the three files** with `setTimeout` chains.
- [ ] **Step 4:** `npm test && npm run typecheck` — expected PASS.
- [ ] **Step 5:** Commit `feat: add simulated camera`.

### Task 4: App state

**Files:** Create `src/store/reducer.ts`, `src/store/AppStore.tsx`; test `src/store/__tests__/reducer.test.ts`; delete `src/store/.gitkeep`.

**Consumes:** Tasks 1–3.

**Produces:**
- `type Setup = { distanceM: number; caliberId: CaliberId; customMm: number | null }`
- `type AppState = { setup: Setup | null; calibration: Calibration | null; log: HitLog; strings: Hit[][] /* cleared strings */; perGroup: number /* 5 */; aim: Point | null; clickUnit: ClickUnit /* 'moa' */; notes: string }`, `initialState`
- `type Action =` `setupSaved{setup}` | `calibrated{calibration}` | `hitDetected{framePoint}` | `hitAdded{point}` | `hitMoved{id,point}` | `hitDeleted{id}` | `hitReordered{id,step}` | `undone` | `cleared` | `perGroupChanged{perGroup}` | `aimSet{point}` | `clickUnitSet{unit}` | `notesChanged{notes}` (discriminated on `type`)
- `reducer(state, action): AppState`; `currentSession(state): SessionRecord | null` (cleared strings plus live hits; `label` "Today · N m")
- `AppStoreProvider`, `useAppStore(): { state: AppState; dispatch: Dispatch<Action>; camera: SimulatedCamera }` — the provider creates one camera and turns `onHit` into `hitDetected`

- [ ] **Step 1: Write the failing tests** (`cal` as in Task 1; `ready = run(setupSaved, calibrated(cal))`, `run` folds actions over `initialState`)

```ts
it('maps a detected hit onto the target', () => {
  const s = reducer(ready, { type: 'hitDetected', framePoint: { x: 600, y: 600 } });
  expect(s.log.hits[0].x).toBeCloseTo(200, 6);
});
it('ignores hits before calibration', () => { /* hitDetected on initialState leaves hits empty */ });
it('clear keeps calibration, saves the string and cannot be undone', () => {
  const s = reducer(reducer(oneHit, { type: 'cleared' }), { type: 'undone' });
  expect(s.log.hits).toEqual([]);
  expect(s.strings).toHaveLength(1);
  expect(s.calibration).toEqual(cal);
});
it('clear with no hits adds no string', () => { /* strings stays [] */ });
it('recalibrating saves hits and resets the aim', () => {
  const s = reducer({ ...oneHit, aim: { x: 1, y: 1 } }, { type: 'calibrated', calibration: { ...cal, widthCm: 80 } });
  expect(s.log.hits).toEqual([]);
  expect(s.strings).toHaveLength(1);
  expect(s.aim).toBeNull();
});
it('keeps shots per group between 2 and 20', () => { /* 1 -> 2, 99 -> 20 */ });
```

- [ ] **Step 2:** `npm test` — expected FAIL.
- [ ] **Step 3: Implement the reducer and provider.** `cleared` and `calibrated` both move non-empty `log.hits` to `strings` and reset to `emptyLog`.
- [ ] **Step 4:** `npm test && npm run typecheck` — expected PASS.
- [ ] **Step 5:** Commit `feat: add app state`.

### Task 5: Look and shared components

**Files:** Modify `src/constants/theme.ts`, `src/app/_layout.tsx`, `app.json`, `AGENTS.md`, `package.json`; create `src/components/{Screen,Button,Field,Segmented,BottomSheet,ProgressHeader}.tsx`; delete `src/components/.gitkeep`.

**Consumes:** `AppStoreProvider`.

**Produces:**
- `Colors`: background `#0f1311`, surface `#1a201d`, border `#2e3833`, borderStrong `#4a574f`, text `#f2f5f3`, muted `#a9b5ae`, accent `#ffb000`, onAccent `#161000`, accentDim `#6b4a00`, ok `#63d39a`, okSurface `#1f3a2b`, fail `#ff8a78`, failSurface `#3d201c`, paper `#e8e3d3`, ink `#222222`, hit `#ff1f14`, noticeSurface `#17301f`, noticeBorder `#2f6a47`, noticeText `#a8ecc6`
- `Fonts = { body: 'Inter_400Regular', medium: 'Inter_500Medium', semibold: 'Inter_600SemiBold', heading: 'SpaceGrotesk_700Bold' }`
- `Screen({ title?, subtitle?, header?, footer?, children })` — insets, scrolls when content is taller than the display
- `Button({ label, onPress, variant?: 'primary' | 'secondary' | 'outlineAccent', disabled?, flex? })`, min height 52
- `Field({ label, ...TextInputProps })`
- `Segmented<T>({ options: { value: T; label: string }[], value: T, onChange })`
- `BottomSheet({ visible, onClose, title, children })` — RN `Modal` (Android back calls `onClose`), keyboard-avoiding and scrollable
- `ProgressHeader({ step }: { step: 0 | 1 | 2 | 3 })` — Connect, Setup, Calibrate, Shoot; earlier steps ticked; current one pulses unless reduce motion is on

- [ ] **Step 1:** `npx expo install expo-keep-awake @expo-google-fonts/inter @expo-google-fonts/space-grotesk`
- [ ] **Step 2: Implement theme and components** from the design's measurements. The layout loads the fonts with `useFonts`, holds the splash screen until loaded or failed, wraps the stack in `AppStoreProvider`, and drops the single `Stack.Screen`.
- [ ] **Step 3:** In `app.json` set `userInterfaceStyle` to `dark` and both `#000000` backgrounds to `#0f1311`. In `AGENTS.md` replace the OLED-black line with: "Dark theme from the design; colours live in `src/constants/theme.ts`".
- [ ] **Step 4:** `npm run typecheck && npm run lint && npm test` — expected no errors.
- [ ] **Step 5:** Commit `feat: add design theme and shared components`.

### Task 6: Splash, manual entry and setup (screens 1–3)

**Files:** Replace `src/app/index.tsx`; create `src/components/StepCard.tsx`.

**Consumes:** `useAppStore`, `camera.connect` / `connectManual`, `parsePositive`, `CALIBERS`, Task 5 components.

**Produces:** `StepCard({ title, detail, status: StepStatus, onPress? })`; dispatches `setupSaved`; navigates to `/calibrate/shape`.

- [ ] **Step 1: Implement the screen** from `Main`, `Connect` and `Setup`:
  - Connect runs on mount and is cancelled on unmount. Four cards: Saved camera, Searching the network, Video check, Shooting setup. Label "Simulated camera" under the intro.
  - "Enter camera details" cancels the run and opens the manual sheet. "Connect and check video" (disabled while the address is blank) runs `connectManual`; "Search again" restarts `connect`.
  - `video:done` opens the setup sheet; a closed sheet reopens from the Shooting setup card.
  - Distance field with 100/200/300/500/600 chips; caliber as a list of the five options; "Custom bullet diameter" shows a mm field. "Continue to calibration" is disabled until `parsePositive` accepts the distance (and diameter, if custom). Prefill from `state.setup`.
  - No "Preview: camera found" link.
- [ ] **Step 2:** `npm run typecheck && npm run lint` — expected no errors.
- [ ] **Step 3:** Commit `feat: add connect and setup screen`.

### Task 7: Calibration (screens 4–5)

**Files:** Create `src/app/calibrate/shape.tsx`, `src/app/calibrate/size.tsx`, `src/components/{TouchSurface,FrameView,TargetView}.tsx`.

**Consumes:** Task 1, `Scene`, `ringPoints`, `useAppStore`.

**Produces:**
- `TouchSurface({ width, height, onStart?, onMove?, onEnd?, onTap?, children })` — View responder props reporting `locationX/Y`; children have `pointerEvents="none"`
- `FrameView({ scene, frame, width, viewBox?, children? })` — the captured frame as SVG in frame coordinates
- `TargetView({ calibration, scene, width, hits?, selectedId?, aim?, children? })` — corrected target: scene points go through `compose(frameToTarget(calibration), scene.toFrame)`, then mm to view scale; height follows the target's aspect, capped to the width. Hits are numbered red dots at 50% opacity, newest ringed white, selected ringed accent
- The shape screen passes `shape` and `handles` to size as route params (JSON string for handles)

- [ ] **Step 1: Shape screen** (`Shape`): Square / Rectangle / Circle segmented control, resetting handles to the design's defaults scaled by `2560/350`. Drag picks the nearest handle within 34 view px and applies `moveHandle`; a magnifier (`FrameView` with a small `viewBox`) shows while dragging. "Retake frame" resets the handles. Prefill from `state.calibration`. Redirect to `/` if `state.setup` is null.
- [ ] **Step 2: Size screen** (`Size`): width and height fields (a square keeps them equal; a circle's are its diameters), live `TargetView` preview, sharpness notice "Sharp enough: a {bullet} mm hole is about {n} pixels wide." or, below `MIN_PIXELS_PER_HOLE`, a warning in the fail colours suggesting moving the camera closer. "Start camera" is disabled until both parse; it dispatches `calibrated`, then `router.dismissAll()` if `router.canDismiss()`, then `router.replace('/live')`. "Adjust shape" goes back.
- [ ] **Step 3:** `npm run typecheck && npm run lint` — expected no errors.
- [ ] **Step 4:** Commit `feat: add target calibration screens`.

### Task 8: Live view (screen 6)

**Files:** Create `src/app/live.tsx`.

**Consumes:** `TargetView`, `TouchSurface`, `BottomSheet`, `groupHits`, `pickHit`, reducer actions, `camera.fireTestShot`, `useKeepAwake`.

- [ ] **Step 1: Implement** from `Live`: header with distance and caliber, "● Simulated", Sessions link; target; hint line with the design's wording; group cards newest first ("—" and "needs 2 shots" for one hit; "No hits yet" card when empty); shots-per-group stepper; Add / Undo / Clear, or Delete / Move / Earlier / Later while a hit is selected; Recalibrate (`push`) and Sight correction; "Test shot" button. Add and Move wait for a tap on the target. A selected hit shows a magnified inset. Tapping uses `pickHit` with radius 22 view px converted to mm. Clear asks first with the design's sheet. Undo is disabled when there is nothing to undo. Redirect to `/` if setup or calibration is null.
- [ ] **Step 2:** `npm run typecheck && npm run lint` — expected no errors.
- [ ] **Step 3:** Commit `feat: add live view`.

### Task 9: Sight correction and sessions (screens 7–8)

**Files:** Create `src/app/sight.tsx`, `src/app/sessions.tsx`.

**Consumes:** `sightGroup`, `sightCorrection`, `currentSession`, `EXAMPLE_SESSIONS`, `bestMoa`, `shotCount`, `TargetView`.

- [ ] **Step 1: Sight screen** (`Sight`): target with the group's hits, dashed line from aim to group centre; tapping sets `aimSet` (default: target centre); "Group N · n shots · D m"; "Group centre: X mm right/left, Y mm low/high"; two click cards; 1/4 MOA / 0.1 MRAD control; "Tap the target to set your aim point". With no hits: "Shoot a group first." and the back button.
- [ ] **Step 2: Sessions screen** (`Sessions`): current session first (if it has shots), then the examples with an "Example" tag; thumbnail, label, caliber and shot count, best group MOA or "—"; notes field bound to `notesChanged`; disabled "Save and share target image (coming later)"; "Back to live view".
- [ ] **Step 3:** `npm run typecheck && npm run lint && npm test` — expected no errors.
- [ ] **Step 4:** Commit `feat: add sight correction and sessions screens`.

### Task 10: Whole-flow check

**Files:** Modify `README.md` (what is simulated, how to try it).

- [ ] **Step 1:** `npx expo export --platform android --output-dir <scratchpad>/export` — expected bundle written without errors.
- [ ] **Step 2:** If a device or emulator is available (`~/Android/Sdk/platform-tools/adb devices`), walk connect → setup → each shape → live (test shots, edit, clear, recalibrate) → sight → sessions, checking Android back at each popup and screen. None was attached or configured on 2026-12-17; if still none, report the walkthrough as not done and give the user the steps.
- [ ] **Step 3:** Commit `docs: describe the simulated app`.
