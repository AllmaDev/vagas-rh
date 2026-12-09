"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { build } = require("../tools/embed-assets.js");

test("src/embedded-assets.js matches assets/ (run node tools/embed-assets.js after changing them)", () => {
  const file = path.join(__dirname, "..", "src", "embedded-assets.js");
  assert.equal(fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n"), build());
});
