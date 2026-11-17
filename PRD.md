# PRD.md — Product Requirements Document (v3: portfolio scope)

**Product (working name):** Bricklaw
**Linked documents:** BRD.md (goals G-x), TRD.md (what's built, tests T-x), `docs/spikes/`, `docs/research/`, `docs/quickstart.md`
**Version:** v3, 2026-11-13. v1 (playground-first) and v2 (Figma-first) are in git history; section 8 explains why each changed.

**What this is now:** a finished, public portfolio piece. It shows the full product process: a problem, research spikes, a built and tested product, two recorded usability studies with fixes, and a decision to stop at the right time. No new features are planned. Remaining work is polishing, shipping and the case study (BRD §4).

This document describes behaviour only. Visual design is the founder's work.

---

## 1. The problem and the idea

**Problem:** AI and adaptive code now assemble screens from a component library. Tools like json-render and Google's A2UI make sure only *allowed components* are used. Nothing checks whether the result is *acceptable by the team's own design rules*, or explains why not: one primary action per view, spacing from the scale only, a price on every product card, nothing heavy on a slow connection.

**Idea:** design rules written as plain data, and a checker that says pass or fail for every rule, with the element and the reason. A layout is only applied if every rule passes. The same rules run in a browser playground, on the command line and in a build.

**Who it's for:** designers and design engineers who own a component library and are experimenting with generated or adaptive UI. **[Fact: audience]**

**First value (activation):** a visitor changes something (context, a rule, a suggestion, a moved element) and sees the checker's verdict for the result.

## 2. What shipped

| Part | What it does | Status |
|---|---|---|
| **Core package** (`@bricklaw/core`) | Five rule types, validator, deterministic resolver, one `apply()` gate, CLI with exit codes. Zero dependencies | Built; 41 tests |
| **Web playground** | Sample restaurant screen; context controls (audience, network); verdicts; rule editing; AI suggestions (prepared examples, or live with a key); pointer, keyboard and hand-gesture editing; undo; export; Start over | Built; 109 tests |
| **Gesture mode** | Webcam hand tracking: pinch to move, pinch a corner to resize in allowed steps, open palm to ask for a suggestion. Labelled **Experimental** | Built; tested by one person on one laptop |
| **Voice and point** | Hold V (or press the microphone) and speak. Known commands ("bigger", "move the checkout up", "tighter spacing", "slow network", "calmer", "undo") apply **instantly** (about 3–8 ms, measured) through the same rule checks; anything else goes to the AI. With gesture mode on, the element under your hand is "this". The same commands can be typed in Suggest a layout | Built; 29 tests; not yet tried with a real microphone |
| **Quickstart** | From a playground export to a first verdict on your own machine, in code and in CI | Written; every step run in a clean folder |

## 3. Rule types

| Type | Meaning | Example |
|---|---|---|
| Count limit | How many of something may appear | No more than one primary action |
| Required part | A component must include a part or property | Every dish card has a price |
| Allowed values | A property must come from a set or range | Gaps come from 4, 8, 12, 16, 24, 32 |
| Context condition | When context matches, something is required or forbidden | On a slow network, no media-heavy cards |
| Ordering / containment | What may sit before or inside what | Header on top; checkout at the bottom |

## 4. Core workflow (playground)

| # | User does | Product responds | When things go wrong |
|---|---|---|---|
| 1 | Opens the playground | Sample project loads; every verdict passes | Load failure: message and retry. A saved session is restored; Start over returns to the sample |
| 2 | Changes audience or network | Layout re-resolves; verdicts refresh; a note says what changed | No valid layout: the last valid one stays, failing rules are listed, Re-resolve offered |
| 3 | Turns a rule off or edits it | Verdicts refresh; the layout is flagged if it now fails | Out-of-range value rejected with the accepted range |
| 4 | Asks for a suggestion | Applied only if every rule passes, after at most one automatic repair | Timeout, cap or rejection: the layout is unchanged and the reason shown |
| 5 | Moves or resizes by pointer, keyboard or hand | Checked on release. Accepted if it adds no new failure; otherwise it springs back and names the rule. Resize steps through allowed values | Hand lost mid-drag: the change cancels and the element returns |
| 6 | Exports | A project file the CLI checks with the same verdicts | Export failure: message; work kept |

## 5. Requirements and status

| ID | Requirement | Status |
|---|---|---|
| PR-01 | Opens with a complete sample, no sign-in | Done |
| PR-02 | Context changes re-resolve deterministically, with a change note | Done |
| PR-03 | No layout is ever shown as applied while a rule fails | Done (property-tested) |
| PR-04 | Enable, disable and re-parameterise rules; All on / All off | Done |
| PR-05 | Suggestions applied only if valid, after at most one repair | Done (prepared examples offline; live with a key) |
| PR-06 | Move and resize by pointer and keyboard, validated on commit | Done |
| PR-07 | Gesture mode, opt-in, Experimental | Done; one tester, one device |
| PR-08 | Export in the package's file format | Done |
| PR-12 | Undo and redo, 20 steps | Done |
| PR-13 | Work persists across refresh | Done |
| PR-14 | Quickstart from install to first verdict | Done; not yet timed with outside developers |
| PR-16 | One validation call and a CLI that can gate a build | Done |
| PR-17 | Voice and point commands: an instant lane for known commands, the AI lane for the rest; every result rule-checked; works by typing too | Done (Chrome and Edge for voice) |
| PR-10 | Follow the browser's real connection quality | Done (Chrome and Edge) |
| PR-09 | Import a project file | Not built |
| PR-11 | Share link | Not built |
| PR-15 | Email updates | Dropped (not needed for a portfolio piece) |

## 6. Usability evidence

| Study | What happened | What changed |
|---|---|---|
| **UT-1** (recorded, 3 min 38 s) | A rule that was already failing blocked every move, example and context change. The tester turned all rules off to get anything done. The gesture card covered the screen, and the keyboard hint covered the selected card | Edits are judged by what they add. Re-resolve snaps off-scale values. The gesture card became a compact bar, and the hint moved to the canvas edge. Also: folded verdicts, All on / All off, header and checkout rules, no text selection while dragging |
| **UT-2** (recorded, real webcam, 3 min 22 s) | About 10 attempts to resize by hand. Most were refused, and one made a button 170 px tall. The open-palm countdown fired while preparing to pinch | Resize steps through allowed values with a cap and a direction label. Bigger corner target. Palm countdown only over empty canvas, 2 s. Start over button |

Both studies were run by the founder, so they show real bugs but not first-time comprehension. A round with 3–5 outside designers (UT-1 and UT-2 from v1: "What is this tool doing?", "Make it suit a slow connection") would strengthen the case study, and is optional.

## 7. What was explored and set aside

| Idea | What was learned | Decision |
|---|---|---|
| **Gestures as a launch must-have** | S-1: frame rate and completion passed for one person; wobble was borderline; tested on one device only | Ship as Experimental (OD-6) |
| **A Figma plugin as the main product** (v2) | Figma's own **Check designs** already lints variables, contrast and detached components. Several plugins add custom lint rules | Stopped: it would compete with a free built-in feature |
| **Gestures and voice inside Figma** | S-5, run in Figma desktop: camera, microphone and speech are blocked inside plugins. A side browser window can drive the selected layer (median 70 ms), but a plugin can't draw a cursor on Figma's canvas | Stopped: hand pointing isn't practical, and Figma and Google already ship voice and AI editing |
| **A business** | No evidence yet that developers would adopt guardrails for AI-generated UI in code | Not pursued. The core package stays open source in case they do |

## 8. Version history of this document

| Version | Direction | Why it changed |
|---|---|---|
| v1 | Playground-first open-source tool, with a business case | Original plan |
| v2 | Figma-plugin-first, voice as an add-on | Designs live in Figma; S-5 showed voice could work through a side window |
| v3 | Portfolio scope: finish, ship, write it up | Market check: design-system linting in Figma is covered by Figma itself; voice and AI editing by Figma and Google |

## 9. Done criteria for the portfolio release

1. Every built requirement in §5 passes its tests (currently 150: 41 core, 109 playground).
2. The playground is live at a public URL and opens clean for a first visitor.
3. The repository is public with a README a stranger can follow.
4. A manual screen-reader pass is recorded (the automated and keyboard checks already pass).
5. The case study is written, with before and after evidence from UT-1 and UT-2.
6. A 60–90 second demo video exists.
