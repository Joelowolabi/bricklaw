/* Gesture logic (seeded by spike S-1), with synthetic landmarks (no camera). */
import { describe, expect, it } from "vitest";
import { Jitter, OneEuro2D, PinchMachine, pinchRatio, toStage, type Pt } from "../src/gestures/logic";

/** A 21-point hand with palm length 0.2 and a chosen thumb-to-index gap. */
function hand(gap: number, at: Pt = { x: 0.5, y: 0.5 }): Pt[] {
  const lm: Pt[] = Array.from({ length: 21 }, () => ({ ...at }));
  lm[0] = { x: at.x, y: at.y + 0.2 };     // wrist
  lm[9] = { x: at.x, y: at.y };           // middle knuckle
  lm[4] = { x: at.x - gap / 2, y: at.y - 0.05 };
  lm[8] = { x: at.x + gap / 2, y: at.y - 0.05 };
  return lm;
}

describe("S-1 gesture logic", () => {
  it("measures pinch relative to palm size", () => {
    expect(pinchRatio(hand(0.04))).toBeCloseTo(0.2);
    expect(pinchRatio(hand(0.2))).toBeCloseTo(1);
  });

  it("maps camera space to the stage, mirrored and clamped", () => {
    expect(toStage({ x: 0.15, y: 0.15 }, 1000, 500)).toEqual({ x: 1000, y: 0 });
    expect(toStage({ x: 0.5, y: 0.5 }, 1000, 500)).toEqual({ x: 500, y: 250 });
    expect(toStage({ x: 0.99, y: 0.99 }, 1000, 500)).toEqual({ x: 0, y: 500 });
  });

  it("grabs only after two pinched frames and releases with hysteresis", () => {
    const m = new PinchMachine();
    const ev = [hand(0.2), hand(0.04), hand(0.04), hand(0.08), hand(0.09), hand(0.12)].map((h, i) => m.step(h, i * 33));
    // found; first pinched frame; confirmed grab; 0.4 sits between thresholds; 0.45 still held; 0.6 releases
    expect(ev).toEqual(["found", null, "grab", null, null, "release"]);
  });

  it("a single flickered pinch frame is not a grab", () => {
    const m = new PinchMachine();
    expect([hand(0.2), hand(0.04), hand(0.2), hand(0.04), hand(0.2)].map((h, i) => m.step(h, i * 33))).toEqual(["found", null, null, null, null]);
  });

  it("brief tracking loss keeps the grab; longer loss cancels it", () => {
    const m = new PinchMachine();
    for (const [i, h] of [hand(0.2), hand(0.04), hand(0.04)].entries()) m.step(h, i * 33);
    expect(m.state).toBe("grabbing");
    expect(m.step(null, 100)).toBeNull();
    expect(m.step(null, 250)).toBeNull();
    expect(m.step(hand(0.04), 300)).toBeNull();            // back within 300 ms: still grabbing
    expect(m.state).toBe("grabbing");
    expect(m.step(null, 400)).toBeNull();
    expect(m.step(null, 720)).toBe("cancel");               // gone 320 ms: drag cancelled
    expect(m.state).toBe("idle");
  });

  it("One Euro smoothing cuts jitter on a still hand and still follows a move", () => {
    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5);
    const f = new OneEuro2D(1.0, 0.02);
    const raw = new Jitter(60), smooth = new Jitter(60);
    for (let i = 0; i < 120; i++) {
      const p = { x: 500 + rnd() * 8, y: 300 + rnd() * 8 };
      const s = f.filter(p, i * 33);
      if (i >= 60) { raw.push(p); smooth.push(s); }
    }
    expect(smooth.rms).toBeLessThan(raw.rms / 2);
    // then a fast move of 300 px: within 10 frames the cursor is most of the way there
    let s = { x: 0, y: 0 };
    for (let i = 120; i < 130; i++) s = f.filter({ x: 800, y: 300 }, i * 33);
    expect(s.x).toBeGreaterThan(760);
  });
});

describe("S-1 trail (grab and drop look back in time)", () => {
  it("returns where the cursor was at an earlier moment", async () => {
    const { Trail } = await import("../src/gestures/logic");
    const tr = new Trail(500);
    expect(tr.at(0)).toBeNull();
    for (let i = 0; i <= 10; i++) tr.push({ x: i * 10, y: 0 }, i * 33);
    expect(tr.at(330)).toEqual({ x: 100, y: 0 });
    expect(tr.at(330 - 120)).toEqual({ x: 60, y: 0 });     // 198 ms → frame at 198
    expect(tr.at(-50)).toEqual({ x: 0, y: 0 });             // earlier than everything: the oldest
    tr.push({ x: 999, y: 0 }, 2000);                        // old points drop out after 500 ms
    expect(tr.at(1000)).toEqual({ x: 999, y: 0 });
  });
});
