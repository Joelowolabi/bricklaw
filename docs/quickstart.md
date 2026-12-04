# Quickstart: from the playground to your first verdict

About 10 minutes. You need Node 20 or newer.

You'll export your rules from the playground, check the same layout on your own machine, then add the check to your code or your build.

## 1. Export from the playground

In the playground, press **Export** (top right). You get `bricklaw-project.json`, which holds:

- **catalog:** the components your screens can use, and their variants
- **rules:** your rules, including any you edited or turned off
- **context:** the audience level and network tier you had selected
- **spec:** the layout on screen when you exported

Nothing in the file runs as code. It's plain data.

## 2. Install the package

```bash
npm install @bricklaw/core
```

> Before the first npm release, install it from a local checkout of this repository instead: `npm install /path/to/bricklaw/packages/core`. After that, every command below works the same way.

## 3. Check the exported project

```bash
npx bricklaw validate bricklaw-project.json
```

You should see the same verdicts as the playground's right panel:

```
Bricklaw · Pocket, a finance app home screen · network fast, audience regular

PASS  one-primary-action    1 primary button in view, limit 1.
PASS  balance-has-currency  The balance card has a currency.
PASS  on-the-grid           All 7 elements sit on the 8 px grid.
PASS  no-overlap            None of the 7 elements overlap.
PASS  header-on-top         Header sits above the other cards.
...
13 rules: 12 pass, 0 fail, 1 off.
```

Try a different context without editing the file:

```bash
npx bricklaw validate bricklaw-project.json --network slow
```

On the sample project this fails "No heavy chart on slow networks", because the full spending chart is still shown. Add `--resolve` to let Bricklaw choose the light variants first, as the playground does when you switch to Slow:

```bash
npx bricklaw validate bricklaw-project.json --network slow --resolve
```

| Exit code | Means |
|---|---|
| `0` | Every rule passes |
| `1` | At least one rule fails |
| `2` | The file could not be read. The message names the line and column, or the path, such as `rules[2].max` |

## 4. Check layouts in your own code

This is the step where Bricklaw earns its place: check a layout *before* you show it, whoever made it (an AI model, a designer's tool or your own code).

```js
// check.mjs
import { readFileSync } from "node:fs";
import { parseProject, validate } from "@bricklaw/core";

const project = parseProject(readFileSync("bricklaw-project.json", "utf8"), "bricklaw-project.json");

// Replace this with the layout your generator produced.
const layout = project.spec;

const report = validate(layout, project.rules, { context: project.context, catalog: project.catalog });

if (report.ok) {
  console.log("Safe to show.");
} else {
  for (const v of report.verdicts.filter(v => v.status === "fail")) {
    console.log(`${v.ruleName}: ${v.reason} [${v.elements.join(", ")}]`);
  }
}
```

```bash
node check.mjs
```

- **The report:** `report.ok` is `true` only when no rule that's switched on fails. Each verdict has a `status`, a plain-language `reason` and the ids of the elements it's about. Use those ids to tell your generator what to fix, or to highlight the problem.
- **Choosing variants for a context:** use `resolve(project, { audience, network })` to pick the right component variants for a context. Use `apply(current, spec, report, origin)` as the single gate that refuses a failing layout. See the [package README](../packages/core/README.md) for both.

## 5. Gate your build (optional)

Because a failing rule exits with `1`, one line in CI stops a bad layout from shipping:

```yaml
# .github/workflows/layout.yml (excerpt)
- run: npx bricklaw validate bricklaw-project.json
```

## If something goes wrong

| You see | Do |
|---|---|
| `bricklaw-project.json: line 4, column 12: Invalid JSON: …` | The file isn't valid JSON. Export again, or fix the line it names. |
| `rules[2].max: …` | A rule's setting is out of range. The message gives the range it accepts. |
| Different verdicts from the playground | Check the context line at the top of the output. Pass `--audience` or `--network` to match what the playground showed. |
| `bricklaw: command not found` | Run it through `npx`, or check that step 2 finished. |
