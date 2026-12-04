/* Shareable links, duplicate and multi-selection helpers. */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseProject } from "@bricklaw/core";
import { Session } from "../src/session";
import { decodeState, encodeState } from "../src/share";
import { duplicateCard, moveBoxes, removeCards, setBox } from "../src/edit";

const finance = () => parseProject(readFileSync(fileURLToPath(new URL("../public/samples/finance.json", import.meta.url)), "utf8"));

describe("shareable links", () => {
  it("round-trips a layout, its rules and its context, and the link stays short", async () => {
    const p = finance();
    const spec = setBox(p.spec, "balance", { x: 400 });
    const rules = p.rules.map(r => (r.id === "stays-on-screen" ? r : { ...r }));
    const code = await encodeState({ spec, rules, context: { ...p.context, network: "slow" } });
    expect(code).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(code.length).toBeLessThan(4000);
    const back = await decodeState(code, p.catalog);
    expect(back.spec.elements.balance!.props!.x).toBe(400);
    expect(back.context.network).toBe("slow");
    expect(back.rules).toEqual(rules);
  });

  it("refuses damaged links, unknown components and broken rules, with a plain reason", async () => {
    const p = finance();
    await expect(decodeState("not a link!", p.catalog)).rejects.toThrow(/damaged/);
    await expect(decodeState("AAAA", p.catalog)).rejects.toThrow(/damaged|version/);
    const alien = structuredClone(p.spec); alien.elements.x = { type: "Rocket", props: {}, children: [] }; alien.elements.screen!.children!.push("x");
    await expect(decodeState(await encodeState({ spec: alien, rules: p.rules, context: p.context }), p.catalog)).rejects.toThrow(/Rocket/);
    const bad = [{ id: "bad", type: "placement", match: { type: "Header" }, check: "sideways" }] as never;
    await expect(decodeState(await encodeState({ spec: p.spec, rules: bad, context: p.context }), p.catalog)).rejects.toThrow(/not valid/);
  });

  it("opening a shared link is one undo step away from your own work", async () => {
    const p = finance();
    const s = Session.start(p);
    const shared = await decodeState(await encodeState({ spec: setBox(p.spec, "insight", { x: 400 }), rules: p.rules, context: p.context }), p.catalog);
    s.loadShared(shared);
    expect(s.applied.spec.elements.insight!.props!.x).toBe(400);
    expect(s.note?.title).toBe("Opened a shared layout");
    s.undo();
    expect(s.applied.spec.elements.insight!.props!.x).toBe(16);
  });
});

describe("duplicate and multi-selection", () => {
  it("duplicates a card with new ids, parked beside the screen", () => {
    const p = finance();
    const d = duplicateCard(p.spec, "insight")!;
    expect(d.id).toBe("insight-2");
    expect(d.spec.elements["insight-2"]!.props).toMatchObject({ x: 400, y: 80, title: "You spent 12% less on food" });
    expect(Session.start(p).proposeEdit(d.spec, "add", "Duplicated").applied).toBe(true);
  });

  it("duplicating the actions row copies its buttons too, and is refused for a second primary button", () => {
    const p = finance();
    const d = duplicateCard(p.spec, "actions")!;
    const row = d.spec.elements[d.id]!;
    expect(row.children).toHaveLength(3);
    expect(row.children!.every(c => d.spec.elements[c]!.type === "Button")).toBe(true);
    const res = Session.start(p).proposeEdit(d.spec, "add", "Duplicated");
    expect(res.failing.map(v => v.ruleId)).toEqual(["one-primary-action"]);
  });

  it("moves and removes several cards together", () => {
    const p = finance();
    const moved = moveBoxes(p.spec, ["insight", "activity"], 400, 0);
    expect(moved.elements.insight!.props!.x).toBe(416);
    expect(moved.elements.activity!.props!.x).toBe(416);
    expect(moved.elements.balance!.props!.x).toBe(16);
    const gone = removeCards(p.spec, ["insight", "actions"]);
    expect(gone.elements.insight).toBeUndefined();
    expect(gone.elements.send).toBeUndefined();
  });
});
