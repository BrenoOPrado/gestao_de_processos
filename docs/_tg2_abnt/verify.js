const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const tmp = path.join(process.env.TEMP, 'tg2-abnt-verify');
fs.rmSync(tmp, { recursive: true, force: true });
const docx = path.join(__dirname, 'atualizado.docx').replace(/'/g, "''");
execFileSync('powershell', [
  '-NoProfile',
  '-Command',
  `Add-Type -AssemblyName System.IO.Compression.FileSystem; [System.IO.Compression.ZipFile]::ExtractToDirectory('${docx}', '${tmp.replace(/'/g, "''")}')`,
]);
const xml = fs.readFileSync(path.join(tmp, 'word', 'document.xml'), 'utf8');
const paras = [];
for (const chunk of xml.split(/<w:p[ >]/).slice(1)) {
  const text = [...chunk.matchAll(/<w:t(\s[^>]*)?>([\s\S]*?)<\/w:t>/g)]
    .map((m) => m[2].replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>'))
    .join('');
  const heading1 = /<w:pStyle w:val="Heading1"/.test(chunk) || /<w:pStyle w:val="Titulo1"/.test(chunk);
  if (text.trim()) paras.push({ text, heading1 });
}
const texts = paras.map((p) => p.text);
const refIdx = paras.findIndex((p) => p.text === 'REFERÊNCIAS' && p.heading1);
const appIdx = paras.findIndex((p) => p.text.startsWith('APÊNDICE A') && p.heading1);
const refs = texts.slice(refIdx + 1, appIdx);
const needles = [
  { n: '(SOMMERVILLE, 2011', ok: true },
  { n: '(GALLUP, 2020', ok: true },
  { n: '(WORLD HEALTH ORGANIZATION, 2019)', ok: true },
  { n: '(WHO, 2019)', ok: false },
  { n: '(BRASIL, 2018)', ok: true },
  { n: '(KRUCHTEN, 2004)', ok: true },
  { n: '(KUNG; ROBINSON, 1981)', ok: true },
  { n: '(ASSOCIAÇÃO BRASILEIRA DE NORMAS TÉCNICAS, 2023)', ok: true },
  { n: 'NBR 10520', ok: true },
  { n: 'ABNT NBR 6023', ok: true },
  { n: 'CHIAVENATO, I.', ok: true },
  { n: 'COVEY, S. R.', ok: true },
  { n: 'Lei nº 13.709', ok: true },
  { n: '(GALLUP, 2020; BRUGGEN, 2015)', ok: true },
  { n: 'Onboarding acelerado', ok: true },
  { n: '1 INTRODUÇÃO', ok: true },
  { n: '7 CONSIDERAÇÕES FINAIS', ok: true },
];
const report = needles.map((x) => ({
  needle: x.n,
  found: texts.some((t) => t.includes(x.n)),
  expect: x.ok,
}));
const i65 = texts.findIndex((t) => t.includes('6.5.1 Benef'));
fs.writeFileSync(path.join(__dirname, 'atualizado.txt'), texts.join('\n'), 'utf8');
console.log(JSON.stringify({
  paragraphs: texts.length,
  refs: refs.length,
  firstRef: refs[0],
  lastRef: refs.at(-1),
  section65: texts.slice(Math.max(0, i65), i65 + 16),
  report,
}, null, 2));
console.log('--- REFS ---');
refs.forEach((r, i) => console.log(String(i + 1).padStart(2, '0'), r.slice(0, 100)));
