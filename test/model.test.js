"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const m = require("../src/model.js");

const base = { cargo: "Vendedor(a) de peças", area: "", loja: "Fiat Milazzo", cidade: "Santos", email: "" };

test("spec §1.2 valid vaga is trimmed and accepted", () => {
  const r = m.validateVaga({ ...base, cargo: "  Mecânico  ", cidade: " Jaú " });
  assert.equal(r.ok, true);
  assert.equal(r.value.cargo, "Mecânico");
  assert.equal(r.value.cidade, "Jaú");
});

test("spec §1.2 missing required fields give PT-BR errors per field", () => {
  const r = m.validateVaga({ ...base, cargo: " ", loja: "" });
  assert.equal(r.ok, false);
  assert.deepEqual(r.errors.map((e) => e.field).sort(), ["cargo", "loja"]);
  assert.match(r.errors[0].message, /obrigatório/);
});

test("spec §1.2 bad email and too-long text are rejected", () => {
  const r = m.validateVaga({ ...base, email: "marco@", area: "x".repeat(41) });
  assert.equal(r.ok, false);
  assert.deepEqual(r.errors.map((e) => e.field).sort(), ["area", "email"]);
});

test("spec §1.2 non-object input returns an error, never throws", () => {
  for (const bad of [null, undefined, "x", 3, []]) {
    const r = m.validateVaga(bad);
    assert.equal(r.ok, false);
    assert.equal(r.errors[0].field, "vaga");
  }
});

test("spec §1.2 non-string field is an error", () => {
  const r = m.validateVaga({ ...base, cargo: 42 });
  assert.equal(r.ok, false);
  assert.equal(r.errors[0].field, "cargo");
});

test("spec §2.1 header: loja on line 1, cidade + CONTRATA on line 2, uppercase", () => {
  assert.deepEqual(m.headerText({ ...base, cidade: "Jaú" }), "FIAT MILAZZO\nJAÚ CONTRATA");
  assert.deepEqual(m.headerText({ ...base, cidade: "" }), "FIAT MILAZZO CONTRATA");
});

test("spec §2.2 title is the cargo uppercased", () => {
  assert.equal(m.titleText({ ...base, cargo: "Mecânico automotivo" }), "MECÂNICO AUTOMOTIVO");
});

test("spec §2.5 email contact names the address and subject in bold", () => {
  const t = m.contactText({ ...base, email: "marco.almeida@milazzofiat.com.br" });
  assert.equal(
    t,
    'Interessados devem enviar o currículo\npara **marco.almeida@milazzofiat.com.br** com\n' +
      'o assunto **"Vendedor(a) de peças - Fiat Milazzo"**'
  );
  assert.equal(m.contactKind({ ...base, email: "a@b.co" }), "email");
});

test("spec §2.5 no email gives the link text and QR kind", () => {
  assert.equal(
    m.contactText(base),
    "Interessados cadastrar o currículo em:\n**rh.grupoallmamilazzo.com.br/CadastroVagas**"
  );
  assert.equal(m.contactKind(base), "qr");
});

test("spec §3.2 list item: cargo, (area) on its own line, store line", () => {
  assert.deepEqual(m.listItem({ ...base, cargo: "Jovem aprendiz", area: "faturamento", cidade: "Jaú" }), {
    title: "Jovem aprendiz\n(faturamento)",
    store: "Fiat Milazzo Jaú",
  });
  assert.deepEqual(m.listItem({ ...base, cidade: "" }), { title: "Vendedor(a) de peças", store: "Fiat Milazzo" });
});

test("spec §5.1 slug strips accents and punctuation", () => {
  assert.equal(m.slug("Mecânico Automotivo"), "mecanico-automotivo");
  assert.equal(m.slug("Vendedor(a) de peças"), "vendedor-a-de-pecas");
  assert.equal(m.slug("  "), "vaga");
});

test("spec §5.1 file names follow job_NN_slug_format", () => {
  assert.equal(m.fileName("HAM1.400", 0, "Jovem aprendiz", "feed"), "HAM1.400_01_jovem-aprendiz_feed.png");
  assert.equal(m.fileName("HAM1.400", 11, "Mecânico", "story"), "HAM1.400_12_mecanico_story.png");
  assert.equal(m.carouselFileName("HAM1.400", 2), "HAM1.400_carrossel_feed_02.png");
});

test("spec §5.1 job code is sanitised for file names", () => {
  assert.equal(m.fileName('a/b:c"', 0, "x", "feed"), "a-b-c-_01_x_feed.png");
  assert.equal(m.fileName("", 0, "x", "feed"), "vagas_01_x_feed.png");
});

test("spec §2.2 a short function word is bound to the next word with a no-break space", () => {
  assert.equal(m.titleText(base), "VENDEDOR(A) DE PEÇAS");
  assert.equal(m.titleText({ ...base, cargo: "Auxiliar de vendas e pós-venda" }), "AUXILIAR DE VENDAS E PÓS-VENDA");
  assert.equal(m.titleText({ ...base, cargo: "Jovem aprendiz" }), "JOVEM APRENDIZ");
});

test("spec §3.2 one-column list keeps the área on the title line", () => {
  const v = { ...base, cargo: "Estagiário(a)", area: "Departamento de compras", loja: "Milazzo Fiat", cidade: "Jaú" };
  assert.deepEqual(m.listItem(v, { inlineArea: true }), {
    title: "Estagiário(a) (Departamento de compras)",
    store: "Milazzo Fiat Jaú",
  });
});

test("spec §2.5 contact text shows the given link without its protocol", () => {
  assert.equal(
    m.contactText(base, "https://rh.exemplo.com.br/vaga/12"),
    "Interessados cadastrar o currículo em:\n**rh.exemplo.com.br/vaga/12**"
  );
});

test("spec §2.8 validateLink accepts http(s) links and bare domains, rejects junk", () => {
  assert.deepEqual(m.validateLink(" rh.grupoallmamilazzo.com.br/CadastroVagas "), {
    ok: true,
    url: "https://rh.grupoallmamilazzo.com.br/CadastroVagas",
    display: "rh.grupoallmamilazzo.com.br/CadastroVagas",
  });
  assert.equal(m.validateLink("http://a.com.br/x").url, "http://a.com.br/x");
  for (const bad of ["", "javascript:alert(1)", "sem espaço aqui", 7]) assert.equal(m.validateLink(bad).ok, false);
});

test("spec §2.8 per-vaga QR link is optional but validated", () => {
  assert.equal(m.validateVaga({ ...base, qrLink: "rh.grupoallmamilazzo.com.br/Jobs/Index/199" }).ok, true);
  const r = m.validateVaga({ ...base, qrLink: "não é link" });
  assert.equal(r.ok, false);
  assert.equal(r.errors[0].field, "qrLink");
});

test("spec §2.8 QR target: vaga link first, project link otherwise", () => {
  const project = "https://rh.grupoallmamilazzo.com.br/CadastroVagas";
  assert.equal(m.qrTarget({ ...base, qrLink: "rh.grupoallmamilazzo.com.br/Jobs/Index/199" }, project),
    "https://rh.grupoallmamilazzo.com.br/Jobs/Index/199");
  assert.equal(m.qrTarget({ ...base, qrLink: "" }, project), project);
  assert.equal(m.qrTarget({ ...base }, "lixo com espaço"), null);
});

test("spec §5.2 LinkedIn carousel PDF file name", () => {
  assert.equal(m.carouselPdfName("HAM1.400"), "HAM1.400_carrossel_linkedin.pdf");
  assert.equal(m.carouselPdfName(""), "vagas_carrossel_linkedin.pdf");
});
