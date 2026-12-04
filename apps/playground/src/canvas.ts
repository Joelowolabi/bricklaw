/* ==========================================================================
   Canvas editing: select, move and resize by pointer, keyboard, hand and voice.
   The canvas is free: any element with a box (x, y, w, h) can be dragged
   anywhere, including off the phone screen, and resized from its corner.
   Positions snap to the grid while dragging. Every change is a proposal until
   commit (pointer release, or Enter). Commit goes through session.proposeEdit();
   a rejected edit springs back and the frame names the rule that said no.
   Elements without a box (the buttons inside the actions row) keep their
   height control: drag the corner, or Shift with up or down.
   ========================================================================== */
import { boxOf, type Spec } from "@bricklaw/core";
import { EDIT_WORD, type Session } from "./session";
import { MIN_BOX, alignSnap, canMove, duplicateCard, gridStep, hasBox, moveBoxes, removeCards, resizeProp, resizeSteps, setBox, setProp, snap, stepValue, type EditKind, type Guide } from "./edit";

declare const BL: any;

export interface CanvasHost {
  board: HTMLElement;
  hint: HTMLElement;
  session: () => Session;
  /** Draw a spec on the board. "proposed" is shown dashed and dimmed, never as applied. */
  draw: (spec: Spec, state: "applied" | "proposed") => void;
  /** Current canvas zoom (1 = 100%). Pointer deltas are divided by it. */
  zoom?: () => number;
}

interface Drop { id: string; kind: EditKind; dx: number; dy: number; at: number }

type Drag = {
  id: string; mode: "move" | "resize"; boxed: boolean; before: Set<string>; warn?: string; x0: number; y0: number; started: boolean; slop: number; target: HTMLElement;
  // free boxes
  bx: number; by: number; bw: number; bh: number; step: number; nx?: number; ny?: number; nw?: number; nh?: number; lim?: { minX: number; maxX: number; minY: number; maxY: number };
  // height of a boxless control (buttons)
  prop: "gap" | "size" | null; v0: number; steps: number[]; value?: number;
  // the rest of a multi-selection, moved by the same amount
  others: { id: string; target: HTMLElement }[];
};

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
  const canResize = (id: string) => hasBox(spec(), id) || !!resizeProp(spec(), id);
  /** Extra cards selected with Shift-click; they move and delete with the primary one. */
  const group = new Set<string>();
  const members = () => (selected && hasBox(spec(), selected) ? [selected, ...[...group].filter(id => id !== selected && hasBox(spec(), id))] : selected ? [selected] : []);

  board.tabIndex = 0;
  board.setAttribute("role", "application");
  board.setAttribute("aria-roledescription", "layout canvas");
  board.setAttribute("aria-label", "Layout canvas. Up and down arrows select an element. Alt with an arrow moves it one grid step. Shift with an arrow resizes it. Shift-click adds a card to the selection. Control D duplicates, Delete removes. Enter applies, Escape cancels.");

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
        const corner = canResize(selected) ? `<i class="pg-resize${hasBox(spec(), selected) ? " pg-resize--box" : ""}" title="Drag to resize"></i>` : "<i></i>";
        frame.innerHTML = rejected ? `<span class="bl-sel__chip">Reverted · ${esc(rule)}</span>`
          : `<i></i><i></i><i></i>${corner}<span class="bl-sel__chip">${esc(chip())}</span>`;
        target.appendChild(frame);
        if (rejected && drop && drop.kind === "move" && (drop.dx || drop.dy) && !reduced()) snapBack(target, drop.dx, drop.dy);
        if (rejected && drop) setTimeout(() => { if (lastDrop === drop) { lastDrop = null; decorate(); } }, 1600);
      }
    }
    for (const id of [...group]) if (!spec().elements[id] || id === selected) group.delete(id);
    for (const id of group) {
      const f = document.createElement("span");
      f.className = "bl-sel bl-sel--group";
      f.setAttribute("aria-hidden", "true");
      el(id)?.appendChild(f);
    }
    // Screen readers: every element has a name with its size and place; the canvas points at the selected one.
    for (const n of board.querySelectorAll<HTMLElement>("[data-id]")) {
      const id = n.dataset.id!;
      if (id === spec().root) continue;
      const b = boxOf(spec(), id);
      n.id = `bl-el-${id}`;
      n.setAttribute("role", "group");
      n.setAttribute("aria-label", `${name(id)}${b ? `, ${b.w} by ${b.h} at ${b.x}, ${b.y}` : ""}${group.has(id) ? ", also selected" : ""}`);
    }
    if (selected && el(selected)) board.setAttribute("aria-activedescendant", `bl-el-${selected}`);
    else board.removeAttribute("aria-activedescendant");
    lastDrop = lastDrop && Date.now() - lastDrop.at < 1500 ? lastDrop : null;
    renderHint();
  }

  function chip() {
    if (!selected) return "";
    const b = boxOf(spec(), selected);
    const v = resizeProp(spec(), selected);
    const val = b ? ` · ${b.w} × ${b.h} at ${b.x}, ${b.y}` : v ? ` · ${v} ${spec().elements[selected]!.props![v]}` : "";
    return `${pending ? "Proposed · " : ""}${name(selected)}${val}`;
  }

  function snapBack(target: HTMLElement, dx: number, dy: number) {
    target.style.transition = "none";
    target.style.transform = `translate(${dx}px, ${dy}px)`;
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
      ? `<span>Click an element to select it, then drag it anywhere. Or focus the canvas and press ${k("↓")}</span>`
      : pending
        ? `<b>${esc(pending.label)}</b><span>${k("Enter")} apply</span><span>${k("Esc")} cancel</span>`
        : `<b>${esc(group.size ? `${group.size + 1} cards` : name(selected))}</b>${canMove(spec(), selected) ? `<span>Drag anywhere or ${k("Alt")}${k("←↑↓→")} nudge</span>` : ""}${canResize(selected) && !group.size ? `<span>Corner or ${k("Shift")}${k("↑↓")} resize</span>` : ""}${hasBox(spec(), selected) ? `<span>${k("Shift")}click add · ${k("Ctrl")}${k("D")} duplicate · ${k("Del")} remove</span>` : ""}<span>${k("Esc")} deselect</span>`;
  }

  function select(id: string | null, announce = true, keepGroup = false) {
    if (pending) cancel();
    if (!keepGroup) group.clear();
    selected = id;
    decorate();
    if (id) el(id)?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: reduced() ? "auto" : "smooth" });
    if (id && announce) {
      const b = boxOf(spec(), id);
      BL.say(`${name(id)} selected${b ? `, ${b.w} by ${b.h} at ${b.x}, ${b.y}` : ""}.`);
    }
  }

  /* ---------- commit and cancel ---------- */
  function commit(next: Spec, kind: EditKind, label: string, dx = 0, dy = 0, origin: "manual" | "gesture" | "voice" = "manual") {
    pending = null;
    lastDrop = { id: selected!, kind, dx, dy, at: Date.now() };
    const res = s().proposeEdit(next, kind, label, origin);
    if (!res.applied) BL.say(`${EDIT_WORD[kind]} reverted. It broke ${res.failing.map(v => v.ruleName).join(", ")}.`);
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

  /* ---------- drag: shared by pointer and hand ---------- */
  let drag: Drag | null = null;

  /** How far a box may travel: it stays within the visible canvas, so it can never be lost off the edge. */
  function limits(b: { x: number; y: number; w: number; h: number }) {
    const area = (board.closest(".bl-canvas") as HTMLElement | null) ?? board.parentElement ?? board;
    const a = area.getBoundingClientRect(), screen = el(spec().root)?.getBoundingClientRect() ?? board.getBoundingClientRect();
    const z = zoom(), keep = 24;   // always leave a grab-able strip in view
    return { minX: Math.floor((a.left - screen.left) / z - b.w + keep), maxX: Math.ceil((a.right - screen.left) / z - keep), minY: Math.floor((a.top - screen.top) / z), maxY: Math.ceil((a.bottom - screen.top) / z - keep) };
  }
  const zoom = () => host.zoom?.() ?? 1;

  /* ---------- live check while dragging: what the drop would break, before you let go ---------- */
  let previewKey = "", warnedIds: string[] = [];
  function preview(d: Drag, candidate: Spec) {
    const key = JSON.stringify(boxOf(candidate, d.id));
    if (key === previewKey) return;
    previewKey = key;
    const report = s().check(candidate);
    const failing = report.verdicts.filter(v => v.status === "fail" && !d.before.has(v.ruleId));
    clearWarn();
    warnedIds = [...new Set(failing.flatMap(v => v.elements))];
    for (const id of warnedIds) el(id)?.classList.add("bl-el--warn");
    const warn = failing.length ? `Breaks ${failing.map(v => v.ruleName).join(", ")}` : "";
    if (warn !== (d.warn ?? "")) BL.say(warn ? `Dropping here ${warn.toLowerCase().replace(/^breaks/, "breaks")}.` : "Dropping here is allowed.");
    d.warn = warn;
    board.classList.toggle("pg-will-fail", !!failing.length);
  }
  function clearWarn() {
    for (const id of warnedIds) el(id)?.classList.remove("bl-el--warn");
    warnedIds = [];
    board.classList.remove("pg-will-fail");
  }

  /* ---------- alignment guides, drawn in screen coordinates inside the phone ---------- */
  function drawGuides(guides: Guide[]) {
    const root = el(spec().root);
    root?.querySelectorAll(".bl-guide").forEach(g => g.remove());
    if (!root) return;
    for (const g of guides) {
      const i = document.createElement("i");
      i.className = `bl-guide bl-guide--${g.axis}`;
      i.setAttribute("aria-hidden", "true");
      i.style.cssText = g.axis === "x" ? `left:${g.at}px;top:${g.from - 8}px;height:${g.to - g.from + 16}px` : `top:${g.at}px;left:${g.from - 8}px;width:${g.to - g.from + 16}px`;
      root.appendChild(i);
    }
  }

  /** Start a drag on `id` at screen point (x, y). Selects the element first, like a click. Returns false when nothing can be dragged. */
  function beginDrag(id: string, handle: boolean, x: number, y: number, slop: number): boolean {
    if (id === spec().root) { select(null, false); return false; }
    if (id !== selected) select(id);
    if (pending) return false;
    const target = el(id);
    if (!target) return false;
    const b = boxOf(spec(), id);
    const prop = b ? null : resizeProp(spec(), id);
    if (!b && !(handle && prop)) return false;   // boxless elements only resize
    drag = {
      id, mode: handle ? "resize" : "move", boxed: !!b, x0: x, y0: y, started: false, slop, target,
      before: new Set(s().report.verdicts.filter(v => v.status === "fail").map(v => v.ruleId)),
      bx: b?.x ?? 0, by: b?.y ?? 0, bw: b?.w ?? 0, bh: b?.h ?? 0, step: gridStep(spec(), s().rules, id),
      prop, v0: prop ? Number(spec().elements[id]!.props![prop]) : 0, steps: prop ? resizeSteps(spec(), s().rules, id, prop) : [],
      others: !handle && b ? members().filter(m => m !== id).map(m => ({ id: m, target: el(m)! })).filter(o => o.target) : [],
    };
    if (b) drag.lim = limits(b);
    return true;
  }

  function moveDrag(x: number, y: number) {
    if (!drag) return;
    const z = zoom();
    const dx = (x - drag.x0) / z, dy = (y - drag.y0) / z;
    if (!drag.started && Math.hypot(dx, dy) * z < drag.slop) return;
    drag.started = true;
    const d = drag;
    const base = s().applied.spec;
    if (d.boxed && d.mode === "move") {
      const lim = d.lim!;
      // Edges of other cards and the screen's margins win over the plain grid when close.
      const a = alignSnap(base, d.id, { x: d.bx + dx, y: d.by + dy, w: d.bw, h: d.bh }, 6 / z);
      d.nx = Math.max(lim.minX, Math.min(lim.maxX, a.x ?? snap(d.bx + dx, d.step)));
      d.ny = Math.max(lim.minY, Math.min(lim.maxY, a.y ?? snap(d.by + dy, d.step)));
      drawGuides(a.guides.filter(g => (g.axis === "x" ? a.x === d.nx : a.y === d.ny)));
      const ddx = d.nx - d.bx, ddy = d.ny - d.by;
      for (const t of [d.target, ...d.others.map(o => o.target)]) { t.style.transform = `translate(${ddx}px, ${ddy}px)`; t.style.zIndex = "5"; t.classList.add("pg-dragging"); }
      preview(d, moveBoxes(base, [d.id, ...d.others.map(o => o.id)], ddx, ddy));
      setChip(d.warn || `x ${d.nx} · y ${d.ny}`, !!d.warn);
    } else if (d.boxed) {
      d.nw = Math.max(MIN_BOX, snap(d.bw + dx, d.step));
      d.nh = Math.max(MIN_BOX, snap(d.bh + dy, d.step));
      d.target.style.width = `${d.nw}px`;
      d.target.style.height = `${d.nh}px`;
      d.target.classList.add("pg-dragging");
      preview(d, setBox(base, d.id, { w: d.nw, h: d.nh }));
      setChip(d.warn || `${d.nw} × ${d.nh}`, !!d.warn);
    } else if (d.prop) {
      // One allowed step per stretch of movement (longer for the hand, which is less precise). Down is bigger.
      const per = d.slop > 8 ? 36 : 20;
      d.value = stepValue(d.steps, d.v0, Math.trunc(dy / per));
      d.target.style[d.prop === "gap" ? "gap" : "height"] = `${d.value}px`;
      const top = d.value === d.steps.at(-1), bottom = d.value === d.steps[0];
      setChip(`${d.prop} ${d.value}px · ${top ? "largest allowed" : bottom ? "smallest allowed" : "down: bigger, up: smaller"}`);
    }
  }

  function clearDragStyle(d: Drag) {
    clearWarn(); drawGuides([]); previewKey = "";
    for (const t of [d.target, ...d.others.map(o => o.target)]) { t.style.transform = ""; t.style.zIndex = ""; t.classList.remove("pg-dragging"); }
    if (d.boxed && d.mode === "resize") { d.target.style.width = ""; d.target.style.height = ""; }
  }

  function endDrag(origin: "manual" | "gesture") {
    if (!drag) return;
    const d = drag; drag = null;
    if (!d.started) return;
    clearDragStyle(d);
    const base = s().applied.spec;
    if (d.boxed && d.mode === "move") {
      const nx = d.nx ?? d.bx, ny = d.ny ?? d.by;
      if (nx === d.bx && ny === d.by) { host.draw(base, "applied"); decorate(); return; }
      if (d.others.length) commit(moveBoxes(base, [d.id, ...d.others.map(o => o.id)], nx - d.bx, ny - d.by), "move", `Moved ${d.others.length + 1} cards by ${nx - d.bx}, ${ny - d.by}`, nx - d.bx, ny - d.by, origin);
      else commit(setBox(base, d.id, { x: nx, y: ny }), "move", `Moved ${name(d.id)} to ${nx}, ${ny}`, nx - d.bx, ny - d.by, origin);
    } else if (d.boxed) {
      const nw = d.nw ?? d.bw, nh = d.nh ?? d.bh;
      if (nw === d.bw && nh === d.bh) { host.draw(base, "applied"); decorate(); return; }
      commit(setBox(base, d.id, { w: nw, h: nh }), "resize", `Resized ${name(d.id)} to ${nw} × ${nh}`, 0, 0, origin);
    } else if (d.prop && d.value !== undefined && d.value !== d.v0) {
      commit(setProp(base, d.id, d.prop, d.value), "resize", `Set ${d.prop} of ${name(d.id)} to ${d.value}px`, 0, 0, origin);
    } else { host.draw(base, "applied"); decorate(); }
  }

  /** Drop the drag without committing; the element springs back. Says whether anything had moved. */
  function cancelDrag(): { kind: "move" | "resize"; moved: boolean } | null {
    if (!drag) return null;
    const d = drag; drag = null;
    const dx = (d.nx ?? d.bx) - d.bx, dy = (d.ny ?? d.by) - d.by;
    clearDragStyle(d);
    host.draw(s().applied.spec, "applied"); decorate();
    if ((dx || dy) && !reduced()) { const back = el(d.id); if (back) snapBack(back, dx, dy); }
    return { kind: d.mode, moved: d.started };
  }

  board.addEventListener("pointerdown", e => {
    if (phone() || e.button !== 0) return;
    const hitEl = (e.target as HTMLElement).closest<HTMLElement>("[data-id]");
    const handle = (e.target as HTMLElement).closest(".pg-resize");
    if (!hitEl && !handle) { select(null, false); return; }
    // Shift-click: add a card to the selection, or take it out. No drag starts.
    if (e.shiftKey && hitEl && !handle && selected && hitEl.dataset.id !== selected && hasBox(spec(), hitEl.dataset.id!) && hasBox(spec(), selected)) {
      e.preventDefault();
      const id = hitEl.dataset.id!;
      if (group.has(id)) group.delete(id); else group.add(id);
      decorate();
      BL.say(`${name(id)} ${group.has(id) ? "added to" : "removed from"} the selection. ${group.size + 1} cards selected.`);
      return;
    }
    if (!beginDrag(handle ? selected! : hitEl!.dataset.id!, !!handle, e.clientX, e.clientY, 4)) return;
    try { board.setPointerCapture(e.pointerId); } catch { /* pens and synthetic pointers may refuse capture */ }
    e.preventDefault();
  });
  board.addEventListener("pointermove", e => moveDrag(e.clientX, e.clientY));
  board.addEventListener("pointerup", () => endDrag("manual"));
  board.addEventListener("pointercancel", () => { cancelDrag(); });

  /** What a hand at screen point (x, y) is over: the selected element's resize corner (with some slack), or an element. */
  function hit(x: number, y: number): { id: string; handle: boolean } | null {
    const corner = selected ? board.querySelector<HTMLElement>(".pg-resize") : null;
    if (corner) {
      const r = corner.getBoundingClientRect(), slack = 28;   // a hand needs a bigger target than a mouse
      if (x >= r.left - slack && x <= r.right + slack && y >= r.top - slack && y <= r.bottom + slack) return { id: selected!, handle: true };
    }
    const under = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-id]");
    if (!under || !board.contains(under) || under.dataset.id === spec().root) return null;
    return { id: under.dataset.id!, handle: false };
  }

  /* Hand input moves about 5 px when held still, so a gesture drag waits for a clearer 12 px move before it starts. */
  const gesture = {
    hit,
    begin: (id: string, handle: boolean, x: number, y: number) => beginDrag(id, handle, x, y, 12),
    move: moveDrag,
    end: (x: number, y: number) => { moveDrag(x, y); endDrag("gesture"); },
    cancel: cancelDrag,
    get dragging() { return drag?.started ? drag.mode : null; },
  };

  function setChip(t: string, warn = false) { const c = board.querySelector(".bl-sel__chip"); if (c) { c.textContent = t; c.classList.toggle("bl-sel__chip--warn", warn); } }

  /* ---------- keyboard ---------- */
  const ARROWS: Record<string, [number, number]> = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
  board.addEventListener("keydown", e => {
    if (phone()) return;
    const ids = order();
    if (!ids.length) return;
    const dir = ARROWS[e.key];
    if (dir && !e.altKey && !e.shiftKey) {
      if (!dir[1]) return;   // left and right without a modifier do nothing
      e.preventDefault();
      const i = selected ? ids.indexOf(selected) : -1;
      select(ids[Math.max(0, Math.min(ids.length - 1, i + dir[1]))] ?? ids[0]!);
      return;
    }
    if (!selected) return;
    const cur = spec();
    if (dir && e.altKey) {
      e.preventDefault();
      const b = boxOf(cur, selected);
      if (!b || !hasBox(cur, selected)) return BL.say(`${name(selected)} sits inside its row and does not move on its own.`);
      const step = gridStep(cur, s().rules, selected);
      if (group.size) { propose(moveBoxes(cur, members(), dir[0] * step, dir[1] * step), "move", `Move ${members().length} cards by ${dir[0] * step}, ${dir[1] * step}`); return; }
      const x = b.x + dir[0] * step, y = b.y + dir[1] * step;
      propose(setBox(cur, selected, { x, y }), "move", `Move ${name(selected)} to ${x}, ${y}`);
      return;
    }
    if (dir && e.shiftKey) {
      e.preventDefault();
      const b = boxOf(cur, selected);
      if (b && hasBox(cur, selected)) {
        const step = gridStep(cur, s().rules, selected);
        const w = Math.max(MIN_BOX, b.w + dir[0] * step), h = Math.max(MIN_BOX, b.h + dir[1] * step);
        propose(setBox(cur, selected, { w, h }), "resize", `Resize ${name(selected)} to ${w} × ${h}`);
        return;
      }
      const prop = resizeProp(cur, selected);
      if (!prop || !dir[1]) return BL.say(`${name(selected)} has no size to change that way.`);
      const v = stepValue(resizeSteps(cur, s().rules, selected, prop), Number(cur.elements[selected]!.props![prop]), -dir[1]);
      propose(setProp(cur, selected, prop, v), "resize", `Set ${prop} of ${name(selected)} to ${v}px`);
      return;
    }
    if ((e.key === "Delete" || e.key === "Backspace") && hasBox(cur, selected)) {
      e.preventDefault();
      const gone = members();
      commit(removeCards(cur, gone), "remove", gone.length > 1 ? `Removed ${gone.length} cards` : `Removed ${name(gone[0]!)}`);
      if (!s().applied.spec.elements[gone[0]!]) select(null, false);
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "d" && hasBox(cur, selected)) {
      e.preventDefault();
      let next = cur; const made: string[] = [];
      for (const id of members()) { const r = duplicateCard(next, id); if (r) { next = r.spec; made.push(r.id); } }
      if (!made.length) return;
      const res = commit(next, "add", made.length > 1 ? `Duplicated ${made.length} cards` : `Duplicated ${name(selected)}`);
      if (res.applied) { select(made[0]!, false); for (const id of made.slice(1)) group.add(id); decorate(); }
      return;
    }
    if (e.key === "Enter" && pending) { e.preventDefault(); commit(pending.spec, pending.kind, pending.label.replace(/^Move/, "Moved").replace(/^Resize/, "Resized")); return; }
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); if (pending) cancel(); else if (group.size) { group.clear(); decorate(); BL.say("Back to one card selected."); } else select(null, false); }
  });
  board.addEventListener("focus", () => decorate());
  board.addEventListener("blur", () => decorate());

  /* Voice and typed commands: the same commit path, so edits look and check the same. */
  const voice = {
    selected: () => selected,
    select: (id: string | null) => select(id, false),
    edit: (next: Spec, kind: EditKind, label: string) => { if (pending) cancel(); return commit(next, kind, label, 0, 0, "voice"); },
    hit,
  };

  return { decorate, hasPending: () => !!pending, cancel, gesture, voice };
}

const esc = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
