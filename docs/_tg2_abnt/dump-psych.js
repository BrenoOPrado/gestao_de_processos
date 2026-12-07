const fs = require('fs');
const xml = fs.readFileSync(process.argv[2], 'utf8');
const WT = /<w:t(\s[^>]*)?>([\s\S]*?)<\/w:t>/g;
const un = (s) => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
const paras = [...xml.matchAll(/<w:p\b[\s\S]*?<\/w:p>/g)];
paras.forEach((m, i) => {
  const t = [...m[0].matchAll(WT)].map((x) => un(x[2])).join('');
  if (/GALLUP|COVEY|WORLD HEALTH|Gallup|Covey|OMS|burnout|psicolog/i.test(t)) {
    console.log('\n==== ' + i + ' ====');
    console.log(t);
  }
});
const br = paras.find((m) => /<w:br[^>]*w:type="page"/.test(m[0]) && m[0].length < 800);
console.log('\nSHORT BREAK SAMPLE');
paras.forEach((m, i) => {
  if (/w:type="page"/.test(m[0]) && i < 50) console.log(i, m[0].slice(0, 700));
});
