(() => {
  "use strict";
  // UI wiring: form ↔ state ↔ canvas preview ↔ PNG downloads. Browser only.

  const M = globalThis.VagasModel;
  const R = globalThis.VagasRender;
  const S = globalThis.VagasStorage;
  const Q = globalThis.VagasQr;
  const ED = globalThis.VagasLayoutEditor;
  const P = globalThis.VagasPdf;
  const $ = (sel) => document.querySelector(sel);
  const pad2 = (n) => String(n).padStart(2, "0");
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
  const MAX_QR_BYTES = 1.5 * 1024 * 1024;

  function persist() {
    if (!S.save(store, state)) showWarnings(["Não foi possível salvar neste navegador; os dados ficam só nesta aba."]);
  }

  // ---- QR per vaga (spec §2.8): uploaded image → vaga link → project link ----
  const qrCache = new Map();
  async function qrFor(vaga) {
    if (vaga.qrImage) {
      if (!qrCache.has(vaga.qrImage)) qrCache.set(vaga.qrImage, await R.loadImage(vaga.qrImage));
      return { qr: qrCache.get(vaga.qrImage) };
    }
    const target = M.qrTarget(vaga, state.link);
    if (!target) return { qr: null, warning: "Sem link válido para o QR Code (vaga ou link de cadastro)." };
    if (!qrCache.has(target)) qrCache.set(target, Q.encode(target, { ecl: "Q" }));
    const code = qrCache.get(target);
    return code.ok ? { qr: code } : { qr: null, warning: code.error };
  }

  function readQrFile(file, vaga) {
    if (!/^image\/(png|jpeg)$/.test(file.type)) return showWarnings(["Envie o QR Code como PNG ou JPG."]);
    if (file.size > MAX_QR_BYTES) return showWarnings(["Imagem do QR Code grande demais (máx. 1,5 MB)."]);
    const reader = new FileReader();
    reader.onload = () => {
      vaga.qrImage = String(reader.result);
      renderRows();
      schedule();
    };
    reader.onerror = () => showWarnings(["Não foi possível ler a imagem do QR Code."]);
    reader.readAsDataURL(file);
  }

  // ---- vagas list ----
  function renderRows() {
    const ol = $("#vagas");
    ol.textContent = "";
    state.vagas.forEach((v, i) => {
      const li = $("#vaga-row").content.firstElementChild.cloneNode(true);
      li.querySelector(".num").textContent = pad2(i + 1);
      li.classList.toggle("selected", i === state.selected);
      for (const input of li.querySelectorAll("input[data-f]")) {
        input.value = v[input.dataset.f];
        input.addEventListener("input", () => {
          v[input.dataset.f] = input.value;
          summary(li, v);
          schedule();
        });
      }
      li.querySelector(".qr-file").addEventListener("change", (e) => e.target.files[0] && readQrFile(e.target.files[0], v));
      const thumb = li.querySelector(".qr-thumb");
      thumb.hidden = !v.qrImage;
      if (v.qrImage) thumb.querySelector("img").src = v.qrImage;
      thumb.querySelector("button").addEventListener("click", (ev) => {
        ev.stopPropagation();
        v.qrImage = "";
        renderRows();
        schedule();
      });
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
    li.querySelector(".sum").textContent = [v.cargo, v.loja, v.cidade].filter(Boolean).join(" · ") || "Nova vaga";
    li.classList.toggle("invalid", !M.validateVaga(v).ok);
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
      draw($("#canvas"), { guides: state.guides }).then(showWarnings, (err) => showWarnings([err.message]));
      persist();
    });
  }

  function validVagas() {
    const errors = [];
    const ok = [];
    state.vagas.forEach((v, i) => {
      const r = M.validateVaga(v);
      if (r.ok) ok.push(r.value);
      else errors.push(...r.errors.map((e) => `Vaga ${pad2(i + 1)}: ${e.message}`));
    });
    return { ok, errors };
  }

  async function draw(canvas, opts, override = {}) {
    const mode = override.mode || state.mode;
    const ctx = canvas.getContext("2d");
    if (mode === "lista") {
      const L = ED.effectiveLayout(state, `list${state.cols}`);
      canvas.width = L.width;
      canvas.height = L.height;
      if ((override.slide || state.slide) === 2) {
        ctx.drawImage(assets.slide2, 0, 0, L.width, L.height);
        return [];
      }
      const { ok, errors } = validVagas();
      if (errors.length) errors.push("Vagas com erro ficam fora da lista.");
      return errors.concat(R.renderList(ctx, ok, state.cols, L, { frame: assets["frame" + state.cols] }, opts));
    }
    const fmt = override.fmt || state.fmt;
    const L = ED.effectiveLayout(state, fmt);
    canvas.width = L.width;
    canvas.height = L.height;
    const vaga = state.vagas[override.index === undefined ? state.selected : override.index];
    const r = M.validateVaga(vaga);
    if (!r.ok) {
      ctx.drawImage(assets[fmt], 0, 0, L.width, L.height);
      return r.errors.map((e) => e.message);
    }
    const { qr, warning } = M.contactKind(r.value) === "qr" ? await qrFor(vaga) : {};
    const warnings = R.renderIndividual(ctx, r.value, L, { background: assets[fmt], qr }, { ...opts, link: state.link });
    if (!M.validateLink(state.link).ok) warnings.push("Link de cadastro inválido.");
    return warning ? warnings.concat(warning) : warnings;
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
    saveBlob(await new Promise((res) => canvas.toBlob(res, "image/png")), name);
    await new Promise((res) => setTimeout(res, 300)); // browsers drop rapid back-to-back downloads
  }

  function saveBlob(blob, name) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  // spec §5.2 — both list slides as one 2-page PDF for a LinkedIn document post.
  async function downloadCarouselPdf() {
    const pages = [];
    for (const slide of [1, 2]) {
      const canvas = document.createElement("canvas");
      await draw(canvas, { guides: false }, { mode: "lista", slide });
      const pixels = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height).data;
      pages.push(await P.imagePage(pixels, canvas.width, canvas.height));
    }
    const r = P.buildPdf(pages);
    if (!r.ok) return showWarnings([r.error]);
    saveBlob(new Blob([r.bytes], { type: "application/pdf" }), M.carouselPdfName(state.job));
  }

  async function downloadIndividuals(indices, fmts) {
    for (const i of indices) {
      if (!M.validateVaga(state.vagas[i]).ok) continue;
      for (const fmt of fmts) {
        await download(M.fileName(state.job, i, state.vagas[i].cargo, fmt), { mode: "individual", fmt, index: i });
      }
    }
  }

  // ---- controls ----
  const renderEditor = () => ED.render(state, $("#block"), $("#fields"), schedule);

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
    $("#link").value = state.link;
    $("#link").addEventListener("input", (e) => { state.link = e.target.value; schedule(); });
    $("#add").addEventListener("click", () => {
      state.vagas.push(S.blankVaga());
      state.selected = state.vagas.length - 1;
      renderRows();
      $("#vagas").lastElementChild.querySelector("input").focus();
      schedule();
    });
    $("#guides").addEventListener("change", (e) => { state.guides = e.target.checked; schedule(); });
    $("#block").addEventListener("change", renderEditor);
    $("#reset").addEventListener("click", () => {
      delete state.overrides[ED.layoutKey(state)];
      renderEditor();
      schedule();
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
    $("#dl-pdf").addEventListener("click", () => downloadCarouselPdf().catch((err) => showWarnings([err.message])));
  }

  async function start() {
    const A = globalThis.VagasAssets;
    const images = ["feed", "story", "frame1", "frame2", "slide2"];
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
