import type { Catalog, Context, Element, Match, Project, Rule, Spec } from "./types.js";

/** An input problem with a location a person can find: a line and column for
    broken JSON, or a path such as `rules[2].max` for a wrong value. */
export class BricklawInputError extends Error {
  constructor(message: string, readonly file: string, readonly location: string) {
    super(`${file}: ${location}: ${message}`);
    this.name = "BricklawInputError";
  }
}

export const LIMITS = { countMax: 99, rules: 200, values: 64, elements: 2000 } as const;
const AUDIENCES = ["novice", "regular", "expert"] as const;
const NETWORKS = ["fast", "slow", "offline"] as const;
const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;

/** Parse and check a project file. Data only: nothing in it is executed (TR-S1). */
export function parseProject(text: string, file = "project.json"): Project {
  let raw: unknown;
  try { raw = JSON.parse(text); }
  catch (e) { throw new BricklawInputError(cleanJsonMessage(e), file, jsonLocation(text, e)); }
  const issues = checkProject(raw);
  if (issues.length) throw new BricklawInputError(issues[0]!.message, file, issues[0]!.path);
  return raw as Project;
}

export interface Issue { path: string; message: string }

export function checkProject(raw: unknown): Issue[] {
  const out: Issue[] = [];
  if (!isObj(raw)) return [{ path: "(root)", message: "A project must be a JSON object." }];
  if (raw.schemaVersion !== 1) out.push({ path: "schemaVersion", message: `Unsupported schema version ${JSON.stringify(raw.schemaVersion)}. This version reads 1.` });
  out.push(...checkCatalog(raw.catalog, "catalog"));
  out.push(...checkContext(raw.context, "context"));
  out.push(...checkSpec(raw.spec, "spec"));
  out.push(...checkRules(raw.rules, "rules"));
  return out;
}

export function checkRules(rules: unknown, path = "rules"): Issue[] {
  if (!Array.isArray(rules)) return [{ path, message: "Rules must be a list." }];
  if (rules.length > LIMITS.rules) return [{ path, message: `At most ${LIMITS.rules} rules.` }];
  const out: Issue[] = [], seen = new Set<string>();
  rules.forEach((r, i) => {
    const p = `${path}[${i}]`;
    out.push(...checkRule(r, p));
    if (isObj(r) && typeof r.id === "string") {
      if (seen.has(r.id)) out.push({ path: `${p}.id`, message: `Rule id "${r.id}" is used twice.` });
      seen.add(r.id);
    }
  });
  return out;
}

/** Check one rule's parameters. Messages state the accepted range (PR-04). */
export function checkRule(r: unknown, p = "rule"): Issue[] {
  if (!isObj(r)) return [{ path: p, message: "A rule must be an object." }];
  const out: Issue[] = [];
  const bad = (k: string, message: string) => out.push({ path: `${p}.${k}`, message });
  if (typeof r.id !== "string" || !ID.test(r.id)) bad("id", "Use 1 to 64 letters, digits, hyphens or underscores.");
  if (r.name !== undefined && typeof r.name !== "string") bad("name", "Must be text.");
  if (r.enabled !== undefined && typeof r.enabled !== "boolean") bad("enabled", "Must be true or false.");
  const int = (k: string) => {
    const v = r[k];
    if (v !== undefined && !(Number.isInteger(v) && (v as number) >= 0 && (v as number) <= LIMITS.countMax)) bad(k, `Enter a whole number from 0 to ${LIMITS.countMax}.`);
  };
  switch (r.type) {
    case "count-limit":
      out.push(...checkMatch(r.match, `${p}.match`));
      if (r.scope !== undefined) out.push(...checkMatch(r.scope, `${p}.scope`));
      int("max"); int("min");
      if (r.max === undefined && r.min === undefined) bad("max", "Set a maximum, a minimum, or both.");
      if (typeof r.min === "number" && typeof r.max === "number" && r.min > r.max) bad("min", `The minimum (${r.min}) is above the maximum (${r.max}).`);
      break;
    case "required-part":
      out.push(...checkMatch(r.match, `${p}.match`));
      if ((r.prop === undefined) === (r.childType === undefined)) bad("prop", "Set either prop or childType, not both.");
      if (r.prop !== undefined && (typeof r.prop !== "string" || !r.prop)) bad("prop", "Must be a property name.");
      if (r.childType !== undefined && (typeof r.childType !== "string" || !r.childType)) bad("childType", "Must be a component type.");
      break;
    case "allowed-values":
      out.push(...checkMatch(r.match, `${p}.match`));
      if (typeof r.prop !== "string" || !r.prop) bad("prop", "Must be a property name.");
      if (r.values !== undefined) {
        if (!Array.isArray(r.values) || !r.values.length || r.values.length > LIMITS.values || !r.values.every(isPrimitive))
          bad("values", `Use a list of 1 to ${LIMITS.values} plain values.`);
      }
      for (const k of ["min", "max"]) if (r[k] !== undefined && typeof r[k] !== "number") bad(k, "Must be a number.");
      if (r.values === undefined && r.min === undefined && r.max === undefined) bad("values", "Set a list of values, or a min and max.");
      if (typeof r.min === "number" && typeof r.max === "number" && r.min > r.max) bad("min", `The minimum (${r.min}) is above the maximum (${r.max}).`);
      break;
    case "context-condition":
      out.push(...checkMatch(r.match, `${p}.match`));
      if (!isObj(r.when) || (r.when.audience === undefined && r.when.network === undefined)) bad("when", "Set an audience, a network, or both.");
      else {
        if (r.when.audience !== undefined && !AUDIENCES.includes(r.when.audience as never)) bad("when.audience", `Use one of: ${AUDIENCES.join(", ")}.`);
        if (r.when.network !== undefined && !NETWORKS.includes(r.when.network as never)) bad("when.network", `Use one of: ${NETWORKS.join(", ")}.`);
      }
      if (r.effect !== "forbid" && r.effect !== "require") bad("effect", 'Use "forbid" or "require".');
      break;
    case "ordering":
      out.push(...checkMatch(r.first, `${p}.first`), ...checkMatch(r.then, `${p}.then`));
      if (r.relation !== undefined && r.relation !== "before" && r.relation !== "inside") bad("relation", 'Use "before" or "inside".');
      break;
    case "placement":
      out.push(...checkMatch(r.match, `${p}.match`));
      if (!["grid", "inside", "no-overlap", "above"].includes(r.check as string)) bad("check", 'Use "grid", "inside", "no-overlap" or "above".');
      if (r.step !== undefined && !(Number.isInteger(r.step) && (r.step as number) >= 1 && (r.step as number) <= 64)) bad("step", "Enter a whole number from 1 to 64.");
      if (r.check === "above") { if (r.other === undefined) bad("other", "Set the elements that must sit below."); else out.push(...checkMatch(r.other, `${p}.other`)); }
      else if (r.other !== undefined) out.push(...checkMatch(r.other, `${p}.other`));
      break;
    default:
      bad("type", "Use one of: count-limit, required-part, allowed-values, context-condition, ordering, placement.");
  }
  return out;
}

function checkMatch(m: unknown, p: string): Issue[] {
  if (!isObj(m)) return [{ path: p, message: "Must be an object with type and/or props." }];
  const out: Issue[] = [];
  if (m.type === undefined && m.props === undefined) out.push({ path: p, message: "Set a type, props, or both." });
  if (m.type !== undefined && !(typeof m.type === "string" || (Array.isArray(m.type) && m.type.length && m.type.every(t => typeof t === "string"))))
    out.push({ path: `${p}.type`, message: "Must be a component type or a list of them." });
  if (m.props !== undefined) {
    if (!isObj(m.props)) out.push({ path: `${p}.props`, message: "Must be an object." });
    else for (const [k, v] of Object.entries(m.props)) {
      if (FORBIDDEN_KEYS.has(k)) out.push({ path: `${p}.props`, message: `"${k}" is not allowed as a key.` });
      else if (!isPrimitive(v)) out.push({ path: `${p}.props.${k}`, message: "Must be a plain value." });
    }
  }
  return out;
}

export function checkSpec(s: unknown, p = "spec"): Issue[] {
  if (!isObj(s)) return [{ path: p, message: "A spec must be an object with root and elements." }];
  const out: Issue[] = [];
  if (typeof s.root !== "string") out.push({ path: `${p}.root`, message: "Must be the id of an element." });
  if (!isObj(s.elements)) return [...out, { path: `${p}.elements`, message: "Must be an object of elements." }];
  const ids = Object.keys(s.elements);
  if (ids.length > LIMITS.elements) out.push({ path: `${p}.elements`, message: `At most ${LIMITS.elements} elements.` });
  for (const id of ids) {
    const ep = `${p}.elements.${id}`;
    if (FORBIDDEN_KEYS.has(id)) { out.push({ path: ep, message: `"${id}" is not allowed as an element id.` }); continue; }
    const el = s.elements[id];
    if (!isObj(el)) { out.push({ path: ep, message: "An element must be an object." }); continue; }
    if (typeof el.type !== "string" || !el.type) out.push({ path: `${ep}.type`, message: "Must be a component type." });
    if (el.props !== undefined && !isObj(el.props)) out.push({ path: `${ep}.props`, message: "Must be an object." });
    if (isObj(el.props)) for (const k of Object.keys(el.props)) if (FORBIDDEN_KEYS.has(k)) out.push({ path: `${ep}.props`, message: `"${k}" is not allowed as a key.` });
    if (el.children !== undefined && !(Array.isArray(el.children) && el.children.every(c => typeof c === "string")))
      out.push({ path: `${ep}.children`, message: "Must be a list of element ids." });
  }
  return out;
}

function checkCatalog(c: unknown, p: string): Issue[] {
  if (!isObj(c) || !isObj(c.components)) return [{ path: `${p}.components`, message: "Must be an object of component definitions." }];
  const out: Issue[] = [];
  for (const [name, def] of Object.entries(c.components)) {
    const dp = `${p}.components.${name}`;
    if (FORBIDDEN_KEYS.has(name)) { out.push({ path: dp, message: `"${name}" is not allowed as a component name.` }); continue; }
    if (!isObj(def)) { out.push({ path: dp, message: "Must be an object." }); continue; }
    if (def.label !== undefined && typeof def.label !== "string") out.push({ path: `${dp}.label`, message: "Must be text." });
    if (def.variants !== undefined) {
      if (!isObj(def.variants)) { out.push({ path: `${dp}.variants`, message: "Must be an object." }); continue; }
      for (const [v, tags] of Object.entries(def.variants)) {
        const vp = `${dp}.variants.${v}`;
        if (!isObj(tags)) { out.push({ path: vp, message: "Must be an object." }); continue; }
        if (tags.weight !== undefined && tags.weight !== "light" && tags.weight !== "heavy") out.push({ path: `${vp}.weight`, message: 'Use "light" or "heavy".' });
        if (tags.detail !== undefined && tags.detail !== "simple" && tags.detail !== "detailed") out.push({ path: `${vp}.detail`, message: 'Use "simple" or "detailed".' });
        if (tags.kb !== undefined && !(typeof tags.kb === "number" && tags.kb >= 0)) out.push({ path: `${vp}.kb`, message: "Must be a number of kilobytes, 0 or more." });
      }
    }
  }
  return out;
}

export function checkContext(c: unknown, p = "context"): Issue[] {
  if (!isObj(c)) return [{ path: p, message: "Must be an object with audience and network." }];
  const out: Issue[] = [];
  if (!AUDIENCES.includes(c.audience as never)) out.push({ path: `${p}.audience`, message: `Use one of: ${AUDIENCES.join(", ")}.` });
  if (!NETWORKS.includes(c.network as never)) out.push({ path: `${p}.network`, message: `Use one of: ${NETWORKS.join(", ")}.` });
  return out;
}

/* ---------- helpers ---------- */

function isObj(v: unknown): v is Record<string, any> { return typeof v === "object" && v !== null && !Array.isArray(v); }
function isPrimitive(v: unknown): boolean { return v === null || ["string", "number", "boolean"].includes(typeof v); }

function cleanJsonMessage(e: unknown): string {
  const m = e instanceof Error ? e.message : String(e);
  return "Invalid JSON: " + m.replace(/, (\.\.\.|")[\s\S]*is not valid JSON$/, "").replace(/\s*in JSON at position \d+.*$/s, "").replace(/\s*\(line \d+ column \d+\)/, "");
}

/** Where the first JSON syntax error is, as "line L, column C". Node does not
    always report a position, so this scans the text itself. */
function jsonLocation(text: string, e: unknown): string {
  const m = e instanceof Error ? e.message : "";
  const lc = m.match(/line (\d+) column (\d+)/);
  if (lc) return `line ${lc[1]}, column ${lc[2]}`;
  if (!text.trim()) return "line 1, column 1 (file is empty)";
  const at = firstJsonError(text);
  const lines = text.slice(0, at).split("\n");
  return `line ${lines.length}, column ${lines[lines.length - 1]!.length + 1}`;
}

/** Minimal JSON scanner: returns the index of the first character that breaks the grammar. */
export function firstJsonError(t: string): number {
  let i = 0;
  const ws = () => { while (i < t.length && " \t\r\n".includes(t[i]!)) i++; };
  const fail = (): never => { throw i; };
  const lit = (w: string) => { if (t.startsWith(w, i)) i += w.length; else fail(); };
  const str = () => {
    i++;
    while (i < t.length && t[i] !== '"') { if (t[i] === "\\") i++; else if (t.charCodeAt(i) < 32) fail(); i++; }
    if (i >= t.length) fail(); i++;
  };
  const num = () => { const m = /^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?/.exec(t.slice(i)); if (!m) fail(); i += m![0].length; };
  const val = (): void => {
    ws(); const c = t[i];
    if (c === "{") {
      i++; ws(); if (t[i] === "}") { i++; return; }
      for (;;) { ws(); if (t[i] !== '"') fail(); str(); ws(); if (t[i] !== ":") fail(); i++; val(); ws(); if (t[i] === ",") { i++; continue; } if (t[i] === "}") { i++; return; } fail(); }
    }
    if (c === "[") {
      i++; ws(); if (t[i] === "]") { i++; return; }
      for (;;) { val(); ws(); if (t[i] === ",") { i++; continue; } if (t[i] === "]") { i++; return; } fail(); }
    }
    if (c === '"') return str();
    if (c === "t") return lit("true"); if (c === "f") return lit("false"); if (c === "n") return lit("null");
    if (c === "-" || (c !== undefined && c >= "0" && c <= "9")) return num();
    fail();
  };
  try { val(); ws(); return i < t.length ? i : t.length; } catch (pos) { return Math.min(pos as number, t.length); }
}

export type { Catalog, Context, Element, Match, Rule, Spec };
