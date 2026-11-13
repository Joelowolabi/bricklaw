# Bricklaw (working name)

An open-source rule layer and browser playground for generated interfaces. Write the rules a layout must obey; every layout, whether resolved by code, suggested by AI or edited by hand, is checked before it is applied.

## What is here

| Folder | What it is | Status |
|---|---|---|
| `packages/core` | `@bricklaw/core`: rule format, validator, deterministic resolver, the single `apply()` gate, CLI. Zero dependencies | MS-1 done |
| `apps/playground` | The hosted playground: context controls, verdicts, rule editing, undo, local saving | MS-5 done |
| `design-system` | Tokens, components, micro-interactions, sample catalog, examples, `CHECKLIST.md` | Done |
| `docs/quickstart.md` | From a playground export to your first verdict, in your own project | MS-6 |
| `docs/spikes` · `docs/research` | Spike write-ups (S-1 gestures, S-4 json-render) and usability reviews (UT-1) | Reference |
| `BRD.md` · `PRD.md` · `TRD.md` · `handoff.md` | Business, product and technical requirements | Reference |

## Run it

```bash
npm install
npm run dev          # playground at http://localhost:5173
npm test             # core and playground tests
npm run build        # builds core and the playground
```

Command line, after `npm run build`:

```bash
node packages/core/dist/cli.js validate packages/core/fixtures/mama-titi.json --network slow
```

## Milestones (TRD §8)

- [x] MS-1 Core validator: five rule types, CLI, 41 tests, validation 0.2 ms median for 50 elements × 20 rules
- [x] MS-2 Playground with resolver and context: context change, change note, verdicts, rule editing, undo/redo, local saving, 15 tests
- [x] MS-3 Manual editing and export: select, drag to move, corner to resize, keyboard path, spring snap-back naming the rule, export that the CLI checks identically, 24 playground tests
- [x] MS-4 AI suggestions: Claude proposes a layout patch, applied only if every rule passes after one automatic repair; caps, own-key path, cancel, latest-only, prepared examples offline. Run with `ANTHROPIC_API_KEY` set to try live suggestions; 38 playground tests
- [x] MS-5 Gesture mode (experimental, OD-6): pinch to move, pinch the corner to resize, hold an open palm to ask for a suggestion. On-device hand tracking loaded only when turned on; drops are validated like pointer edits; tracking loss cancels the drag; too slow a frame rate turns it off. Tested on one laptop with one person (see `docs/spikes/S-1-gestures.md`); 57 playground tests
- [ ] MS-6 Launch readiness: in progress. Quickstart (`docs/quickstart.md`), accessibility and analytics checks done (`docs/research/MS-6-launch-checks.md`); usability round, screen-reader pass and cost projection open; 71 playground tests

## Open decisions

Name and domain, analytics tool (OD-5), LLM provider (OD-4), font self-hosting. Events are queued in memory (`window.__bricklawEvents`) until an analytics tool is chosen.
