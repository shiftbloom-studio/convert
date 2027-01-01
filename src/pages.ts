// SPDX-License-Identifier: MIT
// Copyright (C) 2026 shiftbloom studio and contributors
// Copy and metadata for the start page and the format landing pages.
// Each format page loads the same converter with a preset target and adds its own article.

import { say, type Copy } from "./mode.ts";
import type { Home, Page } from "./types.ts";

// Where a text differs, it comes in two versions: for copies that also convert on Cloudflare and for copies that
// only convert in the browser (src/mode.ts).
type HomeCopy = Omit<Home, "desc" | "lead"> & { desc: Copy; lead: Copy };
type PageCopy = Omit<Page, "desc" | "lead" | "body"> & { desc: Copy; lead: Copy; body: Copy[] };

export const REPO = "https://github.com/shiftbloom-studio/convert";

const HOME: HomeCopy = {
  slug: "",
  title: "Free file converter for images, video and audio · convert.",
  desc: {
      cloud: "Turn HEIC photos into JPGs and MOV clips into MP4s. Files are converted on the way through Cloudflare or inside your browser. Nothing is stored.",
      browser: "Turn HEIC photos into JPGs and MOV clips into MP4s, right in your browser. Your files aren't uploaded, and you don't need an account.",
    },
  h1: "Your phone shot it in HEIC. The form wants a JPG.",
  lead: {
      cloud: "Drop the file here and pick a format. Images and short MP4s are converted on Cloudflare and come straight back, without being stored anywhere. Everything else is made by ffmpeg inside this tab and never gets uploaded.",
      browser: "Drop the file here and pick a format. Your browser does the converting inside this tab, so the file never gets uploaded.",
    },
  example: { name: "IMG_2041.HEIC", to: "jpg", a: "3.1 MB", b: "840 KB", where: "cloud" },
};

/** When the copy of each page last changed, by slug ("" is the start page). Feeds the sitemap's lastmod and the
 * JSON-LD dateModified, so bump the date with every real edit. Pages without an entry use the start page's date. */
export const UPDATED: Record<string, string> = {
  "": "2027-01-01",
  "heic-to-jpg": "2027-01-01",
  "mov-to-mp4": "2027-01-01",
  "webp-to-png": "2027-01-01",
  "png-to-webp": "2027-01-01",
  "video-to-gif": "2027-01-01",
  "mp4-to-mp3": "2027-01-01",
  "mp3-to-mp4": "2026-11-26",
  "jpg-to-avif": "2027-01-01",
  "wav-to-mp3": "2027-01-01",
  "compress-to-size": "2027-01-01",
  "jpg-to-pdf": "2027-01-01",
};

const FAQ: [question: string, answer: Copy][] = [
  ["Are my files stored?", {
      cloud: "No. What Cloudflare converts goes up, is converted and comes back in one go, and no copy is kept. Everything else never leaves your browser. Save the result before you close the tab, because we can't send it to you again.",
      browser: "No, they aren't even uploaded. Your browser converts them on your own device. Save the result before you close the tab, because we can't send it to you again.",
    }],
  ["Which formats never leave my device?", {
      cloud: "WebM, GIF, MP3, WAV and OGG are made by ffmpeg.wasm in your browser, and so is every video that isn't an MP4 of up to a minute and 100 MB. PDFs from photos are put together there too, only HEIC photos may need Cloudflare to open them first. If you switch to “In your browser” before converting, images and short MP4s stay on your device as well.",
      browser: "All of them. Your browser opens and saves most images by itself, libheif opens HEIC photos, and ffmpeg.wasm takes care of video and audio. These programs come from this site and run inside your tab.",
    }],
  ["How big can a file be?", {
      cloud: "On Cloudflare, images can be up to 20 MB and MP4 videos up to 100 MB and one minute long. In your browser there is no fixed limit, only the memory of your device.",
      browser: "There is no fixed limit. convert works with the memory of your device, so a laptop takes bigger files than a phone.",
    }],
  ["Do I need an account?", {
      cloud: "No. convert sets no cookies and doesn't know who you are. Before Cloudflare converts something, its Turnstile check makes sure that a person is clicking.",
      browser: "No. convert sets no cookies and doesn't know who you are.",
    }],
  ["What does it cost?", {
      cloud: "Nothing. To keep the bill predictable there is a daily allowance of __IMG_DAY__ images and __JOB_DAY__ videos per connection.",
      browser: "Nothing, and there is no daily limit either. Your own device does the work.",
    }],
];

const PAGES: PageCopy[] = [
  {
    slug: "heic-to-jpg",
    link: "HEIC to JPG",
    title: "Convert HEIC to JPG for free · convert.",
    desc: {
      cloud: "Turn iPhone photos from HEIC into JPG so every upload form accepts them. Up to 20 MB per image, no account, nothing is stored.",
      browser: "Turn iPhone photos from HEIC into JPG so every upload form accepts them. Made in your browser, the photos aren't uploaded.",
    },
    h1: "Convert HEIC to JPG.",
    lead: {
      cloud: "Your iPhone saves photos as HEIC, and plenty of forms and older programs only take JPG. Drop the photo here, Cloudflare converts it and you download the JPG right away.",
      browser: "Your iPhone saves photos as HEIC, and plenty of forms and older programs only take JPG. Drop the photo here, your browser converts it and you download the JPG right away.",
    },
    example: { name: "IMG_2041.HEIC", to: "jpg", a: "1.8 MB", b: "2.6 MB", where: "cloud" },
    preset: { kind: "image", target: "jpeg", mode: "cloud" },
    h2: "Why your iPhone saves HEIC",
    body: [
      "Since iOS 11 the camera saves photos as HEIC. At the same quality it needs roughly half the space of a JPG, which is handy on a phone. Once the photo has to go into a job portal or an older Windows program, the format often gets in the way.",
      {
      cloud: "convert sends the image to Cloudflare Images. It is decoded there, encoded again as JPG and sent straight back to your browser. Nothing is kept. The JPG usually ends up a bit larger than the HEIC, because JPG compresses less efficiently. Lower the quality or set a maximum width to bring the size down again. A width of 2000 pixels is enough for almost any form.",
      browser: "convert opens the HEIC in your browser and saves it as JPG, without uploading the photo. Safari can read HEIC by itself. Other browsers load a small decoder the first time, about 2 MB. The JPG usually ends up a bit larger than the HEIC, because JPG compresses less efficiently. Lower the quality or set a maximum width to bring the size down again. A width of 2000 pixels is enough for almost any form.",
    },
      {
      cloud: "The limit is 20 MB per image, and a normal iPhone photo has between 1 and 4 MB. You can drop a whole batch at once. By default Cloudflare leaves out location data and camera details and only keeps a copyright notice if the photo has one, so the result is fine to share.",
      browser: "A normal iPhone photo has between 1 and 4 MB, and you can drop a whole batch at once. The JPG comes without location data and camera details, so it is fine to share.",
    },
    ],
  },
  {
    slug: "mov-to-mp4",
    link: "MOV to MP4",
    title: "Convert MOV to MP4 for free · convert.",
    desc: "Turn iPhone and camera videos from MOV into MP4 with H.264. Runs in your browser with ffmpeg, the video is never uploaded.",
    h1: "Convert MOV to MP4.",
    lead: "MOV files come from iPhones and cameras and don't play everywhere. As an MP4 with H.264 the same video runs on nearly every device and in every messenger.",
    example: { name: "IMG_3318.MOV", to: "mp4", a: "84 MB", b: "31 MB", where: "local" },
    preset: { kind: "video", target: "mp4l", mode: "local" },
    h2: "What happens to the video",
    body: [
      "MOV is a container made by Apple. On an iPhone it usually holds HEVC, a codec that many Windows PCs and older smart TVs can't play. convert encodes the video again as H.264 with AAC sound. That combination plays practically anywhere.",
      "ffmpeg does this inside your browser, so the video stays on your device. The first time, your browser downloads ffmpeg once, about 30 MB. After that your own computer does the work. You see how far it is and can stop it at any time.",
      "There is no fixed size limit. Long recordings are best done on a computer, because it has more memory than a phone. For a 4K recording, enter a maximum width such as 1920 pixels. The MP4 gets smaller and is ready sooner.",
    ],
  },
  {
    slug: "webp-to-png",
    link: "WebP to PNG",
    title: "Convert WebP to PNG for free · convert.",
    desc: {
      cloud: "Turn WebP images saved from the web into PNG so every program can open them. Up to 20 MB per image, no account, nothing is stored.",
      browser: "Turn WebP images saved from the web into PNG so every program can open them. Made in your browser, nothing is uploaded.",
    },
    h1: "Convert WebP to PNG.",
    lead: "You saved an image from a website and it ends in .webp. Here it becomes a PNG that any image program opens.",
    example: { name: "banner.webp", to: "png", a: "180 KB", b: "1.2 MB", where: "cloud" },
    preset: { kind: "image", target: "png", mode: "cloud" },
    h2: "Why websites serve WebP",
    body: [
      "WebP is the format websites use to load faster. A WebP is often a third smaller than a comparable JPG. When you save one and want to reuse it in Word or a slide deck, that doesn't always work.",
      "PNG is lossless. The new image looks exactly like the WebP, but it gets bigger, especially for photos. Transparent areas are kept. From an animated WebP you get the first frame as a still image.",
      {
      cloud: "Cloudflare Images does the conversion. The image goes there, comes back as PNG and isn't stored anywhere. Each image can be up to 20 MB. If you need a smaller result, enter a maximum width and the aspect ratio stays the same. If you'd rather not upload the image at all, switch to “In your browser”, and the PNG is made on your own device.",
      browser: "Your browser does the conversion by itself and the image stays on your device. If you need a smaller result, enter a maximum width and the aspect ratio stays the same.",
    },
    ],
  },
  {
    slug: "png-to-webp",
    link: "PNG to WebP",
    title: "Convert PNG to WebP for free · convert.",
    desc: "Turn PNG images and screenshots into WebP and cut the file size for your website. With a quality setting and maximum width, no account.",
    h1: "Convert PNG to WebP.",
    lead: "A screenshot saved as PNG easily weighs 2 MB. As WebP it is often a few hundred kilobytes, and nobody on your website will see the difference.",
    example: { name: "screenshot.png", to: "webp", a: "2.4 MB", b: "310 KB", where: "cloud" },
    preset: { kind: "image", target: "webp", mode: "cloud" },
    h2: "When WebP is worth it",
    body: [
      "For images on a website, WebP almost always beats PNG. Every current browser shows it, and smaller images load faster. You notice it most on phones and in the Core Web Vitals that Google uses to rate pages.",
      "The quality setting decides how hard the image is compressed. 85 is a good start. For screenshots with a lot of text you can go up to 90 so the letters stay sharp. Transparency is kept. If the image is wider than it will ever be shown on the page, enter a maximum width such as 1600 pixels.",
      {
      cloud: "PNG still makes a good archive format because it is lossless. Keep the original and use WebP for delivery. Cloudflare Images converts the picture and sends it straight back without storing it. The limit is 20 MB per file.",
      browser: "PNG still makes a good archive format because it is lossless. Keep the original and use WebP for delivery. Your browser makes the WebP by itself, and the picture isn't uploaded.",
    },
    ],
  },
  {
    slug: "video-to-gif",
    link: "Video to GIF",
    title: "Convert video to GIF in your browser · convert.",
    desc: "Make a GIF from a short video without uploading it. ffmpeg runs in your browser and builds a colour palette for every GIF.",
    h1: "Convert a video to GIF.",
    lead: "For Slack, a README or a forum post a GIF is often easier than a video. Here it is made inside your browser, so the video never leaves your device.",
    example: { name: "demo.mp4", to: "gif", a: "12 MB", b: "3.8 MB", where: "local" },
    preset: { kind: "video", target: "gif", mode: "local" },
    h2: "How the GIF is made",
    body: [
      "The first time, convert loads ffmpeg as WebAssembly into your browser, which is about 30 MB once. After that the video is read locally, reduced to 12 frames per second and scaled to 480 pixels wide. ffmpeg first works out a colour palette from the whole clip and then applies it, so gradients and skin tones look much cleaner than with a standard palette.",
      "GIF is an old format that stores every frame on its own. That is why a GIF is often larger than the video it came from. Keep the clip short, a few seconds is usually enough. If you need more width, enter it above. Every time you double the width, the file grows roughly four times.",
      "Because everything runs on your own device there is no upload to wait for and no fixed size limit.",
    ],
  },
  {
    slug: "mp4-to-mp3",
    link: "MP4 to MP3",
    title: "Convert MP4 to MP3 without uploading · convert.",
    desc: "Save the sound of an MP4 video as MP3. Runs entirely in your browser with ffmpeg, the video is never uploaded.",
    h1: "Convert MP4 to MP3.",
    lead: "Sometimes you only need the sound of a video, like a talk or a voice recording. convert pulls out the audio track and saves it as MP3 while the video stays on your device.",
    example: { name: "talk.mp4", to: "mp3", a: "240 MB", b: "38 MB", where: "local" },
    preset: { kind: "video", target: "mp3", mode: "local" },
    h2: "How the video becomes an MP3",
    body: [
      "ffmpeg runs as WebAssembly in your browser. It reads the audio track, drops the picture and encodes the sound with LAME as a variable bitrate MP3 at level 2. That averages around 190 kbit/s and sounds good for speech and music alike. One hour of audio comes out at roughly 85 MB.",
      "Since nothing is uploaded, this also works for confidential recordings such as internal meetings. The file is processed in your browser's memory and goes straight into your downloads folder.",
      {
      cloud: "If your video is an MP4 of up to a minute, you can also switch to “On Cloudflare” above and pick M4A. Cloudflare then saves the sound as AAC, which every current device plays, sends it straight back and keeps no copy.",
      browser: "If you'd rather have AAC, pick M4A instead. Every current device plays it, and the file comes out at about the same size.",
    },
    ],
  },
  {
    slug: "mp3-to-mp4",
    link: "MP3 to MP4",
    title: "Turn an MP3 and a cover image into an MP4 · convert.",
    desc: "Put your MP3 and its cover art together in one MP4 video for YouTube and other video sites. Runs in your browser, nothing is uploaded.",
    h1: "Turn an MP3 into an MP4 with its cover.",
    lead: "YouTube and most social apps only take video, and your track is an MP3. Drop the song and its cover art here together and you get one MP4 that shows the cover for as long as the music plays.",
    example: { name: "demo-v3.mp3", to: "mp4", a: "7.4 MB", b: "6.3 MB", where: "local" },
    preset: { kind: "audio", target: "cover", mode: "local" },
    h2: "What ends up in the video",
    body: [
      "The picture is your cover, shown once per second, which is all a still image needs. H.264 stores the repeats as almost nothing, so the picture adds less than 1 MB to a four-minute song. The sound is encoded again as AAC at 192 kbit/s, the format video sites expect.",
      "Covers can be JPG, PNG or WebP, up to 20 MB. A big cover is scaled down to fit inside 1920 pixels, square art stays square, and a max width set above shrinks it further. Drop several tracks with one image and they all get that cover. Each row also has a button to choose a different one.",
      "ffmpeg does all of it in this tab, so the unreleased mix stays on your computer. Tracks can be up to two hours long. The first time, your browser downloads ffmpeg once, about 30 MB.",
    ],
  },
  {
    slug: "jpg-to-avif",
    link: "JPG to AVIF",
    title: "Convert JPG to AVIF for free · convert.",
    desc: {
      cloud: "Turn JPG photos into AVIF and often halve their size for your website. With a quality setting, up to 20 MB per image, no account.",
      browser: "Turn JPG photos into AVIF and often halve their size for your website. With a quality setting, made in your browser, nothing is uploaded.",
    },
    h1: "Convert JPG to AVIF.",
    lead: "AVIF is the smallest image format browsers can show today. A photo that weighs 1.2 MB as JPG often needs less than half of that as AVIF.",
    example: { name: "hero.jpg", to: "avif", a: "1.2 MB", b: "420 KB", where: "cloud" },
    preset: { kind: "image", target: "avif", mode: "cloud" },
    h2: "Who should use AVIF",
    body: [
      "AVIF comes from the AV1 video codec and compresses photos much better than JPG and also better than WebP. All current browsers display it, on the iPhone since iOS 16.",
      {
      cloud: "The price is computing time. Encoding AVIF takes longer than JPG, a few seconds for large photos. Cloudflare Images does that work for you and sends the result straight back without storing it. The quality setting controls the trade-off. For photos on websites 60 to 70 is often enough, because AVIF shows fewer blocky artefacts than JPG at low quality.",
      browser: "AVIF saves that space by looking at the picture much more closely than JPG does, so a large photo takes a few seconds. Your browser does it with an encoder it loads once, about 3.5 MB. The quality setting controls the trade-off. For photos on websites 60 to 70 is often enough, because AVIF shows fewer blocky artefacts than JPG at low quality.",
    },
      {
      cloud: "For email attachments or a print shop JPG is still the safe choice, since older programs can't open AVIF. For your own website or shop the switch pays off. Each image can be up to 20 MB.",
      browser: "For email attachments or a print shop JPG is still the safe choice, since older programs can't open AVIF. For your own website or shop the switch pays off.",
    },
    ],
  },
  {
    slug: "wav-to-mp3",
    link: "WAV to MP3",
    title: "Convert WAV to MP3 without uploading · convert.",
    desc: "Turn WAV recordings into MP3 right in your browser. The file shrinks about seven times and never leaves your device.",
    h1: "Convert WAV to MP3.",
    lead: "One hour of WAV in CD quality takes about 630 MB. As MP3 it is around 85 MB, small enough to send.",
    example: { name: "interview.wav", to: "mp3", a: "412 MB", b: "55 MB", where: "local" },
    preset: { kind: "audio", target: "mp3", mode: "local" },
    h2: "What happens during the conversion",
    body: [
      "WAV stores sound uncompressed, exactly as the recorder delivers it. That is ideal for editing and archiving, and awkward for sending. MP3 leaves out the parts the ear barely notices and saves a lot of space that way.",
      "convert uses ffmpeg with the LAME encoder at variable bitrate level 2. That averages about 190 kbit/s and is more than enough for speech and music. The whole conversion runs in your browser. The first time, your browser downloads ffmpeg once, about 30 MB, and after that no further downloads are needed.",
      "Because nothing is uploaded, there is no fixed size limit. On a laptop, files up to about 1 GB work well. If the file is going on to editing or mastering, keep the WAV as the original.",
    ],
  },
  {
    slug: "compress-to-size",
    link: "Fit a size limit",
    title: "Compress a photo or video to a set size · convert.",
    desc: "Type the limit the form gives you, 2 MB for example, and get a photo or video that stays under it. Runs in your browser, nothing is uploaded.",
    h1: "Get a photo or video under 2\u00a0MB.",
    lead: "Drop the photo or video here and type the limit next to “Must be under”. convert makes a file that stays below it, right in this tab.",
    example: { name: "passport-scan.jpg", to: "jpg", a: "6.2 MB", b: "1.9 MB", where: "local" },
    preset: { kind: "image", target: "jpgl", mode: "local", limitMB: 2 },
    h2: "What gets smaller",
    body: [
      "A file that already fits keeps its picture as it is and only loses location and camera details. With a bigger photo, quality goes first. convert looks for the highest setting that stays under your limit and stops at 60, because below that JPG starts to show blocks. If the photo is still too big, it gets narrower. The finished row tells you the pixels and the quality you ended up with. PNG has no quality setting, so there only the width shrinks. For a photo, JPG or WebP keeps far more detail.",
      "With a video, the length decides. convert divides the limit by the seconds, sets the bitrate from that and scales the picture down when there is too little left for every pixel. A minute fits into 8 MB. Ten minutes don't fit into 1 MB, and convert says so before it starts and names the size it would take.",
      {
      cloud: "1 MB counts as 1,000,000 bytes here. Some forms count 1,048,576, so the file passes either way. Photos and videos stay on your device. The exception is a HEIC photo while “On Cloudflare” is selected: if your browser can't open it, Cloudflare turns it into a JPG first and doesn't keep the photo.",
      browser: "1 MB counts as 1,000,000 bytes here. Some forms count 1,048,576, so the file passes either way. Photos and videos stay on your device, and that includes HEIC photos from an iPhone.",
    },
    ],
  },
  {
    slug: "jpg-to-pdf",
    link: "JPG to PDF",
    title: "Turn photos into one PDF in your browser · convert.",
    desc: "Photograph a letter page by page and get one PDF in the right order. Made in your browser, the photos aren't uploaded.",
    h1: "Turn photos into one PDF.",
    lead: "Photograph every page of the letter and drop the photos here. Each one becomes a page. Put them in order with Up and Down, and set “Must be under” if the form has a size limit.",
    example: { name: "letter-page-1.jpg", to: "pdf", a: "3.6 MB", b: "1.1 MB", where: "local" },
    preset: { kind: "image", target: "pdf", mode: "local" },
    h2: "How the pages are made",
    body: [
      "Every photo gets its own A4 page, upright or lying down to match the picture. Photos are scaled to at most 2600 pixels on the longer side, about 220 dpi on A4, which is enough to read and print small text. A photo that was taken with the phone turned comes out the right way up, as long as the phone saved the rotation.",
      "If the PDF has to stay under a size, type it into “Must be under”. Every page then gives up about the same share. No page goes below 1000 pixels, because small print is hard to read after that. When the limit is too low for the number of pages, you get a message and no file.",
      {
      cloud: "Your browser puts the PDF together itself and nothing is uploaded. The exception is a HEIC photo while “On Cloudflare” is selected: if your browser can't open it, Cloudflare turns it into a JPG first and doesn't keep the photo.",
      browser: "Your browser puts the PDF together itself and nothing is uploaded, HEIC photos included. The finished file opens in any PDF program and prints on A4.",
    },
    ],
  },
];

/** All copy for one of the two modes. */
export function site(cloud: boolean) {
  const home = <T extends HomeCopy>(p: T) => ({ ...p, desc: say(p.desc, cloud), lead: say(p.lead, cloud), example: cloud ? p.example : { ...p.example, where: "local" as const } });
  return {
    home: home(HOME) as Home,
    faq: FAQ.map(([q, a]): [question: string, answer: string] => [q, say(a, cloud)]),
    pages: PAGES.map((p): Page => ({ ...home(p), body: p.body.map((t) => say(t, cloud)) })),
  };
}
