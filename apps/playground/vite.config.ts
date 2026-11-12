import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

const core = fileURLToPath(new URL("../../packages/core/src/index.ts", import.meta.url));

export default defineConfig({
  resolve: { alias: { "@bricklaw/core": core } },
  server: { port: 5173, strictPort: true },
  build: { target: "es2022", sourcemap: true },
  test: { environment: "node", include: ["test/**/*.test.ts"] },
});
