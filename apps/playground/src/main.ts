import "../../../design-system/tokens.css";
import "../../../design-system/components.css";
import "../../../design-system/catalog-pocket.css";
import "./playground.css";
import "../../../design-system/system.js";
import { parseProject, type Audience, type Network, type Rule, type Issue } from "@bricklaw/core";
import { Session, describeCtx } from "./session";
import { renderLayout } from "./render-layout";
import { initView } from "./view";
import { initTour } from "./tour";
import { SHARE_PREFIX, decodeState, encodeState } from "./share";
import { CARD_TEMPLATES, addCard } from "./edit";
import { ruleRow, editor, readEditor } from "./editors";
import { track, loadBucket } from "./analytics";
import { initCanvas } from "./canvas";
import { Suggester, errorMessage, type Outcome } from "./suggest";
import { EXAMPLES } from "./examples";
import { applyPatch } from "./patch";
import { initGestures } from "./gestures/ui";
import { initVoice } from "./voice/ui";
import type { Spec } from "@bricklaw/core";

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
let canvas: ReturnType<typeof initCanvas> | null = null;
let suggester: Suggester | null = null;
let suggestState: "idle" | "loading" | "repairing" = "idle";
let lastOutcome: Outcome | null = null;
let showKeyForm = false;
let gestures: ReturnType<typeof initGestures> | null = null;
let voice: ReturnType<typeof initVoice> | null = null;
/** Folded verdict groups: null follows the default (passing open only when nothing fails). */
const foldOpen: { pass: boolean | null; off: boolean | null } = { pass: null, off: null };

/* ---------------- load (PR-01) ---------------- */

async function load() {
  const stage = $("stage");
  stage.innerHTML = `<div class="bl-stage pg-state"><div class="bl-state"><div data-ill="loading"></div><b>Loading the sample project</b><p>A finance app home screen and 11 rules.</p></div></div>`;
  BL.paint(stage);
  setLstate("loading");
  const name = new URLSearchParams(location.search).get("sample") ?? "finance";
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}samples/${encodeURIComponent(name)}.json`, { cache: "no-cache" });
    const type = res.headers.get("content-type") ?? "";
    if (!res.ok || !type.includes("json")) throw new Error("The sample file was not found.");
    const project = parseProject(await res.text(), `${name}.json`);
    session = Session.start(project, { storage: safeStorage(), track });
    void openSharedLink();
    session.subscribe(render);
    suggester = new Suggester({ session: () => session, track, onState: st => { suggestState = st; renderSuggest(); } });
    $("tray").innerHTML = CARD_TEMPLATES.map((t, i) => `<button class="bl-btn bl-btn--secondary bl-btn--sm" type="button" data-add="${i}">${icon("plus")}${esc(t.label)}</button>`).join("");
    $("examples").innerHTML = EXAMPLES.map(x => `<button class="bl-btn bl-btn--secondary bl-btn--sm" type="button" data-example="${x.id}" title="${esc(x.intent)}">${esc(x.label)}</button>`).join("");
    render();
    gestures ??= initGestures({
      tile: $<HTMLButtonElement>("gesture"),
      area: document.querySelector<HTMLElement>("main.bl-canvas")!,
      canvas: () => canvas?.gesture ?? null,
      suggest: palmSuggest,
      track,
    });
    voice ??= initVoice({
      tile: $<HTMLButtonElement>("voice"),
      area: document.querySelector<HTMLElement>("main.bl-canvas")!,
      voice: () => (canvas && session ? {
        session: () => session,
        selected: canvas.voice.selected,
        select: canvas.voice.select,
        pointed: () => gestures?.pointed() ?? null,
        edit: canvas.voice.edit,
        runExample,
        suggest: text => { $<HTMLInputElement>("intent").value = text; void suggest(text); },
      } : null),
      track,
    });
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
  if (!stage.querySelector(".bl-artboard")) {
    stage.innerHTML = `<div class="bl-artboard" id="board"></div>`;
    canvas = initCanvas({ board: $("board"), hint: $("edit-hint"), session: () => session, draw: drawBoard, zoom: () => view.zoom() });
    fitSoon = true;
  }
  if (canvas?.hasPending()) canvas.cancel();
  drawBoard(s.applied.spec, "applied");
  if (fitSoon) { fitSoon = false; view.fit(); setTimeout(() => tour.start(), 700); }

  // top bar
  setLstate(s.layoutState);
  if (s.layoutState === "applied" && s.suggestedBy === "ai") $("lstate").insertAdjacentHTML("afterend", `<span class="bl-tag bl-tag--ai pg-ai" id="ai-tag">${icon("ai")}AI-suggested</span>`);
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
  }
  $("src-network").textContent = s.context.networkSource === "detected" ? "Detected" : "Manual";
  renderDetect();

  // page weight bar
  const kb = s.weightKb(), slow = s.context.network !== "fast", budget = slow ? 250 : 1000;
  $("w-label").textContent = `Page weight on ${cap(s.context.network)}`;
  $("w-val").textContent = String(kb);
  $("w-max").textContent = `/ ${budget.toLocaleString()} KB`;
  $("w-sub").textContent = slow ? (kb <= budget ? "Within the slow-network budget" : "Over the slow-network budget") : "Photos shown. No media limit on Fast.";
  const bar = $("w-bar");
  bar.style.setProperty("--v", `${Math.min(100, (kb / budget) * 100)}%`);
  bar.classList.toggle("pg-weight__bar--over", kb > budget);
  bar.setAttribute("aria-valuemax", String(budget));
  bar.setAttribute("aria-valuenow", String(kb));
  bar.setAttribute("aria-valuetext", `${kb} of ${budget} KB`);

  // verdicts
  const r = s.report;
  const total = r.counts.pass + r.counts.fail;
  $("sum").innerHTML = `${r.counts.pass}<small>/ ${total}</small>`;
  const ruler = $("ruler");
  ruler.style.setProperty("--v", `${total ? (r.counts.pass / total) * 100 : 0}%`);
  ruler.setAttribute("aria-label", `${r.counts.pass} of ${total} active rules pass`);
  // UT-1: failing rules stay open; passing and turned-off rules fold into one line each,
  // so the panel fits a short window. Passing rules are open by default only when nothing fails.
  const verdictRow = (v: typeof r.verdicts[number]) => {
    const ic = v.status === "pass" ? "pass" : v.status === "fail" ? "fail" : "off";
    const word = v.status === "pass" ? "PASS" : v.status === "fail" ? "FAIL" : "OFF";
    const refs = v.elements.slice(0, 3).map(id => `<button class="bl-ref" type="button" data-el="${esc(id)}">#${esc(id)}</button>`).join(" ");
    const row = `<div class="bl-verdict bl-verdict--${v.status}">${icon(ic)}<span class="bl-verdict__id">${esc(v.ruleName)}</span><span class="bl-verdict__msg">${v.status === "fail" ? "" : esc(v.reason)}</span><span></span><span class="bl-verdict__st">${word}</span></div>`;
    return `<li>${row}${v.status === "fail" ? `<div class="bl-verdict__detail">${esc(v.reason)} ${refs}</div>` : ""}</li>`;
  };
  const byStatus = (st: string) => r.verdicts.filter(v => v.status === st);
  const fails = byStatus("fail"), passes = byStatus("pass"), offs = r.verdicts.filter(v => v.status !== "fail" && v.status !== "pass");
  const group = (key: "pass" | "off", label: string, list: typeof r.verdicts) => {
    if (!list.length) return "";
    const open = foldOpen[key] ?? (key === "pass" && !fails.length);
    return `<li class="pg-fold"><details data-fold="${key}"${open ? " open" : ""}><summary>${icon(key === "pass" ? "pass" : "off")}<span>${list.length} ${label}</span></summary><ul class="bl-verdicts pg-fold__list">${list.map(verdictRow).join("")}</ul></details></li>`;
  };
  $("verdicts").innerHTML = (fails.map(verdictRow).join("") + group("pass", "passing", passes) + group("off", "turned off", offs))
    || `<li class="bl-verdicts__empty"><b>No rules yet</b>Add a rule to start checking the layout.</li>`;

  // rules
  const allOn = s.rules.every(x => x.enabled !== false), allOff = s.rules.every(x => x.enabled === false);
  $<HTMLButtonElement>("rules-all-on").disabled = allOn;
  $<HTMLButtonElement>("rules-all-off").disabled = allOff;
  $("rules").innerHTML = s.rules.map(rule => ruleRow(rule, s.project, failing.has(rule.id), openRule === rule.id) + (openRule === rule.id ? `<li class="pg-ed-wrap">${editor(rule, s.project, editorIssues)}</li>` : "")).join("");
  const sc = document.querySelector<HTMLElement>("#rules .bl-scale"); if (sc) BL.scale(sc);

  // history
  BL.hist($("hist"), s.history.slice(-12).map(h => (h.origin === "suggest" ? "a" : h.ok ? "p" : "f")).join(" "),
    `<b>Check ${s.history.length} · ${s.layoutState === "applied" ? `all ${r.counts.pass} pass` : `${r.counts.fail} failing`}</b><small>${esc(s.history.at(-1)?.label ?? "")}</small>`);

  renderNote();
  canvas?.decorate();
  renderSuggest();
}

/** True when the latest error message already offers the key button, so the hint is not shown twice. */
const keyAsked = (o: typeof lastOutcome) => o?.kind === "error" && (o.detail === "own_key_rejected" || o.code === "cap_reached" || o.detail === "own_key_required");

function renderSuggest() {
  const host = $("suggest-status");
  const go = $<HTMLButtonElement>("suggest-go");
  const input = $<HTMLInputElement>("intent");
  const busy = suggestState !== "idle";
  go.disabled = busy; input.disabled = busy;
  document.querySelectorAll<HTMLButtonElement>("[data-example]").forEach(b => (b.disabled = busy));
  if (busy) {
    host.innerHTML = `<div class="bl-suggest__foot"><span class="bl-suggest__busy"><span class="bl-spin" aria-hidden="true"></span>${suggestState === "repairing" ? "Repairing once against the failing rules" : `Asking for a layout, then checking ${session.rules.filter(r => r.enabled !== false).length} rules`}</span><button class="bl-btn bl-btn--secondary bl-btn--sm" type="button" data-act="suggest-cancel">Cancel</button></div>`;
    return;
  }
  const o = lastOutcome;
  let html = "";
  if (o?.kind === "error") {
    const m = errorMessage(o.code, o.detail);
    const keyBtn = o.detail === "own_key_rejected" || ((o.code === "cap_reached" || o.detail === "own_key_required") && !suggester?.usingOwnKey) ? `<button class="bl-btn bl-btn--secondary bl-btn--sm" type="button" data-act="own-key">${icon("key")}Use my own key</button>` : "";
    const retry = o.code === "timeout" || o.code === "provider_error" || o.code === "network" ? `<button class="bl-btn bl-btn--secondary bl-btn--sm" type="button" data-act="suggest-retry">${icon("retry")}Try again</button>` : "";
    html = `<div class="bl-msg bl-msg--${o.code === "cap_reached" ? "info" : "warn"}" role="alert">${icon(o.code === "cap_reached" ? "info" : "warn")}<div><b>${esc(m.title)}</b><p>${esc(m.body)}</p>${keyBtn || retry ? `<div class="pg-note__actions">${keyBtn}${retry}</div>` : ""}</div></div>`;
  } else if (o?.kind === "cancelled") {
    html = `<p class="pg-help" role="status">Cancelled. Your layout is unchanged.</p>`;
  }
  if (showKeyForm) {
    html += `<form class="pg-keyform" id="key-form"><label class="bl-field"><span class="bl-field__label">Anthropic API key</span><input class="bl-input" id="own-key" type="password" autocomplete="off" spellcheck="false" placeholder="sk-ant-…"></label>
      <span class="bl-field__help">Kept in this tab only. Sent with your suggestion requests and never stored or logged.</span>
      <div class="pg-note__actions"><button class="bl-btn bl-btn--primary bl-btn--sm" type="submit">Use this key</button><button class="bl-btn bl-btn--quiet bl-btn--sm" type="button" data-act="own-key-cancel">Cancel</button></div></form>`;
  } else if (suggester?.usingOwnKey) {
    html += `<p class="pg-help">${icon("key")} Live AI is on, using your key for this tab. <button class="bl-btn bl-btn--quiet bl-btn--sm" type="button" data-act="own-key-clear">Forget key</button></p>`;
  } else if (!keyAsked(o)) {
    // Always visible, so nobody has to fail a request to find out how live AI works here.
    html += `<p class="pg-help pg-keyhint">${icon("key")} Live AI needs your own Anthropic key (kept in this tab only). The four examples above work without one. <button class="bl-btn bl-btn--secondary bl-btn--sm" type="button" data-act="own-key">Add my key</button></p>`;
  }
  host.innerHTML = html;
}

async function suggest(intent: string) {
  if (!suggester || !intent.trim()) return;
  lastOutcome = null; showKeyForm = false;
  const out = await suggester.request(intent);
  if (out.kind === "stale") return;
  lastOutcome = out;
  if (out.kind === "applied") BL.say(out.repaired ? "AI-suggested layout repaired once and applied." : "AI-suggested layout applied.");
  else if (out.kind === "rejected") BL.say(`Suggestion rejected. It broke ${out.failing.map(v => v.ruleName).join(", ")}.`);
  else if (out.kind === "error") BL.say(errorMessage(out.code, out.detail).title);
  renderSuggest();
}

/** Open palm held in gesture mode (PRD step 7). Returns a message when nothing could be asked. */
function palmSuggest(): string | null {
  if (!session || !suggester) return "The playground is still loading.";
  if (suggester.busy) return "A suggestion is already on its way.";
  const intent = $<HTMLInputElement>("intent");
  if (!intent.value.trim()) { intent.focus(); return "Type what the screen should do under Suggest a layout, then hold your palm up again."; }
  void suggest(intent.value);
  return null;
}

function runExample(id: string) {
  const x = EXAMPLES.find(e => e.id === id);
  if (!x || !session) return;
  lastOutcome = null;
  const { spec } = applyPatch(session.applied.spec, session.project.catalog, x.build(session.applied.spec));
  // EV-06/EV-07 with trigger "example", so prepared examples and AI suggestions can be told apart (MS-6 analytics check).
  track("suggestion_requested", { trigger: "example", own_key: false });
  const res = session.applySuggestion(spec, x.build(session.applied.spec).summary, "example", false);
  track("suggestion_resolved", { outcome: res.applied ? "applied" : "rejected", duration: "<1s" });
  BL.say(res.applied ? `Example applied: ${x.label}.` : `Example rejected. It broke ${res.failing.map(v => v.ruleName).join(", ")}.`);
}

function drawBoard(spec: Spec, state: "applied" | "proposed") {
  const s = session, board = $("board");
  board.dataset.state = state === "proposed" ? "proposed" : s.layoutState === "applied" ? "applied" : "rejected";
  board.innerHTML = renderLayout(spec);
  if (state === "applied") board.querySelectorAll<HTMLElement>(".bl-el").forEach(el => { if (s.flagged?.verdicts.some(v => v.status === "fail" && v.elements.includes(el.dataset.id!))) el.classList.add("pg-bad"); });
}

function renderNote() {
  const n = session.note, host = $("note");
  const key = n ? `${n.kind}|${n.title}|${n.body}` : "";
  if (key === lastNoteKey) return;
  lastNoteKey = key;
  if (!n) { host.innerHTML = ""; return; }
  const warn = n.kind === "flagged" || n.kind === "kept" || n.kind === "reverted";
  const kindIcon = n.kind === "reverted" ? "fail" : warn ? "warn" : n.kind === "edited" ? "pass" : "info";
  const role = warn ? "alert" : "status";
  // Re-resolve is offered whenever the shown layout fails a rule, so a stuck failure always has a way out (UT-1).
  const fixable = !!session.flagged && warn;
  const actions = fixable || ((n.kind === "kept" || n.kind === "reset") && session.canUndo)
    ? `<div class="pg-note__actions">${fixable ? `<button class="bl-btn bl-btn--primary bl-btn--sm" type="button" data-act="reresolve">${icon("play")}Re-resolve</button>` : ""}${session.canUndo ? `<button class="bl-btn bl-btn--secondary bl-btn--sm" type="button" data-act="undo">${icon("undo")}Undo</button>` : ""}</div>` : "";
  const refs = [...new Set(n.refs)].slice(0, 6).map(id => `<button class="bl-ref" type="button" data-el="${esc(id)}">#${esc(id)}</button>`).join("");
  host.innerHTML = `<div class="bl-msg bl-msg--${n.kind === "reverted" ? "error" : warn ? "warn" : n.kind === "edited" ? "success" : "info"} bl-note bl-toast pg-note__card" role="${role}">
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
  if (act === "start-over") { openRule = null; editorIssues = []; canvas?.cancel(); session.startOver(); BL.say("Started over with the sample project. Undo to get your work back."); return; }
  if (act === "rules-all-on" || act === "rules-all-off") { const on = act === "rules-all-on"; session.setAllRulesEnabled(on); BL.say(`All rules turned ${on ? "on" : "off"}.`); return; }
  if (act === "suggest-cancel") { suggester?.cancel(); lastOutcome = { kind: "cancelled" }; renderSuggest(); BL.say("Suggestion cancelled. Your layout is unchanged."); return; }
  if (act === "suggest-retry") return void suggest($<HTMLInputElement>("intent").value);
  if (act === "own-key") { showKeyForm = true; renderSuggest(); $("own-key").focus(); return; }
  if (act === "own-key-cancel") { showKeyForm = false; renderSuggest(); $("intent").focus(); return; }
  if (act === "own-key-clear") { suggester?.setOwnKey(null); renderSuggest(); BL.say("Key forgotten."); return; }
  if (t.closest("[data-act=tour]")) { if (session.context.network !== "fast") session.setContext({ network: "fast", networkSource: "manual" }); return tour.start(true); }
  const add = t.closest<HTMLElement>("[data-add]");
  if (add) return addFromTray(Number(add.dataset.add));
  const ex = t.closest<HTMLElement>("[data-example]");
  if (ex) return runExample(ex.dataset.example!);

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
    const chip = t.closest<HTMLButtonElement>(".bl-chip--toggle");
    if (chip) { chip.setAttribute("aria-pressed", String(chip.getAttribute("aria-pressed") !== "true")); return; }
    if (t.closest("[data-swap-kinds]")) {
      // Swap which cards sit above and which sit below: exchange the pressed states of the two rows.
      const [a, b] = [...ed.querySelectorAll<HTMLElement>("[data-kinds]")];
      if (a && b) for (const ba of a.querySelectorAll<HTMLButtonElement>("button")) {
        const bb = b.querySelector<HTMLButtonElement>(`button[data-v="${CSS.escape(ba.dataset.v!)}"]`)!;
        const x = ba.getAttribute("aria-pressed")!; ba.setAttribute("aria-pressed", bb.getAttribute("aria-pressed")!); bb.setAttribute("aria-pressed", x);
      }
      return;
    }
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
// Remember what the visitor opened or folded in the verdict list across re-renders.
// Only a visitor's click counts: browsers also fire "toggle" for groups rendered already open.
$("verdicts").addEventListener("click", e => {
  const d = (e.target as Element).closest("summary")?.parentElement as HTMLDetailsElement | null;
  const k = d?.dataset.fold as "pass" | "off" | undefined;
  if (d && k) foldOpen[k] = !d.open;   // the click is about to flip it
});
$("suggest-form").addEventListener("submit", e => {
  e.preventDefault();
  const input = $<HTMLInputElement>("intent");
  // Short known commands ("bigger", "tighter spacing") run instantly; anything else goes to the AI.
  if (voice?.runTyped(input.value)) { input.value = ""; return; }
  void suggest(input.value);
});
document.addEventListener("submit", e => {
  if ((e.target as HTMLElement).id !== "key-form") return;
  e.preventDefault();
  const v = $<HTMLInputElement>("own-key").value.trim();
  if (!v) return;
  suggester?.setOwnKey(v); showKeyForm = false; lastOutcome = null; renderSuggest();
  BL.say("Your key will be used for suggestions in this tab.");
  $("intent").focus();
});
$("export").addEventListener("click", () => {
  if (!session) return;
  const btn = $<HTMLButtonElement>("export");
  try {
    const text = session.exportProject();
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: "application/json" }));
    a.download = "bricklaw-project.json";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast("success", "Exported bricklaw-project.json", `Check it on your machine: <code class="bl-value">npx bricklaw validate bricklaw-project.json</code>`);
    BL.say("Project exported.");
  } catch {
    toast("error", "Export did not finish", "Your work is still here. Try again.");
  }
  btn.focus();
});

function toast(kind: "success" | "error", title: string, html: string) {
  let host = document.querySelector<HTMLElement>(".bl-toasts");
  if (!host) { host = document.createElement("div"); host.className = "bl-toasts"; document.body.appendChild(host); }
  host.insertAdjacentHTML("beforeend", `<div class="bl-msg bl-toast" role="${kind === "error" ? "alert" : "status"}">${icon(kind === "error" ? "fail" : "pass")}<div><b>${esc(title)}</b><p>${html}</p></div><button class="bl-iconbtn" type="button" aria-label="Dismiss" data-dismiss>${icon("x")}</button></div>`);
}
/** Add a card from the tray: parked beside the phone, checked like any other edit, then selected. */
function addFromTray(i: number) {
  const t = CARD_TEMPLATES[i];
  if (!t || !session) return;
  if (canvas?.hasPending()) canvas.cancel();
  const { spec, id } = addCard(session.applied.spec, t);
  const res = session.proposeEdit(spec, "add", `Added ${t.label.toLowerCase()} #${id}`);
  if (res.applied) { canvas?.voice.select(id); BL.say(`Added ${t.label}. It is parked beside the phone; drag it in.`); }
  else BL.say(`Not added. It would break ${res.failing.map(v => v.ruleName).join(", ")}.`);
}

const tour = initTour(() => session);

/* Shareable layouts (share.ts): "Copy link" puts the layout in the URL fragment; opening such a link loads it. */
async function openSharedLink() {
  if (!location.hash.startsWith(SHARE_PREFIX) || !session) return;
  const code = location.hash.slice(SHARE_PREFIX.length);
  history.replaceState(null, "", location.pathname + location.search);
  try { session.loadShared(await decodeState(code, session.project.catalog)); track("shared_link_opened", {}); }
  catch (e) { toast("error", "This link couldn't be opened", esc((e as Error).message)); }
}
async function copyShareLink() {
  if (!session) return;
  const btn = $<HTMLButtonElement>("share");
  try {
    const url = `${location.origin}${location.pathname}${SHARE_PREFIX}${await encodeState({ spec: session.applied.spec, rules: session.rules, context: session.context })}`;
    await navigator.clipboard.writeText(url);
    toast("success", "Link copied", "Anyone with the link sees this layout, these rules and this context. Nothing is stored on a server.");
    BL.say("Link to this layout copied.");
    track("shared_link_copied", { length: url.length });
  } catch {
    toast("error", "Couldn't copy the link", "Your browser blocked the clipboard. Try again, or use Export instead.");
  }
  btn.blur();
}
$("share").addEventListener("click", () => void copyShareLink());

/* Canvas view: zoom and pan (view.ts). */
let fitSoon = false;
const view = initView({ area: document.querySelector<HTMLElement>(".bl-canvas")!, board: () => document.getElementById("board"), pct: $("zoom-fit"), onChange: () => canvas?.decorate() });
$("zoom-in").addEventListener("click", () => view.step(1));
$("zoom-out").addEventListener("click", () => view.step(-1));
$("zoom-fit").addEventListener("click", () => view.fit());
$("undo").addEventListener("click", () => session?.undo());
$("redo").addEventListener("click", () => session?.redo());
document.addEventListener("keydown", e => {
  if (!session || !(e.ctrlKey || e.metaKey) || (e.target as HTMLElement).closest("input, textarea, select")) return;
  const k = e.key.toLowerCase();
  if (k === "z" && !e.shiftKey) { e.preventDefault(); session.undo(); }
  else if ((k === "z" && e.shiftKey) || k === "y") { e.preventDefault(); session.redo(); }
});
document.addEventListener("keydown", e => {
  if (e.key === "Escape" && suggester?.busy) { suggester.cancel(); lastOutcome = { kind: "cancelled" }; renderSuggest(); return; }
  if (e.key === "Escape" && openRule) { const id = openRule; openRule = null; editorIssues = []; render(); focusRow(id); }
});

void describeCtx;
load();
