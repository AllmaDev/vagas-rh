# Spec — Gerador de vagas (job-opening posts)

Browser tool that fills the Allma Milazzo "vaga aberta" social posts the junior designer builds by hand. No build, no
dependency, no server: open `index.html`. UI text PT-BR; code English. Reference art: `test/fixtures/2026-12-09_*`
(job HAM1.400, copied from the operator's Desktop `job_exemplo`).

## 1. Data

1.1 A **vaga** = `{ cargo, area, loja, cidade, email, qrLink, qrImage }`. `cargo`, `loja` required (trimmed, ≤60 chars each);
`area`, `cidade` optional (≤40); `email` optional, when present must match `local@domain.tld`; `qrLink` optional (≤300), when present must pass
`validateLink` (§2.8); `qrImage` = uploaded PNG/JPEG as a data URL, kept by storage, not validated as text.
1.2 `validateVaga(v)` returns `{ ok: true, value }` (trimmed copy) or `{ ok: false, errors: [{ field, message }] }`
with PT-BR messages. Never throws on bad input (non-object → one error, field `"vaga"`).
1.3 A project = `{ job, link, vagas: [] }`; `link` = the registration link printed in the post. `job` is the job code used in file names (default `HAM1.400`).

## 2. Individual post (feed 1080×1080, story 1080×1920)

2.1 Header, 2 lines, uppercase: line 1 = `loja`; line 2 = `cidade + " CONTRATA"`. Without `cidade`: one line
`loja + " CONTRATA"`, wrapped to the header box.
2.2 Title = `cargo` uppercase, yellow, wrapped to the title box, max 2 lines. A short function word (DE, DA, DO, DAS, DOS,
E, EM, A, O, AO, COM, PARA) never ends a line: it is bound to the next word (reference: `VENDEDOR(A)` / `DE PEÇAS`
although `VENDEDOR(A) DE` fits). If it does not fit, the font shrinks in
steps of 2 px down to 60 % of the base size; still not fitting → warning, drawn anyway.
2.3 `area` present → outlined pill under the title with `area` uppercase.
2.4 "Também para pessoas com deficiência" line at a fixed position.
2.5 Contact: `email` present → text with bold runs: `Interessados devem enviar o currículo` / `para **email** com` /
`o assunto **"Cargo - Loja"**` (cargo in sentence case as typed). No `email` → link text
`Interessados cadastrar o currículo em:` / `**<link without protocol>**` plus the QR card. The link is one per project
(default `https://rh.grupoallmamilazzo.com.br/CadastroVagas`).
2.6 Text runs: `**x**` marks bold; `\n` forces a line break; words wrap at the box width, keeping run weights.
2.7 Story layout = feed layout scaled 1.17 from anchor feed (226,175) → story (170,597) (measured on the reference art:
header, title, pill, PCD line, contact, QR card all match within 3 px).
2.8 The QR is **per vaga**: the reference QR decodes to `https://rh.grupoallmamilazzo.com.br/Jobs/Index/199`, a
job-specific page, while the text prints the general link. Precedence: the vaga's uploaded image → QR generated from
the vaga's `qrLink` → QR generated from the project `link` (`qrTarget`). Generated in the browser: byte mode, smallest
version, level Q as in the reference, mask by penalty score.
`validateLink` trims, adds `https://` to a bare domain, accepts only http(s) with a dotted host and no spaces, and
returns `{ ok, url, display }` (display = no protocol). The encoder is checked bit for bit against the reference QR
(`test/fixtures/2026-12-09_qr-referencia-matriz.txt`).

## 3. List post (carousel, feed only)

3.1 Slide 1 frame: `lista-1-coluna.png` (1 column) or `lista-2-colunas.png` (2 columns). Headline, PCD line and
footer are baked into the frame.
3.2 Item = yellow triangle bullet, title bold, store line regular (`loja cidade`). Title: 2 columns → `cargo`, then
`(area)` on its own line; 1 column → `cargo (area)` on one line (reference `2026-12-09_lista-1-coluna-exemplo.png`).
3.3 2 columns: first column gets `ceil(n/2)` items. Items sit in rows shared by both columns: row k holds item k of
each column, is as tall as its taller item, and the shorter item is centred in the row (reference: right-hand
`Mecânico Automotivo` centred against left-hand 2-line `Jovem aprendiz (faturamento)`). The block is centred vertically in
its box. 2 columns: each column's content block is centred horizontally in its box. 1 column: left-aligned, bullet at
`box.x + padLeft` (39 px, measured), text after the bullet gap. Text is always left-aligned.
3.4 Group taller than the box inner height → everything scales down (step 0.05, floor 0.6); still too tall → warning.
3.5 Slide 2 "Como se candidatar?" is the fixed image `lista-como-se-candidatar.png`.

## 4. Layout control

4.1 Every text block has `x`, `y` (first baseline), `maxW`, `size`, `lh` (line height), `weight`. Defaults live in
`src/templates.js`; the UI edits them per format and saves overrides in the browser (best effort).
4.2 "Mostrar caixas" draws each block's bounding box on the preview, not in the exported PNG.

## 5. Output

5.1 PNG at native size. File name: `<job>_<NN>_<cargo-slug>_<feed|story>.png`, `NN` = 1-based row, 2 digits;
carousel: `<job>_carrossel_feed_01.png` / `_02.png`. Slug = lowercase, accents stripped, non-alphanumerics → `-`.
5.2 LinkedIn carousel PDF (list format only): one PDF, 2 pages — page 1 = slide 1 (vagas list, in the 1/2-column
choice on screen), page 2 = slide 2 "Como se candidatar?". Each page is 1080×1080 pt and holds the same pixels as the
PNG, lossless (RGB image, FlateDecode). File name: `<job>_carrossel_linkedin.pdf`. Built in the browser by
`src/pdf.js` (no dependency): `imagePage(rgba, w, h)` → page; `buildPdf(pages)` → `{ ok, bytes }` or `{ ok: false,
error }` for an empty or malformed page list.

## 6. Open questions

6.1 Closed 2026-12-09: the reference QR content is identified by re-encoding it bit for bit (see §2.8 test).
6.2 No list format for story exists in the reference art; not built.
