/* Renders a layout spec as the sample delivery app. The look comes from
   design-system/catalog.css and is deliberately unlike the tool. Every
   element carries data-id so verdicts can point at it. */
import { walk, type Spec, type Element } from "@bricklaw/core";

const esc = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const naira = (n: unknown) => typeof n === "number" ? `₦${n.toLocaleString("en-NG")}` : "";
const px = (n: unknown) => (typeof n === "number" ? `${n}px` : undefined);

export function renderLayout(spec: Spec): string {
  if (walk(spec).problems.length) return `<div class="dc"><div class="dc-box">This layout is malformed and cannot be shown.</div></div>`;
  return node(spec, spec.root);
}

function node(spec: Spec, id: string): string {
  const el = spec.elements[id]!;
  const kids = (el.children ?? []).map(c => node(spec, c)).join("");
  const p = el.props ?? {};
  const v = p.variant;
  const wrap = (cls: string, inner: string, style = "") => `<div class="${cls} bl-el" data-id="${esc(id)}"${style ? ` style="${style}"` : ""}>${inner}</div>`;
  switch (el.type) {
    case "Screen": return `<div class="dc bl-el" data-id="${esc(id)}" style="gap:${px(p.gap) ?? "16px"}">${kids}</div>`;
    case "Header": return wrap("dc-head", v === "simple"
      ? `<h4>${esc(p.title)}</h4><span class="dc-2">25–35 min</span>`
      : `<h4>${esc(p.title)}</h4><div class="dc-head__meta"><span>4.7 rating</span><span>25–35 min</span><span>₦500 delivery</span></div>`);
    case "Promo": return v === "light"
      ? wrap("dc-box dc-promo dc-promo--light", `<b>${esc(p.title)}</b> <span class="dc-2">above ₦5,000</span>`)
      : wrap("dc-box dc-promo", `<div class="dc-photo">64 KB</div><div><b>${esc(p.title)}</b><br><span class="dc-2">On orders above ₦5,000</span></div>`);
    case "DishList": return wrap("dc-dishes", kids, `gap:${px(p.gap) ?? "16px"}`);
    case "DishCard": {
      const radius = px(p.radius) ? `border-radius:${px(p.radius)}` : "";
      return v === "light"
        ? wrap("dc-box dc-dish dc-dish--light", `<div><b>${esc(p.title)}</b><br><span class="dc-2">${naira(p.price) || "No price"}</span></div>${kids}`, radius)
        : wrap("dc-box dc-dish", `<div class="dc-photo">photo · 180 KB</div><b>${esc(p.title)}</b><div class="dc-dish__foot"><b>${naira(p.price) || "No price"}</b>${kids}</div>`, radius);
    }
    case "Button": return `<span class="dc-btn${v === "primary" ? "" : " dc-btn--ghost"} bl-el" data-id="${esc(id)}" style="height:${px(p.size) ?? "32px"}">${esc(p.label)}</span>`;
    case "OrderSummary": return v === "simple"
      ? wrap("dc-box dc-sum", `<div class="dc-row"><b>Total, 2 items</b><b>${naira(p.total)}</b></div>`)
      : wrap("dc-box dc-sum", `<div class="dc-row"><span>Jollof rice, large × 1</span><span>₦3,200</span></div><div class="dc-row"><span>Suya wrap × 1</span><span>₦2,700</span></div><div class="dc-row dc-2"><span>Delivery</span><span>₦500</span></div><hr><div class="dc-row"><b>Total</b><b>${naira(p.total)}</b></div>`, `gap:${px(p.gap) ?? "6px"}`);
    case "CheckoutBar": return v === "simple"
      ? wrap("dc-box dc-pay", kids)
      : wrap("dc-box dc-pay", `<div class="dc-row"><span class="dc-2">Pay with card ending 4411</span><b>₦6,400</b></div>${kids}`);
    default: return unknown(id, el, kids);
  }
}

function unknown(id: string, el: Element, kids: string) {
  return `<div class="dc-box bl-el" data-id="${esc(id)}"><span class="dc-2">Unknown component “${esc(el.type)}”</span>${kids}</div>`;
}
