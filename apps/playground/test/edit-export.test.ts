import { describe, expect, it } from "vitest";
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseProject, validate } from "@bricklaw/core";
import { run } from "../../../packages/core/src/cli";
import { Session } from "../src/session";
import { CARD_TEMPLATES, addCard, alignSnap, canMove, column, columnGap, freeSpot, gridStep, indexOf, removeCard, reorder, resizeProp, respace, setBox, setProp, siblingsOf, snap, swapInColumn } from "../src/edit";

const sample = () => parseProject(readFileSync(fileURLToPath(new URL("./fixtures/mama-titi.json", import.meta.url)), "utf8"));
const finance = () => parseProject(readFileSync(fileURLToPath(new URL("../public/samples/finance.json", import.meta.url)), "utf8"));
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
    const p = sample(), f = finance();
    expect(canMove(f.spec, "balance")).toBe(true);           // has a box: moves freely
    expect(canMove(f.spec, "send")).toBe(false);             // sits inside its row
    expect(canMove(f.spec, "screen")).toBe(false);           // the root never moves
    expect(canMove(p.spec, "dish-1")).toBe(false);           // a stacked layout has no boxes
    expect(resizeProp(p.spec, "dishes")).toBe("gap");
    expect(resizeProp(f.spec, "send")).toBe("size");
    expect(resizeProp(p.spec, "dish-1")).toBeNull();
    expect(setProp(p.spec, "dishes", "gap", 24).elements.dishes!.props!.gap).toBe(24);
  });
});

describe("free canvas helpers", () => {
  it("reads the screen's column top to bottom, leaving out boxes dragged beside the screen", () => {
    const f = finance();
    expect(column(f.spec)).toEqual(["head", "balance", "actions", "spending", "insight", "activity", "nav"]);
    expect(column(setBox(f.spec, "insight", { x: 400 }))).not.toContain("insight");
  });

  it("swaps neighbours and keeps the gap between them", () => {
    const f = finance();
    const up = swapInColumn(f.spec, "spending", -1)!;
    expect(up.elements.spending!.props).toMatchObject({ y: 232 });
    expect(up.elements.actions!.props).toMatchObject({ y: 400 });
    expect(swapInColumn(f.spec, "head", -1)).toBeNull();
    expect(JSON.stringify(f.spec)).toBe(JSON.stringify(finance().spec));   // never touches the original
  });

  it("re-spaces the column evenly and leaves a bottom-pinned nav alone", () => {
    const f = finance();
    expect(columnGap(f.spec)).toBe(16);
    const tight = respace(f.spec, 8);
    expect(columnGap(tight)).toBe(8);
    expect(tight.elements.head!.props!.y).toBe(16);
    expect(tight.elements.nav!.props!.y).toBe(704);
  });

  it("snaps to the grid step of the matching placement rule", () => {
    const f = finance();
    expect(gridStep(f.spec, f.rules, "balance")).toBe(8);
    expect(gridStep(f.spec, f.rules.map(r => (r.type === "placement" && r.check === "grid" ? { ...r, step: 4 } : r)), "balance")).toBe(4);
    expect(snap(13, 8)).toBe(16);
    expect(snap(11, 8)).toBe(8);
  });
});

describe("free canvas edits through the session", () => {
  it("a box moved beside the screen is allowed while 'Stays on the screen' is off, and refused once it is on", () => {
    const s = Session.start(finance());
    expect(s.proposeEdit(setBox(s.applied.spec, "balance", { x: 400 }), "move", "Moved off screen").applied).toBe(true);
    s.undo();
    s.setRuleEnabled("stays-on-screen", true);
    const res = s.proposeEdit(setBox(s.applied.spec, "balance", { x: 400 }), "move", "Moved off screen");
    expect(res.applied).toBe(false);
    expect(res.failing.map(v => v.ruleId)).toEqual(["stays-on-screen"]);
  });

  it("an overlapping or off-grid move is refused and names the rule", () => {
    const s = Session.start(finance());
    expect(s.proposeEdit(setBox(s.applied.spec, "spending", { y: 240 }), "move", "Overlap").failing.map(v => v.ruleId)).toContain("no-overlap");
    expect(s.proposeEdit(setBox(s.applied.spec, "spending", { x: 18 }), "move", "Off grid").failing.map(v => v.ruleId)).toEqual(["on-the-grid"]);
    expect(s.applied.spec.elements.spending!.props).toMatchObject({ x: 16, y: 320 });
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

describe("alignment guides", () => {
  it("snaps a card's edge to a nearby card edge or screen margin, and reports the guide", () => {
    const f = finance();
    const a = alignSnap(f.spec, "insight", { x: 19, y: 300, w: 328, h: 64 }, 6);   // left edge 3 px from the 16 px margin
    expect(a.x).toBe(16);
    expect(a.guides.some(g => g.axis === "x" && g.at === 16)).toBe(true);
    const b = alignSnap(f.spec, "insight", { x: 420, y: 233, w: 120, h: 64 }, 6);   // top 1 px from the actions row's top
    expect(b.y).toBe(232);
  });
  it("leaves an axis alone when nothing is close", () => {
    const f = finance();
    expect(alignSnap(f.spec, "insight", { x: 600, y: 2000, w: 40, h: 40 }, 6)).toMatchObject({ x: null, y: null, guides: [] });
  });
});

describe("adding and removing cards", () => {
  it("parks a new card beside the screen, on the grid, overlapping nothing", () => {
    const f = finance();
    const { spec, id } = addCard(f.spec, CARD_TEMPLATES[0]!);
    expect(id).toBe("savings-goal-2");
    expect(spec.elements[spec.root]!.children).toContain(id);
    const s = Session.start(f);
    const res = s.proposeEdit(spec, "add", "Added");
    expect(res.applied).toBe(true);
    expect(spec.elements[id]!.props).toMatchObject({ x: 400, y: 80 });
    expect(freeSpot(spec, 328, 72)).toEqual({ x: 400, y: 184 });            // the next one goes below it, 16 px apart
  });
  it("refuses a second actions row, because it brings a second primary button", () => {
    const s = Session.start(finance());
    const row = CARD_TEMPLATES.find(t => t.type === "QuickActions")!;
    const res = s.proposeEdit(addCard(s.applied.spec, row).spec, "add", "Added actions row");
    expect(res.applied).toBe(false);
    expect(res.failing.map(v => v.ruleId)).toEqual(["one-primary-action"]);
    expect(s.note).toMatchObject({ kind: "reverted", title: "Add reverted" });
  });
  it("a second promo is refused by the one-promo rule", () => {
    const s = Session.start(finance());
    const promo = CARD_TEMPLATES.find(t => t.type === "Promo")!;
    expect(s.proposeEdit(addCard(s.applied.spec, promo).spec, "add", "Added").applied).toBe(true);
    const res = s.proposeEdit(addCard(s.applied.spec, promo).spec, "add", "Added again");
    expect(res.failing.map(v => v.ruleId)).toEqual(["one-promo"]);
  });
  it("removes a card and everything inside it, never the root, and undo brings it back", () => {
    const s = Session.start(finance());
    const next = removeCard(s.applied.spec, "actions");
    expect(next.elements.actions).toBeUndefined();
    expect(next.elements.send).toBeUndefined();
    expect(removeCard(next, "screen")).toBe(next);
    expect(s.proposeEdit(next, "remove", "Removed").applied).toBe(true);
    s.undo();
    expect(s.applied.spec.elements.send).toBeDefined();
  });
});
