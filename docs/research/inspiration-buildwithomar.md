# Inspiration review: two "build with AI" videos (TikTok @buildwithomar)

**Sources:** two WhatsApp-shared TikTok clips, 2026-11-14 (55 s and 90 s). Reviewed frame by frame every 2 seconds; the narration was read from the on-screen captions (audio not transcribed).

## How he controls the computer and iterates (the main point)

**What the desk camera shows, in both videos:**
- **Hands off the keyboard and mouse.** They sit untouched on the desk the whole time.
- **A small black handheld device in his right hand,** held between thumb and fingers, in every shot while he talks.
- **He talks towards a very large wall screen.** On the left is an AI agent chat (a project sidebar, a numbered list of steps, the agent's replies); on the right, a live preview of the design. A laptop sits to the side.
- **The captions read as instructions, not commentary:** "Let's give it a dot matrix…", "Let's make this feel…", "and group the elements by relationship", "Let's clean it up", "and on hovering, let's…", "Let's tuck the nav…". The screen changes right after each one.

**What that most likely means (inferred; the device isn't identifiable at this resolution):**
- He's **speaking his design direction to an AI coding agent** (the model badge in video 2 reads "Fable 5.2").
- The handheld is almost certainly a **push-to-talk button**: a clicker or one-button remote that starts and stops voice dictation, so he never reaches for the keyboard.
- The agent edits the code, the preview updates, he looks, reacts, and speaks the next instruction.

**His loop:**
1. Start from a "before" and say plainly what's wrong ("AI slop").
2. Give **one focused instruction per pass**, in design vocabulary: hierarchy, grouping by relationship, one primary CTA, progressive disclosure (accordions), material (frosted glass), micro-interaction ("Send invoices" becomes "Collect $6,420", the plane flies), navigation (Command-K).
3. Watch the live preview at full size, judge it out loud ("Beautiful", "Nice", "like a win"), keep it or redirect.
4. Repeat. The recording of this loop *is* his content.

**How to work the same way on this Windows laptop:**

| Piece | Free option | Better option |
|---|---|---|
| Voice to text into any box | Windows dictation: **Win + H** | A dictation app with push-to-talk (for example Wispr Flow) |
| Push-to-talk button | Hold a keyboard shortcut | A Bluetooth presentation clicker, foot pedal or one-key macro pad, mapped to the dictation shortcut with PowerToys Keyboard Manager |
| AI agent that edits and previews | Claude Code (this app) with the browser preview beside it | The same, on a second large screen |

**Is it really instant? No: the videos are edited.**
- **Jump cuts:** scene detection on his camera shot finds 7 abrupt jumps in the 55 s video and 9 in the 90 s one. Two were checked frame by frame. At 8.35 s → 8.6 s (video 2) he goes from looking at the screen to facing the camera, and at 25.3 s → 25.6 s (video 1) his posture jumps, with the caption mid-sentence. Those are cuts, not movement.
- **The screen is a separate recording,** laid over the top half and synced with captions afterwards, so the waiting is easy to remove.
- **What the wait really is:** an AI coding agent typically takes several seconds for a small, targeted change and longer for a redesign, before the page reloads. The edit makes the whole loop look instant.

**What it means for Bricklaw:**
- **He controls the computer with his voice, not hand gestures.** His hand movements are just talking. That confirms S-5: voice gives *intent*, the AI does the precise work, and no hand cursor is needed.
- **His workflow is exactly where Bricklaw fits.** Spoken direction is loose ("make it cleaner"). The AI turns it into a screen, and a rule check stops the result from breaking the system. "Edit loosely, land precisely" is his method, and Bricklaw is the missing safety net for it.
- **A small, feasible addition:** a **push-to-talk microphone on the playground's "Suggest a layout" box** (hold the button or a key, speak "make it calmer for first-timers", release; the suggestion runs and is checked). The microphone works in a normal browser tab (unlike in Figma). About half a day. You can also try it today with no code: click the Suggest box and press Win + H.

---

*The sections below review what he was designing (secondary).*

## Video 1 (55 s): designing an AI agent's "thinking" states
**What he's making:** "Atelier", a design agent for an architecture studio ("What are we designing today?"). The brief typed in is "Hillside House: a 3-bed home on a steep site".

**What he's doing:** turning the agent's orange "AI spark" icon into a dot-matrix sphere whose motion shows what the agent is doing:

| Agent state | Sphere | On screen |
|---|---|---|
| Idle | Static sphere | Prompt box |
| Thinking | Dots bubble slightly outwards | "Thinking…" |
| Working | Rotates on two axes, with bands sweeping across | "Running · Site study, 13%: Checking the 8 m height limit" |
| Done | Slow rotation with an ambient glow | "Site study ready", with an attachment |
| **Needs a decision** | **Morphs into a still cube** | **"North roof breaks the 8 m limit. How should I continue?" [Step the roof] [Apply for a variance]** |

**How it's done (likely):**
- Dots placed evenly on a sphere (a Fibonacci sphere, a few hundred points), drawn on a canvas or with Three.js.
- Each state changes the motion: noise pushing dots outwards, rotation, a lit band.
- The cube is the same dots moved onto a cube's surface, then blended from sphere to cube.
- Probably produced by prompting an AI coding tool, given the creator's other video.

**Link to Bricklaw: strong, in the last row.** The agent checks a rule (an 8 m height limit), finds a failure, names it, and **asks the human to choose** between fixing it and asking for an exception. That's Bricklaw's core idea in another field, with one thing Bricklaw lacks: an **exception ("variance") path**.

## Video 2 (90 s): "Fable 5.2 kills AI slop"
**What he's making:** "Kestrel", a finance dashboard (revenue $48,210, overdue $6,420, NPS 72).

**What he's doing:** starting from typical AI-made "slop" and redirecting an AI model (Anthropic's Fable 5.2, shown in a badge) with design direction, step by step:
- **The starting slop:** a dark purple gradient, a "Welcome back, Sam 👋" emoji greeting, a row of competing coloured buttons, an "AI insights" box and every section given equal weight.
- **His directions, from the captions:**
  - "Elevate the design using best practices": a light theme with a warm accent.
  - "Group the elements by relationship".
  - "Elevate the delight" on the **primary CTA button**: on hover, "Send invoices" becomes "Collect $6,420" and the send icon flies like a paper plane.
  - "It's a desktop app": a frosted, translucent window where the wallpaper seeps through subtly.
  - "Fold unimportant items into accordions", with a base of operations.
  - "Clean up the nav into a single area", with item groups for scannability.
  - "Tuck the nav" and add **Command-K** quick actions.

**How it's done:** natural-language direction to a strong model, iterated; the frosted window is a desktop shell with backdrop blur. The skill shown is **design judgement turned into precise prompts**, not code.

**Link to Bricklaw: very strong, in the problem.** "AI slop" is exactly what Bricklaw is for. The difference is in *how* it's fixed:

| | His approach | Bricklaw |
|---|---|---|
| Who catches the slop | The designer, by eye, every time | Rules, automatically, every time |
| Next generation | Can regress; the direction lives in one chat | The rules stay; the same problems are caught again |
| Explanation | His narration | A verdict per rule, naming the element |

Several of his corrections are already Bricklaw rules, or close:
- **One primary CTA:** a count limit. Bricklaw ships it ("One primary action").
- **Spacing and colour from the system:** allowed values.
- **Nav items visible at most N:** a count limit.
- **Grouping and order** (summary before detail): ordering.
- **No emoji in headings, no off-palette gradients:** needs one new rule type (a text or style pattern check).
- **"Feels delightful", "frosted", "scannable":** taste. Rules can't judge these, and Bricklaw shouldn't pretend to.

## What could be added to Bricklaw

| Idea | From | Fit | Effort | Recommendation |
|---|---|---|---|---|
| **Exceptions ("variance")**: allow one element to break one rule, with a written reason, shown in the verdicts and in exports | Video 1 | High: real design systems need it (like a lint "disable with a reason") | Small, about half a day | Worth it if you want one more feature in the case study |
| **"Needs your decision" card**: when a rule fails, offer clear choices (Fix it · Allow an exception · Undo) instead of a warning | Video 1 | High: better wording for what exists | Small | Pairs with exceptions |
| **"Slop check" sample**: a second sample project, the AI-slop dashboard as a layout, failing 4–5 rules with reasons | Video 2 | High: makes the problem instantly recognisable for launch | About a day | **Best value for the portfolio and the launch video** |
| **Text and style pattern rule**: no emoji in headings, colours only from the palette | Video 2 | Medium: a sixth rule type | About a day | Only together with the slop sample |
| **Agent-state orb**: animate the suggestion flow (thinking, repairing, applied, rejected) as a dot sphere | Video 1 | Low for the product; nice polish | About a day | Optional and decorative. Skip unless you want it for the video |
| **AI redesign by direction** (his main skill) | Video 2 | Not Bricklaw's job: Figma, Claude and others do this | — | Don't build. Position Bricklaw as the check that runs **after** such a redesign, so it never slides back into slop |

## Takeaways for the launch and the case study
- **Use the phrase "AI slop".** It's the language people already use for the problem Bricklaw solves. "Bricklaw: rules that keep AI out of slop" is clearer than "a rule layer for generated interfaces".
- **The best demo pairs the two:** a slop screen goes in, Bricklaw lists exactly what's wrong (three primary buttons, an emoji greeting, off-scale spacing), and a suggestion that fixes it is applied only once every rule passes.
- **Video 1's "needs a decision" moment** is a strong pattern to borrow in wording, even without the orb.
