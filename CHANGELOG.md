# Changelog

All notable changes to this project are listed here.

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
