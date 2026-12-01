/* A suggestion is a patch on the current layout, not a free-form spec:
   move or resize boxes on the free canvas, reorder children inside a
   container, choose variants, set gaps, hide elements. Merging is deterministic. Anything that refers to an unknown
   element or variant is ignored and reported; validity is still decided by
   core's validate(), never here. */
import type { Catalog, Spec } from "@bricklaw/core";
import { parentOf } from "./edit.js";

export interface LayoutPatch {
  summary: string;
  boxes: { id: string; x: number; y: number; w: number; h: number }[];
  containers: { id: string; children: string[] }[];
  variants: { id: string; variant: string }[];
  gaps: { id: string; gap: number }[];
  removed: string[];
}

/** JSON schema for structured output. Every object is closed and every field required. */
export const PATCH_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["summary", "boxes", "containers", "variants", "gaps", "removed"],
  properties: {
    summary: { type: "string", description: "One plain sentence saying what the layout change does." },
    boxes: { type: "array", items: { type: "object", additionalProperties: false, required: ["id", "x", "y", "w", "h"], properties: { id: { type: "string" }, x: { type: "integer" }, y: { type: "integer" }, w: { type: "integer" }, h: { type: "integer" } } } },
    containers: { type: "array", items: { type: "object", additionalProperties: false, required: ["id", "children"], properties: { id: { type: "string" }, children: { type: "array", items: { type: "string" } } } } },
    variants: { type: "array", items: { type: "object", additionalProperties: false, required: ["id", "variant"], properties: { id: { type: "string" }, variant: { type: "string" } } } },
    gaps: { type: "array", items: { type: "object", additionalProperties: false, required: ["id", "gap"], properties: { id: { type: "string" }, gap: { type: "integer" } } } },
    removed: { type: "array", items: { type: "string" } },
  },
} as const;

export function applyPatch(base: Spec, catalog: Catalog, patch: LayoutPatch): { spec: Spec; ignored: string[] } {
  const spec: Spec = structuredClone(base);
  const ignored: string[] = [];
  const has = (id: string) => Object.prototype.hasOwnProperty.call(spec.elements, id);

  for (const b of patch.boxes ?? []) {
    const el = has(b.id) ? spec.elements[b.id]! : null;
    const vals = [b.x, b.y, b.w, b.h];
    const placed = el && ["x", "y", "w", "h"].every(k => typeof el.props?.[k] === "number");
    if (!el || !placed || b.id === spec.root) { ignored.push(`#${b.id} has no position to change`); continue; }
    if (!vals.every(v => Number.isInteger(v) && Math.abs(v) <= 4000) || b.w < 8 || b.h < 8) { ignored.push(`#${b.id} cannot take that box`); continue; }
    el.props = { ...el.props, x: b.x, y: b.y, w: b.w, h: b.h };
  }
  for (const c of patch.containers ?? []) {
    const el = has(c.id) ? spec.elements[c.id]! : null;
    if (!el?.children?.length) { ignored.push(`#${c.id} is not a container`); continue; }
    const original = el.children;
    const wanted = [...new Set(c.children)].filter(id => { const ok = original.includes(id); if (!ok) ignored.push(`#${id} is not inside #${c.id}`); return ok; });
    el.children = [...wanted, ...original.filter(id => !wanted.includes(id))];   // anything omitted keeps its order at the end
  }
  for (const v of patch.variants ?? []) {
    const el = has(v.id) ? spec.elements[v.id]! : null;
    const variants = el ? catalog.components[el.type]?.variants : undefined;
    if (!el || !variants || !(v.variant in variants)) { ignored.push(`#${v.id} has no variant "${v.variant}"`); continue; }
    el.props = { ...el.props, variant: v.variant };
  }
  for (const g of patch.gaps ?? []) {
    const el = has(g.id) ? spec.elements[g.id]! : null;
    if (!el || typeof el.props?.gap !== "number" || !Number.isInteger(g.gap) || g.gap < 0 || g.gap > 96) { ignored.push(`#${g.id} cannot take gap ${g.gap}`); continue; }
    el.props = { ...el.props, gap: g.gap };
  }
  for (const id of patch.removed ?? []) {
    const p = has(id) ? parentOf(spec, id) : null;
    if (!p) { ignored.push(`#${id} cannot be hidden`); continue; }
    spec.elements[p]!.children = spec.elements[p]!.children!.filter(c => c !== id);
  }
  return { spec, ignored };
}
