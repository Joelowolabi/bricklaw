/* Vercel function for the public demo: POST /api/suggest.
   Own-key only, on purpose: no server key is ever passed, even if one is set in the
   project's environment, so the demo can never spend the owner's money. Visitors who
   add their own Anthropic key get live suggestions; everyone else gets a clear
   "use your own key" message and the prepared examples. */
import { handleSuggest, MemoryCapStore } from "../apps/playground/server/suggest.js";

const store = new MemoryCapStore();

export async function POST(request: Request): Promise<Response> {
  return handleSuggest(request, {
    apiKey: undefined,
    model: process.env.SUGGEST_MODEL,
    // Set ALLOWED_ORIGINS to the site's own URL(s), comma-separated, so other sites can't use this function.
    allowedOrigins: (process.env.ALLOWED_ORIGINS ?? "").split(",").map(s => s.trim()).filter(Boolean),
    // Caps only apply to the shared-key path, which this function never uses.
    dailyCap: 0,
    perClientCap: 0,
    store,
  });
}
