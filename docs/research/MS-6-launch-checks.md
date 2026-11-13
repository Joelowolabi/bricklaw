# MS-6 launch checks (2026-11-13)

Results against the PRD §9 release criteria that can be checked without other people. Each item is marked done, partial or still open.

## Quickstart (PR-14) — done, needs UT-5
- `docs/quickstart.md` goes from a playground export to a first verdict: CLI, exit codes, a code example, a CI line and troubleshooting.
- **Checked:** every step was run in a clean folder. The package installed, the CLI exited 0, 1 and 2 as described, the code example printed "Safe to show.", and a malformed file named its line and column.
- **Open:** the package isn't on npm yet, so the guide says how to install from a local checkout until the first release. UT-5 (a developer new to the project finishes in 10 minutes or less) still needs real developers.

## Accessibility (TRD §6.2, TR-A1 to A3) — automated and keyboard checks pass; screen-reader pass open
| Check | Result |
|---|---|
| Text contrast, dark and light, opening state and a failing state with an open rule editor and the gesture bar | No text below 4.5:1 (design-system `audit.js`) |
| Every control has a name | Pass. The one finding (`#intent` and a rule-editor input) was a false positive: both use `<label for>`, which the audit script doesn't follow |
| Visible focus ring | All 57 focusable controls show one |
| Keyboard-only editing (TR-A1) | Focus the canvas, ↓ to select, Alt+↓ to propose, Enter to apply. Every gesture action has a pointer or keyboard path (the open palm becomes the typed Suggest) |
| Live announcements (TR-A3) | Note, verdicts, suggestion status, gesture state and history are live regions |
| Page structure | `lang="en"`, one `main`, no duplicate ids. **Fixed:** the page had no `h1`, so the brand is now the heading |
| Reduced motion | Existing design-system rules cover it; the new camera-on dot respects it |

**Open:** a manual pass with a desktop screen reader (NVDA or Narrator) is needed for TR-A2 and TR-A3. An automated axe scan was not run: loading axe-core from a CDN into the page was blocked in this environment.

## Analytics (TRD §7) — verified end to end, with two events blocked
Checked in the browser on the event queue (`window.__bricklawEvents`), with `?utm_source=test&utm_campaign=ms6`:

| Event | How verified | Result |
|---|---|---|
| EV-01 page_viewed, EV-02 playground_ready | Browser | Pass; campaign fields on every event, one session id |
| EV-03 context_changed, EV-04 rule_edited, EV-05 layout_validated | Browser and tests | Pass. visitor_caused is false on open and true after the visitor acts |
| EV-06/07 suggestions | Tests (mocked provider). **Fixed:** prepared examples now send these too, with trigger "example" |  Pass |
| EV-08 gesture_mode_changed | Browser (camera blocked: requested → permission_denied) | Pass |
| EV-09 project_exported, EV-13 manual_edit_committed | Tests | Pass |
| EV-10 gesture_committed | **Added** a session test (applied and reverted) | Pass |
| Privacy | The typed intent text never appears in any event | Pass |
| EV-11 updates_opted_in | — | **Blocked:** no opt-in form yet (PR-15, a should-have) |
| EV-12 outbound_clicked | Hook added: any `<a data-outbound="repo">` reports a click | **Blocked:** no repository or docs links until the name and domain are decided |

The events still go to an in-memory queue until an analytics tool is chosen (OD-5).

## Also done in this pass (UT-1 findings 4–8)
- **Finding 4 (part):** the open-palm countdown runs only while the hand is over the canvas.
- **Finding 5:** two new sample rules, "Header on top" and "Checkout at the bottom" (10 rules now).
- **Finding 6:** passing and turned-off verdicts fold into one line each. In a 1280×680 window with a failing rule, the right panel scrolls about 90 px instead of about 400 px.
- **Finding 7:** the phone preview no longer selects text while you drag.
- **Finding 8:** "All on" and "All off" buttons for rules, as one undo step.

## Still open before launch (PRD §9)
1. **Usability round:** UT-1 (5 people), UT-2 and UT-5 (developers). This needs other testers.
2. **Gestures:** a retest with a real camera after the UT-1 fixes, then V-3 with 5 people before the Experimental label comes off.
3. **Screen reader:** a manual pass.
4. **Cost projection (BO-4):** needs the AI provider decision (OD-4).
5. **Public claims:** check every claim in the playbook is supported.
6. **Decisions:** name and domain (unblocks EV-12 and the npm release), analytics tool (OD-5).
