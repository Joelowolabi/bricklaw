# UT-2: Gesture session with a real camera (recorded)

**Source:** `test 2.mp4`, 3 min 22 s, 2026-11-13. One tester (the builder), Chrome, laptop webcam, gesture mode on the whole time. Frames reviewed every 2 s. There is no audio.

## What worked
- The compact gesture bar sat above the layout and covered nothing. The camera dot showed on the hand button.
- Pinch-moves landed. Dish cards moved between positions, with the "Move to position 2 of 3" tag.
- The context switch (Slow) applied the light variants while gestures were on.
- Refused edits explained themselves ("Resize reverted. It broke Big enough to tap: size of 28 on #add-1…").

## Problems, most serious first
1. **Resize is close to unusable by hand.**
   - About 10 tries over 2 minutes.
   - Most were refused, because moving the hand up *shrinks* the button below the 32 px minimum.
   - The one that worked set an Add button to **170 px tall** (2:44). That's an absurd size, but nothing forbids it, since "Big enough to tap" only sets a minimum.
   - **Cause:** resize maps 1 px of size to every 2 px of vertical movement, with no snapping and no upper limit. The direction (up or down) isn't shown.
2. **The corner handle is hard to hit.** On a 32 px button the handle is tiny, and pinches near it often grabbed the whole dish card instead, starting a move (1:58, 2:00, 2:08, 2:30).
3. **The open-palm countdown starts while you prepare to pinch.** "Keep holding" appeared over elements several times (1:16–1:34, 3:12) because an open hand hovering before a pinch looks like a palm.
4. **"Hand not in view" flickers** when the hand is low in the frame (0:32–1:06).
5. **Old saved session.** The session restored from earlier testing still has 8 rules, with the header at the bottom and the total at the top. Returning visitors never see the two new rules, and there's no "start over" button.

## Fixed (2026-11-13)
- **Resize steps through allowed values.** The list comes from the element's rules: 32 → 36 → … → 96 for buttons, and 4/8/12/16/24/32 for gaps. It is capped (size 96, gap 48). The hand needs 36 px of movement per step, the mouse 20 px, and the keyboard moves one step per press. The label says "down: bigger, up: smaller" and shows when the largest or smallest allowed value is reached. A 170 px button can't happen any more, and shrinking stops at the minimum instead of being refused. Checked in the browser: a corner drag took a button from 32 to 56 px and all 10 rules passed.
- **Bigger corner target for the hand:** 28 px around the handle, up from 16.
- **Palm countdown:** it now runs only over empty canvas (not over an element or handle) and takes 2 s.
- **Start over:** a button at the bottom of the Rules panel resets the rules, context and layout to the sample project, as one undo step.
- **Help text in the gesture bar** now explains the corner, the direction and the 2-second palm.
- **Tests:** `test/ut2-resize.test.ts`, plus updated palm tests (77 playground tests).
- **Not yet retested** with a real camera.

## Suggested fixes (original)
- **Resize steps through allowed values:** each step of hand movement goes to the next allowed value (32 → 40 → 48…), with a sensible upper limit, a live "size 40 px ↑" label and an arrow showing which way grows.
- **Bigger handle when gestures are on:** a larger corner target, and a pinch near the corner counts as a resize, not a move.
- **Palm only over empty canvas:** the countdown starts only away from elements and handles, and takes longer (2 s).
- **"Start over" in the menu:** resets to the sample project, with a confirmation.
