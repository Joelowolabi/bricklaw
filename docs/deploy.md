# Deploying the playground (free)

The repository is ready for **Vercel's free plan**. `vercel.json` sets the build, and `api/suggest.ts` provides live AI suggestions in **own-key-only** mode. It never uses a server key, even if one is set, so the site costs $0. A test (`apps/playground/test/api-suggest.test.ts`) enforces this.

## Option A: from GitHub (recommended, after Phase 3)
1. Push the repository to GitHub.
2. Sign in at vercel.com with GitHub and choose **Add New → Project**. Import the repository.
3. Leave the settings as detected. `vercel.json` already sets:
   - install: `npm install`
   - build: `npm run build`
   - output: `apps/playground/dist`
4. **Don't** add `ANTHROPIC_API_KEY`. It isn't needed, and the function ignores it.
5. Deploy. You get a URL like `https://bricklaw.vercel.app` (the name depends on what's free).
6. Optional hardening: in **Settings → Environment Variables**, set `ALLOWED_ORIGINS` to your site's URL (for example `https://bricklaw.vercel.app`), then redeploy. Other websites then can't use your function.

Every push to `main` redeploys automatically.

## Option B: from this computer, without GitHub
```bash
npx vercel
```
Log in when asked and accept the detected settings. Use `npx vercel --prod` for the public URL.

## After deploying: 2-minute check
- Open the URL in a private window. The sample loads with **10 / 10** rules passing, and no "restored" or "reset" message.
- Click **Cheapest first**: "Prepared example applied".
- Type an intent and press send: **"Live suggestions use your own key here"**, with a **Use my own key** button.
- Switch Network to **Slow**: the page-weight bar updates and the photos switch to the light version.
- Turn on the hand button (Chrome, with a webcam): tracking starts and the pink camera dot appears.

## Other hosts
Netlify and Cloudflare Pages also work for the static site: build `npm run build`, output folder `apps/playground/dist`. They won't run `api/suggest.ts` as-is, so live suggestions show "Live suggestions aren't part of this demo" and the prepared examples still work. The largest file (the hand-tracking engine) is about 14.7 MB, under Cloudflare's 25 MB per-file limit.
