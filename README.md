# convert.

convert turns the file you have into the file you need, right in the browser. Files never leave the visitor's machine. A copy you host yourself can also convert images and short MP4s on their way through Cloudflare. No file is stored, neither before nor after the conversion.

**Live:** [convert.shiftbloom.studio](https://convert.shiftbloom.studio), free and without an account · **License:** MIT

The variable `CLOUD_CONVERSION` decides what a copy offers:

- `off`, as on convert.shiftbloom.studio: the Worker only serves the site, and every file is converted in the browser.
- anything else, and the default in `wrangler.jsonc`: people choose before converting. "On Cloudflare" is faster and uploads the file, "In your browser" keeps it on the device. Each row in the list shows which of the two it will use, and limits are checked before anything is uploaded.

| Input | On Cloudflare | In the browser |
| --- | --- | --- |
| Images (PNG, JPG, WebP, AVIF, GIF, HEIC) | PNG, JPG, WebP or AVIF through the Images binding, with quality and maximum width | PNG, JPG, WebP or AVIF, or several photos as one PDF. An animated GIF stays animated as WebP |
| Video (MP4, MOV, WebM, MKV and more) | MP4 (H.264), M4A audio or a still frame through Media Transformations, for MP4s of up to a minute and 100 MB | MP4, WebM, GIF, MP3, M4A or a still frame. MP3 is offered in both modes and always runs in the browser, because Cloudflare only extracts M4A. Videos that are too long or not an MP4 run here too, whichever mode is set |
| Audio (MP3, WAV, FLAC, OGG and more) | not offered | MP3, WAV, OGG, M4A, or an MP4 that shows a cover image (JPG, PNG or WebP, up to 20 MB and 50 megapixels) for the length of the track |

## Features

- Image conversion on Cloudflare with quality and maximum width. Images are never stored.
- Short MP4s to MP4, M4A or a still frame on Cloudflare, streamed through in a single request. Videos are never stored either.
- Local image, video and audio conversion in the browser, so those files never leave the device. The browser draws and saves images itself, [libheif](https://github.com/strukturag/libheif) opens HEIC photos, libaom writes AVIF, and ffmpeg.wasm does video and audio.
- A size limit ("Must be under"): photos and videos are made to fit in the browser by quality, bitrate and width. A result above the limit is never offered as a download.
- Several photos into one A4 PDF in the browser, with sortable pages.
- Eleven format pages such as `/heic-to-jpg`, plus a sitemap, `robots.txt` and `llms.txt`.
- Turnstile, origin checks, file signature checks, per-IP rate limits and daily quotas to keep the free service usable and its costs predictable.
- No accounts and no cookies. No bucket and no database for files, because none are kept.

## How it works

```
browser ──▶ Worker (src/index.ts)
             ├─ GET  /, /heic-to-jpg, …      pages (src/ui.html + src/pages.ts), fonts proxied via /fonts.css
             ├─ GET  /privacy, /imprint, …    legal pages (src/legal.ts), operator from LEGAL_* vars
             ├─ POST /api/session ─────────▶ Turnstile ─▶ 20 minute key for images
             ├─ POST /api/image ───────────▶ checks ─▶ Images binding ─▶ response (nothing stored)
             ├─ POST /api/videos ──────────▶ Turnstile + limits + daily quotas ─▶ ticket for one upload
             ├─ PUT  /api/video ───────────▶ ticket ─▶ Media binding ─▶ response (nothing stored)
             └─ GET  /api/quota              remaining daily allowance

in the browser
  images ─▶ canvas, with src/imgworker.js.txt for HEIC (libheif) and AVIF (libaom)
  video, audio ─▶ src/ffworker.js.txt (ffmpeg.wasm)
```

With `CLOUD_CONVERSION` set to `off`, only the pages and the programs for the browser are served. The routes under `/api/` except `/api/health` answer 410, and the pages load nothing from Turnstile. `src/mode.ts` holds the switch. Text that differs between the two sits side by side in `src/pages.ts`, `src/legal.ts` and, between `<!--cloud-->` and `<!--browser-->` markers, in `src/ui.html`.

One Worker serves the HTTP API, the pages and the font proxy. A Durable Object (`src/usage.ts`) keeps the daily usage counters and deletes them the next day.

Images uses the Images binding. MP4s of up to 100 MB and one minute stream through Media Transformations, which cuts its output at 60 seconds. The result waits in the Worker's memory until the upload has ended, because browsers only read it then. The upload and the result are the two halves of one request, so there is nothing to clean up afterwards and no link that could leak. Every other video, and any whose length the browser can't read, is converted in the browser. Local conversions run ffmpeg.wasm in a web worker (`src/ffworker.js.txt`). The Worker serves the core under `/vendor/`, fetched once from jsDelivr and cached at the edge, and every local result is written without metadata or chapters.

### Abuse and bad files

- Turnstile runs before each video and before an image session. The script only loads once someone converts on Cloudflare, and the Worker checks the token's hostname and action.
- Every POST and PUT to the API must come from the page's own origin.
- Images are read into memory (at most 20 MB) and must start with the magic bytes of PNG, JPEG, GIF, WebP, AVIF or HEIC. SVG is refused. Their dimensions are read before decoding, and anything over 50 megapixels or 12,000 pixels per side is refused.
- A video upload needs a ticket: signed, tied to the connection, the file size and the settings, valid for ten minutes and good for one upload. The file must start with an `ftyp` box that isn't an image brand, checked before Cloudflare converts it.
- Results are always served as downloads with the target's type, `nosniff` and a sandbox CSP. Pages send `frame-ancestors 'none'`.
- Rate limits and quotas key on an HMAC of the IP and the day, derived from the Turnstile secret. Workers rate limits cap each connection per minute, and the counters cap it per day.

### Limits

On Cloudflare, images can be up to 20 MB, which is the input limit of the Images binding. Videos have to be MP4s of up to 100 MB and one minute, the limits of Media Transformations. In the browser the only limit is the device's memory.

The per-IP and global daily quotas live in `wrangler.jsonc` under `vars` and keep the bill predictable.

### Passes

The per-connection allowance punishes everyone behind a shared connection. People signed in at a [stem](https://github.com/shiftbloom-studio/stem) issuer can get passes: anonymous [Privacy Pass](https://www.rfc-editor.org/rfc/rfc9578) tokens, 50 a day, one per conversion once the connection's free ones are used up. The browser blinds each pass before stem signs it (`src/passes.client.js`, no dependencies), so neither stem nor convert can tell later whose pass it was. The Worker checks stem's signature with the key from stem's issuer directory and a Durable Object per key remembers spent passes (`src/passes.ts`). The global daily caps still apply.

Set `PASS_ISSUER` to stem's origin and add convert's origin to that stem's `PASS_ORIGINS`. On the same Cloudflare account, also bind stem as `STEM` (see `wrangler.jsonc`) so the Worker doesn't fetch keys over the public hostname. Without `PASS_ISSUER` nothing changes.

### SEO and pages

`src/pages.ts` holds the copy for the start page and eleven format pages such as `/heic-to-jpg`. Each page loads the same converter with a preset target and adds its own article, canonical URL, Open Graph tags and JSON-LD. The Worker also serves `/sitemap.xml`, `/robots.txt`, `/llms.txt`, `/og.png` and an HTML 404 page. All URLs are built from the request's origin, so they follow your own domain.

## Tech stack

- TypeScript Worker modules bundled by Wrangler (types only, checked with `tsc`), with the UI in one HTML file. ffmpeg.wasm runs in a web worker in the browser.
- Cloudflare Workers with Images, Media Transformations, Durable Objects, Turnstile and rate limiting
- Node.js 26 for builds and checks

## Self-hosting

You need a Cloudflare account with Images enabled (it covers Media Transformations too) and Node.js 26.

```sh
git clone https://github.com/shiftbloom-studio/convert && cd convert
npm install
npx wrangler login

# 1. bot protection: create a Turnstile widget for your hostname, then
#    set TURNSTILE_SITEKEY in wrangler.jsonc and the secret here:
npx wrangler secret put TURNSTILE_SECRET

# 2. ship it
npm run deploy
```

For a copy that converts in the browser only, set `CLOUD_CONVERSION` to `"off"` in `wrangler.jsonc` and skip step 1. Turnstile, Images, the allowances and passes aren't used then.

To use your own domain, uncomment `routes` in `wrangler.jsonc`. Rate-limit `namespace_id`s must be unique per account, so change them if they collide with another Worker. Point `REPO` in `src/pages.ts` and the GitHub links in `src/ui.html` at your fork.

Coming from 1.1.0 or earlier? The bucket `convert-files`, the database `convert-db` and the Workflow `convert-job` aren't used anymore. Nothing deletes old files from that bucket now, so empty and remove it, then delete the other two. Longer videos on Cloudflare (through Stream) are gone as well, because they need storage; 1.1.0 is the last version that has them.

### Deploy with Workers Builds

convert.shiftbloom.studio deploys with Workers Builds on every push to `main`, and no API token is stored on GitHub. Connect the repository to the Worker in the Cloudflare dashboard (Settings > Build) and deploy with `npx wrangler deploy --keep-vars`, so vars you add in the dashboard stay. Vars that `wrangler.jsonc` also names are overwritten by the file, so remove its `vars` in the build command if you set them in the dashboard. The build picks up Node 26 from `.node-version`.

### Logs in PostHog

Workers Logs can be exported over OpenTelemetry without code changes. Create a logs destination under Workers & Pages > Observability > Destinations with the URL `https://us.i.posthog.com/i/v1/logs` (or `eu.i.posthog.com`), matching the region of `POSTHOG_HOST`, and the header `Authorization: Bearer <your PostHog project token>`, then add it to the Worker's config:

```jsonc
"observability": { "enabled": true, "redact_query_string": true, "logs": { "enabled": true, "invocation_logs": false, "destinations": ["<your-destination-name>"] } }
```

Keep `invocation_logs` off: Cloudflare's invocation logs contain the full request with all its headers. With `POSTHOG_LOGS` set, convert writes its own line per request instead (method, path, target format, quality and width of an image, status, duration, IP, country, user agent, language, content type and length).

Set the var `POSTHOG_LOGS` to `us` or `eu` (the same region as the destination) so the privacy policy names PostHog and where it stores the logs.

### Usage statistics with PostHog (optional)

With the secret `POSTHOG_KEY` (a PostHog project token, `npx wrangler secret put POSTHOG_KEY`; region via the var `POSTHOG_HOST`, default `https://us.i.posthog.com`), the converter pages and the legal pages load `/_sb/init.js`. It loads posthog-js through `/_sb/*` on convert's own origin, so the CSP needs no new hosts. posthog-js runs cookieless, without session replay; autocapture only records clicks on buttons and links with text masked; every path that isn't a converter or legal page are reported as `/[private]`. Turn on cookieless tracking in the PostHog project settings.

The page sends `files_added` (counts by kind), `conversion_started`, `conversion_completed` and `conversion_failed` (kind, extension, target, cloud or browser, duration class). Audio turned into a cover video shows up there as the target `cover`. The Worker sends `image_converted`, `video_job_created`, `video_job_done`, `video_job_failed` and `$exception`, without IP or person profile. File names, sizes, contents and passes are never sent. The privacy policy gains a "Usage statistics" section (EN and DE).

## Development

```sh
cp .dev.vars.example .dev.vars   # Turnstile test secret
npm run dev                      # wrangler dev --remote (Images and Media need remote bindings)
npm run typecheck                # tsc for the Worker and for the scripts
npm run check                    # type check, syntax check of the browser scripts, tests
npm run build                    # wrangler dry run into dist/
```

## Privacy

convert has no accounts and sets no cookies. An analytics script only loads when you set `POSTHOG_KEY`.

Images and videos sent to Cloudflare are converted in a single request and never stored. Their names aren't sent. Files converted in the browser are never uploaded.

IP addresses are only used as a keyed hash that changes every day, for rate limits and quotas. Fonts, ffmpeg, libheif and the AVIF encoder are served by the Worker, so visitors never connect to Google Fonts, Fontshare or jsDelivr. Turnstile loads only when something is converted on Cloudflare.

The privacy policy and imprint live in `src/legal.ts`, in English and German, at `/privacy`, `/datenschutz`, `/imprint` and `/impressum`. The operator's name, address and contact come from the `LEGAL_*` variables in `wrangler.jsonc`, so set them for your own deployment and check that the text still matches what your copy does.

## Contributing

Issues and pull requests are welcome. Start with [CONTRIBUTING.md](CONTRIBUTING.md) and the [Code of Conduct](CODE_OF_CONDUCT.md).

## Security

Please don't report vulnerabilities in public issues. Use GitHub's private vulnerability reporting on this repository or email [safety@shiftbloom.studio](mailto:safety@shiftbloom.studio). [SECURITY.md](SECURITY.md) has the details.

## License

Copyright © 2026 shiftbloom studio and contributors.

convert is free software: you can redistribute it and/or modify it under the terms of the [MIT License](LICENSE).

The "Read the code" link points at this repository. If you fork the service, point it at your fork.

Third-party components keep their own licenses. ffmpeg.wasm (`@ffmpeg/core`, GPL-2.0-or-later including x264), libheif (`libheif-js`, LGPL-3.0, with libde265) and the AVIF encoder (`@jsquash/avif`, Apache-2.0, with libavif and libaom under BSD licenses) are fetched at runtime from jsDelivr, served by the Worker and are not part of this repository. The brand typefaces are served under their own licenses (ITF Free Font License, SIL OFL).
Brand assets are not covered by the MIT License. That includes the Bloom mark, the wordmark, the typefaces and `src/og.png` with its source `assets/og.html`, so please don't use them for forks.

---

convert is part of [shiftbloom studio](https://shiftbloom.studio), an open studio from Hamburg. All of our apps are open source at [github.com/shiftbloom-studio](https://github.com/shiftbloom-studio).
