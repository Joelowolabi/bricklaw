/* Pure layout edits for manual and gesture editing. Each returns a new spec;
   nothing here decides validity. The session validates and applies. */
import type { Spec } from "@bricklaw/core";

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
