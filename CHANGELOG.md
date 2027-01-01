# Changelog

All notable changes to this project are listed here.

## Unreleased

### Changed
- `CLOUD_CONVERSION` set to `off` turns conversion on Cloudflare off: the Worker only serves the site, every file is converted in the browser, and pages, FAQ, privacy policy and `llms.txt` say so. Without it nothing changes.
- PNG, JPG and WebP in the browser are made by the browser itself and no longer load ffmpeg first. Colors of photos in Display P3 stay right.
- Files are no longer stored. Short MP4s are converted in a single request, like images, and the result goes straight back to the browser.
- Videos Cloudflare can't take that way (longer than a minute, over 100 MB or not an MP4) are converted in the browser on their own, also with "On Cloudflare" selected.
- Daily counters moved from D1 to a Durable Object and are deleted the next day.

### Removed
- Conversion through Cloudflare Stream, the Workflow, the R2 bucket, the D1 database and the hourly cleanup. The README says what to delete when you update.

### Added
- HEIC photos open and AVIF images are made in every browser, without Cloudflare.
- An animated GIF stays animated when it becomes a WebP in the browser.
- M4A from videos in the browser.
- Size limit for photos and videos ("Must be under"): JPG, WebP, PNG and MP4 are made to fit in the browser. A limit that can't be met is refused with a reason, and a file that already fits only loses its metadata.
- Conversions in the browser and videos on their way through Cloudflare can be stopped, and long videos say beforehand that they take a while.
- The page `/compress-to-size`.
- Several photos into one PDF, made in the browser, with pages in the order you choose and an optional size limit. The page `/jpg-to-pdf`.

### Fixed
- MP4 files longer than a minute came back cut to 60 seconds. The browser converts them now, in full length.
- "Remove audio" and "Max width" were ignored for longer videos.
- Videos with an odd width or height failed to convert to MP4 in the browser.
- Transparent areas turned black when an image was converted to JPG in the browser. They are white now.
- Images too large for AVIF come back from Cloudflare as WebP or JPG. The download now carries the right name and type, and the page says so.

## 1.1.0 - 2026-12-17

### Security
- Only same-origin blob URLs are handed to media elements.

### Added
- MP3 from video in both modes, and audio plus a cover image to MP4.
- Support for passes from stem that lift the per-connection allowance.
- Cookieless usage statistics and error tracking with PostHog.
- Masked request and job logs, and a PostHog privacy section that explains the log export.
- Structured data (WebPage, WebSite, breadcrumbs) and real dates in the sitemap.

### Changed
- Relicensed under the MIT License.
- The Worker is written in TypeScript.
- `robots.txt` allows AI training crawlers.
- Toolchain and dependencies updated to their latest versions; the build now targets ES2025.

### Fixed
- HEAD requests are answered like GET.
- Code quality findings from SonarQube resolved.
