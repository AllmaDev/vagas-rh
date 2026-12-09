(() => {
  "use strict";
  // spec §4.1 — effective layouts (defaults + saved overrides) and the numeric layout panel. Browser only.

  const TP = globalThis.VagasTemplates;
  const LABELS = {
    header: "Cabeçalho (loja + cidade)", title: "Cargo", pill: "Área (pílula)", pcd: "Linha PCD",
    contactEmail: "Contato por e-mail", contactQr: "Contato por link", card: "Cartão QR Code", item: "Itens da lista",
  };
  const INDIVIDUAL = ["header", "title", "pill", "pcd", "contactEmail", "contactQr", "card"];

  // "feed" | "story" | "list1" | "list2" — overrides are saved per key.
  const layoutKey = (state) => (state.mode === "lista" ? `list${state.cols}` : state.fmt);

  function effectiveLayout(state, key) {
    if (key.startsWith("list")) {
      const list = TP.defaults().list;
      const frame = list.frames[key.slice(4)];
      frame.item = TP.withOverrides({ item: frame.item }, state.overrides[key]).item;
      return list;
    }
    return TP.withOverrides(TP.defaults()[key], state.overrides[key]);
  }

  const blockOf = (layout, key, block) => (key.startsWith("list") ? layout.frames[key.slice(4)].item : layout[block]);

  function setOverride(state, key, block, field, value) {
    state.overrides[key] = state.overrides[key] || {};
    state.overrides[key][block] = { ...(state.overrides[key][block] || {}), [field]: value };
  }

  // Rebuilds the block <select> and its number inputs; onChange() redraws the preview.
  function render(state, select, box, onChange) {
    const key = layoutKey(state);
    const blocks = key.startsWith("list") ? ["item"] : INDIVIDUAL;
    const keep = blocks.includes(select.value) ? select.value : blocks[0];
    select.textContent = "";
    for (const b of blocks) select.add(new Option(LABELS[b], b, false, b === keep));
    const block = blockOf(effectiveLayout(state, key), key, keep);
    box.textContent = "";
    for (const field of TP.EDITABLE[keep]) {
      const label = document.createElement("label");
      label.textContent = field;
      const input = document.createElement("input");
      input.type = "number";
      input.step = field === "track" ? "0.005" : "1";
      input.value = block[field];
      input.addEventListener("input", () => {
        const n = Number(input.value);
        if (input.value === "" || !Number.isFinite(n)) return;
        setOverride(state, key, keep, field, n);
        onChange();
      });
      label.appendChild(input);
      box.appendChild(label);
    }
  }

  const api = { layoutKey, effectiveLayout, render };
  if (typeof module !== "undefined") module.exports = api;
  else globalThis.VagasLayoutEditor = api;
})();
