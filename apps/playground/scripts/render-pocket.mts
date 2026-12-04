/* Renders the Pocket sample in two contexts into the design-system library page
   (between the pocket:rich and pocket:lite markers), with the playground's own
   renderer, so the library cannot drift from the real sample.
   Run after changing the sample or its renderer:
     node --experimental-strip-types apps/playground/scripts/render-pocket.mts */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "@bricklaw/core";
import { renderLayout } from "../src/render-layout.ts";

const at = (p: string) => fileURLToPath(new URL(p, import.meta.url));
const project = JSON.parse(readFileSync(at("../public/samples/finance.json"), "utf8"));
const page = at("../../../design-system/index.html");
let html = readFileSync(page, "utf8");
for (const [name, ctx] of [["rich", { audience: "expert", network: "fast" }], ["lite", { audience: "novice", network: "slow" }]] as const) {
  const open = `<!-- pocket:${name} -->`, close = `<!-- /pocket:${name} -->`;
  const a = html.indexOf(open), b = html.indexOf(close);
  if (a < 0 || b < a) throw new Error(`Markers for ${name} not found in design-system/index.html`);
  html = html.slice(0, a + open.length) + renderLayout(resolve(project, ctx).spec) + html.slice(b);
}
writeFileSync(page, html);
console.log("Updated the Pocket screens in design-system/index.html");
