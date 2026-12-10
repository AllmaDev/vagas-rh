(() => {
  "use strict";
  // spec §1, §2.1–2.5, §3.2, §5.1 — vaga data and the texts derived from it. Pure, no DOM.

  const LIMITS = { cargo: 60, loja: 60, area: 40, cidade: 40, email: 120, qrLink: 300 };
  const REQUIRED = ["cargo", "loja"];
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const LINK = "https://rh.grupoallmamilazzo.com.br/CadastroVagas";
  const HOST_RE = /^[a-z0-9-]+(\.[a-z0-9-]+)+(:\d+)?$/i;

  // spec §2.8 — http(s) only, bare domains get https://, no spaces, dotted host.
  function validateLink(input) {
    const bad = { ok: false, error: "Link inválido: use algo como rh.grupoallmamilazzo.com.br/Jobs/Index/199." };
    if (typeof input !== "string") return bad;
    let text = input.trim();
    if (text === "" || /\s/.test(text)) return bad;
    if (!/^[a-z][a-z0-9+.-]*:/i.test(text)) text = `https://${text}`;
    const m = /^(https?):\/\/([^/?#]+)(.*)$/i.exec(text);
    if (!m || !HOST_RE.test(m[2])) return bad;
    return { ok: true, url: text, display: text.replace(/^https?:\/\//i, "") };
  }

  function qrTarget(v, projectLink) {
    const own = v.qrLink ? validateLink(v.qrLink) : null;
    if (own && own.ok) return own.url;
    const project = validateLink(projectLink);
    return project.ok ? project.url : null;
  }

  function validateVaga(input) {
    if (input === null || typeof input !== "object" || Array.isArray(input)) {
      return { ok: false, errors: [{ field: "vaga", message: "Dados da vaga inválidos." }] };
    }
    const errors = [];
    const value = {};
    for (const field of Object.keys(LIMITS)) {
      const raw = input[field] === undefined || input[field] === null ? "" : input[field];
      if (typeof raw !== "string") {
        errors.push({ field, message: `Campo "${field}" deve ser texto.` });
        continue;
      }
      const v = raw.trim();
      if (REQUIRED.includes(field) && v === "") errors.push({ field, message: `Campo "${field}" é obrigatório.` });
      else if (v.length > LIMITS[field]) {
        errors.push({ field, message: `Campo "${field}" passa de ${LIMITS[field]} caracteres.` });
      } else if (field === "email" && v !== "" && !EMAIL_RE.test(v)) {
        errors.push({ field, message: "E-mail inválido." });
      } else if (field === "qrLink" && v !== "" && !validateLink(v).ok) {
        errors.push({ field, message: "Link do QR Code inválido." });
      }
      value[field] = v;
    }
    return errors.length ? { ok: false, errors } : { ok: true, value };
  }

  const upper = (s) => s.toLocaleUpperCase("pt-BR");

  function headerText(v) {
    return v.cidade ? `${upper(v.loja)}\n${upper(v.cidade)} CONTRATA` : `${upper(v.loja)} CONTRATA`;
  }

  // spec §2.2: a short function word never ends a title line — glue it to the next word.
  const GLUE_RE = /(^|\s)(DE|DA|DO|DAS|DOS|E|EM|A|O|AO|COM|PARA) +(?=\S)/g;
  const titleText = (v) => upper(v.cargo).replace(GLUE_RE, "$1$2 ");
  const contactKind = (v) => (v.email ? "email" : "qr");

  function contactText(v, link = LINK) {
    if (v.email) {
      return (
        `Interessados devem enviar o currículo\npara **${v.email}** com\n` +
        `o assunto **"${v.cargo} - ${v.loja}"**`
      );
    }
    const shown = validateLink(link);
    return `Interessados cadastrar o currículo em:\n**${shown.ok ? shown.display : link}**`;
  }

  // spec §3.2 — 2 columns put "(area)" on its own line; 1 column keeps it inline.
  function listItem(v, opts) {
    const sep = opts && opts.inlineArea ? " " : "\n";
    return {
      title: v.area ? `${v.cargo}${sep}(${v.area})` : v.cargo,
      store: v.cidade ? `${v.loja} ${v.cidade}` : v.loja,
    };
  }

  function slug(s) {
    const out = String(s)
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
    return out || "vaga";
  }

  // Job code keeps dots (HAM1.400) but loses anything a file system rejects.
  const safeJob = (job) => String(job || "").trim().replace(/[^A-Za-z0-9._-]/g, "-") || "vagas";
  const pad2 = (n) => String(n).padStart(2, "0");

  function fileName(job, index, cargo, format) {
    return `${safeJob(job)}_${pad2(index + 1)}_${slug(cargo)}_${format}.png`;
  }

  function carouselFileName(job, slide) {
    return `${safeJob(job)}_carrossel_feed_${pad2(slide)}.png`;
  }

  const carouselPdfName = (job) => `${safeJob(job)}_carrossel_linkedin.pdf`; // spec §5.2

  const api = {
    validateVaga, validateLink, qrTarget, headerText, titleText, contactKind, contactText, listItem,
    slug, fileName, carouselFileName, carouselPdfName, LINK,
  };
  if (typeof module !== "undefined") module.exports = api;
  else globalThis.VagasModel = api;
})();
