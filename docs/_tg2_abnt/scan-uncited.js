const fs = require('fs');
const path = require('path');
const lines = fs.readFileSync(path.join(__dirname, 'atualizado.txt'), 'utf8').split('\n');
const skip = /^(RESUMO|ABSTRACT|Palavras-chave|Keywords|LISTA |SUMÁRIO|Quadro |Fonte:|RF\d|RNF\d|Alta|Média|Baixa|Atendido|Código|Requisito|Prioridade|Fase|Atividades|Situação|Concluíd|Em andamento|Objetivo|Evidência|Avaliação|Módulo|Função|Risco|Probabilidade|Impacto|Mitigação|APÊNDICE|Declaro|Orientadora|Mogi das Cruzes|BRENO |ASCENDRA|FACULDADE|CURSO |RELATÓRIO|Relatório Técnico|Área de |Linha de |________________)/i;
let chapter = '';
for (const line of lines) {
  if (/^\d( |$)/.test(line) || /^(RESUMO|ABSTRACT|REFERÊNCIAS|APÊNDICE)/.test(line)) chapter = line.slice(0, 60);
  if (line.length < 90) continue;
  if (skip.test(line)) continue;
  if (/^(\d+\.\d+|APPLE|ASSOCIAÇÃO|BLOOM|BRASIL|BRUGGEN|CHIAVENATO|COVEY|DOCKER|EVANS|EXPO|FASTIFY|FIELDING|FOWLER|GALLUP|GIT|JONES|KRUCHTEN|KUNG|LAUDON|NIELSEN|OWASP|PERCIVAL|POSTGRESQL|PRESSMAN|REACT|SLACK|SOMMERVILLE|TYPESCRIPT|WORLD HEALTH|ZUSTAND)/.test(line)) continue;
  if (/\(\s*[A-ZÁÉÍÓÚÂÊÔÃÕÇ]/.test(line) || /et al\., \d{4}/.test(line) || /Gallup \(2020\)/.test(line) || /Covey \(2017\)/.test(line)) continue;
  console.log(`[${chapter}] ${line.slice(0, 180)}`);
}
