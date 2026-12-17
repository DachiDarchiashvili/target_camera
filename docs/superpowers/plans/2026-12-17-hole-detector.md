# Hole Detector Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A pure TypeScript detector that turns a stream of grey pictures of the straightened target into new bullet-hole positions.

**Architecture:** Grey-image helpers (`src/domain/grey.ts`) feed a stateless-looking `step` function (`src/domain/detector.ts`) that keeps its state in a plain object. No React, no native code. Wiring to the camera and live screen is a later plan.

**Tech Stack:** TypeScript strict, Vitest (node).

**Spec:** `docs/superpowers/specs/2026-12-17-hole-detection-design.md`

## Global Constraints
- Plain TS under `src/domain`, no React imports.
- Dark holes on light paper only. Hole positions come out in grid pixels; converting to millimetres is the caller's job.
- Thresholds live in one `DetectorConfig` object. Defaults: darker by 25 grey levels, area 0.4–2.5× expected, circularity above 0.6, 4 frames to confirm, pause above 15% changed pixels, shift search ±3 px, 5 frames to build the reference.
- Expected hole diameter in grid pixels is 8 by default; `gridFor(widthMm, heightMm, caliberMm)` sizes the grid so a hole is about 8 px, long side capped at 400.

## Review Focus
- A frame that is all noise (±6 levels) must never produce a hit.
- A hole seen in one or two frames then gone must not become a hit.
- A hit already accepted must not be reported again, including when the picture shifts by 2 px.
- A person-sized dark blob (over 15% of pixels) pauses detection, and holes appearing while paused are not lost once it clears.
- A global brightness change of ±30 levels must not create hits.

---

### Task 1: Grey image helpers

**Files:**
- Create: `src/domain/grey.ts`
- Test: `src/domain/__tests__/grey.test.ts`

**Interfaces:**
- Produces:
  - `type Grey = { width: number; height: number; data: Uint8Array }`
  - `estimateShift(ref: Grey, frame: Grey, max: number): { dx: number; dy: number; atEdge: boolean }` — the integer shift (within ±max) that, applied to `frame`, best matches `ref` by mean absolute difference over the overlapping area; `atEdge` true when |dx| or |dy| equals max.
  - `meanOffset(ref: Grey, frame: Grey, dx: number, dy: number): number` — median of (ref − shifted frame) over the overlap, so a few dark spots do not move it.
  - `type Blob = { x: number; y: number; area: number; width: number; height: number }` (x, y = centroid)
  - `findBlobs(mask: Uint8Array, width: number, height: number): Blob[]` — 4-connected components of non-zero pixels.

- [ ] **Step 1: Write the failing tests.** Names: `finds a shift of (2,-1)`, `reports atEdge when the best shift is the limit`, `median offset ignores a small dark spot`, `findBlobs returns centroid, area and box of two separate squares`, `findBlobs does not join diagonal neighbours`. Use a helper that paints a grey image from a function and deterministic pseudo-noise (a seeded LCG, not `Math.random`).
- [ ] **Step 2:** Run `npx vitest run src/domain/__tests__/grey.test.ts` — Expected: FAIL, module not found.
- [ ] **Step 3:** Implement the four exports in `src/domain/grey.ts`. Flood fill with an explicit stack (no recursion).
- [ ] **Step 4:** Same command — Expected: PASS.
- [ ] **Step 5:** `git add src/domain/grey.ts src/domain/__tests__/grey.test.ts && git commit -m "feat: grey image helpers for hole detection"`

### Task 2: Detector core

**Files:**
- Create: `src/domain/detector.ts`
- Test: `src/domain/__tests__/detector.test.ts`

**Interfaces:**
- Consumes: `Grey`, `estimateShift`, `meanOffset`, `findBlobs` from Task 1.
- Produces:
  - `type DetectorConfig` (fields: `darker`, `holePx`, `minArea`, `maxArea`, `minRound`, `confirmFrames`, `pauseFraction`, `maxShift`, `referenceFrames`)
  - `defaultConfig(holePx?: number): DetectorConfig`
  - `type DetectorStatus = 'learning' | 'watching' | 'paused'`
  - `type Detector` (plain data: config, reference, candidates, status, steady count)
  - `createDetector(config: DetectorConfig): Detector`
  - `step(d: Detector, frame: Grey): { detector: Detector; hits: { x: number; y: number }[] }`
  - `gridFor(widthMm: number, heightMm: number, caliberMm: number): { width: number; height: number }`

- [ ] **Step 1: Write the failing tests** (all frames generated: light paper level 200 plus ±6 noise):
  - `learns a reference from the first frames and reports no hits on noise` (status goes `learning` → `watching`)
  - `reports one hit at the dot's centre after 4 frames, not before` (dot of 8 px diameter, level 40; hit within 1 px)
  - `ignores a dot that vanishes after 2 frames`
  - `does not report an accepted hole again`
  - `reports two dots as two hits, in the order they appeared`
  - `gridFor sizes the grid so a 6.5 mm hole is about 8 px` (e.g. 105×140 mm target gives width ≈ 8/6.5×105 ≈ 129, height ≈ 172) and `caps the long side at 400` (a 1000 mm target).
- [ ] **Step 2:** `npx vitest run src/domain/__tests__/detector.test.ts` — Expected: FAIL, module not found.
- [ ] **Step 3: Implement.** Reference = per-pixel mean of the first `referenceFrames` frames. Each later frame: shift and offset against reference, mask = pixels where `ref − frame − offset > darker`, `findBlobs`, keep blobs with `minArea ≤ area ≤ maxArea` and roundness (area ÷ box area × 4/π, close to 1 for a disc) above `minRound`. A candidate is kept by matching a blob centroid within `holePx/2`; a candidate reaching `confirmFrames` consecutive sightings becomes a hit and its pixels (blob box plus 2 px) are copied from the frame into the reference.
- [ ] **Step 4:** same command — Expected: PASS.
- [ ] **Step 5:** commit `feat: hole detector core`.

### Task 3: Robustness (shake, light, people)

**Files:**
- Modify: `src/domain/detector.ts`
- Test: `src/domain/__tests__/detector.test.ts`

**Interfaces:**
- Consumes: Task 2 exports. Produces: no new names; `step` now also sets status `paused` and, when paused, returns no hits.

- [ ] **Step 1: Write the failing tests:** `ignores a whole-picture brightness change of -30 levels`; `does not repeat an accepted hit when the picture shifts by 2 px`; `pauses when more than 15% of pixels change and resumes after 4 steady frames`; `still finds a hole that appeared while paused once the blob clears` (the hole is present in the first steady frame after the person leaves); `pauses when the best shift is at the search limit` (a 4 px shift with max 3).
- [ ] **Step 2:** run the test file — Expected: FAIL on the five new tests only.
- [ ] **Step 3:** Add the pause rule (changed-pixel fraction over `pauseFraction`, or `atEdge`), the steady-frame counter (4 steady frames to resume, candidates reset on pause), and make sure shift/offset are applied before the mask.
- [ ] **Step 4:** `npm test && npm run typecheck && npm run lint` — Expected: all pass.
- [ ] **Step 5:** commit `feat: detector pauses and tolerates shake and light changes`.
