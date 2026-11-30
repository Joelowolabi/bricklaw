# Style systems

Two personal design systems that grew out of Bricklaw's interface. Each one is a single HTML file with light and dark mode and no framework. To view them, open `index.html` in a browser.

| File | What it is |
|---|---|
| `index.html` | The front page, which links everything below |
| `quiet-signal.html` | **Quiet Signal**: the full, brand-neutral system. It covers tokens (CSS and W3C JSON), every component state, patterns, data visualisation, two isometric illustration styles, a brand-swap demo, the rationale and a 55-rule rulebook |
| `index-signal.html` | **Index Signal**: a short variation for portfolio and editorial work. It uses a thin grotesque, archive codes, index rows and one ember signal colour |
| `previews/index-preview.html` | The source portfolio style on its own, recreated with placeholder content |
| `previews/blend-preview.html` | The first blend, which became Index Signal |

## Fonts

- Quiet Signal uses Urbanist from Google Fonts.
- Index Signal is drawn in **Founders Grotesk** (Klim Type Foundry), which is a commercial font.
- `previews/fonts/` holds Klim **trial** files for local previews only. Git ignores that folder, so the files are never published.
- Anywhere the font isn't installed, the pages fall back to **Hanken Grotesk** (free, Google Fonts).
- To ship Index Signal with Founders Grotesk, buy a web licence and replace the `@font-face` URLs.

## Hosting

The playground deploy (`vercel.json`) serves only `apps/playground/dist`, so these pages aren't part of it. To publish them, use any static host. For example, deploy this folder as its own Vercel project with no build step.
