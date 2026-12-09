(() => {
  "use strict";
  // spec §2.7, §3.1, §4.1 — default layouts, measured on the HAM1.400 reference art
  // (test/fixtures/2026-12-09_*). y is always the first text baseline; track = letter-spacing in em
  // (the reference art is tracked tighter than plain Montserrat). Pure, no DOM.

  const COLORS = { yellow: "#FFB900", text: "#F2F2F2", card: "#F2F2F2", cardText: "#000000", guide: "#00E5FF" };

  function feedLayout() {
    return {
      width: 1080,
      height: 1080,
      background: "assets/fundo-feed.png",
      header: { x: 226, y: 194, maxW: 640, size: 28, lh: 35, weight: 500, track: -0.05 },
      title: { x: 226, y: 301, maxW: 640, size: 68, lh: 64, weight: 800, maxLines: 2, track: -0.06 },
      pill: { gap: 24, h: 50, padX: 44, size: 24, weight: 500, stroke: 2.5, track: -0.035 },
      pcd: { x: 226, y: 504, maxW: 700, size: 24, lh: 30, weight: 600, track: -0.01 },
      contactEmail: { x: 226, y: 675, maxW: 700, size: 30, lh: 36, weight: 500, track: -0.045 },
      contactQr: { x: 226, y: 589, maxW: 700, size: 28, lh: 32, weight: 500, track: -0.045 },
      card: {
        x: 226, y: 653, w: 630, h: 187, r: 26,
        qrX: 250, qrY: 675, qrSize: 141,
        textX: 421, textY: 719, size: 36, lh: 38, weight: 500, track: -0.03,
      },
    };
  }

  // Story = feed scaled 1.17 about feed (226,175) → story (170,597). Measured, spec §2.7.
  const STORY = { k: 1.17, fromX: 226, fromY: 175, toX: 170, toY: 597 };
  const X_KEYS = ["x", "qrX", "textX"];
  const Y_KEYS = ["y", "qrY", "textY"];
  const LEN_KEYS = ["maxW", "size", "lh", "w", "h", "r", "gap", "padX", "qrSize"];

  function toStoryBlock(block) {
    const out = { ...block };
    for (const [key, v] of Object.entries(block)) {
      if (X_KEYS.includes(key)) out[key] = Math.round(STORY.toX + (v - STORY.fromX) * STORY.k);
      else if (Y_KEYS.includes(key)) out[key] = Math.round(STORY.toY + (v - STORY.fromY) * STORY.k);
      else if (LEN_KEYS.includes(key)) out[key] = Math.round(v * STORY.k);
      else if (key === "stroke") out[key] = v * STORY.k;
    }
    return out;
  }

  function storyLayout() {
    const feed = feedLayout();
    const out = { width: 1080, height: 1920, background: "assets/fundo-story.png" };
    for (const [key, v] of Object.entries(feed)) {
      if (v && typeof v === "object") out[key] = toStoryBlock(v);
    }
    return out;
  }

  function listLayout() {
    return {
      width: 1080,
      height: 1080,
      slide2: "assets/lista-como-se-candidatar.png",
      // Each frame has its own item style: 1 column measured on 2026-12-09_lista-1-coluna-exemplo.png
      // (left-aligned, área inline), 2 columns on HAM1.400_01_carrossel_feed_01 (centred columns).
      frames: {
        1: {
          image: "assets/lista-1-coluna.png",
          boxes: [{ x: 116, y: 310, w: 848, h: 442 }],
          item: {
            align: "left", inlineArea: true, padLeft: 39,
            titleSize: 21, titleLh: 26, storeSize: 18, storeGap: 24, itemGap: 49,
            bulletGap: 22, bulletW: 8, bulletH: 9, maxW: 760, pad: 30, capRatio: 0.7, offsetY: 2, track: -0.025,
          },
        },
        2: {
          image: "assets/lista-2-colunas.png",
          boxes: [
            { x: 116, y: 310, w: 406, h: 442 },
            { x: 558, y: 310, w: 406, h: 442 },
          ],
          item: {
            align: "center", inlineArea: false, padLeft: 0,
            titleSize: 23, titleLh: 26, storeSize: 19, storeGap: 25, itemGap: 54,
            bulletGap: 25, bulletW: 8, bulletH: 10, maxW: 300, pad: 30, capRatio: 0.7, offsetY: -6, track: 0,
          },
        },
      },
    };
  }

  function defaults() {
    return { feed: feedLayout(), story: storyLayout(), list: listLayout() };
  }

  const isPlainObject = (o) => o !== null && typeof o === "object" && !Array.isArray(o);

  // Copies base; for each known block, replaces numeric fields with finite numeric overrides.
  function withOverrides(base, overrides) {
    const out = JSON.parse(JSON.stringify(base));
    if (!isPlainObject(overrides)) return out;
    for (const [blockKey, fields] of Object.entries(overrides)) {
      const block = out[blockKey];
      if (!isPlainObject(block) || !isPlainObject(fields)) continue;
      for (const [k, v] of Object.entries(fields)) {
        if (typeof block[k] === "number" && typeof v === "number" && Number.isFinite(v)) block[k] = v;
      }
    }
    return out;
  }

  // Fields the layout panel exposes, per block (spec §4.1).
  const EDITABLE = {
    header: ["x", "y", "maxW", "size", "lh", "track"],
    title: ["x", "y", "maxW", "size", "lh", "track"],
    pill: ["gap", "h", "padX", "size"],
    pcd: ["x", "y", "size", "track"],
    contactEmail: ["x", "y", "maxW", "size", "lh", "track"],
    contactQr: ["x", "y", "maxW", "size", "lh", "track"],
    card: ["x", "y", "w", "h", "qrX", "qrY", "qrSize", "textX", "textY", "size", "lh", "track"],
    item: ["padLeft", "titleSize", "titleLh", "storeSize", "storeGap", "itemGap", "maxW", "offsetY", "track"],
  };

  const api = { COLORS, defaults, withOverrides, EDITABLE };
  if (typeof module !== "undefined") module.exports = api;
  else globalThis.VagasTemplates = api;
})();
