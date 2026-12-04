# Bricklaw

**Design rules for generated interfaces.** Write the rules a screen must follow. Every layout, whether it's resolved by code, suggested by AI, or dragged by hand or by mouse, is checked before it's applied. When it fails, you see which rule failed, the element concerned and why.

*Bricklaw is a working name. This is a portfolio project: finished, tested and open source. No new features are planned.*

**Live demo:** *coming soon*
**Case study:** [docs/case-study/case-study.md](docs/case-study/case-study.md)

---

## Why

AI tools can now build screens from a component library. Tools like json-render and Google's A2UI make sure only *allowed components* are used. Nothing checks whether the result is *good by your own design rules*:

- only one primary button per screen
- spacing from the scale only
- a price on every product card
- nothing heavy on a slow connection
- header on top, nav at the bottom, nothing overlapping, everything on the 8 px grid

Bricklaw is that missing layer. Rules are plain data, so designers can read them. A layout is applied only if every rule passes.

## What's in the box

| Part | What it does |
|---|---|
| **Playground** (`apps/playground`) | A sample finance app home screen on a **free canvas**: drag any card anywhere, even off the phone, and resize it from its corner. Switch audience and network, turn rules off or edit them, ask for a suggestion, move and resize by mouse, keyboard or **hand gestures through your webcam** (Experimental), or **say what you want**: hold V and speak ("bigger", "move the chart up", "tighter spacing"). Known commands apply instantly; anything else goes to the AI. Every change is checked, and failures spring back with a reason |
| **Core package** (`packages/core`) | `@bricklaw/core`: six rule types, the validator, a deterministic resolver and a CLI. Zero dependencies. Runs in the browser, in Node and in CI |
| **Quickstart** (`docs/quickstart.md`) | From a playground export to the same verdicts on your own machine, and in your build |

## Run it

Needs Node 20 or newer.

```bash
npm install
npm run dev          # playground at http://localhost:5173
npm test             # 184 tests: 56 core, 128 playground
npm run test:e2e -w @bricklaw/playground   # 7 browser tests in your installed Chrome (real mouse, production headers)
npm run build
```

Check a project from the command line (after `npm run build`):

```bash
node packages/core/dist/cli.js validate packages/core/fixtures/mama-titi.json --network slow
```

It exits with `0` if every rule passes, `1` if a rule fails (so it can gate a build), and `2` if the file can't be read.

**Gesture mode:** use Chrome or Edge with a webcam and press the hand button. The hand-tracking model (about 7.5 MB) downloads only when you turn it on, and video never leaves your browser.

**Live AI suggestions:** set `ANTHROPIC_API_KEY` before `npm run dev`. Without a key, the prepared examples still work offline. The public demo runs suggestions in own-key-only mode (see [docs/deploy.md](docs/deploy.md)).

## How it was made

This project went through real research and testing, and changed direction twice. The record is in the repository:

| Document | What's in it |
|---|---|
| [PRD.md](PRD.md) | What shipped, the usability evidence, and what was explored and set aside |
| [BRD.md](BRD.md) | Why this is a portfolio piece, and what it should show |
| [TRD.md](TRD.md) | Architecture, test coverage and the status of every technical requirement |
| [S-1 gestures](docs/spikes/S-1-gestures.md) | Can a pinch be steady enough to place elements? Measured runs and the decision to ship gestures as Experimental |
| [S-5 Figma access](docs/spikes/S-5-figma-access.md) | Can gestures and voice work inside Figma? Tested in Figma desktop: no inside plugins, so the Figma direction was stopped |
| [UT-1](docs/research/UT-1-playground-session.md) · [UT-2](docs/research/UT-2-gesture-session.md) | Two recorded usability sessions, eight and five findings, and the fixes |
| [MS-6 checks](docs/research/MS-6-launch-checks.md) | Accessibility and analytics checks |
| [Case study](docs/case-study/case-study.md) | The whole story in one page, with before and after screenshots |
| [docs/launch](docs/launch) | Demo video shot list and launch post drafts |
| [docs/archive](docs/archive) | The original v1 plan, playbook and design directions |

## Repository layout

```
packages/core           rule format, validator, resolver, CLI
apps/playground         the web playground (Vite, TypeScript)
  src/gestures          hand tracking, smoothing, pinch state machine
  src/voice             voice and typed commands: instant lane and AI fallback
  server/suggest.ts     optional AI suggestion handler
api/suggest.ts          the public demo's own-key-only suggestion function (Vercel)
design-system           tokens, components, examples, contrast audit
personal-style          Quiet Signal and Index Signal, the personal design systems that grew out of Bricklaw
docs                    quickstart, spikes, research, archive
tools/figma-access-test the Figma camera and microphone test (spike S-5)
```

## Licence

MIT. See [LICENSE](LICENSE).
