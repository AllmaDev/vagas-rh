(() => {
  "use strict";
  // spec §2.8 — QR Code encoder (ISO/IEC 18004 model 2): byte mode, versions 1–40, Reed–Solomon over GF(256),
  // mask chosen by the standard penalty rules. Pure: returns a boolean matrix; drawing is the caller's job.

  const LEVELS = { L: { row: 0, bits: 1 }, M: { row: 1, bits: 0 }, Q: { row: 2, bits: 3 }, H: { row: 3, bits: 2 } };
  // Per level (L, M, Q, H) and version (index 1–40): error-correction codewords per block, and number of blocks.
  const ECC_PER_BLOCK = [
    [-1, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
    [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28],
    [-1, 13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30, 28, 30, 30, 30, 30, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
    [-1, 17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28, 26, 28, 30, 24, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
  ];
  const BLOCKS = [
    [-1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25],
    [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49],
    [-1, 1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20, 23, 23, 25, 27, 29, 34, 34, 35, 38, 40, 43, 45, 48, 51, 53, 56, 59, 62, 65, 68],
    [-1, 1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25, 25, 34, 30, 32, 35, 37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 70, 74, 77, 81],
  ];

  const bit = (x, i) => ((x >>> i) & 1) !== 0;

  function rawModules(ver) {
    let n = (16 * ver + 128) * ver + 64;
    if (ver >= 2) {
      const align = Math.floor(ver / 7) + 2;
      n -= (25 * align - 10) * align - 55;
      if (ver >= 7) n -= 36;
    }
    return n;
  }
  const dataCodewords = (ver, lv) => Math.floor(rawModules(ver) / 8) - ECC_PER_BLOCK[lv.row][ver] * BLOCKS[lv.row][ver];

  // ---- Reed–Solomon, GF(2^8) with polynomial 0x11D ----
  function gfMul(x, y) {
    let z = 0;
    for (let i = 7; i >= 0; i--) {
      z = (z << 1) ^ ((z >>> 7) * 0x11d);
      z ^= ((y >>> i) & 1) * x;
    }
    return z & 0xff;
  }
  function rsDivisor(degree) {
    const out = new Array(degree).fill(0);
    out[degree - 1] = 1;
    let root = 1;
    for (let i = 0; i < degree; i++) {
      for (let j = 0; j < degree; j++) {
        out[j] = gfMul(out[j], root);
        if (j + 1 < degree) out[j] ^= out[j + 1];
      }
      root = gfMul(root, 2);
    }
    return out;
  }
  function rsRemainder(data, divisor) {
    const out = divisor.map(() => 0);
    for (const b of data) {
      const factor = b ^ out.shift();
      out.push(0);
      divisor.forEach((c, i) => (out[i] ^= gfMul(c, factor)));
    }
    return out;
  }

  // ---- data codewords ----
  function buildCodewords(bytes, ver, lv) {
    const capacity = dataCodewords(ver, lv) * 8;
    const bits = [];
    const push = (val, len) => { for (let i = len - 1; i >= 0; i--) bits.push(bit(val, i) ? 1 : 0); };
    push(4, 4); // byte mode
    push(bytes.length, ver < 10 ? 8 : 16);
    for (const b of bytes) push(b, 8);
    push(0, Math.min(4, capacity - bits.length));
    push(0, (8 - (bits.length % 8)) % 8);
    const out = [];
    for (let i = 0; i < bits.length; i += 8) out.push(bits.slice(i, i + 8).reduce((a, b) => (a << 1) | b, 0));
    for (let pad = 0xec; out.length < capacity / 8; pad ^= 0xec ^ 0x11) out.push(pad);
    return out;
  }

  function interleave(data, ver, lv) {
    const nBlocks = BLOCKS[lv.row][ver];
    const eccLen = ECC_PER_BLOCK[lv.row][ver];
    const raw = Math.floor(rawModules(ver) / 8);
    const nShort = nBlocks - (raw % nBlocks);
    const shortLen = Math.floor(raw / nBlocks);
    const divisor = rsDivisor(eccLen);
    const blocks = [];
    for (let i = 0, k = 0; i < nBlocks; i++) {
      const dat = data.slice(k, k + shortLen - eccLen + (i < nShort ? 0 : 1));
      k += dat.length;
      const ecc = rsRemainder(dat, divisor);
      if (i < nShort) dat.push(0); // placeholder so all blocks have equal length
      blocks.push(dat.concat(ecc));
    }
    const out = [];
    for (let i = 0; i < blocks[0].length; i++) {
      blocks.forEach((b, j) => { if (i !== shortLen - eccLen || j >= nShort) out.push(b[i]); });
    }
    return out;
  }

  // ---- matrix ----
  function alignmentPositions(ver, size) {
    if (ver === 1) return [];
    const n = Math.floor(ver / 7) + 2;
    const step = ver === 32 ? 26 : Math.ceil((ver * 4 + 4) / (n * 2 - 2)) * 2;
    const out = [6];
    for (let pos = size - 7; out.length < n; pos -= step) out.splice(1, 0, pos);
    return out;
  }

  function formatBits(lv, mask) {
    const data = (lv.bits << 3) | mask;
    let rem = data;
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    return ((data << 10) | rem) ^ 0x5412;
  }

  function newMatrix(ver) {
    const size = ver * 4 + 17;
    const m = { size, modules: [], fn: [] };
    for (let y = 0; y < size; y++) {
      m.modules.push(new Array(size).fill(false));
      m.fn.push(new Array(size).fill(false));
    }
    m.set = (x, y, dark) => { m.modules[y][x] = dark; m.fn[y][x] = true; };
    return m;
  }

  function drawFormat(m, lv, mask) {
    const f = formatBits(lv, mask);
    const n = m.size;
    for (let i = 0; i <= 5; i++) m.set(8, i, bit(f, i));
    m.set(8, 7, bit(f, 6));
    m.set(8, 8, bit(f, 7));
    m.set(7, 8, bit(f, 8));
    for (let i = 9; i < 15; i++) m.set(14 - i, 8, bit(f, i));
    for (let i = 0; i < 8; i++) m.set(n - 1 - i, 8, bit(f, i));
    for (let i = 8; i < 15; i++) m.set(8, n - 15 + i, bit(f, i));
    m.set(8, n - 8, true); // dark module
  }

  function drawFunctionPatterns(m, ver) {
    const n = m.size;
    for (let i = 0; i < n; i++) {
      m.set(6, i, i % 2 === 0);
      m.set(i, 6, i % 2 === 0);
    }
    for (const [cx, cy] of [[3, 3], [n - 4, 3], [3, n - 4]]) {
      for (let dy = -4; dy <= 4; dy++) {
        for (let dx = -4; dx <= 4; dx++) {
          const x = cx + dx;
          const y = cy + dy;
          const d = Math.max(Math.abs(dx), Math.abs(dy));
          if (x >= 0 && x < n && y >= 0 && y < n) m.set(x, y, d !== 2 && d !== 4);
        }
      }
    }
    const pos = alignmentPositions(ver, n);
    const last = pos.length - 1;
    pos.forEach((ay, i) => pos.forEach((ax, j) => {
      if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) return;
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) m.set(ax + dx, ay + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
      }
    }));
    drawFormat(m, LEVELS.L, 0); // reserve; real bits drawn after masking
    if (ver >= 7) {
      let rem = ver;
      for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
      const v = (ver << 12) | rem;
      for (let i = 0; i < 18; i++) {
        const a = n - 11 + (i % 3);
        const b = Math.floor(i / 3);
        m.set(a, b, bit(v, i));
        m.set(b, a, bit(v, i));
      }
    }
  }

  function drawCodewords(m, codewords) {
    const n = m.size;
    let i = 0;
    for (let right = n - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let vert = 0; vert < n; vert++) {
        for (let j = 0; j < 2; j++) {
          const x = right - j;
          const y = ((right + 1) & 2) === 0 ? n - 1 - vert : vert;
          if (!m.fn[y][x] && i < codewords.length * 8) {
            m.modules[y][x] = bit(codewords[i >>> 3], 7 - (i & 7));
            i++;
          }
        }
      }
    }
  }

  const MASKS = [
    (x, y) => (x + y) % 2 === 0,
    (x, y) => y % 2 === 0,
    (x) => x % 3 === 0,
    (x, y) => (x + y) % 3 === 0,
    (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
    (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
    (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
    (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
  ];
  function applyMask(m, mask) {
    for (let y = 0; y < m.size; y++) {
      for (let x = 0; x < m.size; x++) if (!m.fn[y][x] && MASKS[mask](x, y)) m.modules[y][x] = !m.modules[y][x];
    }
  }

  // Standard penalty: runs ≥5, 2×2 blocks, finder-like 1:1:3:1:1 with 4 light, dark/light balance.
  const FINDER_A = "10111010000";
  const FINDER_B = "00001011101";
  function penalty(mods) {
    const n = mods.length;
    const lines = [];
    for (let i = 0; i < n; i++) {
      lines.push(mods[i].map((d) => (d ? "1" : "0")).join(""));
      lines.push(mods.map((row) => (row[i] ? "1" : "0")).join(""));
    }
    let score = 0;
    for (const line of lines) {
      for (const run of line.match(/0+|1+/g)) if (run.length >= 5) score += run.length - 2;
      for (let i = 0; i + 11 <= n; i++) {
        const w = line.slice(i, i + 11);
        if (w === FINDER_A || w === FINDER_B) score += 40;
      }
    }
    let dark = 0;
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        if (mods[y][x]) dark++;
        if (x < n - 1 && y < n - 1) {
          const c = mods[y][x];
          if (c === mods[y][x + 1] && c === mods[y + 1][x] && c === mods[y + 1][x + 1]) score += 3;
        }
      }
    }
    return score + Math.floor(Math.abs((dark * 100) / (n * n) - 50) / 5) * 10;
  }

  function encode(text, opts) {
    if (typeof text !== "string" || text === "") return { ok: false, error: "Link vazio ou inválido." };
    const lv = LEVELS[(opts && opts.ecl) || "Q"];
    if (!lv) return { ok: false, error: "Nível de correção inválido." };
    const bytes = Array.from(new TextEncoder().encode(text));
    let ver = 1;
    while (ver <= 40 && 4 + (ver < 10 ? 8 : 16) + bytes.length * 8 > dataCodewords(ver, lv) * 8) ver++;
    if (ver > 40) return { ok: false, error: "Link longo demais para um QR Code." };
    const codewords = interleave(buildCodewords(bytes, ver, lv), ver, lv);
    const build = (mask) => {
      const m = newMatrix(ver);
      drawFunctionPatterns(m, ver);
      drawCodewords(m, codewords);
      applyMask(m, mask);
      drawFormat(m, lv, mask);
      return m;
    };
    let mask = opts && Number.isInteger(opts.mask) ? opts.mask : -1;
    if (mask < 0 || mask > 7) {
      const scores = MASKS.map((_, k) => penalty(build(k).modules));
      mask = scores.indexOf(Math.min(...scores));
    }
    const m = build(mask);
    const ecl = Object.keys(LEVELS).find((k) => LEVELS[k] === lv);
    return { ok: true, version: ver, size: m.size, mask, ecl, modules: m.modules };
  }

  // Reads level and mask from the first format copy (exact match only). null when unreadable.
  function readFormat(mods) {
    let f = 0;
    const get = (x, y) => (mods[y][x] ? 1 : 0);
    const cells = [[8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8], [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8]];
    cells.forEach(([x, y], i) => (f |= get(x, y) << i));
    for (const [ecl, lv] of Object.entries(LEVELS)) {
      for (let mask = 0; mask < 8; mask++) if (formatBits(lv, mask) === f) return { ecl, mask };
    }
    return null;
  }

  const api = { encode, readFormat };
  if (typeof module !== "undefined") module.exports = api;
  else globalThis.VagasQr = api;
})();
