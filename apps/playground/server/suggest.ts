/* ==========================================================================
   `suggest` function (TRD §4.1). Platform-neutral: takes a web Request and
   returns a web Response, so it can run on any serverless host and in the
   Vite dev server. It asks Claude for a layout patch; it never decides
   validity, which is the client's job.

   Never logged or stored: intent text, project content, API keys.
   ========================================================================== */
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { checkContext, checkRules, checkSpec, describe, walk, type Catalog, type Context, type Rule, type Spec } from "@bricklaw/core";
import { PATCH_SCHEMA, type LayoutPatch } from "../src/patch.js";

export const LIMITS = { bodyBytes: 96_000, intentChars: 500, failing: 20, timeoutMs: 15_000 } as const;

export interface CapStore {
  /** Atomically increment and return the new count for a key that expires at the end of the UTC day. */
  incr(key: string): Promise<number>;
}

/** In-memory counters: fine for dev and a single instance. Use a shared key-value store in production. */
export class MemoryCapStore implements CapStore {
  private m = new Map<string, number>();
  async incr(key: string) { const n = (this.m.get(key) ?? 0) + 1; this.m.set(key, n); return n; }
}

export interface SuggestEnv {
  apiKey?: string;                      // server key for the capped public path
  model?: string;                       // default claude-opus-5-5
  effort?: "low" | "medium" | "high";   // default low: suggestions must return within the timeout
  dailyCap: number;                     // all clients together
  perClientCap: number;
  allowedOrigins: string[];             // empty = allow any (dev only)
  store: CapStore;
  /** Test seam: create the model client. Defaults to the Anthropic SDK. */
  client?: (apiKey: string) => Pick<Anthropic, "beta">;
  now?: () => Date;
  /** Defaults to 15 s (TRD §4.1). */
  timeoutMs?: number;
}

const PatchZ = z.object({
  summary: z.string().max(400),
  boxes: z.array(z.object({ id: z.string(), x: z.number().int(), y: z.number().int(), w: z.number().int(), h: z.number().int() })).default([]),
  containers: z.array(z.object({ id: z.string(), children: z.array(z.string()) })),
  variants: z.array(z.object({ id: z.string(), variant: z.string() })),
  gaps: z.array(z.object({ id: z.string(), gap: z.number().int() })),
  removed: z.array(z.string()),
});

const BodyZ = z.object({
  requestId: z.string().min(1).max(64),
  intent: z.string().trim().min(1).max(LIMITS.intentChars),
  project: z.object({ catalog: z.unknown(), rules: z.unknown(), context: z.unknown(), spec: z.unknown() }),
  /** Present on the single automatic repair: the rules the previous proposal broke. */
  failing: z.array(z.object({ ruleName: z.string().max(120), reason: z.string().max(400) })).max(LIMITS.failing).optional(),
  previous: PatchZ.optional(),
});

export type SuggestError = "bad_input" | "forbidden" | "cap_reached" | "unavailable" | "timeout" | "provider_error" | "refused";
const fail = (status: number, error: SuggestError, extra: Record<string, unknown> = {}) =>
  Response.json({ error, ...extra }, { status, headers: { "cache-control": "no-store" } });

export async function handleSuggest(req: Request, env: SuggestEnv): Promise<Response> {
  if (req.method !== "POST") return fail(405, "bad_input", { field: "method" });
  const origin = req.headers.get("origin") ?? "";
  if (env.allowedOrigins.length && !env.allowedOrigins.includes(origin)) return fail(403, "forbidden");

  const text = await req.text();
  if (text.length > LIMITS.bodyBytes) return fail(413, "bad_input", { field: "body" });
  let body: z.infer<typeof BodyZ>;
  try { body = BodyZ.parse(JSON.parse(text)); }
  catch (e) { return fail(400, "bad_input", { field: e instanceof z.ZodError ? e.issues[0]?.path.join(".") || "body" : "body" }); }
  const p = body.project;
  const issue = checkSpec(p.spec)[0] ?? checkRules(p.rules)[0] ?? checkContext(p.context)[0];
  if (issue) return fail(400, "bad_input", { field: `project.${issue.path}` });

  // Own key: used for this request only, never stored, never logged, not counted against the shared cap.
  const ownKey = req.headers.get("x-user-api-key")?.trim() || "";
  const key = ownKey || env.apiKey || "";
  // No server key configured (the public demo): only requests that bring their own key are served.
  if (!key) return fail(503, "unavailable", { detail: "own_key_required" });
  if (!ownKey) {
    const day = (env.now?.() ?? new Date()).toISOString().slice(0, 10);
    const client = clientId(req);
    if ((await env.store.incr(`all:${day}`)) > env.dailyCap) return fail(429, "cap_reached", { scope: "global" });
    if ((await env.store.incr(`c:${client}:${day}`)) > env.perClientCap) return fail(429, "cap_reached", { scope: "client" });
  }

  const model = env.client ? env.client(key) : new Anthropic({ apiKey: key, maxRetries: 0, timeout: env.timeoutMs ?? LIMITS.timeoutMs });
  const signal = AbortSignal.timeout(env.timeoutMs ?? LIMITS.timeoutMs);
  try {
    const response = await model.beta.messages.create({
      model: env.model ?? "claude-opus-5-5",
      max_tokens: 4000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: env.effort ?? "low", format: { type: "json_schema", schema: PATCH_SCHEMA as unknown as Record<string, unknown> } },
      system: systemPrompt(p.catalog as Catalog, p.rules as Rule[], p.context as Context, p.spec as Spec),
      messages: [{ role: "user", content: userPrompt(body.intent, body.failing, body.previous) }],
    }, { signal });
    if (response.stop_reason === "refusal") return fail(422, "refused");
    if (response.stop_reason === "max_tokens") return fail(502, "provider_error", { detail: "incomplete" });
    const out = response.content.find(b => b.type === "text");
    if (!out || out.type !== "text") return fail(502, "provider_error", { detail: "empty" });
    const patch: LayoutPatch = PatchZ.parse(JSON.parse(out.text));
    return Response.json({ requestId: body.requestId, patch }, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    if (signal.aborted || (e instanceof Error && /abort|timed? ?out/i.test(e.name + e.message))) return fail(504, "timeout");
    if (e instanceof Anthropic.AuthenticationError) return fail(502, "provider_error", { detail: ownKey ? "own_key_rejected" : "server_key" });
    if (e instanceof Anthropic.RateLimitError) return fail(503, "unavailable", { detail: "rate_limited" });
    return fail(502, "provider_error");
  }
}

/** A coarse, non-identifying client key: the first address in the forwarded chain plus the user agent, hashed. */
function clientId(req: Request): string {
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0]!.trim() || "local";
  const s = `${ip}|${req.headers.get("user-agent") ?? ""}`;
  let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(36);
}

/* ---------------- prompt ---------------- */

export function systemPrompt(catalog: Catalog, rules: Rule[], ctx: Context, spec: Spec): string {
  const comps = Object.entries(catalog.components).map(([t, d]) =>
    `- ${t} (${d.label ?? t})${d.variants ? `: variants ${Object.entries(d.variants).map(([v, tg]) => `${v} [${[tg.weight, tg.detail, tg.kb !== undefined ? `${tg.kb} KB` : ""].filter(Boolean).join(", ")}]`).join("; ")}` : ""}`).join("\n");
  const active = rules.filter(r => r.enabled !== false).map(r => `- ${r.name ?? r.id}: ${ruleText(r, catalog)}`).join("\n");
  const tree: string[] = [];
  const line = (id: string, depth: number) => {
    const el = spec.elements[id]!; const pr = el.props ?? {};
    const box = ["x", "y", "w", "h"].every(k => typeof pr[k] === "number") ? `box x ${pr.x} y ${pr.y} w ${pr.w} h ${pr.h}` : id === spec.root && typeof pr.w === "number" ? `screen ${pr.w} × ${pr.h}` : "";
    const facts = [box, pr.variant !== undefined ? `variant ${pr.variant}` : "", pr.gap !== undefined ? `gap ${pr.gap}` : "", pr.title ? `"${String(pr.title).slice(0, 40)}"` : pr.label ? `"${String(pr.label).slice(0, 40)}"` : ""].filter(Boolean).join(", ");
    tree.push(`${"  ".repeat(depth)}- #${id} ${el.type}${facts ? ` (${facts})` : ""}`);
    for (const c of el.children ?? []) line(c, depth + 1);
  };
  if (!walk(spec).problems.length) line(spec.root, 0);

  return `You arrange an existing screen to meet a designer's intent. You never invent content or components.

You return a patch with these parts. Leave a list empty when you do not need it.
- boxes: a new position and size (x, y, w, h in pixels, measured from the screen's top-left) for an element that already has a box. Elements are placed freely, not stacked, so moving one never moves another: if you move a card, move the others to keep the gaps even and stop overlaps.
- containers: for a container, its children's ids in the new order. Only reorder children it already has.
- variants: a variant for an element, using only the variants its component lists.
- gaps: a spacing value in pixels for an element that already has a gap.
- removed: ids of elements to hide from this screen.
- summary: one plain sentence a designer can read, saying what changed and why.

Every rule below must pass. A patch that breaks one is rejected and the screen stays as it was.

Components:
${comps}

Rules:
${active || "- (none)"}

Context: audience is ${ctx.audience}, network is ${ctx.network}.

Current screen:
${tree.join("\n")}`;
}

function userPrompt(intent: string, failing?: { ruleName: string; reason: string }[], previous?: LayoutPatch): string {
  const base = `Intent: ${intent}`;
  if (!failing?.length) return base;
  return `${base}

Your previous patch was rejected:
${JSON.stringify(previous)}

It broke these rules:
${failing.map(f => `- ${f.ruleName}: ${f.reason}`).join("\n")}

Return a corrected patch that still serves the intent and passes every rule.`;
}

function ruleText(r: Rule, catalog: Catalog): string {
  const d = (m: Parameters<typeof describe>[0], plural = false) => describe(m, catalog, plural);
  switch (r.type) {
    case "count-limit": return `${r.min !== undefined ? `at least ${r.min} ` : ""}${r.max !== undefined ? `at most ${r.max} ` : ""}${d(r.match, true)}${r.scope ? ` per ${d(r.scope)}` : " on the screen"}`;
    case "required-part": return `every ${d(r.match)} has ${r.prop ? `a ${r.prop}` : `a ${d({ type: r.childType })}`}`;
    case "allowed-values": return r.values ? `${r.prop} of ${d(r.match, true)} is one of ${r.values.join(", ")}` : `${r.prop} of ${d(r.match, true)} is ${r.min !== undefined ? `at least ${r.min}` : ""}${r.max !== undefined ? ` at most ${r.max}` : ""}`;
    case "context-condition": return `when ${Object.entries(r.when).map(([k, v]) => `${k} is ${v}`).join(" and ")}, ${r.effect === "forbid" ? "no" : "at least one"} ${d(r.match, r.effect === "forbid")}`;
    case "ordering": return r.relation === "inside" ? `every ${d(r.then)} sits inside a ${d(r.first)}` : `every ${d(r.first)} comes before every ${d(r.then)}`;
    case "placement":
      switch (r.check) {
        case "grid": return `x, y, w and h of every box are multiples of ${r.step ?? 8}`;
        case "inside": return "every box lies fully inside the screen";
        case "no-overlap": return "no two boxes overlap (touching edges is fine)";
        case "above": return `every ${d(r.match)} ends at or above the top of every ${d(r.other ?? {})}`;
      }
  }
}
