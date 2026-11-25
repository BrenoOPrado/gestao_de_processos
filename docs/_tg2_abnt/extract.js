const fs = require('fs');
const path = require('path');

const xmlPath = path.join(process.env.TEMP, 'tg2-final-extract', 'word', 'document.xml');
const xml = fs.readFileSync(xmlPath, 'utf8');
const paras = xml.split(/<w:p[ >]/).slice(1);
const lines = [];
paras.forEach((p, i) => {
  const style = (p.match(/<w:pStyle w:val="([^"]+)"/) || [])[1] || 'Normal';
  const texts = [...p.matchAll(/<w:t(?: [^>]*)?>([\s\S]*?)<\/w:t>/g)].map((m) =>
    m[1]
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"'),
  );
  const text = texts.join('');
  if (text.trim()) lines.push(`${String(i).padStart(4, '0')} [${style}] ${text}`);
});
fs.writeFileSync(path.join(__dirname, 'outline.txt'), lines.join('\n'), 'utf8');
console.log('paragraphs with text:', lines.length);
console.log(lines.slice(0, 60).join('\n'));
