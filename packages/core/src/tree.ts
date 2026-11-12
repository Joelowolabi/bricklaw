import type { Catalog, Element, Match, Primitive, Spec } from "./types.js";

export interface Tree {
  /** Element ids reachable from the root, in document (depth-first) order. */
  order: string[];
  parent: Map<string, string | null>;
  /** Structural problems; a spec with any of these can never be applied. */
  problems: string[];
}

/** Walk the spec from its root. Detects a missing root, unknown children,
    cycles and elements that appear under two parents. */
export function walk(spec: Spec): Tree {
  const order: string[] = [];
  const parent = new Map<string, string | null>();
  const problems: string[] = [];
  if (!spec || typeof spec !== "object" || !spec.elements || typeof spec.elements !== "object") {
    return { order, parent, problems: ["The spec has no elements object."] };
  }
  if (!(spec.root in spec.elements)) {
    return { order, parent, problems: [`The root "${spec.root}" is not one of the elements.`] };
  }
  const onPath = new Set<string>();
  const visit = (id: string, from: string | null) => {
    if (onPath.has(id)) { problems.push(`#${id} contains itself (a cycle through #${from}).`); return; }
    if (parent.has(id)) { problems.push(`#${id} appears under both #${parent.get(id)} and #${from}.`); return; }
    const el = spec.elements[id];
    if (!el) { problems.push(`#${from} lists a child #${id} that does not exist.`); return; }
    parent.set(id, from);
    order.push(id);
    onPath.add(id);
    for (const c of el.children ?? []) visit(c, id);
    onPath.delete(id);
  };
  visit(spec.root, null);
  return { order, parent, problems };
}

export function matches(el: Element, m: Match): boolean {
  if (m.type !== undefined) {
    const types = Array.isArray(m.type) ? m.type : [m.type];
    if (!types.includes(el.type)) return false;
  }
  if (m.props) {
    for (const [k, v] of Object.entries(m.props)) {
      if ((el.props?.[k] ?? null) !== v) return false;
    }
  }
  return true;
}

export function isAncestor(tree: Tree, ancestor: string, id: string): boolean {
  let p = tree.parent.get(id) ?? null;
  while (p !== null) { if (p === ancestor) return true; p = tree.parent.get(p) ?? null; }
  return false;
}

/** Human description of a match, e.g. "primary button" or "dish card". */
export function describe(m: Match, catalog?: Catalog, plural = false): string {
  const types = m.type === undefined ? [] : Array.isArray(m.type) ? m.type : [m.type];
  const nouns = types.map(t => catalog?.components[t]?.label ?? splitWords(t));
  const each = plural ? nouns.map(pluralise) : nouns;
  const noun = each.length ? each.join(" or ") : plural ? "elements" : "element";
  const adjectives = Object.entries(m.props ?? {}).map(([k, v]) => k === "variant" ? String(v) : `${splitWords(k)} ${v}`);
  return [...adjectives, noun].join(" ");
}

export const splitWords = (s: string) => s.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/[-_]/g, " ").toLowerCase();
export const pluralise = (s: string) => (/(s|x|ch|sh)$/.test(s) ? s + "es" : s + "s");
export const count = (n: number, noun: string) => `${n} ${n === 1 ? noun : pluralise(noun)}`;
export const fmt = (v: unknown) => (typeof v === "string" ? `"${v}"` : String(v));
export const list = (vs: Primitive[]) => vs.map(v => (typeof v === "string" ? v : String(v))).join(", ");
