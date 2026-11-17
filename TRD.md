# TRD.md — Technical record (v2: what's built)

**Product (working name):** Bricklaw
**Linked documents:** BRD.md (goals), PRD.md (requirements PR-x and their status)
**Version:** v2, 2026-11-13. v1 (the build plan, with estimates and unbuilt infrastructure) is in git history.

---

## 1. Architecture

An npm-workspaces TypeScript monorepo. The playground is static and runs fully in the browser. One optional server handler is used for live AI suggestions.

| Part | Path | Responsibility |
|---|---|---|
| Core package | `packages/core` | Rule format (five types), project parsing with located errors, validator, deterministic resolver, the single `apply()` gate, CLI. Zero runtime dependencies |
| Playground | `apps/playground` | Session state, renderer for the sample catalog, context controls, verdicts, rule editors, canvas editing, export, undo, local saving |
| Gestures | `apps/playground/src/gestures` | Camera and hand landmarks (MediaPipe Hand Landmarker, loaded only when turned on), One Euro smoothing, pinch state machine, palm hold, frame-rate guard |
| Voice | `apps/playground/src/voice` | Push-to-talk speech recognition (browser), a command parser (the instant lane), a runner that applies commands through the canvas commit path (origin `voice`), and the AI fallback |
| Suggestions | `apps/playground/server/suggest.ts`, `api/suggest.ts` | Server handler that asks Claude for a layout patch, with caps and timeouts. Dev middleware in Vite; on Vercel, `api/suggest.ts` runs it in own-key-only mode |
| Repair | `apps/playground/src/repair.ts` | Before re-resolving, snaps values that break allowed-values rules to the nearest allowed value |
| Design system | `design-system` | Tokens, components, examples and the contrast audit script |
| Figma access test | `tools/figma-access-test` | Development plugin and relay used for spike S-5 (not part of the product) |

**The one rule that holds everywhere:** every path to an applied layout goes through `apply()`, which refuses a layout without a passing report made for exactly that layout. The playground adds one relaxation (UT-1): a manual or gesture edit that adds no *new* failure is kept, and the layout stays flagged until it's fixed.

### Key decisions

| Decision | Choice | Why |
|---|---|---|
| Layout format | json-render's flat spec (`root` + `elements`), with no dependency on json-render (S-4) | Works in front of any renderer; nothing to translate |
| Rules as data | Five declarative types; project files never execute code | Safe to import; readable by designers |
| Resolver | Plain deterministic code, ranked variants, capped search | Instant, free and reproducible; AI only for suggestions |
| State | Browser local storage plus export; no accounts or database | $0 running cost; no personal data held |
| Hand tracking | On the device; frames and landmarks never leave the browser | Privacy; no server cost |
| Edits from imprecise input | Resize steps through allowed values (UT-2); off-list values snap on re-resolve (UT-1) | Gesture, voice or AI input can't land off-system |

## 2. Data

| Record | Where it lives |
|---|---|
| Catalog, rules, context, layout | Browser local storage (versioned); exported as one JSON project file |
| Validation report | Derived on every change; never stored |
| Suggestion request | Sent to the suggest handler only when a suggestion is requested; intent text is never logged or put in analytics |
| Analytics events | In-memory queue (`window.__bricklawEvents`); not sent anywhere in the portfolio release |

## 3. Non-functional requirements: status

| ID | Requirement | Status |
|---|---|---|
| TR-A1 | Every action has a keyboard path | **Pass** (keyboard walkthrough, MS-6) |
| TR-A2 | WCAG 2.2 AA for the playground's controls | **Partial:** contrast and names pass in both themes, and all 57 controls have focus rings. The screen-reader pass and an axe scan are still to do |
| TR-A3 | Verdicts and notes announced; reduced motion respected | **Pass** for live regions and motion rules; to confirm in the screen-reader pass |
| TR-P1 | Validator under 50 ms (50 elements, 20 rules) | **Pass:** 0.2 ms median |
| TR-P3 | Hand tracking at a usable frame rate | **Pass on one laptop:** 29.9 fps. Below 15 fps for 3 s turns gestures off |
| TR-P4 | Gesture assets load only when gesture mode is turned on | **Pass** (separate bundle, about 7.5 MB model fetched on demand) |
| TR-S1 | Imported project files parsed as data only | **Pass** (hostile-file tests) |
| TR-S2 | Provider keys never in the bundle or logs | **Pass** (server-side key; an own key is kept in browser memory and sent per request to the handler) |
| TR-V1 | Camera frames and landmarks never leave the device | **Pass** |
| TR-V2 | Camera only after an explicit action; visible indicator; released on off | **Pass** (indicator dot on the hand button) |
| TR-V3 | No intent text, project content or personal identifier in analytics | **Pass** (checked end to end) |
| TR-R1 | Playground works without the suggest handler | **Pass** (prepared examples work offline) |
| TR-R2 | Sessions survive refresh; old versions reset with notice | **Pass** |

## 4. Tests

150 automated tests: `npm test` at the repository root.

| Area | Tests | Covers |
|---|---|---|
| Core (`packages/core/test`) | 41 | Each rule type, project parsing with located errors, resolver determinism, the `apply()` gate, CLI exit codes, a performance benchmark |
| Playground (`apps/playground/test`) | 109 | Session (opening, context, rule edits, undo, persistence); editing and export round trip to the CLI; suggestions with a mocked provider (applied, repaired, rejected, timeout, cap, cancel, latest-only); gestures from recorded landmark sequences (pinch, smoothing, grace, look-back, palm hold, frame-rate guard); usability fixes (already-failing rules, value snapping, header and checkout rules, resize steps, Start over, outdated saved sessions); analytics events; the public function never using a server key; voice commands (parser phrases, instant edits with rule checks, pointing, named targets, limits, AI hand-off) |

## 5. Spikes

| ID | Question | Result |
|---|---|---|
| S-1 | Can a pinch be steady enough to place elements? | Pass on frame rate, completion and tracking loss; borderline on wobble; one device and one tester. Gestures ship as Experimental |
| S-2 | Does a model return valid layouts often enough? | Not run. Live AI is off by default in the portfolio release |
| S-4 | Can Bricklaw sit in front of json-render? | Yes, same format and no dependency (desk research) |
| S-5 | Can gestures and voice work in Figma? | No inside plugins (camera and mic blocked). A side window can drive Figma (median 70 ms). Not pursued |

## 6. Milestones

| ID | Milestone | Status |
|---|---|---|
| MS-1 | Core validator and CLI | Done |
| MS-2 | Playground with resolver and context | Done |
| MS-3 | Manual editing and export | Done |
| MS-4 | AI suggestions | Done |
| MS-5 | Gesture mode (Experimental) | Done |
| MS-6 | Launch readiness | Mostly done: quickstart, accessibility checks, analytics check. Open: screen-reader pass, hosting |
| MS-7 | Portfolio release | To do: hosting, public repository, case study, demo video (BRD §4) |

## 7. Deployment (portfolio release)

Step-by-step: [docs/deploy.md](docs/deploy.md).


- **Hosting:** the playground's `dist` folder on a free static host (Vercel, Netlify or Cloudflare Pages).
- **Suggestions:** every live request, including one with the visitor's own key, goes through the `/api/suggest` handler. On a static host without that function, prepared examples still work and live suggestions show their error message. To offer live suggestions, deploy the handler as a serverless function that accepts **own keys only** (no shared key, so $0 cost).
- **Before publishing:** run `npm test` and `npm run build`, then open the live URL in a clean browser and check that the sample loads with all verdicts passing.
- **Running cost:** $0.
