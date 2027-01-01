// SPDX-License-Identifier: MIT
// Copyright (C) 2026 shiftbloom studio and contributors
// Where this copy of convert does its work. With CLOUD_CONVERSION "off" the Worker only serves the site
// and every file is converted in the visitor's browser. With any other value Cloudflare converts images and
// short MP4s as well, and the visitor can choose.

/** Text that reads the same in both modes, or one version for each. */
export type Copy = string | { cloud: string; browser: string };

export const cloudOn = (env: { CLOUD_CONVERSION?: string }) => String(env.CLOUD_CONVERSION ?? "").trim().toLowerCase() !== "off";
export const say = (c: Copy, cloud: boolean) => (typeof c === "string" ? c : cloud ? c.cloud : c.browser);

/** Keeps the <!--cloud-->…<!--/cloud--> blocks of a template or the <!--browser-->…<!--/browser--> ones, and drops the others. */
export const pick = (html: string, cloud: boolean) =>
  html.replace(/<!--(cloud|browser)-->([\s\S]*?)<!--\/\1-->/g, (_, mode: string, text: string) => ((mode === "cloud") === cloud ? text : ""));
