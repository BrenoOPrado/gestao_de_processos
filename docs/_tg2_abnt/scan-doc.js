const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const src = process.argv[2];
const tmp = path.join(process.env.TEMP, 'tg2-edit-scan');
fs.rmSync(tmp, { recursive: true, force: true });
fs.mkdirSync(tmp, { recursive: true });
const esc = (s) => s.replace(/'/g, "''");
execFileSync('powershell', [
  '-NoProfile', '-Command',
  `Add-Type -AssemblyName System.IO.Compression.FileSystem; [System.IO.Compression.ZipFile]::ExtractToDirectory('${esc(src)}', '${esc(tmp)}')`,
]);
const xml = fs.readFileSync(path.join(tmp, 'word', 'document.xml'), 'utf8');
function unescapeXml(s) {
  return s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"');
}
const WT = /<w:t(\s[^>]*)?>([\s\S]*?)<\/w:t>/g;
const paras = [...xml.matchAll(/<w:p\b[\s\S]*?<\/w:p>/g)];
let page = 1;
const lines = [];
paras.forEach((m, i) => {
  const p = m[0];
  const text = [...p.matchAll(WT)].map((x) => unescapeXml(x[2])).join('');
  const breaks = (p.match(/<w:br[^>]*w:type="page"/g) || []).length + (p.match(/<w:lastRenderedPageBreak\/>/g) || []).length;
  const style = (p.match(/<w:pStyle w:val="([^"]+)"/) || [])[1] || '';
  if (text.trim() || breaks) {
    lines.push(`p${String(page).padStart(2, '0')} #${String(i).padStart(4, '0')} [${style}] ${text.replace(/\s+/g, ' ').slice(0, 160)}${breaks ? '  <<BREAK>>' : ''}`);
  }
  page += breaks;
});
fs.writeFileSync(path.join(__dirname, 'scan-pages.txt'), lines.join('\n'), 'utf8');

const dash = [];
paras.forEach((m, i) => {
  const text = [...m[0].matchAll(WT)].map((x) => unescapeXml(x[2])).join('');
  if (/[—–]/.test(text)) dash.push(`${i}\t${text}`);
});
fs.writeFileSync(path.join(__dirname, 'scan-dashes.txt'), dash.join('\n\n'), 'utf8');
console.log('paragraphs', paras.length, 'pagesApprox', page, 'dashes', dash.length);
console.log('psych', (xml.match(/GALLUP|COVEY|WORLD HEALTH|WHO,|BRUGGEN|psicolog/gi) || []).length);
console.log('sect', (xml.match(/<w:sectPr[\s\S]*?<\/w:sectPr>/g) || []).map((s) => s.slice(0, 400)));
console.log(lines.slice(0, 40).join('\n'));
