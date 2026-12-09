"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const qr = require("../src/qr.js");

// 37×37 matrix sampled module by module from the QR in the HAM1.400 story and feed art (identical in both).
const REF = fs
  .readFileSync(path.join(__dirname, "fixtures", "2026-12-09_qr-referencia-matriz.txt"), "utf8")
  .trim()
  .split(/\r?\n/);
const asText = (m) => m.modules.map((row) => row.map((d) => (d ? "1" : "0")).join(""));

test("spec §2.8 reproduces the reference QR bit for bit (content, level and mask read from it)", () => {
  // Level and mask come from the reference's own format bits; the encoder must then match every module.
  const fmt = qr.readFormat(REF.map((r) => [...r].map((c) => c === "1")));
  assert.ok(fmt, "format bits of the reference decode");
  const candidates = [
    "https://rh.grupoallmamilazzo.com.br/CadastroVagas",
    "http://rh.grupoallmamilazzo.com.br/CadastroVagas",
    "rh.grupoallmamilazzo.com.br/CadastroVagas",
    "https://rh.grupoallmamilazzo.com.br/CadastroVagas/",
    "https://rh.grupoallmamilazzo.com.br/",
    "https://rh.grupoallmamilazzo.com.br",
  ];
  const hit = candidates.find((text) => {
    const m = qr.encode(text, { ecl: fmt.ecl, mask: fmt.mask });
    return m.ok && m.size === 37 && asText(m).join("\n") === REF.join("\n");
  });
  assert.ok(hit, `no candidate matched (reference is level ${fmt.ecl}, mask ${fmt.mask})`);
});

test("spec §2.8 picks the smallest version that fits", () => {
  const m = qr.encode("HELLO", { ecl: "M" });
  assert.equal(m.ok, true);
  assert.equal(m.version, 1);
  assert.equal(m.size, 21);
  assert.equal(qr.encode("x".repeat(100), { ecl: "M" }).version, 6);
});

test("spec §2.8 automatic mask is one of 0..7 and the format bits read back", () => {
  const m = qr.encode("https://exemplo.com.br/vaga/123", { ecl: "M" });
  assert.ok(m.mask >= 0 && m.mask <= 7);
  assert.deepEqual(qr.readFormat(m.modules), { ecl: "M", mask: m.mask });
});

test("spec §2.8 finder patterns sit in three corners", () => {
  const m = qr.encode("abc", { ecl: "L" });
  const n = m.size;
  for (const [x, y] of [[0, 0], [n - 7, 0], [0, n - 7]]) {
    assert.equal(m.modules[y][x], true);
    assert.equal(m.modules[y + 1][x + 1], false);
    assert.equal(m.modules[y + 3][x + 3], true);
  }
});

test("spec §2.8 empty, non-text or too-long input returns a typed error", () => {
  assert.equal(qr.encode("", {}).ok, false);
  assert.equal(qr.encode(42, {}).ok, false);
  assert.equal(qr.encode("x".repeat(3000), { ecl: "H" }).ok, false);
  assert.match(qr.encode("", {}).error, /vazio/);
});
