/* The public demo's function (api/suggest.ts) must never use a server key. */
import { afterEach, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseProject } from "@bricklaw/core";
import { POST } from "../../../api/suggest";

const sample = () => parseProject(readFileSync(fileURLToPath(new URL("../public/samples/mama-titi.json", import.meta.url)), "utf8"), "mama-titi.json");
const body = () => { const p = sample(); return JSON.stringify({ requestId: "r1", intent: "Put the cheapest dishes first", project: { catalog: p.catalog, rules: p.rules, context: p.context, spec: p.spec } }); };
const req = () => new Request("http://x/api/suggest", { method: "POST", headers: { "content-type": "application/json" }, body: body() });

describe("public suggest function", () => {
  const saved = process.env.ANTHROPIC_API_KEY;
  afterEach(() => { if (saved === undefined) delete process.env.ANTHROPIC_API_KEY; else process.env.ANTHROPIC_API_KEY = saved; });

  it("asks for the visitor's own key, even when a server key is set in the environment", async () => {
    process.env.ANTHROPIC_API_KEY = "sk-ant-server-key-that-must-not-be-used";
    const res = await POST(req());
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: "unavailable", detail: "own_key_required" });
  });
});
