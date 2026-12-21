// SPDX-License-Identifier: MIT
// Copyright (C) 2026 shiftbloom studio and contributors
// Which Cloudflare product converts a video.

import type { Job } from "./types.ts";

const MB = 1024 * 1024;
export const MEDIA_BYTES = 100 * MB; // Media Transformations input limit
export const MEDIA_SECONDS = 60; // Media Transformations silently cuts video and audio output here
export const STREAM_BYTES = 200 * MB; // Stream basic direct upload limit

type Choice = { engine: Job["engine"] } | { error: "frame" | "size" | "options" };

export function pickEngine(v: { mp4: boolean; size: number; seconds: number; mode: "video" | "audio" | "frame"; width: number; mute: boolean }): Choice {
  const fits = v.mp4 && v.size <= MEDIA_BYTES;
  if (v.mode === "frame") return fits ? { engine: "media" } : { error: "frame" };
  // An unknown length counts as long: Stream returns the whole video either way.
  if (fits && v.seconds > 0 && v.seconds <= MEDIA_SECONDS) return { engine: "media" };
  if (v.size > STREAM_BYTES) return { error: "size" };
  // Stream can neither resize a download nor drop its sound.
  if (v.mode === "video" && (v.width > 0 || v.mute)) return { error: "options" };
  return { engine: "stream" };
}
