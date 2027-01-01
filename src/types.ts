// SPDX-License-Identifier: MIT
// Copyright (C) 2026 shiftbloom studio and contributors
// Bindings, variables and secrets of the Worker (see wrangler.jsonc).

import type { PostHogEnv } from "./posthog.ts";
import type { Usage } from "./usage.ts";

export interface Env extends PostHogEnv {
  IMAGES: ImagesBinding;
  MEDIA: MediaBinding;
  /** Daily counters, one object (src/usage.ts). */
  USAGE: DurableObjectNamespace<Usage>;
  SPENT: DurableObjectNamespace;
  /** Optional service binding to a stem Worker on the same account. */
  STEM?: Fetcher;
  IMG_LIMIT: RateLimit;
  JOB_LIMIT: RateLimit;

  /** "off": the Worker only serves the site and every file is converted in the browser (src/mode.ts). */
  CLOUD_CONVERSION?: string;
  TURNSTILE_SITEKEY: string;
  TURNSTILE_SECRET: string;
  IMAGE_DAILY_PER_IP: string;
  IMAGE_DAILY_GLOBAL: string;
  JOB_DAILY_PER_IP: string;
  JOB_DAILY_GLOBAL: string;
  PASS_ISSUER: string;
  LEGAL_NAME: string;
  LEGAL_BUSINESS: string;
  LEGAL_STREET: string;
  LEGAL_CITY: string;
  LEGAL_COUNTRY: string;
  LEGAL_EMAIL: string;
  /** "eu" or "us" when the Worker's logs are exported to PostHog (see README). */
  POSTHOG_LOGS?: string;
  LEGAL_PHONE: string;
  LEGAL_VAT_ID: string;
  LEGAL_AUTHORITY: string;
}

/** The example file card at the top of a page. */
export type Example = { name: string; to: string; a: string; b: string; where: "cloud" | "local" };

/** The start page. */
export type Home = { slug: string; title: string; desc: string; h1: string; lead: string; example: Example };

/** A format landing page: the start page plus a preset target and its own article. */
export type Page = Home & {
  link: string;
  preset: { kind: "image" | "video" | "audio"; target: string; mode: "cloud" | "local"; limitMB?: number };
  h2: string;
  body: string[];
};
