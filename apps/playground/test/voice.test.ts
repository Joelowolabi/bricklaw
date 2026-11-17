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

const sample = () => parseProject(readFileSync(fileURLToPath(new URL("../public/samples/mama-titi.json", import.meta.url)), "utf8"), "mama-titi.json");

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
    ["make the checkout bigger", { kind: "resize", dir: 1, steps: 1, target: { type: "CheckoutBar", nth: 0 } }],
    ["move it up", { kind: "move", to: "up" }],
    ["move the second dish down", { kind: "move", to: "down", target: { type: "DishCard", nth: 1 } }],
    ["to the top", { kind: "move", to: "top" }],
    ["tighter spacing", { kind: "spacing", dir: -1 }],
    ["give it more breathing room", { kind: "spacing", dir: 1 }],
    ["slow network", { kind: "network", value: "slow" }],
    ["go offline", { kind: "network", value: "offline" }],
    ["expert", { kind: "audience", value: "expert" }],
    ["make it calmer", { kind: "example", id: "calmer" }],
    ["cheapest first", { kind: "example", id: "cheapest-first" }],
    ["select the header", { kind: "select", type: "Header", nth: 0 }],
    ["last dish", { kind: "select", type: "DishCard", nth: -1 }],
    ["next", { kind: "select-step", dir: 1 }],
    ["undo", { kind: "undo" }],
    ["fix it", { kind: "reresolve" }],
  ])("%s", (text, expected) => {
    expect(parseCommand(text)).toEqual(expected);
  });

  it("leaves open-ended requests for the AI", () => {
    expect(parseCommand("Make this feel like a premium desktop app with frosted glass")).toBeNull();
    expect(parseCommand("Put the most popular dishes where people look first")).toBeNull();
  });
});

describe("runCommand: instant lane", () => {
  it("'bigger' on the selected button steps to the next allowed size, checked by the rules", () => {
    const r = rig();
    r.host.select("add-1");
    const res = runCommand("bigger", r.host);
    expect(res).toMatchObject({ lane: "instant", ok: true, command: "bigger" });
    expect(r.s.applied.spec.elements["add-1"]!.props!.size).toBe(36);
    expect(r.s.applied.origin).toBe("voice");
    expect(res.ms).toBeLessThan(50);                     // instant: no network, no model
  });

  it("'this' is the element under the hand when pointing, and it becomes the selection", () => {
    const r = rig({ pointed: "add-2" });
    runCommand("much bigger", r.host);
    expect(r.sel()).toBe("add-2");
    expect(r.s.applied.spec.elements["add-2"]!.props!.size).toBe(40);
  });

  it("a named target wins over the selection", () => {
    const r = rig();
    r.host.select("add-1");
    const res = runCommand("move the third dish to the top", r.host);
    expect(res).toMatchObject({ ok: true });
    expect(r.s.applied.spec.elements.dishes!.children![0]).toBe("dish-3");
  });

  it("a move that breaks a rule is refused, with the rule named", () => {
    const r = rig();
    const res = runCommand("move the checkout up", r.host);
    expect(res).toMatchObject({ lane: "instant", ok: false });
    expect(res.message).toMatch(/Total before checkout/);
  });

  it("tighter spacing steps every gap down one value on the scale", () => {
    const r = rig();
    const res = runCommand("tighter spacing", r.host);
    expect(res).toMatchObject({ ok: true });
    for (const el of Object.values(r.s.applied.spec.elements)) if (typeof el.props?.gap === "number") expect([4, 8, 12, 16, 24, 32]).toContain(el.props.gap);
    expect(r.s.report.ok).toBe(true);
  });

  it("context and history commands work", () => {
    const r = rig();
    expect(runCommand("slow network", r.host)).toMatchObject({ ok: true });
    expect(r.s.context.network).toBe("slow");
    expect(runCommand("undo", r.host)).toMatchObject({ ok: true });
    expect(r.s.context.network).toBe("fast");
  });

  it("says what to do when there is no target", () => {
    const r = rig();
    expect(runCommand("bigger", r.host)).toMatchObject({ ok: false, message: expect.stringMatching(/Point at an element/) });
  });

  it("stops at the largest allowed size instead of going past it", () => {
    const r = rig();
    r.host.select("add-1");
    for (let i = 0; i < 12; i++) runCommand("much bigger", r.host);
    expect(r.s.applied.spec.elements["add-1"]!.props!.size).toBe(96);
    expect(runCommand("bigger", r.host)).toMatchObject({ ok: false, message: expect.stringMatching(/largest allowed/) });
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
