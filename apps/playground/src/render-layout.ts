/* Renders a layout spec as the sample finance app ("Pocket"). The look comes
   from sample-finance.css and is deliberately unlike the tool. The root is the
   phone screen; every element with a box (x, y, w, h) is placed absolutely, so
   it can sit anywhere on the canvas, including outside the screen. Every
   element carries data-id so verdicts and the canvas can point at it. */
import { walk, type Spec, type Element } from "@bricklaw/core";

const esc = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const num = (v: unknown, d = 0) => (typeof v === "number" && Number.isFinite(v) ? v : d);
const money = (n: unknown, currency: unknown = "USD") => {
  if (typeof n !== "number") return "—";
  const [whole, cents] = n.toFixed(2).split(".");
  const sym = currency === "USD" ? "$" : currency === "EUR" ? "€" : currency === "GBP" ? "£" : currency === "NGN" ? "₦" : currency ? `${esc(currency)} ` : "";
  return `${sym}${Number(whole).toLocaleString("en-US")}<span class="fd-cents">.${cents}</span>`;
};

const ICON: Record<string, string> = {
  bell: '<path d="M6 16V11a6 6 0 1 1 12 0v5l2 2H4z M10 20a2 2 0 0 0 4 0"/>',
  home: '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>',
  card: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M3 10h18"/>',
  swap: '<path d="M7 7h12l-3-3 M17 17H5l3 3"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 20c1.5-4 4.5-6 8-6s6.5 2 8 6"/>',
  leaf: '<path d="M5 19c0-8 6-14 14-14 0 8-6 14-14 14z M5 19l7-7"/>',
  cart: '<path d="M4 5h2l2 10h10l2-7H7"/><circle cx="9" cy="19" r="1.5"/><circle cx="17" cy="19" r="1.5"/>',
  bolt: '<path d="M13 3L5 13h6l-1 8 8-10h-6z"/>',
  coffee: '<path d="M5 9h11v5a5 5 0 0 1-10 0z M16 10h2a2 2 0 0 1 0 4h-2 M8 3v3 M12 3v3"/>',
  arrowIn: '<path d="M12 5v14 M6 13l6 6 6-6"/>',
};
const icon = (k: string) => `<svg class="fd-ic" viewBox="0 0 24 24" aria-hidden="true">${ICON[k] ?? ""}</svg>`;

export function renderLayout(spec: Spec): string {
  if (walk(spec).problems.length) return `<div class="fd fd--broken"><p>This layout is malformed and cannot be shown.</p></div>`;
  return node(spec, spec.root);
}

/** Position and size from the element's box, when it has one. */
function boxStyle(p: Record<string, unknown>): string {
  const has = ["x", "y", "w", "h"].every(k => typeof p[k] === "number");
  const r = typeof p.radius === "number" ? `border-radius:${p.radius}px;` : "";
  return has ? `left:${p.x}px;top:${p.y}px;width:${p.w}px;height:${p.h}px;${r}` : r;
}

function node(spec: Spec, id: string): string {
  const el = spec.elements[id]!;
  const kids = (el.children ?? []).map(c => node(spec, c)).join("");
  const p = el.props ?? {};
  const v = p.variant;
  const block = (cls: string, inner: string, extra = "") =>
    `<div class="fd-block ${cls} bl-el" data-id="${esc(id)}" style="${boxStyle(p)}${extra}">${inner}</div>`;

  switch (el.type) {
    case "Screen":
      return `<div class="fd bl-el" data-id="${esc(id)}" style="width:${num(p.w, 360)}px;height:${num(p.h, 760)}px"><div class="fd-status" aria-hidden="true"><span>9:41</span><span class="fd-status__dots"><i></i><i></i><i></i></span></div>${kids}</div>`;

    case "Header":
      return block("fd-head", v === "simple"
        ? `<b class="fd-head__hi">Hi, ${esc(String(p.title ?? "").replace(/^.*,\s*/, ""))}</b>`
        : `<span class="fd-avatar">${esc(String(p.title ?? "A").replace(/^.*,\s*/, "").slice(0, 1))}</span><span class="fd-head__text"><small>${esc(String(p.title ?? "").split(",")[0])},</small><b>${esc(String(p.title ?? "").replace(/^.*,\s*/, ""))}</b></span><span class="fd-iconbtn">${icon("bell")}<i class="fd-dot"></i></span>`);

    case "BalanceCard":
      return block("fd-balance", v === "simple"
        ? `<small>Total balance</small><strong>${money(p.amount, p.currency)}</strong>`
        : `<div class="fd-row"><small>Total balance</small><span class="fd-pill">+$320.40 this week</span></div><strong>${money(p.amount, p.currency)}</strong><div class="fd-row fd-balance__foot"><span>3 accounts</span><span>Visa •• 4411</span></div>`);

    case "QuickActions":
      return block("fd-actions", kids, typeof p.gap === "number" ? `gap:${p.gap}px;` : "");

    case "Button":
      return `<span class="fd-btn${v === "primary" ? "" : " fd-btn--soft"} bl-el" data-id="${esc(id)}" style="height:${num(p.size, 40)}px">${v === "primary" ? icon("swap") : icon("arrowIn")}${esc(p.label)}</span>`;

    case "SpendingChart": {
      if (v === "summary") return block("fd-card fd-spend fd-spend--summary",
        `<div class="fd-row"><small>Spending this month</small><small>Budget $3,000</small></div><strong>${money(p.total)}</strong><div class="fd-meter"><i style="width:78%"></i></div><small class="fd-muted">78% of budget · 9 days left</small>`);
      const bars = [42, 64, 38, 80, 56, 92, 30];
      const days = ["M", "T", "W", "T", "F", "S", "S"];
      return block("fd-card fd-spend",
        `<div class="fd-row"><small>Spending this month</small><span class="fd-chip">Week</span></div><strong>${money(p.total)}</strong>
         <div class="fd-bars">${bars.map((b, i) => `<span class="fd-bar${i === 5 ? " is-now" : ""}"><i style="height:${b}%"></i><em>${days[i]}</em></span>`).join("")}</div>`);
    }

    case "Insight":
      return block(`fd-card fd-insight${v === "light" ? " fd-insight--light" : ""}`,
        `${v === "light" ? "" : `<span class="fd-insight__art">${icon("leaf")}</span>`}<span><b>${esc(p.title)}</b><small class="fd-muted">Compared with last month</small></span>`);

    case "Transactions": {
      const rows = [
        { i: "cart", n: "Fresh Market", c: "Groceries", a: "-$84.20" },
        { i: "coffee", n: "Bean & Co.", c: "Coffee", a: "-$5.40" },
        { i: "bolt", n: "City Power", c: "Bills", a: "-$62.00" },
      ];
      const shown = v === "simple" ? rows.slice(0, 2) : rows;
      return block("fd-card fd-tx",
        `<div class="fd-row"><b>Recent activity</b><small class="fd-link">See all</small></div>${shown.map(r =>
          `<div class="fd-tx__row">${v === "simple" ? "" : `<span class="fd-tx__ic">${icon(r.i)}</span>`}<span class="fd-tx__name">${r.n}${v === "simple" ? "" : `<small class="fd-muted">${r.c}</small>`}</span><b>${r.a}</b></div>`).join("")}`);
    }

    case "SavingsGoal": {
      const saved = num(p.saved), goal = Math.max(1, num(p.goal, 1)), pct = Math.min(100, Math.round(saved / goal * 100));
      return block("fd-card fd-goal",
        `<div class="fd-row"><b>${esc(p.title)}</b><small>${pct}%</small></div><div class="fd-meter"><i style="width:${pct}%"></i></div><small class="fd-muted">${money(saved)} of ${money(goal)}</small>`);
    }

    case "Promo":
      return block(`fd-card fd-promo${v === "light" ? " fd-promo--light" : ""}`,
        `${v === "light" ? "" : `<span class="fd-promo__art" aria-hidden="true"></span>`}<span><b>${esc(p.title)}</b><small class="fd-muted">With your Pocket card</small></span><span class="fd-chip">Get it</span>`);

    case "NavBar":
      return block("fd-nav", [["home", "Home"], ["card", "Cards"], ["swap", "Payments"], ["user", "Profile"]]
        .map(([k, l], i) => `<span class="fd-nav__item${i === 0 ? " is-on" : ""}">${icon(k!)}<small>${l}</small></span>`).join(""));

    default: return unknown(id, el, kids, p);
  }
}

function unknown(id: string, el: Element, kids: string, p: Record<string, unknown>) {
  return `<div class="fd-block fd-card bl-el" data-id="${esc(id)}" style="${boxStyle(p)}"><small class="fd-muted">Unknown component “${esc(el.type)}”</small>${kids}</div>`;
}
