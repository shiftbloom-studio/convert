// SPDX-License-Identifier: MIT
// Copyright (C) 2026 shiftbloom studio and contributors
// Which videos Cloudflare can convert while they pass through the Worker. Everything else is done in the browser.

const MB = 1024 * 1024;
export const MEDIA_BYTES = 100 * MB; // Media Transformations input limit
export const MEDIA_SECONDS = 60; // Media Transformations silently cuts video and audio output here
const FRAME_SECONDS = 600; // the longest input it opens at all

/** True when Media Transformations returns the whole video. ui.html has the same rule in cloudTakes. */
export function mediaTakes(v: { mp4: boolean; size: number; seconds: number; mode: "video" | "audio" | "frame" }) {
  if (!v.mp4 || !(v.size > 0 && v.size <= MEDIA_BYTES)) return false;
  // An unknown length counts as long, because the rest would be missing without a word.
  return v.seconds > 0 && v.seconds <= (v.mode === "frame" ? FRAME_SECONDS : MEDIA_SECONDS);
}
