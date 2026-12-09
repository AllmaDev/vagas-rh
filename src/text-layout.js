(() => {
  "use strict";
  // spec §2.2, §2.6, §3.3, §3.4 — text wrapping and fitting. Pure: metrics come from a
  // measure(text, size, bold) callback (canvas in the browser, a fake in tests).

  const BOLD_RE = /\*\*(.+?)\*\*/g;

  function parseLine(line) {
    const runs = [];
    let last = 0;
    for (const m of line.matchAll(BOLD_RE)) {
      if (m.index > last) runs.push({ text: line.slice(last, m.index), bold: false });
      runs.push({ text: m[1], bold: true });
      last = m.index + m[0].length;
    }
    if (last < line.length) runs.push({ text: line.slice(last), bold: false });
    return runs;
  }

  function parseRuns(markup) {
    return String(markup).split("\n").map(parseLine);
  }

  // Words and space groups, each tagged with the weight of the run it came from.
  function tokens(paragraph) {
    const out = [];
    for (const run of paragraph) {
      for (const piece of run.text.split(/( +)/)) {
        if (piece) out.push({ text: piece, bold: run.bold, space: /^ +$/.test(piece) });
      }
    }
    return out;
  }

  function mergeLine(toks, size, measure) {
    const runs = [];
    for (const t of toks) {
      const prev = runs[runs.length - 1];
      if (prev && prev.bold === t.bold) prev.text += t.text;
      else runs.push({ text: t.text, bold: t.bold });
    }
    let x = 0;
    for (const r of runs) {
      r.x = x;
      x += measure(r.text, size, r.bold);
    }
    return { runs, width: x };
  }

  function wrapRuns(paragraphs, maxW, size, measure) {
    const lines = [];
    for (const paragraph of paragraphs) {
      let line = [];
      let width = 0;
      let pending = [];
      const flush = () => {
        lines.push(mergeLine(line, size, measure));
        line = [];
        width = 0;
        pending = [];
      };
      for (const tok of tokens(paragraph)) {
        if (tok.space) {
          if (line.length) pending.push(tok);
          continue;
        }
        const spaceW = pending.reduce((s, p) => s + measure(p.text, size, p.bold), 0);
        const wordW = measure(tok.text, size, tok.bold);
        if (line.length && width + spaceW + wordW > maxW) flush();
        else {
          line.push(...pending);
          width += spaceW;
        }
        pending = [];
        line.push(tok);
        width += wordW;
      }
      flush();
    }
    return lines;
  }

  const lineText = (l) => l.runs.map((r) => r.text).join("");

  function fitText(text, box, measure) {
    const floor = box.size * 0.6;
    let last = null;
    for (let size = box.size; size >= floor; size -= 2) {
      const lines = wrapRuns(parseRuns(text), box.maxW, size, measure);
      last = { size, lines };
      if (lines.length <= box.maxLines && lines.every((l) => l.width <= box.maxW)) {
        return { size, lines, fits: true };
      }
    }
    return { size: last.size, lines: last.lines, fits: false };
  }

  function splitColumns(items, count) {
    if (count < 2) return [items];
    const first = Math.ceil(items.length / 2);
    return [items.slice(0, first), items.slice(first)];
  }

  // Lays one column relative to baseline 0 of its first title line.
  function stackColumn(items, st, maxW, measure) {
    const boldMeasure = (t, size) => measure(t, size, true);
    let y = 0;
    let widest = 0;
    const out = [];
    items.forEach((item, i) => {
      if (i > 0) y += st.itemGap;
      const titleLines = wrapRuns(parseRuns(item.title), maxW, st.titleSize, boldMeasure).map((l, k) => {
        widest = Math.max(widest, l.width);
        return { text: lineText(l), y: y + k * st.titleLh, width: l.width };
      });
      const firstY = y;
      y = titleLines[titleLines.length - 1].y + st.storeGap;
      widest = Math.max(widest, measure(item.store, st.storeSize, false));
      out.push({ titleLines, store: item.store, storeY: y, bulletY: firstY });
    });
    return { items: out, widest, height: y + st.titleSize * st.capRatio };
  }

  function scaled(style, s) {
    const keys = ["titleSize", "titleLh", "storeSize", "storeGap", "itemGap", "bulletGap"];
    const st = { ...style };
    for (const k of keys) st[k] = style[k] * s;
    return st;
  }

  function layoutList(items, boxes, style, measure) {
    const groups = splitColumns(items, boxes.length);
    let result = null;
    for (let k = 20; k >= 12; k--) {
      const s = k / 20;
      const st = scaled(style, s);
      const cols = groups.map((g, i) => stackColumn(g, st, Math.min(style.maxW, boxes[i].w - 2 * style.pad), measure));
      const tallest = Math.max(...cols.map((c) => c.height));
      const fits = tallest <= boxes[0].h - 2 * style.pad;
      result = { scale: s, fits, cols, st, tallest };
      if (fits) break;
    }
    const { st, cols, tallest } = result;
    const top = boxes[0].y + (boxes[0].h - tallest) / 2 + (style.offsetY || 0);
    const base = top + st.titleSize * st.capRatio;
    const columns = cols.map((c, i) => {
      const box = boxes[i];
      const x = box.x + (box.w - (st.bulletGap + c.widest)) / 2;
      const shift = (o) => ({ ...o, y: o.y + base });
      const placed = c.items.map((it) => ({
        ...it,
        titleLines: it.titleLines.map(shift),
        storeY: it.storeY + base,
        bulletY: it.bulletY + base,
      }));
      return { x, textX: x + st.bulletGap, items: placed };
    });
    return { scale: result.scale, fits: result.fits, sizes: st, columns };
  }

  const api = { parseRuns, wrapRuns, fitText, layoutList, lineText };
  if (typeof module !== "undefined") module.exports = api;
  else globalThis.VagasText = api;
})();
