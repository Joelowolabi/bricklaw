import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";
import type { Plugin } from "vite";

const core = fileURLToPath(new URL("../../packages/core/src/index.ts", import.meta.url));

/* Dev-only /api/suggest. In production the same handler runs as a serverless function. */
function suggestDev(): Plugin {
  return {
    name: "bricklaw-suggest-dev",
    configureServer(server) {
      server.middlewares.use("/api/suggest", async (req, res) => {
        const { handleSuggest, MemoryCapStore } = await server.ssrLoadModule("/server/suggest.ts");
        const g = globalThis as any;
        g.__bricklawCaps ??= new MemoryCapStore();
        const chunks: Buffer[] = [];
        for await (const c of req) chunks.push(c as Buffer);
        const request = new Request(`http://localhost${req.url ?? ""}`, {
          method: req.method, body: req.method === "POST" ? Buffer.concat(chunks) : undefined,
          headers: Object.entries(req.headers).flatMap(([k, v]) => (typeof v === "string" ? [[k, v]] : [])) as [string, string][],
        });
        const response: Response = await handleSuggest(request, {
          apiKey: process.env.ANTHROPIC_API_KEY, model: process.env.SUGGEST_MODEL, effort: process.env.SUGGEST_EFFORT as any,
          dailyCap: Number(process.env.SUGGEST_DAILY_CAP ?? 300), perClientCap: Number(process.env.SUGGEST_CLIENT_CAP ?? 10),
          allowedOrigins: [], store: g.__bricklawCaps,
        });
        res.statusCode = response.status;
        response.headers.forEach((v, k) => res.setHeader(k, v));
        res.end(Buffer.from(await response.arrayBuffer()));
      });
    },
  };
}

/* `vite preview` sends the same security headers as production (vercel.json), so the browser tests catch anything the policy would block. */
function productionHeaders(): Record<string, string> {
  const cfg = JSON.parse(readFileSync(fileURLToPath(new URL("../../vercel.json", import.meta.url)), "utf8"));
  const all = (cfg.headers ?? []).find((h: { source: string }) => h.source === "/(.*)");
  return Object.fromEntries((all?.headers ?? []).map((h: { key: string; value: string }) => [h.key, h.value]));
}

export default defineConfig({
  plugins: [suggestDev()],
  resolve: { alias: { "@bricklaw/core": core } },
  server: { port: 5173, strictPort: true },
  preview: { port: 4175, strictPort: true, headers: productionHeaders() },
  build: { target: "es2022", sourcemap: true },
  test: { environment: "node", include: ["test/**/*.test.ts"] },
});
