/* ==========================================================================
   Suggestion client (PR-05, TRD §4.1). A suggestion applies only if it passes
   every rule, after at most one automatic repair. Only the latest request
   can apply; older ones are discarded when they return. An own API key, if
   given, lives in this object only: never stored, never sent to analytics.
   ========================================================================== */
import type { Verdict } from "@bricklaw/core";
import type { Session } from "./session";
import { applyPatch, type LayoutPatch } from "./patch";

export type SuggestErrorCode = "bad_input" | "forbidden" | "cap_reached" | "unavailable" | "timeout" | "provider_error" | "refused" | "network";

export type Outcome =
  | { kind: "applied"; repaired: boolean; summary: string; ignored: string[] }
  | { kind: "rejected"; failing: Verdict[] }
  | { kind: "error"; code: SuggestErrorCode; detail?: string }
  | { kind: "cancelled" }
  | { kind: "stale" };

export interface SuggesterOptions {
  session: () => Session;
  endpoint?: string;
  fetch?: typeof fetch;
  track?: (name: string, props?: Record<string, unknown>) => void;
  /** Client-side ceiling; the server has its own 15 s timeout. */
  timeoutMs?: number;
  onState?: (state: "idle" | "loading" | "repairing") => void;
}

export class Suggester {
  private seq = 0;
  private ctrl: AbortController | null = null;
  private ownKey: string | null = null;
  constructor(private o: SuggesterOptions) {}

  setOwnKey(key: string | null) { this.ownKey = key?.trim() || null; }
  get usingOwnKey() { return !!this.ownKey; }
  get busy() { return !!this.ctrl; }

  cancel() {
    if (!this.ctrl) return;
    this.ctrl.abort(new DOMException("cancelled", "AbortError"));
    this.ctrl = null;
    this.seq++;                                        // anything in flight is now stale
    this.o.onState?.("idle");
  }

  async request(intent: string, trigger: "typed" | "palm" = "typed"): Promise<Outcome> {
    this.ctrl?.abort(new DOMException("superseded", "AbortError"));
    const my = ++this.seq;
    const ctrl = new AbortController();
    this.ctrl = ctrl;
    const t0 = performance.now();
    const own = this.usingOwnKey;
    this.o.track?.("suggestion_requested", { trigger, own_key: own });
    this.o.onState?.("loading");
    const done = (out: Outcome): Outcome => {
      if (my === this.seq) { this.ctrl = null; this.o.onState?.("idle"); }
      if (out.kind !== "stale") this.o.track?.("suggestion_resolved", { outcome: outcomeName(out), duration: bucket(performance.now() - t0) });
      return out;
    };

    const id = `${Date.now().toString(36)}-${my}`;
    const first = await this.call(intent, id, ctrl.signal);
    if (my !== this.seq) return done({ kind: (ctrl.signal.reason as DOMException | undefined)?.message === "cancelled" ? "cancelled" : "stale" });
    if (first.kind === "error") return done(first);

    const s = this.o.session();
    let { spec, ignored } = applyPatch(s.applied.spec, s.project.catalog, first.patch);
    let report = s.check(spec);
    let repaired = false, patch = first.patch;
    if (!report.ok) {
      // One automatic repair with the failing verdicts (PR-05).
      this.o.onState?.("repairing");
      const failing = report.verdicts.filter(v => v.status === "fail").map(v => ({ ruleName: v.ruleName, reason: v.reason }));
      const second = await this.call(intent, `${id}-r`, ctrl.signal, failing, first.patch);
      if (my !== this.seq) return done({ kind: "stale" });
      if (second.kind === "error") return done(second);
      ({ spec, ignored } = applyPatch(s.applied.spec, s.project.catalog, second.patch));
      report = s.check(spec);
      repaired = true; patch = second.patch;
      if (!report.ok) {
        const res = s.applySuggestion(spec, patch.summary, "ai", true);      // refuses, and says why
        return done({ kind: "rejected", failing: res.failing });
      }
    }
    const res = s.applySuggestion(spec, patch.summary, "ai", repaired);
    return done(res.applied ? { kind: "applied", repaired, summary: patch.summary, ignored } : { kind: "rejected", failing: res.failing });
  }

  /** One HTTP round trip, retried once on a provider error with the same request id. */
  private async call(intent: string, requestId: string, signal: AbortSignal, failing?: { ruleName: string; reason: string }[], previous?: LayoutPatch):
    Promise<{ kind: "ok"; patch: LayoutPatch } | Extract<Outcome, { kind: "error" }>> {
    const s = this.o.session();
    const body = JSON.stringify({ requestId, intent, project: { catalog: s.project.catalog, rules: s.rules, context: s.context, spec: s.applied.spec }, failing, previous });
    const headers: Record<string, string> = { "content-type": "application/json" };
    if (this.ownKey) headers["x-user-api-key"] = this.ownKey;
    const f = this.o.fetch ?? fetch;
    for (let attempt = 0; attempt < 2; attempt++) {
      let res: Response;
      try {
        const timeout = AbortSignal.timeout(this.o.timeoutMs ?? 20_000);
        res = await f(this.o.endpoint ?? "/api/suggest", { method: "POST", headers, body, signal: AbortSignal.any([signal, timeout]) });
      } catch {
        if (signal.aborted) return { kind: "error", code: "network" };
        return { kind: "error", code: "timeout" };
      }
      if (res.ok) {
        try { const j = await res.json(); return { kind: "ok", patch: j.patch as LayoutPatch }; }
        catch { return { kind: "error", code: "provider_error" }; }
      }
      let err: { error?: SuggestErrorCode; detail?: string } = {};
      try { err = await res.json(); } catch {}
      const code = err.error ?? (res.status === 404 ? "unavailable" : "provider_error");
      if (res.status === 404 && !err.error) return { kind: "error", code: "unavailable", detail: "no_server" };   // static hosting: no suggest function
      if (code === "provider_error" && attempt === 0 && !signal.aborted) continue;
      return { kind: "error", code, detail: err.detail };
    }
    return { kind: "error", code: "provider_error" };
  }
}

function outcomeName(o: Outcome): string {
  if (o.kind === "applied") return o.repaired ? "repaired_applied" : "applied";
  if (o.kind === "error") return o.code === "cap_reached" ? "cap" : "error";
  return o.kind;
}
const bucket = (ms: number) => (ms < 2000 ? "<2s" : ms < 5000 ? "2-5s" : ms < 10000 ? "5-10s" : "10s+");

/** Plain-language message for each failure (PRD §5 step 5). */
export function errorMessage(code: SuggestErrorCode, detail?: string): { title: string; body: string } {
  switch (code) {
    case "cap_reached": return { title: "Today's free suggestions are used up", body: "Your layout is unchanged. You can carry on now with your own Anthropic API key, or try a prepared example." };
    case "timeout": return { title: "No answer after 15 seconds", body: "Your layout is unchanged. Try again, or rephrase the intent." };
    case "unavailable":
      if (detail === "rate_limited") return { title: "Suggestions are busy right now", body: "Your layout is unchanged. Try again in a minute, or try a prepared example." };
      if (detail === "own_key_required") return { title: "Live suggestions use your own key here", body: "This demo doesn't pay for AI calls. Add your Anthropic key (kept in this tab only), or try a prepared example: they go through the same checks." };
      if (detail === "no_server") return { title: "Live suggestions aren't part of this demo", body: "The prepared examples go through the same checks. To try live AI, run the project locally (see the README)." };
      return { title: "Suggestions are offline", body: "Your layout is unchanged. Try a prepared example, or keep editing by hand." };
    case "refused": return { title: "The model declined this request", body: "Your layout is unchanged. Try describing the layout differently." };
    case "bad_input": return { title: "That request could not be sent", body: "Keep the intent under 500 characters and try again." };
    case "forbidden": return { title: "Suggestions are not allowed from this page", body: "Your layout is unchanged." };
    case "network": return { title: "Could not reach the suggestion service", body: "Check your connection. Your layout is unchanged." };
    default: return { title: detail === "own_key_rejected" ? "Your API key was not accepted" : "The suggestion service failed", body: "Your layout is unchanged. Try again in a moment." };
  }
}
