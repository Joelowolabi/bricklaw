/* ==========================================================================
   Gesture mode UI (MS-5, PR-07). Experimental at launch (OD-6, see
   docs/spikes/S-1-gestures.md): tested on one laptop with one person.
   A tile in the top bar turns it on and carries the camera-on dot (TR-V2).
   A compact bar above the layout says where the flow is, shows a small
   preview, and offers pointer and keyboard on every failure (UT-1: it never
   covers the layout). Too slow a frame rate turns it off.
   ========================================================================== */
import { GestureController, type Cursor, type GestureSurface } from "./controller";
import { FrameRateGuard, toStage, type Pt } from "./logic";
import { HandTracker, type StartError } from "./tracker";

declare const BL: any;

type Phase = "off" | "requesting" | "loading" | "tracking" | "lost" | "denied" | "nocamera" | "failed" | "slow";
export interface GestureHost {
  tile: HTMLButtonElement;
  /** The canvas area the hand moves over. */
  area: HTMLElement;
  canvas: () => Omit<GestureSurface, "toScreen" | "suggest"> | null;
  /** Open palm held: returns a short message when a suggestion could not be asked for. */
  suggest: () => string | null;
  track: (event: string, props?: Record<string, unknown>) => void;
}

const icon = (n: string, color?: string) => `<svg class="bl-icon" aria-hidden="true"${color ? ` style="color:var(${color})"` : ""}><use href="#i-${n}"/></svg>`;
const BONES = [[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],[9,13],[13,14],[14,15],[15,16],[13,17],[17,18],[18,19],[19,20],[0,17]] as const;

export function initGestures(host: GestureHost) {
  let phase: Phase = "off";
  let detail = "";
  let slowFps = 0;
  let notice = "";
  let noticeTimer = 0;

  /* card, preview and cursor */
  const card = document.createElement("section");
  card.className = "bl-gesture pg-gesture";
  card.setAttribute("aria-label", "Gesture mode");
  card.hidden = true;
  // UT-1: a compact bar in the page flow above the layout, never on top of it.
  // The how-to text folds away behind the help button; it opens by itself only the first time.
  card.innerHTML = `
    <div class="pg-gesture__row">
      <div class="pg-gesture__preview" id="g-cam" hidden><video id="g-video" playsinline muted></video><canvas id="g-marks" aria-hidden="true"></canvas></div>
      <div class="pg-gesture__main">
        <div class="bl-gesture__head"><span class="pg-gesture__title"><b>Gesture mode</b><span class="bl-tag bl-tag--warn pg-exp">Experimental</span></span>
          <span class="pg-gesture__btns"><button class="bl-iconbtn" type="button" data-g="help" aria-expanded="false" aria-controls="g-help" aria-label="How gestures work">${icon("info")}</button>
          <button class="bl-iconbtn" type="button" data-g="close" aria-label="Turn off gesture mode">${icon("x")}</button></span></div>
        <div class="bl-gesture__state" id="g-state" aria-live="polite"></div>
      </div>
    </div>
    <ul class="pg-gesture__help" id="g-help" hidden>
      <li><b>Move:</b> pinch a card, move your hand, open your fingers to drop.</li>
      <li><b>Grab the corner:</b> select an element, then pinch its corner square.</li>
      <li><b>Resize:</b> move down to grow, up to shrink. It steps through allowed sizes.</li>
      <li><b>Suggest:</b> hold an open palm still for 2 seconds over empty canvas.</li>
    </ul>`;
  (host.area.querySelector(".pg-stage") ?? host.area).prepend(card);
  const help = card.querySelector<HTMLElement>("#g-help")!;
  const helpBtn = card.querySelector<HTMLButtonElement>('[data-g="help"]')!;
  const HELP_KEY = "bricklaw:gesture-help-seen";
  function showHelp(open: boolean) { help.hidden = !open; helpBtn.setAttribute("aria-expanded", String(open)); }
  function firstTimeHelp() {
    let seen = false;
    try { seen = localStorage.getItem(HELP_KEY) === "1"; localStorage.setItem(HELP_KEY, "1"); } catch {}
    showHelp(!seen);
  }
  const video = card.querySelector<HTMLVideoElement>("#g-video")!;
  const marks = card.querySelector<HTMLCanvasElement>("#g-marks")!;

  const cursorEl = document.createElement("span");
  cursorEl.className = "bl-cursor bl-cursor--gesture pg-hand";
  cursorEl.setAttribute("aria-hidden", "true");
  cursorEl.hidden = true;
  cursorEl.innerHTML = `<svg viewBox="0 0 48 48"><use href="#c-idle"/></svg><span class="bl-cursor__label" hidden></span>`;
  document.body.appendChild(cursorEl);

  /* hand → canvas */
  const surface: GestureSurface = {
    toScreen(p: Pt) {
      const r = host.area.getBoundingClientRect();
      const s = toStage(p, r.width, r.height);
      return { x: r.left + s.x, y: r.top + s.y };
    },
    hit: (x, y) => host.canvas()?.hit(x, y) ?? null,
    inArea: (x, y) => { const r = host.area.getBoundingClientRect(); return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; },
    begin: (id, handle, x, y) => host.canvas()?.begin(id, handle, x, y) ?? false,
    move: (x, y) => host.canvas()?.move(x, y),
    end: (x, y) => host.canvas()?.end(x, y),
    cancel: () => host.canvas()?.cancel() ?? null,
    suggest: () => { const m = host.suggest(); say(m ?? "Asking for a suggestion."); if (m) flash(m); },
  };
  const controller = new GestureController(surface);
  const guard = new FrameRateGuard();

  const tracker = new HandTracker(video, {
    camera: () => setPhase("loading"),
    progress: (got, total) => {
      const pct = total ? Math.round((got / total) * 100) : 0;
      const bar = card.querySelector<HTMLElement>("#g-bar");
      if (bar) { bar.style.setProperty("--v", `${pct}%`); bar.setAttribute("aria-valuenow", String(pct)); }
      const txt = card.querySelector("#g-load");
      if (txt) txt.textContent = total ? `${(got / 1e6).toFixed(1)} of ${(total / 1e6).toFixed(1)} MB` : `${(got / 1e6).toFixed(1)} MB`;
    },
    frame: (lm, t) => onFrame(lm, t),
  });

  function onFrame(lm: Pt[] | null, t: number) {
      if (guard.frame(t) === "slow") { slowFps = guard.fps; stop("slow"); host.track("gesture_mode_changed", { state: "too_slow" }); return; }
      drawMarks(lm);
      const res = controller.step(lm, t);
      if (res.cancelled?.moved) { host.track("gesture_committed", { kind: res.cancelled.kind, result: "cancelled" }); say("Hand lost. The change was cancelled and the element went back."); }
      if (lm && phase !== "tracking") setPhase("tracking");
      if (!lm && controller.machine.state === "idle" && phase === "tracking") setPhase("lost");
      drawCursor(res.cursor);
  }

  /* ---------- start and stop ---------- */
  async function start() {
    guard.reset(); controller.reset();
    document.body.classList.add("pg-gesture-on");
    host.tile.setAttribute("aria-pressed", "true");
    host.track("gesture_mode_changed", { state: "requested" });
    setPhase("requesting");
    try {
      await tracker.start();
    } catch (e) {
      const err = e as StartError;
      off();
      setPhase(err === "permission_denied" ? "denied" : err === "no_camera" ? "nocamera" : "failed");
      host.track("gesture_mode_changed", { state: err === "permission_denied" ? "permission_denied" : err === "no_camera" ? "no_camera" : "model_failed" });
      return;
    }
    if (!tracker.active) return;                     // turned off while waiting
    marks.width = video.videoWidth || 640; marks.height = video.videoHeight || 480;
    setPhase("lost");
    firstTimeHelp();
    host.track("gesture_mode_changed", { state: "tracking_started" });
    say("Gesture mode on. The camera is active. Raise one hand.");
  }

  /** Release the camera and tidy up; `next` is what the card shows afterwards. */
  function stop(next: Phase = "off") {
    const was = tracker.active;
    off();
    setPhase(next);
    if (next === "off" && was) { host.track("gesture_mode_changed", { state: "off" }); say("Gesture mode off. The camera is released."); }
    if (next === "slow") say("Hand tracking ran too slowly on this device, so gesture mode is off. Pointer and keyboard work as usual.");
  }

  function off() {
    controller.reset();
    tracker.stop();
    document.body.classList.remove("pg-gesture-on");
    host.tile.setAttribute("aria-pressed", "false");
    cursorEl.hidden = true;
    marks.getContext("2d")?.clearRect(0, 0, marks.width, marks.height);
  }

  /* ---------- drawing ---------- */
  function setPhase(p: Phase) {
    phase = p;
    const st: Record<Phase, string> = {
      off: "",
      requesting: `<span class="bl-spin" aria-hidden="true"></span><div><b>Waiting for permission</b>Allow camera access in the browser prompt.</div>`,
      loading: `<span class="bl-spin" aria-hidden="true"></span><div><b>Loading hand tracking</b><span id="g-load">Starting</span><div class="bl-progress" id="g-bar" style="--v:0%" role="progressbar" aria-valuenow="0" aria-valuemin="0" aria-valuemax="100" aria-label="Hand tracking download"></div></div>`,
      tracking: `${icon("pass", "--color-pass")}<div><b>Tracking your hand</b></div>`,
      lost: `${icon("warn", "--color-warn")}<div><b>Hand not in view</b>Raise one hand to the camera.</div>`,
      denied: `${icon("fail", "--color-fail")}<div><b>Camera access was blocked</b>Allow the camera in your browser's site settings, then try again. Pointer and keyboard work as usual.</div><button class="bl-btn bl-btn--secondary bl-btn--sm" type="button" data-g="retry">Try again</button>`,
      nocamera: `${icon("camoff")}<div><b>No camera found</b>Connect a webcam to use gestures. Pointer and keyboard work as usual.</div><button class="bl-btn bl-btn--secondary bl-btn--sm" type="button" data-g="retry">Try again</button>`,
      failed: `${icon("fail", "--color-fail")}<div><b>Hand tracking could not start</b>The download did not finish. The camera has been turned off. Pointer and keyboard work as usual.</div><button class="bl-btn bl-btn--secondary bl-btn--sm" type="button" data-g="retry">Try again</button>`,
      slow: `${icon("warn", "--color-warn")}<div><b>Too slow on this device</b>Hand tracking ran at ${Math.round(slowFps)} frames a second, below the 15 it needs, so gesture mode is off. Pointer and keyboard work as usual.</div><button class="bl-btn bl-btn--secondary bl-btn--sm" type="button" data-g="retry">Try again</button>`,
    };
    const state = card.querySelector<HTMLElement>("#g-state")!;
    state.innerHTML = st[p] + (notice && (p === "tracking" || p === "lost") ? `<p class="pg-gesture__notice">${notice}</p>` : "");
    state.setAttribute("role", p === "denied" || p === "failed" ? "alert" : "status");
    card.hidden = p === "off";
    card.querySelector<HTMLElement>("#g-cam")!.hidden = !tracker.active;
    if (p !== "tracking" && p !== "lost") showHelp(false);
    helpBtn.hidden = p !== "tracking" && p !== "lost";
    // The camera-on indicator lives on the top-bar tile, which is always in view (TR-V2).
    document.body.classList.toggle("pg-cam-live", tracker.active);
    host.tile.title = tracker.active ? "Gesture mode: camera on. Click to turn off." : "Gesture mode (experimental)";
    if (p !== "tracking") cursorEl.hidden = p !== "lost" || cursorEl.hidden;
  }

  function flash(m: string) {
    notice = m; setPhase(phase);
    clearTimeout(noticeTimer);
    noticeTimer = window.setTimeout(() => { notice = ""; setPhase(phase); }, 4000);
  }

  const LABEL: Record<Cursor["kind"], string> = { idle: "", hover: "Pinch to grab", grab: "Holding", resize: "Resizing", lost: "Lost", hold: "Keep holding" };
  let lastCursor: Pt | null = null;
  function drawCursor(c: Cursor) {
    lastCursor = c.p;
    if (!c.p) { cursorEl.hidden = true; return; }
    cursorEl.hidden = false;
    cursorEl.style.left = `${c.p.x}px`; cursorEl.style.top = `${c.p.y}px`;
    const svg = cursorEl.querySelector("svg")!;
    const key = c.kind === "hold" ? `hold:${Math.round(c.hold * 20)}` : c.kind;
    if (svg.dataset.k !== key) {
      svg.dataset.k = key;
      // The held-palm arc fills as the hold goes on (design system: hand cursor, "palm held, progress").
      svg.innerHTML = c.kind === "hold"
        ? `<use href="#c-hold"/><circle cx="24" cy="24" r="17" fill="none" stroke="var(--color-ink)" stroke-width="3" stroke-dasharray="107 107"/><circle cx="24" cy="24" r="17" fill="none" stroke="#B9A6FF" stroke-width="2.5" stroke-linecap="round" stroke-dasharray="${(c.hold * 106.8).toFixed(1)} 107" transform="rotate(-90 24 24)"/>`
        : `<use href="#c-${c.kind}"/>`;
    }
    const label = cursorEl.querySelector<HTMLElement>(".bl-cursor__label")!;
    label.hidden = !LABEL[c.kind];
    label.textContent = LABEL[c.kind];
  }

  function drawMarks(lm: Pt[] | null) {
    const c = marks.getContext("2d"); if (!c) return;
    c.clearRect(0, 0, marks.width, marks.height);
    if (!lm) return;
    const W = marks.width, H = marks.height;
    c.lineWidth = 4; c.strokeStyle = "rgba(255,209,46,.9)";
    c.beginPath(); for (const [a, b] of BONES) { c.moveTo(lm[a]!.x * W, lm[a]!.y * H); c.lineTo(lm[b]!.x * W, lm[b]!.y * H); } c.stroke();
  }

  function say(m: string) { BL?.say?.(m); }

  /* ---------- wiring ---------- */
  host.tile.addEventListener("click", () => (tracker.active || phase === "requesting" || phase === "loading" ? stop() : void start()));
  card.addEventListener("click", e => {
    const a = (e.target as HTMLElement).closest<HTMLElement>("[data-g]")?.dataset.g;
    if (a === "close") { stop(); host.tile.focus(); }
    if (a === "retry") void start();
    if (a === "help") showHelp(helpBtn.getAttribute("aria-expanded") !== "true");
  });
  // A hidden tab pauses the camera; frame-rate counting starts over on return.
  document.addEventListener("visibilitychange", () => guard.reset());
  // Phones get the reduced view: no canvas editing, no gestures.
  matchMedia("(max-width: 699px)").addEventListener("change", e => { if (e.matches && tracker.active) stop(); });

  // Dev only: feed recorded or scripted landmarks through the real page (the app's browser pane has no camera).
  if (import.meta.env.DEV) (window as any).__gestures = { onFrame, setPhase, controller, guard };

  /** The element under the hand cursor while tracking, for "this" in voice commands. */
  function pointed(): string | null {
    if (!tracker.active || !lastCursor || phase !== "tracking") return null;
    return host.canvas()?.hit(lastCursor.x, lastCursor.y)?.id ?? null;
  }

  return { stop, get phase() { return phase; }, controller, pointed };
}
