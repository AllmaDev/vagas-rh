(() => {
  "use strict";
  // UI wiring: form ↔ state ↔ canvas preview ↔ PNG downloads. Browser only.

  const M = globalThis.VagasModel;
  const TP = globalThis.VagasTemplates;
  const R = globalThis.VagasRender;
  const S = globalThis.VagasStorage;
  const $ = (sel) => document.querySelector(sel);
  const store = (() => {
    try {
      return globalThis.localStorage;
    } catch (err) {
      // Some privacy modes throw on access; the app then runs without saving (spec §4.1).
      return null;
    }
  })();

  const state = { ...S.load(store), mode: "individual", fmt: "feed", cols: 2, slide: 1, selected: 0, guides: false };
  const assets = {};
  const LIST_BLOCKS = ["item"];
  const INDIVIDUAL_BLOCKS = ["header", "title", "pill", "pcd", "contactEmail", "contactQr", "card"];
  const BLOCK_LABELS = {
    header: "Cabeçalho (loja + cidade)", title: "Cargo", pill: "Área (pílula)", pcd: "Linha PCD",
    contactEmail: "Contato por e-mail", contactQr: "Contato por link", card: "Cartão QR Code", item: "Itens da lista",
  };

  const layoutKey = () => (state.mode === "lista" ? "list" : state.fmt);
  function layout(key = layoutKey()) {
    const base = TP.defaults()[key];
    if (key === "list") return { ...base, item: TP.withOverrides({ item: base.item }, state.overrides.list).item };
    return TP.withOverrides(base, state.overrides[key]);
  }

  function persist() {
    if (!S.save(store, state)) showWarnings(["Não foi possível salvar neste navegador; os dados ficam só nesta aba."]);
  }

  // ---- vagas list ----
  function renderRows() {
    const ol = $("#vagas");
    ol.textContent = "";
    state.vagas.forEach((v, i) => {
      const li = $("#vaga-row").content.firstElementChild.cloneNode(true);
      li.querySelector(".num").textContent = String(i + 1).padStart(2, "0");
      li.classList.toggle("selected", i === state.selected);
      for (const input of li.querySelectorAll("input[data-f]")) {
        input.value = v[input.dataset.f];
        input.addEventListener("input", () => {
          v[input.dataset.f] = input.value;
          summary(li, v);
          schedule();
        });
      }
      summary(li, v);
      li.addEventListener("focusin", () => select(i));
      li.addEventListener("click", () => select(i));
      li.querySelector(".del").addEventListener("click", (ev) => {
        ev.stopPropagation();
        if (state.vagas.length === 1) return;
        state.vagas.splice(i, 1);
        state.selected = Math.min(state.selected, state.vagas.length - 1);
        renderRows();
        schedule();
      });
      ol.appendChild(li);
    });
    $("#count").textContent = `(${state.vagas.length})`;
  }

  function summary(li, v) {
    const r = M.validateVaga(v);
    li.querySelector(".sum").textContent = [v.cargo, v.loja, v.cidade].filter(Boolean).join(" · ") || "Nova vaga";
    li.classList.toggle("invalid", !r.ok);
  }

  function select(i) {
    if (state.selected === i) return;
    state.selected = i;
    document.querySelectorAll(".vaga").forEach((li, k) => li.classList.toggle("selected", k === i));
    schedule();
  }

  // ---- rendering ----
  let pending = false;
  function schedule() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      draw($("#canvas"), { guides: state.guides }).then(showWarnings);
      persist();
    });
  }

  function validVagas() {
    const errors = [];
    const ok = [];
    state.vagas.forEach((v, i) => {
      const r = M.validateVaga(v);
      if (r.ok) ok.push({ index: i, value: r.value });
      else errors.push(...r.errors.map((e) => `Vaga ${String(i + 1).padStart(2, "0")}: ${e.message}`));
    });
    return { ok, errors };
  }

  async function draw(canvas, opts, override = {}) {
    const mode = override.mode || state.mode;
    const ctx = canvas.getContext("2d");
    if (mode === "lista") {
      const L = layout("list");
      canvas.width = L.width;
      canvas.height = L.height;
      const slide = override.slide || state.slide;
      if (slide === 2) {
        ctx.drawImage(assets.slide2, 0, 0, L.width, L.height);
        return [];
      }
      const { ok, errors } = validVagas();
      if (errors.length) errors.push("Vagas com erro ficam fora da lista.");
      return errors.concat(R.renderList(ctx, ok.map((x) => x.value), state.cols, L, { frame: assets["frame" + state.cols] }, opts));
    }
    const fmt = override.fmt || state.fmt;
    const L = layout(fmt);
    canvas.width = L.width;
    canvas.height = L.height;
    const index = override.index === undefined ? state.selected : override.index;
    const r = M.validateVaga(state.vagas[index]);
    if (!r.ok) {
      ctx.drawImage(assets[fmt], 0, 0, L.width, L.height);
      return r.errors.map((e) => e.message);
    }
    return R.renderIndividual(ctx, r.value, L, { background: assets[fmt], qr: assets.qr }, opts);
  }

  function showWarnings(list) {
    const ul = $("#warnings");
    ul.textContent = "";
    for (const w of list) {
      const li = document.createElement("li");
      li.textContent = w;
      ul.appendChild(li);
    }
  }

  // ---- downloads ----
  async function download(name, override) {
    const canvas = document.createElement("canvas");
    await draw(canvas, { guides: false }, override);
    const blob = await new Promise((res) => canvas.toBlob(res, "image/png"));
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    await new Promise((res) => setTimeout(res, 300)); // browsers drop rapid back-to-back downloads
  }

  const individualName = (i, fmt) => M.fileName(state.job, i, state.vagas[i].cargo, fmt);

  async function downloadIndividuals(indices, fmts) {
    for (const i of indices) {
      if (!M.validateVaga(state.vagas[i]).ok) continue;
      for (const fmt of fmts) await download(individualName(i, fmt), { mode: "individual", fmt, index: i });
    }
  }

  // ---- layout editor ----
  function renderEditor() {
    const blocks = state.mode === "lista" ? LIST_BLOCKS : INDIVIDUAL_BLOCKS;
    const sel = $("#block");
    const keep = blocks.includes(sel.value) ? sel.value : blocks[0];
    sel.textContent = "";
    for (const b of blocks) sel.add(new Option(BLOCK_LABELS[b], b, false, b === keep));
    const block = layout()[keep];
    const box = $("#fields");
    box.textContent = "";
    for (const f of TP.EDITABLE[keep]) {
      const label = document.createElement("label");
      label.textContent = f;
      const input = document.createElement("input");
      input.type = "number";
      input.step = f === "track" ? "0.005" : "1";
      input.value = block[f];
      input.addEventListener("input", () => {
        const n = Number(input.value);
        if (input.value === "" || !Number.isFinite(n)) return;
        const key = layoutKey();
        state.overrides[key] = state.overrides[key] || {};
        state.overrides[key][keep] = { ...(state.overrides[key][keep] || {}), [f]: n };
        schedule();
      });
      label.appendChild(input);
      box.appendChild(label);
    }
  }

  // ---- controls ----
  function segmented(id, key, parse) {
    const root = $(id);
    root.addEventListener("click", (ev) => {
      const btn = ev.target.closest("button");
      if (!btn) return;
      state[key] = parse(btn.dataset.v);
      for (const b of root.children) b.setAttribute("aria-pressed", String(b === btn));
      renderEditor();
      schedule();
    });
  }

  function setMode(mode) {
    state.mode = mode;
    document.querySelectorAll(".tab").forEach((t) => t.setAttribute("aria-selected", String(t.dataset.mode === mode)));
    document.querySelectorAll("[data-show]").forEach((el) => (el.hidden = el.dataset.show !== mode));
    renderRows();
    renderEditor();
    schedule();
  }

  function bind() {
    document.querySelectorAll(".tab").forEach((t) => t.addEventListener("click", () => setMode(t.dataset.mode)));
    segmented("#fmt", "fmt", String);
    segmented("#cols", "cols", Number);
    segmented("#slide", "slide", Number);
    $("#job").value = state.job;
    $("#job").addEventListener("input", (e) => { state.job = e.target.value; persist(); });
    $("#add").addEventListener("click", () => {
      state.vagas.push(S.blankVaga());
      state.selected = state.vagas.length - 1;
      renderRows();
      $("#vagas").lastElementChild.querySelector("input").focus();
      schedule();
    });
    $("#guides").addEventListener("change", (e) => { state.guides = e.target.checked; schedule(); });
    $("#block").addEventListener("change", renderEditor);
    $("#reset").addEventListener("click", () => { delete state.overrides[layoutKey()]; renderEditor(); schedule(); });
    $("#qr").addEventListener("change", async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        assets.qr = await R.loadImage(URL.createObjectURL(file));
        schedule();
      } catch (err) {
        showWarnings([err.message]);
      }
    });
    $("#dl-one").addEventListener("click", () => {
      if (state.mode === "lista") return download(M.carouselFileName(state.job, state.slide), {});
      return downloadIndividuals([state.selected], [state.fmt]);
    });
    $("#dl-pair").addEventListener("click", () => downloadIndividuals([state.selected], ["feed", "story"]));
    $("#dl-all").addEventListener("click", () => downloadIndividuals(state.vagas.map((_, i) => i), ["feed", "story"]));
    $("#dl-carousel").addEventListener("click", async () => {
      for (const slide of [1, 2]) await download(M.carouselFileName(state.job, slide), { mode: "lista", slide });
    });
  }

  async function start() {
    const A = globalThis.VagasAssets;
    const images = ["feed", "story", "qr", "frame1", "frame2", "slide2"];
    try {
      await Promise.all([R.loadFonts(A.font), ...images.map(async (k) => (assets[k] = await R.loadImage(A[k])))]);
    } catch (err) {
      showWarnings([err.message, "Recarregue a página; se persistir, baixe a pasta do gerador de novo."]);
      return;
    }
    bind();
    setMode("individual");
  }

  start();
  const api = { state };
  if (typeof module !== "undefined") module.exports = api;
  else globalThis.VagasApp = api;
})();
