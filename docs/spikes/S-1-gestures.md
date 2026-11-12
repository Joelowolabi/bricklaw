# Spike S-1: can a pinch be steady enough to place elements?

**Question (TRD §9):** Can pinch position be made steady enough to place elements?
**Feeds:** OD-6 (are gestures a launch must-have), the TR-P3 frame-rate target, and the V-3 / UT-4 usability check.
**Status:** Done. Decision: build MS-5 and ship gestures labelled "Experimental" (see Decision). V-3 (5 people) is postponed: there is only one tester for now.
**Tester limit (2026-11-12):** all results come from one person, who has also practised the most. They show that gestures *can* work, not that they're easy for newcomers. Until V-3 runs with other people, gestures should ship labelled "Experimental" (the borderline path below, OD-6).
**Scope change (2026-11-12):** testing on one device only. The other two devices are dropped. This means the results say nothing about slower machines. The 30 fps here is the camera's limit, not proof that weaker laptops keep up, so at launch gesture mode must check the frame rate and step back cleanly when it's too low (TR-P3).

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

Originally planned for 3 devices. Now run on one laptop only (see the scope change above).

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
| 1 | Windows laptop, Chrome 157 (device not named) | good | Graphics chip | 29.9 | 10.6 | not run | 17 of 17 | 8.0 s | Page v1. See run 1 notes |
| 2a | Same laptop, Chrome 157 (device not named) | good | Graphics chip | 29.9 | 17.4 (whole run) | not run | 16 of 16 | 4.1 s | Page v2. See run 2 notes |
| 2b | Same laptop | dim | Graphics chip | 29.9 | 17.4 (whole run) | 5.6 → 5.1 px (slider 1.1) | 7 of 7 | 7.6 s | Page v2. See run 2 notes |
| 3 | | good | | | | | | | |
| 4 | | dim | | | | | | | |
| 5 | | good | | | | | | | |
| 6 | | dim | | | | | | | |

<!-- Paste each "Copy results" JSON below its run number. -->

### Run 1 notes (2026-11-12, page v1)

The page logged 22 trials, but 5 were duplicates. On page v1, a successful drop left the box grabbable for 0.7 s, and grabbing and dropping it again in that window recorded the same trial again: same counts, under 0.6 s apart (trials 3–4, 5–6, 8–9 and 18–20). Fixed in page v2. The numbers below count the 17 real trials.

| Measure | Result | Against threshold |
|---|---|---|
| Frames per second | 29.9 (camera limit) | Pass (≥ 24) |
| Detection time | 10.6 ms median, graphics chip | Plenty of headroom |
| Model download and start | 7.46 MB, 0.2 s (cached) | Fine |
| Trials under 60 s | 17 of 17; median 8.0 s; fastest 4.4 s; slowest 55.7 s | Pass for this person |
| Lost mid-drag | 1 in 17 | Pass |
| Wrong grabs (pinch not on the box) | 20 in 17 trials, 1.2 per trial; one trial had 8 | Watch |
| Dropped off target | 16 in 17 trials, 0.9 per trial | Watch |
| Clean trials (no wrong grab, no drop) | 6 of 17 | – |
| Still-hand wobble | Not run | Missing |

**Reading:** the hardware side passes comfortably. Hand tracking runs at the camera's full 30 frames per second, using about a third of each frame's time. Every trial finished well inside 60 s, so for this person moving an element by hand works.

The weak point is precision at the moment of grabbing and letting go. Wrong grabs and drops off target happen about once per trial. The likely cause is that closing and opening the fingers moves the pinch point itself: opening the fingers shifts the midpoint between thumb and index finger by several pixels, enough to miss a target that allows 28 px.

**Changes in page v2:**
- A grab is tested where the pinch began closing (100 ms earlier).
- A drop lands where the hand was before the fingers started opening (120 ms earlier).
- A placed box can't be grabbed again until the next trial.
- Results now include `pageVersion` and both look-back settings.

Checked with a scripted hand: a drop with 40 px of finger-opening drift now lands on target, and a re-grab after success records nothing.

**Next runs:**
- Repeat on this laptop with page v2. If wrong grabs and drops fall clearly, the look-back is the fix to carry into MS-5.
- Run in dim light.
- Run the 3-second steadiness test.
- Type the device name before copying the results.

### Run 2 notes (2026-11-12, page v2)

23 trials: 16 in good light, then 7 in dim light. No duplicates this time.

| Measure | Run 1 (v1, good) | Run 2 good (v2) | Run 2 dim (v2) |
|---|---|---|---|
| Trials under 60 s | 17 of 17 | 16 of 16 | 7 of 7 |
| Median time | 8.0 s | 4.1 s | 7.6 s |
| Wrong grabs per trial | 1.2 | 1.1 | 0.3 |
| Drops off target per trial | 0.9 | 0.6 | 0.6 |
| Clean trials | 6 of 17 (35%) | 8 of 16 (50%) | 6 of 7 (86%) |
| Lost mid-drag | 1 | 0 | 0 |

**Reading:**
- Page v2 helped. Over the whole run, drops went from 0.9 to 0.6 per trial, clean trials from 35% to 61%, and the median time halved.
- The problems are now bunched into a few bad trials rather than spread across all of them. In good light, trials 8, 9 and 16 hold 11 of the 18 wrong grabs. In dim light, every miss is in the last trial. The first good-light trial (54 s) was probably still practice.
- Dim light didn't break tracking: still 30 fps, and nothing was lost mid-drag. Detection took longer (17.4 ms against 10.6 ms) but is still well inside the frame budget.
- The device name is still empty in the results.
- Run 2 trials were done with the first smoothing slider at 4.0, the *least* smoothing. The slider was labelled "Steadiness", which reads backwards (a higher value means a looser cursor). It's now relabelled "Looseness". The results JSON still calls it `steadiness`.

**Steadiness test (dim light, slider at 1.1):** 5.6 px raw → 5.1 px smoothed. That's borderline (4–8 px), and smoothing only took off about 10%. Two reasons it still doesn't block:
- Precision for real work is set by the target, which allows 28 px either way, and drops fell anyway.
- A slow, natural hand sway is too low-frequency for any filter to remove without adding lag.

An optional retest at 0.3 would show whether the smoothed figure can get under 4 px.

A 24th trial (306 s, 10 drops) was left open while the smoothing settings were changed and the steadiness test was run. It's left out of the figures above.

**Verdict for this laptop and this person:** frame rate, completion and tracking loss pass. Wobble is borderline. Precision is good enough after the v2 fix. One device and one tester means the result can't be generalised (see the scope notes at the top).

## Decision

**Decided 2026-11-12: Borderline path. Build MS-5 and ship gesture mode labelled "Experimental" (OD-6 closed for launch).**

Why:
- On the one laptop tested, the hardware, completion and tracking checks pass, and precision is good enough with the v2 look-back.
- Wobble is borderline.
- Only one device and one tester, so nothing can be generalised.

What this means for MS-5:
- Carry over from the spike: the One Euro filter, the pinch thresholds (0.35 to grab, 0.5 to release, 2 frames to confirm), the 300 ms grace, the 15% inset, and the 100 ms grab look-back and 120 ms release rollback.
- Gesture mode checks its own frame rate on start and steps back to mouse and keyboard with a plain message when it's too slow (TR-P3). That covers the untested slower machines.
- The "Experimental" label sits on the gesture toggle and in the docs. Mouse and keyboard stay the main way in.
- Update the loading copy to say 7.46 MB (not 3.4 MB).
- Remove the label once V-3 runs with 5 other people and 4 of 5 finish UT-4.

The options considered were:

- **Pass:** build MS-5 as planned. Gestures stay a launch must-have, subject to V-3 with 5 people.
- **Borderline:** build MS-5, but label it "Experimental" at launch (OD-6).
- **Fail:** cut MS-5 to a recorded demo only, which saves about 25 hours.
