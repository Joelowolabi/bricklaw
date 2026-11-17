/* ==========================================================================
   Runs a voice or typed command.
   Instant lane: a recognised command is applied locally, through the same rule
   checks as any other edit (session.proposeEdit and friends), usually in a few
   milliseconds. AI lane: anything else is handed to the suggestion flow, which
   also applies a result only if every rule passes.
   ========================================================================== */
import { walk, type Spec } from "@bricklaw/core";
import type { Session, EditResult } from "../session";
import { indexOf, reorder, resizeProp, resizeSteps, setProp, siblingsOf, stepValue, type EditKind } from "../edit";
import { actionName, parseCommand, type Target, type VoiceAction } from "./commands";

export interface VoiceHost {
  session(): Session;
  /** The selected element on the canvas, if any. */
  selected(): string | null;
  select(id: string | null): void;
  /** The element under the hand cursor when gesture mode is tracking ("this" by pointing). */
  pointed(): string | null;
  /** Commit an edit through the canvas, so it shows like any other edit. */
  edit(next: Spec, kind: EditKind, label: string): EditResult;
  runExample(id: string): void;
  /** The AI lane. */
  suggest(text: string): void;
}

export type RunResult =
  | { lane: "instant"; ok: boolean; command: string; message: string; ms: number }
  | { lane: "ai"; command: "ai"; message: string; ms: number }
  | { lane: "none"; command: "empty"; message: string; ms: number };

const label = (s: Session, spec: Spec, id: string) =>
  `${s.project.catalog.components[spec.elements[id]?.type ?? ""]?.label ?? spec.elements[id]?.type ?? "element"} #${id}`;

/** Elements of a type, in reading order. nth -1 is the last one. */
function findElement(spec: Spec, t: Target): string | null {
  const ids = walk(spec).order.filter(id => spec.elements[id]!.type === t.type);
  if (!ids.length) return null;
  return t.nth < 0 ? ids.at(-1)! : ids[Math.min(t.nth, ids.length - 1)]!;
}

export function runCommand(text: string, host: VoiceHost): RunResult {
  const t0 = performance.now();
  const done = (r: Record<string, unknown>) => ({ ...r, ms: Math.round((performance.now() - t0) * 10) / 10 }) as RunResult;
  if (!text.trim()) return done({ lane: "none", command: "empty", message: "Didn't catch that. Try again." });
  const action = parseCommand(text);
  if (!action) {
    host.suggest(text);
    return done({ lane: "ai", command: "ai", message: `Asking the AI: "${text.trim()}"` });
  }
  const r = apply(action, host);
  return done({ lane: "instant", ok: r.ok, command: actionName(action), message: r.message });
}

function apply(a: VoiceAction, host: VoiceHost): { ok: boolean; message: string } {
  const s = host.session();
  const spec = s.applied.spec;

  /* commands that need an element: a named one, else the pointed one, else the selected one */
  const targetOf = (named?: Target) => {
    const id = named ? findElement(spec, named) : host.pointed() ?? host.selected();
    if (id && id !== spec.root && id !== host.selected()) host.select(id);
    return id && id !== spec.root ? id : null;
  };
  const noTarget = { ok: false, message: "Point at an element, select it, or name it (\"the checkout\")." };
  const result = (res: EditResult, okMsg: string) =>
    res.applied ? { ok: true, message: okMsg } : { ok: false, message: `Refused: it would break ${res.failing.map(v => v.ruleName).join(", ")}.` };

  switch (a.kind) {
    case "resize": {
      const id = targetOf(a.target); if (!id) return noTarget;
      const prop = resizeProp(spec, id);
      if (!prop) return { ok: false, message: `${label(s, spec, id)} has no size to change. Try its button.` };
      const from = Number(spec.elements[id]!.props![prop]);
      const to = stepValue(resizeSteps(spec, s.rules, id, prop), from, a.dir * a.steps);
      if (to === from) return { ok: false, message: `Already the ${a.dir > 0 ? "largest" : "smallest"} allowed ${prop} (${from} px).` };
      return result(host.edit(setProp(spec, id, prop, to), "resize", `Set ${prop} of ${label(s, spec, id)} to ${to}px`), `${label(s, spec, id)}: ${prop} ${from} → ${to} px`);
    }
    case "move": {
      const id = targetOf(a.target); if (!id) return noTarget;
      const sibs = siblingsOf(spec, id), i = indexOf(spec, id);
      if (sibs.length < 2) return { ok: false, message: `${label(s, spec, id)} has nothing to move past.` };
      const to = a.to === "up" ? i - 1 : a.to === "down" ? i + 1 : a.to === "top" ? 0 : sibs.length - 1;
      if (to < 0 || to >= sibs.length || to === i) return { ok: false, message: `${label(s, spec, id)} is already at the ${to < 0 || a.to === "top" || a.to === "up" ? "top" : "bottom"}.` };
      return result(host.edit(reorder(spec, id, to), "move", `Moved ${label(s, spec, id)} to position ${to + 1}`), `${label(s, spec, id)} moved to position ${to + 1} of ${sibs.length}`);
    }
    case "spacing": {
      let next = spec; const changes: string[] = [];
      for (const [id, el] of Object.entries(spec.elements)) {
        if (typeof el.props?.gap !== "number") continue;
        const to = stepValue(resizeSteps(spec, s.rules, id, "gap"), el.props.gap, a.dir);
        if (to !== el.props.gap) { next = setProp(next, id, "gap", to); changes.push(`${el.props.gap}→${to}`); }
      }
      if (!changes.length) return { ok: false, message: `Spacing is already as ${a.dir > 0 ? "loose" : "tight"} as the scale allows.` };
      return result(host.edit(next, "resize", `${a.dir > 0 ? "Looser" : "Tighter"} spacing`), `${a.dir > 0 ? "Looser" : "Tighter"} spacing: ${[...new Set(changes)].join(", ")} px`);
    }
    case "example": {
      host.runExample(a.id);
      const n = s.note;
      return n?.kind === "suggested" ? { ok: true, message: n.title } : { ok: false, message: n?.body ?? "Example not applied." };
    }
    case "network":
    case "audience": {
      const res = s.setContext(a.kind === "network" ? { network: a.value, networkSource: "manual" } : { audience: a.value });
      return res.applied ? { ok: true, message: `${a.kind === "network" ? "Network" : "Audience"}: ${a.value}` } : { ok: false, message: s.note?.title ?? "No layout passes every rule." };
    }
    case "select": {
      const id = findElement(spec, a); if (!id) return { ok: false, message: "There's no element like that on this screen." };
      host.select(id); return { ok: true, message: `Selected ${label(s, spec, id)}` };
    }
    case "select-step": {
      const order = walk(spec).order.filter(id => id !== spec.root);
      const cur = host.selected(); const i = cur ? order.indexOf(cur) : -1;
      const id = order[Math.max(0, Math.min(order.length - 1, i + a.dir))]!;
      host.select(id); return { ok: true, message: `Selected ${label(s, spec, id)}` };
    }
    case "deselect": host.select(null); return { ok: true, message: "Selection cleared" };
    case "undo": if (!s.canUndo) return { ok: false, message: "Nothing to undo." }; s.undo(); return { ok: true, message: "Undone" };
    case "redo": if (!s.canRedo) return { ok: false, message: "Nothing to redo." }; s.redo(); return { ok: true, message: "Redone" };
    case "reresolve": return s.reResolve() ? { ok: true, message: "Re-resolved: every rule passes" } : { ok: false, message: s.note?.body ?? "No layout passes every rule." };
  }
}
