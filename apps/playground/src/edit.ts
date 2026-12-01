/* Pure layout edits for manual and gesture editing. Each returns a new spec;
   nothing here decides validity. The session validates and applies. */
import { boxOf, matches, type Box, type Rule, type Spec } from "@bricklaw/core";

export type EditKind = "move" | "resize";

export function parentOf(spec: Spec, id: string): string | null {
  for (const [pid, el] of Object.entries(spec.elements)) if (el.children?.includes(id)) return pid;
  return null;
}

export function siblingsOf(spec: Spec, id: string): string[] {
  const p = parentOf(spec, id);
  return p ? [...(spec.elements[p]!.children ?? [])] : [id];
}

/** An element can be dragged when it has a box: it then moves freely on the canvas. */
export const canMove = (spec: Spec, id: string) => hasBox(spec, id);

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

/* ---------------- free canvas: boxes (x, y, w, h) ---------------- */
export type { Box };

/** An element moves and resizes freely when it has a full box. */
export const hasBox = (spec: Spec, id: string) => id !== spec.root && !!boxOf(spec, id);

/** The grid step from the first enabled "grid" placement rule for this element; 8 when none applies. */
export function gridStep(spec: Spec, rules: Rule[], id: string): number {
  const el = spec.elements[id];
  for (const r of rules) if (el && r.enabled !== false && r.type === "placement" && r.check === "grid" && matches(el, r.match)) return r.step ?? 8;
  return 8;
}

export const snap = (v: number, step: number) => Math.round(v / step) * step;

/** Smallest box a resize can make. */
export const MIN_BOX = 24;

export function setBox(spec: Spec, id: string, box: Partial<Box>): Spec {
  const next = structuredClone(spec);
  const el = next.elements[id];
  if (el) el.props = { ...el.props, ...box };
  return next;
}

/** Top-level boxes inside the screen's width, top to bottom: the column that "move up" and spacing work on. */
export function column(spec: Spec): string[] {
  const w = Number(spec.elements[spec.root]?.props?.w ?? Infinity);
  return (spec.elements[spec.root]?.children ?? [])
    .filter(id => { const b = boxOf(spec, id); return b && b.x < w && b.x + b.w > 0; })
    .sort((a, b) => boxOf(spec, a)!.y - boxOf(spec, b)!.y);
}

/** Swap a box with its neighbour in the column, keeping the gap between them. dir -1 is up. */
export function swapInColumn(spec: Spec, id: string, dir: -1 | 1): Spec | null {
  const col = column(spec), i = col.indexOf(id), j = i + dir;
  if (i < 0 || j < 0 || j >= col.length) return null;
  const [top, bottom] = dir < 0 ? [col[j]!, id] : [id, col[j]!];
  const a = boxOf(spec, top)!, b = boxOf(spec, bottom)!;
  const gap = b.y - (a.y + a.h);
  let next = setBox(spec, bottom, { y: a.y });
  next = setBox(next, top, { y: a.y + b.h + gap });
  return next;
}

/** Re-space the column with an even vertical gap, keeping the first box where it is. Boxes pinned to the bottom edge (a nav bar) stay put. */
export function respace(spec: Spec, gap: number): Spec {
  const col = column(spec), h = Number(spec.elements[spec.root]?.props?.h ?? Infinity);
  let next = spec, y: number | null = null;
  for (const id of col) {
    const b = boxOf(next, id)!;
    if (b.y + b.h >= h) continue;
    if (y === null) { y = b.y + b.h; continue; }
    next = setBox(next, id, { y: y + gap });
    y = y + gap + b.h;
  }
  return next;
}

/** The most common vertical gap in the column (ignoring a bottom-pinned box). */
export function columnGap(spec: Spec): number | null {
  const col = column(spec), h = Number(spec.elements[spec.root]?.props?.h ?? Infinity);
  const gaps: number[] = [];
  for (let i = 1; i < col.length; i++) {
    const a = boxOf(spec, col[i - 1]!)!, b = boxOf(spec, col[i]!)!;
    if (b.y + b.h >= h) continue;
    gaps.push(b.y - (a.y + a.h));
  }
  if (!gaps.length) return null;
  const counts = new Map<number, number>();
  for (const g of gaps) counts.set(g, (counts.get(g) ?? 0) + 1);
  return [...counts.entries()].sort((x, y) => y[1] - x[1] || x[0] - y[0])[0]![0];
}
