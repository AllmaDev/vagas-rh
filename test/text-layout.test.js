"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const t = require("../src/text-layout.js");

// Fake metrics: every char is half the font size wide; bold adds 10 %.
const measure = (text, size, bold) => text.length * size * (bold ? 0.55 : 0.5);

test("spec §2.6 parseRuns splits bold markers and forced breaks", () => {
  assert.deepEqual(t.parseRuns("a **b c** d\ne"), [
    [
      { text: "a ", bold: false },
      { text: "b c", bold: true },
      { text: " d", bold: false },
    ],
    [{ text: "e", bold: false }],
  ]);
});

test("spec §2.6 unclosed bold marker is kept as literal text", () => {
  assert.deepEqual(t.parseRuns("a **b"), [[{ text: "a **b", bold: false }]]);
});

test("spec §2.6 wrapRuns wraps at maxW keeping run weight and x offsets", () => {
  // size 10 → 5 px per regular char, 5.5 per bold char
  const lines = t.wrapRuns(t.parseRuns("aa **bb** cc dd"), 40, 10, measure);
  assert.equal(lines.length, 2);
  assert.deepEqual(
    lines[0].runs.map((r) => [r.text, r.bold, r.x]),
    [
      ["aa ", false, 0],
      ["bb", true, 15],
    ]
  );
  assert.deepEqual(lines[1].runs.map((r) => r.text).join(""), "cc dd");
});

test("spec §2.6 forced break starts a new line even when the text fits", () => {
  const lines = t.wrapRuns(t.parseRuns("a\nb"), 1000, 10, measure);
  assert.deepEqual(lines.map((l) => l.runs.map((r) => r.text).join("")), ["a", "b"]);
});

test("spec §2.6 a single word wider than maxW stays on its own line", () => {
  const lines = t.wrapRuns(t.parseRuns("x abcdefghij y"), 30, 10, measure);
  assert.deepEqual(lines.map((l) => l.runs.map((r) => r.text).join("")), ["x", "abcdefghij", "y"]);
  assert.ok(lines[1].width > 30);
});

test("spec §2.2 fitText keeps base size when the text fits in maxLines", () => {
  const r = t.fitText("JOVEM APRENDIZ", { size: 10, maxW: 100, maxLines: 2 }, measure);
  assert.equal(r.size, 10);
  assert.equal(r.fits, true);
  assert.equal(r.lines.length, 1);
});

test("spec §2.2 fitText shrinks in 2 px steps until it fits", () => {
  // 3 words of 10 chars: two words + space = 21 chars × size/2 → 210 at 20 px, 147 at 14 px (first ≤ 160)
  const r = t.fitText("aaaaaaaaaa bbbbbbbbbb cccccccccc", { size: 20, maxW: 160, maxLines: 2 }, measure);
  assert.equal(r.fits, true);
  assert.equal(r.lines.length, 2);
  assert.equal(r.size, 14);
});

test("spec §2.2 fitText stops at 60 % and reports not fitting", () => {
  const r = t.fitText("a b c d e f g h", { size: 20, maxW: 5, maxLines: 2 }, measure);
  assert.equal(r.fits, false);
  assert.equal(r.size, 12);
});

const items = (n) => Array.from({ length: n }, (_, i) => ({ title: "Cargo " + i, store: "Loja" }));
const style = { titleSize: 20, titleLh: 26, storeSize: 18, storeGap: 25, itemGap: 54, bulletGap: 25, maxW: 300, pad: 30, capRatio: 0.7 };

test("spec §3.3 two columns: first gets ceil(n/2), shared top", () => {
  const boxes = [{ x: 0, y: 0, w: 400, h: 440 }, { x: 440, y: 0, w: 400, h: 440 }];
  const r = t.layoutList(items(5), boxes, style, measure);
  assert.equal(r.columns.length, 2);
  assert.equal(r.columns[0].items.length, 3);
  assert.equal(r.columns[1].items.length, 2);
  assert.equal(r.columns[0].items[0].titleLines[0].y, r.columns[1].items[0].titleLines[0].y);
  assert.equal(r.fits, true);
  assert.equal(r.scale, 1);
});

test("spec §3.3 content block is centred horizontally in its column box", () => {
  const boxes = [{ x: 100, y: 0, w: 400, h: 440 }];
  const r = t.layoutList([{ title: "abcd", store: "ab" }], boxes, style, measure);
  const col = r.columns[0];
  // block = bullet gap 25 + widest line (4 bold chars at 20 px = 44) = 69 → left = 100 + (400 - 69) / 2
  assert.equal(col.x, 100 + (400 - 69) / 2);
  assert.equal(col.textX, col.x + 25);
});

test("spec §3.3 tallest column is centred vertically", () => {
  const boxes = [{ x: 0, y: 100, w: 400, h: 400 }];
  const r = t.layoutList([{ title: "a", store: "b" }], boxes, style, measure);
  const it = r.columns[0].items[0];
  const top = it.titleLines[0].y - 20 * 0.7; // cap top
  const bottom = it.storeY;
  assert.ok(Math.abs((top + bottom) / 2 - 300) < 0.001);
});

test("spec §3.4 too many items scale down in 0.05 steps", () => {
  const boxes = [{ x: 0, y: 0, w: 800, h: 440 }];
  const r = t.layoutList(items(7), boxes, style, measure);
  assert.ok(r.scale < 1);
  assert.ok(Math.abs(r.scale * 20 - Math.round(r.scale * 20)) < 1e-9);
  assert.equal(r.fits, true);
});

test("spec §3.4 floor 0.6 then warns", () => {
  const boxes = [{ x: 0, y: 0, w: 800, h: 440 }];
  const r = t.layoutList(items(30), boxes, style, measure);
  assert.equal(r.scale, 0.6);
  assert.equal(r.fits, false);
});

test("spec §2.6 a too-wide first word does not leave an empty line before it", () => {
  const lines = t.wrapRuns(t.parseRuns("abcdefghij x"), 30, 10, measure);
  assert.deepEqual(lines.map((l) => l.runs.map((r) => r.text).join("")), ["abcdefghij", "x"]);
});

test("spec §3.3 rows are shared: a 1-line item is centred against a 2-line item beside it", () => {
  const boxes = [{ x: 0, y: 0, w: 400, h: 440 }, { x: 440, y: 0, w: 400, h: 440 }];
  const r = t.layoutList(
    [{ title: "a\nb", store: "s" }, { title: "c", store: "s" }, { title: "d", store: "s" }],
    boxes, style, measure
  );
  const left = r.columns[0].items[0];
  const right = r.columns[1].items[0];
  assert.equal(right.titleLines[0].y - left.titleLines[0].y, style.titleLh / 2);
  assert.equal(left.storeY - right.storeY, style.titleLh / 2);
  // next row starts at the same baseline in both columns' grid
  assert.equal(r.columns[0].items[1].titleLines[0].y, left.storeY + style.itemGap);
});

test("spec §3.3 align left: content starts at box.x + padLeft, text after the bullet gap", () => {
  const boxes = [{ x: 116, y: 310, w: 848, h: 442 }];
  const r = t.layoutList([{ title: "abcd", store: "ab" }], boxes, { ...style, align: "left", padLeft: 39 }, measure);
  assert.equal(r.columns[0].x, 155);
  assert.equal(r.columns[0].textX, 155 + 25);
});
