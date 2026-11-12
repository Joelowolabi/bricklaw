# BRD.md — Business Requirements Document

**Product (working name):** Bricklaw — an open-source rule layer and playground for generated interfaces
**Owner:** Joel Owolabi (founder, design engineer)
**Status:** New project, pre-validation. Drafted 11 Nov 2026.

Labels used throughout: **[Fact]** supplied by the founder · **[Evidence]** from a cited source · **[Assumption]** to test · **[Recommendation]** proposed here · **[Open]** founder decision pending · **TBD** unknown.

---

## 1. Current-state summary

| Item | Summary |
|---|---|
| Product | An open-source tool that lets a designer define the *rules* an interface must obey, then checks every generated or hand-edited layout against those rules before it is shown. It ships with a browser playground where layouts adapt to context (audience level, network quality) and can be driven by hand gestures through a webcam. |
| Intended user | Designers and design engineers. **[Fact]** |
| Problem | AI and adaptive logic can now assemble interfaces from a component catalog, but nothing designer-facing checks whether the result is *good by the team's own design rules*, or explains why not. **[Assumption AS-1]** |
| Goal | An open-source tool, not a paid product. **[Fact]** |
| Capacity | 10–15 hours a week. Running costs on free tiers, hard ceiling about $20 a month. **[Fact]** |
| Stage | Idea. No code, users, or baselines yet. |

### What changed after checking the landscape

The original concept had three parts: (1) AI assembles screens only from your components, (2) the interface adapts to network and user context, (3) hand gestures control the canvas.

Part 1 already exists as open source. **[Evidence]** Vercel Labs' json-render lets developers define a catalog of permitted components with schemas, and a model generates a JSON spec constrained to that catalog ([InfoQ, Mar 2026](https://www.infoq.com/news/2026/03/vercel-json-render)). Google's A2UI is an open protocol with the same core idea: the client keeps a catalog of trusted components and the agent can only request those ([Google Developers Blog, Dec 2025](https://developers.googleblog.com/introducing-a2ui-an-open-project-for-agent-driven-interfaces/)).

**[Recommendation]** Do not rebuild that. Build the layer those tools leave open: a catalog schema says what is *allowed*; design rules say what is *acceptable* (one primary action per view, spacing from the scale only, slow-network views carry no heavy media). Bricklaw is that rule layer, with a playground that makes it visible and a gesture mode that makes it memorable.

**[Open OD-1]** Whether existing tools already cover composition-level design rules has not been verified. Validation step V-0 below resolves this before any build.

---

## 2. Customer and user

| Role | Who | Notes |
|---|---|---|
| End user | Designers and design engineers who own or contribute to a component library and are experimenting with generated or adaptive UI | **[Fact]** audience choice; **[Assumption AS-1]** that they feel this problem |
| Chooser | The same person for personal and side projects. For team use, a design-system lead or front-end lead | **[Assumption]** |
| Payer | No one. The project is free and open source. The founder pays running costs | **[Fact]** |

Secondary audience (not the user, but matters for BO-3): people who watch the demo and judge the craft, such as design leads and the design-engineering community.

## 3. The problem

**When it occurs [Assumption]:** when a team lets something other than a designer assemble a view — an LLM, a personalization rule, a low-bandwidth fallback. The designer is no longer in the loop for each screen.

**How people handle it today [Assumption unless marked]:**
- Constrain the model to a component catalog with typed props. **[Evidence]** This is what json-render and A2UI provide.
- Write guidance in the model prompt ("use only one primary button") and hope it holds.
- Review generated output by eye, or do not ship generated UI at all.
- For slow networks, rely on whatever fallback the developer happened to build, usually undesigned.

**What it costs [Assumption]:** review time per generated view; off-brand or unusable views reaching users; designers excluded from generative-UI work because the control surface is code and prompts. None of these costs is measured yet. Section 8 says how to collect evidence.

## 4. Opportunity, alternatives, positioning

| Alternative | What it gives | Why a user might stay | Why they might switch or add Bricklaw |
|---|---|---|---|
| json-render (Vercel Labs) | Catalog-constrained generation, multi-platform renderers | Backed by Vercel, large community | Bricklaw adds rule checks and explanations on top; it complements rather than replaces **[Assumption AS-6]** |
| A2UI (Google) | Open protocol for agents to describe UI from a client catalog | Interoperability across agents | Same as above; aimed at agent builders, not designers |
| Prompt instructions | Free, immediate | No new tool | No guarantee, no explanation, not testable |
| Manual review | Trusted | Works at low volume | Does not scale; no record of which rule failed |
| Lint rules / visual regression tests | Familiar to engineers | Already in CI | Check code or pixels, not composition rules of a generated spec; not designer-authored |

**Positioning statement [Recommendation]:**
For designers and design engineers working with generated or adaptive interfaces, Bricklaw is an open-source rule layer that checks every layout against your design rules and explains each verdict. Unlike catalog-only tools, which stop at "is this component allowed", Bricklaw answers "is this composition acceptable here, for this user, on this connection".

Claims in that statement that need evidence before publishing are listed in the playbook, section 1.

## 5. Business objectives

| ID | Objective | Why it matters |
|---|---|---|
| BO-1 | Designers and design engineers try the playground and reach a first meaningful result | Proves the concept is understandable and usable |
| BO-2 | Learn whether rule-governed UI is a real need worth continuing | Decides whether to invest beyond the MVP |
| BO-3 | Build the founder's public credibility in design engineering | **[Fact]** founder wants a project people see as out of reach |
| BO-4 | Keep running costs on free tiers, never above $20 a month | **[Fact]** budget constraint |

## 6. Business model, acquisition, costs, constraints

**Model [Recommendation]:** free and open source, no revenue in the MVP. **[Open OD-2]** licence choice: MIT recommended for adoption; confirm compatibility with any dependency licences (json-render is reported as Apache-2.0, which permits use from an MIT project; verify at source).

Later options, none committed: sponsorship, paid workshops or consulting on rule authoring, a hosted validation service. Revisit only if BO-2 evidence is strong.

**Acquisition assumptions:**
- **[Assumption AS-5]** Short videos of the gesture mode earn attention, and some viewers click through to the playground.
- **[Assumption]** A clear README and a ten-minute quickstart convert visiting developers into users of the package.
- **[Assumption]** Posting in design-engineering and front-end communities reaches the audience. No evidence yet on which community.

**Key costs:**

| Cost | Estimate | Note |
|---|---|---|
| Founder time | About 115 hours, roughly 9 weeks at 10–15 h/week | **[Recommendation]**; see TRD milestones |
| Hosting | $0 expected | Static playground on a free tier; verify limits |
| AI calls for layout suggestions | Capped; $0–15/month | Daily cap plus bring-your-own-key option |
| Domain | TBD | **[Open OD-3]** subdomain of existing site ($0) or new domain |
| Analytics, email list | $0 expected | Free tiers; verify limits |

**Constraints:** solo builder; part-time; no budget for paid acquisition; webcam hand tracking quality varies by device and lighting; automatic network detection is not available in every browser. **[Evidence]** The Network Information API is supported in Chrome and Edge but not Firefox or Safari ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/Network_Information_API)).

## 7. Business metrics

All baselines are **TBD** (new project). Targets are **proposed** and should be reset after the first two weeks of live data.

| ID | Metric | Definition and calculation | Source | Proposed target | Review |
|---|---|---|---|---|---|
| M-1 | Playground activation rate | Sessions with at least one validated layout change caused by the visitor ÷ all playground sessions | Analytics events (TRD EV-02, EV-05) | 40% | Weekly |
| M-2 | Export rate | Activated sessions with a project export ÷ activated sessions | EV-09 | 8% | Weekly |
| M-3 | Repository interest | GitHub stars and forks, cumulative | GitHub Insights | 150 stars in 30 days | Weekly |
| M-4 | Package use | npm weekly downloads (noisy: includes bots and CI) | npm | Trend up week on week; no absolute target | Weekly |
| M-5 | External contribution | Issues and pull requests opened by people other than the founder in 30 days | GitHub | 5 | Monthly |
| M-6 | Update list | Email opt-ins, cumulative | Email tool | 50 in 30 days | Weekly |
| M-7 | Running cost | Sum of invoices and metered usage for the month | Provider dashboards | ≤ $20, goal $0 | Monthly |
| M-8 | Founder reach | Inbound conversations attributable to the project (interview requests, collaboration offers, talk invites) | Manual log | 3 in 60 days | Monthly |

Mapping: BO-1 → M-1, M-2 · BO-2 → M-2, M-3, M-4, M-5 · BO-3 → M-3, M-8 · BO-4 → M-7.

## 8. Validation plan

Run V-0 to V-3 before building beyond the technical spikes. Total effort about 10–12 hours.

| ID | Assumption | Who to learn from | What to test | Evidence to collect | Proceed | Narrow | Pause |
|---|---|---|---|---|---|---|---|
| V-0 | AS-6: existing tools do not already check composition-level design rules | Primary docs and repositories of json-render and A2UI | Read their validation and rules features; try to express 5 sample rules | Table: rule → expressible natively? | ≤ 2 of 5 expressible natively | 3–4 expressible: position as a designer-facing front end to their rules | 5 of 5 with a designer-friendly surface already available |
| V-1 | AS-1: designers want to govern by rules | 6–8 designers and design engineers who maintain a component library | 30-minute interview: how they would trust generated UI; show a 60-second concept walkthrough | Count who name a current project they would try it on; verbatim objections | ≥ 4 of 8 name a project | 2–3: narrow to design-system leads only | ≤ 1 |
| V-2 | AS-2: real design rules fit a small declarative format | Same participants | Ask each to write their five most important composition rules in plain language | % of rules expressible with the planned rule types (PRD section 4) | ≥ 70% | 50–69%: add one rule type, cut others | < 50%: rethink the format |
| V-3 | AS-3: gesture control is usable, not just watchable | 5 people, mixed devices | Spike build: move and resize one element by hand | Completion within 60 s after 2 minutes of practice; device and lighting notes | ≥ 4 of 5 | 2–3: ship gestures as a labelled experiment | ≤ 1: drop to demo video only |
| V-4 | AS-4: a model returns valid, rule-passing layouts often enough | None (technical) | 50 intents against the sample catalog | Pass rate first try and after one repair | ≥ 80% after repair | 60–79%: suggestions pick from templates | < 60%: remove live AI from MVP |
| V-5 | AS-5: gesture clips drive visits | Public audience | One teaser clip with a tracked link to a waitlist page | Views, link clicks, opt-ins | Click-through ≥ 1% of views | Below: test a different hook | No signal after 3 clips: lead with the validator story |

If AS-1 is wrong, the project still serves BO-3 as a showcase, but BO-2 fails and scope should shrink to the playground only (no package, no docs investment).

## 9. Dependencies, risks, founder decisions

**Dependencies:** an in-browser hand-tracking library (MediaPipe Hand Landmarker runs in the browser via an npm package, [Google AI Edge docs](https://developers.google.com/edge/mediapipe/solutions/vision/hand_landmarker/web_js)); an LLM provider with structured output; a generative-UI spec format (own or json-render's); free-tier hosting and analytics.

| Risk | Likelihood | Impact | Response |
|---|---|---|---|
| A large project ships the same rule layer | Medium | High | V-0 first; stay complementary; designer-facing focus |
| Gesture mode feels unreliable | High | Medium | Pointer and keyboard do everything gestures do; gestures gated by V-3 |
| Scope exceeds 10–15 h/week | High | High | Milestones are independently showable; cut order defined in PRD section 3 |
| AI cost spike from a viral post | Low | Medium | Daily cap, bring-your-own-key, cached examples |
| Attention without adoption | Medium | Medium | Track M-2 and M-5, not only stars; see handoff diagnostics |

**Founder decisions that affect MVP investment:**

| ID | Decision | Recommendation | Needed by |
|---|---|---|---|
| OD-1 | Build on json-render's spec and renderer, or own format | Build on it if V-0 and spike S-4 confirm fit; saves an estimated 15–20 hours | End of week 2 |
| OD-2 | Licence | MIT | Before first public commit |
| OD-3 | Name and domain | Check npm, GitHub and domain availability for the working name | Before teaser clip |
| OD-4 | Live AI in the MVP: proxy with cap, bring-your-own-key, or both | Both | After V-4 |
| OD-5 | Analytics tool | Choose after verifying free-tier custom-event limits | End of MS-0 (spike S-3) |
| OD-6 | Are gestures a must-have for launch | Yes if V-3 passes; otherwise launch as "experimental" | After V-3 |
