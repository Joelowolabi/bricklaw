# UT-1: Playground usability review (recorded session)

**Source:** screen recording `testing 1.mp4`, 3 min 38 s, 2026-11-13. One tester (the builder), Chrome, laptop, gesture mode on for the first 1 min 50 s.
**Method:** frames reviewed every 2 seconds, with full-size checks of the key moments. There is no audio, so intent is inferred from what the tester did.
**Limit:** one person who knows the product. Treat this as an expert walkthrough, not proof of what new users will do.

## What happened, in short

The session opened with one rule already failing: **Spacing scale only** (the gaps on the screen, dish list and total were off the allowed 4–32 px scale). This was most likely left over from the last session (for example "Squeeze to 10 px" applied while the rule was off) and restored on load.

From then on, almost everything the tester tried was refused, *even though the tester's action didn't cause the failure*:

| Time | Tester did | Result |
|---|---|---|
| 0:00–1:48 | About 12 pinch-moves with gestures | Each one **"Reverted · Spacing scale only"** |
| 1:32–1:42 | Turned off all 8 rules, one by one | Edits finally went through |
| 1:50–2:36 | Moved cards by mouse with 0 rules; the header ended up at the bottom | Allowed: no rule protects the header's position |
| 2:38–2:46 | Turned rules back on, pressed **Re-resolve** | "No layout passes every rule". Only **Undo** offered |
| 3:00–3:12 | Tried every Audience and Network option | "No layout passes every rule" each time |
| 3:16–3:20 | Tried the prepared examples, then Re-resolve | "Example rejected" (spacing again), then a dead end |

![Dead end after re-resolve](ut-1/stuck-rule.png)

## Findings, most serious first

### 1. A rule that was already failing blocks every change (critical) — FIXED 2026-11-13
Done: parts a, b and c below (`src/repair.ts`, `session.ts`, the note actions in `main.ts`). Regression tests are in `test/ut1-stuck-rule.test.ts`. Checked in the browser by replaying the recorded state: a drag is kept with an "already failing" note, then Re-resolve snaps the gaps from 10 to 12 px and all 8 rules pass.
Suggestions still apply only when every rule passes (PR-05). They now say when the failure was already there and point to Re-resolve.
- **What:** if the layout already fails a rule, every move, example and context change is refused for that same rule. The messages say "It broke Spacing scale only", which blames the tester's move.
- **Why it matters:** the tester can't tell what is wrong or how to fix it. The only way out they found was to turn every rule off.
- **Root cause in code:**
  - `proposeEdit` and `applySuggestion` reject any result that fails *any* rule, including failures that were there before.
  - `resolve()` in core only swaps variants. It never touches gap values, so **Re-resolve can never fix a spacing failure**.
- **Fix:**
  - **a. Judge an edit by what it adds:** accept a move or example that adds no *new* failure. Keep the existing failure flagged.
  - **b. Snap off-scale gaps:** Re-resolve should round each gap to the nearest allowed value (10 → 8 or 12).
  - **c. Clearer message:** when a rule was already failing, say "Spacing was already failing before this move" and offer a **Fix spacing** button.

### 2. The gesture card covers the top of the screen (high) — FIXED 2026-11-13
Done: the card is now a compact bar (about 70 px tall) in the page flow above the notes and the layout, so it no longer floats over them. The how-to text sits behind an ⓘ button and opens by itself only the first time. The camera-on indicator is a pink dot on the top-bar hand tile, always in view (TR-V2). Checked in a 1280×680 window: the bar ends above the layout, with no overlap.
- **What:** with gesture mode on, the card sits on top of the phone screen. The header ("Mama Titi's Kitchen") is hidden for the whole gesture part (0:00–1:48).
- **Also:** the explanation messages ("Move reverted…") open in the same spot, so they were hidden too. The tester only saw a small pink "Reverted" tag on the card, with no reason.
- **Fix:** shrink the card into a small bar in the canvas corner (Experimental tag, status, camera thumbnail, Turn off). Show the long help only on first use or on demand. Keep notes above the screen, never under the card.

### 3. The keyboard hint bar sits on top of the screen (high) — FIXED 2026-11-13
Done: the hint sticks to the bottom edge of the canvas view instead of moving with the scroll, wraps instead of clipping, and hides while a drag is in progress. Checked: with a dish selected and the canvas scrolled, the hint stays at the bottom edge and doesn't cover the selected card.
- **What:** the floating "dish card #dish-1 · Drag or Alt ↑↓ move · Esc deselect" bar sits across the middle of the phone screen and covers the card being moved. It also clips at the left edge.
- **Fix:** pin it to the bottom edge of the canvas, below the phone screen, or show it only for a few seconds after a selection.

![Hint bar over the selected card](ut-1/hint-bar-overlap.png)

### 4. Gesture precision can't be judged from this run (high, retest) — PARTLY FIXED 2026-11-13
Done: the palm countdown runs only over the canvas. Still to do: a retest with a real camera.
- **What:** every gesture drop was reverted by finding 1, so it isn't clear whether pinch-moves would have worked.
- **Signals seen:**
  - The cursor often wandered off the phone screen.
  - "Holding" (the open-palm suggestion countdown) started several times by accident while the hand was outside the screen (0:52, 1:00).
  - "Hand not in view" appeared twice (0:12, 0:42).
  - The grab often landed on a neighbouring card.
- **Fix:** start the palm-hold countdown only over the canvas, and show a clearer "Hold to suggest" label. Retest gestures once finding 1 is fixed.

### 5. With all rules off, anything goes (medium) — FIXED 2026-11-13
Done: added the sample rules "Header on top" and "Checkout at the bottom".
- **What:** the header could be moved below the order total. That's expected with no rules, but it shows there's no rule keeping the header first and the checkout last.
- **Fix:** add an "Order stays fixed" rule for the header and checkout (on by default), or lock those two elements.

### 6. The right panel still scrolls on a smaller window (medium) — FIXED 2026-11-13
Done: passing and turned-off rules fold into one line each. Failing rules stay open.
- **What:** in a ~720 px-tall window, History and the last verdicts were cut off (2:52, 3:36). Each failing rule also expands to show its details, which pushes the list down.
- **Fix:** show failing rules expanded and fold the passing ones into a single "6 passing" line you can open.

### 7. Dragging selects text (low) — FIXED 2026-11-13
- **What:** at 2:08 a mouse drag highlighted "Total, 2 items" in blue.
- **Fix:** stop text selection on the phone screen while dragging.

### 8. Switching rules on and off one at a time (low) — FIXED 2026-11-13
Done: "All on" and "All off" buttons. Turned-off rules fold into a "turned off" line.
- **What:** the tester flipped 8 switches to turn everything off, then 8 again to turn them back on. Turned-off rules also stay as 8 grey "OFF" rows in the verdict list.
- **Fix:** add an "All on / All off" control, and hide turned-off rules behind a "3 off" line. This becomes less needed once finding 1 is fixed.

## What worked
- Verdicts, the rule count pill ("Breaks a rule") and History updated straight away after every change.
- Mouse drag was clear: the "Move to position 2 of 3" tag and the toast "Moved dish card to position 1" were easy to follow.
- Undo worked and said so ("Undone").
- The compact right panel showed page weight turning red on Slow (543 / 250 KB), which is the right signal.
- Camera tracking stayed live, and the landmarks were drawn on the preview.

## Suggested order of work
1. Finding 1 (all three parts). Most of the frustration in this session comes from it.
2. Findings 2 and 3: clear the obstructions from the screen.
3. Finding 6, then findings 7 and 8.
4. Retest gestures (finding 4) on a clean session, then decide about finding 5.
