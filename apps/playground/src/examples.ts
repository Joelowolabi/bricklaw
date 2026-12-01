/* Prepared examples: patches built in code, so the playground still shows the
   suggest-then-validate path without an AI key. They go through exactly the
   same validation as model output. */
import { boxOf, type Spec } from "@bricklaw/core";
import { column, columnGap, respace, swapInColumn } from "./edit";
import type { LayoutPatch } from "./patch";

export interface PreparedExample { id: string; label: string; intent: string; build: (spec: Spec) => LayoutPatch }

const empty = (summary: string): LayoutPatch => ({ summary, boxes: [], containers: [], variants: [], gaps: [], removed: [] });
const ofType = (spec: Spec, type: string) => Object.entries(spec.elements).filter(([, e]) => e.type === type).map(([id]) => id);

/** Every box that differs between two specs, as patch entries. */
function boxesChanged(from: Spec, to: Spec): LayoutPatch["boxes"] {
  const out: LayoutPatch["boxes"] = [];
  for (const id of Object.keys(to.elements)) {
    const a = boxOf(from, id), b = boxOf(to, id);
    if (b && (!a || a.x !== b.x || a.y !== b.y || a.w !== b.w || a.h !== b.h)) out.push({ id, ...b });
  }
  return out;
}

export const EXAMPLES: PreparedExample[] = [
  {
    id: "chart-first", label: "Chart first", intent: "Lead with this month's spending",
    build: spec => {
      const p = empty("The spending chart moves up to sit right under the header, so this month's spending is the first thing you see.");
      const chart = ofType(spec, "SpendingChart")[0];
      if (!chart) return p;
      let next: Spec = spec;
      for (let i = column(spec).indexOf(chart); i > 1; i--) { const n = swapInColumn(next, chart, -1); if (!n) break; next = n; }
      p.boxes = boxesChanged(spec, next);
      return p;
    },
  },
  {
    id: "calmer", label: "Calmer for first-timers", intent: "Make the home screen calmer for first-time users",
    build: spec => {
      const p = empty("The insight card is hidden, the cards below it move up, and the header, balance and activity use their simple versions, so a new user sees less at once.");
      for (const t of ["Header", "BalanceCard", "Transactions"]) for (const id of ofType(spec, t)) p.variants.push({ id, variant: "simple" });
      const hidden = ofType(spec, "Insight");
      p.removed.push(...hidden);
      const without: Spec = structuredClone(spec);
      const root = without.elements[without.root]!;
      root.children = (root.children ?? []).filter(id => !hidden.includes(id));
      p.boxes = boxesChanged(spec, respace(without, columnGap(spec) ?? 16));
      return p;
    },
  },
  {
    id: "tighter", label: "Tighter spacing", intent: "Tighten the spacing so more fits on screen",
    build: spec => {
      const p = empty("Cards sit 8 px apart instead of 16, so more fits above the nav bar.");
      p.boxes = boxesChanged(spec, respace(spec, 8));
      for (const id of ofType(spec, "QuickActions")) p.gaps.push({ id, gap: 8 });
      return p;
    },
  },
  {
    id: "squeeze", label: "Squeeze to 6 px", intent: "Squeeze everything closer together",
    build: spec => {
      // Deliberately off the 8 px grid, to show a suggestion being rejected.
      const p = empty("Cards sit 6 px apart.");
      p.boxes = boxesChanged(spec, respace(spec, 6));
      return p;
    },
  },
];
