import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { legalPage } from "../src/legal.ts";
import { cloudOn, pick } from "../src/mode.ts";
import { site } from "../src/pages.ts";
import type { Env } from "../src/types.ts";

test("Cloudflare converts unless it is switched off", () => {
  for (const v of [undefined, "", "on"]) assert.equal(cloudOn({ CLOUD_CONVERSION: v }), true);
  for (const v of ["off", " OFF "]) assert.equal(cloudOn({ CLOUD_CONVERSION: v }), false);
});

test("a browser-only copy never says that Cloudflare converts a file", () => {
  const html = pick(readFileSync("src/ui.html", "utf8"), false), shown = html.slice(html.indexOf("<main>"), html.indexOf("<script>", html.indexOf("<main>")));
  assert.doesNotMatch(shown, /cloudflare|passes|id="ts"|stored/i);
  assert.doesNotMatch(JSON.stringify(site(false)), /cloudflare|turnstile|20 MB per|stored anywhere|"where":"cloud"/i);
  const env = { CLOUD_CONVERSION: "off", PASS_ISSUER: "https://stem.example.com", POSTHOG_KEY: "phc_test", POSTHOG_LOGS: "eu" } as Env;
  for (const slug of ["privacy", "datenschutz"]) assert.doesNotMatch(legalPage(slug, env, "https://convert.example.com"), /turnstile|cloudflare images|media transformations|stem\.example|converting on|umwandeln bei/i);
});

test("a copy with Cloudflare keeps both ways", () => {
  const html = pick(readFileSync("src/ui.html", "utf8"), true);
  assert.match(html, /name="mode" value="cloud"/);
  assert.match(html, /src="\/passes\.js"/);
  assert.doesNotMatch(html, /<!--\/?(cloud|browser)-->/);
  assert.match(legalPage("privacy", { PASS_ISSUER: "" } as Env, "https://convert.example.com"), /Bot check[\s\S]*Converting on Cloudflare/);
});
