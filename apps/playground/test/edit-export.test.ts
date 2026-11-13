import { describe, expect, it } from "vitest";
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseProject, validate } from "@bricklaw/core";
import { run } from "../../../packages/core/src/cli";
import { Session } from "../src/session";
import { canMove, indexOf, reorder, resizeProp, setProp, siblingsOf } from "../src/edit";

const sample = () => parseProject(readFileSync(fileURLToPath(new URL("../public/samples/mama-titi.json", import.meta.url)), "utf8"));
const tracked = () => { const ev: { name: string; props?: Record<string, unknown> }[] = []; return { ev, track: (name: string, props?: Record<string, unknown>) => ev.push({ name, props }) }; };

describe("edit helpers", () => {
  it("reorder moves an element among its siblings without touching the original", () => {
    const p = sample();
    const before = JSON.stringify(p.spec);
    const next = reorder(p.spec, "dish-3", 0);
    expect(siblingsOf(next, "dish-3")).toEqual(["dish-3", "dish-1", "dish-2"]);
    expect(indexOf(next, "dish-3")).toBe(0);
    expect(JSON.stringify(p.spec)).toBe(before);
  });
  it("knows what can move and what can be resized", () => {
    const p = sample();
    expect(canMove(p.spec, "dish-1")).toBe(true);
    expect(canMove(p.spec, "add-1")).toBe(false);          // the only child of its card
    expect(resizeProp(p.spec, "dishes")).toBe("gap");
    expect(resizeProp(p.spec, "pay")).toBe("size");
    expect(resizeProp(p.spec, "dish-1")).toBeNull();
    expect(setProp(p.spec, "dishes", "gap", 24).elements.dishes!.props!.gap).toBe(24);
  });
});

describe("PR-06 / T-06 manual edits", () => {
  it("a valid move commits, is undoable, and records the event", () => {
    const { ev, track } = tracked();
    const s = Session.start(sample(), { track });
    const res = s.proposeEdit(reorder(s.applied.spec, "dish-3", 0), "move", "Moved dish card #dish-3 to position 1");
    expect(res.applied).toBe(true);
    expect(s.applied.spec.elements.dishes!.children).toEqual(["dish-3", "dish-1", "dish-2"]);
    expect(s.applied.origin).toBe("manual");
    expect(s.note!.kind).toBe("edited");
    expect(ev.find(e => e.name === "manual_edit_committed")!.props).toEqual({ kind: "move", result: "applied" });
    s.undo();
    expect(s.applied.spec.elements.dishes!.children).toEqual(["dish-1", "dish-2", "dish-3"]);
  });

  it("an invalid move reverts, keeps the layout, and names the rule", () => {
    const { ev, track } = tracked();
    const s = Session.start(sample(), { track });
    const before = JSON.stringify(s.applied.spec);
    const res = s.proposeEdit(reorder(s.applied.spec, "checkout", 2), "move", "Moved checkout bar #checkout to position 3");
    expect(res.applied).toBe(false);
    expect(res.failing.map(v => v.ruleId)).toEqual(["total-before-checkout", "checkout-at-bottom"]);
    expect(JSON.stringify(s.applied.spec)).toBe(before);
    expect(s.note!.kind).toBe("reverted");
    expect(s.note!.body).toMatch(/^It broke Total before checkout, Checkout at the bottom: Checkout bar #checkout comes before order summary #total\. The layout is unchanged\.$/);
    expect(s.canUndo).toBe(false);
    expect(ev.find(e => e.name === "manual_edit_committed")!.props).toEqual({ kind: "move", result: "reverted" });
  });

  it("a resize off the spacing scale reverts; one on the scale commits", () => {
    const s = Session.start(sample());
    expect(s.proposeEdit(setProp(s.applied.spec, "dishes", "gap", 18), "resize", "gap 18").applied).toBe(false);
    expect(s.applied.spec.elements.dishes!.props!.gap).toBe(16);
    expect(s.proposeEdit(setProp(s.applied.spec, "dishes", "gap", 24), "resize", "gap 24").applied).toBe(true);
    expect(s.applied.spec.elements.dishes!.props!.gap).toBe(24);
  });

  it("a button below the tap size reverts", () => {
    const s = Session.start(sample());
    const res = s.proposeEdit(setProp(s.applied.spec, "pay", "size", 28), "resize", "size 28");
    expect(res.failing.map(v => v.ruleId)).toEqual(["big-enough-to-tap"]);
  });

  it("manual edits survive a context change, because they change the resolver's base", () => {
    const s = Session.start(sample());
    s.proposeEdit(setProp(reorder(s.applied.spec, "dish-3", 0), "dishes", "gap", 24), "move", "edit");
    s.setContext({ network: "slow" });
    expect(s.applied.spec.elements.dishes!.children).toEqual(["dish-3", "dish-1", "dish-2"]);
    expect(s.applied.spec.elements.dishes!.props!.gap).toBe(24);
    expect(s.applied.spec.elements["dish-3"]!.props!.variant).toBe("light");
  });
});

describe("PR-08 / T-08 export round trip", () => {
  const tmp = mkdtempSync(join(tmpdir(), "bricklaw-export-"));
  const cli = (...args: string[]) => { const out: string[] = []; const code = run(args, s => out.push(s), s => out.push(s)); return { code, out: out.join("\n") }; };

  it("the exported file gives the same verdicts as the playground, through code and the CLI", () => {
    const { ev, track } = tracked();
    const s = Session.start(sample(), { track });
    s.setContext({ network: "slow", audience: "novice" });
    s.setRuleEnabled("one-promo", false);
    s.proposeEdit(reorder(s.applied.spec, "dish-2", 0), "move", "edit");
    const text = s.exportProject();
    const p = parseProject(text, "bricklaw-project.json");
    expect(p.context).toMatchObject({ network: "slow", audience: "novice" });
    const report = validate(p.spec, p.rules, { context: p.context, catalog: p.catalog });
    expect(report).toEqual(s.report);
    const f = join(tmp, "bricklaw-project.json"); writeFileSync(f, text);
    const r = cli("validate", f, "--json");
    expect(r.code).toBe(0);
    expect(JSON.parse(r.out).report).toEqual(s.report);
    expect(ev.find(e => e.name === "project_exported")!.props).toEqual({ rule_count: 10, edited_rules_count: 1 });
  });

  it("a flagged layout exports as it is, and the CLI exits 1 with the same failing rule", () => {
    const s = Session.start(sample());
    const rule = s.rules.find(r => r.id === "spacing-scale-only")!;
    s.updateRule({ ...rule, values: [4, 8, 12] } as any);
    const f = join(tmp, "flagged.json"); writeFileSync(f, s.exportProject());
    const r = cli("validate", f);
    expect(r.code).toBe(1);
    expect(r.out).toMatch(/FAIL\s+spacing-scale-only/);
  });
});
