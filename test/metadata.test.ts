// The size limit hands out files that already fit without encoding them again. They must lose their
// location and camera details like every other result, and keep picture and rotation.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync("src/ui.html", "utf8");
const start = html.indexOf("async function withoutMetadata(file) {");
const source = html.slice(start, html.indexOf("\n}\n", start) + 2);
const withoutMetadata = new Function(`${source}; return withoutMetadata;`)() as (f: Blob) => Promise<Blob | null>;

const seg = (marker: number, body: Buffer) => Buffer.concat([Buffer.from([0xff, marker, (body.length + 2) >> 8, (body.length + 2) & 255]), body]);
// Laid out like a phone photo: Exif with camera, rotation and GPS pointer, XMP, then the picture up to the end marker.
const exif = (() => {
  const b = Buffer.alloc(80);
  b.write("Exif\0\0MM\0*", 0, "latin1"); b.writeUInt32BE(8, 10); b.writeUInt16BE(3, 14);
  const entry = (n: number, tag: number, type: number, count: number, value: number) => {
    const p = 16 + n * 12;
    b.writeUInt16BE(tag, p); b.writeUInt16BE(type, p + 2); b.writeUInt32BE(count, p + 4);
    if (type === 3) b.writeUInt16BE(value, p + 8); else b.writeUInt32BE(value, p + 8);
  };
  entry(0, 0x10f, 2, 10, 50); entry(1, 0x112, 3, 1, 6); entry(2, 0x8825, 4, 1, 60);
  b.write("CAMERANAME", 56, "latin1"); b.write("GPSDATA", 66, "latin1");
  return b;
})();
const jfif = seg(0xe0, Buffer.from("JFIF\0\x01\x01\0\0\x01\0\x01\0\0", "latin1"));
const picture = Buffer.concat([seg(0xdb, Buffer.alloc(65, 1)), seg(0xda, Buffer.from([1, 1, 0, 0, 63, 0])), Buffer.from([0x12, 0xff, 0x00, 0x34, 0xff, 0xd0, 0x56])]);
const eoi = Buffer.from([0xff, 0xd9]);
const photo = Buffer.concat([Buffer.from([0xff, 0xd8]), jfif, seg(0xe1, exif), seg(0xe1, Buffer.from("http://ns.adobe.com/xap/1.0/\0XMPDATA")), picture, eoi]);

for (const [name, file] of [["ends with its end marker", photo], ["has more data behind the picture", Buffer.concat([photo, Buffer.from("TRAILER")])]] as const)
  test(`a camera JPG that ${name} loses its metadata and keeps picture and rotation`, async () => {
    const out = await withoutMetadata(new Blob([file]));
    assert.ok(out, "must not fall back to encoding again");
    const b = Buffer.from(await out.arrayBuffer());
    for (const secret of ["CAMERANAME", "GPSDATA", "XMPDATA", "TRAILER"]) assert.equal(b.includes(secret), false, secret);
    assert.ok(b.subarray(-(picture.length + 2)).equals(Buffer.concat([picture, eoi])));
    const at = b.indexOf(Buffer.from([0x01, 0x12, 0, 3, 0, 0, 0, 1]));
    assert.equal(b.readUInt16BE(at + 8), 6);
  });

test("a JPG that breaks off is left to the encoder", async () => {
  assert.equal(await withoutMetadata(new Blob([photo.subarray(0, -2)])), null);
  assert.equal(await withoutMetadata(new Blob([photo.subarray(0, -1)])), null);
});
