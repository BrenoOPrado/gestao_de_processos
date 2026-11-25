const fs = require('fs');
const path = require('path');

const xml = fs.readFileSync(path.join(__dirname, 'document.xml'), 'utf8');
function unescapeXml(s) {
  return s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"');
}
const re = /<w:p\b[\s\S]*?<\/w:p>/g;
let m;
let i = 0;
while ((m = re.exec(xml))) {
  const p = m[0];
  const text = [...p.matchAll(/<w:t(?: [^>]*)?>([\s\S]*?)<\/w:t>/g)].map((x) => unescapeXml(x[1])).join('');
  const num = /<w:numPr>/.test(p);
  if (num && /6\.5|Benef|Distrib|Rastreab|Onboard|Reconhec|numId/.test(p + text)) {
    const vis = p.replace(/<w:del\b[\s\S]*?<\/w:del>/g, '').replace(/<w:moveFrom\b[\s\S]*?<\/w:moveFrom>/g, '');
    const visT = [...vis.matchAll(/<w:t(?: [^>]*)?>([\s\S]*?)<\/w:t>/g)].map((x) => JSON.stringify(unescapeXml(x[1])));
    if (text.includes('6.5') || visT.length || text) {
      // skip
    }
    if (
      text.includes('Distrib') ||
      text.includes('Rastreab') ||
      text.includes('Onboard') ||
      text.includes('Reconhec') ||
      text.includes('Visibil') ||
      text.includes('Decisões') ||
      text.includes('Retenção') ||
      text.includes('Gestão de riscos') ||
      text.includes('Base objetiva') ||
      text.includes('Proteção') ||
      text.includes('Portabilidade') ||
      text.includes('Desenvolvimento direcionado') ||
      (num && text.length < 5)
    ) {
      i += 1;
      console.log('\n#', i, 'textLen', text.length, JSON.stringify(text).slice(0, 120));
      console.log('visT', visT);
      console.log(p.slice(0, 500));
    }
  }
}

const gallup = [...xml.matchAll(/GALLUP.{0,20}/g)].slice(0, 5);
console.log('\nGALLUP samples', gallup.map((x) => x[0]));
const emptyLists = [];
const re2 = /<w:p\b[\s\S]*?<\/w:p>/g;
while ((m = re2.exec(xml))) {
  const p = m[0];
  if (!/<w:numPr>/.test(p)) continue;
  const text = [...p.matchAll(/<w:t(?: [^>]*)?>([\s\S]*?)<\/w:t>/g)].map((x) => unescapeXml(x[1])).join('');
  if (!text.trim()) emptyLists.push(p.slice(0, 200));
}
console.log('empty numbered paras', emptyLists.length);
console.log(emptyLists.slice(0, 3));
