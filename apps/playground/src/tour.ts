/* ==========================================================================
   First-visit tour: four short steps that teach by doing.
     1. drag a card (even off the phone)
     2. drop the chart on the buttons and watch it refuse
     3. switch the network to Slow and watch the chart lighten
     4. done
   Each step advances by itself when the visitor does the thing; Next and
   Skip are always there. Shown once per browser; "Take the tour" restarts it.
   ========================================================================== */
import type { Session } from "./session";

export const TOUR_KEY = "bricklaw:tour-done";

interface Step { target: string; title: string; body: string; done?: (s: Session) => boolean; place?: "left" | "right" | "below" }

const STEPS: Step[] = [
  { target: '#board [data-id="balance"]', place: "right", title: "Drag any card",
    body: "This is a free canvas. Drag the balance card anywhere, even off the phone. Edges snap to the grid and to other cards.",
    done: s => s.note?.kind === "edited" && /^Moved/.test(s.note.title) },
  { target: '#board [data-id="spending"]', place: "right", title: "Now try to break a rule",
    body: "Drag the spending chart onto the buttons. It turns red before you let go, and springs back if you drop it.",
    done: s => s.note?.kind === "reverted" },
  { target: '[data-ctx="network"] [data-value="slow"]', place: "left", title: "Change the context",
    body: "Set the network to Slow. The heavy chart is swapped for a light summary, because a rule says so.",
    done: s => s.context.network === "slow" },
  { target: "#rules", place: "right", title: "That's Bricklaw",
    body: "Every change, by mouse, keyboard, voice, hand or AI, passes these rules first. Turn one off, or open it to edit it." },
];

export function initTour(session: () => Session | null, opts: { storage?: Storage | null } = {}) {
  const store = opts.storage ?? (() => { try { return localStorage; } catch { return null; } })();
  let i = -1;
  let el: HTMLElement | null = null;
  let timer = 0;
  let unsub: (() => void) | null = null;

  const seen = () => { try { return store?.getItem(TOUR_KEY) === "1"; } catch { return false; } };
  const markSeen = () => { try { store?.setItem(TOUR_KEY, "1"); } catch { /* private mode: show again next time */ } };

  function start(force = false) {
    if (matchMedia("(max-width: 699px)").matches) return;
    if (!force && seen()) return;
    stop(false);
    i = 0;
    el = document.createElement("div");
    el.className = "pg-tour";
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-live", "polite");
    el.setAttribute("aria-label", "Tour");
    document.body.appendChild(el);
    el.addEventListener("click", e => {
      const act = (e.target as HTMLElement).closest<HTMLElement>("[data-tour]")?.dataset.tour;
      if (act === "next") next();
      else if (act === "skip") stop(true);
    });
    const s = session();
    unsub = s ? (s.subscribe(() => { const st = STEPS[i]; const cur = session(); if (st?.done && cur && st.done(cur)) setTimeout(next, 700); }) as unknown as () => void) : null;
    timer = window.setInterval(place, 250);
    show();
  }

  function show() {
    const st = STEPS[i];
    if (!el || !st) return;
    const last = i === STEPS.length - 1;
    el.innerHTML = `<p class="pg-tour__count">${i + 1} of ${STEPS.length}</p><b>${st.title}</b><p>${st.body}</p>
      <div class="pg-tour__foot"><button class="bl-btn bl-btn--quiet bl-btn--sm" type="button" data-tour="skip">${last ? "Close" : "Skip tour"}</button><button class="bl-btn bl-btn--primary bl-btn--sm" type="button" data-tour="${last ? "skip" : "next"}">${last ? "Done" : "Next"}</button></div>`;
    document.querySelectorAll(".pg-tour-target").forEach(n => n.classList.remove("pg-tour-target"));
    document.querySelector(st.target)?.classList.add("pg-tour-target");
    place();
  }

  function place() {
    const st = STEPS[i];
    if (!el || !st) return;
    const t = document.querySelector<HTMLElement>(st.target);
    const r = t?.getBoundingClientRect();
    const w = el.offsetWidth, h = el.offsetHeight, gap = 16;
    let x = innerWidth / 2 - w / 2, y = innerHeight / 2 - h / 2;
    if (r && r.width) {
      if (st.place === "left") { x = r.left - w - gap; y = r.top + r.height / 2 - h / 2; }
      else if (st.place === "below") { x = r.left + r.width / 2 - w / 2; y = r.bottom + gap; }
      else { x = r.right + gap; y = r.top + r.height / 2 - h / 2; }
    }
    el.style.left = `${Math.max(12, Math.min(innerWidth - w - 12, x))}px`;
    el.style.top = `${Math.max(76, Math.min(innerHeight - h - 12, y))}px`;
  }

  function next() {
    if (i < 0) return;
    i++;
    if (i >= STEPS.length) { stop(true); return; }
    show();
  }

  function stop(finished: boolean) {
    if (finished) markSeen();
    clearInterval(timer);
    unsub?.(); unsub = null;
    document.querySelectorAll(".pg-tour-target").forEach(n => n.classList.remove("pg-tour-target"));
    el?.remove(); el = null; i = -1;
  }

  addEventListener("keydown", e => { if (e.key === "Escape" && el && !(e.target as HTMLElement)?.closest?.("#board")) stop(true); });
  return { start, stop: () => stop(true), get active() { return i >= 0; } };
}
