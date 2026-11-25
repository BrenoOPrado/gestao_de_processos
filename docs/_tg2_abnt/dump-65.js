const fs = require('fs');
const path = require('path');

const xml = fs.readFileSync(path.join(process.env.TEMP, 'tg2-final-extract', 'word', 'document.xml'), 'utf8');
function unescapeXml(s) {
  return s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"');
}
function paragraphText(pXml) {
  return [...pXml.matchAll(/<w:t(?: [^>]*)?>([\s\S]*?)<\/w:t>/g)].map((m) => unescapeXml(m[1])).join('');
}

const body = xml.split(/<w:body[^>]*>/)[1].split('</w:body>')[0];
const parts = [];
const re = /<w:p[\s>][\s\S]*?<\/w:p>/g;
let m;
while ((m = re.exec(body))) parts.push(m[0]);

const key = '6.5.1 Benefícios operacionais';
console.log('key codes', [...key].map((c) => c.charCodeAt(0)).join(','));

for (const p of parts) {
  const t = paragraphText(p);
  if (t.includes('6.5.1') || t.startsWith('Rastreabilidade') || t.startsWith('Distribuição justa') || t.startsWith('Visibilidade')) {
    console.log('\n===', JSON.stringify(t), 'len', t.length);
    console.log('codes', [...t].slice(0, 40).map((c) => c.charCodeAt(0)).join(','));
    console.log('eq 6.5.1 key', t === key);
    const delCount = (p.match(/<w:del\b/g) || []).length;
    const tCount = (p.match(/<w:t[\s>]/g) || []).length;
    const visible = p.replace(/<w:del\b[\s\S]*?<\/w:del>/g, '').replace(/<w:moveFrom\b[\s\S]*?<\/w:moveFrom>/g, '');
    const visT = [...visible.matchAll(/<w:t(?: [^>]*)?>([\s\S]*?)<\/w:t>/g)].map((x) => unescapeXml(x[1]));
    console.log({ delCount, tCount, visT: visT.map((x) => JSON.stringify(x)) });
    console.log(p.slice(0, 800));
  }
}
