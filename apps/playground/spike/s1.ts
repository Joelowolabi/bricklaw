/* ==========================================================================
   S-1 spike page (TRD §9): track one hand, smooth it, move a box.
   Measures frame rate, detection time, cursor jitter (raw vs smoothed),
   and per-trial completion time, wrong grabs, drops and tracking losses.
   Frames and landmarks never leave the device (TR-V1); only the model and
   runtime files are downloaded.
   ========================================================================== */
import "../../../design-system/tokens.css";
import "../../../design-system/components.css";
import "./s1.css";
import "../../../design-system/system.js";
import { FilesetResolver, HandLandmarker } from "@mediapipe/tasks-vision";
import wasmLoaderPath from "../../../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.js?url";
import wasmBinaryPath from "../../../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.wasm?url";
import { Jitter, OneEuro2D, PinchMachine, Trail, pinchPoint, toStage, type Pt } from "./gesture-logic";

void FilesetResolver; // the fileset is given directly, so the runtime loads from this server, not a CDN

const MODEL_URL = "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";
const HIT_PX = 28;
/** Page version, so results from before and after a change can be told apart. 2: no double-counted trials, grab and drop look back in time. */
const PAGE_VERSION = 2;
/** Test a grab where the pinch began closing (two frames confirm a grab, about 70 ms at 30 fps). */
const GRAB_LOOKBACK_MS = 100;
/** Land a drop where the hand was before the fingers started opening. */
const RELEASE_ROLLBACK_MS = 120;

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const icon = (n: string, color?: string) => `<svg class="bl-icon" aria-hidden="true"${color ? ` style="color:var(${color})"` : ""}><use href="#i-${n}"/></svg>`;
const median = (a: number[]) => { if (!a.length) return NaN; const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]!; };
const fmt = (n: number, d = 0) => (Number.isFinite(n) ? n.toFixed(d) : "–");

/* ---------------- state ---------------- */
type Phase = "off" | "requesting" | "loading" | "tracking" | "lost" | "denied" | "nocamera" | "failed";
let phase: Phase = "off";
let failDetail = "";
let stream: MediaStream | null = null;
let landmarker: HandLandmarker | null = null;
let delegate: "GPU" | "CPU" = "GPU";
let modelKB = 0, loadMs = 0;
let running = false;

const video = $<HTMLVideoElement>("video");
const marks = $<HTMLCanvasElement>("marks");
const stage = $("stage"), box = $("box"), target = $("target"), cursor = $("cursor"), raw = $("raw");

const filter = new OneEuro2D(1.0, 0.02);
const machine = new PinchMachine();
const jRaw = new Jitter(30), jSmooth = new Jitter(30);
let smoothOn = true;
let lighting: "good" | "dim" = "good";

const frameTimes: number[] = [];   // detection timestamps, last 2 s
const inferMs: number[] = [];      // last 120 detections
let cur: Pt | null = null;         // smoothed cursor, stage px

/* trial */
interface Trial { ms: number; wrongGrabs: number; drops: number; cancels: number; lighting: string; smoothing: boolean }
const trials: Trial[] = [];
let trialStart: number | null = null;
let wrongGrabs = 0, drops = 0, cancels = 0;
let boxPos: Pt = { x: 0, y: 0 }, homePos: Pt = { x: 0, y: 0 }, targetPos: Pt = { x: 0, y: 0 };
let held: { dx: number; dy: number } | null = null;
/** True from a successful drop until the next trial: a second grab and drop cannot record the same trial again. */
let locked = false;
const trail = new Trail();

/* steadiness */
const still: { raw: number[]; smooth: number[]; until: number } = { raw: [], smooth: [], until: 0 };
let stillResult: { raw: number; smooth: number; lighting: string } | null = null;

/* ---------------- UI: gesture panel ---------------- */
function renderPanel() {
  const t = $("toggle");
  const on = phase === "requesting" || phase === "loading" || phase === "tracking" || phase === "lost";
  t.setAttribute("aria-checked", String(on));
  (t as HTMLButtonElement).disabled = phase === "nocamera";
  const st: Record<Phase, string> = {
    off: `${icon("camoff")}<div><b>Off</b>Uses your webcam. Video stays on this device.</div>`,
    requesting: `<span class="bl-spin" aria-hidden="true"></span><div><b>Waiting for permission</b>Allow camera access in the browser prompt.</div>`,
    loading: `<span class="bl-spin" aria-hidden="true"></span><div><b>Loading hand tracking</b><span id="loadtxt">Starting</span><div class="bl-progress" id="loadbar" style="--v:0%" role="progressbar" aria-valuenow="0" aria-valuemin="0" aria-valuemax="100" aria-label="Hand tracking download"></div></div>`,
    tracking: `${icon("pass", "--color-pass")}<div><b>Tracking your hand</b>Pinch thumb and index finger to grab. Open them to drop.</div>`,
    lost: `${icon("warn", "--color-warn")}<div><b>Hand not in view</b>Raise one hand in front of the camera.</div>`,
    denied: `${icon("fail", "--color-fail")}<div><b>Camera access was blocked</b>Allow the camera in your browser's site settings, then try again.</div><button class="bl-btn bl-btn--secondary bl-btn--sm" type="button" data-act="retry">Try again</button>`,
    nocamera: `${icon("camoff")}<div><b>No camera found</b>Connect a webcam to run this test.</div>`,
    failed: `${icon("fail", "--color-fail")}<div><b>Hand tracking could not start</b>${failDetail || "The camera has been turned off."}</div><button class="bl-btn bl-btn--secondary bl-btn--sm" type="button" data-act="retry">Try again</button>`,
  };
  const g = $("gstate");
  g.innerHTML = st[phase];
  g.setAttribute("role", phase === "denied" || phase === "failed" ? "alert" : "status");
  $("camind").innerHTML = stream ? `<span class="bl-cam" role="status">Camera on<button type="button" data-act="off">Turn off</button></span>` : "";
}

function setPhase(p: Phase) { if (p !== phase) { phase = p; renderPanel(); } }

/* ---------------- start / stop ---------------- */
async function start() {
  setPhase("requesting");
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: "user" }, audio: false });
  } catch (e) {
    const n = (e as DOMException).name;
    stream = null;
    failDetail = "";
    setPhase(n === "NotAllowedError" || n === "SecurityError" ? "denied" : n === "NotFoundError" || n === "OverconstrainedError" ? "nocamera" : "failed");
    return;
  }
  video.srcObject = stream;
  await video.play().catch(() => {});
  setPhase("loading");
  renderPanel();
  try {
    if (!landmarker) await loadModel();
  } catch (e) {
    stop();
    failDetail = `The download did not finish (${(e as Error).message.slice(0, 80)}). The camera has been turned off.`;
    setPhase("failed");
    return;
  }
  marks.width = video.videoWidth || 640; marks.height = video.videoHeight || 480;
  running = true;
  setPhase("lost");
  newTrial();
  loop();
}

function stop() {
  running = false;
  stream?.getTracks().forEach(t => t.stop());   // TR-V2: turning off releases the camera
  stream = null;
  video.srcObject = null;
  if (held) cancelDrag();
  machine.state = "idle"; filter.reset(); cur = null;
  cursor.hidden = true; raw.hidden = true;
  marks.getContext("2d")?.clearRect(0, 0, marks.width, marks.height);
  setPhase("off");
}

async function loadModel() {
  const t0 = performance.now();
  const res = await fetch(MODEL_URL);
  if (!res.ok || !res.body) throw new Error(`model ${res.status}`);
  const total = Number(res.headers.get("content-length") ?? 0);
  const reader = res.body.getReader();
  const parts: Uint8Array[] = []; let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value); got += value.length;
    const pct = total ? Math.round((got / total) * 100) : 0;
    const bar = document.getElementById("loadbar");
    if (bar) { bar.style.setProperty("--v", `${pct}%`); bar.setAttribute("aria-valuenow", String(pct)); }
    const txt = document.getElementById("loadtxt");
    if (txt) txt.textContent = total ? `${(got / 1e6).toFixed(1)} of ${(total / 1e6).toFixed(1)} MB` : `${(got / 1e6).toFixed(1)} MB`;
  }
  const buf = new Uint8Array(got); let o = 0; for (const p of parts) { buf.set(p, o); o += p.length; }
  modelKB = Math.round(got / 1024);
  const fileset = { wasmLoaderPath, wasmBinaryPath };
  const make = (d: "GPU" | "CPU") => HandLandmarker.createFromOptions(fileset, {
    baseOptions: { modelAssetBuffer: buf, delegate: d }, runningMode: "VIDEO", numHands: 1,
    minHandDetectionConfidence: 0.5, minHandPresenceConfidence: 0.5, minTrackingConfidence: 0.5,
  });
  try { landmarker = await make("GPU"); delegate = "GPU"; }
  catch { landmarker = await make("CPU"); delegate = "CPU"; }
  loadMs = Math.round(performance.now() - t0);
}

/* ---------------- frame loop ---------------- */
let lastVideoTime = -1;
function loop() {
  if (!running) return;
  const next = () => ("requestVideoFrameCallback" in video ? (video as any).requestVideoFrameCallback(loop) : requestAnimationFrame(loop));
  if (video.readyState >= 2 && video.currentTime !== lastVideoTime && landmarker) {
    lastVideoTime = video.currentTime;
    const t = performance.now();
    const result = landmarker.detectForVideo(video, t);
    const done = performance.now();
    inferMs.push(done - t); if (inferMs.length > 120) inferMs.shift();
    frameTimes.push(done); while (frameTimes.length && done - frameTimes[0]! > 2000) frameTimes.shift();
    onFrame((result.landmarks[0] as Pt[] | undefined) ?? null, done);
  }
  next();
}

function onFrame(lm: Pt[] | null, t: number) {
  drawMarks(lm);
  const ev = machine.step(lm, t);
  const r = stage.getBoundingClientRect();

  if (lm) {
    const rawPt = toStage(pinchPoint(lm), r.width, r.height);
    const sm = filter.filter(rawPt, t);
    cur = smoothOn ? sm : rawPt;
    jRaw.push(rawPt); jSmooth.push(sm);
    trail.push(cur, t);
    if (t < still.until) { still.raw.push(jRaw.rms); still.smooth.push(jSmooth.rms); }
    else if (still.until && t >= still.until) finishStill();
    raw.hidden = !smoothOn; raw.style.left = `${rawPt.x}px`; raw.style.top = `${rawPt.y}px`;
    cursor.hidden = false;
    cursor.style.left = `${cur.x}px`; cursor.style.top = `${cur.y}px`;
    if (phase !== "tracking") setPhase("tracking");
    if (trialStart === null) trialStart = t;    // the clock starts when the hand is first found
  } else if (machine.state === "idle") {
    cursor.hidden = true; raw.hidden = true; filter.reset(); jRaw.reset(); jSmooth.reset(); trail.reset();
    if (phase === "tracking") setPhase("lost");
  } else {
    setCursor("lost");                           // inside the grace period
  }

  if (ev === "grab" && cur && !locked) {
    if (overBox(trail.at(t - GRAB_LOOKBACK_MS) ?? cur) || overBox(cur)) { held = { dx: boxPos.x - cur.x, dy: boxPos.y - cur.y }; box.classList.add("is-held"); box.classList.remove("is-back"); }
    else wrongGrabs++;
  }
  if (held && cur && machine.state === "grabbing") { boxPos = { x: cur.x + held.dx, y: cur.y + held.dy }; placeBox(); }
  if (ev === "release" && held) drop(t);
  if (ev === "cancel") { cancels++; cancelDrag(); }
  if (lm) setCursor(machine.state === "grabbing" ? "grab" : cur && overBox(cur) ? "hover" : "idle");
  target.classList.toggle("is-hit", onTarget());
  renderStats();
}

function setCursor(kind: "idle" | "hover" | "grab" | "lost") {
  const use = cursor.querySelector("use")!;
  if (use.getAttribute("href") !== `#c-${kind}`) use.setAttribute("href", `#c-${kind}`);
  $("cursor-l").textContent = { idle: "Hand", hover: "Pinch to grab", grab: "Holding", lost: "Lost" }[kind];
}

const overBox = (p: Pt) => Math.abs(p.x - boxPos.x) <= 60 + 8 && Math.abs(p.y - boxPos.y) <= 40 + 8;
const onTarget = () => Math.hypot(boxPos.x - targetPos.x, boxPos.y - targetPos.y) <= HIT_PX;
function placeBox() { box.style.left = `${boxPos.x}px`; box.style.top = `${boxPos.y}px`; }

function drop(t: number) {
  const before = trail.at(t - RELEASE_ROLLBACK_MS);
  if (before && held) { boxPos = { x: before.x + held.dx, y: before.y + held.dy }; placeBox(); }
  held = null; box.classList.remove("is-held");
  if (onTarget()) {
    locked = true;
    boxPos = { ...targetPos }; placeBox();
    trials.push({ ms: Math.round(t - (trialStart ?? t)), wrongGrabs, drops, cancels, lighting, smoothing: smoothOn });
    renderTrials();
    (window as any).BL?.say?.(`Placed in ${((t - (trialStart ?? t)) / 1000).toFixed(1)} seconds.`);
    setTimeout(newTrial, 700);
  } else drops++;
}

/** Tracking lost mid-drag: the box goes back where it started, never left half-moved (PR-07). */
function cancelDrag() {
  held = null; box.classList.remove("is-held"); box.classList.add("is-back");
  boxPos = { ...homePos }; placeBox();
}

function newTrial() {
  const r = stage.getBoundingClientRect();
  const pad = 90;
  const rnd = (lo: number, hi: number) => lo + Math.random() * (hi - lo);
  // box on one side, target on the other, so every trial is a real move
  const left = Math.random() < 0.5;
  homePos = { x: left ? rnd(pad, r.width * 0.35) : rnd(r.width * 0.65, r.width - pad), y: rnd(pad, r.height - pad) };
  targetPos = { x: left ? rnd(r.width * 0.65, r.width - 240) : rnd(pad, r.width * 0.35), y: rnd(pad, r.height - pad) };
  boxPos = { ...homePos };
  box.classList.remove("is-back"); placeBox();
  target.style.left = `${targetPos.x}px`; target.style.top = `${targetPos.y}px`;
  trialStart = phase === "tracking" ? performance.now() : null;
  wrongGrabs = 0; drops = 0; cancels = 0; locked = false;
  $("task").textContent = `Trial ${trials.length + 1}: pinch the box and drop it on the dashed target.`;
}

/* ---------------- steadiness ---------------- */
function startStill() {
  if (phase !== "tracking") { (window as any).BL?.say?.("Show one hand to the camera first."); return; }
  still.raw = []; still.smooth = []; still.until = performance.now() + 3000;
  $("still").textContent = "Hold your hand still…";
}
function finishStill() {
  still.until = 0;
  stillResult = { raw: median(still.raw), smooth: median(still.smooth), lighting };
  $("still").textContent = "Measure steadiness (3 s)";
  (window as any).BL?.say?.(`Steadiness: ${fmt(stillResult.raw, 1)} px raw, ${fmt(stillResult.smooth, 1)} px smoothed.`);
  renderStats(true);
}

/* ---------------- drawing and numbers ---------------- */
const BONES = [[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],[9,13],[13,14],[14,15],[15,16],[13,17],[17,18],[18,19],[19,20],[0,17]] as const;
function drawMarks(lm: Pt[] | null) {
  const c = marks.getContext("2d"); if (!c) return;
  c.clearRect(0, 0, marks.width, marks.height);
  if (!lm) return;
  const W = marks.width, H = marks.height;
  c.lineWidth = 3; c.strokeStyle = "rgba(255,209,46,.9)"; c.fillStyle = "#111";
  c.beginPath(); for (const [a, b] of BONES) { c.moveTo(lm[a]!.x * W, lm[a]!.y * H); c.lineTo(lm[b]!.x * W, lm[b]!.y * H); } c.stroke();
  for (const p of lm) { c.beginPath(); c.arc(p.x * W, p.y * H, 4, 0, Math.PI * 2); c.fill(); }
}

let lastStats = 0;
function renderStats(force = false) {
  const now = performance.now();
  if (!force && now - lastStats < 250) return;
  lastStats = now;
  const fps = frameTimes.length > 1 ? ((frameTimes.length - 1) * 1000) / (frameTimes[frameTimes.length - 1]! - frameTimes[0]!) : NaN;
  const rows: [string, string][] = [
    ["Frames per second", fmt(fps)],
    ["Detection time", `${fmt(median(inferMs), 1)} ms`],
    ["Runs on", landmarker ? delegate : "–"],
    ["Model", modelKB ? `${(modelKB / 1024).toFixed(1)} MB, ${(loadMs / 1000).toFixed(1)} s` : "–"],
    ["Wobble now, raw", `${fmt(jRaw.rms, 1)} px`],
    ["Wobble now, smoothed", `${fmt(jSmooth.rms, 1)} px`],
    ["Steadiness test", stillResult ? `${fmt(stillResult.raw, 1)} → ${fmt(stillResult.smooth, 1)} px` : "not run"],
  ];
  $("stats").innerHTML = rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("");
}

function renderTrials() {
  $("trials").innerHTML = trials.length
    ? trials.map((t, i) => `<tr><td>${i + 1}</td><td>${(t.ms / 1000).toFixed(1)} s</td><td>${t.wrongGrabs}</td><td>${t.drops}</td><td>${t.cancels}</td></tr>`).join("")
    : `<tr><td colspan="5">None yet.</td></tr>`;
}

function results() {
  const fps = frameTimes.length > 1 ? ((frameTimes.length - 1) * 1000) / (frameTimes[frameTimes.length - 1]! - frameTimes[0]!) : null;
  return {
    spike: "S-1", pageVersion: PAGE_VERSION, at: new Date().toISOString(),
    device: $<HTMLInputElement>("device").value.trim() || null, lighting, userAgent: navigator.userAgent,
    runtime: { delegate, modelMB: +(modelKB / 1024).toFixed(2), loadSeconds: +(loadMs / 1000).toFixed(1), fps: fps && +fps.toFixed(1), detectMsMedian: +median(inferMs).toFixed(1) },
    smoothing: { on: smoothOn, steadiness: filterSettings.mc, speedResponse: filterSettings.beta, grabLookbackMs: GRAB_LOOKBACK_MS, releaseRollbackMs: RELEASE_ROLLBACK_MS },
    steadiness: stillResult && { rawPx: +stillResult.raw.toFixed(2), smoothedPx: +stillResult.smooth.toFixed(2), lighting: stillResult.lighting },
    trials,
    summary: trials.length ? { count: trials.length, medianSeconds: +(median(trials.map(t => t.ms)) / 1000).toFixed(1), under60s: trials.filter(t => t.ms <= 60_000).length } : null,
  };
}

/* ---------------- wiring ---------------- */
const filterSettings = { mc: 1.0, beta: 0.02 };
function applyFilter() {
  filter.set(filterSettings.mc, filterSettings.beta);
  $("mc-o").textContent = filterSettings.mc.toFixed(1); $("beta-o").textContent = filterSettings.beta.toFixed(3);
  // the range's filled side and grip follow --v
  // never narrower than the value label, so the grip does not sit on the number
  const v = (pct: number) => `max(72px, ${pct}%)`;
  $("mc-r").style.setProperty("--v", v(((filterSettings.mc - 0.1) / 3.9) * 100));
  $("beta-r").style.setProperty("--v", v((filterSettings.beta / 0.1) * 100));
}

$("toggle").addEventListener("click", () => (phase === "off" || phase === "denied" || phase === "failed" ? void start() : stop()));
document.addEventListener("click", e => {
  const a = (e.target as HTMLElement).closest<HTMLElement>("[data-act]")?.dataset.act;
  if (a === "off") stop();
  if (a === "retry") void start();
});
$("smooth").addEventListener("click", () => { smoothOn = !smoothOn; $("smooth").setAttribute("aria-checked", String(smoothOn)); });
$("mc").addEventListener("input", e => { filterSettings.mc = Number((e.target as HTMLInputElement).value); applyFilter(); });
$("beta").addEventListener("input", e => { filterSettings.beta = Number((e.target as HTMLInputElement).value); applyFilter(); });
$("light").addEventListener("click", e => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-v]"); if (!b) return;
  lighting = b.dataset.v as typeof lighting;
  $("light").querySelectorAll("button").forEach(x => x.setAttribute("aria-checked", String(x === b)));
});
$("still").addEventListener("click", startStill);
$("newtrial").addEventListener("click", newTrial);
$("copy").addEventListener("click", async () => {
  const text = JSON.stringify(results(), null, 2);
  try { await navigator.clipboard.writeText(text); (window as any).BL?.say?.("Results copied. Paste them into the S-1 findings file."); }
  catch { console.log(text); (window as any).BL?.say?.("Could not copy. The results are in the browser console."); }
});
if (!navigator.mediaDevices?.getUserMedia) setPhase("nocamera");
window.addEventListener("resize", () => { if (!held) newTrial(); });

renderPanel(); applyFilter(); renderStats(true); newTrial();
(window as any).__s1 = { results, onFrame, machine };   // for scripted checks with recorded landmarks
