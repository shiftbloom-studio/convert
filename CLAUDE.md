# CLAUDE.md

## What this is

`convert`: a free image, video and audio converter at https://convert.shiftbloom.studio. Images and short videos are
converted on Cloudflare (Images binding, Media Transformations, Stream, Workflows) and deleted within 24 hours;
everything else runs in the browser with ffmpeg.wasm. No accounts, no cookies. MIT licensed (brand assets excluded).

## Stack

TypeScript Cloudflare Worker (bundled by Wrangler, checked with `tsc`), one HTML UI file, Workflows, R2, D1,
Durable Objects (spent Privacy Pass tokens), Turnstile, Workers rate limiting, Cron Trigger. Node >=26
(`engines`, `.node-version`). Runtime is dependency-free; `package.json` only has dev dependencies.

## Layout

- `src/index.ts` Worker entry: routes, API, Workflow class `ConvertJob`, cron cleanup
- `src/ui.html` the whole client UI; `src/pages.ts` start and format-page copy (SEO, JSON-LD); `src/legal.ts` privacy and imprint (EN/DE)
- `src/passes.ts` + `src/passes.client.js` Privacy Pass support (optional, `PASS_ISSUER`)
- `src/posthog.ts`, `src/accesslog.ts` optional PostHog logs and usage events
- `src/bloom.ts`, `src/og.png`, `assets/og.html` brand mark and OG image source
- `src/ffworker.js.txt` the ffmpeg.wasm web worker, served as text
- `src/types.ts` `Env` (bindings, vars, secrets) and shared types
- `schema.sql` D1 schema; `wrangler.jsonc` bindings and vars; `.dev.vars.example` local secrets template
- `scripts/check.ts` syntax check of browser scripts; `test/*.test.ts` Node test runner tests

## Commands

```bash
npm install
cp .dev.vars.example .dev.vars   # Turnstile test secret, never commit .dev.vars
npm run dev                      # wrangler dev --remote (Images/Media/Stream need remote bindings)
npm run typecheck                # tsc for src and for node scripts/tests
npm run check                    # typecheck + scripts/check.ts + node --test test/*.test.ts
npm run build                    # wrangler deploy --dry-run --outdir dist
npm run db:init                  # apply schema.sql to the remote D1 database
npm run deploy                   # wrangler deploy (production deploys via Workers Builds on push to main)
```

CI runs `npm run check` and `npm run build`.

## Conventions

- Conventional Commits; squash merge; English; Node 26.
- Keep the Worker runtime dependency-free and the UI a single HTML file.
- New cloud features must stay inside the cost guards (Turnstile, rate limits, daily quotas) or add their own.
- UI changes: include a screenshot in the PR. Update README/privacy text when behavior changes.

## Gotchas

- `wrangler.jsonc` holds a placeholder D1 id; the real id is injected by the deploy build, never commit it.
- `workers_dev` and `preview_urls` are off on purpose (they bypass the zone's WAF and rate limits).
- Ratelimit `namespace_id`s must be unique per Cloudflare account.
- `wrangler.jsonc` `rules` load `.html`, `.txt`, `.client.js` as Text and `.png` as Data; hence `ffworker.js.txt`.
- Keep Workers `invocation_logs` off when exporting logs: job URLs are links to results.
- Privacy text in `src/legal.ts` must match what the code actually does.
- `.dev.vars` and secrets (`TURNSTILE_SECRET`, `POSTHOG_KEY`) never go in the repo.
