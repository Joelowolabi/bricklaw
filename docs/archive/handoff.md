# handoff.md — Connections, Operating Plan and Next Actions

**Product (working name):** Bricklaw
**Covers:** BRD.md, PRD.md, TRD.md, growth-and-content-playbook.md

---

## 1. How the IDs connect

| Prefix | Meaning | Defined in |
|---|---|---|
| BO | Business objective | BRD §5 |
| AS / V | Assumption / validation step | BRD §8 |
| OD | Open founder decision | BRD §9 |
| M | Business and product metric | BRD §7, PRD §8 |
| PR | Product requirement | PRD §6 |
| UT | Usability test task | PRD §7 |
| TR | Technical requirement | TRD §5 |
| T | Functional test | TRD §6 |
| EV | Analytics event | TRD §7 |
| MS / S | Milestone / spike | TRD §8 |

### One complete example

| Link | Item |
|---|---|
| Business objective | **BO-1**: designers and design engineers try the playground and reach a first meaningful result |
| Assumption | **AS-1**: designers want to govern generated UI by rules (tested by V-1) |
| Hypothesis | **H-1**: immediate re-checking with readable verdicts gets 40% of sessions to activate |
| Product requirements | **PR-02** (context change re-resolves the layout) and **PR-03** (every applied layout has a verdict per rule) |
| Technical requirements | **TR-P2** (context change to updated layout under 200 ms, proposed) and the single apply function in TRD §2 |
| Tests | **T-02** (deterministic resolve; unsatisfiable context keeps the last valid layout) and **T-03** (verdict content; apply never accepts a failing report); usability **UT-2** |
| Events | **EV-02** `playground_ready`, **EV-03** `context_changed`, **EV-05** `layout_validated` |
| Metric | **M-1** activation = sessions with a visitor-caused EV-05 ÷ sessions with EV-02 |
| Post-launch decision | If M-1 is under 25% after 300 sessions *and* most activated sessions got there through a context change, make the context control the first thing a visitor is asked to do. If M-1 is under 25% and sessions end before any interaction, re-run UT-1 before changing anything. If M-1 is at or above 40%, shift effort to export and quickstart (M-2) |

## 2. Phased operating plan

Timeline is proposed for 10–15 hours a week. Dates are TBD; set them once OD-1 is decided.

| Phase | Weeks | AI can prepare | Founder owns | Evidence to move forward |
|---|---|---|---|---|
| 1. Validation | 1–2 | Interview guide and outreach messages; the V-0 comparison table from primary docs; synthesis of interview notes; spike write-ups | Running interviews; running spikes S-1 to S-4; decisions OD-1, OD-2, OD-3 | V-0 and V-1 meet "proceed" or "narrow"; each spike has a result against its threshold |
| 2. Prototype testing | 3–5 (overlaps build) | Test script from PRD §7; note-taking template; findings summary against the decision thresholds | The prototype and all design work; moderating sessions; deciding OD-6 | UT-1 at least 3 of 5; UT-2 at least 4 of 5 |
| 3. Implementation | 2–8 | Code for MS-1 to MS-5 under review; test fixtures; rule-type tables; docs drafts | Architecture decisions; code review; the sample catalog's design; scope cuts using the PRD cut order | Each milestone's completion checks in TRD §8 |
| 4. QA | 8–9 | Test runs; accessibility scan results; quickstart clean-run script; release checklist status | Manual gesture device matrix; keyboard and screen-reader pass; go or no-go | All PRD §9 release criteria |
| 5. Launch | 9 | Channel drafts; link list with campaign parameters; launch-day checklist | Final approval of every post; recording footage; publishing; replying | Analytics verified live; cost within BO-4 on day 3 |
| 6. Post-launch | 10–13 | Weekly and monthly reviews; issue triage summaries; experiment proposals | Choosing experiments; proceed, narrow or pause at day 30 | M-2 and M-5 against targets; BRD §8 thresholds |

## 3. Investigating three outcomes

Do not choose an action until the "data needed" column is filled.

### A. Content gets attention but few visits
| Check | Data needed | What it would mean |
|---|---|---|
| Click-through per piece and per format | Views and link clicks per piece; at least 3 pieces per format | Low everywhere: the call to action or destination is weak. Low on video only: the platform suppresses links, so move the link to profile and comments |
| Does the piece promise something the link delivers | The hook text next to the destination | Pre-launch pieces pointing at a waitlist convert worse than "try it" links; that is expected, not a failure |
| Who engaged | Commenter and follower profiles (manual sample of 30) | If mostly onlookers, not designers, the hook is entertainment rather than relevance: lead with the rule story, keep gestures as the closer |

### B. Visits produce few opt-ins or stars
| Check | Data needed | What it would mean |
|---|---|---|
| EV-02 ÷ EV-01 on the playground | Both events by campaign and device class | Low ratio: visitors leave before the first layout shows. Look at load time on slow connections (TR-P5) and phone share |
| EV-12 outbound clicks to the repository | Count per session | Low: the path to the repository is not offered at the moment of value (after a verdict, after export) |
| Activation among non-opt-ins | M-1 for sessions without EV-11 | High activation and low opt-in is fine for an open-source tool: stars and exports matter more than emails. Reconsider whether opt-ins are a goal at all |

### C. Opt-ins or stars but little meaningful use
| Check | Data needed | What it would mean |
|---|---|---|
| Drop-off step | Sessions at each step: opened → ready → first interaction → activated → exported | Stall before first interaction: comprehension (re-run UT-1). Stall between activated and exported: no reason to take it away, or the quickstart is too far from the playground |
| Quickstart success | T-10 clean run; 3 fresh UT-5 sessions | Over 10 minutes or failures: fix docs before any new feature |
| Stars versus npm downloads versus issues | GitHub and npm, weekly | Stars up and downloads flat: people admire it and do not need it. That weakens AS-1; go back to BRD §8 and consider narrowing to the showcase |
| What exporters do next | Follow-up message to anyone who opened an issue or opted in | Direct answers on what blocked real use (usually: "I can't bring my own components") |

## 4. Consistency check

| Check | Result |
|---|---|
| Target audience | Designers and design engineers in BRD §2, PRD §1, playbook §1. Consistent |
| MVP scope | PRD §3 list matches TRD milestones MS-1 to MS-6 and the BRD cost estimate (115 hours in both) |
| Gesture status | Conditional everywhere: BRD OD-6, PRD PR-07 (must only if V-3 passes), TRD MS-5 (first to cut), playbook message 4 and claims register (publish only after MS-5) |
| Release criteria vs launch claims | Every playbook claim marked "needs evidence" points to a test, TR item or decision; release criterion 8 requires all to be supported |
| Every must-have has a test | PR-01→T-01 · PR-02→T-02 · PR-03→T-03 · PR-04→T-04 · PR-05→T-05 · PR-06→T-06 · PR-07→T-07 · PR-08→T-08 · PR-13→T-09 · PR-14→T-10 · PR-16→T-08 |
| Every key metric has a collection plan | M-1 (EV-02, EV-05) · M-2 (EV-09) · M-3, M-5 (GitHub) · M-4 (npm) · M-6 (email tool, EV-11) · M-7 (provider dashboards) · M-8 (manual log) |
| Known gaps | All baselines TBD. Analytics tool, LLM provider, name, domain, dates not chosen. Retention is a weak proxy without accounts. Whether existing tools already cover design-rule validation is unverified until V-0 |

## 5. Next three actions

1. **Run V-0 and spike S-4 together (about 3 hours).** Read the primary docs for json-render and A2UI, try to express five sample rules natively, and write the result as a table. This decides whether the project's core idea is open ground, and settles OD-1.
2. **Book 6–8 interviews for V-1 and V-2.** Send the outreach this week; the interviews take the longest to schedule and they decide whether to build the package or only the showcase.
3. **Run spike S-1 (about 4 hours) and record it.** One hand, one box, smoothing. It answers the biggest technical unknown and gives you the first clip for the content calendar.
