/* TR-P1: validator under 50 ms for a 50-element layout with 20 rules (proposed threshold). */
import { describe, expect, it } from "vitest";
import { performance } from "node:perf_hooks";
import { validate, resolve, type Rule, type Spec } from "../src/index.js";
import { ctx, loadSample } from "./helpers.js";

function bigSpec(n: number): Spec {
  const elements: Spec["elements"] = { root: { type: "Screen", props: { gap: 16 }, children: [] } };
  for (let i = 0; i < n - 1; i++) {
    const parent = i < 7 ? "root" : `e${i % 7}`;
    elements[`e${i}`] = { type: ["DishList", "DishCard", "Button", "Promo"][i % 4]!, props: { gap: 8, price: 100, radius: 2, size: 40, variant: i % 4 === 2 ? "secondary" : "light" }, children: [] };
    elements[parent]!.children!.push(`e${i}`);
  }
  return { root: "root", elements };
}

function twentyRules(): Rule[] {
  const base = loadSample().rules;
  return Array.from({ length: 20 }, (_, i) => ({ ...structuredClone(base[i % base.length]!), id: `r${i}` }));
}

describe("TR-P1 performance", () => {
  it("validates 50 elements against 20 rules well under 50 ms (median of 200 runs)", () => {
    const spec = bigSpec(50), rules = twentyRules(), c = ctx({ network: "slow" });
    for (let i = 0; i < 20; i++) validate(spec, rules, { context: c });     // warm up
    const times: number[] = [];
    for (let i = 0; i < 200; i++) { const t = performance.now(); validate(spec, rules, { context: c }); times.push(performance.now() - t); }
    times.sort((a, b) => a - b);
    const median = times[100]!, p95 = times[190]!;
    console.log(`validate 50 elements x 20 rules: median ${median.toFixed(3)} ms, p95 ${p95.toFixed(3)} ms`);
    expect(Object.keys(spec.elements)).toHaveLength(50);
    expect(median).toBeLessThan(50);
  });

  it("resolves the sample project for a context change in under 200 ms (TR-P2 budget, core part)", () => {
    const p = loadSample();
    const t = performance.now();
    const r = resolve(p, ctx({ network: "slow", audience: "novice" }), p.spec);
    const ms = performance.now() - t;
    console.log(`resolve sample (slow, novice): ${ms.toFixed(2)} ms, ${r.tried} combination(s) tried`);
    expect(r.satisfied).toBe(true);
    expect(ms).toBeLessThan(200);
  });
});
