/* UT-2: resize steps through allowed values with a cap; Start over is one undo step. */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseProject } from "@bricklaw/core";
import { Session } from "../src/session";
import { reorder, resizeSteps, stepValue, RESIZE_CAP } from "../src/edit";

const sample = () => parseProject(readFileSync(fileURLToPath(new URL("../public/samples/mama-titi.json", import.meta.url)), "utf8"), "mama-titi.json");

describe("resize steps", () => {
  it("a button's size starts at the rule's minimum and stops at the cap", () => {
    const s = Session.start(sample());
    const steps = resizeSteps(s.applied.spec, s.rules, "add-1", "size");
    expect(steps[0]).toBe(32);                         // Big enough to tap: min 32
    expect(steps.at(-1)).toBe(RESIZE_CAP.size);
    expect(steps).not.toContain(170);
  });

  it("a gap only offers the spacing scale", () => {
    const s = Session.start(sample());
    expect(resizeSteps(s.applied.spec, s.rules, "dishes", "gap")).toEqual([4, 8, 12, 16, 24, 32]);
  });

  it("with the rule off, the common scale applies, still capped", () => {
    const s = Session.start(sample());
    s.setRuleEnabled("spacing-scale-only", false);
    const steps = resizeSteps(s.applied.spec, s.rules, "dishes", "gap");
    expect(steps).toContain(10);
    expect(Math.max(...steps)).toBe(RESIZE_CAP.gap);
  });

  it("stepping never leaves the list, and every step on the list passes the rules", () => {
    const s = Session.start(sample());
    const steps = resizeSteps(s.applied.spec, s.rules, "add-1", "size");
    expect(stepValue(steps, 32, -3)).toBe(32);
    expect(stepValue(steps, 32, 99)).toBe(RESIZE_CAP.size);
    for (const v of steps) {
      const spec = structuredClone(s.applied.spec); spec.elements["add-1"]!.props!.size = v;
      expect(s.check(spec).ok).toBe(true);
    }
  });
});

describe("Start over", () => {
  it("returns to the sample project and can be undone", () => {
    const s = Session.start(sample());
    s.setAllRulesEnabled(false);
    s.proposeEdit(reorder(s.applied.spec, "head", 3), "move", "Moved header");
    s.startOver();
    expect(s.rules).toEqual(sample().rules);
    expect(s.applied.spec.elements.screen!.children![0]).toBe("head");
    expect(s.layoutState).toBe("applied");
    s.undo();
    expect(s.rules.every(r => r.enabled === false)).toBe(true);
  });
});

describe("saved sessions built on an older sample", () => {
  const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), m }; };

  it("an old session without the two newer rules loads the fresh sample, with a note", () => {
    const store = mem();
    const a = Session.start(sample(), { storage: store });
    a.setRuleEnabled("one-promo", false);
    const saved = JSON.parse(store.getItem("bricklaw:session")!);
    delete saved.sample;                                              // saved before fingerprints existed
    saved.rules = saved.rules.filter((r: any) => r.id !== "header-on-top" && r.id !== "checkout-at-bottom");
    store.setItem("bricklaw:session", JSON.stringify(saved));
    const b = Session.start(sample(), { storage: store });
    expect(b.rules).toHaveLength(10);
    expect(b.rules.every(r => r.enabled !== false)).toBe(true);
    expect(b.note?.title).toBe("The sample was updated");
  });

  it("a session saved on the current sample is restored, edits included", () => {
    const store = mem();
    const a = Session.start(sample(), { storage: store });
    a.setRuleEnabled("one-promo", false);
    const b = Session.start(sample(), { storage: store });
    expect(b.rules.find(r => r.id === "one-promo")!.enabled).toBe(false);
    expect(b.note?.kind).not.toBe("reset");
  });
});
