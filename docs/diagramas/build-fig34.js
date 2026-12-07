const fs = require('fs');
const path = require('path');

const OUT = __dirname;
const NAVY = '#1F4E79';
const FILL = '#E8F1FA';
const INK = '#1A1A1A';

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function boxHeight(item) {
  const ops = item.ops ? item.ops.length : 0;
  return 42 + item.rows.length * 24 + (ops ? 14 + ops * 24 : 14);
}

function drawBox(item, x, y, w, h) {
  const ops = item.ops || [];
  const rows = item.rows
    .map((row, i) => `<text x="${x + 14}" y="${y + 64 + i * 24}" font-family="Arial, sans-serif" font-size="18" fill="${INK}">${esc(row)}</text>`)
    .join('');
  const dividerY = y + 46 + item.rows.length * 24 + 8;
  const opLine = ops.length
    ? `<line x1="${x}" y1="${dividerY}" x2="${x + w}" y2="${dividerY}" stroke="${NAVY}" stroke-width="1.4"/>`
    : '';
  const opText = ops
    .map((row, i) => `<text x="${x + 14}" y="${dividerY + 22 + i * 24}" font-family="Arial, sans-serif" font-size="18" fill="${INK}">${esc(row)}</text>`)
    .join('');
  return `
    <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#ffffff" stroke="${NAVY}" stroke-width="2"/>
    <rect x="${x}" y="${y}" width="${w}" height="36" fill="${FILL}" stroke="${NAVY}" stroke-width="2"/>
    <text x="${x + w / 2}" y="${y + 24}" text-anchor="middle" font-family="Arial, sans-serif" font-size="18" font-weight="700" fill="${NAVY}">${esc(item.name)}</text>
    ${rows}
    ${opLine}
    ${opText}`;
}

function label(x, y, text, anchor) {
  const width = Math.max(18, text.length * 12 + 10);
  const left = anchor === 'end' ? x - width : x;
  return `
    <rect x="${left}" y="${y - 16}" width="${width}" height="20" fill="#ffffff"/>
    <text x="${x}" y="${y}" text-anchor="${anchor}" font-family="Arial, sans-serif" font-size="16" font-weight="700" fill="${NAVY}">${esc(text)}</text>`;
}

function segmentHits(x1, y1, x2, y2, boxes) {
  const horizontal = y1 === y2;
  for (const b of boxes) {
    const left = b.x + 1;
    const right = b.x + b.w - 1;
    const top = b.y + 1;
    const bottom = b.y + b.h - 1;
    if (horizontal) {
      const y = y1;
      const minX = Math.min(x1, x2);
      const maxX = Math.max(x1, x2);
      if (y > top && y < bottom && maxX > left && minX < right) return b.name;
    } else {
      const x = x1;
      const minY = Math.min(y1, y2);
      const maxY = Math.max(y1, y2);
      if (x > left && x < right && maxY > top && minY < bottom) return b.name;
    }
  }
  return null;
}

/**
 * Parent on the left, children stacked on the right.
 * Lines stay in the gutter and stop at the box border.
 * rightLink joins two children along the outer right margin.
 */
function cluster({ heading, parent, children, rightLink, legend }) {
  const boxW = 400;
  const leftX = 40;
  const rightX = 560;
  const trunkX = 500;
  const gap = 32;
  const headH = 52;
  const childH = children.map(boxHeight);
  const stackH = childH.reduce((sum, h) => sum + h, 0) + gap * (children.length - 1);
  const parentH = boxHeight(parent);
  const parentY = headH + Math.max(0, (stackH - parentH) / 2);
  const childPos = [];
  let y = headH;
  children.forEach((item, i) => {
    childPos.push({ ...item, x: rightX, y, w: boxW, h: childH[i] });
    y += childH[i] + gap;
  });
  const parentBox = { ...parent, x: leftX, y: parentY, w: boxW, h: parentH };
  const boxes = [parentBox, ...childPos];
  const parentCy = parentY + parentH / 2;
  const centers = childPos.map((b) => b.y + b.h / 2);
  const lines = [];
  const parentRight = leftX + boxW;
  lines.push([parentRight, parentCy, trunkX, parentCy]);
  if (centers.length > 1) lines.push([trunkX, Math.min(parentCy, centers[0]), trunkX, Math.max(parentCy, centers[centers.length - 1])]);
  childPos.forEach((b, i) => lines.push([trunkX, centers[i], b.x, centers[i]]));

  let rail = '';
  let width = rightX + boxW + 48;
  if (rightLink) {
    const from = childPos.find((b) => b.name === rightLink.from);
    const to = childPos.find((b) => b.name === rightLink.to);
    if (!from || !to) throw new Error(`rightLink ${rightLink.from} -> ${rightLink.to}`);
    const railX = rightX + boxW + 36;
    const y1 = from.y + from.h / 2;
    const y2 = to.y + to.h / 2;
    const xEdge = rightX + boxW;
    lines.push([xEdge, y1, railX, y1], [railX, y1, railX, y2], [railX, y2, xEdge, y2]);
    rail = label(railX - 8, y1 - 6, rightLink.cardFrom, 'end') + label(railX - 8, y2 - 6, rightLink.cardTo, 'end');
    width = railX + 36;
  }

  for (const [x1, y1, x2, y2] of lines) {
    const hit = segmentHits(x1, y1, x2, y2, boxes);
    if (hit) throw new Error(`${heading}: linha atravessa ${hit} (${x1},${y1})-(${x2},${y2})`);
  }

  const height = Math.max(parentY + parentH, childPos[childPos.length - 1].y + childPos[childPos.length - 1].h) + (legend ? 64 : 36);
  const lineSvg = lines
    .map(([x1, y1, x2, y2]) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${NAVY}" stroke-width="1.8"/>`)
    .join('');
  const cards =
    label(parentRight + 8, parentCy - 8, '1', 'start') +
    childPos.map((b, i) => label(b.x - 8, centers[i] - 8, b.card || 'N', 'end')).join('');
  const legendSvg = legend
    ? `<text x="40" y="${height - 18}" font-family="Arial, sans-serif" font-size="16" fill="${NAVY}">${esc(legend)}</text>`
    : '';
  const inner = `
  <text x="40" y="32" font-family="Arial, sans-serif" font-size="22" font-weight="700" fill="${NAVY}">${esc(heading)}</text>
  ${lineSvg}
  ${boxes.map((b) => drawBox(b, b.x, b.y, b.w, b.h)).join('')}
  ${cards}
  ${rail}
  ${legendSvg}`;
  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <rect width="100%" height="100%" fill="#ffffff"/>
  ${inner}
</svg>`;
  return { svg, inner, width, height };
}

function write(name, spec) {
  const drawn = Array.isArray(spec)
    ? stack(spec)
    : cluster(spec);
  fs.writeFileSync(path.join(OUT, name), drawn.svg, 'utf8');
  console.log(name, drawn.width, drawn.height);
}

function stack(parts) {
  const drawn = parts.map((part) => (part && part.inner ? part : cluster(part)));
  const width = Math.max(...drawn.map((d) => d.width));
  let y = 0;
  const body = drawn
    .map((d) => {
      const g = `<g transform="translate(0 ${y})">${d.inner}</g>`;
      y += d.height + 36;
      return g;
    })
    .join('');
  const height = y - 36;
  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <rect width="100%" height="100%" fill="#ffffff"/>
  ${body}
</svg>`;
  return { svg, width, height };
}

write('relacionamento-1.svg', {
  heading: 'Organização',
  legend: '1 = um    N = muitos',
  parent: {
    name: 'organizations',
    rows: ['id  PK', 'name', 'effort_metric_kind', 'effort_unit_label', 'created_by'],
  },
  children: [
    { name: 'users', card: 'N', rows: ['id  PK', 'organization_id  FK', 'email', 'role', 'job_title', 'max_capacity_hours'] },
    { name: 'invites', card: 'N', rows: ['id  PK', 'organization_id  FK', 'email', 'role', 'token_hash', 'capacity_period'] },
    { name: 'processes', card: 'N', rows: ['id  PK', 'organization_id  FK', 'manager_id  FK', 'category', 'status', 'deadline'] },
    { name: 'review_cycles', card: 'N', rows: ['id  PK', 'organization_id  FK', 'manager_id  FK', 'status', 'opened_at', 'closed_at'] },
  ],
});

write('relacionamento-2.svg', {
  heading: 'Processos',
  parent: {
    name: 'processes',
    rows: ['id  PK', 'organization_id  FK', 'manager_id  FK', 'category', 'status', 'deadline'],
  },
  children: [
    { name: 'steps', card: 'N', rows: ['id  PK', 'process_id  FK', 'title', 'estimated_hours', 'status', 'weight'] },
    { name: 'activity_feedbacks', card: 'N', rows: ['id  PK', 'process_id  FK', 'manager_id  FK', 'overall_score', 'category', 'created_at'] },
    { name: 'overload_consents', card: 'N', rows: ['id  PK', 'process_id  FK', 'step_id  FK', 'user_id  FK', 'decision', 'projected_percentage'] },
    { name: 'step_comments', card: 'N', rows: ['id  PK', 'process_id  FK', 'step_id  FK', 'author_id  FK', 'content', 'created_at'] },
  ],
});

write('relacionamento-3.svg', [
  {
    heading: 'Etapas',
    parent: {
      name: 'steps',
      rows: ['id  PK', 'process_id  FK', 'title', 'estimated_hours', 'status', 'weight'],
    },
    children: [
      { name: 'step_assignees', card: 'N', rows: ['step_id  FK', 'value (user id)', 'vínculo N:N etapa/usuário'] },
      { name: 'step_completions', card: 'N', rows: ['step_id  FK', 'user_id', 'actual_hours', 'completed_at', 'on_behalf'] },
    ],
  },
  {
    heading: 'Usuários',
  parent: {
    name: 'users',
    rows: ['id  PK', 'organization_id  FK', 'email', 'role', 'job_title', 'max_capacity_hours'],
  },
  children: [
    { name: 'notifications', card: 'N', rows: ['id  PK', 'recipient_id  FK', 'type', 'title', 'read', 'created_at'] },
    { name: 'monthly_history', card: 'N', rows: ['id  PK', 'user_id  FK', 'month', 'active_efficiency', 'reactive_efficiency', 'preventive_efficiency'] },
  ],
  },
]);

const registros = manyToOne({
  heading: 'Registro individual',
  parents: [
    { name: 'processes', rows: ['id  PK', 'organization_id  FK', 'category', 'status', 'deadline'] },
    { name: 'users', rows: ['id  PK', 'organization_id  FK', 'email', 'role', 'job_title'] },
    { name: 'steps', rows: ['id  PK', 'process_id  FK', 'title', 'status', 'weight'] },
  ],
  child: {
    name: 'individual_records',
    rows: ['id  PK', 'process_id  FK', 'user_id  FK', 'step_id  FK', 'evaluation_score', 'integrity'],
  },
});
const ciclos = cluster({
  heading: 'Avaliação da gestão',
  parent: {
    name: 'review_cycles',
    rows: ['id  PK', 'organization_id  FK', 'manager_id  FK', 'status', 'opened_at', 'closed_at'],
  },
  children: [
    { name: 'review_responses', card: 'N', rows: ['id  PK', 'cycle_id  FK', 'respondent_id  FK', 'organization_id  FK', 'submitted_at'] },
  ],
});
write('relacionamento-4.svg', [ciclos, registros].map((d) => d));

function manyToOne({ heading, parents, child }) {
  const boxW = 400;
  const leftX = 40;
  const rightX = 560;
  const trunkX = 500;
  const gap = 32;
  const headH = 52;
  const parentH = parents.map(boxHeight);
  const parentPos = [];
  let y = headH;
  parents.forEach((item, i) => {
    parentPos.push({ ...item, x: leftX, y, w: boxW, h: parentH[i] });
    y += parentH[i] + gap;
  });
  const stackH = y - headH - gap;
  const childH = boxHeight(child);
  const childY = headH + Math.max(0, (stackH - childH) / 2);
  const childBox = { ...child, x: rightX, y: childY, w: boxW, h: childH };
  const boxes = [...parentPos, childBox];
  const centers = parentPos.map((b) => b.y + b.h / 2);
  const childCy = childY + childH / 2;
  const lines = [];
  parentPos.forEach((b, i) => lines.push([b.x + b.w, centers[i], trunkX, centers[i]]));
  lines.push([trunkX, centers[0], trunkX, centers[centers.length - 1]]);
  lines.push([trunkX, childCy, childBox.x, childCy]);
  for (const [x1, y1, x2, y2] of lines) {
    const hit = segmentHits(x1, y1, x2, y2, boxes);
    if (hit) throw new Error(`${heading}: linha atravessa ${hit}`);
  }
  const height = Math.max(parentPos[parentPos.length - 1].y + parentPos[parentPos.length - 1].h, childY + childH) + 36;
  const width = rightX + boxW + 48;
  const inner = `
  <text x="40" y="32" font-family="Arial, sans-serif" font-size="22" font-weight="700" fill="${NAVY}">${esc(heading)}</text>
  ${lines.map(([x1, y1, x2, y2]) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${NAVY}" stroke-width="1.8"/>`).join('')}
  ${boxes.map((b) => drawBox(b, b.x, b.y, b.w, b.h)).join('')}
  ${parentPos.map((b, i) => label(b.x + b.w + 8, centers[i] - 8, '1', 'start')).join('')}
  ${label(childBox.x - 8, childCy - 8, 'N', 'end')}`;
  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <rect width="100%" height="100%" fill="#ffffff"/>
  ${inner}
</svg>`;
  return { svg, inner, width, height };
}

write('classes-1.svg', {
  heading: 'Organização',
  legend: '1 = um    * = muitos',
  parent: { name: 'Organization', rows: ['id: string', 'name: string', 'effortMetricKind', 'effortUnitLabel', 'createdBy: string'], ops: ['invite()'] },
  children: [
    { name: 'User', card: '*', rows: ['id: string', 'role: UserRole', 'jobTitle: string', 'maxCapacityHours', 'capacityPeriod'], ops: ['exportProfile()'] },
    { name: 'Invite', card: '*', rows: ['id: string', 'email: string', 'role: UserRole', 'jobTitle: string', 'expiresAt'], ops: ['accept()', 'revoke()'] },
    { name: 'Process', card: '*', rows: ['id: string', 'category', 'status', 'managerId: string', 'urgency: number'], ops: ['activate()', 'restore()'] },
  ],
});

write('classes-2.svg', {
  heading: 'Processo e etapa',
  parent: { name: 'Process', rows: ['id: string', 'category', 'status', 'managerId: string', 'urgency: number'], ops: ['activate()', 'restore()'] },
  children: [
    { name: 'Step', card: '*', rows: ['id: string', 'processId: string', 'estimatedHours', 'assigneeIds', 'status'], ops: ['assign()', 'complete()'] },
    { name: 'ActivityFeedback', card: '*', rows: ['id: string', 'processId: string', 'managerId: string', 'overallScore', 'category'], ops: ['deriveScores()'] },
    { name: 'OverloadConsent', card: '*', rows: ['id: string', 'processId: string', 'stepId: string', 'userId: string', 'decision'], ops: ['accept()', 'decline()'] },
    { name: 'StepComment', card: '*', rows: ['id: string', 'stepId: string', 'authorId: string', 'content', 'createdAt'], ops: ['edit()', 'delete()'] },
  ],
  rightLink: { from: 'Step', to: 'StepComment', cardFrom: '1', cardTo: '*' },
});

write('classes-3.svg', {
  heading: 'Usuário',
  parent: { name: 'User', rows: ['id: string', 'role: UserRole', 'jobTitle: string', 'maxCapacityHours', 'capacityPeriod'], ops: ['exportProfile()'] },
  children: [
    { name: 'Notification', card: '*', rows: ['id: string', 'recipientId: string', 'type', 'title', 'read: boolean'], ops: ['markRead()'] },
    { name: 'MonthlyHistory', card: '*', rows: ['id: string', 'userId: string', 'month', 'activeEfficiency', 'reactiveEfficiency'], ops: ['upsert()'] },
  ],
});
