# Biallistics state sharing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans.

**Goal:** Biallistics can silently read the aim point, the last group's shots and their offsets from the aim.
**Architecture:** Pure snapshot builder in `src/domain/handoff.ts`; native snapshot file + content provider in `modules/camera-native`; an effect in `AppStore` publishes it.
**Spec:** `docs/superpowers/specs/2026-12-17-biallistics-state-design.md`

## Global Constraints
- Metric only. Right and up positive in the snapshot. Domain code has no React.
- Only `com.dachi.biallistics` (and this app, and `com.android.shell` in debuggable builds) may read.

## Review Focus
- A partial group is reported with `complete: false`.
- No shots: `group` is null, `aim` is the aim for the next shot.
- Not calibrated: `available: false`, nothing else needed.
- A caller that is not allowed gets an exception, not data.

### Task 1: Snapshot builder
**Files:** Create `src/domain/handoff.ts`, `src/domain/__tests__/handoff.test.ts`.
**Produces:** `handoffSnapshot(input: { setup; calibration; hits: Hit[]; perGroup: number; aims: AimEntry[]; now: Date }): Snapshot` (types `Snapshot`, `SnapshotShot` exported).
- [ ] Tests first: `is not available before setup and calibration`; `has no group before the first shot and uses the next shot's aim`; `reports the last group with offsets right and up positive` (aim (100,100), shot at (110,90) → rightMm 10, upMm 10); `converts offsets to mrad and moa at the distance`; `marks a partial group incomplete and a full one complete`; `uses the aim in force for the last group, not the latest aim`; `numbers shots overall`.
- [ ] Run, expect FAIL; implement; run, expect PASS. Commit `feat: snapshot of the shooting state for Biallistics`.

### Task 2: Native snapshot file and provider
**Files:** Create `modules/camera-native/android/src/main/java/expo/modules/cameranative/StateProvider.kt`; modify `AndroidManifest.xml`, `CameraNativeModule.kt`, `src/native/cameraNative.ts`.
- [ ] `publishState(json: String)` (AsyncFunction): atomic write to `filesDir/biallistics-state.json`. `StateProvider` (exported, authority `${applicationId}.state`): `query` returns one row, column `json`; caller check as in the spec; before any snapshot it returns `{"version":1,"available":false}`. Other provider methods return null/0.
- [ ] Build x86_64 debug; install; verify with `adb shell content query`.

### Task 3: Publish from the app, contract doc
**Files:** Modify `src/store/AppStore.tsx`; create `docs/biallistics-interface.md`.
- [ ] Effect: build the snapshot from state, `JSON.stringify` it without the timestamp to detect change, debounce 500 ms, call `cameraNative?.publishState`.
- [ ] The doc: URI, caller rule, JSON schema with an example, a Kotlin client sketch, the `<queries>` entry Biallistics needs on Android 11+.
- [ ] `npm run typecheck && npm run lint && npm test`; emulator check; commit.
