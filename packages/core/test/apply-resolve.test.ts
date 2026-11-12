import { describe, expect, it } from "vitest";
import { apply, resolve, validate, estimateWeight, type Rule, type Spec } from "../src/index.js";
import { ctx, loadSample, rng } from "./helpers.js";

describe("apply: the single gate (T-03 property, PR-03)", () => {
  it("never accepts a failing report, across 2,000 random layouts and rule sets", () => {
    const rand = rng(20261112);
    const types = ["Button", "Card", "Stack", "Field"];
    let accepted = 0, refused = 0;
    for (let n = 0; n < 2000; n++) {
      const count = 2 + Math.floor(rand() * 10);
      const ids = Array.from({ length: count }, (_, i) => `e${i}`);
      const elements: Spec["elements"] = {};
      ids.forEach((id, i) => {
        elements[id] = { type: types[Math.floor(rand() * types.length)]!, props: { variant: rand() < 0.5 ? "primary" : "media", gap: [4, 8, 18][Math.floor(rand() * 3)] }, children: [] };
        if (i > 0) elements[ids[Math.floor(rand() * i)]!]!.children!.push(id);
      });
      if (rand() < 0.05) elements.e0!.children!.push("ghost");          // occasionally malformed
      const spec: Spec = { root: "e0", elements };
      const rules: Rule[] = [
        { id: "a", type: "count-limit", match: { type: "Button", props: { variant: "primary" } }, max: Math.floor(rand() * 3) },
        { id: "b", type: "allowed-values", match: { type: "Stack" }, prop: "gap", values: [4, 8] },
        { id: "c", type: "context-condition", when: { network: "slow" }, match: { props: { variant: "media" } }, effect: "forbid" },
        { id: "d", type: "ordering", first: { type: "Field" }, then: { type: "Button" } },
      ];
      const c = ctx({ network: rand() < 0.5 ? "slow" : "fast" });
      const report = validate(spec, rules, { context: c });
      const res = apply(null, spec, report, "manual");
      if (res.applied) { accepted++; expect(report.ok).toBe(true); expect(report.verdicts.every(v => v.status !== "fail")).toBe(true); }
      else refused++;
    }
    expect(accepted).toBeGreaterThan(0);
    expect(refused).toBeGreaterThan(0);
  });

  it("refuses a passing report that was made for a different layout", () => {
    const p = loadSample();
    const report = validate(p.spec, p.rules, { context: ctx(), catalog: p.catalog });
    const other = structuredClone(p.spec);
    other.elements.dishes!.props!.gap = 18;                                 // breaks spacing, report is stale
    const res = apply(null, other, report, "manual");
    expect(res.applied).toBe(false);
    if (!res.applied) expect(res.reason).toMatch(/different layout/);
  });

  it("keeps the current layout and names failing rules when refusing", () => {
    const p = loadSample();
    const good = apply(null, p.spec, validate(p.spec, p.rules, { context: ctx(), catalog: p.catalog }), "resolve");
    expect(good.applied).toBe(true);
    const bad = structuredClone(p.spec); bad.elements.dishes!.props!.gap = 18;
    const res = apply(good.state, bad, validate(bad, p.rules, { context: ctx(), catalog: p.catalog }), "manual");
    expect(res.applied).toBe(false);
    if (!res.applied) { expect(res.state).toBe(good.state); expect(res.failing).toEqual(["spacing-scale-only"]); }
  });
});

describe("resolve (T-02, PR-02)", () => {
  it("gives the identical layout for the same inputs, every run", () => {
    const p = loadSample();
    const first = JSON.stringify(resolve(p, ctx({ network: "slow", audience: "novice" })).spec);
    for (let i = 0; i < 20; i++) expect(JSON.stringify(resolve(p, ctx({ network: "slow", audience: "novice" })).spec)).toBe(first);
  });

  it("chooses light variants on a slow network and passes every rule", () => {
    const p = loadSample();
    const r = resolve(p, ctx({ network: "slow" }), p.spec);
    expect(r.satisfied).toBe(true);
    expect(r.report.ok).toBe(true);
    expect(r.spec.elements["dish-1"]!.props!.variant).toBe("light");
    expect(r.spec.elements.promo!.props!.variant).toBe("light");
    expect(r.changes.map(c => c.id).sort()).toEqual(["dish-1", "dish-2", "dish-3", "promo"]);
    expect(estimateWeight(r.spec, p.catalog)).toBeLessThan(estimateWeight(p.spec, p.catalog));
  });

  it("chooses simple variants for a novice on a fast network", () => {
    const p = loadSample();
    const r = resolve(p, ctx({ audience: "novice" }));
    expect(r.spec.elements.head!.props!.variant).toBe("simple");
    expect(r.spec.elements["dish-1"]!.props!.variant).toBe("media");   // network outweighs detail
  });

  it("reports unsatisfiable contexts instead of applying a failing layout", () => {
    const p = loadSample();
    p.rules.push({ id: "photos-required", type: "context-condition", when: { network: "slow" }, match: { type: "DishCard", props: { variant: "media" } }, effect: "require" });
    const r = resolve(p, ctx({ network: "slow" }));
    expect(r.satisfied).toBe(false);
    expect(r.report.ok).toBe(false);
    const res = apply({ spec: p.spec, report: validate(p.spec, p.rules, { context: ctx(), catalog: p.catalog }), origin: "resolve" }, r.spec, r.report, "resolve");
    expect(res.applied).toBe(false);                                     // last valid layout is kept
  });
});
