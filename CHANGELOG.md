# Changelog

All notable changes to this project are listed here.

## Unreleased

### Added
- Size limit for photos and videos ("Must be under"): JPG, WebP, PNG and MP4 are made to fit in the browser. A limit that can't be met is refused with a reason, and a file that already fits only loses its metadata.
- Conversions in the browser can be stopped, and long videos say beforehand that they take a while.
- The page `/compress-to-size`.
- Several photos into one PDF, made in the browser, with pages in the order you choose and an optional size limit. The page `/jpg-to-pdf`.

### Fixed
- MP4 files longer than a minute came back cut to 60 seconds. They now go through Cloudflare Stream and keep their full length.
- "Remove audio" and "Max width" were ignored for videos converted by Stream. The page now offers to convert those in the browser.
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
