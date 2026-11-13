/* MS-6 analytics check (TRD §7): events that the end-to-end browser run cannot
   trigger without a camera or a download are asserted here on the session. */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseProject } from "@bricklaw/core";
import { Session } from "../src/session";
import { reorder } from "../src/edit";

const sample = () => parseProject(readFileSync(fileURLToPath(new URL("../public/samples/mama-titi.json", import.meta.url)), "utf8"), "mama-titi.json");
const tracked = () => { const ev: { name: string; props?: Record<string, unknown> }[] = []; return { ev, track: (name: string, props?: Record<string, unknown>) => ev.push({ name, props }) }; };

describe("EV-10 gesture_committed", () => {
  it("a gesture move reports kind and result, and EV-05 carries origin gesture", () => {
    const { ev, track } = tracked();
    const s = Session.start(sample(), { track });
    s.proposeEdit(reorder(s.applied.spec, "dish-3", 0), "move", "Moved dish", "gesture");
    expect(ev.find(e => e.name === "gesture_committed")!.props).toEqual({ kind: "move", result: "applied" });
    expect(ev.filter(e => e.name === "layout_validated").at(-1)!.props).toMatchObject({ origin: "gesture", result: "pass", visitor_caused: true });
  });

  it("a gesture move that breaks a rule reports reverted", () => {
    const { ev, track } = tracked();
    const s = Session.start(sample(), { track });
    s.proposeEdit(reorder(s.applied.spec, "checkout", 0), "move", "Moved checkout", "gesture");
    expect(ev.find(e => e.name === "gesture_committed")!.props).toEqual({ kind: "move", result: "reverted" });
  });
});

describe("EV-04 rule_edited for all rules at once", () => {
  it("one event and one undo step", () => {
    const { ev, track } = tracked();
    const s = Session.start(sample(), { track });
    s.setAllRulesEnabled(false);
    expect(ev.filter(e => e.name === "rule_edited")).toEqual([{ name: "rule_edited", props: { rule_type: "all", action: "disabled" } }]);
    expect(s.report.counts.pass).toBe(0);
    s.undo();
    expect(s.rules.every(r => r.enabled !== false)).toBe(true);
  });
});
