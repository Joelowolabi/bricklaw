/* ==========================================================================
   Value repair for Re-resolve (UT-1 finding 1). The core resolver only swaps
   variants, so a layout whose gap (or radius, or size) is off an allowed
   list could never be fixed by re-resolving. Before resolving, every value
   that fails an "allowed-values" rule is moved to the nearest allowed value:
   the nearest entry of the list, or the min/max bound of a range.
   The result is still validated by the caller, like any other layout.
   ========================================================================== */
import { validate, type AllowedValuesRule, type Context, type Project, type Rule, type Spec } from "@bricklaw/core";

export interface ValueFix { id: string; prop: string; from: number; to: number }

/** Nearest allowed number; on a tie, the larger one (roomier spacing, bigger targets). */
export function nearestAllowed(v: number, r: AllowedValuesRule): number | null {
  if (r.values) {
    const nums = r.values.filter((x): x is number => typeof x === "number");
    if (!nums.length) return null;
    return nums.reduce((best, x) => { const d = Math.abs(x - v), bd = Math.abs(best - v); return d < bd || (d === bd && x > best) ? x : best; });
  }
  let out = v;
  if (r.min !== undefined && out < r.min) out = r.min;
  if (r.max !== undefined && out > r.max) out = r.max;
  return out;
}

/** Snap every numeric value that fails an enabled allowed-values rule. Returns a new spec and what changed. */
export function snapAllowedValues(spec: Spec, rules: Rule[], context: Context, catalog: Project["catalog"]): { spec: Spec; fixes: ValueFix[] } {
  const report = validate(spec, rules, { context, catalog });
  const next: Spec = structuredClone(spec);
  const fixes: ValueFix[] = [];
  for (const v of report.verdicts) {
    if (v.status !== "fail" || v.ruleType !== "allowed-values") continue;
    const rule = rules.find(r => r.id === v.ruleId) as AllowedValuesRule | undefined;
    if (!rule) continue;
    for (const id of v.elements) {
      const el = next.elements[id];
      const cur = el?.props?.[rule.prop];
      if (!el || typeof cur !== "number") continue;
      const to = nearestAllowed(cur, rule);
      if (to === null || to === cur) continue;
      el.props = { ...el.props, [rule.prop]: to };
      fixes.push({ id, prop: rule.prop, from: cur, to });
    }
  }
  return { spec: next, fixes };
}

/** "Gap on #screen, #dishes and #total snapped from 10 to 12 px." */
export function describeFixes(fixes: ValueFix[]): string {
  const groups = new Map<string, string[]>();
  for (const f of fixes) { const k = `${f.prop}|${f.from}|${f.to}`; groups.set(k, [...(groups.get(k) ?? []), `#${f.id}`]); }
  return [...groups.entries()].map(([k, ids]) => {
    const [prop, from, to] = k.split("|");
    const who = ids.length === 1 ? ids[0] : `${ids.slice(0, -1).join(", ")} and ${ids.at(-1)}`;
    return `${prop![0]!.toUpperCase()}${prop!.slice(1)} on ${who} snapped from ${from} to ${to} px.`;
  }).join(" ");
}
