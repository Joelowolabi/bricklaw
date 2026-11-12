# PRD.md — Product Requirements Document

**Product (working name):** Bricklaw
**Linked documents:** BRD.md (objectives BO-x, assumptions AS-x, metrics M-x), TRD.md (TR-x, EV-x, tests T-x)

This document describes behaviour only. Visual design, layout and the look of the sample catalog are the founder's work and are out of scope here.

---

## 1. Primary user, task, first value

**Primary user:** a designer or design engineer who maintains or contributes to a component library and is exploring generated or adaptive UI. **[Fact: audience]**

**Task:** state the rules a layout must obey, then see any proposed layout checked against them, with a reason for every failure.

**First meaningful outcome (activation):** within the first session, the visitor causes a layout to change (by changing context, editing a rule, asking for a suggestion, or moving an element) and sees the validator's verdict for the result. This is metric M-1.

**Deeper value (meaningful use):** the visitor exports a project, or runs the validator from the package on their own spec.

## 2. Product hypothesis

**H-1 (links to BO-1, BO-2):** If designers and design engineers can change a rule or a context value and immediately see a layout re-checked with plain-language verdicts, then at least 40% of playground sessions will activate (M-1) and at least 8% of activated sessions will export a project (M-2) within 30 days of launch. *Targets are proposed.*

**Evidence that would justify expanding scope:** M-2 at or above target for two consecutive weeks, plus at least 5 external issues or pull requests (M-5) that ask for more rule types, more renderers, or importing a real catalog.

## 3. Smallest end-to-end release

**Included in the MVP:**
1. A hosted playground that opens with a working sample project, no account.
2. Context controls: audience level and network tier.
3. A validator that reports a verdict per rule for every layout.
4. Rule editing (enable, disable, change a parameter).
5. AI layout suggestion, applied only if valid.
6. Direct manipulation by pointer and keyboard.
7. Hand-gesture mode (opt-in), gated by validation step V-3.
8. Export of the project, and a package that validates a spec outside the playground.
9. A quickstart that gets a developer from install to first verdict.

**Deferred:** accounts and cloud saving; collaboration; battery and device-memory inputs; renderers beyond one web framework; importing from design tools; writing rules in natural language; a hosted validation API; team features; mobile gesture support.

**Cut order if time runs short (first cut first):** PR-11, PR-10, PR-09, PR-15, PR-05 (replace live AI with prepared examples), PR-07 (ship a recorded demo instead).

## 4. Rule types in the MVP

Rules are declarative. The MVP supports five types **[Recommendation; confirm with V-2]**:

| Type | Meaning | Example in plain language |
|---|---|---|
| Count limit | How many of something may appear in a scope | No more than one primary action per view |
| Required part | A component must include a given part or property | Every card has a title |
| Allowed values | A property must come from a set | Gaps between elements come from the spacing scale only |
| Context condition | When context matches, a component or variant is required or forbidden | On a slow connection, no media-heavy variants |
| Ordering / containment | What may sit inside or before what | A form's submit action comes after its fields |

## 5. Core workflow

| # | User does | Product responds | Loading / empty / error / permission | Recovery |
|---|---|---|---|---|
| 1 | Opens the playground | Sample project loads; a layout is shown with all verdicts passing | Loading: progress indication until the first layout is ready. Error: if the sample fails to load, a message and a retry action | Retry; previous local session restored if one exists |
| 2 | Changes audience level or network tier | Layout re-resolves within the performance budget; verdicts refresh; a short note says what changed and why | If no valid layout exists for that context, the last valid layout stays and the failing rules are listed | Change context back; edit the blocking rule |
| 3 | Opens a verdict | Sees rule name, pass or fail, reason, and the element concerned | Empty: if a project has no rules, a prompt explains how to add one | — |
| 4 | Disables a rule or changes its parameter | Verdicts refresh; layout re-resolves if the rule affected resolution | Invalid parameter: rejected with the accepted range | Reset rule to default |
| 5 | Types an intent and asks for a suggestion | Request starts; on return, the proposal is validated; if valid it is applied and marked as AI-suggested | Loading: cancellable. Cap reached: message with the option to use an own key. Network failure or timeout: message, nothing changes. Invalid after one repair: proposal rejected, failing rules listed, previous layout kept | Retry; rephrase; continue manually |
| 6 | Selects an element and moves or resizes it (pointer or keyboard) | The change is validated on release; valid changes commit; invalid ones revert with the reason shown | — | Undo |
| 7 | Turns on gesture mode | Browser asks for camera permission; once granted and a hand is found, a tracking indicator appears; pinch grabs, moving drags, releasing validates, spreading two fingers resizes, an open palm held still asks for a suggestion | Permission denied or no camera: explanation and the pointer/keyboard path. Model still loading: progress indication. Tracking lost mid-drag: the drag cancels and the element returns | Turn gestures off at any time; everything remains possible by pointer and keyboard |
| 8 | Exports the project | Receives the catalog description, rules and context settings in the package's file format, with a pointer to the quickstart | Export failure: message; work remains in the session | Retry |
| 9 | Follows the quickstart in their own environment | Running the validator on the exported project prints the same verdicts as the playground | Malformed file: error naming the file and location | Fix and re-run |

## 6. Requirements

Priority: **M** must, **S** should, **C** could.

| ID | Pri | User need | Requirement | Depends on | Acceptance criteria |
|---|---|---|---|---|---|
| PR-01 | M | Start without setup | The playground opens with a complete sample project and no sign-in | — | A first-time visitor sees a rendered layout and passing verdicts without any input. **Fail case:** sample load error shows a message and retry; no blank state |
| PR-02 | M | See adaptation | Changing audience level or network tier re-resolves the layout from the same catalog and rules | PR-01, PR-03 | Same inputs always give the same layout. Each context change produces a visible note of what changed. **Fail case:** no valid layout → last valid layout stays, failing rules listed |
| PR-03 | M | Trust the result | Every layout shown as applied has a verdict for every active rule, with reason and element | — | No layout is ever shown as applied while any active rule fails. Each failing verdict names the rule, the element and the reason. **Fail case:** validator error → layout not applied, error reported, previous layout kept |
| PR-04 | M | Author rules | The user can enable, disable and re-parameterise rules of the five MVP types | PR-03 | Verdicts refresh after every edit. Out-of-range parameters are rejected with the accepted range. **Fail case:** an edit that makes the current layout invalid marks it invalid and offers re-resolve or undo; nothing is silently changed |
| PR-05 | M | Get a starting point | The user can request a layout from a typed intent; the proposal is applied only if it passes validation, after at most one automatic repair | PR-03 | Valid proposal applied and labelled as AI-suggested. Invalid proposal never applied. **Fail cases:** timeout, provider error, cap reached, cancelled request → previous layout unchanged and a specific message shown. A second request sent before the first returns → only the latest result can apply |
| PR-06 | M | Adjust by hand | Select, move and resize elements by pointer and by keyboard; each change validated on commit | PR-03 | Valid change commits. Invalid change reverts and shows the rule. All actions reachable by keyboard alone |
| PR-07 | M* | Control by gesture | Opt-in webcam mode: pinch to grab and move, spread to resize, held open palm to request a suggestion | PR-05, PR-06, V-3 | Same validation as PR-06. Camera frames are processed on the device and never transmitted. A visible indicator shows when the camera is active. **Fail cases:** permission denied, no camera, model load failure, tracking lost → clear message, no element left in a half-moved state, pointer/keyboard path offered. *Must-have only if V-3 passes (BRD OD-6)* |
| PR-08 | M | Take it away | Export the current project in the package's file format | PR-04 | Exported files, validated by the package, produce the same verdicts as the playground for the same layout and context |
| PR-13 | M | Not lose work | The current project and layout persist locally across refresh and accidental close | — | After refresh, the same project, rule edits and layout are restored. **Fail cases:** storage unavailable or full → user warned once that work will not persist; stored data from an older version → migrated or the user is told it was reset, never a crash |
| PR-14 | M | Use it in my own work | A quickstart leads from install to a first verdict on the exported project | PR-08, PR-16 | A developer new to the project completes it in 10 minutes or less in usability test UT-5 |
| PR-16 | M | Validate anywhere | The package exposes one validation call that takes a layout, rules and context and returns a report; also runnable from the command line | — | Returns the same report as the playground. Non-zero exit when any rule fails, so it can gate a build. Malformed input errors name the file and location |
| PR-09 | S | Bring my own | Import a project file | PR-08 | Valid file replaces the session after confirmation. Invalid file rejected with location of the problem; current session untouched |
| PR-10 | S | Real conditions | Where the browser reports connection quality, the user can choose to follow the real value | PR-02 | When unsupported, the option is absent or explained; the manual control always works |
| PR-11 | S | Show someone | A link reproduces the current project, context and layout | PR-13 | Opening the link in a clean browser shows the same layout and verdicts |
| PR-12 | S | Undo mistakes | Undo and redo for layout and rule changes within the session | PR-04, PR-06 | At least 20 steps |
| PR-15 | S | Stay informed | Opt in to email updates; link to the repository | — | Opt-in requires explicit consent; confirmation shown; failure does not lose the typed address |

## 7. Usability test plan

Run once a prototype exists (the founder supplies it). Five participants from the target audience per round; 30 minutes each; think-aloud; no coaching.

| ID | Task given to participant | Observe | A finding that changes a decision |
|---|---|---|---|
| UT-1 | "Without help, tell me what this tool is doing." (first 60 seconds) | Whether they describe rules checking a layout | Fewer than 3 of 5 get it → rework the first-run explanation before anything else |
| UT-2 | "Make the layout suit someone on a very slow connection." | Whether they find the context control; whether they notice what changed and why | Fewer than 4 of 5 complete → context controls or change note need rework |
| UT-3 | "Allow two primary actions, then explain what happened." | Whether they find and edit the rule; whether verdict wording makes sense | Misreading of verdicts by 2 or more → rewrite verdict language |
| UT-4 | "Move this element using your hand." (after 2 minutes of free practice) | Time to complete; accidental grabs; fatigue; reaction when tracking drops | Fewer than 4 of 5 within 60 s → gestures ship as experimental (OD-6) |
| UT-5 | "Export this and get the same result on your own machine using the quickstart." (developers only) | Time; where they stall | More than 10 minutes for 2 or more → fix quickstart before launch |
| UT-6 | "Ask it for a layout for [intent], then tell me whether you trust the result." | Whether the validity label and verdicts affect trust | Participants ignore verdicts → verdicts need more prominence in behaviour (for example, shown on apply) |

Closing question for all: "Is there a project of yours where you would use this? Which rule would you write first?" Feeds AS-1 and AS-2.

## 8. Product metrics

| Metric | Who is counted | What qualifies | Window |
|---|---|---|---|
| Activation (M-1) | Playground sessions | At least one visitor-caused layout change followed by a completed validation | Within the session |
| Task completion: suggestion | Sessions that requested a suggestion | A suggestion applied as valid | Within the session |
| Task completion: gesture | Sessions that turned gestures on and reached tracking | At least one gesture move or resize committed | Within the session |
| Drop-off | All sessions | Last step reached in: opened → first layout shown → first interaction → activated → exported | Within the session; reviewed weekly |
| Export (M-2) | Activated sessions | Export completed | Within the session |
| Retention (proxy) | Browsers with a stored project | Return visit with any interaction | Within 14 days of first visit |
| Package adoption (M-4, M-5) | Public | npm downloads; external issues and pull requests | Weekly; 30 days |

Retention is a weak proxy because there are no accounts and local storage can be cleared. Treat it as directional.

## 9. Release criteria

The MVP ships when all of these are true:
1. Every must-have has passed its tests (TRD section 9 maps PR → T).
2. No known case where an invalid layout is shown as applied (PR-03).
3. Usability round: UT-1 at least 3 of 5; UT-2 at least 4 of 5; UT-5 at most 10 minutes for 4 of 5 developers.
4. Gesture decision OD-6 made and reflected in launch wording.
5. Accessibility checks in TRD section 6 pass.
6. Analytics events verified end to end (TRD section 7).
7. Monthly cost projection at expected traffic is within BO-4.
8. Every public claim in the playbook is marked supported.

## 10. Post-launch questions, in priority order

1. Which interaction leads to activation most often: context change, rule edit, suggestion, or manual move?
2. Do people who export come back, open issues, or go quiet?
3. Which rule types do people ask for that the five do not cover?
4. Is gesture mode used beyond a first try?
5. Who is arriving: designers, engineers, or onlookers?

**If people opt in or star the repository but rarely reach first value**, investigate in this order:
- Drop-off step: are sessions ending before the first layout is shown (load problem, especially on slow connections) or after it (comprehension problem)?
- Entry point: do visitors from video content land expecting gestures and leave when the first step is something else?
- Device: share of sessions on phones, where gesture mode and the canvas may not work.
- Then run 5 short sessions of UT-1 and UT-2 with fresh participants before changing the product.
