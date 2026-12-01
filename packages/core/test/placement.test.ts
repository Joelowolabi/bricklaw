/* Placement rules: boxes on a free canvas (grid, inside, no-overlap, above). */
import { describe, expect, it } from "vitest";
import { checkRule, validate, type PlacementRule, type Spec } from "../src/index.js";
import { ctx, spec } from "./helpers.js";

const catalog = { components: { Head: { label: "header" }, Card: { label: "card" }, Nav: { label: "nav bar" } } };
const run = (s: Spec, rule: PlacementRule) => validate(s, [rule], { context: ctx(), catalog }).verdicts[0]!;
const screen = (...kids: [string, string, [number, number, number, number]][]) =>
  spec(["scr", "Screen", { w: 360, h: 640 }, kids.map(k => k[0])], ...kids.map(([id, type, [x, y, w, h]]) => [id, type, { x, y, w, h }] as [string, string, Record<string, unknown>]));

const base = () => screen(["head", "Head", [16, 16, 328, 48]], ["a", "Card", [16, 80, 328, 120]], ["b", "Card", [16, 216, 328, 120]], ["nav", "Nav", [0, 584, 360, 56]]);
const all = { type: ["Head", "Card", "Nav"] };

describe("placement: grid", () => {
  const rule: PlacementRule = { id: "grid", type: "placement", match: all, check: "grid" };
  it("passes when every box is on the 8 px grid", () => expect(run(base(), rule)).toMatchObject({ status: "pass", reason: "All 4 elements sit on the 8 px grid." }));
  it("fails and names the element and the off-grid values", () => {
    const s = base(); s.elements.a!.props!.x = 18;
    expect(run(s, rule)).toMatchObject({ status: "fail", reason: "#a is off the 8 px grid (x 18).", elements: ["a"] });
  });
  it("honours a custom step", () => {
    const s = base(); s.elements.a!.props!.y = 84;
    expect(run(s, { ...rule, step: 4 }).status).toBe("pass");
  });
});

describe("placement: inside", () => {
  const rule: PlacementRule = { id: "on-screen", type: "placement", match: all, check: "inside" };
  it("passes when every box is within the screen", () => expect(run(base(), rule).status).toBe("pass"));
  it("fails for a box dragged off the screen", () => {
    const s = base(); s.elements.b!.props!.x = 400;
    expect(run(s, rule)).toMatchObject({ status: "fail", reason: "#b is partly or fully off the 360 × 640 screen.", elements: ["b"] });
  });
});

describe("placement: no-overlap", () => {
  const rule: PlacementRule = { id: "no-overlap", type: "placement", match: all, check: "no-overlap" };
  it("passes for boxes that only touch", () => {
    const s = base(); s.elements.b!.props!.y = 200;
    expect(run(s, rule).status).toBe("pass");
  });
  it("fails for overlapping boxes and names both", () => {
    const s = base(); s.elements.b!.props!.y = 160;
    expect(run(s, rule)).toMatchObject({ status: "fail", reason: "#a and #b overlap.", elements: ["a", "b"] });
  });
  it("ignores a child inside its parent", () => {
    const s = base(); s.elements.a!.children = ["inner"]; s.elements.inner = { type: "Card", props: { x: 24, y: 88, w: 40, h: 40 } };
    expect(run(s, rule).status).toBe("pass");
  });
});

describe("placement: above", () => {
  const top: PlacementRule = { id: "head-top", type: "placement", match: { type: "Head" }, check: "above", other: { type: ["Card", "Nav"] } };
  const bottom: PlacementRule = { id: "nav-bottom", type: "placement", match: { type: ["Head", "Card"] }, check: "above", other: { type: "Nav" } };
  it("passes when the header sits above everything and the nav below", () => {
    expect(run(base(), top)).toMatchObject({ status: "pass", reason: "Header sits above card or nav bar." });
    expect(run(base(), bottom).status).toBe("pass");
  });
  it("fails when a card is dragged above the header", () => {
    const s = base(); s.elements.a!.props!.y = 0;
    expect(run(s, top)).toMatchObject({ status: "fail", elements: ["head", "a"] });
  });
  it("fails when a card is dragged below the nav", () => {
    const s = base(); s.elements.b!.props!.y = 600;
    expect(run(s, bottom).status).toBe("fail");
  });
  it("lets a box sit beside the screen without breaking order", () => {
    const s = base(); s.elements.b!.props!.x = 420; s.elements.b!.props!.y = 300;
    expect(run(s, top).status).toBe("pass");
    expect(run(s, bottom).status).toBe("pass");
  });
});

describe("placement: skips elements without a full box", () => {
  it("passes when nothing has a position", () => {
    const s = spec(["scr", "Screen", {}, ["c"]], ["c", "Card", { title: "x" }]);
    expect(run(s, { id: "g", type: "placement", match: { type: "Card" }, check: "grid" })).toMatchObject({ status: "pass", reason: "No cards with a position." });
  });
});

describe("placement: project file checks", () => {
  it("accepts a valid rule", () => expect(checkRule({ id: "g", type: "placement", match: { type: "Card" }, check: "grid", step: 8 })).toEqual([]));
  it("rejects an unknown check and a missing other", () => {
    expect(checkRule({ id: "g", type: "placement", match: { type: "Card" }, check: "left" }).map(i => i.path)).toContain("rule.check");
    expect(checkRule({ id: "g", type: "placement", match: { type: "Card" }, check: "above" }).map(i => i.path)).toContain("rule.other");
  });
});
