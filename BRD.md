# BRD.md — Goals and context (v2: portfolio scope)

**Product (working name):** Bricklaw, an open-source rule layer and playground for generated interfaces
**Owner:** Joel Owolabi (product designer, design engineer)
**Version:** v2, 2026-11-13. v1 (an open-source product with adoption targets) is in git history.

Labels: **[Fact]** supplied by the owner · **[Evidence]** from a cited source or a test · **[Decision]** settled.

---

## 1. Why this exists now

Bricklaw started as a possible product: a rule layer that checks AI-generated and adaptive layouts against a team's design rules. After building it and testing the market, the owner decided to finish it as a **portfolio and skills piece**, not a business. **[Decision, 2026-11-13]**

The reasons are in PRD §7:
- Design-system linting inside Figma is now covered by Figma's own Check designs and several plugins. **[Evidence]**
- Figma blocks the camera and microphone in plugins (S-5). **[Evidence]**
- Voice and AI editing on the canvas are being built by Figma and Google. **[Evidence]**

## 2. What the project should show

| ID | Goal | Shown by |
|---|---|---|
| G-1 | **Problem framing:** finding a real gap (rules on top of component catalogs) and saying it plainly | PRD §1, case study opening |
| G-2 | **Evidence-led decisions:** spikes with thresholds, recorded usability studies, a market check, and a decision to stop | S-1, S-5, UT-1, UT-2, PRD §7–8 |
| G-3 | **Interaction design under hard constraints:** gestures that stay safe (snap-back, cancel on hand loss, allowed-value steps), with keyboard and screen-reader parity | Playground, UT fixes, MS-6 accessibility checks |
| G-4 | **Design engineering:** a tested open-source package, a CLI and a working product, not only mock-ups | Repository, 121 tests, live playground, quickstart |
| G-5 | **Clear communication:** writing a stranger can follow | README, quickstart, case study, demo video |

## 3. Audience

| Who | What they need to see in 2–5 minutes |
|---|---|
| **Hiring managers and design leads** (primary) | The problem, your role, the key decisions with evidence, before and after, the outcome |
| **Design engineers and developers** | A live demo, a readable repository, the package working from the quickstart |
| **Design community** (LinkedIn, X, design groups) | A short video with the hand-gesture moment, and one clear idea: "edit loosely, land precisely" |

## 4. Deliverables

| ID | Deliverable | Status |
|---|---|---|
| D-1 | Live playground at a public URL | To do (hosting not set up) |
| D-2 | Public repository with a stranger-ready README and MIT licence | README rewritten; repository not public yet |
| D-3 | Case study (page or document) | To do |
| D-4 | 60–90 second demo video | To do (owner records) |
| D-5 | Launch post (LinkedIn or X) | To do |
| D-6 | npm package | Optional |

## 5. Success measures

These are signals that the portfolio piece is doing its job, not business targets.

| ID | Measure | How to check |
|---|---|---|
| S-M1 | The case study is read to the end | Ask 3 designers to read it; can they retell the problem, one decision and one fix? |
| S-M2 | The demo works for a first-time visitor | 3 people open the link cold and change something within a minute |
| S-M3 | Conversations started | Interview requests, messages or comments that mention the project (manual log) |
| S-M4 | Running cost | $0 per month |

## 6. Constraints

- **Time:** solo, part-time. **[Fact]**
- **Budget:** $0 per month. Free hosting; live AI only with the visitor's own key; no paid analytics. **[Decision]**
- **Testing:** one tester and one device so far. The case study states this openly. **[Fact]**
- **Privacy:** no personal data in public files; the owner's face is cropped out of any recording before publishing. **[Decision]**

## 7. Open decisions

| ID | Decision | Recommendation |
|---|---|---|
| OD-2 | Licence | MIT (already in the package) |
| OD-3 | Name and domain | Keep "Bricklaw"; use a free hosting subdomain |
| OD-4 | Live AI on the public site | Prepared examples only at first. Optionally add the suggest handler as a serverless function that accepts the visitor's own key only ($0) |
| OD-5 | Analytics | None for the portfolio release; the event queue stays in the code |
| OD-9 | Case study format | A shareable page, plus a Markdown copy for the owner's portfolio site |
| OD-10 | Public repository history | **Decided 2026-11-13: keep the full history.** One early screenshot in the history shows part of the webcam preview (a hand, not a face); the current files have it covered |
