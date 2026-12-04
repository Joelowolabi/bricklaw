/* ==========================================================================
   Canvas view: zoom and pan.
   The board is scaled with CSS zoom, so layout, scroll size and pointer
   positions all agree. The world around the phone is wide, so cards can be
   parked beside it; the canvas scrolls.
     zoom   − / + buttons, Ctrl or Cmd with the wheel, the % button fits the phone
     pan    hold Space and drag, drag with the middle mouse button, or scroll
   ========================================================================== */

export interface ViewHost {
  area: HTMLElement;          // the scrolling canvas
  board: () => HTMLElement | null;
  pct: HTMLElement;           // shows the zoom level
  onChange?: () => void;
}

const MIN = 0.4, MAX = 2;
const STEPS = [0.4, 0.5, 0.67, 0.75, 0.9, 1, 1.25, 1.5, 2];

export function initView(host: ViewHost) {
  let z = 1;
  let space = false;
  let pan: { x: number; y: number; left: number; top: number; id: number } | null = null;

  function set(next: number, anchor?: { x: number; y: number }) {
    const prev = z;
    z = Math.round(Math.max(MIN, Math.min(MAX, next)) * 100) / 100;
    const board = host.board();
    if (!board) return;
    // Keep the point under the cursor (or the view's centre) where it is.
    const a = host.area.getBoundingClientRect();
    const ax = anchor ? anchor.x - a.left : a.width / 2, ay = anchor ? anchor.y - a.top : a.height / 2;
    const wx = (host.area.scrollLeft + ax) / prev, wy = (host.area.scrollTop + ay) / prev;
    board.style.setProperty("zoom", String(z));
    host.area.scrollLeft = wx * z - ax;
    host.area.scrollTop = wy * z - ay;
    host.pct.textContent = `${Math.round(z * 100)}%`;
    host.pct.setAttribute("aria-label", `Zoom ${Math.round(z * 100)}%. Fit the phone to the canvas.`);
    host.onChange?.();
  }

  const step = (dir: 1 | -1) => {
    const i = dir > 0 ? STEPS.findIndex(s => s > z + 0.001) : STEPS.map(s => s < z - 0.001).lastIndexOf(true);
    set(i < 0 ? (dir > 0 ? MAX : MIN) : STEPS[i]!);
  };

  /** Fit the phone to the visible canvas (never above 100%) and centre it. */
  function fit() {
    const board = host.board(), phone = board?.querySelector<HTMLElement>(".fd");
    if (!board || !phone) return;
    board.style.setProperty("zoom", "1");
    const a = host.area.getBoundingClientRect();
    const h = phone.offsetHeight + 96, w = phone.offsetWidth + 160;
    z = 1;
    set(Math.min(1, (a.height - 40) / h, (a.width - 40) / w));
    centre();
  }

  function centre() {
    const board = host.board(), phone = board?.querySelector<HTMLElement>(".fd");
    if (!phone) return;
    const p = phone.getBoundingClientRect(), a = host.area.getBoundingClientRect();
    host.area.scrollLeft += p.left + p.width / 2 - (a.left + a.width / 2);
    host.area.scrollTop += p.top - a.top - 72;
  }

  host.area.addEventListener("wheel", e => {
    if (!(e.ctrlKey || e.metaKey)) return;
    e.preventDefault();
    set(z * (e.deltaY < 0 ? 1.1 : 1 / 1.1), { x: e.clientX, y: e.clientY });
  }, { passive: false });

  const typing = (t: EventTarget | null) => !!(t as HTMLElement | null)?.closest?.("input, textarea, select, [contenteditable]");
  document.addEventListener("keydown", e => {
    if (e.code === "Space" && !typing(e.target) && !space) { space = true; host.area.classList.add("pg-can-pan"); if (e.target === document.body || host.area.contains(e.target as Node)) e.preventDefault(); }
  });
  document.addEventListener("keyup", e => { if (e.code === "Space") { space = false; host.area.classList.remove("pg-can-pan"); } });
  window.addEventListener("blur", () => { space = false; host.area.classList.remove("pg-can-pan"); });

  // Capture phase, so a pan never starts an element drag underneath.
  host.area.addEventListener("pointerdown", e => {
    if (!(space && e.button === 0) && e.button !== 1) return;
    e.preventDefault(); e.stopPropagation();
    pan = { x: e.clientX, y: e.clientY, left: host.area.scrollLeft, top: host.area.scrollTop, id: e.pointerId };
    host.area.classList.add("pg-panning");
    try { host.area.setPointerCapture(e.pointerId); } catch { /* synthetic pointers */ }
  }, true);
  host.area.addEventListener("pointermove", e => {
    if (!pan) return;
    host.area.scrollLeft = pan.left - (e.clientX - pan.x);
    host.area.scrollTop = pan.top - (e.clientY - pan.y);
  });
  const stop = () => { pan = null; host.area.classList.remove("pg-panning"); };
  host.area.addEventListener("pointerup", stop);
  host.area.addEventListener("pointercancel", stop);

  return { zoom: () => z, set, step, fit, centre };
}
