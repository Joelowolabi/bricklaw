import "../../../design-system/tokens.css";
import "../../../design-system/components.css";
import "../../../design-system/catalog.css";
import "./playground.css";
import "../../../design-system/system.js";
import { parseProject, type Audience, type Network, type Rule, type Issue } from "@bricklaw/core";
import { Session, describeCtx } from "./session";
import { renderLayout } from "./render-layout";
import { ruleRow, editor, readEditor } from "./editors";
import { track, loadBucket } from "./analytics";

declare const BL: any;
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const icon = (n: string) => `<svg class="bl-icon" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const esc = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const t0 = performance.now();

track("page_viewed", { page: "playground", referrer: document.referrer ? new URL(document.referrer).hostname : "" });

let session: Session;
let openRule: string | null = null;
let editorIssues: Issue[] = [];
let lastNoteKey = "";

/* ---------------- load (PR-01) ---------------- */

async function load() {
  const stage = $("stage");
  stage.innerHTML = `<div class="bl-stage pg-state"><div class="bl-state"><div data-ill="loading"></div><b>Loading the sample project</b><p>A delivery app menu and 8 rules.</p></div></div>`;
  BL.paint(stage);
  setLstate("loading");
  const name = new URLSearchParams(location.search).get("sample") ?? "mama-titi";
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}samples/${encodeURIComponent(name)}.json`, { cache: "no-cache" });
    const type = res.headers.get("content-type") ?? "";
    if (!res.ok || !type.includes("json")) throw new Error("The sample file was not found.");
    const project = parseProject(await res.text(), `${name}.json`);
    session = Session.start(project, { storage: safeStorage(), track });
    session.subscribe(render);
    render();
    track("playground_ready", { load_time: loadBucket(performance.now() - t0) });
  } catch (e) {
    stage.innerHTML = `<div class="bl-stage pg-state"><div class="bl-state" role="alert"><div data-ill="error"></div><b>The sample did not load</b><p>${esc(e instanceof TypeError ? "Check your connection and try again." : e instanceof Error ? e.message : "Check your connection and try again.")}</p><button class="bl-btn bl-btn--primary" type="button" id="retry">${icon("retry")}Try again</button></div></div>`;
    BL.paint(stage);
    setLstate("error");
    $("retry").addEventListener("click", load);
  }
}

function safeStorage(): Storage | null {
  try { const k = "__bricklaw_probe"; localStorage.setItem(k, "1"); localStorage.removeItem(k); return localStorage; }
  catch { return null; }
}

/* ---------------- render ---------------- */

function render() {
  const s = session;
  const failing = new Set(s.report.verdicts.filter(v => v.status === "fail").map(v => v.ruleId));

  // canvas
  const stage = $("stage");
  if (!stage.querySelector(".bl-artboard")) stage.innerHTML = `<div class="bl-artboard" id="board"></div>`;
  const board = $("board");
  board.dataset.state = s.layoutState === "applied" ? "applied" : "rejected";
  board.innerHTML = renderLayout(s.applied.spec);
  board.querySelectorAll<HTMLElement>(".bl-el").forEach(el => { if (s.flagged?.verdicts.some(v => v.status === "fail" && v.elements.includes(el.dataset.id!))) el.classList.add("pg-bad"); });

  // top bar
  setLstate(s.layoutState);
  const active = s.rules.filter(r => r.enabled !== false).length;
  $("rulecount").textContent = `${active} rule${active === 1 ? "" : "s"}`;
  $<HTMLButtonElement>("undo").disabled = !s.canUndo;
  $<HTMLButtonElement>("redo").disabled = !s.canRedo;
  const go = $("reresolve");
  go.classList.toggle("pg-attn", s.layoutState === "flagged");

  // context controls
  for (const k of ["audience", "network"] as const) {
    const seg = document.querySelector<HTMLElement>(`[data-ctx="${k}"]`)!;
    seg.querySelectorAll("button").forEach(b => b.setAttribute("aria-checked", String(b.dataset.value === s.context[k])));
    BL.placeInd(seg);
    $(`val-${k}`).textContent = cap(s.context[k]);
  }
  $("src-network").textContent = s.context.networkSource === "detected" ? "Detected" : "Manual";
  renderDetect();

  // weight gauge
  const kb = s.weightKb(), slow = s.context.network !== "fast", budget = slow ? 250 : 1000;
  $("w-label").textContent = `Page weight on ${cap(s.context.network)}`;
  $("w-val").textContent = String(kb);
  $("w-max").textContent = `/ ${budget.toLocaleString()} KB`;
  $("w-sub").textContent = slow ? (kb <= budget ? "Within the slow-network budget" : "Over the slow-network budget") : "Photos shown. No media limit on Fast.";
  BL.gauge($("gauge"), kb, budget);

  // verdicts
  const r = s.report;
  const total = r.counts.pass + r.counts.fail;
  $("sum").innerHTML = `${r.counts.pass}<small>/ ${total}</small>`;
  const ruler = $("ruler");
  ruler.style.setProperty("--v", `${total ? (r.counts.pass / total) * 100 : 0}%`);
  ruler.setAttribute("aria-label", `${r.counts.pass} of ${total} active rules pass`);
  const ordered = [...r.verdicts].sort((a, b) => rank(a.status) - rank(b.status));
  $("verdicts").innerHTML = ordered.map(v => {
    const ic = v.status === "pass" ? "pass" : v.status === "fail" ? "fail" : "off";
    const word = v.status === "pass" ? "PASS" : v.status === "fail" ? "FAIL" : "OFF";
    const refs = v.elements.slice(0, 3).map(id => `<button class="bl-ref" type="button" data-el="${esc(id)}">#${esc(id)}</button>`).join(" ");
    const row = `<div class="bl-verdict bl-verdict--${v.status}">${icon(ic)}<span class="bl-verdict__id">${esc(v.ruleName)}</span><span class="bl-verdict__msg">${v.status === "fail" ? "" : esc(v.reason)}</span><span></span><span class="bl-verdict__st">${word}</span></div>`;
    return `<li>${row}${v.status === "fail" ? `<div class="bl-verdict__detail">${esc(v.reason)} ${refs}</div>` : ""}</li>`;
  }).join("") || `<li class="bl-verdicts__empty"><b>No rules yet</b>Add a rule to start checking the layout.</li>`;

  // rules
  $("rules").innerHTML = s.rules.map(rule => ruleRow(rule, s.project, failing.has(rule.id), openRule === rule.id) + (openRule === rule.id ? `<li class="pg-ed-wrap">${editor(rule, s.project, editorIssues)}</li>` : "")).join("");
  const sc = document.querySelector<HTMLElement>("#rules .bl-scale"); if (sc) BL.scale(sc);

  // history
  BL.hist($("hist"), s.history.slice(-12).map(h => (h.origin === "suggest" ? "a" : h.ok ? "p" : "f")).join(" "),
    `<b>Check ${s.history.length} · ${s.layoutState === "applied" ? `all ${r.counts.pass} pass` : `${r.counts.fail} failing`}</b><small>${esc(s.history.at(-1)?.label ?? "")}</small>`);

  renderNote();
}

function renderNote() {
  const n = session.note, host = $("note");
  const key = n ? `${n.kind}|${n.title}|${n.body}` : "";
  if (key === lastNoteKey) return;
  lastNoteKey = key;
  if (!n) { host.innerHTML = ""; return; }
  const kindIcon = n.kind === "flagged" || n.kind === "kept" ? "warn" : n.kind === "reset" ? "info" : "info";
  const role = n.kind === "flagged" || n.kind === "kept" ? "alert" : "status";
  const actions = n.kind === "flagged" || (n.kind === "kept" && session.canUndo)
    ? `<div class="pg-note__actions">${n.kind === "flagged" ? `<button class="bl-btn bl-btn--primary bl-btn--sm" type="button" data-act="reresolve">${icon("play")}Re-resolve</button>` : ""}<button class="bl-btn bl-btn--secondary bl-btn--sm" type="button" data-act="undo">${icon("undo")}Undo</button></div>` : "";
  const refs = [...new Set(n.refs)].slice(0, 6).map(id => `<button class="bl-ref" type="button" data-el="${esc(id)}">#${esc(id)}</button>`).join("");
  host.innerHTML = `<div class="bl-msg bl-msg--${n.kind === "flagged" || n.kind === "kept" ? "warn" : "info"} bl-note bl-toast pg-note__card" role="${role}">
    ${icon(kindIcon)}<div><b>${esc(n.title)}</b><p>${esc(n.body)}</p>${refs ? `<div class="bl-msg__refs">${refs}</div>` : ""}${actions}</div>
    <button class="bl-iconbtn" type="button" aria-label="Dismiss note" data-act="dismiss">${icon("x")}</button></div>`;
}

function renderDetect() {
  const conn = (navigator as any).connection;
  const host = $("detect");
  if (!conn || typeof conn.effectiveType !== "string") { host.innerHTML = `<p class="bl-field__help">This browser cannot report its connection, so the tier is set by hand.</p>`; return; }
  host.innerHTML = session.context.networkSource === "detected"
    ? `<p class="bl-field__help">Following your connection (${esc(conn.effectiveType)}).</p>`
    : `<button class="bl-btn bl-btn--quiet bl-btn--sm" type="button" data-act="detect">${icon("net")}Use my connection</button>`;
}

function setLstate(state: "applied" | "flagged" | "loading" | "error") {
  const el = $("lstate");
  const map = { applied: ["bl-lstate--applied", "pass", "Applied"], flagged: ["bl-lstate--rejected", "fail", "Breaks a rule"], loading: ["", "", "Loading"], error: ["bl-lstate--rejected", "fail", "Not loaded"] } as const;
  const [cls, ic, word] = map[state];
  el.className = `bl-lstate ${cls}`;
  el.innerHTML = state === "loading" ? `<span class="bl-spin"></span>${word}` : `${icon(ic)}${word}`;
}

const rank = (s: string) => (s === "fail" ? 0 : s === "pass" ? 1 : 2);
const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);

/* ---------------- interaction ---------------- */

document.addEventListener("bl-change", e => {
  const seg = (e.target as HTMLElement).closest<HTMLElement>("[data-ctx]");
  if (!seg || !session) return;
  const k = seg.dataset.ctx as "audience" | "network";
  const v = (e as CustomEvent).detail as string;
  if (k === "network") session.setContext({ network: v as Network, networkSource: "manual" });
  else session.setContext({ audience: v as Audience });
});

document.addEventListener("click", e => {
  const t = e.target as HTMLElement;
  if (!session) return;
  const act = t.closest<HTMLElement>("[data-act]")?.dataset.act;
  if (act === "dismiss") return session.dismissNote();
  if (act === "reresolve") return void session.reResolve();
  if (act === "undo") return session.undo();
  if (act === "detect") return detectNetwork();

  const tog = t.closest<HTMLElement>("[data-toggle-rule]");
  if (tog) { const id = tog.dataset.toggleRule!; const r = session.rules.find(x => x.id === id)!; return session.setRuleEnabled(id, r.enabled === false); }

  const open = t.closest<HTMLElement>(".pg-rule-open");
  if (open) {
    const id = open.closest<HTMLElement>("[data-rule]")!.dataset.rule!;
    openRule = openRule === id ? null : id; editorIssues = [];
    render();
    if (openRule) document.querySelector<HTMLElement>(`#ed-${CSS.escape(openRule)} input, #ed-${CSS.escape(openRule)} select, #ed-${CSS.escape(openRule)} .bl-scale button`)?.focus();
    return;
  }

  const ed = t.closest<HTMLElement>("[data-editor]");
  if (ed) {
    const id = ed.dataset.editor!;
    const rule = session.rules.find(r => r.id === id)!;
    if (t.closest("[data-cancel]")) { openRule = null; editorIssues = []; render(); focusRow(id); return; }
    if (t.closest("[data-reset]")) { openRule = null; editorIssues = []; session.resetRule(id); focusRow(id); return; }
    if (t.closest("[data-swap]")) { const o = ed.querySelector<HTMLElement>("[data-field=order]")!; const sw = o.dataset.swapped !== "true"; o.dataset.swapped = String(sw); o.prepend(o.lastElementChild!); return; }
    if (t.closest("[data-apply]")) {
      const next: Rule = readEditor(ed, rule);
      openRule = null; editorIssues = [];           // close first, so the re-render after the update shows the list
      const res = session.updateRule(next);
      if (res.ok) focusRow(id);
      else { openRule = id; editorIssues = res.issues; render(); BL.say(res.issues[0]!.message); }
      return;
    }
  }

  const ref = t.closest<HTMLElement>(".bl-ref[data-el]");
  if (ref) return highlight(ref.dataset.el!);
});

/* render() is synchronous, so the row exists now; no animation frame needed (frames pause in background tabs). */
function focusRow(id: string) { document.querySelector<HTMLElement>(`[data-rule="${CSS.escape(id)}"] .pg-rule-open`)?.focus(); }

function highlight(id: string) {
  const el = document.querySelector<HTMLElement>(`#board [data-id="${CSS.escape(id)}"]`);
  if (!el) return;
  el.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  const ring = document.createElement("span"); ring.className = "bl-sel bl-sel--hover"; ring.setAttribute("aria-hidden", "true");
  el.appendChild(ring); setTimeout(() => ring.remove(), 1600);
}

function detectNetwork() {
  const t = (navigator as any).connection?.effectiveType as string | undefined;
  if (!t) return;
  const network: Network = !navigator.onLine ? "offline" : t === "4g" ? "fast" : "slow";
  session.setContext({ network, networkSource: "detected" });
}

$("reresolve").addEventListener("click", () => session?.reResolve());
$("undo").addEventListener("click", () => session?.undo());
$("redo").addEventListener("click", () => session?.redo());
document.addEventListener("keydown", e => {
  if (!session || !(e.ctrlKey || e.metaKey) || (e.target as HTMLElement).closest("input, textarea, select")) return;
  const k = e.key.toLowerCase();
  if (k === "z" && !e.shiftKey) { e.preventDefault(); session.undo(); }
  else if ((k === "z" && e.shiftKey) || k === "y") { e.preventDefault(); session.redo(); }
});
document.addEventListener("keydown", e => {
  if (e.key === "Escape" && openRule) { const id = openRule; openRule = null; editorIssues = []; render(); focusRow(id); }
});

void describeCtx;
load();
