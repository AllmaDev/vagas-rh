"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const s = require("../src/storage.js");

const mem = (init) => {
  const data = { ...init };
  return { getItem: (k) => (k in data ? data[k] : null), setItem: (k, v) => (data[k] = String(v)), data };
};

test("spec §4.1 empty storage gives the seed state", () => {
  const st = s.load(mem({}));
  assert.equal(st.job, "HAM1.400");
  assert.ok(st.vagas.length >= 1);
  assert.deepEqual(st.overrides, {});
});

test("spec §4.1 save then load round-trips", () => {
  const m = mem({});
  const state = {
    job: "X1",
    link: "https://a.com/c",
    vagas: [{ cargo: "A", area: "", loja: "L", cidade: "", email: "", qrLink: "", qrImage: "" }],
    overrides: { feed: { title: { x: 5 } } },
  };
  s.save(m, state);
  assert.deepEqual(s.load(m), state);
});

test("spec §4.1 corrupt JSON or wrong shapes fall back field by field", () => {
  assert.equal(s.load(mem({ [s.KEY]: "{not json" })).job, "HAM1.400");
  const st = s.load(mem({ [s.KEY]: JSON.stringify({ job: 5, vagas: [{ cargo: 1 }, "x", { cargo: "B" }], overrides: [] }) }));
  assert.equal(st.job, "HAM1.400");
  assert.deepEqual(st.vagas, [{ cargo: "B", area: "", loja: "", cidade: "", email: "", qrLink: "", qrImage: "" }]);
  assert.deepEqual(st.overrides, {});
});

test("spec §4.1 a storage that throws never breaks load or save", () => {
  const bad = { getItem() { throw new Error("blocked"); }, setItem() { throw new Error("blocked"); } };
  assert.equal(s.load(bad).job, "HAM1.400");
  assert.equal(s.save(bad, s.load(bad)), false);
  assert.equal(s.load(null).job, "HAM1.400");
});

test("spec §2.8 project link, vaga QR link and uploaded QR image round-trip; bad image dropped", () => {
  const m = mem({});
  const png = "data:image/png;base64,iVBORw0KGgo=";
  const vaga = { cargo: "A", area: "", loja: "L", cidade: "", email: "", qrLink: "a.com/x", qrImage: png };
  s.save(m, { job: "J", link: "https://a.com/cadastro", vagas: [vaga], overrides: {} });
  const back = s.load(m);
  assert.equal(back.link, "https://a.com/cadastro");
  assert.equal(back.vagas[0].qrLink, "a.com/x");
  assert.equal(back.vagas[0].qrImage, png);
  const bad = s.load(mem({ [s.KEY]: JSON.stringify({ vagas: [{ cargo: "A", qrImage: "javascript:x" }] }) }));
  assert.equal(bad.vagas[0].qrImage, "");
  assert.equal(bad.link, "https://rh.grupoallmamilazzo.com.br/CadastroVagas");
});
