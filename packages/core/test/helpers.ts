import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { Context, Project, Spec } from "../src/index.js";

export const FIXTURE = fileURLToPath(new URL("../fixtures/mama-titi.json", import.meta.url));
export const loadSample = (): Project => JSON.parse(readFileSync(FIXTURE, "utf8"));
export const ctx = (over: Partial<Context> = {}): Context => ({ audience: "regular", network: "fast", ...over });

/** Build a spec from a compact list: [id, type, props?, children?]. The first entry is the root. */
export function spec(...els: [string, string, Record<string, unknown>?, string[]?][]): Spec {
  const elements: Spec["elements"] = {};
  for (const [id, type, props = {}, children = []] of els) elements[id] = { type, props, children };
  return { root: els[0]![0], elements };
}

/** Small seeded PRNG (mulberry32) so property tests are reproducible. */
export function rng(seed: number) {
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
