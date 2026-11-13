/* Pure layout edits for manual and gesture editing. Each returns a new spec;
   nothing here decides validity. The session validates and applies. */
import { matches, type Rule, type Spec } from "@bricklaw/core";

export type EditKind = "move" | "resize";

export function parentOf(spec: Spec, id: string): string | null {
  for (const [pid, el] of Object.entries(spec.elements)) if (el.children?.includes(id)) return pid;
  return null;
}

export function siblingsOf(spec: Spec, id: string): string[] {
  const p = parentOf(spec, id);
  return p ? [...(spec.elements[p]!.children ?? [])] : [id];
}

/** An element can move when it shares its parent with at least one other element. */
export const canMove = (spec: Spec, id: string) => siblingsOf(spec, id).length > 1;

/** The numeric prop a resize changes: spacing for containers, size for controls. */
export function resizeProp(spec: Spec, id: string): "gap" | "size" | null {
  const p = spec.elements[id]?.props ?? {};
  if (typeof p.gap === "number") return "gap";
  if (typeof p.size === "number") return "size";
  return null;
}

/** Move `id` to position `to` among its siblings. */
export function reorder(spec: Spec, id: string, to: number): Spec {
  const pid = parentOf(spec, id);
  if (!pid) return spec;
  const next = structuredClone(spec);
  const kids = next.elements[pid]!.children!.filter(c => c !== id);
  kids.splice(Math.max(0, Math.min(to, kids.length)), 0, id);
  next.elements[pid]!.children = kids;
  return next;
}

export function setProp(spec: Spec, id: string, key: string, value: unknown): Spec {
  const next = structuredClone(spec);
  const el = next.elements[id];
  if (el) el.props = { ...el.props, [key]: value };
  return next;
}

export const indexOf = (spec: Spec, id: string) => siblingsOf(spec, id).indexOf(id);

/* UT-2: resize moves through allowed values, not single pixels, and never past a sensible cap.
   The steps come from any enabled allowed-values rule for this element and prop (its list, or its
   min/max); otherwise a common spacing and size scale. The current value is always kept as a step. */
const BASE_STEPS = [0, 2, 4, 6, 8, 10, 12, 14, 16, 20, 24, 28, 32, 36, 40, 44, 48, 56, 64, 72, 80, 96];
export const RESIZE_CAP = { gap: 48, size: 96 } as const;

export function resizeSteps(spec: Spec, rules: Rule[], id: string, prop: "gap" | "size"): number[] {
  const el = spec.elements[id];
  if (!el) return [];
  let steps = BASE_STEPS;
  let min = 0, max: number = RESIZE_CAP[prop];
  for (const r of rules) {
    if (r.enabled === false || r.type !== "allowed-values" || r.prop !== prop || !matches(el, r.match)) continue;
    const nums = (r.values ?? []).filter((v): v is number => typeof v === "number");
    if (nums.length) steps = nums;
    if (r.min !== undefined) min = Math.max(min, r.min);
    if (r.max !== undefined) max = Math.min(max, r.max);
  }
  const out = new Set(steps.filter(v => v >= min && v <= max));
  const cur = Number(el.props?.[prop]);
  if (Number.isFinite(cur)) out.add(cur);
  return [...out].sort((a, b) => a - b);
}

/** The value `n` steps away from the current one (positive is bigger), clamped to the ends. */
export function stepValue(steps: number[], current: number, n: number): number {
  const i = Math.max(0, steps.indexOf(current));
  return steps[Math.max(0, Math.min(steps.length - 1, i + n))]!;
}
