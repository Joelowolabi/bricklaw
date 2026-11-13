import { describe, expect, it } from "vitest";
import { mkdtempSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkRule, parseProject, BricklawInputError, validate } from "../src/index.js";
import { run } from "../src/cli.js";
import { FIXTURE, ctx, loadSample } from "./helpers.js";

const tmp = mkdtempSync(join(tmpdir(), "bricklaw-"));
const write = (name: string, text: string) => { const f = join(tmp, name); writeFileSync(f, text); return f; };
const cli = (...args: string[]) => { const out: string[] = [], err: string[] = []; const code = run(args, s => out.push(s), s => err.push(s)); return { code, out: out.join("\n"), err: err.join("\n") }; };

describe("PR-04 rule parameters", () => {
  it("rejects out-of-range values and states the accepted range", () => {
    expect(checkRule({ id: "x", type: "count-limit", match: { type: "Button" }, max: 120 })[0]!.message).toBe("Enter a whole number from 0 to 99.");
    expect(checkRule({ id: "x", type: "count-limit", match: { type: "Button" }, max: 1.5 })[0]!.path).toBe("rule.max");
    expect(checkRule({ id: "x", type: "count-limit", match: { type: "Button" }, min: 3, max: 1 })[0]!.message).toMatch(/minimum \(3\) is above/);
    expect(checkRule({ id: "x", type: "allowed-values", match: { type: "Stack" }, prop: "gap" })[0]!.message).toMatch(/list of values, or a min and max/);
    expect(checkRule({ id: "x", type: "context-condition", when: { network: "4g" }, match: { type: "Card" }, effect: "forbid" })[0]!.message).toBe("Use one of: fast, slow, offline.");
    expect(checkRule({ id: "x", type: "bogus" })[0]!.path).toBe("rule.type");
  });
  it("accepts every rule in the sample project", () => {
    for (const r of loadSample().rules) expect(checkRule(r)).toEqual([]);
  });
});

describe("TR-S1 hostile and malformed files", () => {
  it("names the line and column of broken JSON", () => {
    const text = '{\n  "schemaVersion": 1,\n  "rules": [ ,\n}';
    try { parseProject(text, "p.json"); throw new Error("should have thrown"); }
    catch (e) { expect(e).toBeInstanceOf(BricklawInputError); expect((e as BricklawInputError).location).toMatch(/^line 3, column \d+$/); }
  });
  it("names the path of a wrong value", () => {
    const p = loadSample(); (p.rules[0] as any).max = -1;
    expect(() => parseProject(JSON.stringify(p), "p.json")).toThrow(/p\.json: rules\[0\]\.max: Enter a whole number from 0 to 99/);
  });
  it("refuses prototype-polluting keys and never executes anything", () => {
    const p = loadSample();
    const text = JSON.stringify(p).replace('"screen":{"type":"Screen"', '"__proto__":{"polluted":true},"screen":{"type":"Screen"');
    expect(() => parseProject(text)).toThrow(/__proto__/);
    expect(({} as any).polluted).toBeUndefined();
    const code = loadSample(); (code.rules[0] as any).match = { type: "Button", props: { variant: { toString: "() => process.exit(1)" } } };
    expect(() => parseProject(JSON.stringify(code))).toThrow(/Must be a plain value/);
  });
  it("rejects an unknown schema version", () => {
    const p: any = loadSample(); p.schemaVersion = 9;
    expect(() => parseProject(JSON.stringify(p))).toThrow(/schema version 9/);
  });
});

describe("T-08 command line (PR-16)", () => {
  it("prints a verdict per rule and exits 0 when all pass", () => {
    const r = cli("validate", FIXTURE);
    expect(r.code).toBe(0);
    expect(r.out).toMatch(/10 rules: 10 pass, 0 fail\./);
  });
  it("exits 1 when a rule fails, and names the elements", () => {
    const r = cli("validate", FIXTURE, "--network", "slow");
    expect(r.code).toBe(1);
    expect(r.out).toMatch(/FAIL\s+no-heavy-media .*\[#promo #dish-1 #dish-2 #dish-3\]/);
  });
  it("--resolve chooses variants first, as the playground does", () => {
    expect(cli("validate", FIXTURE, "--network", "slow", "--resolve").code).toBe(0);
  });
  it("exits 2 with a located message for a malformed file", () => {
    const f = write("broken.json", '{ "schemaVersion": 1, ');
    const r = cli("validate", f);
    expect(r.code).toBe(2);
    expect(r.err).toMatch(/broken\.json: line 1, column \d+: Invalid JSON/);
  });
  it("exits 2 for a bad option value", () => {
    expect(cli("validate", FIXTURE, "--network", "4g").code).toBe(2);
  });
  it("--json gives the same report as calling validate() directly", () => {
    const p = loadSample();
    const direct = validate(p.spec, p.rules, { context: ctx({ network: "slow" }), catalog: p.catalog });
    const viaCli = JSON.parse(cli("validate", FIXTURE, "--network", "slow", "--json").out).report;
    expect(viaCli).toEqual(direct);
    expect(readFileSync(FIXTURE, "utf8")).toContain('"schemaVersion": 1');
  });
});
