/* T-03: each rule type, passing and failing; every failing verdict names the rule, the element and the reason. */
import { describe, expect, it } from "vitest";
import { validate, type Rule, type Spec } from "../src/index.js";
import { ctx, spec } from "./helpers.js";

const catalog = { components: { Button: { label: "button" }, Card: { label: "card" }, Form: { label: "form" }, Field: { label: "field" }, Submit: { label: "submit button" }, Stack: { label: "stack" } } };
const run = (s: Spec, rule: Rule, c = ctx()) => validate(s, [rule], { context: c, catalog }).verdicts[0]!;

type Case = { name: string; rule: Rule; spec: Spec; ctx?: ReturnType<typeof ctx>; status: "pass" | "fail"; reason: RegExp; elements?: string[] };

const page = (...kids: [string, string, Record<string, unknown>?, string[]?][]) => spec(["page", "Stack", {}, kids.filter(k => !k[0].includes(".")).map(k => k[0])], ...kids.map(k => [k[0].replace(".", ""), k[1], k[2], k[3]] as [string, string, Record<string, unknown>?, string[]?]));

const cases: Case[] = [
  /* count limit */
  { name: "count limit: one primary passes", rule: { id: "one-primary", type: "count-limit", match: { type: "Button", props: { variant: "primary" } }, max: 1 },
    spec: page(["a", "Button", { variant: "primary" }], ["b", "Button", { variant: "secondary" }]), status: "pass", reason: /^1 primary button in view, limit 1\.$/ },
  { name: "count limit: two primaries fail", rule: { id: "one-primary", type: "count-limit", match: { type: "Button", props: { variant: "primary" } }, max: 1 },
    spec: page(["a", "Button", { variant: "primary" }], ["b", "Button", { variant: "primary" }]), status: "fail", reason: /^2 primary buttons in view, limit 1\.$/, elements: ["a", "b"] },
  { name: "count limit: minimum not met fails", rule: { id: "has-cta", type: "count-limit", match: { type: "Button" }, min: 1 },
    spec: page(["c", "Card"]), status: "fail", reason: /^0 buttons in view, at least 1\.$/ },
  { name: "count limit: per scope", rule: { id: "one-per-card", type: "count-limit", match: { type: "Button" }, max: 1, scope: { type: "Card" } },
    spec: spec(["page", "Stack", {}, ["c1", "c2"]], ["c1", "Card", {}, ["b1"]], ["b1", "Button"], ["c2", "Card", {}, ["b2", "b3"]], ["b2", "Button"], ["b3", "Button"]),
    status: "fail", reason: /^2 buttons in #c2, limit 1\.$/, elements: ["b2", "b3"] },

  /* required part */
  { name: "required part: prop present passes", rule: { id: "card-title", type: "required-part", match: { type: "Card" }, prop: "title" },
    spec: page(["c1", "Card", { title: "A" }], ["c2", "Card", { title: "B" }]), status: "pass", reason: /^All 2 cards have a title\.$/ },
  { name: "required part: empty prop fails", rule: { id: "card-title", type: "required-part", match: { type: "Card" }, prop: "title" },
    spec: page(["c1", "Card", { title: "A" }], ["c2", "Card", { title: "" }]), status: "fail", reason: /^Card #c2 has no title\.$/, elements: ["c2"] },
  { name: "required part: child type", rule: { id: "form-submit", type: "required-part", match: { type: "Form" }, childType: "Submit" },
    spec: spec(["page", "Stack", {}, ["f"]], ["f", "Form", {}, ["x"]], ["x", "Field"]), status: "fail", reason: /^Form #f has no submit button\.$/, elements: ["f"] },

  /* allowed values */
  { name: "allowed values: on the scale passes", rule: { id: "gaps", type: "allowed-values", match: { type: "Stack" }, prop: "gap", values: [4, 8, 16] },
    spec: spec(["page", "Stack", { gap: 16 }, ["s"]], ["s", "Stack", { gap: 8 }]), status: "pass", reason: /^All 2 gap values are allowed\.$/ },
  { name: "allowed values: off the scale fails", rule: { id: "gaps", type: "allowed-values", match: { type: "Stack" }, prop: "gap", values: [4, 8, 16] },
    spec: spec(["page", "Stack", { gap: 16 }, ["s"]], ["s", "Stack", { gap: 18 }]), status: "fail", reason: /^Gap of 18 on #s is not allowed\. Allowed: 4, 8, 16\.$/, elements: ["s"] },
  { name: "allowed values: below minimum fails", rule: { id: "tap", type: "allowed-values", match: { type: "Button" }, prop: "size", min: 32 },
    spec: page(["b", "Button", { size: 24 }]), status: "fail", reason: /^Size of 24 on #b is not allowed\. Allowed: 32 to any\.$/, elements: ["b"] },

  /* context condition */
  { name: "context condition: inactive passes", rule: { id: "no-media", type: "context-condition", when: { network: "slow" }, match: { type: "Card", props: { variant: "media" } }, effect: "forbid" },
    spec: page(["c", "Card", { variant: "media" }]), status: "pass", reason: /^Not active: applies when network is slow\.$/ },
  { name: "context condition: forbidden element fails", rule: { id: "no-media", type: "context-condition", when: { network: "slow" }, match: { type: "Card", props: { variant: "media" } }, effect: "forbid" },
    spec: page(["c", "Card", { variant: "media" }]), ctx: ctx({ network: "slow" }), status: "fail", reason: /^1 media card shown while network is slow\. Not allowed\.$/, elements: ["c"] },
  { name: "context condition: required element missing fails", rule: { id: "help", type: "context-condition", when: { audience: "novice" }, match: { type: "Card", props: { variant: "help" } }, effect: "require" },
    spec: page(["c", "Card"]), ctx: ctx({ audience: "novice" }), status: "fail", reason: /^No help card shown while audience is novice\. One is required\.$/ },

  /* ordering */
  { name: "ordering: before passes", rule: { id: "fields-first", type: "ordering", first: { type: "Field" }, then: { type: "Submit" } },
    spec: page(["f1", "Field"], ["f2", "Field"], ["s", "Submit"]), status: "pass", reason: /^Field comes before submit button\.$/ },
  { name: "ordering: before fails", rule: { id: "fields-first", type: "ordering", first: { type: "Field" }, then: { type: "Submit" } },
    spec: page(["f1", "Field"], ["s", "Submit"], ["f2", "Field"]), status: "fail", reason: /^Submit button #s comes before field #f2\.$/, elements: ["s", "f2"] },
  { name: "ordering: inside fails", rule: { id: "submit-in-form", type: "ordering", relation: "inside", first: { type: "Form" }, then: { type: "Submit" } },
    spec: spec(["page", "Stack", {}, ["f", "s"]], ["f", "Form"], ["s", "Submit"]), status: "fail", reason: /^Submit button #s is not inside a form\.$/, elements: ["s"] },
];

describe("T-03 rule types", () => {
  for (const c of cases) {
    it(c.name, () => {
      const v = run(c.spec, c.rule, c.ctx);
      expect(v.status).toBe(c.status);
      expect(v.ruleId).toBe(c.rule.id);
      expect(v.reason).toMatch(c.reason);
      if (c.elements) expect(v.elements).toEqual(c.elements);
    });
  }

  it("covers all five rule types with a pass and a fail", () => {
    const types = new Set(cases.map(c => `${c.rule.type}:${c.status}`));
    for (const t of ["count-limit", "required-part", "allowed-values", "context-condition", "ordering"]) {
      expect(types.has(`${t}:pass`), `${t} pass`).toBe(true);
      expect(types.has(`${t}:fail`), `${t} fail`).toBe(true);
    }
  });

  it("a disabled rule reports off, not pass or fail", () => {
    const v = run(page(["a", "Button", { variant: "primary" }], ["b", "Button", { variant: "primary" }]), { id: "x", type: "count-limit", match: { type: "Button" }, max: 1, enabled: false });
    expect(v.status).toBe("off");
  });

  it("a malformed spec fails every rule and the report is not ok", () => {
    const r = validate({ root: "missing", elements: {} }, [{ id: "x", type: "count-limit", match: { type: "Button" }, max: 1 }], { context: ctx() });
    expect(r.ok).toBe(false);
    expect(r.structure[0]).toMatch(/root "missing"/);
  });

  it("detects cycles and shared children", () => {
    const cyc = validate({ root: "a", elements: { a: { type: "S", children: ["b"] }, b: { type: "S", children: ["a"] } } }, [], { context: ctx() });
    expect(cyc.structure.join()).toMatch(/contains itself/);
    const shared = validate({ root: "a", elements: { a: { type: "S", children: ["b", "c"] }, b: { type: "S", children: ["d"] }, c: { type: "S", children: ["d"] }, d: { type: "S" } } }, [], { context: ctx() });
    expect(shared.structure.join()).toMatch(/appears under both/);
  });
});
