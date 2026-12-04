/* ==========================================================================
   Shareable layouts: the layout, rules and context, compressed into the link's
   #fragment. No server, nothing stored; the fragment never reaches a server.
   An opened link is untrusted input: it is size-capped, then checked with the
   same project checks core uses for files, and only components the sample's
   catalog knows are accepted.
   ========================================================================== */
import { checkContext, checkRules, checkSpec, type Catalog, type Context, type Rule, type Spec } from "@bricklaw/core";

export interface SharedState { spec: Spec; rules: Rule[]; context: Context }

export const SHARE_PREFIX = "#s=";
const MAX_CODE = 24_000;        // characters in the link
const MAX_JSON = 256_000;       // bytes once inflated

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream, limit = Infinity): Promise<Uint8Array> {
  const out = new Response(new Blob([bytes as Uint8Array<ArrayBuffer>]).stream().pipeThrough(stream)).body!.getReader();
  const parts: Uint8Array[] = [];
  let n = 0;
  for (;;) {
    const { done, value } = await out.read();
    if (done) break;
    n += value.length;
    if (n > limit) { await out.cancel(); throw new Error("too large"); }
    parts.push(value);
  }
  const all = new Uint8Array(n);
  let o = 0;
  for (const p of parts) { all.set(p, o); o += p.length; }
  return all;
}

const toB64url = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fromB64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));

export async function encodeState(state: SharedState): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify({ v: 1, spec: state.spec, rules: state.rules, context: state.context }));
  return toB64url(await pipe(json, new CompressionStream("deflate-raw")));
}

/** Decode and check a shared state. Throws with a plain reason when the link cannot be used. */
export async function decodeState(code: string, catalog: Catalog): Promise<SharedState> {
  if (!code || code.length > MAX_CODE || !/^[A-Za-z0-9_-]+$/.test(code)) throw new Error("The link is damaged or too long.");
  let data: unknown;
  try {
    const json = await pipe(fromB64url(code), new DecompressionStream("deflate-raw"), MAX_JSON);
    data = JSON.parse(new TextDecoder().decode(json));
  } catch { throw new Error("The link is damaged or too long."); }
  const d = data as Partial<SharedState> & { v?: number };
  if (!d || typeof d !== "object" || d.v !== 1) throw new Error("This link was made by a different version.");
  const issues = [...checkSpec(d.spec), ...checkRules(d.rules), ...checkContext(d.context)];
  if (issues.length) throw new Error(`The layout in the link is not valid: ${issues[0]!.message}`);
  const unknown = Object.values(d.spec!.elements).map(e => e.type).filter(t => !(t in catalog.components));
  if (unknown.length) throw new Error(`The link uses a component this sample does not have: ${unknown[0]}.`);
  return { spec: d.spec!, rules: d.rules!, context: d.context! };
}
