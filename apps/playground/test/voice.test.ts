/* Voice and typed commands: the instant lane and the AI fallback. */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseProject } from "@bricklaw/core";
import { Session } from "../src/session";
import { applyPatch } from "../src/patch";
import { EXAMPLES } from "../src/examples";
import { parseCommand } from "../src/voice/commands";
import { runCommand, type VoiceHost } from "../src/voice/runner";

const sample = () => parseProject(readFileSync(fileURLToPath(new URL("../public/samples/finance.json", import.meta.url)), "utf8"), "finance.json");

function rig(opts: { pointed?: string | null } = {}) {
  const s = Session.start(sample());
  let selected: string | null = null;
  const asked: string[] = [];
  const host: VoiceHost = {
    session: () => s,
    selected: () => selected,
    select: id => { selected = id; },
    pointed: () => opts.pointed ?? null,
    edit: (next, kind, label) => s.proposeEdit(next, kind, label, "voice"),
    runExample: id => {
      const x = EXAMPLES.find(e => e.id === id)!;
      const { spec } = applyPatch(s.applied.spec, s.project.catalog, x.build(s.applied.spec));
      s.applySuggestion(spec, x.build(s.applied.spec).summary, "example", false);
    },
    suggest: text => { asked.push(text); },
  };
  return { s, host, asked, sel: () => selected };
}


describe("parseCommand", () => {
  it.each([
    ["Bigger", { kind: "resize", dir: 1, steps: 1 }],
    ["Can you make it a bit bigger, please?", { kind: "resize", dir: 1, steps: 1 }],
    ["much smaller", { kind: "resize", dir: -1, steps: 2 }],
    ["make the chart bigger", { kind: "resize", dir: 1, steps: 1, target: { type: "SpendingChart", nth: 0 } }],
    ["move it up", { kind: "move", to: "up" }],
    ["move the balance card down", { kind: "move", to: "down", target: { type: "BalanceCard", nth: 0 } }],
    ["to the top", { kind: "move", to: "top" }],
    ["tighter spacing", { kind: "spacing", dir: -1 }],
    ["give it more breathing room", { kind: "spacing", dir: 1 }],
    ["slow network", { kind: "network", value: "slow" }],
    ["go offline", { kind: "network", value: "offline" }],
    ["expert", { kind: "audience", value: "expert" }],
    ["make it calmer", { kind: "example", id: "calmer" }],
    ["chart first", { kind: "example", id: "chart-first" }],
    ["select the header", { kind: "select", type: "Header", nth: 0 }],
    ["the send button", { kind: "select", type: "Button", nth: 0 }],
    ["the nav bar", { kind: "select", type: "NavBar", nth: 0 }],
    ["next", { kind: "select-step", dir: 1 }],
    ["undo", { kind: "undo" }],
    ["fix it", { kind: "reresolve" }],
    ["remove it", { kind: "remove" }],
    ["delete the insight card", { kind: "remove", target: { type: "Insight", nth: 0 } }],
  ])("%s", (text, expected) => {
    expect(parseCommand(text)).toEqual(expected);
  });

  it("leaves open-ended requests for the AI", () => {
    expect(parseCommand("Make this feel like a premium desktop app with frosted glass")).toBeNull();
    expect(parseCommand("Put the things people check every day where they look first")).toBeNull();
  });
});

describe("runCommand: instant lane", () => {
  it("'bigger' on the selected button steps to the next allowed size, checked by the rules", () => {
    const r = rig();
    r.host.select("send");
    const res = runCommand("bigger", r.host);
    expect(res).toMatchObject({ lane: "instant", ok: true, command: "bigger" });
    expect(r.s.applied.spec.elements.send!.props!.size).toBe(56);
    expect(r.s.applied.origin).toBe("voice");
    expect(res.ms).toBeLessThan(50);                     // instant: no network, no model
  });

  it("'this' is the element under the hand when pointing, and it becomes the selection", () => {
    const r = rig({ pointed: "request" });
    runCommand("much bigger", r.host);
    expect(r.sel()).toBe("request");
    expect(r.s.applied.spec.elements.request!.props!.size).toBe(64);
  });

  it("'bigger' on a free card grows it two grid steps, until it would overlap", () => {
    const r = rig();
    expect(runCommand("make the chart bigger", r.host)).toMatchObject({ ok: true });
    expect(r.s.applied.spec.elements.spending!.props!.h).toBe(168);      // now touches the insight card: allowed
    const res = runCommand("make the chart bigger", r.host);
    expect(res).toMatchObject({ ok: false });
    expect(res.message).toMatch(/No overlaps/);
    expect(r.s.applied.spec.elements.spending!.props!.h).toBe(168);
  });

  it("'move up' swaps a card with the one above it, keeping the gap", () => {
    const r = rig();
    r.host.select("send");
    const res = runCommand("move the chart up", r.host);
    expect(res).toMatchObject({ ok: true });
    expect(r.sel()).toBe("spending");                    // a named target wins over the selection
    expect(r.s.applied.spec.elements.spending!.props!.y).toBe(232);
    expect(r.s.applied.spec.elements.actions!.props!.y).toBe(400);
    expect(r.s.report.ok).toBe(true);
  });

  it("a move that breaks a rule is refused, with the rule named", () => {
    const r = rig();
    const nav = runCommand("move the nav bar up", r.host);
    expect(nav).toMatchObject({ lane: "instant", ok: false });
    expect(nav.message).toMatch(/Nav at the bottom/);
    const top = runCommand("move the chart to the top", r.host);
    expect(top).toMatchObject({ ok: false });
    expect(top.message).toMatch(/Header on top/);
    expect(r.s.applied.spec.elements.spending!.props!.y).toBe(320);   // unchanged
  });

  it("tighter spacing closes the gaps between cards by one grid step, and keeps the nav pinned", () => {
    const r = rig();
    const res = runCommand("tighter spacing", r.host);
    expect(res).toMatchObject({ ok: true });
    const el = r.s.applied.spec.elements;
    expect(el.balance!.props!.y).toBe(72);
    expect(el.nav!.props!.y).toBe(704);
    expect(el.actions!.props!.gap).toBe(8);
    expect(r.s.report.ok).toBe(true);
  });

  it("context and history commands work", () => {
    const r = rig();
    expect(runCommand("slow network", r.host)).toMatchObject({ ok: true });
    expect(r.s.context.network).toBe("slow");
    expect(r.s.applied.spec.elements.spending!.props!.variant).toBe("summary");   // no heavy chart on a slow network
    expect(runCommand("undo", r.host)).toMatchObject({ ok: true });
    expect(r.s.context.network).toBe("fast");
  });

  it("runs the prepared examples", () => {
    const r = rig();
    expect(runCommand("chart first", r.host)).toMatchObject({ ok: true });
    expect(r.s.applied.spec.elements.spending!.props!.y).toBe(80);
    expect(r.s.applied.spec.elements.balance!.props!.y).toBe(248);
  });

  it("says what to do when there is no target", () => {
    const r = rig();
    expect(runCommand("bigger", r.host)).toMatchObject({ ok: false, message: expect.stringMatching(/Point at an element/) });
  });

  it("stops at the largest allowed size instead of going past it", () => {
    const r = rig();
    r.host.select("send");
    for (let i = 0; i < 12; i++) runCommand("much bigger", r.host);
    expect(r.s.applied.spec.elements.send!.props!.size).toBe(96);
    expect(runCommand("bigger", r.host)).toMatchObject({ ok: false, message: expect.stringMatching(/largest allowed/) });
  });
});

describe("runCommand: remove", () => {
  it("removes a named card through the rules, and says when a button is not a card", () => {
    const r = rig();
    expect(runCommand("delete the insight card", r.host)).toMatchObject({ ok: true });
    expect(r.s.applied.spec.elements.insight).toBeUndefined();
    r.host.select("send");
    expect(runCommand("remove it", r.host)).toMatchObject({ ok: false, message: expect.stringMatching(/inside its row/) });
  });
});

describe("runCommand: AI lane", () => {
  it("hands anything it doesn't recognise to the AI, and changes nothing itself", () => {
    const r = rig();
    const before = JSON.stringify(r.s.applied.spec);
    const res = runCommand("Make this feel like a premium desktop app", r.host);
    expect(res.lane).toBe("ai");
    expect(r.asked).toEqual(["Make this feel like a premium desktop app"]);
    expect(JSON.stringify(r.s.applied.spec)).toBe(before);
  });
});
