import { walk } from "./tree.js";
import { validate } from "./validate.js";
import type { Catalog, Context, Report, Rule, Spec, VariantTags } from "./types.js";

export interface VariantChange {
  id: string;
  type: string;
  from: string | undefined;
  to: string;
}

export interface Resolution {
  /** The best layout found. Only apply it if `report.ok`. */
  spec: Spec;
  report: Report;
  /** True when some combination of variants passes every rule. */
  satisfied: boolean;
  /** Variants that differ from `previous` (or the base spec), for the change note. */
  changes: VariantChange[];
  /** How many combinations were checked. */
  tried: number;
}

export interface ResolveInput {
  catalog: Catalog;
  rules: Rule[];
  spec: Spec;
}

/** Upper bound on combinations tried, so resolve always returns quickly. */
export const MAX_TRIES = 512;

/** How well a variant suits the context. Lower is better. */
export function variantScore(tags: VariantTags, ctx: Context): number {
  let s = 0;
  if (tags.weight) {
    const wantLight = ctx.network !== "fast";
    if ((tags.weight === "light") !== wantLight) s += 2;   // network matters most: it is a hard cost
  }
  if (tags.detail) {
    const wantSimple = ctx.audience === "novice";
    if ((tags.detail === "simple") !== wantSimple) s += 1;
  }
  return s;
}

/**
 * Deterministic resolver (PR-02). For every element whose type has variants,
 * rank the variants for the context (score, then name). Try the top-ranked
 * combination first; if it fails a rule, try further combinations in order of
 * total rank until one passes or MAX_TRIES is reached. No randomness, no AI.
 */
export function resolve(input: ResolveInput, ctx: Context, previous?: Spec): Resolution {
  const base = input.spec;
  const order = walk(base).order;
  const slots: { id: string; options: string[] }[] = [];
  for (const id of order) {
    const el = base.elements[id]!;
    const variants = input.catalog.components[el.type]?.variants;
    if (!variants) continue;
    const options = Object.keys(variants).sort((a, b) => variantScore(variants[a]!, ctx) - variantScore(variants[b]!, ctx) || a.localeCompare(b));
    if (options.length) slots.push({ id, options });
  }

  const build = (pick: number[]): Spec => {
    const spec: Spec = structuredClone(base);
    slots.forEach((s, i) => { const el = spec.elements[s.id]!; el.props = { ...el.props, variant: s.options[pick[i]!]! }; });
    return spec;
  };

  let tried = 0;
  let firstSpec: Spec | null = null, firstReport: Report | null = null;
  for (const pick of combinations(slots.map(s => s.options.length))) {
    if (tried >= MAX_TRIES) break;
    tried++;
    const spec = build(pick);
    const report = validate(spec, input.rules, { context: ctx, catalog: input.catalog });
    if (!firstSpec) { firstSpec = spec; firstReport = report; }
    if (report.ok) return { spec, report, satisfied: true, changes: diff(previous ?? base, spec), tried };
  }
  const spec = firstSpec ?? structuredClone(base);
  const report = firstReport ?? validate(spec, input.rules, { context: ctx, catalog: input.catalog });
  return { spec, report, satisfied: false, changes: diff(previous ?? base, spec), tried };
}

/** All index tuples, ordered by the sum of indices (best overall first), then lexicographically. */
function* combinations(sizes: number[]): Generator<number[]> {
  if (!sizes.length) { yield []; return; }
  const maxSum = sizes.reduce((a, n) => a + n - 1, 0);
  for (let total = 0; total <= maxSum; total++) yield* withSum(sizes, 0, total, []);
}
function* withSum(sizes: number[], i: number, left: number, acc: number[]): Generator<number[]> {
  if (i === sizes.length) { if (left === 0) yield [...acc]; return; }
  for (let v = 0; v < sizes[i]! && v <= left; v++) { acc.push(v); yield* withSum(sizes, i + 1, left - v, acc); acc.pop(); }
}

function diff(from: Spec, to: Spec): VariantChange[] {
  const out: VariantChange[] = [];
  for (const [id, el] of Object.entries(to.elements)) {
    const a = from.elements[id]?.props?.variant as string | undefined, b = el.props?.variant as string | undefined;
    if (b !== undefined && a !== b) out.push({ id, type: el.type, from: a, to: b });
  }
  return out;
}

/** Estimated transfer size of a layout in kilobytes, from catalog variant tags. */
export function estimateWeight(spec: Spec, catalog: Catalog): number {
  let kb = 0;
  for (const id of walk(spec).order) {
    const el = spec.elements[id]!;
    const v = el.props?.variant as string | undefined;
    kb += (v && catalog.components[el.type]?.variants?.[v]?.kb) || 0;
  }
  return kb;
}
