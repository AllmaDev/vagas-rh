(() => {
  "use strict";
  // spec §5.2 — minimal PDF writer: one full-page RGB image per page (LinkedIn document carousel).
  // Pure apart from CompressionStream, which browsers and Node ≥ 18 both provide.

  const FILTERS = ["FlateDecode", "DCTDecode"];
  const ascii = (s) => new TextEncoder().encode(s);

  async function deflate(bytes) {
    const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate"));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }

  // RGBA pixels (canvas ImageData.data) → page with a lossless RGB image. Alpha is dropped: the art is opaque.
  async function imagePage(rgba, width, height) {
    if (!rgba || rgba.length !== width * height * 4) throw new Error("Pixels com tamanho errado para a página.");
    const rgb = new Uint8Array(width * height * 3);
    for (let i = 0, j = 0; i < rgba.length; i += 4, j += 3) {
      rgb[j] = rgba[i];
      rgb[j + 1] = rgba[i + 1];
      rgb[j + 2] = rgba[i + 2];
    }
    return { width, height, image: { width, height, filter: "FlateDecode", bytes: await deflate(rgb) } };
  }

  const positiveInt = (n) => Number.isInteger(n) && n > 0;
  function validPage(p) {
    return (
      p && positiveInt(p.width) && positiveInt(p.height) && p.image &&
      FILTERS.includes(p.image.filter) && p.image.bytes instanceof Uint8Array && p.image.bytes.length > 0
    );
  }

  // Objects: 1 catalog, 2 page tree, then per page i: page 3+3i, content 4+3i, image 5+3i.
  function buildPdf(pages) {
    if (!Array.isArray(pages) || pages.length === 0 || !pages.every(validPage)) {
      return { ok: false, error: "PDF sem página válida para exportar." };
    }
    const objects = [];
    const kids = pages.map((_, i) => `${3 + 3 * i} 0 R`).join(" ");
    objects.push([ascii("<< /Type /Catalog /Pages 2 0 R >>")]);
    objects.push([ascii(`<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`)]);
    pages.forEach((p, i) => {
      const [contentNo, imageNo] = [4 + 3 * i, 5 + 3 * i];
      const draw = `q ${p.width} 0 0 ${p.height} 0 0 cm /Im0 Do Q`;
      const img = p.image;
      objects.push([ascii(
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${p.width} ${p.height}] ` +
        `/Resources << /XObject << /Im0 ${imageNo} 0 R >> >> /Contents ${contentNo} 0 R >>`
      )]);
      objects.push([ascii(`<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`)]);
      objects.push([
        ascii(
          `<< /Type /XObject /Subtype /Image /Width ${img.width} /Height ${img.height} /ColorSpace /DeviceRGB ` +
          `/BitsPerComponent 8 /Filter /${img.filter} /Length ${img.bytes.length} >>\nstream\n`
        ),
        img.bytes,
        ascii("\nendstream"),
      ]);
    });

    const chunks = [ascii("%PDF-1.4\n"), new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a])];
    let offset = chunks.reduce((n, c) => n + c.length, 0);
    const offsets = [];
    objects.forEach((parts, i) => {
      offsets.push(offset);
      for (const c of [ascii(`${i + 1} 0 obj\n`), ...parts, ascii("\nendobj\n")]) {
        chunks.push(c);
        offset += c.length;
      }
    });
    const size = objects.length + 1;
    const xref = ["xref", `0 ${size}`, "0000000000 65535 f "]
      .concat(offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n `))
      .join("\n");
    chunks.push(ascii(`${xref}\ntrailer\n<< /Size ${size} /Root 1 0 R >>\nstartxref\n${offset}\n%%EOF\n`));

    const bytes = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
    let at = 0;
    for (const c of chunks) {
      bytes.set(c, at);
      at += c.length;
    }
    return { ok: true, bytes };
  }

  const api = { imagePage, buildPdf };
  if (typeof module !== "undefined") module.exports = api;
  else globalThis.VagasPdf = api;
})();
