# Bricklaw: edit loosely, land precisely

AI can now assemble screens from a component library, but nothing checks whether the result follows the team's own design rules. I designed and built Bricklaw to check every layout before it's shown, whether an AI, a mouse or a hand made it.

| | |
|---|---|
| **Role** | Product designer and design engineer, solo |
| **When** | November 2026 |
| **Built with** | TypeScript, Vite, MediaPipe hand tracking, Claude |
| **Outcome** | Live playground, open-source package, 121 tests |

![The Bricklaw playground: rules on the left, a restaurant ordering screen in the middle, context and verdicts on the right](img/hero.jpg)

## The problem: catalogs say what's allowed, but nobody checks what's acceptable

Tools like Vercel's json-render and Google's A2UI let an AI build screens only from approved components. That stops it inventing a button, but not putting three primary buttons on one screen, using a 10 px gap when the scale says 8 or 12, or loading heavy photos for someone on a slow connection.

Those are design rules. They usually live in a designer's head or a Figma file, so once a machine assembles the screen, nobody enforces them.

## The idea: rules as plain data, and one gate every layout must pass

A rule is a small piece of data a designer can read, not code. There are six types: count limits, required parts, allowed values, context conditions, ordering, and placement for free canvases (on the grid, no overlaps, what sits above what). Every layout gets one verdict per rule, naming the element and the reason. It's applied only if every rule passes.

```json
{ "name": "Spacing scale only", "type": "allowed-values",
  "match": { "type": ["Screen", "DishList", "OrderSummary"] },
  "prop": "gap", "values": [4, 8, 12, 16, 24, 32] }
```

```
PASS  One primary action: 1 primary button in view, limit 1.
FAIL  Spacing scale only: 3 gap values (#screen, #dishes, #total) are not allowed. Allowed: 4, 8, 12, 16, 24, 32.
```

## What I built
- **Playground:** a sample restaurant screen. Switch the audience or the network, turn rules off, ask for a suggestion, and move things by mouse, keyboard or hand. Every change is checked, and failures spring back with a reason.
- **Core package:** `@bricklaw/core`, the validator, a deterministic resolver and a command-line tool that exits with an error when a rule fails, so it can stop a bad build. No dependencies.
- **Gesture mode (Experimental):** pinch to move, pinch a corner to resize, hold an open palm to ask for a suggestion. The video never leaves the browser.

## Research before building: can a pinch be steady enough?

The first test run showed the problem wasn't tracking (it held 30 frames a second) but the moment of grabbing and letting go: opening your fingers moves the point between them. The fix was to look back in time. A grab is tested where the pinch *began* closing (100 ms earlier), and a drop lands where the hand was before the fingers opened (120 ms earlier).

| | Before fix | After, good light | After, dim light |
|---|---|---|---|
| Clean trials | 35% | 50% | 86% |
| Drops off target per trial | 0.9 | 0.6 | 0.6 |

One tester (me), one laptop, 40 trials. Every trial finished within 60 seconds. Wobble was borderline, so gestures ship as Experimental.

## Usability: two recorded sessions, thirteen problems, fixed

### 1. One rule that was already failing blocked everything
Every move was refused for a spacing rule that was failing before I touched anything. Re-resolve couldn't fix spacing, so I turned every rule off just to work.
**Fix:** an edit is judged by what it *adds*, the message says what was already broken, and Re-resolve snaps bad values to the nearest allowed one (10 px → 12 px).

| Before | After |
|---|---|
| ![No layout passes every rule](img/b-stuck.jpg) | ![The move is kept, with an explanation](img/a-kept.jpg) |

![Re-resolve snaps the gaps from 10 to 12 px and all rules pass](img/a-resolved.jpg)

### 2. The gesture panel covered the screen it was meant to control
The card hid the header, and the messages explaining refused moves opened underneath it.
**Fix:** a compact bar above the layout, the help text folded away, and the camera-on dot on the top-bar button.

| Before | After |
|---|---|
| ![Gesture card overlapping the screen (camera covered)](img/b-card.jpg) | ![Compact gesture bar above the screen](img/a-card.jpg) |

### 3. Resizing by hand made a 170 px button
Moving the hand up shrank the button below the minimum (refused). The one success made it 170 px tall.
**Fix:** resizing steps through allowed values (32 → 36 → 40 → 44 → 48…, capped at 96), the same way for mouse, keyboard and hand.

| Before | After |
|---|---|
| ![Add button stretched to 170 px (camera covered)](img/b-170.jpg) | ![Add button at 48 px, on the scale](img/a-48.jpg) |

## The pivot: testing Figma's walls, then knowing when to stop

A test plugin in Figma desktop showed that plugins can't use the camera or microphone, and can't draw a cursor on the canvas. A side browser window can move the selected layer (median 70 ms). A market check found that Figma's own Check designs and several plugins already lint design systems, and that Figma and Google are building voice and AI editing on the canvas.

- **Stopped:** a Figma design-system plugin, and gestures and voice inside Figma.
- **Shipped:** the playground and the open-source checker, finished and documented.

> The most useful thing a spike can do is tell you not to build something.

## Outcome
- **121** automated tests (41 core, 80 playground)
- **0.2 ms** median check for 50 elements × 20 rules
- **29.9** frames a second hand tracking, on device
- **57** controls with a visible focus ring; every action works by keyboard
- **$0** a month to run; live AI uses the visitor's own key

## After the project: the style became a system
Bricklaw's interface style outlived the product. I took the brand out and turned it into a personal design system, [Quiet Signal](../../personal-style/quiet-signal.html). It covers tokens in CSS and JSON, every component state, charts where solid means done and hatch means left, two isometric illustration styles and a 55-rule rulebook. A second, shorter system, [Index Signal](../../personal-style/index-signal.html), crosses it with a thin, archival portfolio look and one ember signal colour. Both are single HTML files with light and dark mode; the [style systems page](../../personal-style/index.html) links them.

## What I learned
- **Guardrails matter most for imprecise input.** Snapping to the system turned "close enough" into "exactly right".
- **A rule engine needs a way out.** Judging an edit by what it adds made it strict and livable at the same time.
- **Test the platform before planning on it.** A few minutes with a test plugin stopped a plan that depended on a camera plugins can't use.
- **What I'd do next:** a first-impression test with five designers who've never seen it, and conversations with developers about guarding AI-generated screens in their apps. The research so far is one person on one laptop, and it says so.
