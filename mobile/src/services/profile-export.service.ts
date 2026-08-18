import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Image, Platform } from 'react-native';
import { EfficiencyProfile, MonthlyEfficiencyEntry, ProcessWithSteps, User } from '@/types';
import { listMonthlyEfficiency, listRelatedProcessesForUser } from '@/services/processes.service';

interface ExportProfileInput {
  user: Pick<User, 'id' | 'name' | 'jobTitle' | 'createdAt'>;
  profile: EfficiencyProfile;
}

const MONTH_NAMES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

const BRAND = {
  indigo: '#3F51B5',
  purple: '#6C4CE8',
  gold: '#F6B93B',
  green: '#1FBF75',
  nearBlack: '#171A21',
  darkGray: '#3A3F52',
  muted: '#8A90A2',
  midGray: '#D9DCE3',
  lightGray: '#F7F8FA',
};

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatMonthYear(value: string): string {
  const datePart = value.length <= 7 ? `${value}-01` : value;
  const date = new Date(datePart);
  if (Number.isNaN(date.getTime())) return value;
  const month = MONTH_NAMES[date.getUTCMonth()] ?? String(date.getUTCMonth() + 1);
  return `${month}/${date.getUTCFullYear()}`;
}

function monthShort(month: string): string {
  const [, m] = month.split('-');
  const index = Number(m) - 1;
  return MONTH_NAMES[index] ?? month;
}

function averageWithData(values: number[]): number {
  const withData = values.filter((value) => value > 0);
  if (withData.length === 0) return 0;
  return Math.round(withData.reduce((sum, value) => sum + value, 0) / withData.length);
}

function blobToDataUri(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error ?? new Error('Falha ao ler o símbolo.'));
    reader.readAsDataURL(blob);
  });
}

async function resolveLogoSrc(): Promise<string> {
  try {
    const source = Image.resolveAssetSource(require('../../assets/images/icon.png'));
    const uri = source?.uri;
    if (!uri) return '';
    if (uri.startsWith('data:')) return uri;
    const response = await fetch(uri);
    if (!response.ok) return '';
    return await blobToDataUri(await response.blob());
  } catch {
    return '';
  }
}

function brandSymbolSvg(): string {
  return `
    <svg width="56" height="56" viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <defs>
        <linearGradient id="ascendraMark" x1="32" y1="60" x2="32" y2="4" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="${BRAND.purple}" />
          <stop offset="48%" stop-color="${BRAND.gold}" />
          <stop offset="100%" stop-color="${BRAND.green}" />
        </linearGradient>
      </defs>
      <circle cx="32" cy="56" r="4.2" fill="url(#ascendraMark)" />
      <path d="M32 54 V14" stroke="url(#ascendraMark)" stroke-width="3.2" stroke-linecap="round" fill="none" />
      <path d="M32 42 C22 38 16 30 14 22" stroke="url(#ascendraMark)" stroke-width="2.4" fill="none" stroke-linecap="round" />
      <path d="M32 42 C42 38 48 30 50 22" stroke="url(#ascendraMark)" stroke-width="2.4" fill="none" stroke-linecap="round" />
      <path d="M32 36 C20 34 14 40 12 46" stroke="url(#ascendraMark)" stroke-width="2.2" fill="none" stroke-linecap="round" />
      <path d="M32 36 C44 34 50 40 52 46" stroke="url(#ascendraMark)" stroke-width="2.2" fill="none" stroke-linecap="round" />
      <path d="M14 22 C20 16 26 14 32 14 C38 14 44 16 50 22" stroke="url(#ascendraMark)" stroke-width="1.1" fill="none" opacity="0.7" />
      <path d="M12 46 C20 28 44 28 52 46" stroke="url(#ascendraMark)" stroke-width="1" fill="none" opacity="0.55" />
      <path d="M26 18 Q32 12 38 18" stroke="url(#ascendraMark)" stroke-width="1.6" fill="none" />
      <circle cx="14" cy="22" r="3.1" fill="url(#ascendraMark)" />
      <circle cx="50" cy="22" r="3.1" fill="url(#ascendraMark)" />
      <circle cx="12" cy="46" r="2.7" fill="url(#ascendraMark)" />
      <circle cx="52" cy="46" r="2.7" fill="url(#ascendraMark)" />
      <circle cx="32" cy="10" r="5" fill="${BRAND.green}" />
      <circle cx="32" cy="10" r="2" fill="#F7F8FA" />
    </svg>
  `;
}

function buildLineChartSvg(
  labels: string[],
  values: number[],
  color: string,
  width = 720,
  height = 200,
): string {
  if (values.length === 0) {
    return `<div class="empty-chart">Sem dados de evolução neste recorte.</div>`;
  }

  const padL = 40;
  const padR = 16;
  const padT = 18;
  const padB = 32;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const yMax = Math.max(100, ...values, 1);
  const lastIndex = Math.max(values.length - 1, 1);
  const xAt = (index: number) => padL + (values.length === 1 ? plotW / 2 : (index / lastIndex) * plotW);
  const yAt = (value: number) => padT + plotH - (value / yMax) * plotH;
  const points = values.map((value, index) => `${xAt(index).toFixed(1)},${yAt(value).toFixed(1)}`).join(' ');
  const areaPoints = `${padL.toFixed(1)},${(padT + plotH).toFixed(1)} ${points} ${xAt(values.length - 1).toFixed(1)},${(padT + plotH).toFixed(1)}`;
  const grid = [0, 25, 50, 75, 100].filter((tick) => tick <= yMax);
  const gridLines = grid
    .map((tick) => {
      const y = yAt(tick);
      return `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${width - padR}" y2="${y.toFixed(1)}" stroke="${BRAND.midGray}" stroke-width="1" />
        <text x="${padL - 6}" y="${y + 3}" text-anchor="end" font-size="9" fill="${BRAND.muted}">${tick}</text>`;
    })
    .join('');
  const dots = values
    .map(
      (value, index) =>
        `<circle cx="${xAt(index).toFixed(1)}" cy="${yAt(value).toFixed(1)}" r="3.2" fill="${color}" />`,
    )
    .join('');
  const xLabels = labels
    .map(
      (label, index) =>
        `<text x="${xAt(index).toFixed(1)}" y="${height - 10}" text-anchor="middle" font-size="10" fill="${BRAND.darkGray}">${escapeHtml(label)}</text>`,
    )
    .join('');

  return `
    <svg width="100%" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg">
      ${gridLines}
      <polygon points="${areaPoints}" fill="${color}" opacity="0.12" />
      <polyline points="${points}" fill="none" stroke="${color}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round" />
      ${dots}
      ${xLabels}
    </svg>
  `;
}

function printHtmlOnWeb(html: string): Promise<void> {
  const doc = (globalThis as { document?: Document }).document;
  if (!doc?.body) {
    return Promise.reject(new Error('Impressão indisponível neste ambiente.'));
  }

  return new Promise((resolve, reject) => {
    const iframe = doc.createElement('iframe');
    iframe.setAttribute('aria-hidden', 'true');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    doc.body.appendChild(iframe);

    const frameWindow = iframe.contentWindow;
    const frameDocument = iframe.contentDocument ?? frameWindow?.document;
    if (!frameWindow || !frameDocument) {
      iframe.remove();
      reject(new Error('Não foi possível preparar o PDF.'));
      return;
    }

    frameDocument.open();
    frameDocument.write(html);
    frameDocument.close();

    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      iframe.remove();
      resolve();
    };

    frameWindow.addEventListener('afterprint', finish);
    globalThis.setTimeout(() => {
      frameWindow.focus();
      frameWindow.print();
    }, 350);
    globalThis.setTimeout(finish, 120000);
  });
}

function buildHtml(input: {
  user: ExportProfileInput['user'];
  profile: EfficiencyProfile;
  monthly: MonthlyEfficiencyEntry[];
  completedByCategory: Record<'active' | 'reactive' | 'preventive', number>;
  logoSrc: string;
  generatedAt: string;
}): string {
  const general = averageWithData([
    input.profile.activeEfficiency,
    input.profile.reactiveEfficiency,
    input.profile.preventiveEfficiency,
  ]);
  const periodStart = formatMonthYear(input.user.createdAt || input.profile.periodStart);
  const lastMonth = input.monthly[input.monthly.length - 1]?.month;
  const periodEnd = formatMonthYear(lastMonth ? `${lastMonth}-28` : input.profile.periodEnd);
  const labels = input.monthly.map((entry) => monthShort(entry.month));
  const totalProcesses =
    input.completedByCategory.active +
    input.completedByCategory.reactive +
    input.completedByCategory.preventive;
  const logo = input.logoSrc
    ? `<img class="logo-img" src="${input.logoSrc}" alt="Ascendra" />`
    : brandSymbolSvg();

  return `<!DOCTYPE html>
<html lang="pt-BR">
  <head>
    <meta charset="utf-8" />
    <title>Perfil de eficiência — ${escapeHtml(input.user.name)}</title>
    <style>
      @page { size: A4; margin: 14mm; }
      * { box-sizing: border-box; }
      html, body { background: #fff; }
      body {
        font-family: Arial, Helvetica, sans-serif;
        color: ${BRAND.nearBlack};
        margin: 0;
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }
      .header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 14px;
        padding-bottom: 14px;
        border-bottom: 2px solid ${BRAND.indigo};
      }
      .brand {
        display: flex;
        align-items: center;
        gap: 14px;
      }
      .logo-wrap {
        width: 56px;
        height: 56px;
        border-radius: 12px;
        overflow: hidden;
        background: ${BRAND.nearBlack};
        flex-shrink: 0;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .logo-img { width: 56px; height: 56px; object-fit: cover; }
      .brand-name { font-size: 22px; font-weight: 800; color: ${BRAND.indigo}; letter-spacing: 0.04em; margin: 0; }
      .brand-doc { font-size: 12px; color: ${BRAND.muted}; margin: 2px 0 0; }
      .generated { font-size: 11px; color: ${BRAND.muted}; text-align: right; }
      .identity { margin: 18px 0 12px; }
      .identity h1 { font-size: 24px; margin: 0 0 4px; }
      .identity p { margin: 0 0 2px; color: ${BRAND.darkGray}; font-size: 13px; }
      .kpis { display: flex; gap: 10px; margin: 16px 0; }
      .kpi {
        flex: 1;
        border: 1px solid ${BRAND.midGray};
        border-radius: 12px;
        padding: 12px 10px;
        text-align: center;
      }
      .kpi.featured { background: #EEF0FA; border-color: ${BRAND.indigo}55; }
      .kpi .label { font-size: 9px; letter-spacing: 0.08em; text-transform: uppercase; color: ${BRAND.muted}; font-weight: 700; }
      .kpi .value { font-size: 22px; font-weight: 800; margin-top: 4px; }
      .section { margin-top: 20px; }
      .section h2 {
        font-size: 13px;
        text-transform: uppercase;
        letter-spacing: 0.08em;
        color: ${BRAND.indigo};
        margin: 0 0 10px;
        border-bottom: 1px solid ${BRAND.midGray};
        padding-bottom: 6px;
      }
      .counts { display: flex; gap: 10px; }
      .count-card {
        flex: 1;
        border: 1px solid ${BRAND.midGray};
        border-radius: 12px;
        padding: 12px;
        page-break-inside: avoid;
      }
      .count-card .name { font-size: 12px; font-weight: 700; }
      .count-card .num { font-size: 26px; font-weight: 800; margin: 4px 0; }
      .count-card .hint { font-size: 10px; color: ${BRAND.muted}; }
      .chart-box {
        border: 1px solid ${BRAND.midGray};
        border-radius: 12px;
        padding: 12px;
        margin-bottom: 10px;
        page-break-inside: avoid;
      }
      .chart-box h3 { font-size: 12px; margin: 0 0 8px; color: ${BRAND.darkGray}; }
      .chart-grid { display: flex; gap: 10px; }
      .chart-grid .chart-box { flex: 1; }
      .empty-chart { font-size: 11px; color: ${BRAND.muted}; padding: 24px 0; text-align: center; }
      .footer {
        margin-top: 22px;
        padding-top: 10px;
        border-top: 1px solid ${BRAND.midGray};
        font-size: 10px;
        color: ${BRAND.muted};
      }
    </style>
  </head>
  <body>
    <header class="header">
      <div class="brand">
        <div class="logo-wrap">${logo}</div>
        <div>
          <p class="brand-name">ASCENDRA</p>
          <p class="brand-doc">Perfil de eficiência · documento portátil</p>
        </div>
      </div>
      <p class="generated">Gerado em<br/>${escapeHtml(input.generatedAt)}</p>
    </header>

    <section class="identity">
      <h1>${escapeHtml(input.user.name)}</h1>
      <p>${escapeHtml(input.user.jobTitle || 'Colaborador')}</p>
      <p>Período em atividade: <strong>${periodStart} — ${periodEnd}</strong></p>
    </section>

    <section class="kpis">
      <div class="kpi featured">
        <div class="label">Eficiência geral</div>
        <div class="value" style="color:${BRAND.indigo}">${general}%</div>
      </div>
      <div class="kpi">
        <div class="label">Ativa</div>
        <div class="value" style="color:${BRAND.indigo}">${input.profile.activeEfficiency}%</div>
      </div>
      <div class="kpi">
        <div class="label">Reativa</div>
        <div class="value" style="color:${BRAND.purple}">${input.profile.reactiveEfficiency}%</div>
      </div>
      <div class="kpi">
        <div class="label">Preventiva</div>
        <div class="value" style="color:${BRAND.green}">${input.profile.preventiveEfficiency}%</div>
      </div>
    </section>

    <section class="section">
      <h2>Processos realizados</h2>
      <div class="counts">
        <div class="count-card">
          <div class="name" style="color:${BRAND.indigo}">Ativa</div>
          <div class="num">${input.completedByCategory.active}</div>
          <div class="hint">processos concluídos</div>
        </div>
        <div class="count-card">
          <div class="name" style="color:${BRAND.purple}">Reativa</div>
          <div class="num">${input.completedByCategory.reactive}</div>
          <div class="hint">processos concluídos</div>
        </div>
        <div class="count-card">
          <div class="name" style="color:${BRAND.green}">Preventiva</div>
          <div class="num">${input.completedByCategory.preventive}</div>
          <div class="hint">processos concluídos</div>
        </div>
      </div>
      <p style="font-size:11px;color:${BRAND.muted};margin:8px 0 0;">
        Total: ${totalProcesses} processo(s) · ${input.profile.totalCompletedTasks} etapa(s) avaliadas no período.
      </p>
    </section>

    <section class="section">
      <h2>Evolução da eficiência</h2>
      <div class="chart-box">
        <h3>Geral</h3>
        ${buildLineChartSvg(labels, input.monthly.map((entry) => entry.general), BRAND.indigo)}
      </div>
      <div class="chart-grid">
        <div class="chart-box">
          <h3>Ativa</h3>
          ${buildLineChartSvg(labels, input.monthly.map((entry) => entry.active), BRAND.indigo, 240, 150)}
        </div>
        <div class="chart-box">
          <h3>Reativa</h3>
          ${buildLineChartSvg(labels, input.monthly.map((entry) => entry.reactive), BRAND.purple, 240, 150)}
        </div>
        <div class="chart-box">
          <h3>Preventiva</h3>
          ${buildLineChartSvg(labels, input.monthly.map((entry) => entry.preventive), BRAND.green, 240, 150)}
        </div>
      </div>
    </section>

    <footer class="footer">
      Documento gerado pelo Ascendra. Contém apenas o perfil de eficiência do colaborador — sem avaliações internas do gestor.
    </footer>
  </body>
</html>`;
}

function countCompletedProcesses(
  processes: ProcessWithSteps[],
): Record<'active' | 'reactive' | 'preventive', number> {
  const counts = { active: 0, reactive: 0, preventive: 0 };
  processes.forEach((process) => {
    if (process.status !== 'completed' || process.isReactiveTemplate) return;
    counts[process.category] += 1;
  });
  return counts;
}

export async function exportEfficiencyProfilePdf(input: ExportProfileInput): Promise<void> {
  const [monthlyAll, related, logoSrc] = await Promise.all([
    listMonthlyEfficiency(),
    listRelatedProcessesForUser(input.user.id),
    resolveLogoSrc(),
  ]);

  const monthly = monthlyAll
    .filter((entry) => entry.userId === input.user.id)
    .sort((a, b) => a.month.localeCompare(b.month));

  const completedByCategory = countCompletedProcesses(related);

  const generatedAt = new Date().toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const html = buildHtml({
    user: input.user,
    profile: input.profile,
    monthly,
    completedByCategory,
    logoSrc,
    generatedAt,
  });

  if (Platform.OS === 'web') {
    await printHtmlOnWeb(html);
    return;
  }

  const { uri } = await Print.printToFileAsync({ html });

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, {
      mimeType: 'application/pdf',
      dialogTitle: 'Exportar perfil de eficiência',
      UTI: 'com.adobe.pdf',
    });
    return;
  }

  await Print.printAsync({ html });
}
