#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { parseProject, BricklawInputError, checkContext } from "./project.js";
import { validate } from "./validate.js";
import { resolve } from "./resolve.js";
import type { Context, Report } from "./types.js";

const HELP = `Usage: bricklaw validate <project.json> [options]

Checks the project's layout against its rules and prints one verdict per rule.

Options
  --audience <novice|regular|expert>   Override the project's audience level
  --network  <fast|slow|offline>       Override the project's network tier
  --resolve                            Choose variants for the context first, as the playground does
  --json                               Print the report as JSON
  --help                               Show this help

Exit codes: 0 all rules pass · 1 a rule fails · 2 the input could not be read`;

export function run(argv: string[], out: (s: string) => void = s => process.stdout.write(s + "\n"), err: (s: string) => void = s => process.stderr.write(s + "\n")): number {
  const args = [...argv];
  if (!args.length || args.includes("--help") || args.includes("-h")) { out(HELP); return args.length ? 0 : 2; }
  const cmd = args.shift();
  if (cmd !== "validate") { err(`Unknown command "${cmd}". Run "bricklaw --help".`); return 2; }

  let file: string | undefined, audience: string | undefined, network: string | undefined, json = false, doResolve = false;
  while (args.length) {
    const a = args.shift()!;
    if (a === "--audience") audience = args.shift();
    else if (a === "--network") network = args.shift();
    else if (a === "--json") json = true;
    else if (a === "--resolve") doResolve = true;
    else if (a.startsWith("--")) { err(`Unknown option ${a}. Run "bricklaw --help".`); return 2; }
    else file = a;
  }
  if (!file) { err("Give a project file: bricklaw validate project.json"); return 2; }

  let text: string;
  try { text = readFileSync(file, "utf8"); }
  catch { err(`${file}: cannot read this file.`); return 2; }

  try {
    const project = parseProject(text, file);
    const context: Context = { ...project.context, ...(audience ? { audience } : {}), ...(network ? { network } : {}) } as Context;
    const ctxIssues = checkContext(context, "--options");
    if (ctxIssues.length) { err(`${ctxIssues[0]!.path}: ${ctxIssues[0]!.message}`); return 2; }

    const spec = doResolve ? resolve(project, context).spec : project.spec;
    const report = validate(spec, project.rules, { context, catalog: project.catalog });
    if (json) out(JSON.stringify({ context, report }, null, 2));
    else print(report, project.name ?? basename(file), context, out);
    return report.ok ? 0 : 1;
  } catch (e) {
    if (e instanceof BricklawInputError) { err(e.message); return 2; }
    throw e;
  }
}

function print(report: Report, name: string, ctx: Context, out: (s: string) => void) {
  const color = process.stdout.isTTY && !process.env.NO_COLOR;
  const paint = (code: string, s: string) => (color ? `\x1b[${code}m${s}\x1b[0m` : s);
  const mark = { pass: paint("32", "PASS"), fail: paint("31", "FAIL"), off: paint("2", "OFF ") };
  out(`Bricklaw · ${name} · network ${ctx.network}, audience ${ctx.audience}`);
  out("");
  for (const s of report.structure) out(`${paint("31", "MALFORMED")}  ${s}`);
  const w = Math.max(...report.verdicts.map(v => v.ruleId.length), 4);
  for (const v of report.verdicts) {
    const els = v.elements.length && v.status === "fail" ? paint("2", `  [${v.elements.map(e => "#" + e).join(" ")}]`) : "";
    out(`${mark[v.status]}  ${v.ruleId.padEnd(w)}  ${v.reason}${els}`);
  }
  const { pass, fail, off } = report.counts;
  out("");
  out(`${report.verdicts.length} rules: ${pass} pass, ${fail} fail${off ? `, ${off} off` : ""}${report.structure.length ? ", layout malformed" : ""}.`);
}

const invokedDirectly = process.argv[1] && /cli\.(js|ts)$/.test(process.argv[1]);
if (invokedDirectly) process.exitCode = run(process.argv.slice(2));
