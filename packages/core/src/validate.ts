import { describe, isAncestor, list, matches, walk, type Tree } from "./tree.js";
import { hashSpec } from "./hash.js";
import type {
  AllowedValuesRule, Catalog, Match, Context, ContextConditionRule, CountLimitRule, OrderingRule, PlacementRule,
  Report, RequiredPartRule, Rule, Spec, Verdict,
} from "./types.js";

export interface ValidateOptions {
  context: Context;
  catalog?: Catalog;
}

type Outcome = Pick<Verdict, "status" | "reason" | "elements">;
const pass = (reason: string, elements: string[] = []): Outcome => ({ status: "pass", reason, elements });
const fail = (reason: string, elements: string[]): Outcome => ({ status: "fail", reason, elements });
const countOf = (n: number, m: Match, catalog?: Catalog) => `${n} ${describe(m, catalog, n !== 1)}`;
const ref = (ids: string[]) => ids.map(i => `#${i}`).join(", ");

/** Check a layout against every rule. Pure and deterministic: the same
    spec, rules and context always give the same report. */
export function validate(spec: Spec, rules: Rule[], opts: ValidateOptions): Report {
  const tree = walk(spec);
  const verdicts: Verdict[] = [];
  for (const rule of rules) {
    const base = { ruleId: rule.id, ruleName: rule.name ?? rule.id, ruleType: rule.type };
    if (rule.enabled === false) {
      verdicts.push({ ...base, status: "off", reason: "Rule is turned off.", elements: [] });
      continue;
    }
    if (tree.problems.length) {
      verdicts.push({ ...base, status: "fail", reason: "Not checked: the layout itself is malformed.", elements: [] });
      continue;
    }
    verdicts.push({ ...base, ...check(rule, spec, tree, opts) });
  }
  const counts = { pass: 0, fail: 0, off: 0 };
  for (const v of verdicts) counts[v.status]++;
  return {
    ok: tree.problems.length === 0 && counts.fail === 0,
    verdicts,
    structure: tree.problems,
    counts,
    specHash: hashSpec(spec),
  };
}

function check(rule: Rule, spec: Spec, tree: Tree, opts: ValidateOptions): Outcome {
  switch (rule.type) {
    case "count-limit": return countLimit(rule, spec, tree, opts);
    case "required-part": return requiredPart(rule, spec, tree, opts);
    case "allowed-values": return allowedValues(rule, spec, tree, opts);
    case "context-condition": return contextCondition(rule, spec, tree, opts);
    case "ordering": return ordering(rule, spec, tree, opts);
    case "placement": return placement(rule, spec, tree, opts);
  }
}

const select = (spec: Spec, tree: Tree, m: Match) =>
  tree.order.filter(id => matches(spec.elements[id]!, m));

function countLimit(r: CountLimitRule, spec: Spec, tree: Tree, { catalog }: ValidateOptions): Outcome {
  const noun = describe(r.match, catalog);
  const scopes = r.scope ? select(spec, tree, r.scope) : [null];
  const where = r.scope ? `per ${describe(r.scope, catalog)}` : "in view";
  const limit = [r.min !== undefined ? `at least ${r.min}` : "", r.max !== undefined ? `limit ${r.max}` : ""].filter(Boolean).join(", ");
  const found = select(spec, tree, r.match);
  for (const scope of scopes) {
    const inScope = scope === null ? found : found.filter(id => isAncestor(tree, scope, id));
    const n = inScope.length;
    if ((r.max !== undefined && n > r.max) || (r.min !== undefined && n < r.min)) {
      const at = scope === null ? "in view" : `in #${scope}`;
      return fail(`${countOf(n, r.match, catalog)} ${at}, ${limit}.`, inScope.length ? inScope : scope ? [scope] : []);
    }
  }
  return pass(r.scope ? `Every ${describe(r.scope, catalog)} is within the limit (${limit}).` : `${countOf(found.length, r.match, catalog)} ${where}, ${limit}.`, found);
}

function requiredPart(r: RequiredPartRule, spec: Spec, tree: Tree, { catalog }: ValidateOptions): Outcome {
  const noun = describe(r.match, catalog);
  const part = r.prop ? `a ${r.prop}` : `a ${describe({ type: r.childType }, catalog)}`;
  const found = select(spec, tree, r.match);
  if (!found.length) return pass(`No ${describe(r.match, catalog, true)} in this layout.`);
  const missing = found.filter(id => {
    const el = spec.elements[id]!;
    if (r.prop) { const v = el.props?.[r.prop]; return v === undefined || v === null || v === ""; }
    return !(el.children ?? []).some(c => spec.elements[c]?.type === r.childType);
  });
  if (missing.length) return fail(`${missing.length === 1 ? `${noun[0]!.toUpperCase()}${noun.slice(1)} ${ref(missing)} has` : `${countOf(missing.length, r.match, catalog)} (${ref(missing)}) have`} no ${part.slice(2)}.`, missing);
  return pass(found.length === 1 ? `The ${noun} has ${part}.` : `All ${countOf(found.length, r.match, catalog)} have ${part}.`, found);
}

function allowedValues(r: AllowedValuesRule, spec: Spec, tree: Tree, { catalog }: ValidateOptions): Outcome {
  const allowed = r.values ? `Allowed: ${list(r.values)}` : `Allowed: ${r.min ?? "any"} to ${r.max ?? "any"}`;
  const checked = select(spec, tree, r.match).filter(id => spec.elements[id]!.props?.[r.prop] !== undefined);
  if (!checked.length) return pass(`No ${describe(r.match, catalog)} sets ${r.prop}.`);
  const bad: string[] = []; let first: unknown;
  for (const id of checked) {
    const v = spec.elements[id]!.props![r.prop];
    const okSet = r.values ? r.values.includes(v as never) : true;
    const okMin = r.min === undefined || (typeof v === "number" && v >= r.min);
    const okMax = r.max === undefined || (typeof v === "number" && v <= r.max);
    if (!(okSet && okMin && okMax)) { bad.push(id); if (first === undefined) first = v; }
  }
  if (bad.length) {
    const what = bad.length === 1 ? `${r.prop} of ${first} on ${ref(bad)}` : `${bad.length} ${r.prop} values (${ref(bad)})`;
    return fail(`${what[0]!.toUpperCase()}${what.slice(1)} ${bad.length === 1 ? "is" : "are"} not allowed. ${allowed}.`, bad);
  }
  return pass(checked.length === 1 ? `The ${r.prop} value is allowed.` : `All ${checked.length} ${r.prop} values are allowed.`, checked);
}

function contextCondition(r: ContextConditionRule, spec: Spec, tree: Tree, { context, catalog }: ValidateOptions): Outcome {
  const cond = Object.entries(r.when).map(([k, v]) => `${k} is ${v}`).join(" and ");
  const active = Object.entries(r.when).every(([k, v]) => context[k as "audience" | "network"] === v);
  if (!active) return pass(`Not active: applies when ${cond}.`);
  const found = select(spec, tree, r.match);
  const noun = describe(r.match, catalog);
  if (r.effect === "forbid") {
    if (found.length) return fail(`${countOf(found.length, r.match, catalog)} shown while ${cond}. Not allowed.`, found);
    return pass(`No ${describe(r.match, catalog, true)} while ${cond}.`);
  }
  if (!found.length) return fail(`No ${noun} shown while ${cond}. One is required.`, []);
  return pass(`${countOf(found.length, r.match, catalog)} shown, as required while ${cond}.`, found);
}

function ordering(r: OrderingRule, spec: Spec, tree: Tree, { catalog }: ValidateOptions): Outcome {
  const a = select(spec, tree, r.first), b = select(spec, tree, r.then);
  const nA = describe(r.first, catalog), nB = describe(r.then, catalog);
  if (r.relation === "inside") {
    const outside = b.filter(id => !a.some(p => isAncestor(tree, p, id)));
    if (outside.length) return fail(`${nB[0]!.toUpperCase()}${nB.slice(1)} ${ref(outside)} is not inside a ${nA}.`, outside);
    return pass(b.length ? `Every ${nB} sits inside a ${nA}.` : `No ${describe(r.then, catalog, true)} in this layout.`, b);
  }
  if (!a.length || !b.length) return pass(`Nothing to order: needs both a ${nA} and a ${nB}.`);
  const pos = (id: string) => tree.order.indexOf(id);
  const lastA = a.reduce((m, id) => (pos(id) > pos(m) ? id : m));
  const early = b.filter(id => pos(id) < pos(lastA) && !isAncestor(tree, id, lastA));
  if (early.length) return fail(`${nB[0]!.toUpperCase()}${nB.slice(1)} ${ref(early)} comes before ${nA} #${lastA}.`, [...early, lastA]);
  return pass(`${nA[0]!.toUpperCase()}${nA.slice(1)} comes before ${nB}.`, [...a, ...b]);
}

/* ---------- placement: boxes on a free canvas ---------- */

export interface Box { x: number; y: number; w: number; h: number }

/** The element's box, when it has numeric x, y, w and h props. */
export function boxOf(spec: Spec, id: string): Box | null {
  const p = spec.elements[id]?.props ?? {};
  const [x, y, w, h] = [p.x, p.y, p.w, p.h];
  return [x, y, w, h].every(v => typeof v === "number" && Number.isFinite(v)) ? { x: x as number, y: y as number, w: w as number, h: h as number } : null;
}

const overlaps = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

function placement(r: PlacementRule, spec: Spec, tree: Tree, { catalog }: ValidateOptions): Outcome {
  const ids = select(spec, tree, r.match).filter(id => id !== spec.root && boxOf(spec, id));
  const noun = describe(r.match, catalog, true);
  const cap = (t: string) => t[0]!.toUpperCase() + t.slice(1);
  if (!ids.length) return pass(`No ${noun} with a position.`);
  switch (r.check) {
    case "grid": {
      const step = r.step ?? 8;
      const off = ids.filter(id => { const b = boxOf(spec, id)!; return [b.x, b.y, b.w, b.h].some(v => v % step !== 0); });
      if (off.length) {
        const b = boxOf(spec, off[0]!)!;
        const bad = (["x", "y", "w", "h"] as const).filter(k => b[k] % step !== 0).map(k => `${k} ${b[k]}`).join(", ");
        return fail(`${off.length === 1 ? `#${off[0]} is` : `${off.length} elements (${ref(off)}) are`} off the ${step} px grid (${bad}${off.length > 1 ? " on the first" : ""}).`, off);
      }
      return pass(`All ${ids.length} elements sit on the ${step} px grid.`, ids);
    }
    case "inside": {
      const root = boxOf(spec, spec.root) ?? (() => { const p = spec.elements[spec.root]!.props ?? {}; return typeof p.w === "number" && typeof p.h === "number" ? { x: 0, y: 0, w: p.w, h: p.h } : null; })();
      if (!root) return pass("The screen has no size, so nothing to check.");
      const out = ids.filter(id => { const b = boxOf(spec, id)!; return b.x < 0 || b.y < 0 || b.x + b.w > root.w || b.y + b.h > root.h; });
      if (out.length) return fail(`${out.length === 1 ? `#${out[0]} is` : `${out.length} elements (${ref(out)}) are`} partly or fully off the ${root.w} × ${root.h} screen.`, out);
      return pass(`All ${ids.length} elements are on the screen.`, ids);
    }
    case "no-overlap": {
      for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
        const a = ids[i]!, b = ids[j]!;
        if (isAncestor(tree, a, b) || isAncestor(tree, b, a)) continue;
        if (overlaps(boxOf(spec, a)!, boxOf(spec, b)!)) return fail(`#${a} and #${b} overlap.`, [a, b]);
      }
      return pass(`None of the ${ids.length} elements overlap.`, ids);
    }
    case "above": {
      const others = r.other ? select(spec, tree, r.other).filter(id => id !== spec.root && boxOf(spec, id) && !ids.includes(id)) : [];
      // Long type lists read badly in a verdict, so more than two kinds become "every card" / "the other cards".
      const kinds = (m?: Match) => (m?.type === undefined ? 0 : Array.isArray(m.type) ? m.type.length : 1);
      const nA = kinds(r.match) > 2 ? "every card" : describe(r.match, catalog);
      const nB = !r.other ? "anything" : kinds(r.other) > 2 ? "the other cards" : describe(r.other, catalog);
      const one = (id: string) => `${describe({ type: spec.elements[id]!.type }, catalog)} #${id}`;
      if (!others.length) return pass(`Nothing to compare: needs both a ${nA.replace(/^every /, "")} and ${nB.replace(/^the /, "")}.`);
      for (const a of ids) {
        const bottom = boxOf(spec, a)!.y + boxOf(spec, a)!.h;
        const below = others.filter(o => boxOf(spec, o)!.y < bottom);
        if (below.length) return fail(`${cap(one(below[0]!))} starts above the bottom of ${one(a)}.`, [a, ...below]);
      }
      return pass(`${cap(nA)} sits above ${nB}.`, [...ids, ...others]);
    }  }
}
