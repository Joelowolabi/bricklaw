import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseProject } from "@bricklaw/core";
import { Session, STORE_KEY, UNDO_LIMIT, type StorageLike } from "../src/session";

const sampleText = readFileSync(fileURLToPath(new URL("./fixtures/mama-titi.json", import.meta.url)), "utf8");
const sample = () => parseProject(sampleText, "mama-titi.json");

class MemoryStorage implements StorageLike {
  data = new Map<string, string>();
  getItem(k: string) { return this.data.get(k) ?? null; }
  setItem(k: string, v: string) { this.data.set(k, v); }
  removeItem(k: string) { this.data.delete(k); }
}
class BrokenStorage implements StorageLike {
  getItem(): string | null { throw new Error("SecurityError"); }
  setItem() { throw new Error("QuotaExceeded"); }
  removeItem() {}
}
const tracked = () => { const ev: { name: string; props?: Record<string, unknown> }[] = []; return { ev, track: (name: string, props?: Record<string, unknown>) => ev.push({ name, props }) }; };

describe("sample project", () => {
  it("is the same project as the core fixture, so the playground tests and the CLI agree", () => {
    const core = readFileSync(fileURLToPath(new URL("../../../packages/core/fixtures/mama-titi.json", import.meta.url)), "utf8");
    expect(JSON.parse(sampleText)).toEqual(JSON.parse(core));   // line endings may differ on Windows checkouts
  });
});

describe("PR-01 / T-01 opening", () => {
  it("opens with an applied layout and every verdict passing, with no input", () => {
    const s = Session.start(sample());
    expect(s.layoutState).toBe("applied");
    expect(s.report.ok).toBe(true);
    expect(s.report.counts).toEqual({ pass: 10, fail: 0, off: 0 });
  });
});

describe("PR-02 / T-02 context changes", () => {
  it("re-resolves to light variants on a slow network and writes a change note", () => {
    const { ev, track } = tracked();
    const s = Session.start(sample(), { track });
    const res = s.setContext({ network: "slow" });
    expect(res.applied).toBe(true);
    expect(s.applied.spec.elements["dish-1"]!.props!.variant).toBe("light");
    expect(s.note!.title).toBe("Adapted for a slow network and a regular audience");
    expect(s.note!.body).toBe("The promo banner switched from media to light. 3 dish cards switched from media to light. Page weight is now about 13 KB.");
    expect(s.note!.refs).toEqual(expect.arrayContaining(["dish-1", "promo"]));
    expect(ev.map(e => e.name)).toEqual(["layout_validated", "context_changed", "layout_validated"]);
    expect(ev[2]!.props).toMatchObject({ origin: "resolve", result: "pass", visitor_caused: true });
  });

  it("gives the same layout for the same context, whatever the path to it", () => {
    const a = Session.start(sample()); a.setContext({ network: "slow" }); a.setContext({ audience: "novice" });
    const b = Session.start(sample()); b.setContext({ audience: "novice" }); b.setContext({ network: "slow" });
    expect(JSON.stringify(a.applied.spec)).toBe(JSON.stringify(b.applied.spec));
  });

  it("keeps the last valid layout and lists the failing rules when no layout passes", () => {
    const p = sample();
    p.rules.push({ id: "photos-on-slow", name: "Photos on slow", type: "context-condition", when: { network: "slow" }, match: { type: "DishCard", props: { variant: "media" } }, effect: "require" });
    const s = Session.start(p);
    const before = JSON.stringify(s.applied.spec);
    const res = s.setContext({ network: "slow" });
    expect(res.applied).toBe(false);
    expect(JSON.stringify(s.applied.spec)).toBe(before);
    expect(s.note!.kind).toBe("kept");
    expect(s.note!.body).toMatch(/No heavy media|Photos on slow/);
    expect(s.layoutState).toBe("flagged");             // the kept layout fails on slow, so it is not shown as applied
  });
});

describe("PR-04 / T-04 rule edits", () => {
  it("refreshes verdicts when a rule is turned off", () => {
    const { ev, track } = tracked();
    const s = Session.start(sample(), { track });
    s.setRuleEnabled("one-promo", false);
    expect(s.report.counts).toEqual({ pass: 9, fail: 0, off: 1 });
    expect(ev.find(e => e.name === "rule_edited")!.props).toMatchObject({ rule_type: "count-limit", action: "disabled" });
  });

  it("rejects an out-of-range parameter with the accepted range and changes nothing", () => {
    const s = Session.start(sample());
    const rule = s.rules.find(r => r.id === "one-primary-action")!;
    const res = s.updateRule({ ...rule, max: 150 } as any);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.issues[0]!.message).toBe("Enter a whole number from 0 to 99.");
    expect((s.rules.find(r => r.id === "one-primary-action") as any).max).toBe(1);
    expect(s.canUndo).toBe(false);
  });

  it("flags the layout when an edit makes it fail, without changing it, and offers re-resolve", () => {
    const s = Session.start(sample());
    const spec = JSON.stringify(s.applied.spec);
    const rule = s.rules.find(r => r.id === "spacing-scale-only")!;
    s.updateRule({ ...rule, values: [4, 8, 12] } as any);               // 16 is no longer allowed
    expect(s.layoutState).toBe("flagged");
    expect(JSON.stringify(s.applied.spec)).toBe(spec);                    // nothing silently changed
    expect(s.note!.kind).toBe("flagged");
    expect(s.note!.body).toMatch(/Spacing scale only: .*Re-resolve/);
    expect(s.reResolve()).toBe(true);                                     // UT-1: re-resolve snaps 16 to the nearest allowed gap
    expect(s.layoutState).toBe("applied");
    expect(s.note!.body).toMatch(/snapped from 16 to 12 px/);
    s.undo(); s.undo();
    expect(s.layoutState).toBe("applied");
  });

  it("re-resolve fixes a flagged layout when a variant change can", () => {
    const s = Session.start(sample());
    const rule = s.rules.find(r => r.id === "no-heavy-media")!;
    s.updateRule({ ...rule, when: { network: "fast" } } as any);          // now media is forbidden on fast
    expect(s.layoutState).toBe("flagged");
    expect(s.reResolve()).toBe(true);
    expect(s.layoutState).toBe("applied");
    expect(s.applied.spec.elements["dish-1"]!.props!.variant).toBe("light");
  });

  it("reset restores the rule from the project", () => {
    const s = Session.start(sample());
    s.setRuleEnabled("dish-has-price", false);
    s.resetRule("dish-has-price");
    expect(s.rules.find(r => r.id === "dish-has-price")!.enabled).toBeUndefined();
  });
});

describe("PR-12 undo and redo", () => {
  it(`keeps ${UNDO_LIMIT} steps`, () => {
    const s = Session.start(sample());
    for (let i = 0; i < UNDO_LIMIT + 5; i++) s.setContext({ network: i % 2 ? "fast" : "slow" });
    let n = 0; while (s.canUndo) { s.undo(); n++; }
    expect(n).toBe(UNDO_LIMIT);
    expect(s.canRedo).toBe(true);
    s.redo();
    expect(s.canUndo).toBe(true);
  });
});

describe("PR-13 / T-09 persistence", () => {
  it("restores rules, context and layout after a refresh", () => {
    const store = new MemoryStorage();
    const a = Session.start(sample(), { storage: store });
    a.setContext({ network: "slow", audience: "novice" });
    a.setRuleEnabled("one-promo", false);
    const b = Session.start(sample(), { storage: store });
    expect(b.context).toMatchObject({ network: "slow", audience: "novice" });
    expect(b.rules.find(r => r.id === "one-promo")!.enabled).toBe(false);
    expect(JSON.stringify(b.applied.spec)).toBe(JSON.stringify(a.applied.spec));
    expect(b.note!.kind).toBe("restored");
  });

  it("warns once when storage is unavailable, and keeps working", () => {
    const s = Session.start(sample(), { storage: new BrokenStorage() });
    expect(s.storageOk).toBe(false);
    expect(s.note!.title).toBe("Your work will not be saved");
    expect(() => s.setContext({ network: "slow" })).not.toThrow();
    expect(s.layoutState).toBe("applied");
  });

  it("resets with a notice when the saved data is from another version, never crashing", () => {
    const store = new MemoryStorage();
    store.setItem(STORE_KEY, JSON.stringify({ version: 0, rules: "old" }));
    const s = Session.start(sample(), { storage: store });
    expect(s.note!.kind).toBe("reset");
    expect(s.report.ok).toBe(true);
  });

  it("resets with a notice when the saved data is damaged", () => {
    const store = new MemoryStorage();
    store.setItem(STORE_KEY, "{not json");
    expect(Session.start(sample(), { storage: store }).note!.kind).toBe("reset");
    store.setItem(STORE_KEY, JSON.stringify({ version: 1, project: "Mama Titi's Kitchen", rules: [{ id: "x", type: "count-limit" }], context: {}, spec: {} }));
    expect(Session.start(sample(), { storage: store }).note!.kind).toBe("reset");
  });
});
