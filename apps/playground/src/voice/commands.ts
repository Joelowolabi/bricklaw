/* ==========================================================================
   Voice and typed commands: the instant lane.
   A short phrase ("bigger", "move the chart up", "tighter spacing", "slow network") is
   parsed into a known action and applied locally in milliseconds, through the
   same rule checks as any other edit. Anything not recognised returns null and
   goes to the AI lane instead. No DOM here, so it can be tested directly.
   ========================================================================== */
import type { Audience, Network } from "@bricklaw/core";

/** An element named in the phrase ("the chart", "the send button"). */
export interface Target { type: string; nth: number }

export type VoiceAction =
  | { kind: "resize"; dir: 1 | -1; steps: number; target?: Target }
  | { kind: "move"; to: "up" | "down" | "top" | "bottom"; target?: Target }
  | { kind: "spacing"; dir: 1 | -1 }
  | { kind: "example"; id: "calmer" | "chart-first" }
  | { kind: "network"; value: Network }
  | { kind: "audience"; value: Audience }
  | { kind: "select"; type: string; nth: number }
  | { kind: "select-step"; dir: 1 | -1 }
  | { kind: "deselect" }
  | { kind: "remove"; target?: Target }
  | { kind: "undo" }
  | { kind: "redo" }
  | { kind: "reresolve" };

/** Words for element types in the sample catalog, longest phrases first. */
const NOUNS: [RegExp, string][] = [
  [/\b(quick actions|actions( row)?|button row)\b/, "QuickActions"],
  [/\b(balance( card)?|total balance|wallet|money card)\b/, "BalanceCard"],
  [/\b(spending( chart)?|chart|graph|budget)\b/, "SpendingChart"],
  [/\b(transactions?( list)?|activity|recent|history|payments list)\b/, "Transactions"],
  [/\b(savings( goal)?|goal)\b/, "SavingsGoal"],
  [/\b(promo( banner)?|offer)\b/, "Promo"],
  [/\b(insight( card)?|tip|banner)\b/, "Insight"],
  [/\b(nav( bar)?|navigation|tab bar|tabs|bottom bar)\b/, "NavBar"],
  [/\b(header|greeting|title|top bar)\b/, "Header"],
  [/\b(send( button)?|request( button)?|top up( button)?|button)\b/, "Button"],
  [/\b(card)\b/, "BalanceCard"],
];
const ORDINALS: Record<string, number> = { first: 0, "1st": 0, one: 0, second: 1, "2nd": 1, two: 1, third: 2, "3rd": 2, three: 2, last: -1 };

/** Lower-case, drop punctuation and polite filler, so "Can you make this a bit bigger, please?" reads "bigger". */
export function normalise(text: string): string {
  return ` ${text.toLowerCase().replace(/[^a-z0-9\s'-]/g, " ")} `
    .replace(/\b(please|can you|could you|would you|i want( it)?|let's|lets|make (it|this|that)|make the|just|a (little|bit|tad)|a little bit|slightly|now|okay|ok)\b/g, " ")
    .replace(/\s+/g, " ").trim();
}

function findTarget(t: string): Target | undefined {
  for (const [re, type] of NOUNS) {
    if (!re.test(t)) continue;
    const ord = Object.keys(ORDINALS).find(w => new RegExp(`\\b${w}\\b`).test(t));
    return { type, nth: ord ? ORDINALS[ord]! : 0 };
  }
  return undefined;
}

export function parseCommand(text: string): VoiceAction | null {
  const t = normalise(text);
  if (!t || t.length > 80) return null;               // long requests are for the AI
  const has = (re: RegExp) => re.test(t);

  if (has(/^(undo|go back|undo that|take that back)$/)) return { kind: "undo" };
  if (has(/^(redo|redo that)$/)) return { kind: "redo" };
  if (has(/^(fix it|fix that|fix|fix the rules|re ?resolve)$/)) return { kind: "reresolve" };
  if (has(/^(deselect|clear( the)? selection|nothing|escape|cancel)$/)) return { kind: "deselect" };
  if (has(/^(next|next one|next element)$/)) return { kind: "select-step", dir: 1 };
  if (has(/^(previous|previous one|back one|prev)$/)) return { kind: "select-step", dir: -1 };

  // Context
  if (has(/\boffline\b/)) return { kind: "network", value: "offline" };
  if (has(/\bslow\b/) && has(/\b(network|connection|internet|data|3g|signal)\b|^slow$/)) return { kind: "network", value: "slow" };
  if (has(/\bfast\b/) && has(/\b(network|connection|internet|wifi|wi-fi|5g)\b|^fast$/)) return { kind: "network", value: "fast" };
  if (has(/\b(novice|beginner)s?\b/)) return { kind: "audience", value: "novice" };
  if (has(/\bexpert\b|\bpower users?\b/)) return { kind: "audience", value: "expert" };
  if (has(/\bregular\b/)) return { kind: "audience", value: "regular" };

  // Prepared examples
  if (has(/\b(calm(er)?|simpler|less busy|less cluttered|first[ -]?timers?)\b/)) return { kind: "example", id: "calmer" };
  if (has(/\b(chart first|spending first|lead with (the )?(chart|spending))\b/)) return { kind: "example", id: "chart-first" };

  // Spacing (all gaps)
  if (has(/\b(tighter|tighten|tight|less space|closer( together)?|more compact|compact|denser|squeeze)\b/)) return { kind: "spacing", dir: -1 };
  if (has(/\b(looser|loosen|more space|more room|breathing room|spread (it )?out|airier|roomier)\b/)) return { kind: "spacing", dir: 1 };

  // Resize the target
  const much = has(/\b(much|a lot|way|lots|really)\b/) ? 2 : 1;
  const target = findTarget(t);
  if (has(/^(remove|delete|get rid of|take away|drop)\b/)) return { kind: "remove", target };
  if (has(/\b(bigger|larger|grow|increase|taller|enlarge|scale up)\b/)) return { kind: "resize", dir: 1, steps: much, target };
  if (has(/\b(smaller|shrink|decrease|shorter|reduce|scale down)\b/)) return { kind: "resize", dir: -1, steps: much, target };

  // Move the target
  if (has(/\b(to|at) the top\b|\bmove (it |this )?to top\b|^top$|\bfirst place\b/)) return { kind: "move", to: "top", target };
  if (has(/\b(to|at) the bottom\b|\bmove (it |this )?to bottom\b|^bottom$|\blast place\b/)) return { kind: "move", to: "bottom", target };
  if (has(/\b(move (it |this |that |the [a-z ]+ )?up|up one|higher|raise( it)?)\b|^up$/)) return { kind: "move", to: "up", target };
  if (has(/\b(move (it |this |that |the [a-z ]+ )?down|down one|lower( it)?)\b|^down$/)) return { kind: "move", to: "down", target };

  // Select by name: "select the chart", "the send button", "the header"
  const selectVerb = /^(select|pick|choose|go to|grab|take|this is the|the)\b/.test(t);
  if (target && (selectVerb || t.split(" ").length <= 4)) return { kind: "select", ...target };
  return null;
}

/** A short label for analytics and the voice bar ("resize", "move up"). */
export function actionName(a: VoiceAction): string {
  switch (a.kind) {
    case "resize": return a.dir > 0 ? "bigger" : "smaller";
    case "move": return `move ${a.to}`;
    case "spacing": return a.dir > 0 ? "looser spacing" : "tighter spacing";
    case "example": return a.id;
    case "network": return `${a.value} network`;
    case "audience": return `${a.value} audience`;
    case "select": return "select";
    case "select-step": return a.dir > 0 ? "next" : "previous";
    default: return a.kind;
  }
}
