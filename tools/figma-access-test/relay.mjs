// Bricklaw access test: a tiny relay on this computer (no dependencies).
// The side window posts commands here; the Figma plugin polls for them.
// Listens on 127.0.0.1 only, so nothing on your network can reach it.
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const PORT = 5174;
const page = readFileSync(fileURLToPath(new URL("./companion.html", import.meta.url)));
const cmds = [];
let n = 0;
const ALLOWED = new Set(["up", "down", "left", "right", "bigger", "smaller"]);

const json = (res, code, body) => {
  res.writeHead(code, { "content-type": "application/json", "access-control-allow-origin": "*", "access-control-allow-headers": "content-type", "cache-control": "no-store" });
  res.end(JSON.stringify(body));
};

createServer((req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  if (req.method === "OPTIONS") return json(res, 204, {});
  if (url.pathname === "/" || url.pathname === "/companion.html") {
    res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
    return res.end(page);
  }
  if (url.pathname === "/cmd" && req.method === "GET") {
    const since = Number(url.searchParams.get("since") ?? 0);
    return json(res, 200, { last: n, cmds: cmds.filter(c => c.n > since) });
  }
  if (url.pathname === "/cmd" && req.method === "POST") {
    let body = "";
    req.on("data", d => { body += d; if (body.length > 1000) req.destroy(); });
    req.on("end", () => {
      try {
        const { cmd, via } = JSON.parse(body);
        if (!ALLOWED.has(cmd)) return json(res, 400, { error: "unknown command" });
        cmds.push({ n: ++n, cmd, via: String(via ?? "button").slice(0, 20), at: Date.now() });
        if (cmds.length > 200) cmds.shift();
        console.log(`#${n} ${cmd} (${via ?? "button"})`);
        json(res, 200, { ok: true, n });
      } catch { json(res, 400, { error: "bad request" }); }
    });
    return;
  }
  json(res, 404, { error: "not found" });
}).listen(PORT, "127.0.0.1", () => {
  console.log(`Bricklaw access test relay: http://localhost:${PORT}/companion.html`);
  console.log("Leave this window open while you test. Press Ctrl+C to stop.");
});
