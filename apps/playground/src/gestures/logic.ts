/* ==========================================================================
   Gesture logic (MS-5, seeded by spike S-1): pure functions, no camera, so
   they can be unit tested with recorded or synthetic landmarks (TRD T-07).
   ========================================================================== */

export interface Pt { x: number; y: number; z?: number }

/* ---------- One Euro filter (Casiez, Roussel & Vogel, CHI 2012) ----------
   Smooths hard when the hand is still (kills jitter), smooths little when
   it moves fast (keeps lag low). Two knobs: minCutoff (jitter) and beta (lag). */
class LowPass {
  private y: number | null = null;
  filter(x: number, a: number) { this.y = this.y === null ? x : a * x + (1 - a) * this.y; return this.y; }
  get last() { return this.y; }
  reset() { this.y = null; }
}
const alpha = (cutoff: number, dt: number) => { const tau = 1 / (2 * Math.PI * cutoff); return 1 / (1 + tau / dt); };

export class OneEuro {
  private x = new LowPass(); private dx = new LowPass(); private t: number | null = null;
  constructor(public minCutoff = 1.0, public beta = 0.02, public dCutoff = 1.0) {}
  filter(value: number, tMs: number): number {
    const dt = this.t === null ? 1 / 60 : Math.max((tMs - this.t) / 1000, 1e-3);
    const prev = this.x.last;
    this.t = tMs;
    const d = prev === null ? 0 : (value - prev) / dt;
    const ed = this.dx.filter(d, alpha(this.dCutoff, dt));
    return this.x.filter(value, alpha(this.minCutoff + this.beta * Math.abs(ed), dt));
  }
  reset() { this.x.reset(); this.dx.reset(); this.t = null; }
}

export class OneEuro2D {
  private fx: OneEuro; private fy: OneEuro;
  constructor(minCutoff = 1.0, beta = 0.02) { this.fx = new OneEuro(minCutoff, beta); this.fy = new OneEuro(minCutoff, beta); }
  set(minCutoff: number, beta: number) { for (const f of [this.fx, this.fy]) { f.minCutoff = minCutoff; f.beta = beta; } }
  filter(p: Pt, tMs: number): Pt { return { x: this.fx.filter(p.x, tMs), y: this.fy.filter(p.y, tMs) }; }
  reset() { this.fx.reset(); this.fy.reset(); }
}

/* ---------- hand measures ----------
   MediaPipe landmark indices: 0 wrist, 4 thumb tip, 8 index tip, 9 middle knuckle. */
const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);

/** Thumb-to-index distance divided by palm length, so it does not change with distance from the camera. */
export function pinchRatio(lm: Pt[]): number {
  const palm = dist(lm[0]!, lm[9]!);
  return palm > 0 ? dist(lm[4]!, lm[8]!) / palm : Infinity;
}

/** The point the cursor follows: midway between thumb tip and index tip. */
export function pinchPoint(lm: Pt[]): Pt {
  return { x: (lm[4]!.x + lm[8]!.x) / 2, y: (lm[4]!.y + lm[8]!.y) / 2 };
}

/**
 * Camera space (0–1, not mirrored) → stage pixels, mirrored so moving your
 * hand right moves the cursor right. `inset` shrinks the active area so the
 * stage edges are reachable without the hand leaving the frame.
 */
export function toStage(p: Pt, w: number, h: number, inset = 0.15): Pt {
  const n = (v: number) => Math.min(1, Math.max(0, (v - inset) / (1 - 2 * inset)));
  return { x: (1 - n(p.x)) * w, y: n(p.y) * h };
}

/* ---------- pinch state with hysteresis and tracking-loss grace ----------
   idle → tracking → grabbing → (release) tracking; lost for longer than
   graceMs → idle, and any grab is cancelled (TRD §5 state machine). */
export type HandState = "idle" | "tracking" | "grabbing";
export type HandEvent = "found" | "grab" | "release" | "lost" | "cancel" | null;

export interface PinchConfig { grabBelow: number; releaseAbove: number; graceMs: number; confirmFrames: number }
export const DEFAULT_PINCH: PinchConfig = { grabBelow: 0.35, releaseAbove: 0.5, graceMs: 300, confirmFrames: 2 };

export class PinchMachine {
  state: HandState = "idle";
  private lostAt: number | null = null;
  private wasGrabbing = false;
  private streak = 0;
  constructor(public cfg: PinchConfig = DEFAULT_PINCH) {}

  /** Feed one frame: the landmarks, or null when no hand was found. Returns what happened this frame. */
  step(lm: Pt[] | null, tMs: number): HandEvent {
    if (!lm) {
      if (this.state === "idle") return null;
      if (this.lostAt === null) { this.lostAt = tMs; this.wasGrabbing = this.state === "grabbing"; }
      if (tMs - this.lostAt >= this.cfg.graceMs) {
        const cancelled = this.wasGrabbing;
        this.state = "idle"; this.lostAt = null; this.wasGrabbing = false; this.streak = 0;
        return cancelled ? "cancel" : "lost";
      }
      return null;
    }
    this.lostAt = null;
    const r = pinchRatio(lm);
    if (this.state === "idle") { this.state = "tracking"; this.streak = 0; return "found"; }
    if (this.state === "tracking") {
      // Require a few frames below the threshold, so a passing flicker is not a grab.
      this.streak = r < this.cfg.grabBelow ? this.streak + 1 : 0;
      if (this.streak >= this.cfg.confirmFrames) { this.state = "grabbing"; this.streak = 0; return "grab"; }
      return null;
    }
    if (r > this.cfg.releaseAbove) { this.state = "tracking"; return "release"; }
    return null;
  }
}

/* ---------- jitter: how far a still hand's cursor wanders ---------- */
export class Jitter {
  private buf: Pt[] = [];
  constructor(private n = 30) {}
  push(p: Pt) { this.buf.push(p); if (this.buf.length > this.n) this.buf.shift(); }
  reset() { this.buf = []; }
  /** Root-mean-square distance from the mean, in the same units as the points. */
  get rms(): number {
    if (this.buf.length < 5) return NaN;
    const mx = this.buf.reduce((s, p) => s + p.x, 0) / this.buf.length;
    const my = this.buf.reduce((s, p) => s + p.y, 0) / this.buf.length;
    return Math.sqrt(this.buf.reduce((s, p) => s + (p.x - mx) ** 2 + (p.y - my) ** 2, 0) / this.buf.length);
  }
}

/* ---------- trail: where the cursor was a moment ago ----------
   Closing or opening the fingers moves the pinch point itself. Looking a
   little back in time gives the position the person meant, so a grab is
   tested where the pinch started and a drop lands where the hand was
   before the fingers opened. */
export class Trail {
  private pts: { p: Pt; t: number }[] = [];
  constructor(private keepMs = 500) {}
  push(p: Pt, t: number) { this.pts.push({ p, t }); while (this.pts.length && t - this.pts[0]!.t > this.keepMs) this.pts.shift(); }
  reset() { this.pts = []; }
  /** The latest point recorded at or before time t; the oldest one if t is earlier than all of them; null if empty. */
  at(t: number): Pt | null {
    if (!this.pts.length) return null;
    for (let i = this.pts.length - 1; i >= 0; i--) if (this.pts[i]!.t <= t) return this.pts[i]!.p;
    return this.pts[0]!.p;
  }
}

/* ---------- timing settings carried over from spike S-1 ---------- */
/** Test a grab where the pinch began closing (two frames confirm a grab, about 70 ms at 30 fps). */
export const GRAB_LOOKBACK_MS = 100;
/** Land a drop where the hand was before the fingers started opening. */
export const RELEASE_ROLLBACK_MS = 120;

/* ---------- open palm: all four fingers straight, thumb away from the index ---------- */
const TIPS = [8, 12, 16, 20], MIDS = [6, 10, 14, 18];
export function isOpenPalm(lm: Pt[]): boolean {
  const w = lm[0]!;
  const straight = TIPS.every((tip, i) => dist(lm[tip]!, w) > dist(lm[MIDS[i]!]!, w) * 1.15);
  return straight && pinchRatio(lm) > 0.8;
}

/**
 * Open palm held still asks for a suggestion (PRD workflow step 7).
 * The arc fills over `holdMs`; moving more than `moveTolerance` px, closing
 * the hand or losing it starts over. After firing, the palm must drop before
 * it can fire again, so one long hold is one request.
 */
export class PalmHold {
  private since: number | null = null;
  private anchor: Pt | null = null;
  private armed = true;
  constructor(public holdMs = 1500, public moveTolerance = 24) {}
  /** Returns the fill from 0 to 1, or "fire" on the frame the hold completes. */
  step(open: boolean, p: Pt | null, t: number): number | "fire" {
    if (!open || !p) { this.since = null; this.anchor = null; this.armed = true; return 0; }
    if (!this.armed) return 0;
    if (!this.anchor || Math.hypot(p.x - this.anchor.x, p.y - this.anchor.y) > this.moveTolerance) { this.anchor = p; this.since = t; return 0; }
    const f = (t - this.since!) / this.holdMs;
    if (f >= 1) { this.armed = false; this.since = null; this.anchor = null; return "fire"; }
    return Math.max(0, f);
  }
  reset() { this.since = null; this.anchor = null; this.armed = true; }
}

/**
 * Frame-rate guard (TR-P3). S-1 ran only on one fast laptop, so slower machines
 * are untested. If tracking stays below `minFps` for `slowForMs` after a short
 * warm-up, gesture mode steps back to pointer and keyboard.
 */
export class FrameRateGuard {
  private times: number[] = [];
  private started: number | null = null;
  private slowSince: number | null = null;
  constructor(public minFps = 15, public warmupMs = 3000, public slowForMs = 3000, private windowMs = 2000) {}
  /** Call once per processed frame. Returns "slow" when gesture mode should stop. */
  frame(t: number): "ok" | "slow" {
    this.started ??= t;
    this.times.push(t);
    while (this.times.length && t - this.times[0]! > this.windowMs) this.times.shift();
    if (t - this.started < this.warmupMs) return "ok";
    if (this.fps < this.minFps) { this.slowSince ??= t; if (t - this.slowSince >= this.slowForMs) return "slow"; }
    else this.slowSince = null;
    return "ok";
  }
  /** Frames per second over the last window (frames counted, not intervals, so a stalled loop reads low). */
  get fps(): number { return this.times.length / (this.windowMs / 1000); }
  /** Start over, e.g. after the tab was hidden and the camera paused. */
  reset() { this.times = []; this.started = null; this.slowSince = null; }
}
