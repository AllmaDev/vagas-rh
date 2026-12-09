(() => {
  "use strict";
  // spec §4.1 — best-effort persistence of the editing state in browser storage.
  // The store can be blocked, empty or hand-edited: every field is checked on load.

  const KEY = "allma-vagas.v1";
  const FIELDS = ["cargo", "area", "loja", "cidade", "email"];
  const SEED = [
    ["Estoquista de peças", "", "Milazzo Fiat", "Bauru"],
    ["Jovem aprendiz", "faturamento", "Milazzo Fiat", "Jaú"],
    ["Jovem aprendiz", "recepção", "BYD Allma", "Marília"],
    ["Vendedor(a) de peças", "", "Milazzo Fiat", "Bauru"],
    ["Mecânico Automotivo", "", "Milazzo Fiat", "Marília"],
    ["Vendedor(a) de peças", "", "Allma Peugeot", "Ribeirão Preto"],
  ];

  const blankVaga = () => ({ cargo: "", area: "", loja: "", cidade: "", email: "" });

  function seed() {
    return {
      job: "HAM1.400",
      vagas: SEED.map(([cargo, area, loja, cidade]) => ({ cargo, area, loja, cidade, email: "" })),
      overrides: {},
    };
  }

  const isObj = (o) => o !== null && typeof o === "object" && !Array.isArray(o);

  // A row is kept only if its cargo is text; other fields default to "" when not text.
  function cleanVaga(v) {
    if (!isObj(v) || typeof v.cargo !== "string") return null;
    const out = blankVaga();
    for (const f of FIELDS) if (typeof v[f] === "string") out[f] = v[f];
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
      vagas: vagas.length ? vagas : base.vagas,
      overrides: isObj(raw.overrides) ? raw.overrides : {},
    };
  }

  function save(storage, state) {
    try {
      storage.setItem(KEY, JSON.stringify({ job: state.job, vagas: state.vagas, overrides: state.overrides }));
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
