import { hashSpec } from "./hash.js";
import type { Report, Spec } from "./types.js";

export type Origin = "resolve" | "suggest" | "manual" | "gesture" | "voice" | "import";

export interface Applied {
  spec: Spec;
  report: Report;
  origin: Origin;
}

export type ApplyResult =
  | { applied: true; state: Applied }
  | { applied: false; state: Applied | null; reason: string; failing: string[] };

/**
 * The single gate to an applied layout (TRD §2).
 * A proposed spec becomes the applied one only if its report passes and the
 * report was produced for exactly this spec. Otherwise the current state is
 * returned unchanged, with the reason.
 */
export function apply(current: Applied | null, proposed: Spec, report: Report, origin: Origin): ApplyResult {
  if (report.specHash !== hashSpec(proposed)) {
    return { applied: false, state: current, reason: "The report was made for a different layout.", failing: [] };
  }
  if (!report.ok) {
    const failing = report.verdicts.filter(v => v.status === "fail").map(v => v.ruleId);
    const reason = report.structure.length
      ? `The layout is malformed: ${report.structure[0]}`
      : `${failing.length} rule${failing.length === 1 ? "" : "s"} failed: ${failing.join(", ")}.`;
    return { applied: false, state: current, reason, failing };
  }
  return { applied: true, state: { spec: structuredClone(proposed), report, origin } };
}
