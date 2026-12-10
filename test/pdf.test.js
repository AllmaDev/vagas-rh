"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const zlib = require("node:zlib");
const pdf = require("../src/pdf.js");

// 2×1 RGBA: red, then semi-transparent blue (alpha is dropped, colour kept).
const RGBA = new Uint8ClampedArray([255, 0, 0, 255, 0, 0, 255, 128]);

const text = (bytes) => Buffer.from(bytes).toString("latin1");

async function twoPages() {
  const a = await pdf.imagePage(RGBA, 2, 1);
  const b = await pdf.imagePage(RGBA, 2, 1);
  return pdf.buildPdf([a, b]);
}

test("spec §5.2 imagePage stores the pixels as lossless RGB (FlateDecode)", async () => {
  const page = await pdf.imagePage(RGBA, 2, 1);
  assert.equal(page.width, 2);
  assert.equal(page.height, 1);
  assert.equal(page.image.filter, "FlateDecode");
  assert.deepEqual([...zlib.inflateSync(Buffer.from(page.image.bytes))], [255, 0, 0, 0, 0, 255]);
});

test("spec §5.2 buildPdf writes a 2-page PDF with one image per page", async () => {
  const r = await twoPages();
  assert.equal(r.ok, true);
  const s = text(r.bytes);
  assert.ok(s.startsWith("%PDF-1.4"));
  assert.ok(s.trimEnd().endsWith("%%EOF"));
  assert.match(s, /\/Type \/Pages \/Kids \[[^\]]+\] \/Count 2/);
  assert.equal((s.match(/\/Type \/Page /g) || []).length, 2);
  assert.equal((s.match(/\/Subtype \/Image/g) || []).length, 2);
  assert.match(s, /\/MediaBox \[0 0 2 1\]/);
});

test("spec §5.2 xref offsets point at their objects and startxref at the xref table", async () => {
  const s = text((await twoPages()).bytes);
  const startxref = Number(/startxref\s+(\d+)/.exec(s)[1]);
  assert.ok(s.startsWith("xref", startxref));
  const table = s.slice(startxref).split("\n");
  const count = Number(table[1].split(" ")[1]);
  for (let n = 1; n < count; n++) {
    const offset = Number(table[2 + n].slice(0, 10));
    assert.ok(s.startsWith(`${n} 0 obj`, offset), `object ${n} at ${offset}`);
  }
});

test("spec §5.2 image stream /Length matches its bytes", async () => {
  const page = await pdf.imagePage(RGBA, 2, 1);
  const s = text(pdf.buildPdf([page]).bytes);
  const m = /\/Length (\d+) >>\nstream\n/.exec(s.slice(s.indexOf("/Subtype /Image")));
  assert.equal(Number(m[1]), page.image.bytes.length);
});

test("spec §5.2 empty or malformed page lists return a typed error", () => {
  assert.equal(pdf.buildPdf([]).ok, false);
  assert.equal(pdf.buildPdf(null).ok, false);
  assert.equal(pdf.buildPdf([{ width: 0, height: 1, image: { bytes: new Uint8Array(1), filter: "FlateDecode" } }]).ok, false);
  assert.match(pdf.buildPdf([]).error, /página/);
});

test("spec §5.2 imagePage rejects a pixel buffer of the wrong size", async () => {
  await assert.rejects(pdf.imagePage(new Uint8ClampedArray(4), 2, 1), /tamanho/);
});
