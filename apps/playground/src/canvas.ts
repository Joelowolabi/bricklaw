/* ==========================================================================
   Canvas editing (PR-06): select, move and resize by pointer and keyboard.
   Every change is a proposal until commit (pointer release, or Enter).
   Commit goes through session.proposeEdit(); a rejected edit snaps back
   with a spring and the frame names the rule that said no.
   ========================================================================== */
import type { Spec } from "@bricklaw/core";
import type { Session } from "./session";
import { canMove, indexOf, reorder, resizeProp, resizeSteps, setProp, siblingsOf, stepValue, type EditKind } from "./edit";

declare const BL: any;

export interface CanvasHost {
  board: HTMLElement;
  hint: HTMLElement;
  session: () => Session;
  /** Draw a spec on the board. "proposed" is shown dashed and dimmed, never as applied. */
  draw: (spec: Spec, state: "applied" | "proposed") => void;
}

interface Drop { id: string; kind: EditKind; dy: number; at: number }

export function initCanvas(host: CanvasHost) {
  const { board, hint } = host;
  let selected: string | null = null;
  let pending: { spec: Spec; kind: EditKind; label: string } | null = null;
  let lastDrop: Drop | null = null;
  const phone = () => matchMedia("(max-width: 699px)").matches;
  const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const s = () => host.session();
  const spec = () => pending?.spec ?? s().applied.spec;
  const el = (id: string) => board.querySelector<HTMLElement>(`[data-id="${CSS.escape(id)}"]`);
  const order = () => [...board.querySelectorAll<HTMLElement>("[data-id]")].map(e => e.dataset.id!).filter(id => id !== spec().root);
  const name = (id: string) => `${s().project.catalog.components[spec().elements[id]?.type ?? ""]?.label ?? spec().elements[id]?.type ?? "element"} #${id}`;

  board.tabIndex = 0;
  board.setAttribute("role", "application");
  board.setAttribute("aria-roledescription", "layout canvas");
  board.setAttribute("aria-label", "Layout canvas. Arrow keys select an element. Alt with up or down moves it. Shift with up or down resizes it. Enter applies, Escape cancels.");

  /* ---------- after every render: frame, snap-back, hint ---------- */
  function decorate() {
    board.querySelectorAll(".bl-sel").forEach(n => n.remove());
    if (selected && !s().applied.spec.elements[selected] && !pending) selected = null;
    if (selected) {
      const target = el(selected);
      if (target) {
        const drop = lastDrop && Date.now() - lastDrop.at < 1500 && lastDrop.id === selected ? lastDrop : null;
        const rejected = drop && s().note?.kind === "reverted";
        const frame = document.createElement("span");
        frame.className = `bl-sel${rejected ? " bl-sel--reverting" : ""}${document.body.classList.contains("pg-gesture-on") ? " bl-sel--gesture" : ""}${board.matches(":focus-visible") || board.contains(document.activeElement) ? " bl-sel--kbd" : ""}`;
        frame.setAttribute("aria-hidden", "true");
        const rule = rejected ? s().note!.body.replace(/^It broke ([^:]+):.*$/s, "$1") : "";
        const prop = resizeProp(spec(), selected);
        frame.innerHTML = rejected ? `<span class="bl-sel__chip">Reverted · ${esc(rule)}</span>`
          : `<i></i><i></i><i></i>${prop ? `<i class="pg-resize" title="Drag to change ${prop}"></i>` : "<i></i>"}<span class="bl-sel__chip">${esc(chip())}</span>`;
        target.appendChild(frame);
        if (rejected && drop && drop.kind === "move" && drop.dy && !reduced()) snapBack(target, drop.dy);
        if (rejected && drop) setTimeout(() => { if (lastDrop === drop) { lastDrop = null; decorate(); } }, 1600);   // back to a normal frame with handles
      }
    }
    lastDrop = lastDrop && Date.now() - lastDrop.at < 1500 ? lastDrop : null;
    renderHint();
  }

  function chip() {
    if (!selected) return "";
    const v = resizeProp(spec(), selected);
    const val = v ? ` · ${v} ${spec().elements[selected]!.props![v]}` : "";
    return `${pending ? "Proposed · " : ""}${name(selected)}${val}`;
  }

  function snapBack(target: HTMLElement, dy: number) {
    target.style.transition = "none";
    target.style.transform = `translateY(${dy}px)`;
    target.style.zIndex = "5";
    void target.offsetHeight;
    target.style.transition = "transform var(--dur-snap) var(--ease-spring)";
    target.style.transform = "";
    target.addEventListener("transitionend", () => { target.style.transition = ""; target.style.zIndex = ""; }, { once: true });
  }

  function renderHint() {
    if (phone()) { hint.hidden = true; return; }
    hint.hidden = false;
    const k = (t: string) => `<span class="bl-kbd">${t}</span>`;
    hint.innerHTML = !selected
      ? `<span>Click an element to select it, or focus the canvas and press ${k("↓")}</span>`
      : pending
        ? `<b>${esc(pending.label)}</b><span>${k("Enter")} apply</span><span>${k("Esc")} cancel</span>`
        : `<b>${esc(name(selected))}</b>${canMove(spec(), selected) ? `<span>Drag or ${k("Alt")}${k("↑↓")} move</span>` : ""}${resizeProp(spec(), selected) ? `<span>Corner or ${k("Shift")}${k("↑↓")} resize</span>` : ""}<span>${k("Esc")} deselect</span>`;
  }

  function select(id: string | null, announce = true) {
    if (pending) cancel();
    selected = id;
    decorate();
    if (id) el(id)?.scrollIntoView({ block: "nearest", behavior: reduced() ? "auto" : "smooth" });
    if (id && announce) {
      const sib = siblingsOf(spec(), id);
      BL.say(`${name(id)} selected${sib.length > 1 ? `, position ${sib.indexOf(id) + 1} of ${sib.length}` : ""}.`);
    }
  }

  /* ---------- commit and cancel ---------- */
  function commit(next: Spec, kind: EditKind, label: string, dy = 0, origin: "manual" | "gesture" | "voice" = "manual") {
    pending = null;
    lastDrop = { id: selected!, kind, dy, at: Date.now() };
    const res = s().proposeEdit(next, kind, label, origin);
    if (!res.applied) BL.say(`${kind === "move" ? "Move" : "Resize"} reverted. It broke ${res.failing.map(v => v.ruleName).join(", ")}.`);
    else BL.say(`${label}. All rules pass.`);
    return res;
  }

  function cancel() {
    if (!pending) return;
    pending = null;
    host.draw(s().applied.spec, "applied");
    decorate();
    BL.say("Change cancelled.");
  }

  function propose(next: Spec, kind: EditKind, label: string) {
    pending = { spec: next, kind, label };
    host.draw(next, "proposed");
    decorate();
    BL.say(`${label}. Press Enter to apply or Escape to cancel.`);
  }

  /* ---------- drag: shared by pointer and hand (MS-5) ---------- */
  let drag: null | { id: string; mode: EditKind; y0: number; started: boolean; slop: number; v0: number; prop: "gap" | "size" | null; steps: number[]; mids: number[]; from: number; target: HTMLElement; value?: number; to?: number } = null;

  /** Start a drag on `id` at screen height y. Selects the element first, like a click. Returns false when nothing can be dragged. */
  function beginDrag(id: string, handle: boolean, y: number, slop: number): boolean {
    if (id === spec().root) { select(null, false); return false; }
    if (id !== selected) select(id);
    if (pending) return false;
    const target = el(id);
    if (!target) return false;
    const prop = resizeProp(spec(), id);
    const sibs = siblingsOf(spec(), id).filter(x => x !== id).map(x => el(x)!.getBoundingClientRect()).map(r => r.top + r.height / 2);
    drag = { id, mode: handle && prop ? "resize" : "move", y0: y, started: false, slop, v0: prop ? Number(spec().elements[id]!.props![prop]) : 0, prop,
      steps: prop ? resizeSteps(spec(), s().rules, id, prop) : [], mids: sibs, from: indexOf(spec(), id), target };
    return true;
  }

  function moveDrag(y: number) {
    if (!drag) return;
    const dy = y - drag.y0;
    if (!drag.started && Math.abs(dy) < drag.slop) return;
    drag.started = true;
    if (drag.mode === "move") {
      if (!canMove(spec(), drag.id)) return;
      drag.target.style.transform = `translateY(${dy}px)`;
      drag.target.style.zIndex = "5";
      drag.target.classList.add("pg-dragging");
      drag.to = drag.mids.filter(m => m < y).length;
      setChip(`Move to position ${drag.to + 1} of ${drag.mids.length + 1}`);
    } else if (drag.prop) {
      // UT-2: one allowed step per stretch of movement (longer for the hand, which is less precise). Down is bigger.
      const per = drag.slop > 8 ? 36 : 20;
      drag.value = stepValue(drag.steps, drag.v0, Math.trunc(dy / per));
      drag.target.style[drag.prop === "gap" ? "gap" : "height"] = `${drag.value}px`;
      const top = drag.value === drag.steps.at(-1), bottom = drag.value === drag.steps[0];
      setChip(`${drag.prop} ${drag.value}px · ${top ? "largest allowed" : bottom ? "smallest allowed" : "down: bigger, up: smaller"}`);
    }
  }

  function endDrag(origin: "manual" | "gesture") {
    if (!drag) return;
    const d = drag; drag = null;
    if (!d.started) return;
    const dy = parseFloat(d.target.style.transform.replace(/[^-\d.]/g, "")) || 0;
    d.target.style.transform = ""; d.target.style.zIndex = ""; d.target.classList.remove("pg-dragging");
    if (d.mode === "move") {
      if (d.to === undefined || d.to === d.from) { lastDrop = { id: d.id, kind: "move", dy, at: Date.now() }; host.draw(s().applied.spec, "applied"); decorate(); if (dy && !reduced()) snapBack(el(d.id)!, dy); return; }
      commit(reorder(s().applied.spec, d.id, d.to), "move", `Moved ${name(d.id)} to position ${d.to + 1}`, dy, origin);
    } else if (d.prop && d.value !== undefined && d.value !== d.v0) {
      commit(setProp(s().applied.spec, d.id, d.prop, d.value), "resize", `Set ${d.prop} of ${name(d.id)} to ${d.value}px`, 0, origin);
    } else { host.draw(s().applied.spec, "applied"); decorate(); }
  }

  /** Drop the drag without committing; the element springs back. Says whether anything had moved. */
  function cancelDrag(): { kind: EditKind; moved: boolean } | null {
    if (!drag) return null;
    const d = drag; drag = null;
    const dy = parseFloat(d.target.style.transform.replace(/[^-\d.]/g, "")) || 0;
    d.target.style.transform = ""; d.target.style.zIndex = ""; d.target.classList.remove("pg-dragging");
    host.draw(s().applied.spec, "applied"); decorate();
    if (dy && !reduced()) { const back = el(d.id); if (back) snapBack(back, dy); }
    return { kind: d.mode, moved: d.started };
  }

  board.addEventListener("pointerdown", e => {
    if (phone() || e.button !== 0) return;
    const hit = (e.target as HTMLElement).closest<HTMLElement>("[data-id]");
    const handle = (e.target as HTMLElement).closest(".pg-resize");
    if (!hit && !handle) { select(null, false); return; }
    if (!beginDrag(handle ? selected! : hit!.dataset.id!, !!handle, e.clientY, 4)) return;
    try { board.setPointerCapture(e.pointerId); } catch { /* pens and synthetic pointers may refuse capture; dragging still works inside the board */ }
    e.preventDefault();
  });
  board.addEventListener("pointermove", e => moveDrag(e.clientY));
  board.addEventListener("pointerup", () => endDrag("manual"));
  board.addEventListener("pointercancel", () => { cancelDrag(); });

  /** What a hand at screen point (x, y) is over: the selected element's resize corner (with some slack), or an element. */
  function hit(x: number, y: number): { id: string; handle: boolean } | null {
    const corner = selected ? board.querySelector<HTMLElement>(".pg-resize") : null;
    if (corner) {
      const r = corner.getBoundingClientRect(), slack = 28;   // UT-2: a hand needs a bigger target than a mouse
      if (x >= r.left - slack && x <= r.right + slack && y >= r.top - slack && y <= r.bottom + slack) return { id: selected!, handle: true };
    }
    const under = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-id]");
    if (!under || !board.contains(under) || under.dataset.id === spec().root) return null;
    return { id: under.dataset.id!, handle: false };
  }

  /* Hand input moves about 5 px when held still (S-1), so a gesture drag waits for a clearer 12 px move before it starts. */
  const gesture = {
    hit,
    begin: (id: string, handle: boolean, y: number) => beginDrag(id, handle, y, 12),
    move: moveDrag,
    end: (y: number) => { moveDrag(y); endDrag("gesture"); },
    cancel: cancelDrag,
    get dragging() { return drag?.started ? drag.mode : null; },
  };

  function setChip(t: string) { const c = board.querySelector(".bl-sel__chip"); if (c) c.textContent = t; }

  /* ---------- keyboard ---------- */
  board.addEventListener("keydown", e => {
    if (phone()) return;
    const ids = order();
    if (!ids.length) return;
    const up = e.key === "ArrowUp", down = e.key === "ArrowDown";
    if ((up || down) && !e.altKey && !e.shiftKey) {
      e.preventDefault();
      const i = selected ? ids.indexOf(selected) : -1;
      select(ids[Math.max(0, Math.min(ids.length - 1, i + (down ? 1 : -1)))] ?? ids[0]!);
      return;
    }
    if (!selected) return;
    if ((up || down) && e.altKey) {
      e.preventDefault();
      if (!canMove(spec(), selected)) return BL.say(`${name(selected)} cannot move: it has no siblings.`);
      const i = indexOf(spec(), selected), n = siblingsOf(spec(), selected).length;
      const to = Math.max(0, Math.min(n - 1, i + (down ? 1 : -1)));
      if (to !== i) propose(reorder(spec(), selected, to), "move", `Move ${name(selected)} to position ${to + 1} of ${n}`);
      return;
    }
    if ((up || down) && e.shiftKey) {
      e.preventDefault();
      const prop = resizeProp(spec(), selected);
      if (!prop) return BL.say(`${name(selected)} has no size to change.`);
      const v = stepValue(resizeSteps(spec(), s().rules, selected, prop), Number(spec().elements[selected]!.props![prop]), up ? 1 : -1);
      propose(setProp(spec(), selected, prop, v), "resize", `Set ${prop} of ${name(selected)} to ${v}px`);
      return;
    }
    if (e.key === "Enter" && pending) { e.preventDefault(); commit(pending.spec, pending.kind, pending.label.replace(/^Move/, "Moved").replace(/^Set/, "Set")); return; }
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); if (pending) cancel(); else select(null, false); }
  });
  board.addEventListener("focus", () => decorate());
  board.addEventListener("blur", () => decorate());

  /* Voice and typed commands: the same commit path, so edits look and check the same. */
  const voice = {
    selected: () => selected,
    select: (id: string | null) => select(id, false),
    edit: (next: Spec, kind: EditKind, label: string) => { if (pending) cancel(); return commit(next, kind, label, 0, "voice"); },
    hit,
  };

  return { decorate, hasPending: () => !!pending, cancel, gesture, voice };
}

const esc = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
