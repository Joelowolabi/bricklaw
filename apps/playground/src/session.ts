/* ==========================================================================
   Playground session: pure state, no DOM. Every path to an applied layout
   goes through core's apply(). Rule edits never silently change the layout:
   if the applied layout stops passing, it is flagged and the user chooses.
   ========================================================================== */
import {
  apply, checkRule, checkRules, checkSpec, resolve, validate, estimateWeight,
  type Applied, type Context, type Project, type Report, type Rule, type Spec, type VariantChange, type Issue, type Origin,
} from "@bricklaw/core";

export const STORE_KEY = "bricklaw:session";
export const STORE_VERSION = 1;
export const UNDO_LIMIT = 20;

export interface StorageLike { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }

export type NoteKind = "adapted" | "kept" | "rule" | "flagged" | "restored" | "reset" | "info";
export interface Note { kind: NoteKind; title: string; body: string; refs: string[] }

export interface HistoryEntry { n: number; ok: boolean; origin: Origin | "rule"; label: string; at: number }

export interface Snapshot { rules: Rule[]; context: Context; applied: Applied; flagged: Report | null }

export type TrackFn = (event: string, props?: Record<string, unknown>) => void;

export interface SessionOptions { storage?: StorageLike | null; track?: TrackFn; now?: () => number }

export class Session {
  project: Project;
  context: Context;
  rules: Rule[];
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

  resetRule(id: string) {
    const original = this.project.rules.find(r => r.id === id);
    if (original) this.updateRule(structuredClone(original));
  }

  /** Offered after a rule edit flags the layout: find a layout that passes the new rules. */
  reResolve(): boolean {
    this.checkpoint();
    const r = resolve(this.input(), this.context, this.applied.spec);
    const res = apply(this.applied, r.spec, r.report, "resolve");
    this.validated("resolve", res.applied, r.report, true);
    if (res.applied) {
      this.applied = res.state; this.flagged = null;
      this.note = r.changes.length ? adaptNote(this.context, r.changes, this.weightKb(), this.project, "Re-resolved for the new rules")
        : { kind: "rule", title: "Re-resolved", body: "All rules pass.", refs: [] };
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

  /* ---------------- persistence (PR-13) ---------------- */

  save() {
    if (!this.storage || !this.storageOk) return;
    const data = { version: STORE_VERSION, project: this.project.name ?? "", rules: this.rules, context: this.context, spec: this.applied.spec, origin: this.applied.origin };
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
    if (checkRules(data.rules).length || checkSpec(data.spec).length || !data.context) return reset("The saved session was damaged, so the sample project was loaded instead.");
    this.rules = data.rules;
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

  private input() { return { catalog: this.project.catalog, rules: this.rules, spec: this.project.spec }; }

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

  private validated(origin: Origin, ok: boolean, report: Report, visitorCaused: boolean) {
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

  private snapshot(): Snapshot { return structuredClone({ rules: this.rules, context: this.context, applied: this.applied, flagged: this.flagged }); }

  private travel(from: Snapshot[], to: Snapshot[], label: string) {
    const s = from.pop(); if (!s) return;
    to.push(this.snapshot());
    this.rules = s.rules; this.context = s.context; this.applied = s.applied; this.flagged = s.flagged;
    this.note = { kind: "info", title: label, body: "Rules, context and layout are back to the previous step.", refs: [] };
    this.log(this.applied.origin, label);
    this.commit();
  }

  private commit() { this.save(); this.emit(); }
  private emit() { for (const f of this.listeners) f(); }
}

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
