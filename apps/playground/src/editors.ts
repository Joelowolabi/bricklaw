/* Rule list rows and rule editors. One editor layout for every rule type:
   header, label-left rows, Reset / Cancel / Apply. Parameters are checked by
   core's checkRule(); errors state the accepted range (PR-04). */
import { LIMITS, describe, type Project, type Rule, type Issue } from "@bricklaw/core";

const esc = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const icon = (n: string) => `<svg class="bl-icon" aria-hidden="true"><use href="#i-${n}"/></svg>`;
export const ruleIcon: Record<Rule["type"], string> = { "count-limit": "count", "required-part": "part", "allowed-values": "values", "context-condition": "net", ordering: "order", placement: "move" };
const TYPE_NAME: Record<Rule["type"], string> = { "count-limit": "Count limit", "required-part": "Required part", "allowed-values": "Allowed values", "context-condition": "Context condition", ordering: "Ordering", placement: "Placement" };
const SCALE = [0, 2, 4, 8, 12, 16, 24, 32, 48, 64];

/** One-line summary shown under the rule name. */
export function summarize(r: Rule, p: Project): string {
  const what = (m: Parameters<typeof describe>[0], plural = false) => describe(m, p.catalog, plural);
  switch (r.type) {
    case "count-limit": return [r.min !== undefined ? `At least ${r.min}` : "", r.max !== undefined ? `at most ${r.max}` : ""].filter(Boolean).join(", ").replace(/^a/, "A") + ` ${what(r.match, true)}`;
    case "required-part": return `Every ${what(r.match)} has a ${r.prop ?? what({ type: r.childType })}`;
    case "allowed-values": return r.values ? `${cap(r.prop)}: ${r.values.join(", ")}` : `${cap(r.prop)} ${r.min !== undefined ? `at least ${r.min}` : ""}${r.max !== undefined ? ` at most ${r.max}` : ""}`.trim();
    case "context-condition": return `${r.effect === "forbid" ? "No" : "Must show"} ${what(r.match, r.effect === "forbid")} when ${Object.entries(r.when).map(([k, v]) => `${k} is ${v}`).join(" and ")}`;
    case "ordering": return `${cap(what(r.first))} ${r.relation === "inside" ? "contains" : "before"} ${what(r.then)}`;
    case "placement":
      switch (r.check) {
        case "grid": return `Positions and sizes on a ${r.step ?? 8} px grid`;
        case "inside": return "Every card stays within the phone screen";
        case "no-overlap": return "Cards never cover each other";
        case "above": return `${cap(what(r.match))} sits above ${what(r.other ?? {})}`;
      }
  }
}

export function ruleRow(r: Rule, p: Project, failing: boolean, open: boolean): string {
  const on = r.enabled !== false;
  const name = esc(r.name ?? r.id);
  return `<li class="bl-ritem${failing ? " is-fail" : ""}${on ? "" : " is-off"}${open ? " is-open" : ""}" data-rule="${esc(r.id)}">
    <span class="bl-ritem__icon">${icon(ruleIcon[r.type])}</span>
    <button class="pg-rule-open" type="button" aria-expanded="${open}" aria-controls="ed-${esc(r.id)}"><b>${name}</b><small>${failing ? "Failing · " : on ? "" : "Off · "}${esc(summarize(r, p))}</small></button>
    <button class="bl-toggle" role="switch" type="button" aria-checked="${on}" aria-label="${name}, rule ${on ? "on" : "off"}" data-toggle-rule="${esc(r.id)}"></button>
  </li>`;
}

/** Editor markup for a rule. Inputs carry data-field so readEditor() can rebuild the rule. */
export function editor(r: Rule, p: Project, issues: Issue[] = []): string {
  const err = issues[0] ? `<div class="bl-ed__err" id="ed-err-${esc(r.id)}">${icon("fail")}${esc(issues[0].message)}</div>` : "";
  const invalid = (k: string) => issues.some(i => i.path.endsWith(`.${k}`)) ? ` aria-invalid="true" aria-describedby="ed-err-${esc(r.id)}"` : "";
  const num = (k: string, label: string, v: number | undefined, max: number = LIMITS.countMax) =>
    `<div class="bl-ed__row"><label for="ed-${r.id}-${k}">${label}</label><div class="bl-numfield"><input class="bl-input" id="ed-${r.id}-${k}" data-field="${k}" inputmode="numeric" value="${v ?? ""}"${invalid(k)}><span>from 0 to ${max}</span></div></div>`;
  const select = (k: string, label: string, value: string, options: [string, string][]) =>
    `<div class="bl-ed__row"><label for="ed-${r.id}-${k}">${label}</label><span class="bl-select"><select id="ed-${r.id}-${k}" data-field="${k}">${options.map(([v, t]) => `<option value="${esc(v)}"${v === value ? " selected" : ""}>${esc(t)}</option>`).join("")}</select>${icon("down")}</span></div>`;
  let body = "";
  switch (r.type) {
    case "count-limit":
      body = (r.max !== undefined || r.min === undefined ? num("max", "At most", r.max) : "") + (r.min !== undefined ? num("min", "At least", r.min) : "");
      break;
    case "required-part": {
      const props = propsOf(p, r.match.type);
      body = r.prop !== undefined ? select("prop", "Must show", r.prop, props.map(k => [k, k])) : `<div class="bl-ed__row"><span>Must contain</span><span>${esc(describe({ type: r.childType }, p.catalog))}</span></div>`;
      break;
    }
    case "allowed-values":
      if (r.values && r.values.every(v => typeof v === "number")) {
        const scale = [...new Set([...SCALE, ...(r.values as number[])])].sort((a, b) => a - b);
        body = `<div class="bl-scale" data-field="values" data-scale="${scale.join(",")}" data-on="${r.values.join(",")}" role="group" aria-label="Allowed ${esc(r.prop)} values"></div><div class="bl-scale__sum" aria-live="polite"></div>`;
      } else {
        body = (r.min !== undefined ? num("min", "At least", r.min, 999) : "") + (r.max !== undefined ? num("max", "At most", r.max, 999) : "");
      }
      break;
    case "context-condition": {
      const k = r.when.network !== undefined ? "network" : "audience";
      const opts: [string, string][] = k === "network" ? [["fast", "Network is fast"], ["slow", "Network is slow"], ["offline", "Network is offline"]] : [["novice", "Audience is novice"], ["regular", "Audience is regular"], ["expert", "Audience is expert"]];
      body = select(`when.${k}`, "When", String(r.when[k]), opts) + select("effect", "Then", r.effect, [["forbid", `Hide ${describe(r.match, p.catalog, true)}`], ["require", `Show at least one ${describe(r.match, p.catalog)}`]]);
      break;
    }
    case "ordering":
      body = `<ol class="bl-order" data-field="order"><li data-side="first"><span>${esc(cap(describe(r.first, p.catalog)))}</span></li><li data-side="then"><span>${esc(cap(describe(r.then, p.catalog)))}</span></li></ol>
        <button class="bl-btn bl-btn--secondary bl-btn--sm" type="button" data-swap>${icon("order")}Swap order</button>`;
      break;
    case "placement": {
      // Which kinds of card the rule covers; for "above", also what must sit below them.
      const kinds = placeableTypes(p);
      const chips = (field: string, label: string, on: string[]) =>
        `<div class="bl-ed__row pg-ed__kinds"><span id="ed-${r.id}-${field}">${label}</span><div class="bl-chips" role="group" aria-labelledby="ed-${r.id}-${field}" data-kinds="${field}"${invalid(field === "match" ? "match" : "other")}>${kinds.map(t =>
          `<button class="bl-chip bl-chip--toggle" type="button" data-v="${esc(t)}" aria-pressed="${on.includes(t)}">${esc(describe({ type: t }, p.catalog))}</button>`).join("")}</div></div>`;
      const typesOf = (m?: { type?: string | string[] }) => (m?.type === undefined ? [] : Array.isArray(m.type) ? m.type : [m.type]);
      if (r.check === "above") {
        body = chips("match", "These", typesOf(r.match)) + chips("other", "Sit above", typesOf(r.other))
          + `<button class="bl-btn bl-btn--secondary bl-btn--sm" type="button" data-swap-kinds>${icon("order")}Swap</button>`;
      } else {
        body = (r.check === "grid" ? num("step", "Grid step (px)", r.step ?? 8, 64) : "") + chips("match", "Applies to", typesOf(r.match));
      }
      break;
    }
  }
  return `<div class="bl-ed pg-ed" id="ed-${esc(r.id)}" data-editor="${esc(r.id)}" role="group" aria-label="Edit ${esc(r.name ?? r.id)}">
    <div class="bl-ed__head"><span class="bl-ritem__icon">${icon(ruleIcon[r.type])}</span><div><b>${esc(r.name ?? r.id)}</b><small>${TYPE_NAME[r.type]}</small></div></div>
    ${body}${err}
    <div class="bl-ed__foot"><button class="bl-btn bl-btn--quiet bl-btn--sm" type="button" data-reset>Reset</button><div><button class="bl-btn bl-btn--secondary bl-btn--sm" type="button" data-cancel>Cancel</button><button class="bl-btn bl-btn--primary bl-btn--sm" type="button" data-apply>Apply</button></div></div>
  </div>`;
}

/** Rebuild a rule from the editor's inputs. Values are passed through as typed so checkRule() can reject them with a range. */
export function readEditor(el: HTMLElement, r: Rule): Rule {
  const next: any = structuredClone(r);
  el.querySelectorAll<HTMLInputElement | HTMLSelectElement>("[data-field]").forEach(f => {
    const k = f.dataset.field!;
    if (f instanceof HTMLInputElement) {
      const raw = f.value.trim();
      next[k] = raw === "" ? undefined : /^-?\d+(\.\d+)?$/.test(raw) ? Number(raw) : raw;
    } else if (f instanceof HTMLSelectElement) {
      if (k.startsWith("when.")) next.when = { [k.slice(5)]: f.value };
      else next[k] = f.value;
    }
  });
  const scale = el.querySelector<HTMLElement>(".bl-scale");
  if (scale) next.values = [...scale.querySelectorAll<HTMLButtonElement>('button[aria-pressed="true"]')].map(b => Number(b.dataset.v));
  const order = el.querySelector<HTMLElement>("[data-field=order]");
  if (order?.dataset.swapped === "true") { const f = next.first; next.first = next.then; next.then = f; }
  // Placement: the pressed toggle chips become the rule's types (one type is stored as a plain string).
  for (const row of el.querySelectorAll<HTMLElement>("[data-kinds]")) {
    const on = [...row.querySelectorAll<HTMLButtonElement>('button[aria-pressed="true"]')].map(b => b.dataset.v!);
    const key = row.dataset.kinds as "match" | "other";
    next[key] = { ...(next[key] ?? {}), type: on.length === 1 ? on[0] : on };
    if (!on.length) next[key] = { ...(next[key] ?? {}), type: undefined };
  }
  return next as Rule;
}

function propsOf(p: Project, type: string | string[] | undefined): string[] {
  const types = type === undefined ? null : Array.isArray(type) ? type : [type];
  const keys = new Set<string>();
  for (const el of Object.values(p.spec.elements)) if (!types || types.includes(el.type)) for (const k of Object.keys(el.props ?? {})) if (k !== "variant") keys.add(k);
  return [...keys].sort();
}

const cap = (s: string) => (s ? s[0]!.toUpperCase() + s.slice(1) : s);

/** Component types that can carry a box on the free canvas: every catalog type except the screen and the buttons inside rows. */
export function placeableTypes(p: Project): string[] {
  const rootType = p.spec.elements[p.spec.root]?.type;
  return Object.keys(p.catalog.components).filter(t => t !== rootType && t !== "Button");
}
