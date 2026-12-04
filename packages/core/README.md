# @bricklaw/core

Check a generated layout against your design rules before it is shown.
Zero dependencies. Works in Node, the browser and CI. *(Bricklaw is a working name.)*

The layout format is json-render's flat spec: `{ root, elements: { [id]: { type, props, children } } }`.
Rules are plain data in six types. Nothing in a project file is ever executed.

## Command line

```bash
npx bricklaw validate project.json
```

```
Bricklaw · Pocket, a finance app home screen · network slow, audience regular

PASS  one-primary-action    1 primary button in view, limit 1.
PASS  on-the-grid           All 7 elements sit on the 8 px grid.
PASS  header-on-top         Header sits above the other cards.
FAIL  no-heavy-chart        1 full spending chart shown while network is slow. Not allowed.  [#spending]
...
13 rules: 11 pass, 1 fail, 1 off.
```

| Option | Does |
|---|---|
| `--audience novice\|regular\|expert` | Override the project's audience level |
| `--network fast\|slow\|offline` | Override the project's network tier |
| `--resolve` | Choose variants for the context first, as the playground does |
| `--json` | Print the full report as JSON |

Exit codes: `0` every rule passes · `1` a rule fails (use it to gate a build) · `2` the file could not be read; the message names the line and column, or the path such as `rules[2].max`.

## Code

```ts
import { parseProject, validate, resolve, apply } from "@bricklaw/core";

const project = parseProject(text, "project.json");          // data only, located errors
const report = validate(project.spec, project.rules, { context: project.context, catalog: project.catalog });
report.ok;            // true only if no enabled rule fails
report.verdicts;      // one per rule: status, plain-language reason, element ids

const next = resolve(project, { audience: "regular", network: "slow" });   // deterministic, no AI
const result = apply(current, next.spec, next.report, "resolve");          // the only way to an applied layout
```

`apply()` refuses a layout whose report fails, or whose report was made for a different layout.

## Rule types

| Type | Checks | Example |
|---|---|---|
| `count-limit` | How many matching elements per layout or per scope | At most 1 primary button |
| `required-part` | Every matching element has a prop or a child type | Every dish card has a price |
| `allowed-values` | A prop comes from a set or a range | Gaps come from 4, 8, 12, 16, 24, 32 |
| `context-condition` | When audience or network matches, forbid or require elements | No media cards on a slow network |
| `ordering` | One kind comes before, or sits inside, another | Order summary before checkout |
| `placement` | Free layouts: boxes (x, y, w, h) sit on a grid, stay on the screen, never overlap, or sit above other boxes | Header above everything; no overlapping cards |

See `fixtures/finance.json` for a complete free-canvas project (placement rules, boxes), and `fixtures/mama-titi.json` for a stacked layout (ordering rules).

## Develop

```bash
npm test          # 41 tests: rule types, apply gate, resolver, input safety, CLI
npm run bench     # TR-P1: median 0.2 ms for 50 elements x 20 rules
npm run build
```
