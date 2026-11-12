# TRD.md — Technical Requirements Document

**Product (working name):** Bricklaw
**Linked documents:** BRD.md, PRD.md (requirements PR-x)
**Capacity assumption:** one builder, 10–15 hours a week, free-tier infrastructure.

Items marked **[Verify]** are external capabilities that must be confirmed against primary documentation before relying on them. Items marked **[Provisional]** are decisions that may change.

---

## 1. Architecture

**Shape [Recommendation]:** a TypeScript monorepo with a static, client-side playground and one small server function.

| Component | Responsibility | Runs |
|---|---|---|
| `core` package | Rule format, context model, validator, deterministic resolver. No UI or network dependencies | Anywhere (browser, Node, CI) |
| `cli` (in `core` or separate) | Command-line wrapper around the validator (PR-16) | Node |
| `spec adapter` | Maps the layout spec format to what `core` validates | Anywhere |
| `gestures` package | Camera access, hand landmarks, smoothing, gesture state machine, emits pointer-like events | Browser, in a worker where possible |
| `playground` app | The hosted experience: project state, renderer, controls, export, analytics | Browser (static hosting) |
| `suggest` function | Proxies layout-suggestion requests to an LLM provider, enforces the daily cap | Serverless |

No database and no accounts in the MVP. Project state lives in the browser.

### Consequential trade-offs

| Decision | Choice | Why | Revisit when |
|---|---|---|---|
| Layout spec and renderer **[Provisional, OD-1]** | Adopt json-render's spec and web renderer; Bricklaw validates the spec before it reaches the renderer | Avoids rebuilding catalog-constrained rendering; estimated saving 15–20 hours | Spike S-4 shows the spec cannot be intercepted before render, or its own validation already covers the five rule types |
| Rules as data, not code | Declarative rule objects of five types (PRD section 4). Custom rule functions allowed only through the code API | Imported project files must never execute code; designers can read and edit data | V-2 shows under 70% of real rules fit |
| Deterministic resolver separate from AI | Context changes are resolved by plain code; the model is used only for "suggest" | Instant response, zero cost, reproducible results (PR-02) | Never for context changes |
| Client-only state | Local storage, export/import files, share link | No backend cost, no personal data held | Demand for saved projects or collaboration (M-5 requests) |
| AI access **[Provisional, OD-4]** | Server proxy with a daily cap, plus optional bring-your-own-key | Works for first-time visitors while protecting BO-4 | V-4 pass rate under 60% (remove live AI) |
| Gesture inference on device | Hand tracking runs in the browser; frames never leave the device | Privacy, no server cost | Never |

## 2. Workflow mapped to components and data flow

| PRD step | Flow |
|---|---|
| 1 Open | Playground loads sample project (static file) → resolver produces layout for default context → validator produces report → renderer shows layout → EV-01, EV-02 |
| 2 Context change | Control updates Context → resolver → validator → apply if valid, else keep last valid → EV-03, EV-05 |
| 3–4 Verdicts, rule edit | Rule edit updates RuleSet → validator re-runs on current layout → if now invalid, layout flagged and user offered re-resolve → EV-04, EV-05 |
| 5 Suggest | Playground sends intent + catalog summary + rules + context to `suggest` → model returns spec → validator → if invalid, one repair request with the failing verdicts → validator → apply or reject → EV-06, EV-07, EV-05 |
| 6 Manual edit | Pointer/keyboard produce a proposed layout change → validator on commit → apply or revert → EV-13, EV-05 |
| 7 Gestures | Camera frames → landmarks → smoothing → gesture state machine → the same proposed-change path as step 6 → EV-08, EV-10, EV-05 |
| 8 Export | Project serialised to files → downloaded → EV-09 |
| 9 Quickstart | User's machine: `core` validator reads exported files → report printed |

One rule holds everywhere: **every path to an applied layout passes through the validator.** There is a single "apply" function and it refuses a layout without a passing report.

## 3. Core records

| Record | Contents | Owner / access | State changes that matter |
|---|---|---|---|
| Catalog description | Component names, variants, properties, which properties rules can inspect | The user; local only | Edited by import only in MVP |
| RuleSet | Ordered rules: id, type, parameters, enabled flag, plain-language message | The user; local only | enabled ↔ disabled; parameter changed |
| Context | Audience level; network tier; source of network tier (manual or detected) | The user; local only | Any change triggers resolve |
| Layout spec | Tree of catalog elements with properties; origin (resolved, suggested, manual, gesture) | The user; local only | proposed → validating → applied, or → rejected; applied → flagged invalid (after a rule edit) |
| Validation report | Per rule: pass/fail, reason, element reference; timestamp; rule-set version | Derived; never stored beyond the session | Regenerated on any layout, rule or context change |
| Session | Project (the above), history for undo, schema version | Browser local storage | Saved on every applied change; migrated on version change |
| Suggestion request | Intent text, catalog summary, rules, context, request id | Sent to `suggest`; not stored server-side | — |
| Cap counter | Count per client per day | `suggest` function's store | Incremented per accepted request; resets daily |

No personal data is required by any record. Intent text is user-written and may contain anything, so it is not logged.

**Gesture state machine:** idle → hand found (tracking) → pinch detected (grab) → dragging → release → validating → committed or reverted → tracking. From any state, loss of tracking for longer than a short grace period returns to idle and cancels an uncommitted drag.

## 4. APIs and integrations

### 4.1 `suggest` endpoint (internal)

| Aspect | Specification |
|---|---|
| Trigger | User requests a suggestion (PR-05) or the automatic single repair |
| Request | intent (length-limited), catalog summary, rules, context, request id, optional previous failing verdicts |
| Authentication | None for the capped public path; origin check and per-client daily cap. Bring-your-own-key requests go from the browser to the provider directly if the provider permits it **[Verify]**; otherwise the key is passed per request and never stored or logged |
| Success | A complete layout spec. The client validates it; the server does not decide validity |
| Errors | Bad input → rejected with the field name. Cap reached → specific "cap reached" response. Provider error or timeout (15 s proposed) → specific failure response |
| Retries | Client retries once on provider error, reusing the request id. No automatic retry on cap or bad input |
| Duplicates | Each request carries a sequence number; the client applies only the result of the latest request and discards older ones |
| Partial failure | If a streamed response is cut off, the partial spec is discarded. Only complete specs are validated |
| Cost guard | Daily global cap and per-client cap; when the global cap is hit the endpoint returns "cap reached" for everyone until reset |

### 4.2 External capabilities

| Capability | Use | Status |
|---|---|---|
| MediaPipe Hand Landmarker (`@mediapipe/tasks-vision`) | 21 hand landmarks per hand from video frames, in the browser | Documented by Google ([guide](https://developers.google.com/edge/mediapipe/solutions/vision/hand_landmarker/web_js)). The guide notes detection calls block the main thread and recommends web workers. **[Verify]** model file size, licence, and frame rate on a mid-range laptop (spike S-1) |
| Network Information API | Detected network tier (PR-10) | Chrome and Edge only; not Firefox or Safari ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/Network_Information_API)). Manual control is the baseline; detection is an enhancement |
| json-render | Layout spec and web renderer **[Provisional]** | Open source from Vercel Labs ([InfoQ](https://www.infoq.com/news/2026/03/vercel-json-render)). **[Verify]** licence at source, ability to validate a spec before render, overlap with its own validation features (spike S-4) |
| LLM provider with structured output | Suggestions | **[Verify]** schema-constrained output support, pricing, browser-direct calls for own-key mode (spike S-2) |
| Static hosting + one function | Playground and `suggest` | **[Verify]** free-tier limits for function invocations and bandwidth |
| Small key-value store | Cap counters | **[Verify]** free-tier availability |
| Analytics tool **[OD-5]** | Events in section 7 | **[Verify]** custom events on the free tier, cookieless mode |
| Email list tool | Update opt-ins (PR-15) | **[Verify]** free-tier contact limit |

## 5. Non-functional requirements

| ID | Area | Requirement | Verification | If threshold unknown |
|---|---|---|---|---|
| TR-A1 | Accessibility | Every action available by gesture or pointer is available by keyboard alone | Manual keyboard walkthrough of PRD workflow steps 1–8 | — |
| TR-A2 | Accessibility | Playground meets WCAG 2.2 AA for its own controls | Automated scan plus manual screen-reader pass on one desktop reader | — |
| TR-A3 | Accessibility | Verdicts and change notes are announced to assistive technology; motion respects the reduced-motion setting | Screen-reader pass; toggle OS setting | — |
| TR-P1 | Performance | Validator returns in under 50 ms for a 50-element layout with 20 rules (proposed) | Benchmark test in CI | Measure in MS-1, then set at twice the median |
| TR-P2 | Performance | Context change to updated layout in under 200 ms (proposed) | Timed in end-to-end test | Same method |
| TR-P3 | Performance | Hand tracking sustains a usable frame rate on a mid-range laptop; target TBD | Spike S-1 measures on 3 devices | Set target at the lowest rate at which 4 of 5 testers complete UT-4 |
| TR-P4 | Performance | Playground is usable before gesture assets load; gesture model loads only when gesture mode is turned on | Network panel check; throttled-connection test | — |
| TR-P5 | Performance | First layout visible on a throttled slow connection within a budget TBD | Lab test with throttling | Measure in MS-2; set budget from the result and reduce payload until first-layout drop-off (PRD §8) is acceptable |
| TR-S1 | Security | Imported project files are parsed as data only; no code execution | Unit tests with hostile files | — |
| TR-S2 | Security | Provider keys never reach the client bundle or logs; own-key values kept in memory only | Bundle inspection; log review | — |
| TR-S3 | Security | `suggest` rejects oversize and malformed input; caps enforced | API tests | — |
| TR-V1 | Privacy | Camera frames and landmarks never leave the device | Network inspection during gesture mode shows no media or landmark upload | — |
| TR-V2 | Privacy | Camera activates only after explicit user action and shows a persistent active indicator; turning gesture mode off releases the camera | Manual test; browser camera indicator | — |
| TR-V3 | Privacy | Analytics carry no intent text, no project content, no persistent personal identifier | Event payload review | — |
| TR-R1 | Reliability | Playground core (steps 1–4, 6, 8) works with the `suggest` function unavailable | Test with the endpoint blocked | — |
| TR-R2 | Reliability | Session survives refresh; version change migrates or resets with notice (PR-13) | Automated test with fixtures from older versions | — |

## 6. Testing

### 6.1 Functional tests mapped to must-haves

| Test | Covers | Type | Checks |
|---|---|---|---|
| T-01 | PR-01 | End-to-end | Clean browser → layout and passing verdicts appear; blocked sample file → message and retry |
| T-02 | PR-02 | Unit + end-to-end | Same catalog, rules, context → identical layout every run; unsatisfiable context → last valid layout kept, failing rules listed |
| T-03 | PR-03 | Unit (table-driven) | Each rule type: passing and failing fixtures; report names rule, element, reason. Property test: the apply function never accepts a failing report |
| T-04 | PR-04 | Unit + end-to-end | Toggle and parameter edits refresh verdicts; out-of-range value rejected; edit that invalidates current layout flags it |
| T-05 | PR-05 | Integration with a mocked provider | Valid → applied; invalid then repaired → applied; invalid twice → rejected, layout unchanged; timeout, provider error, cap, cancel → unchanged with specific message; two overlapping requests → only the latest applies |
| T-06 | PR-06 | End-to-end | Pointer and keyboard move/resize; invalid change reverts with rule shown |
| T-07 | PR-07 | Unit (recorded landmark sequences) + manual | State machine transitions from recorded data; permission denied, no camera, model failure, tracking loss mid-drag → no half-moved element; manual device matrix |
| T-08 | PR-08, PR-16 | Integration | Export from playground → CLI on exported files → report equals playground report; failing rule → non-zero exit; malformed file → error with location |
| T-09 | PR-13 | End-to-end | Refresh restores project, rules, layout; storage disabled → single warning; old-version fixture → migrated or reset notice |
| T-10 | PR-14 | Scripted clean-machine run + UT-5 | Quickstart commands succeed from a fresh environment |

### 6.2 Accessibility checks
Automated scan on every build; before release, a manual keyboard-only run of the full workflow, one screen-reader pass, a reduced-motion check, and a zoom-to-200% check.

## 7. Analytics

Destination for all events: the chosen analytics tool (OD-5). Every event carries: session id (random, per session), app version, campaign parameters captured at landing (source, medium, campaign, content), device class.

| ID | Event | Trigger | Key properties | Verify by |
|---|---|---|---|---|
| EV-01 | `page_viewed` | Any page load | page, referrer, campaign parameters | Load with test parameters; confirm in tool |
| EV-02 | `playground_ready` | First layout shown | load time bucket | Compare count with EV-01 on the playground page |
| EV-03 | `context_changed` | Context control used | field, new value, detected or manual | Manual |
| EV-04 | `rule_edited` | Rule toggled or re-parameterised | rule type, action | Manual |
| EV-05 | `layout_validated` | Validator completes | origin (resolve, suggest, manual, gesture), result, failing rule types, visitor_caused (true/false) | Automated end-to-end assertion on the event queue |
| EV-06 | `suggestion_requested` | Suggest invoked | trigger (typed, palm), own key (true/false) | Manual |
| EV-07 | `suggestion_resolved` | Suggest finishes | outcome (applied, repaired_applied, rejected, error, cap, cancelled), duration bucket | Mocked-provider test |
| EV-08 | `gesture_mode_changed` | Gesture mode state changes | state (requested, permission_denied, model_failed, tracking_started, off) | Manual on two devices |
| EV-09 | `project_exported` | Export completes | rule count, edited rules count | Manual |
| EV-10 | `gesture_committed` | Gesture move or resize ends | kind, result (applied, reverted, cancelled) | Recorded-sequence test |
| EV-11 | `updates_opted_in` | Email opt-in succeeds | none (no address in analytics) | Manual |
| EV-12 | `outbound_clicked` | Click to repository, docs, npm | target | Manual |
| EV-13 | `manual_edit_committed` | Pointer/keyboard move or resize ends | kind, result | End-to-end |

**Metric derivations:** M-1 = sessions with EV-05 where visitor_caused is true ÷ sessions with EV-02. M-2 = sessions with EV-09 ÷ activated sessions.

**Linking a campaign visit to activation:** content links carry campaign parameters. They are captured on landing (EV-01) and attached to every later event in that session, so activation and export can be reported per campaign *within the same session*. What cannot be linked: a later return visit without parameters, a GitHub star, an npm install. For those, use GitHub's own traffic referrers and compare timing against the content calendar.

## 8. Milestones

Hours are estimates. Each milestone ends with something that can be shown publicly.

| ID | Milestone | Depends on | Est. hours | Demonstrable outcome | Completion checks |
|---|---|---|---|---|---|
| MS-0 | Spikes S-1 to S-4 and validation V-0 | — | 12 | Four short written findings and decisions OD-1, OD-4, OD-6 drafted | Each spike has a recorded result against its threshold |
| MS-1 | Core validator | MS-0 | 20 | Command line prints verdicts for a sample layout and rules | T-03 passes; T-08 CLI part passes; TR-P1 measured |
| MS-2 | Playground with resolver and context | MS-1 | 15 | Hosted page: change context, layout and verdicts update | T-01, T-02, T-04, T-09 pass |
| MS-3 | Manual editing and export | MS-2 | 12 | Move and resize with validation; export round-trips to the CLI | T-06, T-08 pass |
| MS-4 | Suggestions | MS-2 | 15 | Typed intent returns a validated layout; cap works | T-05 passes; TR-R1 verified |
| MS-5 | Gesture mode | MS-3, S-1 | 25 | Pinch-move and spread-resize on the hosted playground | T-07 passes; TR-V1, TR-V2 verified; UT-4 run |
| MS-6 | Launch readiness | MS-1 to MS-5 | 16 | Quickstart, analytics verified, accessibility pass, usability round | All PRD release criteria |

Total about 115 hours: roughly 9 weeks at 10–15 hours a week. MS-4 and MS-5 can swap order; MS-5 is the first to cut to "recorded demo only".

### Technical unknowns

| ID | Unknown | Investigation (time-boxed) | Decision it unlocks |
|---|---|---|---|
| S-1 | Can pinch position be made steady enough to place elements? | 4 h: track one hand, apply smoothing, move a box; test on 3 devices and in poor light | OD-6; TR-P3 target |
| S-2 | Does a model return valid, rule-passing specs often enough? | 3 h: 50 intents against the sample catalog; record pass rate before and after one repair | OD-4; whether PR-05 stays in MVP (V-4) |
| S-3 | Which analytics and cap-store options fit the free tier? | 2 h: read limits, send test events | OD-5 |
| S-4 | Can Bricklaw sit in front of json-render's renderer, and what does its own validation already cover? | 3 h: render a spec, intercept it, try the five rule types natively | OD-1; also answers V-0 |

## 9. Deployment, release verification, operations

**Deployment:** every merge to the main branch runs tests and deploys the playground; pull requests get preview deployments. Packages are published manually with a version tag after tests pass.

**Release verification (each deploy):** automated smoke run of T-01 and T-02 against the live URL; manual check of one suggestion, one export, and gesture mode on one device before any announcement.

**Monitoring:** error tracking in the playground (free tier **[Verify]**); `suggest` function logs for error rate and cap hits; daily cost check during launch week; analytics dashboard for the drop-off steps.

### Failure scenarios

| Scenario | Detect | Diagnose | Restore |
|---|---|---|---|
| An invalid layout is shown as applied | Property test in CI; user report; EV-05 with result "fail" followed by an apply | Reproduce from the exported project; find the path that bypassed the apply function | Roll back to the previous deployment; add a regression fixture |
| `suggest` is down or over cap | Spike in EV-07 error or cap outcomes; function logs | Provider status; cap counter; recent deploy | Playground continues without it (TR-R1); raise cap if within budget, or switch to prepared examples; roll back function |
| Cost spike | Daily cost check; cap hits | Usage by day in provider dashboard | Lower caps immediately; switch public path to own-key only |
| Gesture mode fails after a browser update | EV-08 model_failed rate rises | Reproduce on affected browser and version | Mark gestures unavailable for that browser with an explanation; pin library version; pointer/keyboard unaffected |
| A release corrupts stored sessions | Error tracking; reports of lost work | Compare stored schema version with migration code | Roll back; ship a migration; users who exported can re-import (PR-09) |
| Bad package version published | Issue reports; failing quickstart run | Run T-10 against the published version | Deprecate the version and publish a fix; note in the changelog |
