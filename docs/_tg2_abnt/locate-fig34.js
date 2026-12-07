const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const src = process.argv[2];
const tmp = path.join(process.env.TEMP, 'tg2-fig34-src');
fs.rmSync(tmp, { recursive: true, force: true });
fs.mkdirSync(tmp, { recursive: true });
const q = (s) => s.replace(/'/g, "''");
execFileSync('powershell', ['-NoProfile', '-Command',
  `Add-Type -AssemblyName System.IO.Compression.FileSystem; [System.IO.Compression.ZipFile]::ExtractToDirectory('${q(src)}', '${q(tmp)}')`]);
const xml = fs.readFileSync(path.join(tmp, 'word', 'document.xml'), 'utf8');
const WT = /<w:t(\s[^>]*)?>([\s\S]*?)<\/w:t>/g;
const un = (s) => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
let i = 0;
for (const m of xml.matchAll(/<w:p\b[\s\S]*?<\/w:p>/g)) {
  const t = [...m[0].matchAll(WT)].map((x) => un(x[2])).join('');
  const sect = /<w:sectPr/.test(m[0]);
  const land = /landscape/.test(m[0]);
  const embed = (m[0].match(/r:embed="(rId\d+)"/) || [])[1] || '';
  if (sect || embed || /Figura [34]/.test(t)) {
    console.log(String(i).padStart(4), land ? 'LAND' : sect ? 'SECT' : '    ', embed.padEnd(6), t.slice(0, 110));
  }
  i += 1;
}
console.log('paragraphs', i, 'landscape', (xml.match(/landscape/g) || []).length);
console.log('tmp', tmp);
