/* ==========================================================================
   Playground session: pure state, no DOM. Every path to an applied layout
   goes through core's apply(). Rule edits never silently change the layout:
   if the applied layout stops passing, it is flagged and the user chooses.
   ========================================================================== */
import {
  apply, checkRule, checkRules, checkSpec, resolve, validate, estimateWeight,
  type Applied, type Context, type Project, type Report, type Rule, type Spec, type VariantChange, type Issue, type Origin, type Verdict,
} from "@bricklaw/core";
import type { EditKind } from "./edit";
import { describeFixes, snapAllowedValues } from "./repair";

export const STORE_KEY = "bricklaw:session";
export const STORE_VERSION = 1;
export const UNDO_LIMIT = 20;
export const EDIT_WORD: Record<EditKind, string> = { move: "Move", resize: "Resize", add: "Add", remove: "Removal" };

export interface StorageLike { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }

export type NoteKind = "adapted" | "kept" | "rule" | "flagged" | "restored" | "reset" | "info" | "reverted" | "edited" | "suggested";
export interface Note { kind: NoteKind; title: string; body: string; refs: string[] }

export interface HistoryEntry { n: number; ok: boolean; origin: Origin | "rule"; label: string; at: number }

export interface Snapshot { rules: Rule[]; context: Context; applied: Applied; flagged: Report | null; base: Spec; suggestedBy: "ai" | "example" | null }

export interface EditResult { applied: boolean; failing: Verdict[] }

export type TrackFn = (event: string, props?: Record<string, unknown>) => void;

export interface SessionOptions { storage?: StorageLike | null; track?: TrackFn; now?: () => number }

export class Session {
  project: Project;
  context: Context;
  rules: Rule[];
  /** The layout the resolver starts from. Manual edits change it, so they survive context changes. */
  base: Spec;
  applied: Applied;
  /** Set when the applied layout fails the current rules or context. The layout is then not "applied" in the UI. */
  flagged: Report | null = null;
  note: Note | null = null;
  history: HistoryEntry[] = [];
  /** False when the browser refuses storage; the UI warns once. */
  storageOk = true;
  private undoStack: Snapshot[] = [];
  private redoStack: Snapshot[] = [];
  private listeners = new Set<() => void>();
  private storage: StorageLike | null;
  private track: TrackFn;
  private now: () => number;

  private constructor(project: Project, opts: SessionOptions) {
    this.project = project;
    this.storage = opts.storage ?? null;
    this.track = opts.track ?? (() => {});
    this.now = opts.now ?? (() => Date.now());
    this.context = { ...project.context };
    this.rules = structuredClone(project.rules);
    this.base = structuredClone(project.spec);
    const first = resolve(this.input(), this.context);
    const res = apply(null, first.spec, first.report, "resolve");
    // The sample always resolves; a project that does not is shown flagged, never as applied.
    this.applied = res.applied ? res.state : { spec: first.spec, report: first.report, origin: "resolve" };
    if (!res.applied) this.flagged = first.report;
    this.validated("resolve", res.applied, first.report, false);   // EV-05 for the opening layout; not visitor-caused
  }

  /** Create a session for a project, restoring saved work when it is present and valid. */
  static start(project: Project, opts: SessionOptions = {}): Session {
    const s = new Session(project, opts);
    s.restore();
    s.log("resolve", s.flagged ? "Opened, a rule fails" : "Opened");
    s.save();
    return s;
  }

  /* ---------------- reading ---------------- */

  get report(): Report { return this.flagged ?? this.applied.report; }
  get layoutState(): "applied" | "flagged" { return this.flagged ? "flagged" : "applied"; }
  get canUndo() { return this.undoStack.length > 0; }
  get canRedo() { return this.redoStack.length > 0; }
  weightKb(spec: Spec = this.applied.spec) { return estimateWeight(spec, this.project.catalog); }
  subscribe(fn: () => void) { this.listeners.add(fn); return () => this.listeners.delete(fn); }

  /* ---------------- actions ---------------- */

  /** PR-02: change audience or network; re-resolve deterministically. */
  setContext(patch: Partial<Context>, visitorCaused = true): { applied: boolean; changes: VariantChange[] } {
    const next: Context = { ...this.context, ...patch };
    if (next.audience === this.context.audience && next.network === this.context.network && next.networkSource === this.context.networkSource) return { applied: true, changes: [] };
    this.checkpoint();
    const field = patch.network !== undefined ? "network" : "audience";
    this.context = next;
    this.track("context_changed", { field, value: next[field], source: field === "network" ? next.networkSource ?? "manual" : "manual" });
    const r = resolve(this.input(), next, this.applied.spec);
    const res = apply(this.applied, r.spec, r.report, "resolve");
    this.validated("resolve", res.applied, r.report, visitorCaused);
    if (res.applied) {
      this.applied = res.state; this.flagged = null;
      this.note = adaptNote(next, r.changes, this.weightKb(), this.project);
      this.log("resolve", `${cap(field)} set to ${next[field]}`);
    } else {
      // Unsatisfiable: keep the last valid layout; it is checked against the new context and flagged if it fails.
      const kept = validate(this.applied.spec, this.rules, { context: next, catalog: this.project.catalog });
      this.flagged = kept.ok ? null : kept;
      const failing = r.report.verdicts.filter(v => v.status === "fail");
      this.note = { kind: "kept", title: `No layout passes every rule for ${describeCtx(next)}`,
        body: `Kept the last valid layout. Rules that cannot all pass: ${failing.map(v => v.ruleName).join(", ")}.`, refs: failing.flatMap(v => v.elements) };
      this.log("resolve", `${cap(field)} ${next[field]}: no valid layout`, false);
    }
    this.commit();
    return { applied: res.applied, changes: res.applied ? r.changes : [] };
  }

  /** PR-04: replace one rule. Invalid parameters are rejected with the accepted range. */
  updateRule(rule: Rule): { ok: true } | { ok: false; issues: Issue[] } {
    const issues = checkRule(rule, "rule");
    if (issues.length) return { ok: false, issues };
    const i = this.rules.findIndex(r => r.id === rule.id);
    if (i < 0) return { ok: false, issues: [{ path: "rule.id", message: `No rule with id "${rule.id}".` }] };
    const before = this.rules[i]!;
    this.checkpoint();
    this.rules = this.rules.map((r, j) => (j === i ? structuredClone(rule) : r));
    const action = before.enabled !== rule.enabled && JSON.stringify({ ...before, enabled: undefined }) === JSON.stringify({ ...rule, enabled: undefined })
      ? (rule.enabled === false ? "disabled" : "enabled") : "changed";
    this.track("rule_edited", { rule_type: rule.type, action });
    this.recheck(`${rule.name ?? rule.id} ${action}`);
    this.commit();
    return { ok: true };
  }

  setRuleEnabled(id: string, enabled: boolean) {
    const r = this.rules.find(x => x.id === id);
    if (r) this.updateRule({ ...r, enabled });
  }

  /** UT-1: turn every rule on or off in one step (one undo step, one re-check). */
  setAllRulesEnabled(enabled: boolean) {
    if (this.rules.every(r => (r.enabled !== false) === enabled)) return;
    this.checkpoint();
    this.rules = this.rules.map(r => ({ ...r, enabled }));
    this.track("rule_edited", { rule_type: "all", action: enabled ? "enabled" : "disabled" });
    this.recheck(`All rules ${enabled ? "on" : "off"}`);
    this.commit();
  }

  /** UT-2: back to the project as shipped (rules, context, layout), as one undo step. */
  startOver() {
    this.checkpoint();
    this.rules = structuredClone(this.project.rules);
    this.context = { ...this.project.context };
    this.base = structuredClone(this.project.spec);
    this.suggestedBy = null;
    const r = resolve(this.input(), this.context);
    const res = apply(null, r.spec, r.report, "resolve");
    this.validated("resolve", res.applied, r.report, true);
    this.applied = res.applied ? res.state : { spec: r.spec, report: r.report, origin: "resolve" };
    this.flagged = res.applied ? null : r.report;
    this.track("session_reset", {});
    this.note = { kind: "reset", title: "Started over", body: "Rules, context and layout are back to the sample project. Undo to get your work back.", refs: [] };
    this.log("resolve", "Started over");
    this.commit();
  }

  /** Open a layout someone shared as a link (already checked by share.ts). One undo step back to your own work. */
  loadShared(state: { spec: Spec; rules: Rule[]; context: Context }) {
    this.checkpoint();
    this.rules = structuredClone(state.rules);
    this.context = { ...state.context };
    this.base = structuredClone(state.spec);
    this.suggestedBy = null;
    const report = validate(state.spec, this.rules, { context: this.context, catalog: this.project.catalog });
    const res = apply(null, state.spec, report, "resolve");
    this.applied = res.applied ? res.state : { spec: structuredClone(state.spec), report, origin: "resolve" };
    this.flagged = res.applied ? null : report;
    this.note = { kind: "info", title: "Opened a shared layout",
      body: res.applied ? `All ${report.counts.pass} active rules pass. Undo to go back to your own work.` : "Some rules fail on this layout, so it is shown flagged. Undo to go back to your own work.", refs: [] };
    this.log("resolve", "Opened a shared layout", res.applied);
    this.commit();
  }

  resetRule(id: string) {
    const original = this.project.rules.find(r => r.id === id);
    if (original) this.updateRule(structuredClone(original));
  }

  /** Offered after a rule edit flags the layout: find a layout that passes the new rules. */
  reResolve(): boolean {
    this.checkpoint();
    // UT-1: the resolver only swaps variants, so first move off-list values (gap, radius, size) to the nearest allowed one.
    const snapped = snapAllowedValues(this.base, this.rules, this.context, this.project.catalog);
    const r = resolve({ ...this.input(), spec: snapped.spec }, this.context, this.applied.spec);
    const res = apply(this.applied, r.spec, r.report, "resolve");
    this.validated("resolve", res.applied, r.report, true);
    if (res.applied) {
      this.applied = res.state; this.flagged = null; this.base = snapped.spec;
      const fixed = snapped.fixes.length ? describeFixes(snapped.fixes) : "";
      if (r.changes.length) {
        const n = adaptNote(this.context, r.changes, this.weightKb(), this.project, "Re-resolved for the new rules");
        this.note = { ...n, body: `${fixed ? fixed + " " : ""}${n.body}`, refs: [...new Set([...snapped.fixes.map(f => f.id), ...n.refs])] };
      } else {
        this.note = { kind: "rule", title: "Re-resolved", body: `${fixed ? fixed + " " : ""}All rules pass.`, refs: snapped.fixes.map(f => f.id) };
      }
      this.log("resolve", "Re-resolved");
    } else {
      const failing = r.report.verdicts.filter(v => v.status === "fail");
      this.note = { kind: "kept", title: "No layout passes every rule", body: `Still failing: ${failing.map(v => v.ruleName).join(", ")}. Undo the rule change, or edit the rule.`, refs: failing.flatMap(v => v.elements) };
      this.log("resolve", "Re-resolve: no valid layout", false);
    }
    this.commit();
    return res.applied;
  }

  undo() { this.travel(this.undoStack, this.redoStack, "Undone"); }
  redo() { this.travel(this.redoStack, this.undoStack, "Redone"); }
  dismissNote() { this.note = null; this.emit(); }

  /** PR-06: a move or resize from pointer, keyboard or gesture. Validated on commit;
      a failing edit is never applied and the reason is reported. */
  proposeEdit(spec: Spec, kind: EditKind, label: string, origin: "manual" | "gesture" | "voice" = "manual"): EditResult {
    const report = validate(spec, this.rules, { context: this.context, catalog: this.project.catalog });
    const res = apply(this.applied, spec, report, origin);
    const failing = report.verdicts.filter(v => v.status === "fail");
    // UT-1: an edit is judged by what it adds. If the layout was already failing a rule,
    // a move that adds no new failure is kept, and the old failure stays flagged.
    const before = this.failingIds();
    const added = failing.filter(v => !before.has(v.ruleId));
    const keepFlagged = !res.applied && before.size > 0 && !report.structure.length && added.length === 0;
    this.validated(origin, res.applied, report, true);
    this.track(origin === "gesture" ? "gesture_committed" : "manual_edit_committed", { kind, result: res.applied || keepFlagged ? "applied" : "reverted" });
    if (keepFlagged) {
      this.checkpoint();
      this.applied = { spec: structuredClone(spec), report, origin }; this.flagged = report; this.suggestedBy = null;
      this.base = structuredClone(spec);
      const names = failing.map(v => v.ruleName).join(", ");
      this.note = { kind: "flagged", title: `${label}`,
        body: `Kept. ${names} was already failing before this ${kind}, and the ${kind} did not add anything new. Re-resolve to fix ${failing.length === 1 ? "it" : "them"}.`, refs: failing.flatMap(v => v.elements) };
      this.log(origin, label, false);
      this.commit();
      return { applied: true, failing };
    }
    if (res.applied) {
      this.checkpoint();
      this.applied = res.state; this.flagged = null; this.suggestedBy = null;
      this.base = structuredClone(spec);
      this.note = { kind: "edited", title: `${label}`, body: `All ${report.counts.pass} active rules pass.`, refs: [] };
      this.log(origin, label);
      this.commit();
    } else {
      const blame = added.length ? added : failing;
      this.note = { kind: "reverted", title: `${EDIT_WORD[kind]} reverted`,
        body: `It broke ${blame.map(v => v.ruleName).join(", ")}: ${blame[0]?.reason ?? report.structure[0] ?? ""} The layout is unchanged.${this.alreadyFailing(failing, added)}`, refs: blame.flatMap(v => v.elements) };
      this.log(origin, `${label}: reverted`, false);
      this.emit();
    }
    return { applied: res.applied, failing };
  }

  /** Where the applied layout came from when it was a suggestion: the model, or a prepared example. */
  suggestedBy: "ai" | "example" | null = null;

  /** Check a candidate layout against the current rules and context without applying it. */
  check(spec: Spec): Report { return validate(spec, this.rules, { context: this.context, catalog: this.project.catalog }); }

  /** PR-05: apply a suggestion only if it passes. The caller has already done the single repair, if any. */
  applySuggestion(spec: Spec, summary: string, by: "ai" | "example", repaired: boolean): EditResult {
    const report = this.check(spec);
    const res = apply(this.applied, spec, report, "suggest");
    this.validated("suggest", res.applied, report, true);
    const failing = report.verdicts.filter(v => v.status === "fail");
    if (res.applied) {
      this.checkpoint();
      this.applied = res.state; this.flagged = null; this.base = structuredClone(spec); this.suggestedBy = by;
      this.note = { kind: "suggested", title: by === "ai" ? (repaired ? "AI-suggested layout, repaired once, applied" : "AI-suggested layout applied") : "Prepared example applied",
        body: `${summary.trim()} All ${report.counts.pass} active rules pass.`, refs: [] };
      this.log("suggest", by === "ai" ? "AI suggestion applied" : "Prepared example applied");
      this.commit();
    } else {
      // Suggestions still apply only when every rule passes (PR-05), but the note says which failures were there already.
      const before = this.failingIds();
      const added = failing.filter(v => !before.has(v.ruleId));
      const onlyOld = !added.length && failing.length > 0 && !report.structure.length;
      const blame = onlyOld ? failing : added.length ? added : failing;
      const body = onlyOld
        ? `${failing.map(v => v.ruleName).join(", ")} was already failing, and this ${by === "ai" ? "suggestion" : "example"} does not fix it. Suggestions apply only when every rule passes, so Re-resolve first. Your layout is unchanged.`
        : `It broke ${blame.map(v => v.ruleName).join(", ")}: ${blame[0]?.reason ?? report.structure[0] ?? ""} Your layout is unchanged.${this.alreadyFailing(failing, added)}`;
      this.note = { kind: "reverted", title: by === "ai" ? "Suggestion rejected" : "Example rejected", body, refs: blame.flatMap(v => v.elements) };
      this.log("suggest", by === "ai" ? "AI suggestion rejected" : "Example rejected", false);
      this.emit();
    }
    return { applied: res.applied, failing };
  }

  /** Record a suggestion that ended without a layout (timeout, cap, error, cancel). Nothing changes. */
  suggestionFailed(title: string, body: string) { this.note = { kind: "kept", title, body, refs: [] }; this.emit(); }

  /** PR-08: the project in the package's file format, with the applied layout and current context. */
  exportProject(): string {
    const edited = this.rules.filter(r => JSON.stringify(r) !== JSON.stringify(this.project.rules.find(o => o.id === r.id))).length;
    this.track("project_exported", { rule_count: this.rules.length, edited_rules_count: edited });
    const out: Project = { schemaVersion: 1, name: this.project.name, context: { ...this.context }, catalog: this.project.catalog, rules: this.rules, spec: this.applied.spec };
    return JSON.stringify(out, null, 2) + "\n";
  }

  /* ---------------- persistence (PR-13) ---------------- */

  save() {
    if (!this.storage || !this.storageOk) return;
    const data = { version: STORE_VERSION, project: this.project.name ?? "", sample: sampleFingerprint(this.project), rules: this.rules, context: this.context, spec: this.applied.spec, base: this.base, origin: this.applied.origin };
    try { this.storage.setItem(STORE_KEY, JSON.stringify(data)); }
    catch { this.storageOk = false; this.note = { kind: "info", title: "Your work will not be saved", body: "This browser is blocking storage, so changes will be lost when the tab closes.", refs: [] }; }
  }

  private restore() {
    if (!this.storage) return;
    let raw: string | null;
    try { raw = this.storage.getItem(STORE_KEY); } catch { this.storageOk = false; this.note = { kind: "info", title: "Your work will not be saved", body: "This browser is blocking storage, so changes will be lost when the tab closes.", refs: [] }; return; }
    if (!raw) return;
    const reset = (why: string) => { try { this.storage!.removeItem(STORE_KEY); } catch {} this.note = { kind: "reset", title: "Saved work was reset", body: why, refs: [] }; };
    let data: any;
    try { data = JSON.parse(raw); } catch { return reset("The saved session could not be read, so the sample project was loaded instead."); }
    if (data?.version !== STORE_VERSION) return reset("It was saved by an older version of the playground that this version cannot read.");
    if (data.project !== (this.project.name ?? "")) return;
    // UT-2: when the sample project itself has changed since this was saved (for example, new rules),
    // start from the new sample instead of restoring a session built on the old one.
    const outdated = data.sample !== undefined
      ? data.sample !== sampleFingerprint(this.project)
      : !sameIds(data.rules, this.project.rules);
    if (outdated) {
      try { this.storage!.removeItem(STORE_KEY); } catch {}
      this.note = { kind: "reset", title: "The sample was updated", body: "It changed since your last visit, so it was loaded fresh. Your earlier edits were not kept.", refs: [] };
      return;
    }
    if (checkRules(data.rules).length || checkSpec(data.spec).length || !data.context) return reset("The saved session was damaged, so the sample project was loaded instead.");
    this.rules = data.rules;
    if (data.base && !checkSpec(data.base).length) this.base = data.base;
    this.context = { ...this.context, ...data.context };
    const report = validate(data.spec, this.rules, { context: this.context, catalog: this.project.catalog });
    const res = apply(null, data.spec, report, data.origin ?? "resolve");
    if (res.applied) { this.applied = res.state; this.flagged = null; }
    else { this.applied = { spec: data.spec, report, origin: data.origin ?? "resolve" }; this.flagged = report; }
    const failing = this.flagged?.verdicts.filter(v => v.status === "fail") ?? [];
    this.note = failing.length
      ? { kind: "flagged", title: "Restored your last session. The layout breaks a rule", body: `${failing.map(v => v.ruleName).join(", ")}: ${failing[0]!.reason} Re-resolve to find a layout that passes, or reset the rule.`, refs: failing.flatMap(v => v.elements) }
      : { kind: "restored", title: "Restored your last session", body: "Your rules, context and layout are as you left them.", refs: [] };
  }

  /* ---------------- internals ---------------- */

  /** Rules the shown layout fails right now (empty when it passes). */
  private failingIds(): Set<string> {
    return new Set(this.flagged ? this.flagged.verdicts.filter(v => v.status === "fail").map(v => v.ruleId) : []);
  }

  /** " Spacing scale only was already failing before; Re-resolve fixes it." when an edit also hit an old failure. */
  private alreadyFailing(failing: Verdict[], added: Verdict[]): string {
    const old = failing.filter(v => !added.includes(v));
    if (!old.length || !added.length) return "";
    return ` ${old.map(v => v.ruleName).join(", ")} was already failing before; Re-resolve fixes ${old.length === 1 ? "it" : "them"}.`;
  }

  private input() { return { catalog: this.project.catalog, rules: this.rules, spec: this.base }; }

  private recheck(label: string) {
    const report = validate(this.applied.spec, this.rules, { context: this.context, catalog: this.project.catalog });
    this.validated("resolve", report.ok, report, true);
    if (report.ok) {
      const res = apply(this.applied, this.applied.spec, report, this.applied.origin);
      if (res.applied) this.applied = res.state;
      this.flagged = null;
      this.note = { kind: "rule", title: "Rule updated", body: `All ${report.counts.pass} active rules pass on the current layout.`, refs: [] };
      this.log("rule", label);
    } else {
      this.flagged = report;
      const failing = report.verdicts.filter(v => v.status === "fail");
      this.note = { kind: "flagged", title: "The current layout now breaks a rule",
        body: `${failing.map(v => v.ruleName).join(", ")}: ${failing[0]!.reason} Re-resolve to find a layout that passes, or undo the change.`, refs: failing.flatMap(v => v.elements) };
      this.log("rule", label, false);
    }
  }

  validated(origin: Origin, ok: boolean, report: Report, visitorCaused: boolean) {
    this.track("layout_validated", { origin, result: ok ? "pass" : "fail", failing_rule_types: [...new Set(report.verdicts.filter(v => v.status === "fail").map(v => v.ruleType))], visitor_caused: visitorCaused });
  }

  private log(origin: HistoryEntry["origin"], label: string, ok = !this.flagged) {
    this.history.push({ n: this.history.length + 1, ok, origin, label, at: this.now() });
    if (this.history.length > 40) this.history.shift();
  }

  private checkpoint() {
    this.undoStack.push(this.snapshot());
    if (this.undoStack.length > UNDO_LIMIT) this.undoStack.shift();
    this.redoStack = [];
  }

  private snapshot(): Snapshot { return structuredClone({ rules: this.rules, context: this.context, applied: this.applied, flagged: this.flagged, base: this.base, suggestedBy: this.suggestedBy }); }

  private travel(from: Snapshot[], to: Snapshot[], label: string) {
    const s = from.pop(); if (!s) return;
    to.push(this.snapshot());
    this.rules = s.rules; this.context = s.context; this.applied = s.applied; this.flagged = s.flagged; this.base = s.base; this.suggestedBy = s.suggestedBy;
    this.note = { kind: "info", title: label, body: "Rules, context and layout are back to the previous step.", refs: [] };
    this.log(this.applied.origin, label);
    this.commit();
  }

  private commit() { this.save(); this.emit(); }
  private emit() { for (const f of this.listeners) f(); }
}

/* ---------------- sample fingerprint ---------------- */

/** A short hash of the sample's rules and layout, to tell when a saved session was built on an older sample. */
export function sampleFingerprint(p: Project): string {
  const text = JSON.stringify({ rules: p.rules, spec: p.spec });
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}
const sameIds = (a: unknown, b: Rule[]) =>
  Array.isArray(a) && a.length === b.length && a.every((r: any, i) => r?.id === b[i]!.id);

/* ---------------- change note wording ---------------- */

const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);
export const describeCtx = (c: Context) => `a ${c.network} network and a ${c.audience} audience`;

function adaptNote(ctx: Context, changes: VariantChange[], kb: number, project: Project, title?: string): Note {
  if (!changes.length) return { kind: "adapted", title: title ?? `Nothing to change for ${describeCtx(ctx)}`, body: "The current layout already suits this context, and every rule passes.", refs: [] };
  const label = (t: string) => project.catalog.components[t]?.label ?? t;
  const groups = new Map<string, VariantChange[]>();
  for (const c of changes) { const k = `${label(c.type)}|${c.from}|${c.to}`; groups.set(k, [...(groups.get(k) ?? []), c]); }
  const parts = [...groups.entries()].map(([k, cs]) => {
    const [noun, from, to] = k.split("|");
    return `${cs.length === 1 ? `The ${noun}` : `${cs.length} ${noun}s`} switched from ${from ?? "default"} to ${to}`;
  });
  return { kind: "adapted", title: title ?? `Adapted for ${describeCtx(ctx)}`, body: `${parts.join(". ")}. Page weight is now about ${kb} KB.`, refs: changes.map(c => c.id) };
}
