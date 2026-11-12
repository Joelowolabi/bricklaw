import { describe, isAncestor, list, matches, walk, type Tree } from "./tree.js";
import { hashSpec } from "./hash.js";
import type {
  AllowedValuesRule, Catalog, Match, Context, ContextConditionRule, CountLimitRule, OrderingRule,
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
  return pass(`All ${checked.length} ${r.prop} values are allowed.`, checked);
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
