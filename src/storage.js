(() => {
  "use strict";
  // spec §4.1 — best-effort persistence of the editing state in browser storage.
  // The store can be blocked, empty or hand-edited: every field is checked on load.

  const KEY = "allma-vagas.v1";
  const FIELDS = ["cargo", "area", "loja", "cidade", "email", "qrLink"];
  const LINK = "https://rh.grupoallmamilazzo.com.br/CadastroVagas";
  const IMAGE_RE = /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/;
  const SEED = [
    ["Estoquista de peças", "", "Milazzo Fiat", "Bauru"],
    ["Jovem aprendiz", "faturamento", "Milazzo Fiat", "Jaú"],
    ["Jovem aprendiz", "recepção", "BYD Allma", "Marília"],
    ["Vendedor(a) de peças", "", "Milazzo Fiat", "Bauru"],
    ["Mecânico Automotivo", "", "Milazzo Fiat", "Marília"],
    ["Vendedor(a) de peças", "", "Allma Peugeot", "Ribeirão Preto"],
  ];

  const blankVaga = () => ({ cargo: "", area: "", loja: "", cidade: "", email: "", qrLink: "", qrImage: "" });

  function seed() {
    return {
      job: "HAM1.400",
      link: LINK,
      vagas: SEED.map(([cargo, area, loja, cidade]) => ({ ...blankVaga(), cargo, area, loja, cidade })),
      overrides: {},
    };
  }

  const isObj = (o) => o !== null && typeof o === "object" && !Array.isArray(o);

  // A row is kept only if its cargo is text; other fields default to "" when not text.
  function cleanVaga(v) {
    if (!isObj(v) || typeof v.cargo !== "string") return null;
    const out = blankVaga();
    for (const f of FIELDS) if (typeof v[f] === "string") out[f] = v[f];
    // Uploaded QR (spec §2.8): only a PNG/JPEG data URL survives, anything else is dropped.
    if (typeof v.qrImage === "string" && IMAGE_RE.test(v.qrImage)) out.qrImage = v.qrImage;
    return out;
  }

  function readRaw(storage) {
    try {
      const text = storage ? storage.getItem(KEY) : null;
      return text ? JSON.parse(text) : null;
    } catch (err) {
      // Blocked storage or corrupt JSON: the seed state is the documented fallback (spec §4.1).
      return null;
    }
  }

  function load(storage) {
    const base = seed();
    const raw = readRaw(storage);
    if (!isObj(raw)) return base;
    const vagas = Array.isArray(raw.vagas) ? raw.vagas.map(cleanVaga).filter(Boolean) : [];
    return {
      job: typeof raw.job === "string" ? raw.job : base.job,
      link: typeof raw.link === "string" ? raw.link : base.link,
      vagas: vagas.length ? vagas : base.vagas,
      overrides: isObj(raw.overrides) ? raw.overrides : {},
    };
  }

  function save(storage, state) {
    try {
      storage.setItem(KEY, JSON.stringify({ job: state.job, link: state.link, vagas: state.vagas, overrides: state.overrides }));
      return true;
    } catch (err) {
      // Private window or full quota: caller shows a notice; editing keeps working in memory.
      return false;
    }
  }

  const api = { KEY, load, save, blankVaga };
  if (typeof module !== "undefined") module.exports = api;
  else globalThis.VagasStorage = api;
})();
