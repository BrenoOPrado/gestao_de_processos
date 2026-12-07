const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const docx = path.join(__dirname, 'com-folha.docx');
const tmp = path.join(process.env.TEMP, 'tg2-folha-check');
fs.rmSync(tmp, { recursive: true, force: true });
const q = (s) => s.replace(/'/g, "''");
execFileSync('powershell', [
  '-NoProfile',
  '-Command',
  `Add-Type -AssemblyName System.IO.Compression.FileSystem; [System.IO.Compression.ZipFile]::ExtractToDirectory('${q(docx)}', '${q(tmp)}')`,
]);
const xml = fs.readFileSync(path.join(tmp, 'word', 'document.xml'), 'utf8');
const WT = /<w:t(\s[^>]*)?>([\s\S]*?)<\/w:t>/g;
const un = (s) => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
const paras = [];
for (const m of xml.matchAll(/<w:p\b[\s\S]*?<\/w:p>/g)) {
  const t = [...m[0].matchAll(WT)].map((x) => un(x[2])).join('');
  const sect = /<w:sectPr/.test(m[0]);
  const img = /r:embed="(rId\d+)"/.test(m[0]) ? m[0].match(/r:embed="(rId\d+)"/)[1] : '';
  if (t.trim() || sect || img) paras.push(`${sect ? '[SECT] ' : ''}${img ? '[' + img + '] ' : ''}${t}`);
}
const interesting = paras.filter((t, i) => i < 55 || /Figura|RESUMO|casos de uso|consents|camadas, em monorepo|REFER|GALLUP|—|–|JSONB|OMS/.test(t));
fs.writeFileSync(path.join(__dirname, 'check-folha.txt'), paras.join('\n'), 'utf8');
console.log(interesting.join('\n'));
console.log('--- counts', paras.length, 'sect', (xml.match(/<w:sectPr/g) || []).length, 'embed', (xml.match(/r:embed=/g) || []).length);
const rels = fs.readFileSync(path.join(tmp, 'word', '_rels', 'document.xml.rels'), 'utf8');
console.log(rels.includes('folha-aprovacao'), rels.includes('diagrama-classes'));
