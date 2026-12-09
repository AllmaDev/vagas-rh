(() => {
  "use strict";
  // spec §2, §3, §4.2 — draws posts on a 2D canvas. Browser only; layout maths lives in text-layout.js.

  const M = globalThis.VagasModel;
  const T = globalThis.VagasText;
  const { COLORS } = globalThis.VagasTemplates;
  const FAMILY = "Montserrat, sans-serif";
  const CAP = 0.7; // Montserrat cap height / em
  const PCD_TEXT = "Também para pessoas com deficiência";
  const CARD_TEXT = "**Escaneie o QR Code,**\nconfira as informações\nda vaga e inscreva-se.";
  const W = { bold: 700, cardBold: 800, itemTitle: 700, itemStore: 400, preload: [400, 500, 600, 700, 800] };

  const font = (size, weight) => `${weight} ${size}px ${FAMILY}`;

  // track = letter-spacing in em (canvas letterSpacing; browsers without it draw untracked).
  function setFont(ctx, size, weight, track) {
    ctx.font = font(size, weight);
    ctx.letterSpacing = `${(track || 0) * size}px`;
  }

  function measurer(ctx, regular, bold, track) {
    return (text, size, isBold) => {
      setFont(ctx, size, isBold ? bold : regular, track);
      return ctx.measureText(text).width;
    };
  }

  function drawLines(ctx, lines, x, y, lh, size, regular, bold, color, track) {
    ctx.fillStyle = color;
    ctx.textBaseline = "alphabetic";
    lines.forEach((line, i) => {
      for (const run of line.runs) {
        setFont(ctx, size, run.bold ? bold : regular, track);
        ctx.fillText(run.text, x + run.x, y + i * lh);
      }
    });
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
  }

  function guide(ctx, x, y, w, h, label) {
    ctx.save();
    ctx.strokeStyle = COLORS.guide;
    ctx.fillStyle = COLORS.guide;
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.strokeRect(x, y, w, h);
    setFont(ctx, 14, 600, 0);
    ctx.fillText(label, x + 4, y - 6);
    ctx.restore();
  }

  // Box of a text block: from the first cap top to the last baseline + descender.
  function textBox(ctx, b, lineCount, size, lh, label, width) {
    const top = b.y - size * CAP;
    guide(ctx, b.x, top, width === undefined ? b.maxW : width, (lineCount - 1) * lh + size * (CAP + 0.25), label);
  }

  function drawHeader(ctx, v, b, guides) {
    const measure = measurer(ctx, b.weight, b.weight, b.track);
    const lines = T.wrapRuns(T.parseRuns(M.headerText(v)), b.maxW, b.size, measure);
    // One-line header sits on the second line so the gap to the title stays as designed.
    const y = lines.length === 1 ? b.y + b.lh : b.y;
    drawLines(ctx, lines, b.x, y, b.lh, b.size, b.weight, b.weight, COLORS.text, b.track);
    if (guides) textBox(ctx, { ...b, y: b.y }, 2, b.size, b.lh, "cabeçalho");
  }

  function drawTitle(ctx, v, b, warnings, guides) {
    const fit = T.fitText(M.titleText(v), b, measurer(ctx, b.weight, b.weight, b.track));
    const lh = (b.lh * fit.size) / b.size;
    if (!fit.fits) warnings.push("O cargo não coube em 2 linhas mesmo reduzido; encurte o texto.");
    else if (fit.size < b.size) warnings.push(`Cargo reduzido de ${b.size}px para ${fit.size}px para caber.`);
    drawLines(ctx, fit.lines, b.x, b.y, lh, fit.size, b.weight, b.weight, COLORS.yellow, b.track);
    if (guides) textBox(ctx, b, b.maxLines, b.size, b.lh, "cargo");
    return b.y + (fit.lines.length - 1) * lh;
  }

  function drawPill(ctx, v, b, x, lastBaseline, guides) {
    const text = v.area.toLocaleUpperCase("pt-BR");
    setFont(ctx, b.size, b.weight, b.track);
    const w = ctx.measureText(text).width + 2 * b.padX;
    const top = lastBaseline + b.gap;
    ctx.strokeStyle = COLORS.yellow;
    ctx.lineWidth = b.stroke;
    roundRect(ctx, x + b.stroke / 2, top + b.stroke / 2, w - b.stroke, b.h - b.stroke, b.h / 2);
    ctx.stroke();
    ctx.fillStyle = COLORS.yellow;
    ctx.textAlign = "center";
    ctx.fillText(text, x + w / 2, top + b.h / 2 + (b.size * CAP) / 2);
    ctx.textAlign = "left";
    if (guides) guide(ctx, x, top, w, b.h, "área");
  }

  // Generated QR (spec §2.8): white square with a thin margin like the reference, modules snapped to whole pixels
  // so no hairlines appear between them.
  function drawModules(ctx, modules, x, y, size) {
    const n = modules.length;
    const margin = Math.round(size * 0.02);
    const cell = (size - 2 * margin) / n;
    const at = (base, i) => Math.round(base + margin + i * cell);
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(x, y, size, size);
    ctx.fillStyle = "#000000";
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (modules[r][c]) ctx.fillRect(at(x, c), at(y, r), at(x, c + 1) - at(x, c), at(y, r + 1) - at(y, r));
      }
    }
  }

  function drawCard(ctx, b, qr, guides) {
    ctx.fillStyle = COLORS.card;
    roundRect(ctx, b.x, b.y, b.w, b.h, b.r);
    ctx.fill();
    if (qr && qr.modules) drawModules(ctx, qr.modules, b.qrX, b.qrY, b.qrSize);
    else if (qr) ctx.drawImage(qr, b.qrX, b.qrY, b.qrSize, b.qrSize);
    const measure = measurer(ctx, b.weight, W.cardBold, b.track);
    const lines = T.wrapRuns(T.parseRuns(CARD_TEXT), b.x + b.w - b.textX, b.size, measure);
    drawLines(ctx, lines, b.textX, b.textY, b.lh, b.size, b.weight, W.cardBold, COLORS.cardText, b.track);
    if (guides) {
      guide(ctx, b.x, b.y, b.w, b.h, "cartão QR");
      guide(ctx, b.qrX, b.qrY, b.qrSize, b.qrSize, "QR");
    }
  }

  function renderIndividual(ctx, vaga, layout, assets, opts) {
    const warnings = [];
    const guides = Boolean(opts && opts.guides);
    ctx.clearRect(0, 0, layout.width, layout.height);
    if (assets.background) ctx.drawImage(assets.background, 0, 0, layout.width, layout.height);
    drawHeader(ctx, vaga, layout.header, guides);
    const lastBaseline = drawTitle(ctx, vaga, layout.title, warnings, guides);
    if (vaga.area) drawPill(ctx, vaga, layout.pill, layout.title.x, lastBaseline, guides);

    const pcd = layout.pcd;
    setFont(ctx, pcd.size, pcd.weight, pcd.track);
    ctx.fillStyle = COLORS.text;
    ctx.fillText(PCD_TEXT, pcd.x, pcd.y);
    if (guides) textBox(ctx, pcd, 1, pcd.size, pcd.size, "PCD", ctx.measureText(PCD_TEXT).width);

    const kind = M.contactKind(vaga);
    const b = kind === "email" ? layout.contactEmail : layout.contactQr;
    const lines = T.wrapRuns(T.parseRuns(M.contactText(vaga, opts && opts.link)), b.maxW, b.size, measurer(ctx, b.weight, W.bold, b.track));
    if (lines.some((l) => l.width > b.maxW)) warnings.push("Uma palavra do contato passa da largura da caixa.");
    drawLines(ctx, lines, b.x, b.y, b.lh, b.size, b.weight, W.bold, COLORS.text, b.track);
    if (guides) textBox(ctx, b, lines.length, b.size, b.lh, "contato");
    if (kind === "qr") drawCard(ctx, layout.card, assets.qr, guides);
    return warnings;
  }

  function triangle(ctx, x, midY, w, h) {
    ctx.beginPath();
    ctx.moveTo(x, midY - h / 2);
    ctx.lineTo(x + w, midY);
    ctx.lineTo(x, midY + h / 2);
    ctx.closePath();
    ctx.fill();
  }

  function renderList(ctx, vagas, columns, list, assets, opts) {
    const warnings = [];
    const frame = list.frames[columns];
    const st = frame.item;
    ctx.clearRect(0, 0, list.width, list.height);
    if (assets.frame) ctx.drawImage(assets.frame, 0, 0, list.width, list.height);
    const measure = (text, size, bold) => {
      setFont(ctx, size, bold ? W.itemTitle : W.itemStore, st.track);
      return ctx.measureText(text).width;
    };
    const res = T.layoutList(vagas.map((v) => M.listItem(v, st)), frame.boxes, st, measure);
    if (!res.fits) warnings.push("Vagas demais para o quadro, mesmo reduzidas; divida em dois posts.");
    else if (res.scale < 1) warnings.push(`Lista reduzida para ${Math.round(res.scale * 100)}% para caber.`);
    const s = res.sizes;
    for (const col of res.columns) {
      for (const it of col.items) {
        ctx.fillStyle = COLORS.yellow;
        triangle(ctx, col.x, it.bulletY - (s.titleSize * CAP) / 2, st.bulletW * res.scale, st.bulletH * res.scale);
        ctx.fillStyle = COLORS.text;
        setFont(ctx, s.titleSize, W.itemTitle, st.track);
        for (const line of it.titleLines) ctx.fillText(line.text, col.textX, line.y);
        setFont(ctx, s.storeSize, W.itemStore, st.track);
        ctx.fillText(it.store, col.textX, it.storeY);
      }
    }
    if (opts && opts.guides) {
      frame.boxes.forEach((bx, i) => {
        guide(ctx, bx.x, bx.y, bx.w, bx.h, `coluna ${i + 1}`);
        guide(ctx, bx.x + st.pad, bx.y + st.pad, bx.w - 2 * st.pad, bx.h - 2 * st.pad, "área útil");
      });
    }
    return warnings;
  }

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error(`Imagem não carregou: ${src}`));
      img.src = src;
    });
  }

  // Montserrat variable font (weights 100–900) from a data URI, so it also loads from file://.
  async function loadFonts(src) {
    const face = new FontFace("Montserrat", `url(${src}) format("woff2")`, { weight: "100 900", style: "normal" });
    document.fonts.add(await face.load());
    await Promise.all(W.preload.map((w) => document.fonts.load(font(40, w), "ÁÇÊãõ Ag")));
  }

  const api = { renderIndividual, renderList, loadImage, loadFonts };
  if (typeof module !== "undefined") module.exports = api;
  else globalThis.VagasRender = api;
})();
