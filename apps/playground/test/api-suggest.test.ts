/* The public demo's function (api/suggest.ts) must never use a server key,
   and must refuse other websites once ALLOWED_ORIGINS is set. The tests set
   the environment themselves, so they pass the same way locally and inside
   Vercel's build (which has ALLOWED_ORIGINS set for the live site). */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseProject } from "@bricklaw/core";
import { POST } from "../../../api/suggest";

const sample = () => parseProject(readFileSync(fileURLToPath(new URL("./fixtures/mama-titi.json", import.meta.url)), "utf8"), "mama-titi.json");
const body = () => { const p = sample(); return JSON.stringify({ requestId: "r1", intent: "Put the cheapest dishes first", project: { catalog: p.catalog, rules: p.rules, context: p.context, spec: p.spec } }); };
const req = (origin?: string) => new Request("http://x/api/suggest", { method: "POST", headers: { "content-type": "application/json", ...(origin ? { origin } : {}) }, body: body() });

const KEYS = ["ANTHROPIC_API_KEY", "ALLOWED_ORIGINS"] as const;

describe("public suggest function", () => {
  const saved: Partial<Record<(typeof KEYS)[number], string>> = {};
  beforeEach(() => { for (const k of KEYS) { saved[k] = process.env[k]; delete process.env[k]; } });
  afterEach(() => { for (const k of KEYS) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; } });

  it("asks for the visitor's own key, even when a server key is set in the environment", async () => {
    process.env.ANTHROPIC_API_KEY = "sk-ant-server-key-that-must-not-be-used";
    const res = await POST(req());
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: "unavailable", detail: "own_key_required" });
  });

  it("refuses other websites when ALLOWED_ORIGINS is set, and still asks the site itself for a key", async () => {
    process.env.ALLOWED_ORIGINS = "https://bricklaw.vercel.app";
    expect((await POST(req("https://elsewhere.example"))).status).toBe(403);
    expect((await POST(req())).status).toBe(403);                     // no origin at all: refused too
    const own = await POST(req("https://bricklaw.vercel.app"));
    expect(own.status).toBe(503);
    expect(await own.json()).toEqual({ error: "unavailable", detail: "own_key_required" });
  });
});
