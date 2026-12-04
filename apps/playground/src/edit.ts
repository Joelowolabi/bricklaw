/* Pure layout edits for manual and gesture editing. Each returns a new spec;
   nothing here decides validity. The session validates and applies. */
import { boxOf, matches, type Box, type Rule, type Spec } from "@bricklaw/core";

export type EditKind = "move" | "resize" | "add" | "remove";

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

/* ---------------- alignment guides ---------------- */

export interface Guide { axis: "x" | "y"; at: number; from: number; to: number }

/** Snap a moving box to the edges of other boxes and to the screen's edges and 16 px margins,
    when one is within `threshold` px. Axes that find nothing come back unsnapped (null). */
export function alignSnap(spec: Spec, id: string, b: Box, threshold: number): { x: number | null; y: number | null; guides: Guide[] } {
  const root = spec.elements[spec.root]?.props ?? {};
  const W = Number(root.w ?? 0), H = Number(root.h ?? 0);
  const others = (spec.elements[spec.root]?.children ?? []).filter(o => o !== id).map(o => boxOf(spec, o)).filter((o): o is Box => !!o);
  type C = { v: number; from: number; to: number };
  const xs: C[] = [0, 16, W - 16, W].map(v => ({ v, from: 0, to: H }));
  const ys: C[] = [0, 16, H - 16, H].map(v => ({ v, from: 0, to: W }));
  for (const o of others) {
    xs.push({ v: o.x, from: o.y, to: o.y + o.h }, { v: o.x + o.w, from: o.y, to: o.y + o.h });
    ys.push({ v: o.y, from: o.x, to: o.x + o.w }, { v: o.y + o.h, from: o.x, to: o.x + o.w });
  }
  const best = (edges: number[], cands: C[]) => {
    let hit: { d: number; shift: number; c: C } | null = null;
    for (const e of edges) for (const c of cands) {
      const d = Math.abs(c.v - e);
      if (d <= threshold && (!hit || d < hit.d)) hit = { d, shift: c.v - e, c };
    }
    return hit;
  };
  const hx = best([b.x, b.x + b.w], xs), hy = best([b.y, b.y + b.h], ys);
  const x = hx ? b.x + hx.shift : null, y = hy ? b.y + hy.shift : null;
  const guides: Guide[] = [];
  const ny = y ?? b.y, nx = x ?? b.x;
  if (hx) guides.push({ axis: "x", at: hx.c.v, from: Math.min(hx.c.from, ny), to: Math.max(hx.c.to, ny + b.h) });
  if (hy) guides.push({ axis: "y", at: hy.c.v, from: Math.min(hy.c.from, nx), to: Math.max(hy.c.to, nx + b.w) });
  return { x, y, guides };
}

/* ---------------- add and remove cards ---------------- */

export interface CardTemplate { type: string; label: string; props: Record<string, unknown>; children?: { type: string; props: Record<string, unknown> }[] }

/** Cards the tray can add. A second actions row brings a second primary button, which the rules refuse. */
export const CARD_TEMPLATES: CardTemplate[] = [
  { type: "SavingsGoal", label: "Savings goal", props: { w: 328, h: 88, title: "Holiday fund", saved: 1240, goal: 2000, radius: 16 } },
  { type: "Promo", label: "Promo banner", props: { w: 328, h: 72, title: "2% back on groceries", radius: 16, variant: "media" } },
  { type: "Insight", label: "Insight", props: { w: 328, h: 64, title: "Bills are due in 3 days", radius: 12, variant: "media" } },
  { type: "QuickActions", label: "Actions row", props: { w: 328, h: 72, gap: 12 }, children: [
    { type: "Button", props: { label: "Pay", variant: "primary", size: 48 } },
    { type: "Button", props: { label: "Split", variant: "secondary", size: 48 } },
  ] },
];

export function newId(spec: Spec, base: string): string {
  const stem = base.replace(/[A-Z]/g, (m, i) => (i ? "-" : "") + m.toLowerCase());
  let n = 2;
  while (spec.elements[`${stem}-${n}`]) n++;
  return `${stem}-${n}`;
}

/** The first free spot beside the screen, on the grid, that overlaps nothing. It sits below the
    screen's top card (a header) and above a bottom-pinned one (a nav bar), so order rules still pass;
    when that band beside the screen is full, the next column out is tried. */
export function freeSpot(spec: Spec, w: number, h: number): { x: number; y: number } {
  const W = Number(spec.elements[spec.root]?.props?.w ?? 360), H = Number(spec.elements[spec.root]?.props?.h ?? Infinity);
  const boxes = (spec.elements[spec.root]?.children ?? []).map(id => boxOf(spec, id)).filter((b): b is Box => !!b);
  const col = column(spec).map(id => boxOf(spec, id)!);
  const top = col.length > 1 ? col[1]!.y : 16;
  const pinned = col.filter(b => b.y + b.h >= H);
  const bottom = pinned.length ? Math.min(...pinned.map(b => b.y)) : top + 4000;
  for (let c = 0; c < 4; c++) {
    const x = W + 40 + c * (Math.max(w, 328) + 40);
    for (let y = top; y + h <= bottom; y += 8) {
      const hit = boxes.some(b => x < b.x + b.w && b.x < x + w && y < b.y + b.h + 16 && b.y < y + h + 16);
      if (!hit) return { x, y };
    }
  }
  return { x: W + 40, y: top };
}

/** Add a card from a template, parked beside the screen so it never covers anything. */
export function addCard(spec: Spec, t: CardTemplate): { spec: Spec; id: string } {
  const next = structuredClone(spec);
  const id = newId(next, t.type);
  const kids: string[] = [];
  for (const c of t.children ?? []) {
    const cid = newId(next, c.type);
    next.elements[cid] = { type: c.type, props: { ...c.props }, children: [] };
    kids.push(cid);
  }
  const { x, y } = freeSpot(spec, Number(t.props.w), Number(t.props.h));
  next.elements[id] = { type: t.type, props: { ...t.props, x, y }, children: kids };
  next.elements[next.root]!.children = [...(next.elements[next.root]!.children ?? []), id];
  return { spec: next, id };
}

/** Remove an element and everything inside it. The root is never removed. */
export function removeCard(spec: Spec, id: string): Spec {
  if (id === spec.root || !spec.elements[id]) return spec;
  const next = structuredClone(spec);
  const drop = (x: string) => { for (const c of next.elements[x]?.children ?? []) drop(c); delete next.elements[x]; };
  for (const el of Object.values(next.elements)) if (el.children?.includes(id)) el.children = el.children.filter(c => c !== id);
  drop(id);
  return next;
}

/* ---------------- duplicate and multi-selection ---------------- */

/** Copy a card and everything inside it, with new ids, parked beside the screen. */
export function duplicateCard(spec: Spec, id: string): { spec: Spec; id: string } | null {
  const src = spec.elements[id];
  const b = boxOf(spec, id);
  if (!src || !b || id === spec.root) return null;
  const next = structuredClone(spec);
  const copy = (x: string): string => {
    const el = spec.elements[x]!;
    const nid = newId(next, el.type);
    next.elements[nid] = { type: el.type, props: { ...el.props }, children: [] };
    next.elements[nid]!.children = (el.children ?? []).map(copy);
    return nid;
  };
  const nid = copy(id);
  const at = freeSpot(spec, b.w, b.h);
  next.elements[nid]!.props = { ...next.elements[nid]!.props, ...at };
  next.elements[next.root]!.children = [...(next.elements[next.root]!.children ?? []), nid];
  return { spec: next, id: nid };
}

/** Move several boxes by the same amount. */
export function moveBoxes(spec: Spec, ids: string[], dx: number, dy: number): Spec {
  let next = spec;
  for (const id of ids) { const b = boxOf(next, id); if (b) next = setBox(next, id, { x: b.x + dx, y: b.y + dy }); }
  return next;
}

export function removeCards(spec: Spec, ids: string[]): Spec {
  return ids.reduce((s, id) => removeCard(s, id), spec);
}
