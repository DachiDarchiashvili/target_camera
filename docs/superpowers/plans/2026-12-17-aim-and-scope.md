# Aim per group and scope suggestions Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox syntax.

**Goal:** Per-group aim points, miss display and scope-click suggestions for any click value, metric only.

**Architecture:** Pure functions in `src/domain/sight.ts` (aim list, click value, corrections), a reducer change, then two screens.

**Tech Stack:** TypeScript strict, Vitest, React Native.

**Spec:** `docs/superpowers/specs/2026-12-17-aim-and-scope-design.md`

## Global Constraints
- Metric only; MOA only as a display unit (`MM_PER_MOA_PER_M = 0.2909`). Default click value 0.1 mrad.
- Domain code has no React imports. Screens follow AGENTS.md (StyleSheet, Pressable ripple, theme tokens).

## Review Focus
- Changing shots-per-group after setting an aim must not move which shots the aim applies to.
- Setting aim in the middle of a group applies from the next group.
- A group with one shot shows no suggestion.
- Clicks of 0 show as "on target", not "0 clicks LEFT".

---

### Task 1: Domain

**Files:** Modify `src/domain/sight.ts`, `src/domain/__tests__/shooting.test.ts`; test `src/domain/__tests__/sight.test.ts`.

**Interfaces — Produces:**
- `type ClickValue = { unit: 'mrad' | 'moa'; value: number }`; `CLICK_PRESETS: ClickValue[]`; `DEFAULT_CLICK: ClickValue` (0.1 mrad); `clickLabel(c: ClickValue): string` ("0.1 mrad", "1/4 MOA", "1/8 MOA", "1/2 MOA", "1 MOA", "0.05 mrad").
- `clickSizeMm(c: ClickValue, distanceM: number): number`.
- `sightCorrection(centre, aim, distanceM, click)` returns the existing fields plus `mrad: { x: number; y: number }`, `moa: { x: number; y: number }` (signed angular error right/low) and `exact: { windage: number; elevation: number }` (unrounded clicks).
- `type AimEntry = { fromShot: number; point: Point }`; `aimForShot(plan: AimEntry[], shot: number, fallback: Point): Point`; `nextAimShot(shotCount: number, perGroup: number): number`; `setAim(plan: AimEntry[], fromShot: number, point: Point): AimEntry[]` (replaces an entry with the same `fromShot`, keeps sorted).
- `groupCorrections(groups: Group[], plan: AimEntry[], perGroup: number, fallback: Point, distanceM: number, click: ClickValue)` → `{ group: Group; aim: Point; correction: ReturnType<typeof sightCorrection> | null }[]` (null when the group has fewer than 2 shots).

- [ ] Write tests first: `0.1 mrad is 20 mm at 200 m`; `1/4 MOA is 14.5 mm at 200 m`; `1/8 MOA is half of 1/4 MOA`; `nextAimShot is the next multiple of perGroup, or the same when a group just finished`; `aimForShot uses the latest entry at or before the shot`; `setAim replaces an entry with the same fromShot`; `groupCorrections gives each group its own aim`; `groupCorrections is null for a one-shot group`; `sightCorrection reports angular error in mrad and moa`. Update the existing `ClickUnit` uses in `shooting.test.ts` to `ClickValue`.
- [ ] Run `npx vitest run src/domain` — Expected: FAIL.
- [ ] Implement. Run again — Expected: PASS. Commit `feat: per-group aim and scope click values`.

### Task 2: State

**Files:** Modify `src/store/reducer.ts`, `src/store/__tests__/reducer.test.ts`.

**Interfaces — Consumes:** Task 1. **Produces:** `AppState.aims: AimEntry[]` (replaces `aim`), `AppState.click: ClickValue` (replaces `clickUnit`, default `DEFAULT_CLICK`); actions `{ type: 'aimSet'; point: Point }` (computes `fromShot = nextAimShot(log.hits.length, perGroup)`) and `{ type: 'clickSet'; click: ClickValue }`.

- [ ] Tests first: `aimSet before any shot applies from shot 0`; `aimSet in the middle of a group applies from the next group`; `aimSet twice before shooting replaces the first`; `clear keeps the last aim as the aim from shot 0`; `recalibrating clears the aims`; `changing shots per group keeps the aim on the same shots`.
- [ ] Run, expect FAIL; implement; run `npm test` — Expected: PASS. Commit `feat: aim points per group in app state`.

### Task 3: Live screen

**Files:** Modify `src/app/live.tsx`.

- [ ] Add an **Aim** button (mode `'aim'`, hint "Tap where you are aiming. Applies from group N."), draw the aim crosshair for the next group to be shot over the target, and give each group card the miss line (cm, right/left, high/low), the angular line (mrad and MOA) and "Adjust: N clicks LEFT, M clicks UP (0.1 mrad)", or "On target" when both are 0, marked "so far" while the group is incomplete. No line for one-shot groups.
- [ ] `npm run typecheck && npm run lint && npm test` — Expected: clean. Emulator screenshot of the live screen. Commit `feat: set aim and see corrections on the live screen`.

### Task 4: Sight screen

**Files:** Modify `src/app/sight.tsx`.

- [ ] Use the shown group's own aim (no tapping to set it; caption says it was set before this group and is changed on the live view), show angular details in mrad and MOA, and replace the two-option click picker with the presets (two rows: mrad, MOA).
- [ ] `npm run typecheck && npm run lint && npm test` — Expected: clean. Emulator screenshot. Commit `feat: sight screen uses each group's aim and any click value`.
