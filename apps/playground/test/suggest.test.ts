/* T-05: suggestions with a mocked model. No real API calls are made. */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseProject } from "@bricklaw/core";
import { handleSuggest, MemoryCapStore, type SuggestEnv } from "../server/suggest";
import { Session } from "../src/session";
import { Suggester } from "../src/suggest";
import { EXAMPLES } from "../src/examples";
import { applyPatch, type LayoutPatch } from "../src/patch";

const sample = () => parseProject(readFileSync(fileURLToPath(new URL("./fixtures/mama-titi.json", import.meta.url)), "utf8"));
const empty = (summary = "x"): LayoutPatch => ({ summary, boxes: [], containers: [], variants: [], gaps: [], removed: [] });
const finance = () => parseProject(readFileSync(fileURLToPath(new URL("../public/samples/finance.json", import.meta.url)), "utf8"));
const CHEAPEST: LayoutPatch = { ...empty("Cheapest dishes first."), containers: [{ id: "dishes", children: ["dish-3", "dish-2", "dish-1"] }] };
const OFF_SCALE: LayoutPatch = { ...CHEAPEST, gaps: [{ id: "dishes", gap: 18 }] };

type Step = { kind: "patch"; patch: LayoutPatch } | { kind: "refusal" } | { kind: "error"; status?: number } | { kind: "hang" };

/** A fake model that replays scripted steps and records what it was sent. */
function fakeModel(steps: Step[]) {
  const calls: { key: string; params: any }[] = [];
  const client = (key: string) => ({
    beta: { messages: { create: async (params: any, opts?: { signal?: AbortSignal }) => {
      calls.push({ key, params });
      const s = steps.shift() ?? { kind: "error" };
      if (s.kind === "hang") return new Promise((_, rej) => opts?.signal?.addEventListener("abort", () => rej(Object.assign(new Error("Request was aborted."), { name: "AbortError" }))));
      if (s.kind === "error") throw new Error("upstream 500");
      if (s.kind === "refusal") return { stop_reason: "refusal", content: [] };
      return { stop_reason: "end_turn", content: [{ type: "text", text: JSON.stringify(s.patch) }] };
    } } },
  }) as any;
  return { calls, client };
}

const env = (over: Partial<SuggestEnv> = {}): SuggestEnv => ({ apiKey: "server-key", dailyCap: 100, perClientCap: 100, allowedOrigins: [], store: new MemoryCapStore(), ...over });
const post = (body: unknown, headers: Record<string, string> = {}) => new Request("http://x/api/suggest", { method: "POST", headers: { "content-type": "application/json", ...headers }, body: typeof body === "string" ? body : JSON.stringify(body) });
const validBody = () => { const p = sample(); return { requestId: "r1", intent: "Put the cheapest dishes first", project: { catalog: p.catalog, rules: p.rules, context: p.context, spec: p.spec } }; };

/** Wire a Suggester to the real handler and a fake model, through a fake fetch. */
function rig(steps: Step[], over: Partial<SuggestEnv> = {}, delays: number[] = []) {
  const m = fakeModel(steps);
  const e = env({ client: m.client, ...over });
  const events: { name: string; props?: Record<string, unknown> }[] = [];
  const track = (name: string, props?: Record<string, unknown>) => events.push({ name, props });
  const s = Session.start(sample(), { track });
  const f = (async (url: string, init: RequestInit) => {
    const d = delays.shift() ?? 0;
    const res = await handleSuggest(new Request("http://x" + url, { method: init.method, headers: init.headers, body: init.body }), e);
    // The answer is slow to come back, so it can be superseded or cancelled on the way.
    if (d) await new Promise((r, rej) => { const t = setTimeout(r, d); init.signal?.addEventListener("abort", () => { clearTimeout(t); rej(new DOMException("aborted", "AbortError")); }); });
    if (init.signal?.aborted) throw new DOMException("aborted", "AbortError");
    return res;
  }) as unknown as typeof fetch;
  const sug = new Suggester({ session: () => s, fetch: f, track });
  return { s, sug, m, events };
}

describe("suggest function (server)", () => {
  it("rejects bad input with the field name, and never echoes the key", async () => {
    const e = env({ client: fakeModel([]).client });
    expect((await handleSuggest(new Request("http://x", { method: "GET" }), e)).status).toBe(405);
    expect((await handleSuggest(post("x".repeat(100_000)), e)).status).toBe(413);
    const r1 = await handleSuggest(post({ ...validBody(), intent: "" }), e);
    expect(r1.status).toBe(400); expect(await r1.json()).toEqual({ error: "bad_input", field: "intent" });
    const bad: any = validBody(); bad.project.rules[0].max = 500;
    const r2 = await handleSuggest(post(bad), e);
    expect(await r2.json()).toEqual({ error: "bad_input", field: "project.rules[0].max" });
    const r3 = await handleSuggest(post("{nope"), e);
    expect(r3.status).toBe(400);
  });

  it("sends Opus 5.5 with structured output, low effort and the refusal fallback", async () => {
    const m = fakeModel([{ kind: "patch", patch: CHEAPEST }]);
    const r = await handleSuggest(post(validBody()), env({ client: m.client }));
    expect(r.status).toBe(200);
    expect((await r.json()).patch).toEqual(CHEAPEST);
    const p = m.calls[0]!.params;
    expect(p.model).toBe("claude-opus-5-5");
    expect(p.betas).toEqual(["server-side-fallback-2026-07-01"]);
    expect(p.fallbacks).toBe("default");
    expect(p.output_config.effort).toBe("low");
    expect(p.output_config.format.type).toBe("json_schema");
    expect(p.system).toContain("Total before checkout: every order summary comes before every checkout bar");
    expect(p.system).toContain("- #dishes DishList (gap 16)");
    expect(p.messages[0].content).toBe("Intent: Put the cheapest dishes first");
  });

  it("is unavailable without any key, and uses the visitor's own key without counting the cap", async () => {
    expect(await (await handleSuggest(post(validBody()), env({ apiKey: undefined }))).json()).toEqual({ error: "unavailable", detail: "own_key_required" });
    const m = fakeModel([{ kind: "patch", patch: CHEAPEST }, { kind: "patch", patch: CHEAPEST }]);
    const e = env({ apiKey: undefined, client: m.client, perClientCap: 0, dailyCap: 0 });
    const r = await handleSuggest(post(validBody(), { "x-user-api-key": "visitor-key" }), e);
    expect(r.status).toBe(200);
    expect(m.calls[0]!.key).toBe("visitor-key");
    expect(JSON.stringify(await r.json())).not.toContain("visitor-key");
  });

  it("enforces the per-client and global caps", async () => {
    const m = fakeModel(Array.from({ length: 5 }, () => ({ kind: "patch" as const, patch: CHEAPEST })));
    const e = env({ client: m.client, perClientCap: 2 });
    for (let i = 0; i < 2; i++) expect((await handleSuggest(post(validBody()), e)).status).toBe(200);
    expect(await (await handleSuggest(post(validBody()), e)).json()).toEqual({ error: "cap_reached", scope: "client" });
    const g = env({ client: m.client, dailyCap: 0 });
    expect(await (await handleSuggest(post(validBody()), g)).json()).toEqual({ error: "cap_reached", scope: "global" });
  });

  it("maps refusal, timeout, provider error and a foreign origin to specific errors", async () => {
    expect(await (await handleSuggest(post(validBody()), env({ client: fakeModel([{ kind: "refusal" }]).client }))).json()).toEqual({ error: "refused" });
    expect(await (await handleSuggest(post(validBody()), env({ client: fakeModel([{ kind: "hang" }]).client, timeoutMs: 30 }))).json()).toEqual({ error: "timeout" });
    expect(await (await handleSuggest(post(validBody()), env({ client: fakeModel([{ kind: "error" }]).client }))).json()).toEqual({ error: "provider_error" });
    expect((await handleSuggest(post(validBody(), { origin: "https://evil.example" }), env({ allowedOrigins: ["https://bricklaw.dev"] }))).status).toBe(403);
  });
});

describe("PR-05 / T-05 suggestion client", () => {
  it("a valid proposal is applied and marked AI-suggested", async () => {
    const { s, sug, events } = rig([{ kind: "patch", patch: CHEAPEST }]);
    const out = await sug.request("cheapest first");
    expect(out).toMatchObject({ kind: "applied", repaired: false });
    expect(s.applied.spec.elements.dishes!.children).toEqual(["dish-3", "dish-2", "dish-1"]);
    expect(s.applied.origin).toBe("suggest");
    expect(s.suggestedBy).toBe("ai");
    expect(s.note!.title).toBe("AI-suggested layout applied");
    expect(events.filter(e => e.name.startsWith("suggestion_")).map(e => [e.name, e.props?.outcome ?? e.props?.trigger])).toEqual([["suggestion_requested", "typed"], ["suggestion_resolved", "applied"]]);
  });

  it("an invalid proposal is repaired once with the failing rules, then applied", async () => {
    const { s, sug, m } = rig([{ kind: "patch", patch: OFF_SCALE }, { kind: "patch", patch: CHEAPEST }]);
    const out = await sug.request("cheapest first");
    expect(out).toMatchObject({ kind: "applied", repaired: true });
    expect(m.calls).toHaveLength(2);
    expect(m.calls[1]!.params.messages[0].content).toMatch(/It broke these rules:\n- Spacing scale only: Gap of 18 on #dishes is not allowed/);
    expect(s.note!.title).toBe("AI-suggested layout, repaired once, applied");
    expect(s.applied.spec.elements.dishes!.props!.gap).toBe(16);
  });

  it("invalid twice is rejected, the layout is unchanged, and the failing rules are listed", async () => {
    const { s, sug } = rig([{ kind: "patch", patch: OFF_SCALE }, { kind: "patch", patch: OFF_SCALE }]);
    const before = JSON.stringify(s.applied.spec);
    const out = await sug.request("cheapest first");
    expect(out.kind).toBe("rejected");
    if (out.kind === "rejected") expect(out.failing.map(v => v.ruleId)).toEqual(["spacing-scale-only"]);
    expect(JSON.stringify(s.applied.spec)).toBe(before);
    expect(s.note!.title).toBe("Suggestion rejected");
    expect(s.suggestedBy).toBeNull();
  });

  it("timeout, cap, refusal and a double provider error leave the layout unchanged with a specific code", async () => {
    for (const [steps, over, code] of [
      [[{ kind: "hang" }], { timeoutMs: 30 }, "timeout"],
      [[], { perClientCap: 0 }, "cap_reached"],
      [[{ kind: "refusal" }], {}, "refused"],
      [[{ kind: "error" }, { kind: "error" }], {}, "provider_error"],
    ] as [Step[], Partial<SuggestEnv>, string][]) {
      const { s, sug } = rig(steps, over);
      const before = JSON.stringify(s.applied.spec);
      const out = await sug.request("x");
      expect(out).toMatchObject({ kind: "error", code });
      expect(JSON.stringify(s.applied.spec)).toBe(before);
    }
  });

  it("retries once on a provider error, then succeeds", async () => {
    const { sug, m } = rig([{ kind: "error" }, { kind: "patch", patch: CHEAPEST }]);
    expect((await sug.request("x")).kind).toBe("applied");
    expect(m.calls).toHaveLength(2);
  });

  it("cancel leaves the layout unchanged", async () => {
    const { s, sug } = rig([{ kind: "patch", patch: CHEAPEST }], {}, [200]);
    const before = JSON.stringify(s.applied.spec);
    const p = sug.request("x");
    setTimeout(() => sug.cancel(), 20);
    expect((await p).kind).toBe("cancelled");
    expect(JSON.stringify(s.applied.spec)).toBe(before);
  });

  it("with two overlapping requests, only the latest can apply", async () => {
    const LATER: LayoutPatch = { ...empty("Calmer."), variants: [{ id: "head", variant: "simple" }] };
    const { s, sug } = rig([{ kind: "patch", patch: LATER }, { kind: "patch", patch: CHEAPEST }], {}, [150, 0]);
    const first = sug.request("first");
    await new Promise(r => setTimeout(r, 10));
    const second = await sug.request("second");
    expect((await first).kind).toBe("stale");
    expect(second.kind).toBe("applied");
    expect(s.applied.spec.elements.dishes!.children).toEqual(["dish-3", "dish-2", "dish-1"]);
    expect(s.applied.spec.elements.head!.props!.variant).toBe("detailed");
  });
});

describe("patch merge and prepared examples", () => {
  it("ignores unknown elements, unknown variants and cross-container moves", () => {
    const p = sample();
    const { spec, ignored } = applyPatch(p.spec, p.catalog, { ...empty(), containers: [{ id: "dishes", children: ["dish-2", "pay", "ghost"] }], variants: [{ id: "head", variant: "neon" }], gaps: [{ id: "dish-1", gap: 8 }], removed: ["screen"] });
    expect(spec.elements.dishes!.children).toEqual(["dish-2", "dish-1", "dish-3"]);
    expect(ignored).toEqual(['#pay is not inside #dishes', '#ghost is not inside #dishes', '#head has no variant "neon"', '#dish-1 cannot take gap 8', '#screen cannot be hidden']);
  });

  it("moves and resizes boxes, and ignores boxes it cannot place", () => {
    const p = finance();
    const { spec, ignored } = applyPatch(p.spec, p.catalog, { ...empty(), boxes: [{ id: "insight", x: 16, y: 488, w: 328, h: 80 }, { id: "send", x: 0, y: 0, w: 80, h: 40 }, { id: "screen", x: 0, y: 0, w: 10, h: 10 }, { id: "nav", x: 0, y: 0, w: 4, h: 4 }] });
    expect(spec.elements.insight!.props).toMatchObject({ x: 16, y: 488, w: 328, h: 80 });
    expect(ignored).toEqual(["#send has no position to change", "#screen has no position to change", "#nav cannot take that box"]);
  });

  it("each prepared example applies or is rejected exactly as the rules say", () => {
    const results = EXAMPLES.map(x => {
      const s = Session.start(finance());
      const { spec } = applyPatch(s.applied.spec, s.project.catalog, x.build(s.applied.spec));
      return [x.id, s.applySuggestion(spec, "x", "example", false).applied];
    });
    expect(results).toEqual([["chart-first", true], ["calmer", true], ["tighter", true], ["squeeze", false]]);
  });
});
