# Spike S-4: Can Bricklaw sit in front of json-render?

**Date:** 12 Nov 2026 · **Time-box:** 3 h (desk research only; no renderer run yet)
**Decides:** OD-1 (layout spec and renderer), part of V-0

## Findings

| Question | Finding | Source |
|---|---|---|
| Licence | Apache-2.0 (repository README and package.json). npm page could not be read (403), so the published package licence is unconfirmed. | github.com/vercel-labs/json-render |
| Activity | Maintained by Vercel Labs; about 20k stars, 1k forks at time of search. | GitHub org listing |
| Spec shape | `{ root: string, elements: { [key]: { type, props, children: string[], slots?, visible?, watch? } } }`. Element ids are the keys of `elements`; there is no separate `id` field. Props may hold `{ "$state": "/path" }` expressions. | json-render.dev/docs/specs |
| Validation before render | `validateSpec(spec)` from `@json-render/core` returns `{ valid, issues }`. It checks structure against the catalog. No documented middleware or hook between "spec complete" and `Renderer`. | json-render.dev/docs/specs |
| Overlap with Bricklaw | json-render validates **shape** (is this a known component with valid props). It does not express count limits, required parts across children, allowed values across a design scale, context conditions, or ordering. Bricklaw's five rule types are not covered natively. | Docs read; to be confirmed by trying the five rules in code |
| Core without React | Implied (core holds schemas and catalogs; renderers are separate packages), not stated. | README |

## Decision (provisional, OD-1)

1. Bricklaw's layout spec **is** json-render's flat format: `root` + `elements` with `type`, `props`, `children`. No translation layer is needed to sit in front of its renderer.
2. `@bricklaw/core` takes **no dependency** on json-render. It reads the same shape, so it can validate a spec before handing it to json-render's `Renderer`, or before any other renderer.
3. Interception is done by the caller, not by a hook: generate spec → `validate()` → only on a passing report call `apply()` → render. This matches TRD §2: one apply function.
4. `$state` expressions in props are treated as unknown values: rules that need a literal value report them as "cannot check" rather than pass or fail. (Not needed for the sample project.)

## Still to verify

- Render a real spec through `@json-render/react` with the sample catalog.
- Confirm the npm package licence and current version.
- Try expressing the five rule types with json-render's own catalog checks to confirm they are not covered (completes V-0).
