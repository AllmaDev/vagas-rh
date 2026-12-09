"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const tp = require("../src/templates.js");

test("spec §2.7 story is the feed scaled 1.17 from (226,175) to (170,597)", () => {
  const feed = tp.defaults().feed;
  const story = tp.defaults().story;
  assert.equal(story.title.x, 170);
  assert.equal(story.title.size, Math.round(feed.title.size * 1.17));
  assert.equal(story.pcd.y, Math.round(597 + (feed.pcd.y - 175) * 1.17));
  assert.equal(story.card.w, Math.round(feed.card.w * 1.17));
});

test("spec §2.7 feed defaults match the measured reference positions", () => {
  const f = tp.defaults().feed;
  assert.equal(f.width, 1080);
  assert.equal(f.height, 1080);
  assert.equal(f.header.x, 226);
  assert.equal(f.header.y, 194);
  assert.equal(f.card.y, 653);
  assert.equal(tp.defaults().story.height, 1920);
});

test("spec §4.1 overrides change numeric fields of known blocks only", () => {
  const out = tp.withOverrides(tp.defaults().feed, {
    title: { x: 300, size: "big", evil: 1 },
    nope: { x: 1 },
  });
  assert.equal(out.title.x, 300);
  assert.equal(out.title.size, tp.defaults().feed.title.size);
  assert.equal("evil" in out.title, false);
  assert.equal("nope" in out, false);
});

test("spec §4.1 overrides do not mutate the defaults", () => {
  const before = tp.defaults().feed.title.x;
  tp.withOverrides(tp.defaults().feed, { title: { x: 1 } });
  assert.equal(tp.defaults().feed.title.x, before);
});

test("spec §4.1 non-object overrides are ignored", () => {
  for (const bad of [null, "x", 5, []]) {
    assert.deepEqual(tp.withOverrides(tp.defaults().feed, bad), tp.defaults().feed);
  }
});

test("spec §3.1 list frames: 1 column one box, 2 columns two boxes", () => {
  const l = tp.defaults().list;
  assert.equal(l.frames[1].boxes.length, 1);
  assert.equal(l.frames[2].boxes.length, 2);
  assert.equal(l.frames[2].boxes[1].x, 558);
});

test("spec §4.1 NaN and Infinity overrides are ignored", () => {
  const out = tp.withOverrides(tp.defaults().feed, { title: { x: NaN, y: Infinity } });
  assert.equal(out.title.x, tp.defaults().feed.title.x);
  assert.equal(out.title.y, tp.defaults().feed.title.y);
});

test("spec §3.3 one column aligns left with its own item style; two columns centre", () => {
  const f = tp.defaults().list.frames;
  assert.equal(f[1].item.align, "left");
  assert.equal(f[1].item.padLeft, 39);
  assert.equal(f[1].item.inlineArea, true);
  assert.equal(f[2].item.align, "center");
  assert.equal(f[2].item.inlineArea, false);
});
