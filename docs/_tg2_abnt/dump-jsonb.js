const fs = require('fs');
const xml = fs.readFileSync('C:/Users/breno/AppData/Local/Temp/tg2-edit-scan/word/document.xml', 'utf8');
const WT = /<w:t(\s[^>]*)?>([\s\S]*?)<\/w:t>/g;
const un = (s) => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
for (const m of xml.matchAll(/<w:p\b[\s\S]*?<\/w:p>/g)) {
  const t = [...m[0].matchAll(WT)].map((x) => un(x[2])).join('');
  if (/JSONB|jsonb|working set/i.test(t)) console.log('\n' + t + '\n');
}
