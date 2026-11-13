/* Analytics queue (TRD §7). The tool is not chosen yet (OD-5), so events go to
   an in-memory queue that tests and a future adapter can read. No intent text,
   no project content and no persistent personal identifier are ever recorded. */
export interface AnalyticsEvent { name: string; props: Record<string, unknown>; t: number }

const session = Math.random().toString(36).slice(2, 10);
const campaign: Record<string, string> = {};
for (const [k, v] of new URLSearchParams(location.search)) if (/^utm_(source|medium|campaign|content)$/.test(k)) campaign[k.slice(4)] = v.slice(0, 64);
const device = matchMedia("(max-width: 699px)").matches ? "phone" : matchMedia("(max-width: 1099px)").matches ? "tablet" : "desktop";

export const events: AnalyticsEvent[] = [];
(window as any).__bricklawEvents = events;

export function track(name: string, props: Record<string, unknown> = {}) {
  const e = { name, props: { ...props, session, app_version: "0.1.0", device, ...campaign }, t: Math.round(performance.now()) };
  events.push(e);
  if (import.meta.env.DEV) console.debug("[event]", name, props);
}

export const loadBucket = (ms: number) => (ms < 1000 ? "<1s" : ms < 3000 ? "1-3s" : ms < 8000 ? "3-8s" : "8s+");

/* EV-12: any link marked data-outbound="repo|docs|npm" reports a click. Ready for when the
   repository and docs URLs exist (blocked on the name and domain decision). */
document.addEventListener("click", e => {
  const a = (e.target as Element | null)?.closest?.<HTMLAnchorElement>("a[data-outbound]");
  if (a) track("outbound_clicked", { target: a.dataset.outbound });
}, true);
