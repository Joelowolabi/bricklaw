/* T-07: gesture controller driven by synthetic landmark sequences (no camera, no DOM). */
import { describe, expect, it } from "vitest";
import { GestureController, type GestureSurface } from "../src/gestures/controller";
import { FrameRateGuard, isOpenPalm, type Pt } from "../src/gestures/logic";

/** A pinch-shaped hand: palm length 0.2, chosen thumb-to-index gap, fingers curled. */
function hand(gap: number, at: Pt): Pt[] {
  const lm: Pt[] = Array.from({ length: 21 }, () => ({ ...at }));
  lm[0] = { x: at.x, y: at.y + 0.2 };
  lm[9] = { x: at.x, y: at.y };
  lm[4] = { x: at.x - gap / 2, y: at.y - 0.05 };
  lm[8] = { x: at.x + gap / 2, y: at.y - 0.05 };
  return lm;
}
/** An open palm: four straight fingers, thumb out to the side. */
function palm(at: Pt): Pt[] {
  const lm: Pt[] = Array.from({ length: 21 }, () => ({ ...at }));
  lm[0] = { x: at.x, y: at.y + 0.2 };
  lm[9] = { x: at.x, y: at.y };
  lm[4] = { x: at.x - 0.15, y: at.y };
  [[6, 8, -0.03], [10, 12, 0], [14, 16, 0.03], [18, 20, 0.06]].forEach(([mid, tip, dx]) => {
    lm[mid!] = { x: at.x + dx!, y: at.y - 0.05 };
    lm[tip!] = { x: at.x + dx!, y: at.y - 0.12 };
  });
  return lm;
}

/** A fake canvas: one element "card" covering y 400–600 (screen = camera × 1000), with a resize corner at y 600–620. */
function rig() {
  const calls: string[] = [];
  const ends: number[] = [];
  let dragging = false;
  const surface: GestureSurface = {
    toScreen: p => ({ x: p.x * 1000, y: p.y * 1000 }),
    hit: (_x, y) => (y >= 600 && y <= 620 ? { id: "card", handle: true } : y >= 400 && y < 600 ? { id: "card", handle: false } : null),
    begin: (id, handle) => { calls.push(`begin ${id}${handle ? " handle" : ""}`); dragging = true; return true; },
    move: () => {},
    end: y => { calls.push("end"); ends.push(y); dragging = false; },
    cancel: () => { calls.push("cancel"); const was = dragging; dragging = false; return was ? { kind: "move", moved: true } : null; },
    suggest: () => calls.push("suggest"),
  };
  const c = new GestureController(surface);
  let t = 0;
  const feed = (lm: Pt[] | null, n = 1) => { let r; for (let i = 0; i < n; i++) { r = c.step(lm, t); t += 33; } return r!; };
  return { c, calls, ends, feed, at: () => t, skip: (ms: number) => { t += ms; } };
}

describe("T-07 gesture controller", () => {
  it("pinch on an element grabs it, moving drags it, opening the fingers drops and commits", () => {
    const r = rig();
    r.feed(hand(0.2, { x: 0.5, y: 0.5 }), 5);                 // open hand over the element
    expect(r.feed(hand(0.2, { x: 0.5, y: 0.5 })).cursor.kind).toBe("hover");
    r.feed(hand(0.04, { x: 0.5, y: 0.5 }), 3);                // pinch
    expect(r.calls).toEqual(["begin card"]);
    expect(r.feed(hand(0.04, { x: 0.5, y: 0.7 }), 15).cursor.kind).toBe("grab");
    r.feed(hand(0.2, { x: 0.5, y: 0.7 }));                     // open: release
    expect(r.calls).toEqual(["begin card", "end"]);
  });

  it("the drop lands where the hand was before the fingers started opening", () => {
    const r = rig();
    r.feed(hand(0.2, { x: 0.5, y: 0.5 }), 3);
    r.feed(hand(0.04, { x: 0.5, y: 0.5 }), 3);
    r.feed(hand(0.04, { x: 0.5, y: 0.6 }), 20);               // settle at 600
    r.feed(hand(0.08, { x: 0.5, y: 0.63 }));                  // fingers opening (still held) drag the point down
    r.feed(hand(0.09, { x: 0.5, y: 0.65 }));
    r.feed(hand(0.12, { x: 0.5, y: 0.66 }));                  // released
    expect(r.ends).toHaveLength(1);
    expect(r.ends[0]!).toBeLessThan(612);                       // not the drifted ~640
  });

  it("pinching empty space grabs nothing", () => {
    const r = rig();
    r.feed(hand(0.2, { x: 0.5, y: 0.2 }), 3);
    r.feed(hand(0.04, { x: 0.5, y: 0.2 }), 5);
    r.feed(hand(0.2, { x: 0.5, y: 0.2 }), 2);
    expect(r.calls).toEqual([]);
  });

  it("pinching the selected element's corner resizes", () => {
    const r = rig();
    r.feed(hand(0.2, { x: 0.5, y: 0.66 }), 5);            // pinch point sits 0.05 above the knuckle: screen y 610
    r.feed(hand(0.04, { x: 0.5, y: 0.66 }), 3);
    expect(r.calls).toEqual(["begin card handle"]);
    expect(r.feed(hand(0.04, { x: 0.5, y: 0.66 })).cursor.kind).toBe("resize");
  });

  it("losing the hand briefly keeps the drag; losing it longer cancels it and nothing commits", () => {
    const r = rig();
    r.feed(hand(0.2, { x: 0.5, y: 0.5 }), 3);
    r.feed(hand(0.04, { x: 0.5, y: 0.5 }), 3);
    r.feed(hand(0.04, { x: 0.5, y: 0.55 }), 5);
    r.feed(null, 6);                                           // about 200 ms: within grace
    expect(r.feed(hand(0.04, { x: 0.5, y: 0.56 })).cursor.kind).toBe("grab");
    const res = r.feed(null, 11);                              // over 300 ms
    expect(res.event).toBe("cancel");
    expect(res.cancelled).toEqual({ kind: "move", moved: true });
    expect(res.cursor.kind).toBe("lost");
    expect(r.calls).toEqual(["begin card", "cancel"]);
  });

  it("an open palm held still for 2 s asks for one suggestion; dropping and raising it again asks again", () => {
    const r = rig();
    let last = r.feed(palm({ x: 0.5, y: 0.3 }), 25);
    expect(last.cursor.kind).toBe("hold");
    expect(last.cursor.hold).toBeGreaterThan(0.3);
    r.feed(palm({ x: 0.5, y: 0.3 }), 60);                      // 2 s more: still only one
    expect(r.calls.filter(c => c === "suggest")).toHaveLength(1);
    r.feed(hand(0.2, { x: 0.5, y: 0.3 }), 3);                  // hand relaxes
    r.feed(palm({ x: 0.5, y: 0.3 }), 70);
    expect(r.calls.filter(c => c === "suggest")).toHaveLength(2);
  });

  it("an open palm over an element does not start the countdown, so getting ready to pinch is safe (UT-2)", () => {
    const r = rig();
    const last = r.feed(palm({ x: 0.5, y: 0.5 }), 90);           // screen y about 450: over "card"
    expect(last.cursor.kind).not.toBe("hold");
    expect(r.calls).toEqual([]);
  });

  it("a palm held outside the canvas does not start the countdown (UT-1)", () => {
    const r = rig();
    (r.c as any).surface.inArea = (x: number) => x > 400;           // canvas is the right part of the screen
    const last = r.feed(palm({ x: 0.2, y: 0.3 }), 80);
    expect(last.cursor.kind).not.toBe("hold");
    expect(r.calls).toEqual([]);
    r.feed(palm({ x: 0.6, y: 0.3 }), 80);                           // over the canvas: it asks
    expect(r.calls).toEqual(["suggest"]);
  });

  it("a moving palm does not ask", () => {
    const r = rig();
    for (let i = 0; i < 80; i++) r.feed(palm({ x: 0.3 + (i % 20) * 0.02, y: 0.3 }));
    expect(r.calls).toEqual([]);
  });

  it("turning gesture mode off mid-drag cancels without committing", () => {
    const r = rig();
    r.feed(hand(0.2, { x: 0.5, y: 0.5 }), 3);
    r.feed(hand(0.04, { x: 0.5, y: 0.5 }), 5);
    r.c.reset();
    expect(r.calls).toEqual(["begin card", "cancel"]);
  });
});

describe("open palm shape", () => {
  it("tells an open palm from a pinch or a fist", () => {
    expect(isOpenPalm(palm({ x: 0.5, y: 0.5 }))).toBe(true);
    expect(isOpenPalm(hand(0.04, { x: 0.5, y: 0.5 }))).toBe(false);
    expect(isOpenPalm(hand(0.2, { x: 0.5, y: 0.5 }))).toBe(false);   // fingers curled
  });
});

describe("frame-rate guard (TR-P3)", () => {
  const run = (fps: number, ms: number, g = new FrameRateGuard()) => { let out: "ok" | "slow" = "ok"; for (let t = 0; t <= ms; t += 1000 / fps) { out = g.frame(t); if (out === "slow") return { out, t }; } return { out, t: ms }; };
  it("30 fps is fine", () => expect(run(30, 20_000).out).toBe("ok"));
  it("10 fps stops gesture mode after the warm-up and 3 slow seconds", () => {
    const r = run(10, 20_000);
    expect(r.out).toBe("slow");
    expect(r.t).toBeGreaterThanOrEqual(6000);
    expect(r.t).toBeLessThan(7000);
  });
  it("a short dip does not stop it", () => {
    const g = new FrameRateGuard();
    let t = 0, out = "ok";
    for (; t < 5000; t += 33) out = g.frame(t);
    for (const end = t + 1500; t < end; t += 100) out = g.frame(t);     // 1.5 s at 10 fps
    for (const end = t + 5000; t < end; t += 33) if (g.frame(t) === "slow") out = "slow";
    expect(out).toBe("ok");
  });
});
