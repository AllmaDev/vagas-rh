(() => {
  "use strict";
  // spec §1, §2.1–2.5, §3.2, §5.1 — vaga data and the texts derived from it. Pure, no DOM.

  const LIMITS = { cargo: 60, loja: 60, area: 40, cidade: 40, email: 120 };
  const REQUIRED = ["cargo", "loja"];
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const LINK = "rh.grupoallmamilazzo.com.br/CadastroVagas";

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

  function contactText(v) {
    if (v.email) {
      return (
        `Interessados devem enviar o currículo\npara **${v.email}** com\n` +
        `o assunto **"${v.cargo} - ${v.loja}"**`
      );
    }
    return `Interessados cadastrar o currículo em:\n**${LINK}**`;
  }

  function listItem(v) {
    return {
      title: v.area ? `${v.cargo}\n(${v.area})` : v.cargo,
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

  const api = { validateVaga, headerText, titleText, contactKind, contactText, listItem, slug, fileName, carouselFileName, LINK };
  if (typeof module !== "undefined") module.exports = api;
  else globalThis.VagasModel = api;
})();
