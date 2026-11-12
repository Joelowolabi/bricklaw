# Spike S-1: can a pinch be steady enough to place elements?

**Question (TRD §9):** Can pinch position be made steady enough to place elements?
**Feeds:** OD-6 (are gestures a launch must-have), the TR-P3 frame-rate target, and the V-3 / UT-4 usability check.
**Status:** Test page built and checked with scripted hands. **Waiting for real-camera runs.**

## How to run it

```bash
npm run dev --prefix apps/playground
```

Open `http://localhost:5173/spike-s1.html` in Chrome or Edge (not the Claude app's browser pane, which blocks cameras).

1. Type the device name. Pick the lighting.
2. Turn on gesture mode and allow the camera.
3. Practise freely for 2 minutes (UT-4 rule).
4. Hold one pinched hand still and press **Measure steadiness (3 s)**.
5. Run 5 trials: pinch the box, drop it on the dashed target.
6. Press **Copy results** and paste the JSON under the matching run below.
7. Repeat in dim light (one lamp off, or the blinds closed).

Run this on 3 devices: ideally a mid-range laptop, an older or low-power laptop, and a desktop with a USB webcam.

## What the page does

- **Hand tracking:** MediaPipe Hand Landmarker (`@mediapipe/tasks-vision` 1.2.3, Apache-2.0), with one hand and the float16 model. It runs on the graphics chip and falls back to the processor.
- **Cursor:** follows the point midway between thumb tip and index tip, mirrored. The outer 15% of the camera frame is ignored, so stage edges can be reached without the hand leaving the frame.
- **Smoothing:** One Euro filter (Casiez et al., 2012). It can be turned on and off, and both of its settings can be adjusted. A small red dot shows the raw position, for comparison.
- **Grab:** the gap between thumb and index finger, divided by palm length (so distance from the camera doesn't matter).
  - The hand grabs when the ratio stays below 0.35 for two frames in a row.
  - It lets go only when the ratio rises above 0.5. The space between the two numbers stops the grip from flickering.
- **Tracking loss:** the hand can vanish for up to 300 ms without losing its grip. After that the drag is cancelled and the box springs back to where it started, so it's never left half-moved (PR-07).
- **Privacy:** video frames and hand points never leave the browser. The only downloads are the model (from Google's model storage) and the runtime (from this server).

## Already verified (no camera)

| Check | Result |
|---|---|
| Logic tests: pinch ratio, mapping, grab/release thresholds, one-frame flicker ignored, 300 ms grace then cancel, smoothing halves wobble yet follows a 300 px move | 6 tests pass (`test/gesture-logic.test.ts`) |
| Scripted hand on the real page: hover, grab, drag, drop on target | Trial recorded |
| Scripted tracking loss mid-drag | Box returned home; panel showed "Hand not in view" |
| Camera blocked | "Camera access was blocked" message, with a Try again button |
| Model download | 7.46 MB (the design system's loading example said 3.4 MB, so update that copy) |
| Tracker start-up, graphics chip, after download | 334 ms in the Claude app browser |

## Pass thresholds

| Measure | Pass | Borderline | Fail |
|---|---|---|---|
| Frames per second, mid-range laptop | ≥ 24 | 15–23 | < 15 |
| Still-hand wobble, smoothed | ≤ 4 px | 4–8 px | > 8 px |
| Trial completion (after 2 min practice) | 4 of 5 within 60 s | 2–3 of 5 | ≤ 1 of 5 |
| Lost mid-drag | ≤ 1 per 5 trials | 2–3 | > 3 |

These numbers are proposals. TR-P3 says to set the frame-rate target at the lowest rate where 4 of 5 testers complete UT-4. Adjust them once there's data.

## Runs

| # | Device | Lighting | Graphics chip or processor | FPS | Detect ms | Wobble raw → smoothed | Trials ≤ 60 s | Median time | Notes |
|---|---|---|---|---|---|---|---|---|---|
| 1 | | good | | | | | | | |
| 2 | | dim | | | | | | | |
| 3 | | good | | | | | | | |
| 4 | | dim | | | | | | | |
| 5 | | good | | | | | | | |
| 6 | | dim | | | | | | | |

<!-- Paste each "Copy results" JSON below its run number. -->

## Decision

*To fill in after the runs.*

- **Pass:** build MS-5 as planned. Gestures stay a launch must-have, subject to V-3 with 5 people.
- **Borderline:** build MS-5, but label it "Experimental" at launch (OD-6).
- **Fail:** cut MS-5 to a recorded demo only, which saves about 25 hours.
