const fs = require('fs');
const path = require('path');

const OUT = path.join(__dirname, '..', 'diagramas');
fs.mkdirSync(OUT, { recursive: true });

const NAVY = '#1F4E79';
const FILL = '#E8F1FA';
const LINE = '#1F4E79';
const MUTED = '#4A6A86';

function esc(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function wrap(label, max) {
  const words = label.split(' ');
  const lines = [];
  let cur = '';
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (next.length > max && cur) {
      lines.push(cur);
      cur = w;
    } else cur = next;
  }
  if (cur) lines.push(cur);
  return lines;
}

function useCaseDiagram({ actor, title, cases, file }) {
  const w = 980;
  const rowH = 78;
  const top = 78;
  const h = top + cases.length * rowH + 36;
  const ellipses = cases.map((label, i) => {
    const cy = top + i * rowH + 30;
    const lines = wrap(label, 26);
    const tspans = lines
      .map((ln, li) => {
        const dy = li === 0 ? (lines.length === 1 ? 6 : -6) : 22;
        return `<tspan x="610" dy="${dy}">${esc(ln)}</tspan>`;
      })
      .join('');
    return `
      <line x1="150" y1="${h / 2 - 20}" x2="430" y2="${cy}" stroke="${LINE}" stroke-width="1.6"/>
      <ellipse cx="610" cy="${cy}" rx="210" ry="30" fill="${FILL}" stroke="${LINE}" stroke-width="2"/>
      <text x="610" y="${cy}" text-anchor="middle" font-family="Arial, sans-serif" font-size="20" fill="#16324F">${tspans}</text>`;
  });
  const actorY = h / 2 - 70;
  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <rect width="100%" height="100%" fill="#ffffff"/>
  <rect x="250" y="24" width="700" height="${h - 48}" rx="8" fill="#F7FBFE" stroke="${LINE}" stroke-width="2.4"/>
  <text x="600" y="52" text-anchor="middle" font-family="Arial, sans-serif" font-size="22" font-weight="700" fill="${NAVY}">${esc(title)}</text>
  <g transform="translate(90 ${actorY})" stroke="${LINE}" fill="none" stroke-width="2.4" stroke-linecap="round">
    <circle cx="0" cy="18" r="16" fill="${FILL}"/>
    <line x1="0" y1="34" x2="0" y2="78"/>
    <line x1="-26" y1="52" x2="26" y2="52"/>
    <line x1="0" y1="78" x2="-20" y2="112"/>
    <line x1="0" y1="78" x2="20" y2="112"/>
  </g>
  <text x="90" y="${actorY + 136}" text-anchor="middle" font-family="Arial, sans-serif" font-size="20" font-weight="700" fill="${NAVY}">${esc(actor)}</text>
  ${ellipses.join('\n')}
</svg>`;
  fs.writeFileSync(path.join(OUT, file), svg, 'utf8');
  return { file, w, h };
}

function boxGrid({ title, boxes, edges, file, compartments }) {
  const cols = 5;
  const boxW = 300;
  const boxH = compartments ? 318 : 214;
  const gapX = 44;
  const gapY = compartments ? 78 : 68;
  const originX = 28;
  const originY = 64;
  const rows = Math.ceil(boxes.length / cols);
  const w = originX * 2 + cols * boxW + (cols - 1) * gapX;
  const h = originY + rows * boxH + (rows - 1) * gapY + 28;
  const pos = boxes.map((_, i) => {
    const c = i % cols;
    const r = Math.floor(i / cols);
    return {
      x: originX + c * (boxW + gapX),
      y: originY + r * (boxH + gapY),
    };
  });
  const byName = Object.fromEntries(boxes.map((b, i) => [b.name, { ...b, ...pos[i] }]));
  function borderPoint(box, other) {
    const cx = box.x + boxW / 2;
    const cy = box.y + boxH / 2;
    const ox = other.x + boxW / 2;
    const oy = other.y + boxH / 2;
    const dx = ox - cx;
    const dy = oy - cy;
    if (Math.abs(dx) < 0.01 && Math.abs(dy) < 0.01) return { x: cx, y: cy };
    if (Math.abs(dx) * boxH > Math.abs(dy) * boxW) {
      const x = dx > 0 ? box.x + boxW : box.x;
      const y = cy + (dy * (x - cx)) / dx;
      return { x, y };
    }
    const y = dy > 0 ? box.y + boxH : box.y;
    const x = cx + (dx * (y - cy)) / dy;
    return { x, y };
  }
  const edgeSvg = edges
    .map(([a, b, ca, cb]) => {
      const A = byName[a];
      const B = byName[b];
      if (!A || !B) return '';
      const p1 = borderPoint(A, B);
      const p2 = borderPoint(B, A);
      const dx = p2.x - p1.x;
      const dy = p2.y - p1.y;
      return `
        <line x1="${p1.x}" y1="${p1.y}" x2="${p2.x}" y2="${p2.y}" stroke="${MUTED}" stroke-width="1.6"/>
        <text x="${p1.x + dx * 0.22}" y="${p1.y + dy * 0.22 - 6}" font-family="Arial" font-size="16" font-weight="700" fill="${NAVY}">${esc(ca)}</text>
        <text x="${p2.x - dx * 0.22}" y="${p2.y - dy * 0.22 - 6}" font-family="Arial" font-size="16" font-weight="700" fill="${NAVY}">${esc(cb)}</text>`;
    })
    .join('');
  const boxSvg = boxes
    .map((b, i) => {
      const { x, y } = pos[i];
      const attrs = (b.attrs || [])
        .map((a, ai) => `<text x="${x + 12}" y="${y + 56 + ai * 22}" font-family="Arial" font-size="16" fill="#1A1A1A">${esc(a)}</text>`)
        .join('');
      const ops = (b.ops || [])
        .map((a, ai) => `<text x="${x + 12}" y="${y + 214 + ai * 24}" font-family="Arial" font-size="16" fill="#1A1A1A">${esc(a)}</text>`)
        .join('');
      const opLine = compartments
        ? `<line x1="${x}" y1="${y + 196}" x2="${x + boxW}" y2="${y + 196}" stroke="${LINE}" stroke-width="1.4"/>`
        : '';
      return `
        <rect x="${x}" y="${y}" width="${boxW}" height="${boxH}" rx="4" fill="#ffffff" stroke="${LINE}" stroke-width="2"/>
        <rect x="${x}" y="${y}" width="${boxW}" height="32" fill="${FILL}" stroke="${LINE}" stroke-width="2"/>
        <text x="${x + boxW / 2}" y="${y + 22}" text-anchor="middle" font-family="Arial" font-size="16" font-weight="700" fill="${NAVY}">${esc(b.name)}</text>
        ${attrs}
        ${opLine}
        ${ops}`;
    })
    .join('');
  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <rect width="100%" height="100%" fill="#ffffff"/>
  <text x="${w / 2}" y="36" text-anchor="middle" font-family="Arial" font-size="24" font-weight="700" fill="${NAVY}">${esc(title)}</text>
  ${edgeSvg}
  ${boxSvg}
</svg>`;
  fs.writeFileSync(path.join(OUT, file), svg, 'utf8');
  return { file, w, h };
}

const gestor = useCaseDiagram({
  actor: 'Gestor',
  title: 'ASCENDRA',
  file: 'casos-uso-gestor.svg',
  cases: [
    'Autenticar-se',
    'Cadastrar organização',
    'Convidar membro com cargo e capacidade',
    'Gerenciar processos',
    'Definir etapas e dependências',
    'Distribuir responsáveis',
    'Consultar carga da equipe',
    'Avaliar processo concluído',
    'Configurar avaliação da gestão',
    'Definir métrica de esforço',
    'Restaurar processo excluído',
    'Concluir etapa em nome de outro',
    'Liberar permissões do colaborador',
  ],
});

const colaborador = useCaseDiagram({
  actor: 'Colaborador',
  title: 'ASCENDRA',
  file: 'casos-uso-colaborador.svg',
  cases: [
    'Aceitar convite',
    'Autenticar-se',
    'Consultar etapas atribuídas',
    'Concluir etapa',
    'Reportar impedimento',
    'Comentar na etapa',
    'Responder pedido de sobrecarga',
    'Responder conclusão em seu nome',
    'Consultar perfil de eficiência',
    'Exportar perfil em PDF',
    'Avaliar a gestão',
    'Cadastrar processo, se autorizado',
  ],
});

const er = boxGrid({
  title: 'Modelo relacional PostgreSQL',
  file: 'relacionamento-banco.svg',
  boxes: [
    { name: 'organizations', attrs: ['id PK', 'name', 'effort_metric_kind', 'effort_unit_label', 'created_by'] },
    { name: 'users', attrs: ['id PK', 'organization_id FK', 'email UK', 'role', 'job_title', 'max_capacity_hours'] },
    { name: 'invites', attrs: ['id PK', 'organization_id FK', 'email', 'role', 'token_hash UK', 'capacity_period'] },
    { name: 'processes', attrs: ['id PK', 'organization_id FK', 'manager_id FK', 'category', 'status', 'deadline'] },
    { name: 'steps', attrs: ['id PK', 'process_id FK', 'title', 'estimated_hours', 'status', 'weight'] },
    { name: 'step_assignees', attrs: ['step_id FK', 'value (user id)', '', 'N:N etapa e usuário'] },
    { name: 'step_completions', attrs: ['step_id FK', 'user_id', 'actual_hours', 'completed_at', 'on_behalf'] },
    { name: 'individual_records', attrs: ['id PK', 'user_id FK', 'process_id FK', 'step_id FK', 'evaluation_score', 'integrity'] },
    { name: 'monthly_history', attrs: ['id PK', 'user_id FK', 'month', 'active_efficiency', 'reactive_efficiency', 'preventive_efficiency'] },
    { name: 'notifications', attrs: ['id PK', 'recipient_id FK', 'type', 'title', 'read', 'created_at'] },
    { name: 'step_comments', attrs: ['id PK', 'process_id FK', 'step_id FK', 'author_id FK', 'content cifrado', 'created_at'] },
    { name: 'activity_feedbacks', attrs: ['id PK', 'process_id FK', 'manager_id FK', 'overall_score', 'category', 'created_at'] },
    { name: 'overload_consents', attrs: ['id PK', 'process_id FK', 'step_id FK', 'user_id FK', 'decision', 'projected_percentage'] },
    { name: 'review_cycles', attrs: ['id PK', 'organization_id FK', 'manager_id FK', 'status', 'opened_at', 'closed_at'] },
    { name: 'review_responses', attrs: ['id PK', 'cycle_id FK', 'respondent_id FK', 'submitted_at', '', 'UK ciclo + respondente'] },
  ],
  edges: [
    ['organizations', 'users', '1', 'N'],
    ['organizations', 'invites', '1', 'N'],
    ['organizations', 'processes', '1', 'N'],
    ['processes', 'steps', '1', 'N'],
    ['steps', 'step_assignees', '1', 'N'],
    ['steps', 'step_completions', '1', 'N'],
    ['users', 'notifications', '1', 'N'],
    ['users', 'monthly_history', '1', 'N'],
    ['processes', 'step_comments', '1', 'N'],
    ['processes', 'activity_feedbacks', '1', 'N'],
    ['processes', 'overload_consents', '1', 'N'],
    ['processes', 'individual_records', '1', 'N'],
    ['review_cycles', 'review_responses', '1', 'N'],
  ],
});

const classes = boxGrid({
  title: 'Domínio do ASCENDRA',
  file: 'diagrama-classes.svg',
  compartments: true,
  boxes: [
    { name: 'Organization', attrs: ['id: string', 'name: string', 'effortMetricKind', 'effortUnitLabel', 'createdBy: string'], ops: ['invite()'] },
    { name: 'User', attrs: ['id: string', 'role: UserRole', 'jobTitle: string', 'maxCapacityHours', 'capacityPeriod'], ops: ['exportProfile()'] },
    { name: 'Invite', attrs: ['id: string', 'email: string', 'role: UserRole', 'jobTitle: string', 'expiresAt'], ops: ['accept()', 'revoke()'] },
    { name: 'Process', attrs: ['id: string', 'category', 'status', 'managerId', 'urgency: number'], ops: ['activate()', 'restore()'] },
    { name: 'Step', attrs: ['id: string', 'processId', 'estimatedHours', 'assigneeIds', 'status'], ops: ['assign()', 'complete()'] },
    { name: 'ActivityFeedback', attrs: ['id: string', 'processId', 'managerId', 'overallScore', 'category'], ops: ['deriveScores()'] },
    { name: 'OverloadConsent', attrs: ['id: string', 'processId', 'stepId', 'userId', 'decision'], ops: ['accept()', 'decline()'] },
    { name: 'MonthlyHistory', attrs: ['id: string', 'userId', 'month', 'activeEfficiency', 'reactiveEfficiency'], ops: ['upsert()'] },
    { name: 'Notification', attrs: ['id: string', 'recipientId', 'type', 'title', 'read: boolean'], ops: ['markRead()'] },
    { name: 'StepComment', attrs: ['id: string', 'stepId', 'authorId', 'content', 'createdAt'], ops: ['edit()', 'delete()'] },
  ],
  edges: [
    ['Organization', 'User', '1', '*'],
    ['Organization', 'Invite', '1', '*'],
    ['Organization', 'Process', '1', '*'],
    ['Process', 'Step', '1', '*'],
    ['User', 'Notification', '1', '*'],
    ['User', 'MonthlyHistory', '1', '*'],
    ['Process', 'ActivityFeedback', '1', '*'],
    ['Process', 'OverloadConsent', '1', '*'],
    ['Step', 'StepComment', '1', '*'],
    ['Process', 'StepComment', '1', '*'],
  ],
});

fs.writeFileSync(
  path.join(OUT, 'meta.json'),
  JSON.stringify({ gestor, colaborador, er, classes }, null, 2),
);
console.log(JSON.stringify({ gestor, colaborador, er, classes }, null, 2));
