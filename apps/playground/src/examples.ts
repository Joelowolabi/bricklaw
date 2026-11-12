/* Prepared examples: patches built in code, so the playground still shows the
   suggest-then-validate path when the AI service is offline or capped. They
   go through exactly the same validation as model output. */
import type { Spec } from "@bricklaw/core";
import type { LayoutPatch } from "./patch";

export interface PreparedExample { id: string; label: string; intent: string; build: (spec: Spec) => LayoutPatch }

const empty = (summary: string): LayoutPatch => ({ summary, containers: [], variants: [], gaps: [], removed: [] });
const ofType = (spec: Spec, type: string) => Object.entries(spec.elements).filter(([, e]) => e.type === type).map(([id]) => id);

export const EXAMPLES: PreparedExample[] = [
  {
    id: "cheapest-first", label: "Cheapest first", intent: "Put the cheapest dishes first",
    build: spec => {
      const p = empty("Dishes are sorted from cheapest to most expensive, so price-sensitive customers see affordable options first.");
      for (const list of ofType(spec, "DishList")) {
        const kids = [...(spec.elements[list]!.children ?? [])];
        kids.sort((a, b) => Number(spec.elements[a]!.props?.price ?? 0) - Number(spec.elements[b]!.props?.price ?? 0));
        p.containers.push({ id: list, children: kids });
      }
      return p;
    },
  },
  {
    id: "calmer", label: "Calmer for first-timers", intent: "Make the screen calmer for first-time customers",
    build: spec => {
      const p = empty("The promo is hidden and the header, summary and checkout use their simple versions, so a first-time customer sees less at once.");
      for (const t of ["Header", "OrderSummary", "CheckoutBar"]) for (const id of ofType(spec, t)) p.variants.push({ id, variant: "simple" });
      p.removed.push(...ofType(spec, "Promo"));
      return p;
    },
  },
  {
    id: "tighter", label: "Tighter spacing", intent: "Tighten the spacing so more fits on screen",
    build: spec => {
      const p = empty("Gaps drop to 12 px on the screen and dish list, so more of the menu fits above the fold.");
      for (const [id, e] of Object.entries(spec.elements)) if (typeof e.props?.gap === "number" && e.type !== "OrderSummary") p.gaps.push({ id, gap: 12 });
      return p;
    },
  },
  {
    id: "squeeze", label: "Squeeze to 10 px", intent: "Squeeze everything closer together",
    build: spec => {
      // Deliberately off the spacing scale, to show a suggestion being rejected.
      const p = empty("Gaps drop to 10 px everywhere.");
      for (const [id, e] of Object.entries(spec.elements)) if (typeof e.props?.gap === "number") p.gaps.push({ id, gap: 10 });
      return p;
    },
  },
];
