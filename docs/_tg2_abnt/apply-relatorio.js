const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const SRC_DOCX = process.argv[2];
const WORK = path.join(process.env.TEMP, 'tg2-folha-work');
const MEDIA = path.join(__dirname, '..', 'diagramas');
const OUT = path.join(__dirname, 'com-folha.docx');

function escXml(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
function unXml(s) {
  return s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"');
}
const WT = /<w:t(\s[^>]*)?>([\s\S]*?)<\/w:t>/g;
function paragraphText(pXml) {
  return [...pXml.matchAll(WT)].map((m) => unXml(m[2])).join('');
}
function setParagraphText(pXml, newText) {
  const delRe = /<w:del\b[\s\S]*?<\/w:del>|<w:moveFrom\b[\s\S]*?<\/w:moveFrom>/g;
  const segments = [];
  let last = 0;
  let m;
  while ((m = delRe.exec(pXml))) {
    if (m.index > last) segments.push({ visible: true, xml: pXml.slice(last, m.index) });
    segments.push({ visible: false, xml: m[0] });
    last = m.index + m[0].length;
  }
  if (last < pXml.length) segments.push({ visible: true, xml: pXml.slice(last) });
  const visibleXml = segments.filter((s) => s.visible).map((s) => s.xml).join('');
  const visibleRuns = [...visibleXml.matchAll(new RegExp(WT, 'g'))];
  const filledIndex = visibleRuns.findIndex((r) => unXml(r[2]).length > 0);
  let seenFilled = 0;
  let used = false;
  return segments
    .map((seg) => {
      if (!seg.visible) return seg.xml;
      return seg.xml.replace(new RegExp(WT, 'g'), (full, attrs, old) => {
        const isFilled = unXml(old).length > 0;
        if (isFilled) seenFilled += 1;
        const take = filledIndex < 0 ? !used : isFilled && seenFilled === 1;
        if (take && !used) {
          used = true;
          const needs = /^\s|\s$/.test(newText) || / {2}/.test(newText);
          let a = attrs || '';
          if (needs && !/xml:space=/.test(a)) a += ' xml:space="preserve"';
          return `<w:t${a}>${escXml(newText)}</w:t>`;
        }
        if (isFilled && used) return `<w:t${attrs || ''}></w:t>`;
        return full;
      });
    })
    .join('');
}

function removeTravessoes(text) {
  let s = text;
  let guard = 0;
  while (s.includes('\u2014') && guard++ < 12) {
    const a = s.indexOf('\u2014');
    const b = s.indexOf('\u2014', a + 1);
    if (b < 0) {
      s = `${s.slice(0, a).replace(/\s+$/, '')}, ${s.slice(a + 1).replace(/^\s+/, '')}`;
      break;
    }
    const inner = s.slice(a + 1, b).trim();
    const before = s.slice(0, a).replace(/\s+$/, '');
    const after = s.slice(b + 1).replace(/^\s+/, '');
    const gap = after.startsWith(',') || after.startsWith('.') ? '' : ' ';
    s = `${before} (${inner})${gap}${after}`;
  }
  s = s.replace(/documentação\s+\u2013\s+/g, 'documentação, ');
  s = s.replace(/(\d)\s*\u2013\s*(\d)/g, '$1 a $2');
  s = s.replace(/\s+\u2013\s+SP\b/g, ', SP');
  s = s.replace(/(Quadro \d+|APÊNDICE [A-Z]|Figura \d+)\s+\u2013\s+/g, '$1: ');
  s = s.replace(/\s+\u2013\s+/g, (match, offset, str) => (str.slice(0, offset).trimEnd().endsWith(')') ? ', ' : ': '));
  s = s.replace(/\u2013/g, ', ');
  s = s.replace(/\u2014/g, ', ');
  s = s.replace(/ +/g, ' ');
  s = s.replace(/\s+([,.;:!?])/g, '$1');
  s = s.replace(/\(\s+/g, '(');
  s = s.replace(/\s+\)/g, ')');
  return s.trim();
}

const DROP_CITES = ['GALLUP, 2020', 'WORLD HEALTH ORGANIZATION, 2019', 'COVEY, 2017'];

function transform(text) {
  if (/^(OMS\b|COVEY, S\. R\.|GALLUP\.|WORLD HEALTH ORGANIZATION\.)/.test(text)) return null;
  let s = text;
  s = s.replace(
    'A World Health Organization classifica o burnout como fenômeno ocupacional, com redução da eficácia profissional (WORLD HEALTH ORGANIZATION, 2019). ',
    '',
  );
  s = s.replace(
    ' Gallup (2020) associa carga ingerenciável a risco 2,2 vezes maior de burnout frequente e, entre quem já o experimenta, 63% mais chance de afastamento e 13% menos confiança no próprio desempenho.',
    '',
  );
  s = s.replace(', em linha com o comportamento proativo descrito por Covey (2017)', '');
  s = s.replace('para saúde mental, redução de qualidade', 'para redução de qualidade');
  s = s.replace('é causa identificada de burnout, rotatividade', 'é causa identificada de rotatividade');
  s = s.replace(
    'coerente com a classificação do burnout como fenômeno ocupacional evitável por gestão da demanda (WORLD HEALTH ORGANIZATION, 2019)',
    'em linha com a relação entre carga e desempenho (BRUGGEN, 2015)',
  );
  s = s.replace(
    'o esquema relacional isola organizações (organization_id) e armazena o domínio em JSONB (POSTGRESQL, 2026)',
    'o esquema relacional isola organizações (organization_id) e grava cada entidade em colunas próprias, com listas em tabelas filhas (POSTGRESQL, 2026)',
  );
  s = s.replace(
    'As tabelas de negócio têm organization_id; o payload de domínio é JSONB.',
    'As tabelas de negócio têm organization_id; cada entidade tem colunas próprias e as listas viram tabelas filhas.',
  );
  s = s.replace(
    'normalizar o esquema PostgreSQL além do snapshot JSONB, para múltiplas instâncias da API',
    'retirar o working set em memória para operar com várias instâncias da API',
  );
  s = s.replace(
    'a persistência ainda acoplada a um working set em memória (o PostgreSQL guarda o snapshot)',
    'a persistência ainda acoplada a um working set em memória (as tabelas relacionais são regravadas a partir desse conjunto)',
  );
  for (const cite of DROP_CITES) {
    s = s.split(`; ${cite}`).join('');
    s = s.split(`${cite}; `).join('');
    s = s.split(`(${cite})`).join('');
  }
  s = s.replace(/\(\s*;\s*/g, '(').replace(/;\s*\)/g, ')').replace(/\(\s*\)/g, '');
  if (/^Torna a sobrecarga visível/.test(s) && !/\d{4}/.test(s)) s = `${s} (BRUGGEN, 2015).`;
  if (/^Proteção contra sobrecarga silenciosa/.test(s) && !/\d{4}/.test(s)) s = `${s} (BRUGGEN, 2015).`;
  if (s === text && !/[\u2014\u2013]/.test(text)) return text;
  s = removeTravessoes(s);
  return s.replace(/ +/g, ' ').replace(/\s+([,.;:!?])/g, '$1').trim();
}

function pngSize(file) {
  const buf = fs.readFileSync(file);
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}
function fit(pxW, pxH, maxCx, maxCy) {
  const aspect = pxW / pxH;
  let cx = maxCx;
  let cy = Math.round(cx / aspect);
  if (cy > maxCy) {
    cy = maxCy;
    cx = Math.round(cy * aspect);
  }
  return { cx, cy };
}

const A = 'http://schemas.openxmlformats.org/drawingml/2006/main';
const PIC = 'http://schemas.openxmlformats.org/drawingml/2006/picture';

function pictureXml(tag, rid, name, docId, cx, cy, lockAspect) {
  return `<${tag} distT="0" distB="0" distL="0" distR="0">${
    tag === 'wp:anchor'
      ? '<wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="page"><wp:posOffset>0</wp:posOffset></wp:positionH><wp:positionV relativeFrom="page"><wp:posOffset>0</wp:posOffset></wp:positionV>'
      : ''
  }<wp:extent cx="${cx}" cy="${cy}"/><wp:effectExtent l="0" t="0" r="0" b="0"/>${
    tag === 'wp:anchor' ? '<wp:wrapNone/>' : ''
  }<wp:docPr id="${docId}" name="${name}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="${A}" noChangeAspect="${lockAspect}"/></wp:cNvGraphicFramePr><a:graphic xmlns:a="${A}"><a:graphicData uri="${PIC}"><pic:pic xmlns:pic="${PIC}"><pic:nvPicPr><pic:cNvPr id="${docId}" name="${name}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic>${
    tag === 'wp:anchor' ? '' : ''
  }</${tag}>`;
}

function inlinePara(rid, name, docId, cx, cy) {
  return `<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:before="120" w:after="40"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:docPr id="${docId}" name="${name}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="${A}" noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic xmlns:a="${A}"><a:graphicData uri="${PIC}"><pic:pic xmlns:pic="${PIC}"><pic:nvPicPr><pic:cNvPr id="${docId}" name="${name}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
}
function captionPara(text, bold, before, after) {
  return `<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:before="${before}" w:after="${after}"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/>${bold ? '<w:b/><w:bCs/>' : ''}<w:sz w:val="22"/><w:szCs w:val="22"/></w:rPr><w:t>${escXml(text)}</w:t></w:r></w:p>`;
}
function bodyPara(text) {
  return `<w:p><w:pPr><w:spacing w:before="120" w:after="80" w:line="276" w:lineRule="auto"/><w:jc w:val="both"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/><w:sz w:val="24"/><w:szCs w:val="24"/></w:rPr><w:t>${escXml(text)}</w:t></w:r></w:p>`;
}
function sectOnly(inner) {
  return `<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/>${inner}</w:pPr></w:p>`;
}

const MARGIN = '<w:pgMar w:bottom="1440" w:top="1440" w:left="1800" w:right="1440" w:header="708" w:footer="708"/>';
const FOOTER = '<w:footerReference r:id="rId7" w:type="default"/>';
const SECT_COVER = `<w:sectPr>${FOOTER}<w:pgSz w:h="16838" w:w="11906" w:orient="portrait"/>${MARGIN}<w:pgNumType w:start="1"/><w:type w:val="nextPage"/></w:sectPr>`;
const SECT_PORTRAIT = `<w:sectPr>${FOOTER}<w:pgSz w:h="16838" w:w="11906" w:orient="portrait"/>${MARGIN}<w:type w:val="nextPage"/></w:sectPr>`;
const SECT_LANDSCAPE = `<w:sectPr>${FOOTER}<w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/>${MARGIN}<w:type w:val="nextPage"/></w:sectPr>`;
const SECT_ZERO = `<w:sectPr><w:pgSz w:h="16838" w:w="11906" w:orient="portrait"/><w:pgMar w:bottom="0" w:top="0" w:left="0" w:right="0" w:header="0" w:footer="0"/><w:type w:val="nextPage"/></w:sectPr>`;

function p(xml) {
  return { type: 'p', xml };
}
function figureParts(rid, name, docId, cx, cy, caption) {
  return [
    p(inlinePara(rid, name, docId, cx, cy)),
    p(captionPara(caption, true, 40, 0)),
    p(captionPara('Fonte: Elaborado pelo autor (2026).', false, 0, 160)),
  ];
}
function landscapeParts(rid, name, docId, cx, cy, caption) {
  const bits = figureParts(rid, name, docId, cx, cy, caption);
  bits[2].xml = bits[2].xml.replace('</w:pPr>', `${SECT_LANDSCAPE}</w:pPr>`);
  return [p(sectOnly(SECT_PORTRAIT)), ...bits];
}

fs.rmSync(WORK, { recursive: true, force: true });
fs.mkdirSync(WORK, { recursive: true });
const q = (s) => s.replace(/'/g, "''");
execFileSync('powershell', [
  '-NoProfile',
  '-Command',
  `Add-Type -AssemblyName System.IO.Compression.FileSystem; [System.IO.Compression.ZipFile]::ExtractToDirectory('${q(SRC_DOCX)}', '${q(WORK)}')`,
]);

let xml = fs.readFileSync(path.join(WORK, 'word', 'document.xml'), 'utf8');
const open = xml.indexOf('<w:body');
const openEnd = xml.indexOf('>', open) + 1;
const close = xml.lastIndexOf('</w:body>');
const prefix = xml.slice(0, openEnd);
let body = xml.slice(openEnd, close);
const suffix = xml.slice(close);

const parts = [];
const re = /<w:p\b[\s\S]*?<\/w:p>/g;
let last = 0;
let mm;
while ((mm = re.exec(body))) {
  if (mm.index > last) parts.push({ type: 'raw', xml: body.slice(last, mm.index) });
  parts.push({ type: 'p', xml: mm[0] });
  last = mm.index + mm[0].length;
}
if (last < body.length) parts.push({ type: 'raw', xml: body.slice(last) });

let changed = 0;
let dropped = 0;
const kept = [];
for (const part of parts) {
  if (part.type !== 'p') {
    kept.push(part);
    continue;
  }
  const text = paragraphText(part.xml);
  const next = text ? transform(text) : text;
  if (next === null) {
    dropped += 1;
    continue;
  }
  if (next !== text) {
    part.xml = setParagraphText(part.xml, next);
    changed += 1;
  }
  kept.push(part);
}
parts.length = 0;
parts.push(...kept);

const tail = [...parts].reverse().find((part) => part.type === 'raw' && part.xml.includes('<w:sectPr'));
if (!tail) throw new Error('sectPr final não encontrado');
tail.xml = tail.xml.replace(/<w:pgNumType w:start="1"\/>/, '');

function findText(pred) {
  const i = parts.findIndex((part) => part.type === 'p' && pred(paragraphText(part.xml), part.xml));
  if (i < 0) throw new Error(`âncora não encontrada: ${pred}`);
  return i;
}
const iArch = findText((t) => t.includes('é em camadas, em monorepo'));
const iModel = findText((t) => t.startsWith('consents:'));
const iUse = findText((t) => t.startsWith('A visão de casos de uso identifica'));
const iResumo = findText((t, xml) => t === 'RESUMO' && /Heading1/.test(xml));

const portraitMaxCx = 5502910;
const portraitMaxCy = 6400000;
const landMaxCx = 8634730;
const landMaxCy = 4600000;
const gestorPx = pngSize(path.join(MEDIA, 'casos-uso-gestor.png'));
const colabPx = pngSize(path.join(MEDIA, 'casos-uso-colaborador.png'));
const erPx = pngSize(path.join(MEDIA, 'relacionamento-banco.png'));
const classPx = pngSize(path.join(MEDIA, 'diagrama-classes.png'));
const gFit = fit(gestorPx.w, gestorPx.h, portraitMaxCx, portraitMaxCy);
const cFit = fit(colabPx.w, colabPx.h, portraitMaxCx, portraitMaxCy);
const eFit = fit(erPx.w, erPx.h, landMaxCx, landMaxCy);
const kFit = fit(classPx.w, classPx.h, landMaxCx, landMaxCy);

const classBlock = [
  p(bodyPara('A Figura 4 apresenta o diagrama de classes do domínio compartilhado entre o aplicativo e a API.')),
  ...landscapeParts('rId12', 'diagrama-classes.png', 24, kFit.cx, kFit.cy, 'Figura 4: Diagrama de classes do domínio'),
];
const erBlock = [
  p(bodyPara('A Figura 3 apresenta o diagrama de relacionamentos das tabelas principais do PostgreSQL.')),
  ...landscapeParts('rId11', 'relacionamento-banco.png', 23, eFit.cx, eFit.cy, 'Figura 3: Diagrama de relacionamentos do banco de dados'),
];
const useBlock = [
  p(bodyPara('A Figura 1 reúne os casos de uso do gestor. A Figura 2 reúne os casos de uso do colaborador.')),
  ...figureParts('rId9', 'casos-uso-gestor.png', 21, gFit.cx, gFit.cy, 'Figura 1: Diagrama de casos de uso do gestor'),
  ...figureParts('rId10', 'casos-uso-colaborador.png', 22, cFit.cx, cFit.cy, 'Figura 2: Diagrama de casos de uso do colaborador'),
];

parts.splice(iArch + 1, 0, ...classBlock);
parts.splice(iModel + 1, 0, ...erBlock);
parts.splice(iUse + 1, 0, ...useBlock);

const resumoAt = parts.findIndex((part) => part.type === 'p' && paragraphText(part.xml) === 'RESUMO' && /Heading1/.test(part.xml));
const breakAt = resumoAt - 1;
if (breakAt < 0 || !/w:type="page"/.test(parts[breakAt].xml)) {
  throw new Error(`quebra de página antes do RESUMO não encontrada em ${breakAt}`);
}
parts[breakAt] = p(sectOnly(SECT_COVER));
const pageCx = 11906 * 635;
const pageCy = 16838 * 635;
const approval = `<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/>${SECT_ZERO}</w:pPr><w:r><w:drawing><wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="251659264" behindDoc="0" locked="0" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="page"><wp:posOffset>0</wp:posOffset></wp:positionH><wp:positionV relativeFrom="page"><wp:posOffset>0</wp:posOffset></wp:positionV><wp:extent cx="${pageCx}" cy="${pageCy}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapNone/><wp:docPr id="20" name="folha-aprovacao.png"/><wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="${A}" noChangeAspect="0"/></wp:cNvGraphicFramePr><a:graphic xmlns:a="${A}"><a:graphicData uri="${PIC}"><pic:pic xmlns:pic="${PIC}"><pic:nvPicPr><pic:cNvPr id="20" name="folha-aprovacao.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rId8"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${pageCx}" cy="${pageCy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:anchor></w:drawing></w:r></w:p>`;
parts.splice(resumoAt, 0, p(approval));

xml = prefix + parts.map((part) => part.xml).join('') + suffix;
fs.writeFileSync(path.join(WORK, 'word', 'document.xml'), xml, 'utf8');

fs.copyFileSync(path.join(MEDIA, 'folha-aprovacao.png'), path.join(WORK, 'word', 'media', 'folha-aprovacao.png'));
fs.copyFileSync(path.join(MEDIA, 'casos-uso-gestor.png'), path.join(WORK, 'word', 'media', 'casos-uso-gestor.png'));
fs.copyFileSync(path.join(MEDIA, 'casos-uso-colaborador.png'), path.join(WORK, 'word', 'media', 'casos-uso-colaborador.png'));
fs.copyFileSync(path.join(MEDIA, 'relacionamento-banco.png'), path.join(WORK, 'word', 'media', 'relacionamento-banco.png'));
fs.copyFileSync(path.join(MEDIA, 'diagrama-classes.png'), path.join(WORK, 'word', 'media', 'diagrama-classes.png'));

const relsPath = path.join(WORK, 'word', '_rels', 'document.xml.rels');
let rels = fs.readFileSync(relsPath, 'utf8');
const additions = [
  ['rId8', 'media/folha-aprovacao.png'],
  ['rId9', 'media/casos-uso-gestor.png'],
  ['rId10', 'media/casos-uso-colaborador.png'],
  ['rId11', 'media/relacionamento-banco.png'],
  ['rId12', 'media/diagrama-classes.png'],
]
  .map(
    ([id, target]) =>
      `<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="${target}"/>`,
  )
  .join('');
rels = rels.replace('</Relationships>', `${additions}</Relationships>`);
fs.writeFileSync(relsPath, rels, 'utf8');

if (fs.existsSync(OUT)) fs.unlinkSync(OUT);
execFileSync('powershell', [
  '-NoProfile',
  '-Command',
  `Add-Type -AssemblyName System.IO.Compression.FileSystem; if (Test-Path -LiteralPath '${q(OUT)}') { Remove-Item -LiteralPath '${q(OUT)}' -Force }; [System.IO.Compression.ZipFile]::CreateFromDirectory('${q(WORK)}', '${q(OUT)}')`,
]);

const check = paragraphText(xml);
const bad = ['GALLUP', 'COVEY', 'WORLD HEALTH', 'OMS ', '\u2014', '\u2013', 'JSONB', 'burnout'];
const left = bad.filter((token) => check.includes(token));
console.log(JSON.stringify({ changed, dropped, out: OUT, left, figures: check.includes('Figura 4:'), resumo: true }, null, 2));
