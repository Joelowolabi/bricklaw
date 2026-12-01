/* ==========================================================================
   Gesture controller (MS-5): hand frames in, canvas actions out.
   Pinch on an element grabs and moves it. Pinch on the selected element's
   corner resizes it. Opening the fingers drops, and the drop goes through the
   same validation as a pointer edit (PR-06, PR-07). An open palm held still
   asks for a suggestion. Losing the hand for longer than the grace period
   cancels the drag, so nothing is left half-moved.
   No DOM and no camera here, so recorded landmark sequences can drive it in tests (T-07).
   ========================================================================== */
import { GRAB_LOOKBACK_MS, OneEuro2D, PalmHold, PinchMachine, RELEASE_ROLLBACK_MS, Trail, isOpenPalm, pinchPoint, type HandEvent, type Pt } from "./logic";

export interface GestureSurface {
  /** Camera space (0–1) to screen pixels. */
  toScreen(p: Pt): Pt;
  /** What is under a screen point. */
  hit(x: number, y: number): { id: string; handle: boolean } | null;
  /** Start dragging at screen point (x, y); false when the element cannot be dragged. */
  begin(id: string, handle: boolean, x: number, y: number): boolean;
  move(x: number, y: number): void;
  /** Drop at (x, y) and commit through validation. */
  end(x: number, y: number): void;
  /** Abandon the drag; the element returns. Says whether it had moved. */
  cancel(): { kind: "move" | "resize"; moved: boolean } | null;
  /** Open palm held: ask for a suggestion. */
  suggest(): void;
  /** Whether a screen point is over the canvas. The palm countdown runs only there (UT-1). Omitted means anywhere. */
  inArea?(x: number, y: number): boolean;
}

export type CursorKind = "idle" | "hover" | "grab" | "resize" | "lost" | "hold";
export interface Cursor { p: Pt | null; kind: CursorKind; hold: number }
export interface StepResult { cursor: Cursor; event: HandEvent | "suggest"; cancelled?: { kind: "move" | "resize"; moved: boolean } }

export class GestureController {
  readonly machine = new PinchMachine();
  readonly filter = new OneEuro2D(1.0, 0.02);
  private trail = new Trail();
  // UT-2: 2 s, not 1.5 s, so an open hand that is about to pinch does not ask for a suggestion.
  private palm = new PalmHold(2000);
  private cur: Pt | null = null;
  private dragging: "move" | "resize" | null = null;

  constructor(private surface: GestureSurface) {}

  step(lm: Pt[] | null, t: number): StepResult {
    const ev = this.machine.step(lm, t);
    if (lm) {
      this.cur = this.filter.filter(this.surface.toScreen(pinchPoint(lm)), t);
      this.trail.push(this.cur, t);
    } else if (this.machine.state === "idle") {
      this.filter.reset(); this.trail.reset(); this.palm.reset(); this.cur = null;
    }
    const cur = this.cur;
    let event: StepResult["event"] = ev;
    let cancelled: StepResult["cancelled"];

    if (ev === "grab" && cur) {
      // Test where the pinch began closing first: closing the fingers moves the pinch point (S-1).
      const back = this.trail.at(t - GRAB_LOOKBACK_MS) ?? cur;
      const h = this.surface.hit(back.x, back.y) ?? this.surface.hit(cur.x, cur.y);
      if (h && this.surface.begin(h.id, h.handle, cur.x, cur.y)) this.dragging = h.handle ? "resize" : "move";
    }
    if (this.dragging && lm && cur && this.machine.state === "grabbing") this.surface.move(cur.x, cur.y);
    if (ev === "release" && this.dragging) {
      // Land where the hand was before the fingers started opening.
      const at = this.trail.at(t - RELEASE_ROLLBACK_MS) ?? cur;
      this.surface.end(at ? at.x : 0, at ? at.y : 0);
      this.dragging = null;
    }
    if (ev === "cancel" && this.dragging) {
      cancelled = this.surface.cancel() ?? undefined;
      this.dragging = null;
    }

    let hold = 0;
    // The countdown runs only over empty canvas: not outside it (UT-1), not over an element or handle (UT-2).
    const overCanvas = !!cur && (this.surface.inArea?.(cur.x, cur.y) ?? true) && !this.surface.hit(cur.x, cur.y);
    const r = lm && this.machine.state === "tracking" ? this.palm.step(isOpenPalm(lm) && overCanvas, cur, t) : this.palm.step(false, null, t);
    if (r === "fire") { this.surface.suggest(); event = "suggest"; }
    else hold = r;

    const kind: CursorKind = !lm ? "lost"
      : this.machine.state === "grabbing" ? (this.dragging === "resize" ? "resize" : "grab")
      : hold > 0 ? "hold"
      : cur && this.surface.hit(cur.x, cur.y) ? "hover" : "idle";
    return { cursor: { p: cur, kind, hold }, event, ...(cancelled ? { cancelled } : {}) };
  }

  /** Gesture mode turned off: drop any drag without committing and forget the hand. */
  reset() {
    if (this.dragging) { this.surface.cancel(); this.dragging = null; }
    this.machine.state = "idle"; this.filter.reset(); this.trail.reset(); this.palm.reset(); this.cur = null;
  }
}
