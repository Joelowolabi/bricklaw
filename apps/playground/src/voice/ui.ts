/* ==========================================================================
   Voice mode UI: a microphone button in the top bar, push-to-talk on the V key,
   and a bar on the canvas that shows your words as you speak and what happened.
   With gesture mode on, the element under your hand when you start talking is
   "this". Typed commands in the Suggest box use the same instant lane.
   ========================================================================== */
import { PushToTalk, speechSupported, type ListenState } from "./listen";
import { runCommand, type RunResult, type VoiceHost } from "./runner";
import { parseCommand } from "./commands";

declare const BL: any;

export interface VoiceUiHost {
  tile: HTMLButtonElement;
  area: HTMLElement;
  voice: () => VoiceHost | null;
  track: (event: string, props?: Record<string, unknown>) => void;
}

const PRIVACY_KEY = "bricklaw:voice-privacy-seen";
const esc = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const typing = (el: Element | null) => !!el && (el.matches("input, textarea, select, [contenteditable=''], [contenteditable=true]"));

export function initVoice(host: VoiceUiHost) {
  const bar = document.createElement("div");
  bar.className = "pg-voice";
  bar.setAttribute("role", "status");
  bar.setAttribute("aria-live", "polite");
  bar.hidden = true;
  const hint = host.area.querySelector("#edit-hint");
  host.area.insertBefore(bar, hint);

  let hideTimer = 0;
  let pointedAtStart: string | null = null;
  const supported = speechSupported();
  const ptt = new PushToTalk({ state: onState, interim: onInterim, final: onFinal });

  host.tile.disabled = !supported;
  host.tile.title = supported ? "Voice commands: click, or hold V, and speak (\"bigger\", \"move up\", \"tighter spacing\")" : "Voice commands need Chrome or Edge";

  function show(html: string, cls: string, ms = 0) {
    clearTimeout(hideTimer);
    bar.className = `pg-voice ${cls}`;
    bar.innerHTML = html;
    bar.hidden = false;
    if (ms) hideTimer = window.setTimeout(() => { bar.hidden = true; }, ms);
  }

  function privacyLine(): string {
    let seen = false;
    try { seen = localStorage.getItem(PRIVACY_KEY) === "1"; localStorage.setItem(PRIVACY_KEY, "1"); } catch {}
    return seen ? "" : `<small class="pg-voice__note">Your browser's speech recognition is used. In Chrome, audio is sent to Google to turn it into text.</small>`;
  }

  function onState(s: ListenState, detail?: string) {
    host.tile.setAttribute("aria-pressed", String(s === "listening"));
    document.body.classList.toggle("pg-voice-on", s === "listening");
    if (s === "listening") {
      show(`<span class="pg-voice__dot" aria-hidden="true"></span><span class="pg-voice__words">Listening…</span><small class="pg-voice__try">Try: bigger · move up · tighter spacing · slow network · calmer · undo</small>${privacyLine()}`, "is-listening");
    }
    if (s === "blocked") show(`<b>Microphone blocked.</b> Allow it in your browser's site settings, or type the command in Suggest a layout.`, "is-fail", 7000);
    if (s === "unsupported") show(`<b>Voice needs Chrome or Edge.</b> You can type the same commands in Suggest a layout.`, "is-fail", 6000);
    if (s === "error") show(`<b>Voice stopped</b> (${esc(detail ?? "error")}). Try again.`, "is-fail", 5000);
  }

  function onInterim(text: string) {
    const words = bar.querySelector(".pg-voice__words");
    if (words) words.textContent = text ? `“${text}”` : "Listening…";
  }

  function onFinal(text: string) {
    const v = host.voice();
    if (!v) return;
    const target = pointedAtStart;
    const res = runCommand(text, { ...v, pointed: () => target ?? v.pointed() });
    report(res, text, "voice");
  }

  /** Show and announce the outcome; returns nothing. */
  function report(res: RunResult, said: string, input: "voice" | "typed") {
    host.track("voice_command", { input, lane: res.lane, command: res.command, ok: res.lane === "instant" ? res.ok : null });
    if (res.lane === "none") { show(`<span>${esc(res.message)}</span>`, "is-fail", 3500); return; }
    if (res.lane === "ai") {
      show(`<span class="pg-voice__icon" aria-hidden="true">↗</span><span>${esc(res.message)}</span><small>The AI takes a few seconds; the result is applied only if every rule passes.</small>`, "is-ai", 6000);
      BL?.say?.("Asking the AI.");
      return;
    }
    show(`<span class="pg-voice__icon" aria-hidden="true">${res.ok ? "✓" : "✕"}</span><span>${esc(res.message)}</span>${input === "voice" ? `<small>“${esc(said)}” · ${res.ms < 1 ? "<1" : Math.round(res.ms)} ms</small>` : `<small>${res.ms < 1 ? "<1" : Math.round(res.ms)} ms</small>`}`, res.ok ? "is-ok" : "is-fail", 5000);
    BL?.say?.(res.message);
  }

  function start() {
    if (!supported || ptt.listening) return;
    const v = host.voice();
    pointedAtStart = v?.pointed() ?? null;
    if (pointedAtStart && v) v.select(pointedAtStart);   // show "this" while you talk
    ptt.start();
  }
  const stop = () => ptt.stop();

  host.tile.addEventListener("click", () => (ptt.listening ? stop() : start()));
  // Push-to-talk: hold V anywhere except in a text field.
  document.addEventListener("keydown", e => {
    if (e.key === "Escape" && ptt.listening) { ptt.cancel(); show("Cancelled.", "is-fail", 1500); return; }
    if ((e.key === "v" || e.key === "V") && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !typing(document.activeElement)) { e.preventDefault(); start(); }
  });
  document.addEventListener("keyup", e => { if ((e.key === "v" || e.key === "V") && ptt.listening) stop(); });

  /** Typed commands: returns true when the instant lane handled it, false to let the AI take it. */
  function runTyped(text: string): boolean {
    const v = host.voice();
    if (!v || !parseCommand(text)) return false;
    report(runCommand(text, v), text, "typed");
    return true;
  }

  return { runTyped, get listening() { return ptt.listening; } };
}
