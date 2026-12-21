import { test } from "node:test";
import assert from "node:assert/strict";
import { pickEngine } from "../src/engine.ts";

const MB = 1024 * 1024;
const mp4 = { mp4: true, size: 20 * MB, seconds: 30, mode: "video", width: 0, mute: false } as const;

test("only MP4s known to fit in a minute take the path that cuts at 60 seconds", () => {
  assert.deepEqual(pickEngine(mp4), { engine: "media" });
  assert.deepEqual(pickEngine({ ...mp4, seconds: 60 }), { engine: "media" });
  for (const seconds of [60.04, 90, 0, NaN]) {
    assert.deepEqual(pickEngine({ ...mp4, seconds }), { engine: "stream" });
    assert.deepEqual(pickEngine({ ...mp4, seconds, mode: "audio" }), { engine: "stream" });
    assert.deepEqual(pickEngine({ ...mp4, seconds, mode: "frame" }), { engine: "media" });
  }
});

test("Stream jobs refuse settings that Stream would ignore", () => {
  assert.deepEqual(pickEngine({ ...mp4, seconds: 90, mute: true }), { error: "options" });
  assert.deepEqual(pickEngine({ ...mp4, mp4: false, width: 640 }), { error: "options" });
  assert.deepEqual(pickEngine({ ...mp4, seconds: 90, mute: true, mode: "audio" }), { engine: "stream" });
  assert.deepEqual(pickEngine({ ...mp4, mute: true, width: 640 }), { engine: "media" });
});
