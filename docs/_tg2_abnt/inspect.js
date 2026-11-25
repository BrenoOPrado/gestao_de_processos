const fs = require('fs');
const path = require('path');

const xml = fs.readFileSync(path.join(__dirname, 'document.xml'), 'utf8');
function unescapeXml(s) {
  return s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"');
}
const paras = [];
for (const p of xml.split(/<w:p[ >]/).slice(1)) {
  const text = [...p.matchAll(/<w:t(?: [^>]*)?>([\s\S]*?)<\/w:t>/g)].map((m) => unescapeXml(m[1])).join('');
  if (text.trim()) paras.push(text);
}
const i = paras.findIndex((t) => t.includes('6.5.1 Benef'));
console.log('idx', i);
console.log(paras.slice(Math.max(0, i - 2), i + 25).join('\n---\n'));
console.log('--- cited bullets ---');
console.log(paras.filter((t) => /GALLUP, 2020; BRUGGEN|LAUDON; LAUDON, 2014; CHIAVENATO, 2014\)/.test(t)).join('\n'));
console.log('count Distribuição justa cited', paras.filter((t) => t.includes('Distribuição justa') && t.includes('GALLUP')).length);
console.log('count Onboarding', paras.filter((t) => t.includes('Onboarding acelerado')).length);
console.log('count Reconhecimento objetivo', paras.filter((t) => t.includes('Reconhecimento objetivo')).length);
