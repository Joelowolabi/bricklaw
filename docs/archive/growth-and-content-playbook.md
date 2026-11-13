# growth-and-content-playbook.md — Growth & Content Playbook

**Product (working name):** Bricklaw
**For:** an AI social media manager, content creator or growth assistant working with the founder
**Linked documents:** BRD.md (BO-x, M-x), PRD.md, TRD.md (EV-x)

Read this first: the product is pre-launch and open source. Nothing is built yet. Do not write as if it exists until the founder confirms the relevant milestone (TRD MS-x) is live.

---

## 1. Foundations

**Audience:** designers and design engineers who work with component libraries and are curious or uneasy about AI-generated interfaces. Secondary: front-end engineers, and design leads who follow design-engineering work.

**Positioning:** catalog tools decide what a generated interface is *allowed* to contain. Bricklaw checks whether the result is *acceptable* by your design rules, and says why.

**Key messages:**
1. Stop drawing every screen. Write the rules a screen must obey.
2. Every layout gets a verdict you can read, rule by rule.
3. The same rules adapt the interface to the person and the connection.
4. You can drive it with your hands. (Use only after MS-5 is live.)
5. Open source, built in public by one design engineer.

**Brand voice:** a practitioner showing work. Plain words, specific numbers, first person. Curious, not hyped. Admits what does not work yet. No "revolutionary", no "the future of design", no claims about replacing designers.

**Content pillars:**

| Pillar | What it covers | Serves |
|---|---|---|
| The idea | Rules over screens; allowed versus acceptable | BO-1, BO-2 |
| Build log | Weekly progress, spikes, failures, decisions | BO-3 |
| Demos | Short clips: context switching, verdicts, gestures | BO-1 |
| Teaching | How to write a good design rule; what makes a rule checkable | BO-2 |
| Real-world conditions | Designing for slow and costly connections | BO-1 |

**Claims register:**

| Claim | Status | Evidence needed before publishing |
|---|---|---|
| "Open source" | Supported once the repository is public | Public repository with licence |
| "Checks every layout against your rules" | Needs evidence | Test T-03 passing; release criterion 2 |
| "No invalid layout is ever shown" | Needs evidence | Same; avoid "ever" unless the property test is in place |
| "Works with your hands, in the browser" | Needs evidence | MS-5 live; OD-6 decided. If experimental, say so |
| "Your camera feed never leaves your device" | Needs evidence | TR-V1 verified |
| "Adapts to your network" | Partly supported | Manual control: after MS-2. Automatic detection works only in some browsers (Chrome and Edge, per [MDN](https://developer.mozilla.org/en-US/docs/Web/API/Network_Information_API)); always say so |
| "Works with json-render" or any named tool | Needs evidence | OD-1 decided and working |
| "Nothing else does this" | Do not use | V-0 only checks two tools |
| Any usage number | Needs evidence | Screenshot or export from the source |

## 2. Channels

No audience data exists yet, so every channel choice is an **assumption** to test in the first four weeks.

| Channel | Job | Formats to test | Sustainable cadence |
|---|---|---|---|
| X | Reach design engineers; build-in-public thread of record | Short posts with a clip or image; one thread a week | 3 posts a week |
| LinkedIn | Credibility with design leads and peers (BO-3) | Reflective build-log posts; clip posts | 1 a week |
| Short video (TikTok, Reels, Shorts) | Attention for the gesture and context demos (AS-5) | 20–40 second screen-plus-hands clips with captions | 1 a week once there is something to show |
| GitHub repository | Convert interest into use; home for the quickstart | README with a short demo clip; changelog; "good first issue" labels | Updated per milestone |
| Community posts (front-end and design-engineering forums, Show HN, Product Hunt) | Launch spikes and feedback | One written launch post per community | Launch week only, then by milestone |

Content time budget: 2–3 hours a week out of the 10–15. If it costs more, drop short video first until MS-5.

## 3. Launch plan

Destinations: **waitlist page** (before launch), **playground** and **repository** (from launch). All links carry campaign parameters (see section 7).

### Pre-launch (from now until MS-6)

| Activity | Audience | Message | Format | Call to action | Destination | Timing | Success measure |
|---|---|---|---|---|---|---|---|
| Announce the project | Designers, design engineers | "I'm building a rule layer for generated interfaces, in public" | X post + LinkedIn post | Follow the build | Waitlist page | Week 1 | Opt-ins; replies naming a use case |
| Recruit interviewees (V-1, V-2) | Designers who maintain a component library | "30 minutes: how would you trust a generated screen?" | Direct messages; one public post | Book a slot | Scheduling link | Weeks 1–2 | 6–8 interviews booked |
| Spike clips | Broad tech and design | "First time moving a UI element with my hand" | Short video | Follow for the build | Waitlist page | After S-1 | V-5 threshold: click-through ≥ 1% of views |
| Weekly build log | Followers | What shipped, what broke, next decision | Thread | Reply with a rule you would write | Waitlist page | Weekly | Replies; opt-ins |
| Teaching post | Designers | "Five design rules a machine can check, and three it can't" | Carousel or thread | Share your own rule | Waitlist page | After V-2 | Saves, shares, rules submitted |

### Launch (week MS-6 completes)

| Activity | Audience | Message | Format | Call to action | Destination | Timing | Success measure |
|---|---|---|---|---|---|---|---|
| Launch post | All followers | The problem, the 30-second demo, what it is and is not | X thread, LinkedIn post | Try the playground | Playground | Day 1 | M-1 for launch-campaign sessions |
| Demo video | Short-video audience | One continuous take: change context, break a rule, fix it by hand | Short video | Try it yourself | Playground | Day 1 | Click-through; EV-08 tracking_started |
| Community launch | Developers | What it validates, how to install, known limits | Written post | Run the quickstart | Repository | Days 2–3 | Stars (M-3), issues (M-5) |
| Email to list | Waitlist | It's live; here is the two-minute path | Email | Open the playground | Playground | Day 1 | Click rate; activation of email sessions |

### Post-launch (weeks 1–4 after)

| Activity | Audience | Message | Format | Call to action | Destination | Timing | Success measure |
|---|---|---|---|---|---|---|---|
| "What people built or broke" | Users | Best rules and failures from the first week | Thread | Export yours and share it | Playground | Week 1 | M-2 |
| Rule recipes | Designers | One rule, one clip, one explanation | Short posts | Try this rule | Playground with share link (if PR-11 shipped) | 2 a week | Activation per recipe |
| Contributor call | Developers | Three scoped issues to pick up | Repository post + X | Comment to claim | Repository | Week 2 | M-5 |
| Results post | All | Numbers, lessons, what is next | LinkedIn + X | Tell me what to build next | Repository discussions | Week 4 | Replies; M-8 |

## 4. Two-week content calendar (pre-launch, weeks 1–2)

Stage: idea announced, validation and spikes under way. Nothing to try yet, so every call to action points to the waitlist or to an interview slot.

| Day | Channel | Hook | Topic | Format | Call to action |
|---|---|---|---|---|---|
| W1 Mon | X | "What if you stopped designing screens and started designing the rules?" | Announcing the project | Post (Copy A) | Join the waitlist |
| W1 Tue | LinkedIn | "I've been designing since 2017. This is the first project that scares me." | Why this project, why now | Post (Copy B) | Follow the build |
| W1 Wed | X | "Looking for 8 designers who maintain a component library" | Interview recruitment | Post | Book 30 minutes |
| W1 Fri | X | "Allowed is not the same as acceptable" | The gap between catalog checks and design rules | Short thread | Reply with a rule from your system |
| W1 Sat | Short video | "Can a webcam replace a mouse for layout?" | Spike S-1 first attempt, including failures | Clip (Copy C) | Follow for part 2 |
| W2 Mon | X | "Week 1 build log: what worked, what didn't" | Spike results and decisions | Thread | Join the waitlist |
| W2 Wed | X | "I asked designers for their five most important rules" | Early patterns from V-2 (only if at least 3 interviews done) | Post with a list | Add yours |
| W2 Thu | LinkedIn | "Your interface on a bad connection is a design, whether you designed it or not" | Real-world conditions pillar | Post | Follow the build |
| W2 Fri | X | "A model made 50 layouts. Here is how many broke my rules." | Spike S-2 result (publish the real number, whatever it is) | Post with chart | Join the waitlist |
| W2 Sat | Short video | "Part 2: I fixed the jitter (mostly)" | S-1 follow-up | Clip | Join the waitlist |

### Ready-to-review copy

**Copy A — X, announcement**

> What if you stopped designing every screen, and designed the rules a screen has to obey?
>
> I'm building an open-source rule layer for generated interfaces. You write rules like "one primary action per view" or "no heavy media on a slow connection". Every layout gets checked, and you get a verdict per rule.
>
> Building in public over the next couple of months. Waitlist below.

**Copy B — LinkedIn, why this project**

> I've been designing since 2017, and for most of that time the job was the same: draw the screen, hand it off.
>
> That's changing. Tools can now assemble an interface from a component library on the fly. What they can't tell you is whether the result respects the decisions your team made about hierarchy, spacing, or what a person on a slow connection should see.
>
> So I'm starting a new open-source project. The idea: designers write the rules, and every generated or adapted layout is checked against them, with a plain reason for each pass or fail.
>
> I'm also testing whether you can arrange an interface with your hands through a webcam. That part may not work. I'll share it either way.
>
> If you maintain a component library, I'd value 30 minutes of your time this month. Comment or message me.

**Copy C — short video script, 25 seconds (record only after spike S-1 produces footage)**

> [0–3s, on-screen text] Can I move a UI element with my hand?
> [3–10s, voiceover over first attempt] First attempt. The tracking works, but the element shakes like it's had too much coffee.
> [10–18s] Some smoothing, a clearer pinch, and it settles.
> [18–23s] Next: when I let go, the layout gets checked against my design rules. Break one and it snaps back.
> [23–25s, on-screen text] Building this in public. Follow for part 2.

## 5. Content workflow

| Step | AI prepares | Founder decides | Access or input needed |
|---|---|---|---|
| Brief | Next week's brief from the calendar, last week's results and the milestone status | Approves topics; states what is live | Milestone status; metrics export |
| Draft | Channel-specific drafts in the brand voice, 2 hook options each | Picks or edits | This playbook |
| Fact-check | Marks every claim against the claims register; flags anything unsupported; lists numbers needing a source | Supplies evidence or cuts the claim | Test results, screenshots |
| Review | Checks length, links, campaign parameters, captions and alt text | Final approval. Nothing is published without it | — |
| Schedule | Prepares the schedule and link list | Schedules or authorises scheduling | Scheduling tool access (TBD) |
| Publish | — | Publishes or confirms; replies to comments personally in week 1 | Channel accounts |
| Report | Weekly summary using the template in section 8 | Chooses the next experiment | Analytics export; channel exports |

The founder records all footage and supplies all visuals. AI does not create images, mock-ups or screens of the product.

## 6. Reusable prompts

**Prompt 1 — plan next week's content**

```
You are the content assistant for Bricklaw, an open-source rule layer for generated
interfaces. Use the attached growth-and-content-playbook.md as your rules.

Inputs:
- Milestone status and what is live: [paste]
- Last week's results (weekly review template): [paste]
- Founder time for content this week: [hours]

Produce next week's plan: one row per piece with day, channel, hook, topic, format,
call to action, destination link with campaign parameters, and the pillar it serves.
Only reference features marked live. For each piece, list the claims it makes and their
status in the claims register. Include exactly one experiment with a hypothesis, the
metric that decides it, and the threshold. Stay within the time budget; say what you cut.
```

**Prompt 2 — turn a product update into channel drafts**

```
Using growth-and-content-playbook.md for voice, claims and channels, turn this product
update into drafts.

Update: [what changed, in the founder's words]
Evidence available: [test result, clip, screenshot, number + source]
Live link: [URL]

Write: (1) an X post under 280 characters plus an optional 4-post thread, (2) a LinkedIn
post of 120–180 words, (3) a 20–30 second video script with timestamps, (4) a changelog
entry of 2 sentences. Give two hook options for each. Do not describe visuals I have not
provided. After the drafts, list every factual claim and mark it Supported (with the
evidence I gave) or Needs evidence. Add campaign parameters to each link.
```

**Prompt 3 — analyse performance and propose the next experiment**

```
Using the measurement section of growth-and-content-playbook.md, analyse this period.

Data: [channel exports, analytics by campaign: sessions, playground_ready, activated
sessions, exports, opt-ins; GitHub stars and referrers; npm downloads]
Period: [dates]   Previous period: [same data]

Report: (1) the funnel from exposure to visit to activation to export, per channel and
per piece where the data allows, (2) the single weakest step and which of the three
diagnostic paths in handoff.md applies, (3) what cannot be concluded because attribution
is incomplete or the sample is small; give the sample sizes, (4) one experiment for next
week: hypothesis, change, metric, threshold, and what we do if it passes or fails.
Do not recommend an action that the data cannot support.
```

## 7. Measurement

**Link convention:** every link in content carries source (channel), medium (post, video, email, community), campaign (prelaunch, launch, postlaunch) and content (the piece's short id from the calendar).

| Stage | Metric | Source | Calculation | Cadence | Decision it informs |
|---|---|---|---|---|---|
| Exposure | Views or impressions per piece | Channel analytics | — | Weekly | Which hooks and formats to repeat |
| Interest | Link clicks; click-through | Channel analytics; EV-01 with campaign parameters | Clicks ÷ views | Weekly | Whether the piece promises something people want |
| Visit | Sessions per campaign | EV-01 | — | Weekly | Channel priority |
| Ready | Sessions reaching first layout | EV-02 | EV-02 sessions ÷ EV-01 playground sessions | Weekly | Load problems (TR-P5) |
| Activation | M-1 per campaign | EV-05 | See TRD §7 | Weekly | Whether the visitors a channel sends are the right people |
| Meaningful use | M-2 per campaign | EV-09 | Exports ÷ activated sessions | Weekly | Whether to invest in package and docs |
| "Signup" | Update opt-ins; stars | EV-11; GitHub | — | Weekly | Interest that outlasts the session |
| Adoption | npm downloads; external issues and pull requests | npm; GitHub | — | Weekly / monthly | BO-2 proceed or pause |

**When attribution is incomplete:** campaign parameters only link a piece of content to what happens in the same session. Stars, installs and later visits are not linked. For those, conclude only at the level of "what moved in the days after we published X", cross-checked with GitHub's referrer list, and say so in the report. With fewer than about 100 sessions per campaign, treat rate differences as hints, not findings.

## 8. Review templates

**Weekly review**

```
Week of: ____            Milestone status: ____

Expected (from last week's plan)
- Pieces planned: __   Experiment: ____   Threshold: ____

Actual
- Pieces published: __
- Exposure: __   Clicks: __   Sessions: __   Ready: __   Activated (M-1): __%
- Exports (M-2): __%   Opt-ins: __   Stars: __   External issues/PRs: __
- Experiment result: ____ (sample size: __)

What we learned (max 3, each tied to a number)
1.
What we cannot conclude, and why
-
What to change next week
-
What to test next (hypothesis, metric, threshold)
-
Founder decisions needed
-
```

**Monthly review**

```
Month: ____

Objectives check
- BO-1 (M-1, M-2): target __ / actual __
- BO-2 (M-3, M-4, M-5): target __ / actual __
- BO-3 (M-8): target __ / actual __
- BO-4 (M-7 cost): ceiling $20 / actual $__

Funnel by channel (exposure → visit → activation → export)
-
Best and worst piece, and the likely reason
-
Assumptions updated (AS-x: confirmed / weakened / still open, with evidence)
-
What we learned
-
What to stop, start, continue
-
Next month's main bet and the evidence that would end it
-
Proceed / narrow / pause recommendation for the project, with reasons
```
