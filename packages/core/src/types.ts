/* ==========================================================================
   @bricklaw/core types
   The layout spec is json-render's flat format (see docs/spikes/S-4):
   { root, elements: { [id]: { type, props, children } } }.
   Rules are plain data. Nothing in a project file is ever executed.
   ========================================================================== */

export type Primitive = string | number | boolean | null;

export interface Element {
  type: string;
  props?: Record<string, unknown>;
  children?: string[];
}

export interface Spec {
  root: string;
  elements: Record<string, Element>;
}

/* ---------- Catalog: what components exist and how they can vary ---------- */

/** Tags that let the resolver pick a variant for a context. */
export interface VariantTags {
  /** "heavy" variants load media; "light" ones do not. */
  weight?: "light" | "heavy";
  /** "detailed" variants show more information; "simple" ones show less. */
  detail?: "simple" | "detailed";
  /** Estimated transfer size in kilobytes, used for page-weight notes. */
  kb?: number;
}

export interface ComponentDef {
  /** Human name used in verdicts, e.g. "dish card". */
  label?: string;
  variants?: Record<string, VariantTags>;
}

export interface Catalog {
  components: Record<string, ComponentDef>;
}

/* ---------- Context ---------- */

export type Audience = "novice" | "regular" | "expert";
export type Network = "fast" | "slow" | "offline";

export interface Context {
  audience: Audience;
  network: Network;
  /** Whether the network value came from the browser or was set by hand. */
  networkSource?: "detected" | "manual";
}

/* ---------- Rules: six declarative types ---------- */

/** Selects elements by type and, optionally, by exact prop values. */
export interface Match {
  type?: string | string[];
  props?: Record<string, Primitive>;
}

interface RuleBase {
  id: string;
  /** Plain-language name shown in the playground, e.g. "One primary action". */
  name?: string;
  enabled?: boolean;
}

/** No more than `max` (and at least `min`) matching elements per scope. */
export interface CountLimitRule extends RuleBase {
  type: "count-limit";
  match: Match;
  max?: number;
  min?: number;
  /** Count within each element matching this; omitted means the whole layout. */
  scope?: Match;
}

/** Every matching element has a non-empty prop, or a child of a given type. */
export interface RequiredPartRule extends RuleBase {
  type: "required-part";
  match: Match;
  prop?: string;
  childType?: string;
}

/** A prop must come from a set, or fall within a range. Elements without the prop are skipped. */
export interface AllowedValuesRule extends RuleBase {
  type: "allowed-values";
  match: Match;
  prop: string;
  values?: Primitive[];
  min?: number;
  max?: number;
}

/** When the context matches, matching elements are forbidden or required. */
export interface ContextConditionRule extends RuleBase {
  type: "context-condition";
  when: Partial<Pick<Context, "audience" | "network">>;
  match: Match;
  effect: "forbid" | "require";
}

/** Within each scope, every `first` element comes before every `then` element;
    or with `inside`, every `then` element sits inside a `first` element. */
export interface OrderingRule extends RuleBase {
  type: "ordering";
  first: Match;
  then: Match;
  relation?: "before" | "inside";
}

/** Free layouts: an element's box is its numeric props x, y, w and h, measured from the
    root's top-left corner (the root's own w and h are the screen size). Elements
    without a full box are skipped.
    - grid: x, y, w and h are all multiples of `step` (default 8).
    - inside: the box lies fully within the root's w and h.
    - no-overlap: no two matching boxes overlap (touching edges is fine).
    - above: every matching box ends at or above the top of every `other` box. */
export interface PlacementRule extends RuleBase {
  type: "placement";
  match: Match;
  check: "grid" | "inside" | "no-overlap" | "above";
  step?: number;
  other?: Match;
}

export type Rule = CountLimitRule | RequiredPartRule | AllowedValuesRule | ContextConditionRule | OrderingRule | PlacementRule;
export type RuleType = Rule["type"];

/* ---------- Project file ---------- */

export interface Project {
  schemaVersion: 1;
  name?: string;
  catalog: Catalog;
  rules: Rule[];
  context: Context;
  /** The base layout. The resolver chooses variants for it per context. */
  spec: Spec;
}

/* ---------- Report ---------- */

export type VerdictStatus = "pass" | "fail" | "off";

export interface Verdict {
  ruleId: string;
  ruleName: string;
  ruleType: RuleType;
  status: VerdictStatus;
  /** Plain-language explanation, e.g. "2 primary buttons in view, limit 1". */
  reason: string;
  /** Ids of the elements the verdict is about. */
  elements: string[];
}

export interface Report {
  /** True only when the spec is well-formed and no enabled rule fails. */
  ok: boolean;
  verdicts: Verdict[];
  /** Structural problems with the spec itself (missing root, cycles, unknown children). */
  structure: string[];
  counts: { pass: number; fail: number; off: number };
  /** Fingerprint of the spec this report is about. apply() refuses a report for a different spec. */
  specHash: string;
}
