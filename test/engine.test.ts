import { test } from "node:test";
import assert from "node:assert/strict";
import { mediaTakes } from "../src/engine.ts";

const MB = 1024 * 1024;
const mp4 = { mp4: true, size: 20 * MB, seconds: 30, mode: "video" } as const;

test("only MP4s known to fit in a minute go to the product that cuts at 60 seconds", () => {
  assert.equal(mediaTakes(mp4), true);
  assert.equal(mediaTakes({ ...mp4, seconds: 60 }), true);
  for (const seconds of [60.04, 90, 0, NaN]) {
    assert.equal(mediaTakes({ ...mp4, seconds }), false);
    assert.equal(mediaTakes({ ...mp4, seconds, mode: "audio" }), false);
  }
  assert.equal(mediaTakes({ ...mp4, seconds: 90, mode: "frame" }), true);
});

test("other containers and files over 100 MB stay in the browser", () => {
  assert.equal(mediaTakes({ ...mp4, mp4: false }), false);
  assert.equal(mediaTakes({ ...mp4, size: 100 * MB + 1 }), false);
  assert.equal(mediaTakes({ ...mp4, size: 0 }), false);
});
