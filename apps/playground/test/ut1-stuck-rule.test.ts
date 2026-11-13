/* UT-1 finding 1: a rule that was already failing must not block every edit,
   and Re-resolve must be able to fix an off-scale gap. */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseProject, type Spec } from "@bricklaw/core";
import { Session } from "../src/session";
import { reorder, setProp, siblingsOf } from "../src/edit";
import { nearestAllowed, snapAllowedValues } from "../src/repair";

const sample = () => parseProject(readFileSync(fileURLToPath(new URL("../public/samples/mama-titi.json", import.meta.url)), "utf8"), "mama-titi.json");
const gapIds = (spec: Spec) => Object.entries(spec.elements).filter(([, e]) => typeof e.props?.gap === "number").map(([id]) => id);
const failing = (s: Session) => s.report.verdicts.filter(v => v.status === "fail").map(v => v.ruleId);

/** The state seen in the recording: gaps squeezed to 10 px while the rule was off, then the rule turned back on. */
function stuck(): Session {
  const s = Session.start(sample());
  s.setRuleEnabled("spacing-scale-only", false);
  let spec = s.applied.spec;
  for (const id of gapIds(spec)) spec = setProp(spec, id, "gap", 10);
  expect(s.applySuggestion(spec, "Gaps drop to 10 px everywhere.", "example", false).applied).toBe(true);
  s.setRuleEnabled("spacing-scale-only", true);
  expect(failing(s)).toEqual(["spacing-scale-only"]);
  return s;
}

describe("UT-1 stuck rule", () => {
  it("keeps a move that adds no new failure, and keeps the old failure flagged", () => {
    const s = stuck();
    const dish = s.applied.spec.elements.dishes!.children![1]!;
    const res = s.proposeEdit(reorder(s.applied.spec, dish, 0), "move", "Moved a dish", "manual");
    expect(res.applied).toBe(true);
    expect(s.applied.spec.elements.dishes!.children![0]).toBe(dish);
    expect(s.layoutState).toBe("flagged");
    expect(failing(s)).toEqual(["spacing-scale-only"]);
    expect(s.note?.body).toMatch(/already failing before this move/);
  });

  it("still reverts a move that adds a new failure, and blames only the new one", () => {
    const s = stuck();
    const total = s.applied.spec.elements.total ? "total" : Object.entries(s.applied.spec.elements).find(([, e]) => e.type === "OrderSummary")![0];
    const kids = siblingsOf(s.applied.spec, total);
    const checkout = kids.find(id => s.applied.spec.elements[id]!.type === "CheckoutBar")!;
    const before = structuredClone(s.applied.spec);
    const res = s.proposeEdit(reorder(s.applied.spec, checkout, kids.indexOf(total)), "move", "Moved checkout", "manual");
    expect(res.applied).toBe(false);
    expect(s.applied.spec).toEqual(before);
    expect(s.note?.body).toMatch(/^It broke Total before checkout/);
    expect(s.note?.body).toMatch(/Spacing scale only was already failing before/);
  });

  it("re-resolve snaps the off-scale gaps and the layout passes again", () => {
    const s = stuck();
    expect(s.reResolve()).toBe(true);
    expect(s.layoutState).toBe("applied");
    for (const id of gapIds(s.applied.spec)) expect([4, 8, 12, 16, 24, 32]).toContain(s.applied.spec.elements[id]!.props!.gap);
    expect(s.note?.body).toMatch(/snapped from 10 to 12 px/);
  });

  it("an example that does not fix the old failure says so instead of blaming itself", () => {
    const s = stuck();
    const res = s.applySuggestion(s.applied.spec, "Nothing changes.", "example", false);
    expect(res.applied).toBe(false);
    expect(s.note?.body).toMatch(/^Spacing scale only was already failing/);
  });

  it("with no prior failure, edits stay strict", () => {
    const s = Session.start(sample());
    const id = gapIds(s.applied.spec)[0]!;
    expect(s.proposeEdit(setProp(s.applied.spec, id, "gap", 10), "resize", "Resized", "manual").applied).toBe(false);
  });
});

describe("UT-1 finding 5: header and checkout stay in place", () => {
  it("moving the header down is reverted by Header on top", () => {
    const s = Session.start(sample());
    const res = s.proposeEdit(reorder(s.applied.spec, "head", 2), "move", "Moved header", "manual");
    expect(res.applied).toBe(false);
    expect(res.failing.map(v => v.ruleId)).toContain("header-on-top");
  });
  it("moving checkout above the dishes is reverted by Checkout at the bottom", () => {
    const s = Session.start(sample());
    const res = s.proposeEdit(reorder(s.applied.spec, "checkout", 1), "move", "Moved checkout", "manual");
    expect(res.applied).toBe(false);
    expect(res.failing.map(v => v.ruleId)).toContain("checkout-at-bottom");
  });
});

describe("nearestAllowed", () => {
  const rule = { id: "r", type: "allowed-values" as const, match: {}, prop: "gap", values: [4, 8, 12, 16] };
  it("picks the nearest value, the larger on a tie", () => {
    expect(nearestAllowed(9, rule)).toBe(8);
    expect(nearestAllowed(10, rule)).toBe(12);
    expect(nearestAllowed(40, rule)).toBe(16);
  });
  it("clamps to a range", () => {
    expect(nearestAllowed(20, { ...rule, values: undefined, min: 32 })).toBe(32);
  });
  it("leaves a passing layout unchanged", () => {
    const p = sample();
    expect(snapAllowedValues(p.spec, p.rules, p.context, p.catalog).fixes).toEqual([]);
  });
});
