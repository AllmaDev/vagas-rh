"use strict";
// CLAUDE.md §4 module convention: classic scripts share one global scope in the browser.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const dir = path.join(__dirname, "..", "src");
const files = fs.readdirSync(dir).filter((f) => f.endsWith(".js"));

test("every src module is wrapped in a strict IIFE with the export tail", () => {
  assert.ok(files.length >= 3);
  for (const f of files) {
    const src = fs.readFileSync(path.join(dir, f), "utf8").trim();
    assert.match(src, /^\(\(\) => \{\s*"use strict";/, f);
    assert.match(src, /if \(typeof module !== "undefined"\) module\.exports = api;\s*else globalThis\.\w+ = api;\s*\}\)\(\);$/, f);
  }
});

test("every file stays at or under 300 lines", () => {
  const all = [...files.map((f) => path.join(dir, f)), path.join(__dirname, "..", "index.html")];
  for (const p of all) {
    if (!fs.existsSync(p)) continue;
    const n = fs.readFileSync(p, "utf8").split("\n").length;
    assert.ok(n <= 300, `${path.basename(p)} has ${n} lines`);
  }
});
