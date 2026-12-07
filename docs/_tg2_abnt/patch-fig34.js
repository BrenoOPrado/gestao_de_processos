const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const SRC = process.argv[2];
const MEDIA = path.join(__dirname, '..', 'diagramas');
const WORK = path.join(process.env.TEMP, 'tg2-fig34-src');
const OUT = path.join(__dirname, 'com-figuras.docx');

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
  const runs = [...pXml.matchAll(WT)];
  const filled = runs.findIndex((r) => unXml(r[2]).length > 0);
  let seen = 0;
  let used = false;
  return pXml.replace(WT, (full, attrs, old) => {
    const isFilled = unXml(old).length > 0;
    if (isFilled) seen += 1;
    const take = filled < 0 ? !used : isFilled && seen === 1;
    if (take && !used) {
      used = true;
      return `<w:t${attrs || ''}>${escXml(newText)}</w:t>`;
    }
    if (isFilled && used) return `<w:t${attrs || ''}></w:t>`;
    return full;
  });
}
function pngSize(file) {
  const buf = fs.readFileSync(file);
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}
function fit(file) {
  const { w, h } = pngSize(file);
  const cx = 5502910;
  const cy = Math.round((cx * h) / w);
  if (cy > 7900000) throw new Error(`imagem alta demais ${file} ${cy}`);
  return { cx, cy };
}
const A = 'http://schemas.openxmlformats.org/drawingml/2006/main';
const PIC = 'http://schemas.openxmlformats.org/drawingml/2006/picture';
function inlinePara(rid, name, docId, cx, cy) {
  return `<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:before="200" w:after="40"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:docPr id="${docId}" name="${name}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="${A}" noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic xmlns:a="${A}"><a:graphicData uri="${PIC}"><pic:pic xmlns:pic="${PIC}"><pic:nvPicPr><pic:cNvPr id="${docId}" name="${name}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
}

function splitBody(xml) {
  const open = xml.indexOf('<w:body');
  const openEnd = xml.indexOf('>', open) + 1;
  const close = xml.lastIndexOf('</w:body>');
  return { prefix: xml.slice(0, openEnd), body: xml.slice(openEnd, close), suffix: xml.slice(close) };
}
function splitParagraphs(body) {
  const parts = [];
  const re = /<w:p\b[\s\S]*?<\/w:p>/g;
  let last = 0;
  let m;
  while ((m = re.exec(body))) {
    if (m.index > last) parts.push({ type: 'raw', xml: body.slice(last, m.index) });
    parts.push({ type: 'p', xml: m[0] });
    last = m.index + m[0].length;
  }
  if (last < body.length) parts.push({ type: 'raw', xml: body.slice(last) });
  return parts;
}
function prevP(parts, i) {
  for (let k = i - 1; k >= 0; k -= 1) if (parts[k].type === 'p') return k;
  return -1;
}
function nextP(parts, i) {
  for (let k = i + 1; k < parts.length; k += 1) if (parts[k].type === 'p') return k;
  return -1;
}

const fig3 = ['relacionamento-1.png', 'relacionamento-2.png', 'relacionamento-3.png', 'relacionamento-4.png'];
const fig4 = ['classes-1.png', 'classes-2.png', 'classes-3.png'];

let xml = fs.readFileSync(path.join(WORK, 'word', 'document.xml'), 'utf8');
const { prefix, body, suffix } = splitBody(xml);
const parts = splitParagraphs(body);

function expand(captionStart, files, relIds, docStart) {
  const captionIdx = parts.findIndex((p) => p.type === 'p' && paragraphText(p.xml).startsWith(captionStart));
  if (captionIdx < 0) throw new Error(`legenda não encontrada: ${captionStart}`);
  const imageIdx = prevP(parts, captionIdx);
  const fonteIdx = nextP(parts, captionIdx);
  if (!/r:embed=/.test(parts[imageIdx].xml)) throw new Error(`imagem não encontrada antes de ${captionStart}`);
  if (!paragraphText(parts[fonteIdx].xml).startsWith('Fonte:')) throw new Error(`fonte não encontrada depois de ${captionStart}`);
  parts[fonteIdx].xml = parts[fonteIdx].xml.replace(/<w:sectPr[\s\S]*?<\/w:sectPr>/, '');
  const first = path.join(MEDIA, files[0]);
  const firstFit = fit(first);
  const firstRid = relIds[0];
  parts[imageIdx].xml = inlinePara(firstRid, files[0], docStart, firstFit.cx, firstFit.cy);
  const captionXml = parts[captionIdx].xml;
  const captionText = paragraphText(captionXml);
  const fonteXml = parts[fonteIdx].xml;
  const extra = [];
  files.slice(1).forEach((file, i) => {
    const sized = fit(path.join(MEDIA, file));
    extra.push({ type: 'p', xml: inlinePara(relIds[i + 1], file, docStart + i + 1, sized.cx, sized.cy) });
    extra.push({ type: 'p', xml: setParagraphText(captionXml, `${captionText} (continua)`) });
    extra.push({ type: 'p', xml: setParagraphText(fonteXml, 'Fonte: Elaborado pelo autor (2026).') });
  });
  parts.splice(fonteIdx + 1, 0, ...extra);
}

expand('Figura 4:', fig4, ['rId12', 'rId14', 'rId15'], 50);
expand('Figura 3:', fig3, ['rId11', 'rId16', 'rId17', 'rId18'], 40);

xml = prefix + parts.map((p) => p.xml).join('') + suffix;
if (/landscape/.test(xml)) throw new Error('ainda há página horizontal');
fs.writeFileSync(path.join(WORK, 'word', 'document.xml'), xml, 'utf8');

const mediaDir = path.join(WORK, 'word', 'media');
for (const file of [...fig3, ...fig4]) fs.copyFileSync(path.join(MEDIA, file), path.join(mediaDir, file));

const relsPath = path.join(WORK, 'word', '_rels', 'document.xml.rels');
let rels = fs.readFileSync(relsPath, 'utf8');
rels = rels.replace('Target="media/relacionamento-banco.png"', 'Target="media/relacionamento-1.png"');
rels = rels.replace('Target="media/diagrama-classes.png"', 'Target="media/classes-1.png"');
const add = [
  ['rId14', 'media/classes-2.png'],
  ['rId15', 'media/classes-3.png'],
  ['rId16', 'media/relacionamento-2.png'],
  ['rId17', 'media/relacionamento-3.png'],
  ['rId18', 'media/relacionamento-4.png'],
]
  .map(([id, target]) => `<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="${target}"/>`)
  .join('');
if (rels.includes('rId14')) throw new Error('rId14 já existe');
rels = rels.replace('</Relationships>', `${add}</Relationships>`);
fs.writeFileSync(relsPath, rels, 'utf8');

if (fs.existsSync(OUT)) fs.unlinkSync(OUT);
const q = (s) => s.replace(/'/g, "''");
execFileSync('powershell', ['-NoProfile', '-Command',
  `Add-Type -AssemblyName System.IO.Compression.FileSystem; if (Test-Path -LiteralPath '${q(OUT)}') { Remove-Item -LiteralPath '${q(OUT)}' -Force }; [System.IO.Compression.ZipFile]::CreateFromDirectory('${q(WORK)}', '${q(OUT)}')`]);
console.log(OUT);
