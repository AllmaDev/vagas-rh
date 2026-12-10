# Gerador de vagas — Allma Milazzo

Monta os posts de "vaga aberta" (feed, story e carrossel) no padrão do job HAM1.400. Sem instalação: abra
`index.html` no Edge ou no Chrome (duplo clique). Funciona offline; imagens e fonte já estão dentro da pasta.

## Como usar

1. **Código do job** (canto superior): entra no nome dos arquivos, ex. `HAM1.400_03_jovem-aprendiz_feed.png`.
2. **Vagas**: uma linha por vaga. Clique na vaga para editar.
   - *Cargo* e *Loja* são obrigatórios. *Cidade* vai na 2ª linha do cabeçalho ("JAÚ CONTRATA").
   - *Área* (opcional) vira a pílula amarela no individual e "(área)" na lista.
   - *E-mail* preenchido = peça com "enviar o currículo para…"; vazio = link + QR Code.
   - *QR Code desta vaga*: cole o link da página da vaga (ex. `rh.grupoallmamilazzo.com.br/Jobs/Index/199`) e o QR
     é gerado na hora, ou envie o PNG pronto (a imagem tem prioridade). Sem nenhum dos dois, o QR aponta para o
     *Link de cadastro*, que é também o link escrito no post.
3. **Individual**: escolha Feed ou Story, confira a prévia e baixe. "Todas as vagas" baixa feed + story de cada uma
   (o navegador pode pedir permissão para vários downloads — aceite).
4. **Lista (carrossel)**: 1 coluna (alinhada à esquerda, área na mesma linha) ou 2 colunas, com todas as vagas; o slide 2 ("Como se candidatar?") é fixo.
   "Carrossel (2 PNGs)" baixa os dois slides como imagem; "PDF para LinkedIn (2 páginas)" baixa um único PDF com
   os dois slides, pronto para post de documento (carrossel) no LinkedIn.
5. **Ajustar layout**: mude posição (x, y), largura da caixa (maxW), tamanho da fonte, entrelinha (lh) e espaçamento
   entre letras (track) de cada bloco. "Mostrar caixas" desenha as caixas na prévia (não sai no PNG). Os ajustes ficam
   salvos neste navegador; "Restaurar padrão" volta ao original.

Avisos amarelos abaixo da prévia indicam texto reduzido para caber, campos inválidos ou lista cheia.

## Para quem mantém (EN)

Spec `docs/spec.md`. Test `npm test` (Node ≥ 20, no dependencies). Modules in `src/` follow the workspace wrapper
convention. After changing anything in `assets/` or the font, run `node tools/embed-assets.js` (a test fails until you
do): images are embedded as data URIs because `file://` images taint the canvas and block PNG export.
