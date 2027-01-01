// SPDX-License-Identifier: MIT
// Copyright (C) 2026 shiftbloom studio and contributors
import HTML from "./ui.html";
import { faviconSvg } from "./bloom.ts";
import FFWORKER from "./ffworker.js.txt";
import OG from "./og.png";
import IMGWORKER from "./imgworker.js.txt";
import { cloudOn, pick } from "./mode.ts";
import { REPO, UPDATED, site } from "./pages.ts";
import { LEGAL, legalPage } from "./legal.ts";
import { requestLine } from "./accesslog.ts";
import { phCapture, phException, phProxy, phScriptTag } from "./posthog.ts";
import PASSES_JS from "./passes.client.js";
import { spendPass, unspendPass, passConfig, passIssuer, SpentPasses } from "./passes.ts";
import { MEDIA_BYTES, mediaTakes } from "./engine.ts";
import { Usage, dayOf } from "./usage.ts";
import type { Env, Home, Page } from "./types.ts";

export { SpentPasses, Usage };

const MB = 1024 * 1024;
const IMAGE_BYTES = 20 * MB; // Images binding input limit
const IMAGE_PIXELS = 50e6; // decompression bombs: refuse anything larger before decoding it
const IMAGE_SIDE = 12000;
const SESSION_TTL = 20 * 60;
const TICKET_TTL = 10 * 60;
const CHUNK = 256 * 1024; // how much of a video is read at a time
const HELD_BYTES = 32 * MB; // the most of a result that waits in memory. The page sends three videos at once, and they can share one Worker's 128 MB.
const IMAGE_FORMATS: Record<string, ImageOutputOptions["format"]> = { png: "image/png", jpeg: "image/jpeg", webp: "image/webp", avif: "image/avif" };
type VideoTarget = { mode: "video" | "audio" | "frame"; ext: string; type: string };
const VIDEO_TARGETS: Record<string, VideoTarget> = {
  mp4: { mode: "video", ext: "mp4", type: "video/mp4" },
  m4a: { mode: "audio", ext: "m4a", type: "audio/mp4" },
  jpg: { mode: "frame", ext: "jpg", type: "image/jpeg" },
  png: { mode: "frame", ext: "png", type: "image/png" },
};

const json = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json", ...headers } });
// The raw cause goes to the Worker logs only, never to the browser.
const err = (message: string, status = 400, cause?: unknown) => {
  if (cause !== undefined) console.error(message, cause);
  return json({ error: message }, status);
};
const now = () => Date.now();
const QUOTA_MSG = "Cloudflare is done for today on this connection. Your browser can still convert files, or come back tomorrow.";
const today = () => new Date().toISOString().slice(0, 10);
const PASS_MSG = "That pass didn't work. It may be used up or expired.";

// A pass from stem stands in for this connection's daily allowance (see passes.ts). The global
// daily caps still apply to everyone. Returns null when it's fine to go on, or an error response.
async function takeDaily(req: Request, env: Env, url: URL, kind: string, perIp: number, global: number, ip: string) {
  const pass = await spendPass(req, env, url);
  if (pass && !pass.ok) return json({ error: PASS_MSG, code: "pass", reason: pass.reason }, 401);
  if (!pass && !(await takeQuota(env, kind + ":" + ip, perIp))) return json({ error: QUOTA_MSG, code: "quota" }, 429);
  if (!(await takeQuota(env, kind + ":global", global))) {
    if (pass) await unspendPass(env, pass); // the pass bought nothing, so it stays usable
    return json({ error: QUOTA_MSG, code: "quota", scope: "global" }, 429);
  }
  return null;
}

const enc = (v: string) => new TextEncoder().encode(v);
const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
const clientIp = (req: Request) => req.headers.get("cf-connecting-ip") || "unknown";

// HMAC keys are derived from the Turnstile secret, so a hashed IP can't be reversed by
// hashing every address without it. One key per purpose.
const hmacKeys = new Map<string, Promise<CryptoKey>>();
async function hmac(env: Env, label: string, msg: string) {
  const id = label + ":" + (env.TURNSTILE_SECRET || "dev");
  if (!hmacKeys.has(id))
    hmacKeys.set(id, crypto.subtle.digest("SHA-256", enc(id)).then((raw) => crypto.subtle.importKey("raw", raw, { name: "HMAC", hash: "SHA-256" }, false, ["sign"])));
  return hex(await crypto.subtle.sign("HMAC", (await hmacKeys.get(id))!, enc(msg)));
}

// Daily keyed hash of the connection: used for rate limits and quotas instead of the IP.
async function ipHash(req: Request, env: Env) {
  return (await hmac(env, "ip", clientIp(req) + ":" + today())).slice(0, 24);
}

// Browsers send Origin on every POST and PUT made by fetch or XHR. Anything else is a script.
function sameOrigin(req: Request, url: URL) {
  const o = req.headers.get("origin");
  if (o) return o === url.origin;
  return req.headers.get("sec-fetch-site") === "same-origin";
}

// Short-lived key for /api/image after one Turnstile check, bound to the connection.
async function sessionToken(env: Env, req: Request, exp: number) {
  return exp + "." + (await hmac(env, "session", clientIp(req) + ":" + exp)).slice(0, 32);
}
const sameText = (a: string, b: string) => {
  const x = enc(a), y = enc(b);
  return x.byteLength === y.byteLength && crypto.subtle.timingSafeEqual(x, y);
};
async function checkSession(req: Request, env: Env) {
  const t = req.headers.get("x-convert-session") || "";
  const exp = +t.split(".")[0];
  const nowS = now() / 1000;
  if (!(exp > nowS && exp <= nowS + SESSION_TTL + 60)) return false;
  return sameText(await sessionToken(env, req, exp), t);
}

// A ticket lets one checked video through /api/video. The browser carries it, so nothing about the
// job is kept here. It is signed, bound to the connection and good for one upload.
type Ticket = { id: string; exp: number; size: number; target: string; width?: number; mute?: boolean; time?: string };
const signTicket = async (env: Env, req: Request, body: string) => (await hmac(env, "ticket", clientIp(req) + ":" + body)).slice(0, 32);
async function sealTicket(env: Env, req: Request, t: Ticket) {
  const body = btoa(JSON.stringify(t));
  return body + "." + (await signTicket(env, req, body));
}
async function openTicket(req: Request, env: Env): Promise<Ticket | null> {
  const [body, sig] = (req.headers.get("x-convert-ticket") || "").split(".");
  if (!body || !sig || !sameText(await signTicket(env, req, body), sig)) return null;
  const t = JSON.parse(atob(body)) as Ticket;
  return t.exp > now() / 1000 ? t : null;
}

// Daily quota counter (src/usage.ts). Returns false when over limit.
const usage = (env: Env) => env.USAGE.get(env.USAGE.idFromName("usage"));
const takeQuota = async (env: Env, subject: string, limit: number) => (await usage(env).add(subject)) <= limit;

async function verifyTurnstile(env: Env, token: unknown, req: Request, url: URL) {
  if (typeof token !== "string" || !token || token.length > 2048) return false;
  const body = new FormData();
  body.append("secret", env.TURNSTILE_SECRET);
  body.append("response", token);
  body.append("remoteip", req.headers.get("cf-connecting-ip") || "");
  const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body });
  const out: { success?: boolean; hostname?: string; action?: string } = await r.json<{ success?: boolean; hostname?: string; action?: string }>().catch(() => ({}));
  if (!out.success) return false;
  // Test keys answer for any host and action; real widgets must match this site.
  if (/^\dx0000/.test(env.TURNSTILE_SITEKEY || "")) return true;
  return out.hostname === url.hostname && out.action === "convert";
}

// Magic bytes of the image formats Cloudflare Images reads. SVG and anything else is refused.
const at = (b: Uint8Array, off: number, str: string) => [...str].every((c, i) => b[off + i] === c.charCodeAt(0));
const brand = (b: Uint8Array) => (at(b, 4, "ftyp") ? String.fromCharCode(...b.subarray(8, 12)) : null);
function sniffImage(b: Uint8Array) {
  if (b.length < 12) return null;
  if (at(b, 0, "\x89PNG\r\n\x1a\n")) return "png";
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpeg";
  if (at(b, 0, "GIF87a") || at(b, 0, "GIF89a")) return "gif";
  if (at(b, 0, "RIFF") && at(b, 8, "WEBP")) return "webp";
  const br = brand(b);
  if (/^(avif|avis)$/.test(br!)) return "avif";
  if (/^(heic|heix|hevc|hevx|heim|heis|mif1|msf1)$/.test(br!)) return "heic";
  return null;
}
// An MP4 starts with an ftyp box whose brand isn't one of the still-image brands.
const isMp4Head = (b: Uint8Array) => { const br = brand(b); return !!br && !/^(avif|avis|heic|heix|hevc|hevx|heim|heis|mif1|msf1)$/.test(br); };

async function readLimited(body: ReadableStream<Uint8Array> | null, max: number) {
  if (!body) return new Uint8Array(0);
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    n += value.byteLength;
    if (n > max) { await reader.cancel().catch(() => {}); return null; }
    chunks.push(value);
  }
  const out = new Uint8Array(n);
  let off = 0;
  for (const c of chunks) { out.set(c, off); off += c.byteLength; }
  return out;
}

// Results are only ever downloads: never rendered, sniffed or framed by the browser.
const FILE_HEADERS = { "x-content-type-options": "nosniff", "content-security-policy": "sandbox; default-src 'none'", "cache-control": "private, no-store", "cross-origin-resource-policy": "same-origin" };

// ---------------------------------------------------------------- HTTP
async function createSession(req: Request, env: Env, url: URL) {
  if (!sameOrigin(req, url)) return err("This only works from the convert page.", 403);
  const ip = await ipHash(req, env);
  const { success } = await env.IMG_LIMIT.limit({ key: "s:" + ip });
  if (!success) return err("Too many requests. Wait a minute and try again.", 429);
  const body = await req.json<{ turnstile?: unknown }>().catch(() => ({}) as { turnstile?: unknown });
  if (!(await verifyTurnstile(env, body.turnstile, req, url))) return err("The bot check failed. Reload the page and try again.", 403);
  const expires = Math.floor(now() / 1000) + SESSION_TTL;
  return json({ token: await sessionToken(env, req, expires), expires }, 200, { "cache-control": "no-store" });
}

async function handleImage(req: Request, env: Env, url: URL, ctx: ExecutionContext) {
  if (!sameOrigin(req, url)) return err("This only works from the convert page.", 403);
  const ip = await ipHash(req, env);
  const { success } = await env.IMG_LIMIT.limit({ key: ip });
  if (!success) return err("Too many requests. Wait a minute and try again.", 429);
  if (!(await checkSession(req, env))) return json({ error: "The bot check expired. Try again.", code: "session" }, 401);
  const format = url.searchParams.get("format")!;
  if (!IMAGE_FORMATS[format]) return err("Unknown target format.");
  const size = +req.headers.get("content-length")! || 0;
  if (!size || size > IMAGE_BYTES) return err(`This image is ${(size / MB).toFixed(1)} MB. Cloudflare takes up to 20 MB.`, 413);
  const bytes = await readLimited(req.body, IMAGE_BYTES);
  if (!bytes) return err("This image is over 20 MB. Cloudflare takes up to 20 MB.", 413);
  if (!sniffImage(bytes)) return err("This doesn't look like an image convert can read. Try PNG, JPG, WebP, GIF, AVIF or HEIC.", 415);
  const daily = await takeDaily(req, env, url, "img", +env.IMAGE_DAILY_PER_IP, +env.IMAGE_DAILY_GLOBAL, ip);
  if (daily) return daily;

  const quality = Math.min(100, Math.max(1, +url.searchParams.get("quality")! || 85));
  const width = +url.searchParams.get("width")! || 0;
  const stream = () => new Response(bytes).body!;
  // SVG answers without dimensions; the checks below refuse it.
  let info: { width: number; height: number };
  try {
    info = (await env.IMAGES.info(stream())) as { width: number; height: number };
  } catch (e) {
    return err("This image is damaged or not really an image.", 415, e);
  }
  if (!(info.width > 0 && info.height > 0)) return err("This image is damaged or not really an image.", 415);
  if (info.width * info.height > IMAGE_PIXELS || info.width > IMAGE_SIDE || info.height > IMAGE_SIDE)
    return err(`This image is ${info.width} × ${info.height} pixels. Cloudflare takes up to 50 megapixels and 12,000 pixels per side.`, 413);
  try {
    let t = env.IMAGES.input(stream());
    if (width > 0) t = t.transform({ width: Math.min(width, IMAGE_SIDE), fit: "scale-down" });
    const out = await t.output({ format: IMAGE_FORMATS[format], quality, anim: format === "webp" ? undefined : false });
    void phCapture(env, ctx, "image_converted", { format, resized: width > 0 });
    const headers = (f: string) => ({ ...FILE_HEADERS, "content-type": IMAGE_FORMATS[f], "content-disposition": `attachment; filename="image.${f === "jpeg" ? "jpg" : f}"` });
    if (format !== "avif") return out.response({ headers: headers(format) });
    // Images falls back to WebP or JPEG when a picture is too large to encode as AVIF, so name what came back.
    const file = await out.response().arrayBuffer();
    const got = sniffImage(new Uint8Array(file));
    return new Response(file, { headers: headers(got && IMAGE_FORMATS[got] ? got : format) });
  } catch (e) {
    return err("Something went wrong. Try again in a moment.", 422, e);
  }
}

type VideoRequest = { size?: number; type?: string; target?: string; duration?: unknown; width?: unknown; mute?: unknown; time?: string; turnstile?: unknown };
const VIDEO_MSG = "Cloudflare only takes MP4s of up to a minute and 100 MB. Your browser can convert any video.";

// Everything is checked before the browser uploads a byte: the bot check, the limits and the allowance.
async function createVideo(req: Request, env: Env, url: URL, ctx: ExecutionContext) {
  if (!sameOrigin(req, url)) return err("This only works from the convert page.", 403);
  const ip = await ipHash(req, env);
  const { success } = await env.JOB_LIMIT.limit({ key: ip });
  if (!success) return err("Too many requests. Wait a minute and try again.", 429);
  const { size = 0, type, target = "", duration, width, mute, time, turnstile } = await req.json<VideoRequest>().catch(() => ({}) as VideoRequest);
  if (!Object.hasOwn(VIDEO_TARGETS, target)) return err("Unknown target format.");
  if (!mediaTakes({ mp4: type === "video/mp4", size, seconds: Number(duration) || 0 })) return err(VIDEO_MSG, 413);
  if (!(await verifyTurnstile(env, turnstile, req, url))) return err("The bot check failed. Reload the page and try again.", 403);
  const daily = await takeDaily(req, env, url, "job", +env.JOB_DAILY_PER_IP, +env.JOB_DAILY_GLOBAL, ip);
  if (daily) return daily;
  void phCapture(env, ctx, "video_job_created", { engine: "media", target });
  const ticket = await sealTicket(env, req, {
    id: crypto.randomUUID(),
    exp: Math.floor(now() / 1000) + TICKET_TTL,
    size,
    target,
    width: Math.min(Math.round(+(width as number)) || 0, 2000) || undefined,
    mute: !!mute || undefined,
    time: /^\d+(\.\d+)?s$/.test(time || "") ? time : undefined,
  });
  return json({ ticket }, 200, { "cache-control": "no-store" });
}

/** Keeps what arrives of the result in memory until the upload has ended, then passes the rest straight on. */
async function afterUpload(media: ReadableStream<Uint8Array>, uploaded: Promise<void>, stop: () => void, ctx: ExecutionContext) {
  const reader = media.getReader(), held: Uint8Array[] = [];
  let bytes = 0, over = false, last = reader.read();
  const ended = uploaded.then(() => { over = true; });
  for (;; last = reader.read()) {
    // The race carries no data, because ended keeps every value alive that raced with it.
    await Promise.race([ended, last.then(() => {})]);
    if (over) break;
    const r = await last;
    if (r.done) {
      stop();
      await ended;
      break;
    }
    held.push(r.value.slice()); // a copy, because a small piece keeps a 4 KB buffer alive
    if ((bytes += r.value.byteLength) > HELD_BYTES) {
      void reader.cancel().catch(() => {});
      throw new Error("The result outgrew the memory before the upload had ended");
    }
  }
  if (!held.length) await last; // a failure right after the upload still gets a proper answer
  const { readable, writable } = new IdentityTransformStream();
  ctx.waitUntil((async () => {
    const w = writable.getWriter();
    try {
      while (held.length) await w.write(held.shift()!);
      const { done, value } = await last;
      if (done) return await w.close();
      await w.write(value);
    } catch (e) {
      return void (await Promise.allSettled([w.abort(e), reader.cancel(e)]));
    }
    w.releaseLock();
    reader.releaseLock();
    await media.pipeTo(writable);
  })().catch((e) => console.error("video result broke off", e)));
  return readable;
}

// The upload streams through Media Transformations and the result streams back in the same request.
// Neither is written anywhere.
async function handleVideo(req: Request, env: Env, url: URL, ctx: ExecutionContext) {
  if (!sameOrigin(req, url)) return err("This only works from the convert page.", 403);
  const t = await openTicket(req, env);
  if (!t) return err("The upload took too long to start. Try again.", 401);
  const size = +req.headers.get("content-length")! || 0;
  if (!req.body || size !== t.size || size > MEDIA_BYTES) return err("This isn't the file that was checked. Try again.", 413);
  if ((await usage(env).add("ticket:" + t.id, dayOf(t.exp * 1000))) > 1) return err("This upload was already used. Try again.", 409);
  const target = VIDEO_TARGETS[t.target];

  const reader = req.body.getReader({ mode: "byob" });
  const next = async () => (await reader.readAtLeast(CHUNK, new Uint8Array(CHUNK))).value;
  // Check the first bytes before Cloudflare sees the video, then stream it through.
  const first = await next();
  if (!first?.length || !isMp4Head(first)) {
    while ((await next())?.length);
    return err("This file isn't an MP4. Pick an in-browser format, or rename it to what it really is.", 415);
  }
  // Browsers read the answer only once their upload has ended. So the upload is always read to its end,
  // also when Media Transformations needs no more of it, and the answer waits for that.
  const { readable, writable } = new FixedLengthStream(size);
  let wanted = true, stop!: () => void;
  const stopped = new Promise<void>((done) => (stop = () => { wanted = false; done(); }));
  const uploaded = (async () => {
    const w = writable.getWriter();
    try {
      for (let chunk: Uint8Array | undefined = first; chunk?.length; chunk = await next()) if (wanted) await Promise.race([w.write(chunk).catch(stop), stopped]);
      if (wanted) await Promise.race([w.close().catch(stop), stopped]);
    } catch (e) {
      w.abort(e).catch(() => {}); // the browser hung up
      throw e;
    }
  })();
  uploaded.catch((e) => console.error("video upload broke off", e));

  try {
    let v: MediaTransformer | MediaTransformationGenerator = env.MEDIA.input(readable);
    if (t.width) v = (v as MediaTransformer).transform({ width: Math.max(10, t.width), fit: "scale-down" });
    const out: MediaTransformationOutputOptions = { mode: target.mode };
    if (target.mode === "frame") {
      out.format = target.ext as MediaTransformationOutputOptions["format"];
      out.time = (t.time || "0s") as MediaTransformationOutputOptions["time"];
    }
    if (target.mode === "video" && t.mute) out.audio = false;
    const result = await afterUpload(await v.output(out).media(), uploaded, stop, ctx);
    void phCapture(env, ctx, "video_job_done", { engine: "media", target: t.target });
    return new Response(result, { headers: { ...FILE_HEADERS, "content-type": target.type, "content-disposition": `attachment; filename="video.${target.ext}"` } });
  } catch (e) {
    stop();
    await uploaded.catch(() => {});
    void phCapture(env, ctx, "video_job_failed", { engine: "media", reason: "error" });
    void phException(env, ctx, e, { where: "video", engine: "media" });
    return err("Cloudflare couldn't convert this video. Your browser may still manage it.", 422, e);
  }
}

const csp = (env: Env) => [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' ${cloudOn(env) ? "https://challenges.cloudflare.com " : ""}blob:`,
  "worker-src 'self' blob:",
  // The pass issuer (stem), when passes are on: the page fetches passes from it.
  `connect-src 'self'${cloudOn(env) && passIssuer(env) ? " " + passIssuer(env) : ""} blob: data:`,
  "img-src 'self' blob: data:",
  "media-src 'self' blob:",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self'",
  cloudOn(env) ? "frame-src https://challenges.cloudflare.com" : "frame-src 'none'",
  "frame-ancestors 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");

// The programs that convert in the browser: ffmpeg, libheif for HEIC and libaom for AVIF. Fetched once from npm's
// CDN and served from here, so visitors never connect to a third party. Pinned versions; the cache keeps them at the edge.
const VENDOR: Record<string, string> = {
  "ffmpeg-core.js": "@ffmpeg/core@0.12.10/dist/umd/ffmpeg-core.js",
  "ffmpeg-core.wasm": "@ffmpeg/core@0.12.10/dist/umd/ffmpeg-core.wasm",
  "libheif.mjs": "libheif-js@1.23.7/libheif-wasm/libheif-bundle.mjs",
  "avif_enc.js": "@jsquash/avif@2.1.1/codec/enc/avif_enc.js",
  "avif_enc.wasm": "@jsquash/avif@2.1.1/codec/enc/avif_enc.wasm",
};
async function vendor(file: string) {
  const r = await fetch("https://cdn.jsdelivr.net/npm/" + VENDOR[file], { cf: { cacheEverything: true, cacheTtl: 31536000 } });
  if (!r.ok) return err("Not found", 404);
  return new Response(r.body, {
    headers: {
      "content-type": file.endsWith(".wasm") ? "application/wasm" : "text/javascript; charset=utf-8",
      "cache-control": "public, max-age=31536000, immutable",
      "x-content-type-options": "nosniff",
    },
  });
}

// Favicon: the solid bloom from shiftbloom.studio (brand spec: < 32px uses the solid variant).
const FAVICON = faviconSvg();

// Brand fonts (Clash Display, General Sans, JetBrains Mono) are proxied through this
// Worker, so visitors never connect to Fontshare or Google directly.
const FONT_CSS = [
  // Fontshare returns only the first family per request, so one URL per family.
  "https://api.fontshare.com/v2/css?f[]=clash-display@400,600&display=swap",
  "https://api.fontshare.com/v2/css?f[]=general-sans@400,500&display=swap",
  "https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500&display=swap",
];
const FONT_HOSTS: Record<string, string> = { fs: "https://cdn.fontshare.com/", gs: "https://fonts.gstatic.com/" };
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";

async function fontCss(ctx: ExecutionContext) {
  const cache = caches.default;
  const key = new Request("https://convert.internal/fonts.css?v=3");
  let res = await cache.match(key);
  if (res) return res;
  const parts = await Promise.all(FONT_CSS.map((u) => fetch(u, { headers: { "user-agent": UA } }).then((r) => (r.ok ? r.text() : ""))));
  const css = parts.join("\n").replace(/url\((['"]?)(?:https?:)?\/\/(cdn\.fontshare\.com|fonts\.gstatic\.com)\/([^'")]+)\1\)/g,
    (_, q: string, host: string, path: string) => `url(/fonts/${host.startsWith("cdn") ? "fs" : "gs"}/${path})`);
  res = new Response(css, { headers: { "content-type": "text/css; charset=utf-8", "cache-control": "public, max-age=86400" } });
  if (css.length > 100) ctx.waitUntil(cache.put(key, res.clone()));
  return res;
}

async function fontFile(kind: string, path: string) {
  const base = FONT_HOSTS[kind];
  if (!base || path.includes("..")) return err("Not found", 404);
  const r = await fetch(base + path, { headers: { "user-agent": UA }, cf: { cacheEverything: true, cacheTtl: 2592000 } });
  if (!r.ok) return err("Not found", 404);
  return new Response(r.body, { headers: { "content-type": r.headers.get("content-type") || "font/woff2", "cache-control": "public, max-age=31536000, immutable", "access-control-allow-origin": "*" } });
}

// ---------------------------------------------------------------- Pages
const esc = (v: unknown) => String(v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" } as Record<string, string>)[c]);
const ldJson = (v: unknown) => JSON.stringify(v).replace(/</g, "\\u003c");
const CLOUD_SITE = site(true), BROWSER_SITE = site(false);
const siteOf = (env: Env) => (cloudOn(env) ? CLOUD_SITE : BROWSER_SITE);
const PAGES = CLOUD_SITE.pages; // for what both modes share: addresses and names
/** Paths reported to PostHog as they are: the converter pages and the legal pages. Anything else becomes /[private]. */
const PH_KEEP = new RegExp(`^/(${[...PAGES.map((p) => p.slug), ...Object.keys(LEGAL)].map((s) => s.replace(/[^a-z0-9-]/gi, "")).join("|")})?$`);
const fill = (tpl: string, map: Record<string, string>) => tpl.replace(/__([A-Z0-9]+)__/g, (m, k) => (k in map ? map[k] : m));
const updated = (slug: string) => UPDATED[slug] ?? UPDATED[""];
const faqText = (a: string, env: Env) => a.replace("__IMG_DAY__", env.IMAGE_DAILY_PER_IP).replace("__JOB_DAY__", env.JOB_DAILY_PER_IP);

function app(origin: string, home: Home) {
  return {
    "@type": "WebApplication",
    "@id": origin + "/#app",
    name: "convert.",
    url: origin + "/",
    description: home.desc,
    applicationCategory: "MultimediaApplication",
    operatingSystem: "Web",
    inLanguage: "en",
    isAccessibleForFree: true,
    offers: { "@type": "Offer", price: "0", priceCurrency: "EUR" },
    featureList: PAGES.map((p) => p.link).concat(["Still frames from video", "Remove audio from video"]),
    license: "https://opensource.org/licenses/MIT",
    sameAs: [REPO],
    publisher: { "@type": "Organization", "@id": "https://shiftbloom.studio/#org", name: "shiftbloom studio", url: "https://shiftbloom.studio" },
  };
}

function renderPage(page: Page | null, env: Env, origin: string) {
  const cloud = cloudOn(env), { home, faq: questions } = siteOf(env);
  const p: Home = page || home;
  const url = origin + "/" + p.slug;
  const graph: object[] = [
    app(origin, home),
    { "@type": "WebSite", "@id": origin + "/#site", name: "convert.", url: origin + "/", inLanguage: "en", publisher: { "@id": "https://shiftbloom.studio/#org" } },
    {
      "@type": "WebPage",
      "@id": url + "#page",
      url,
      name: p.title,
      description: p.desc,
      inLanguage: "en",
      isPartOf: { "@id": origin + "/#site" },
      about: { "@id": origin + "/#app" },
      primaryImageOfPage: { "@type": "ImageObject", url: origin + "/og.png", width: 1200, height: 630 },
      dateModified: updated(p.slug),
      ...(page && { breadcrumb: { "@id": url + "#breadcrumb" } }),
    },
  ];
  if (page) {
    graph.push({
      "@type": "BreadcrumbList",
      "@id": url + "#breadcrumb",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "convert.", item: origin + "/" },
        { "@type": "ListItem", position: 2, name: page.link, item: url },
      ],
    });
    graph.push({
      "@type": "HowTo",
      name: p.h1.replace(/\.$/, ""),
      description: p.desc,
      totalTime: "PT1M",
      step: [
        { "@type": "HowToStep", name: "Add the file", text: "Drop the file on the page or pick it from a folder." },
        { "@type": "HowToStep", name: "Check the format", text: `The target is already set to ${p.example.to.toUpperCase()}. Change it${cloud ? " or switch between Cloudflare and your browser" : ""} if you like.` },
        { "@type": "HowToStep", name: "Convert and download", text: "Press Convert, wait for the progress line to fill and download the result." },
      ],
    });
  }
  // Every page shows the FAQ block, so every page describes it.
  graph.push({
    "@type": "FAQPage",
    "@id": url + "#faq",
    mainEntity: questions.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: faqText(a, env) } })),
  });
  const ex = p.example;
  const example = `<div class="sample" aria-hidden="true"><div class="row"><div class="thumb">${esc(ex.name.split(".").pop()!.slice(0, 4))}</div><div style="min-width:0">
      <div class="name">${esc(ex.name)} <span>→</span> .${esc(ex.to)}</div>
      <div class="meta"><span class="num">${esc(ex.a)} → ${esc(ex.b)}</span><span class="tag ${ex.where}">${ex.where === "cloud" ? "cloudflare" : "browser"}</span></div>
      <div class="track"><div class="fill"></div><div class="dot"></div></div></div></div></div>`;
  const article = page
    ? `<section class="article"><h2>${esc((p as Page).h2)}</h2>${(p as Page).body.map((t) => `<p>${esc(t)}</p>`).join("")}</section>`
    : "";
  const faq = questions.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(faqText(a, env))}</p></details>`).join("");
  const links = PAGES.map((x) => `<a href="/${x.slug}"${page && x.slug === page.slug ? ' aria-current="page"' : ""}>${esc(x.link)}</a>`).join("");
  return fill(pick(HTML, cloud), {
    TITLE: esc(p.title),
    DESC: esc(p.desc),
    CANONICAL: esc(url),
    OGIMG: esc(origin + "/og.png"),
    JSONLD: ldJson({ "@context": "https://schema.org", "@graph": graph }),
    H1: esc(p.h1),
    LEAD: esc(p.lead),
    EXAMPLE: example,
    ARTICLE: article,
    FAQ: faq,
    LINKS: links,
    PRESET: ldJson(page ? page.preset : null),
    CLOUD: String(cloud),
    SITEKEY: cloud ? esc(env.TURNSTILE_SITEKEY) : "",
    POSTHOG: phScriptTag(env),
  });
}

const NOT_FOUND = (origin: string) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Not found · convert.</title><meta name="robots" content="noindex"><link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="stylesheet" href="/fonts.css">
<style>body{margin:0;font:16px/1.65 "General Sans",system-ui,sans-serif;color:#1A1216;background:#F6F1EE;display:grid;place-items:center;min-height:100vh;padding:24px;box-sizing:border-box}
main{max-width:560px}h1{font:600 clamp(32px,6vw,52px)/1.05 "Clash Display",system-ui,sans-serif;letter-spacing:-.03em;margin:18px 0 20px}h1 span{color:#FF2E52}
img{width:40px;height:40px}nav{display:flex;flex-wrap:wrap;gap:10px;margin-top:26px}
a{font:500 13px/1 "JetBrains Mono",ui-monospace,monospace;color:#1A1216;padding:10px 14px;border-radius:999px;box-shadow:inset 0 0 0 1px #E2D8D5;text-decoration:none}
a:hover{box-shadow:inset 0 0 0 1px #C81040;color:#C81040}a.home{background:#FF2E52;color:#fff;box-shadow:none;font:600 15px/1 "General Sans",system-ui,sans-serif;padding:12px 22px}a.home:hover{background:#C81040;color:#fff}</style></head>
<body><main><img src="/favicon.svg" alt=""><h1>There's no page here<span>.</span></h1>
<a class="home" href="/">Back to convert</a>
<nav aria-label="Common conversions">${PAGES.map((p) => `<a href="/${p.slug}">${esc(p.link)}</a>`).join("")}</nav></main></body></html>`;

function sitemap(origin: string) {
  const urls = [CLOUD_SITE.home, ...PAGES]
    .map((p) => `<url><loc>${origin}/${p.slug}</loc><lastmod>${updated(p.slug)}</lastmod></url>`).join("");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>\n`;
}

// Search engines, AI answer engines and AI training crawlers are all welcome.
const robots = (origin: string) =>
  "User-agent: *\nContent-Signal: search=yes, ai-input=yes, ai-train=yes\nAllow: /\nDisallow: /api/\n\n" +
  `Sitemap: ${origin}/sitemap.xml\n`;

const llms = (origin: string, env: Env) => {
  const cloud = cloudOn(env);
  return `# convert.

> A free, open source file converter. ${cloud
    ? "Images and short MP4 videos are converted on Cloudflare (Images, Media Transformations) and sent straight back, nothing is stored. Longer videos, WebM, GIF and audio are converted by ffmpeg.wasm inside the visitor's browser and never uploaded."
    : "Images, video and audio are converted inside the visitor's browser, with ffmpeg.wasm for video and audio. Files are never uploaded."}

- No account, no cookies. Licensed MIT.
- Source and self-hosting guide: ${REPO}
- Made by shiftbloom studio: https://shiftbloom.studio

## Limits

${cloud ? `- Cloudflare: images up to 20 MB, MP4 videos up to 100 MB and one minute.
- Daily allowance per connection: ${env.IMAGE_DAILY_PER_IP} images and ${env.JOB_DAILY_PER_IP} videos on Cloudflare.
` : ""}- In the browser: no fixed limit, bounded by the device's memory.
- With a size limit set, JPG, WebP, PNG and MP4 results ${cloud ? "are made in the browser and " : ""}stay under it.

## Formats

${cloud ? `- Images on Cloudflare: PNG, JPG, WebP, AVIF, HEIC in; PNG, JPG, WebP, AVIF out.
- Video on Cloudflare: MP4 in; MP4 (H.264), M4A audio or a still frame out.
- In the browser: ` : "- "}MP4, MOV, WebM, MKV and most other video in; MP4, WebM, GIF, MP3, WAV, OGG, M4A and still frames out; HEIC, PNG, JPG, WebP, AVIF and GIF images in; PNG, JPG, WebP and AVIF out; one PDF from several photos; an MP4 from an audio file and a cover image (JPG, PNG or WebP, up to 20 MB).

## Pages

${siteOf(env).pages.map((p) => `- [${p.link}](${origin}/${p.slug}): ${p.desc}`).join("\n")}
${cloud ? `
## HTTP API

The API serves the web app. Conversions need a Cloudflare Turnstile token, so it is not meant for scripts.

- POST ${origin}/api/image?format=webp|avif|png|jpeg&quality=1-100&width=px with the image as the body returns the converted image. An image too large for AVIF can come back as WebP or JPEG; the content-type says which.
- POST ${origin}/api/videos checks a video job and returns a ticket; PUT ${origin}/api/video with the ticket and the MP4 as the body returns the converted file.
- GET ${origin}/api/quota returns the remaining daily allowance for the caller.
` : ""}`;
};

async function quota(req: Request, env: Env) {
  const ip = await ipHash(req, env);
  const subjects = ["img:" + ip, "job:" + ip, "img:global", "job:global"];
  const units = await usage(env).read(subjects);
  const used: Record<string, number> = Object.fromEntries(subjects.map((s, i) => [s, units[i]]));
  const left = (kind: string, perIp: string, global: string) => Math.max(0, Math.min(+perIp - (used[kind + ":" + ip] || 0), +global - (used[kind + ":global"] || 0)));
  return json({ images: left("img", env.IMAGE_DAILY_PER_IP, env.IMAGE_DAILY_GLOBAL), videos: left("job", env.JOB_DAILY_PER_IP, env.JOB_DAILY_GLOBAL), passes: !!passIssuer(env) }, 200, { "cache-control": "no-store" });
}

const htmlHeaders = (env: Env) => ({ "content-type": "text/html; charset=utf-8", "content-security-policy": csp(env), "x-content-type-options": "nosniff", "referrer-policy": "strict-origin-when-cross-origin" });

/** What only exists while Cloudflare converts too. Pages opened before the switch still ask for these. */
const CLOUD_PATHS = ["/api/quota", "/api/passes/config", "/passes.js", "/api/session", "/api/image", "/api/videos", "/api/video"];

async function route(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  const url = new URL(req.url);
  const p = url.pathname;
  const m = req.method;

  const origin = url.origin;
  const ph = await phProxy(req, env, { app: "convert", keep: PH_KEEP });
  if (ph) return ph;
  if (!cloudOn(env) && CLOUD_PATHS.includes(p)) return err("convert works in your browser now. Reload the page and try again.", 410);
  if (m === "GET" && (p === "/" || p === "/index.html"))
    return new Response(renderPage(null, env, origin), { headers: { ...htmlHeaders(env), "cache-control": "public, max-age=300" } });
  const page = m === "GET" && siteOf(env).pages.find((x) => x.slug === p.slice(1));
  if (page)
    return new Response(renderPage(page, env, origin), { headers: { ...htmlHeaders(env), "cache-control": "public, max-age=300" } });
  if (m === "GET" && p.length > 1 && p.endsWith("/") && PAGES.some((x) => x.slug === p.slice(1, -1))) return Response.redirect(origin + p.slice(0, -1), 301);
  if (m === "GET" && p === "/sitemap.xml") return new Response(sitemap(origin), { headers: { "content-type": "application/xml; charset=utf-8", "cache-control": "public, max-age=3600" } });
  if (m === "GET" && p === "/robots.txt") return new Response(robots(origin), { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=3600" } });
  if (m === "GET" && p === "/llms.txt") return new Response(llms(origin, env), { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=3600" } });
  if (m === "GET" && p === "/og.png") return new Response(OG, { headers: { "content-type": "image/png", "cache-control": "public, max-age=604800" } });
  if (m === "GET" && p === "/api/quota") return quota(req, env);
  if (m === "GET" && p === "/api/passes/config") {
    const c = await passConfig(env, url).catch((e) => (console.error("pass config", e), null));
    return c ? json(c, 200, { "cache-control": "no-store" }) : err("Passes aren't on here.", 404);
  }
  if (m === "GET" && p === "/passes.js")
    return new Response(PASSES_JS, { headers: { "content-type": "text/javascript; charset=utf-8", "cache-control": "public, max-age=3600", "x-content-type-options": "nosniff" } });
  if (m === "GET" && LEGAL[p.slice(1)])
    return new Response(legalPage(p.slice(1), env, origin), { headers: { ...htmlHeaders(env), "cache-control": "public, max-age=3600" } });
  if (m === "GET" && p.startsWith("/vendor/") && Object.hasOwn(VENDOR, p.slice(8))) return vendor(p.slice(8));
  if (m === "GET" && p === "/ffworker.js")
    return new Response(FFWORKER, { headers: { "content-type": "text/javascript", "cache-control": "public, max-age=3600" } });
  if (m === "GET" && p === "/imgworker.js")
    return new Response(IMGWORKER, { headers: { "content-type": "text/javascript", "cache-control": "public, max-age=3600" } });
  if (m === "GET" && (p === "/favicon.svg" || p === "/favicon.ico"))
    return new Response(FAVICON, { headers: { "content-type": "image/svg+xml", "cache-control": "public, max-age=604800" } });
  if (m === "GET" && p === "/fonts.css") return fontCss(ctx);
  const fm = m === "GET" && p.match(/^\/fonts\/(fs|gs)\/(.+)$/);
  if (fm) return fontFile(fm[1], fm[2]);
  if (m === "GET" && p === "/api/health") return json({ ok: true });
  if (m === "POST" && p === "/api/session") return createSession(req, env, url);
  if (m === "POST" && p === "/api/image") return handleImage(req, env, url, ctx);
  if (m === "POST" && p === "/api/videos") return createVideo(req, env, url, ctx);
  if (m === "PUT" && p === "/api/video") return handleVideo(req, env, url, ctx);

  if (p.startsWith("/api/")) return err("Not found.", 404);
  return new Response(NOT_FOUND(url.origin), { status: 404, headers: { ...htmlHeaders(env), "cache-control": "public, max-age=300" } });
}

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext) {
    const started = Date.now();
    // HEAD gets the GET answer; the runtime drops the body. Crawlers and uptime monitors check pages this way.
    const head = req.method === "HEAD";
    let res: Response;
    try {
      res = await route(head ? new Request(req, { method: "GET" }) : req, env, ctx);
    } catch (e) {
      console.error(e);
      void phException(env, ctx, e, { where: "fetch" });
      res = err("Something went wrong. Try again in a moment.", 500);
    }
    if (env.POSTHOG_LOGS) console.log(requestLine(req, res.status, Date.now() - started));
    return res;
  },
};
