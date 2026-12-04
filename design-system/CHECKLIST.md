# Bricklaw design system: review checklist

Status key: **Done** = built and looked at in a browser. **Built, not verified** = in the code but not tested the way the line describes. **Open** = needs a decision or work.

## Open decisions

| Decision | Status |
|---|---|
| Default theme | Settled: follows the operating system; a switch overrides it. |
| Final name and logo | Open. "Bricklaw" appears as plain text only. No mark was designed. |
| Sample catalog subject | Settled: delivery app. |
| Accent colour | Settled: yellow `#FFD12E`, from the dark dashboard reference (replaced lime). |
| Font hosting | Open. Pages load Urbanist from Google Fonts. For the "keep it light" requirement, self-host one subset variable file before launch. |

## 1. Fidelity to the inspirations

| Kept | From |
|---|---|
| Thin two-tone display headings, numbered section pills, big white cards, dark glow stage, floating canvas toolbar, dotted canvas | Orange canvas-tool case study |
| Warm paper background, tick-ruler with pointer, thin oversized numerals, plain captions | Cream and yellow dashboard |
| Pink for fail and camera | Dark wellness dashboard |
| Yellow accent, floating panels over a full-bleed canvas, square icon tiles with one white emphasis tile, accordion sections showing label and current value, segmented track with a grip, range track, numbered pick tiles with dot patterns, run pill, pixel title face, name pills on cursors, white move handles, colour swatches, recessed prompt with send tile, neutral near-black dark theme | Dark AI image-generator dashboard |
| Outlined rounded plates, stacked dark layers, small solid motif, dashed empty state, connector lines, angled label pills | Isometric illustrations |

| Adapted | Why |
|---|---|
| Yellow never carries light text, and never appears as text on light surfaces (`--color-accent-text` `#7A5A00` is used) | Contrast: yellow on white is about 1.5:1 |
| Warning moved from yellow to orange | Yellow now means "selected or running"; a warning must not look selected |
| Pick tiles and the chosen segment also show a check mark or grip | The reference shows selection by yellow fill only |
| One font family (Urbanist) for everything; the reference pixel title face and the earlier monospace values were removed | Your direction: a calmer, single family. Numbers that are compared sit in fixed-width, right-aligned slots because Urbanist has no equal-width figures |
| Light theme moved from cream to neutral grey; black marks "active", yellow only "run" and "picked" | Axis reference: neutral grey balanced with one colour |
| One radius (14px, or 10px at 32px tall) for every control; pills only for status | Buttons were pills and fields were not; now they match the dashboard tiles |
| Rule editors share one layout; allowed values became a clickable spacing scale | The six editors had six different layouts and mono chips |
| Collaborator cursors repurposed: the name pill labels your hand, the AI or a lost hand | The product has no multiplayer |
| Yellow fills and the selection frame get an ink edge | Non-text contrast of 3:1 on any background |
| Pass is mint, not yellow | So "selected" or "primary" never reads as "passed" |
| Second tone of headings darkened to 3:1 and limited to display sizes | Contrast |
| Weights 200 and 300 only at 28px and above | Legibility in scaled-down recordings |
| 32px rows in verdict and rule lists (references are airy throughout) | Many rows must be scanned at once |
| Radii scaled down for small elements (4 to 28) | A 28px radius does not fit a 32px row |
| Photos, 3D device mockups and blurred glows dropped; one CSS gradient kept | Light payload |
| Urbanist in place of the proprietary typeface; system monospace for values | Licence and payload |
| Violet plates in the isometric reference redrawn in yellow; violet reserved for AI-suggested | One accent; violet needed a single meaning |

**Proposals not from any reference:** info blue, the 4px spacing base, motion values, the single float shadow, target sizes, every gesture component, layout-state outlines, the sample catalog style.

## 2. Visual consistency

- [x] **Done.** Every colour, size, radius, duration and font in `components.css` is a token, except the fixed ink and stage values inside illustrations and the camera pill, which are deliberately the same in both themes.
- [x] **Done.** Spacing uses only the scale (2, 4, 8, 12, 16, 24, 32, 48, 64, 96). Known exceptions: 6px icon-to-text gap in tags and the 6px selection offset.
- [x] **Done.** One type family for the tool, one monospace stack for values.
- [x] **Done.** One icon set: 16px grid, 1.5 stroke, rounded ends. Fail and AI are the only filled icons, on purpose.
- [x] **Done.** Tool and sample catalog are separated by hue, type and shape, and no tool class is used inside the catalog except the selection frame and element wrapper.
- [ ] **Open.** The library page uses a few page-only layout classes (`doc-*`). They are not part of the system and should not be copied.

## 3. Accessibility (target: WCAG 2.2 AA)

- [x] **Done.** Text contrast. `audit.js` checks every visible text element against its real background on the library page and both examples, in light and dark: no text below 4.5:1 (3:1 for large text). One failure was found and fixed: muted grey on the light canvas was 4.43:1, now `#646464`. Disabled controls are exempt by WCAG and skipped. Text on gradients or images is not measured.
- [x] **Done.** Status is never colour alone: each state has its own icon shape and a word (PASS, FAIL, WAIT, OFF; Applied, Proposed, Validating, Rejected).
- [x] **Done.** Visible focus ring on every interactive element: 2px, 2px offset, black in light, yellow in dark.
- [x] **Built, not verified.** Keyboard paths. Present in the examples: panel resize with arrow keys, panel collapse, context radios, theme switch, and in example 2 move with arrows, release with Enter, cancel with Escape. Not built as working behaviour: keyboard resize of elements, rule editing, suggestion and export (the components and their focus states exist; the logic is the product's job).
- [x] **Built, not verified.** Screen reader exposure. Verdict lists and the change note are live regions; warnings and errors use `role="alert"`. Not tested with a screen reader.
- [x] **Done, simulated.** Reduced motion. The page's own reduced-motion rules were applied directly and measured: press scale, dialog scale and rise, indicator slide, knob slide, accordion height and snap-back travel are all removed; colour and fade changes remain; the spinner is static. Not yet tested with the operating-system setting switched on.
- [ ] **Open.** 200% zoom. The shell falls into the tablet layout by design; not tested at 200%.
- [x] **Done.** Responsive layouts looked at in a browser at 1360px (desktop), 900px (tablet) and phone width, with no horizontal scrolling at any of them.
- [x] **Done.** Pointer targets are at least 24px; gesture-mode targets are 64px.
- [x] **Done.** Camera indicator is persistent, labelled in text, and identical in both themes.

## 4. Coverage

Every component and state from the brief, and where to see it in `index.html`.

| Component | States present | Section |
|---|---|---|
| App shell | Default, panel collapsed, narrow width, phone reduced view | 05, and live in both examples |
| Canvas and selection frame | Idle, hover, selected, dragging, resizing, reverting, keyboard-focused, gesture size | 02 |
| Verdict row and list | Pass, fail, rule disabled, expanded with reason and element, validating, empty, validator error | 02 |
| Rules list (Axis style) and filter bar | Enabled, failing, editing, off; All / Failing / Off filter; New rule | 03 |
| Rule editor (one layout) | Count limit, invalid with accepted range and Apply disabled, required part, allowed values as spacing-scale picker, context condition (off), ordering; reset | 03 |
| Summary cards | Rules passing, checks this session with bars, page-weight gauge | 02 |
| Check history strip | Full and compact; pass, fail, AI; current check | 02 |
| Context controls | Default, focus, disabled, detection unsupported; detected or manual indicator | 02 |
| Change note | Informational with element references, dismissible | 03 |
| Suggestion | Idle, loading with cancel, applied, repaired then applied, rejected with failing rules, timeout or error, cap reached with own key, service unavailable | 03 |
| AI-suggested marker | On the layout, in history | 03 |
| Layout states | Proposed, validating, applied, rejected | 03 |
| Gesture toggle and permission | Off, requesting, denied, no camera, model loading, tracking, tracking lost, failed | 04 |
| Camera-active indicator | Persistent, with turn-off | 04 |
| Hand cursor | Idle, over target, grabbing, resizing, lost, held-palm progress, gesture size | 04 |
| Buttons | Primary, secondary, quiet, destructive × default, hover, focus, active, disabled, loading; three sizes | 02 |
| Inputs | Text, number with range, toggle, select × default, focus, filled, disabled, error with message | 02 |
| Toasts and inline messages | Info, success, warning, error; with and without action | 03 |
| Dialog | Default, destructive confirmation | 05 |
| Export | Idle, in progress, success with next step, failure with retry | 05 |
| Page states | Loading first layout, sample failed with retry, storage unavailable notice | 05 |
| Undo and redo | Available, unavailable | 05 |
| Tooltip and shortcut hint | Default | 05 |
| Illustrations | Success, empty, snap-back, export, loading, failure, tracking, no camera, hero | 05 |
| Sample catalog | Six components, two variants each | 06 |
| Floating panel and accordion | Open, closed; with segmented track and range | 01b |
| Range track | Default, at limit (invalid), disabled; keyboard via native range | 01b |
| Icon tiles and run pill | Default, disabled, pressed, emphasis, small, grid; run pill idle and checking | 01b |
| Pick tiles | Chosen, passing, failing | 01b |
| Name pill, move handle, swatches, prompt | You, AI, lost; 40 and 64 handles; allowed and not allowed colours | 01b |

**Examples**

- [x] `examples/context-change.html`: network tier moves to slow, the layout adapts, the change note names the elements, all verdicts pass. Built only from system components plus the catalog.
- [x] `examples/rejected-edit.html`: an element is moved by hand gesture, breaks `spacing-scale-only` on release, snaps back, and the failing verdict is shown. Built only from system components plus the catalog.
- [ ] Each example has a small `<style>` block for wiring (which variant shows, where the replayed gesture moves to). These use tokens but are example-specific, not system components.

## Not in scope, by the brief

Marketing site, logo, extra screens, real gesture tracking, real validation, real AI suggestions. The examples simulate these to show the system in use.


## Final review (12 Nov 2026)

How it was checked: `audit.js` (in this folder) scans the library page and both examples in both themes, plus a visual pass at desktop, tablet and phone width.

| Area | Result |
|---|---|
| Icons | Replaced hand-drawn icons with **Lucide** (lucide.dev, free, ISC licence), 41 icons, one stroke weight, documented under Foundations › Icons. |
| Spacing | Every padding, margin and gap in system components is on the scale 2, 4, 8, 12, 16, 24, 32, 48, 64, 96. Fixed: browser-default 6px padding on square buttons, 6px and 3px gaps, a 5px keycap padding, a 30px offset under the gauge. Three values are deliberate alignments, not scale steps: the verdict reason indent (aligns with the rule name), the editor error indent (aligns with its field), and auto-centring of page states. |
| Corners | One rule, verified: 14px for controls 40px and taller, 10px for 32–36px controls, 24px cards, full pills only for status. Nested tracks keep outer = inner + padding. |
| Type | Urbanist only. No weight below 400 under 28px. No monospace or pixel font left. Failing rule names use 600 (a loaded weight) instead of a synthetic bold. |
| Colour balance | Messages made neutral with a coloured icon; only errors keep a tint. Black (white in dark) means active; yellow means run or picked. |
| Contrast | Passes in both themes on all three pages after one fix (see Accessibility). |
| Labels | Every button, link, field, switch and radio on all three pages has an accessible name. |
| Responsive | No horizontal scrolling at 1360px, 900px or phone width. Fixed: the sample artboard was cut off on phones. |
| Library page | Sections renumbered 01 to 08 in reading order. |

**Still not verified:** screen-reader output, the reduced-motion setting switched on in the OS, and 200% browser zoom. Font is still loaded from Google Fonts and should be self-hosted as one subset file before launch. Older exploration pages in the parent folder (`direction-summary.html`, `directions.html`, `direction-mixed.html`) and `preview-next.html` are superseded and can be deleted.


## Micro-interactions (12 Nov 2026)

Motion tokens are in `tokens.css`; interaction rules are at the end of `components.css`; helpers (sliding indicator, arrow keys, accordion, dialog, loading button, animated dismiss, live region) are in `system.js`. Every interaction is documented under Foundations › Micro-interactions and Interaction spec in `index.html`.

| Checked in the browser | Result |
|---|---|
| Tab indicator | Slides and resizes (measured mid-flight); arrow keys move and wrap; only the chosen tab is in the Tab order |
| Accordion | 40px closed (header only), animates to full height; closed content is not reachable by keyboard |
| Loading button | Width held exactly; disabled; `aria-busy`; start and result announced through a polite live region |
| Dialog | Enters from 0.96 scale and 8px lower; Cancel gets focus; Escape closes with an exit fade; focus returns to the trigger; closed dialog leaves the page |
| Toast | Rises and fades in; animates out on dismiss, then is removed |
| Input error | Message fades into place and is linked with `aria-describedby` |
| Audit | No spacing, contrast, thin-type or label failures on all three pages in both themes |

**Research used:** Carbon motion tokens (Apache 2.0, active) for the duration scale; Emil Kowalski's animation guidance for ease-out defaults, 0.97 press scale and never scaling from 0; web.dev and MDN on `@starting-style` and `allow-discrete` (Baseline since Firefox 129) for the dialog; the `grid-template-rows` 0fr→1fr technique for the accordion; Chrome's `linear()` guide for the spring; accessibility guidance (Primer, Smashing, Bekk) for reduced motion and loading buttons.

**Considered and not used:** Motion (MIT, actively released) because every pattern here works in CSS with a few lines of script; Radix Primitives and Sonner (both MIT) because they are React libraries and this system is plain HTML and CSS, though their state patterns informed the accordion and toast; CSS anchor positioning for the tab indicator because support only became broad in early 2026; `interpolate-size` because it is Chromium-only; error shake, bouncy toggles and elastic effects because they add personality, not information, and can bother people sensitive to motion.

## Free canvas, v2 (4 Dec 2026)

The playground moved to a free canvas with a new sample. Everything it uses is now in the system:

- [x] **Token** `--color-guide` (light and dark), shown in the swatches.
- [x] **Components** in `components.css`: `.bl-el--warn` and `.bl-sel__chip--warn` (live rule warning while dragging), `.bl-guide--x/--y` (alignment guides), `.bl-sel--group` (multi-selection), `.bl-tile--value` and `.bl-tile--glyph` (zoom controls), `.bl-tray` (card tray), `.bl-chip--toggle` (pick several values), `.bl-coach` and `.bl-coach-target` (tour step). All values are tokens; reduced motion drops the pulse and slide.
- [x] **Icons** `link` and `copy`, same grid and stroke as the set.
- [x] **Sample catalog** `catalog-pocket.css` (Pocket, a finance home screen). The library's section 08 shows it in two contexts, generated by the playground's own renderer (`apps/playground/scripts/render-pocket.mts`).
- [x] **Library** section 09 documents and demonstrates every v2 component.
- [ ] **Open.** The two examples in `examples/` still use the earlier delivery catalog (`catalog.css`) and the stacked layout. They remain correct for what they show (a context change and a rejected edit) but do not show the free canvas.
- [x] **Done.** `audit.js` re-run on the whole library in light and dark (with transitions switched off, so colours are measured at rest). The v2 components have no spacing, radius, thin-type, contrast or label findings. It caught one real failure in the Pocket catalog: inactive nav-bar labels at 2.68:1, now `#62667C` (5.1:1 on white).
