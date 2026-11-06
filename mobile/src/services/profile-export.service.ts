import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import { EfficiencyProfile, MonthlyEfficiencyEntry, ProcessWithSteps, User, AppLanguageCode, getEfficiencyPresentation } from '@/types';
import { createTranslator, formatMonthYearLabel, monthShortLabel, translate } from '@/i18n/catalog';
import { listMonthlyEfficiency, listRelatedProcessesForUser } from '@/services/processes.service';
import { ASCENDRA_ICON_DATA_URI } from '@/brand/ascendra-icon-data';

interface ExportProfileInput {
  user: Pick<User, 'id' | 'name' | 'jobTitle' | 'createdAt'>;
  profile: EfficiencyProfile;
  language?: AppLanguageCode;
}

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

function averageWithData(values: number[]): number {
  const withData = values.filter((value) => value > 0);
  if (withData.length === 0) return 0;
  return Math.round(withData.reduce((sum, value) => sum + value, 0) / withData.length);
}

function buildBandTimeline(labels: string[], values: number[], t: (key: string) => string): string {
  if (values.length === 0) {
    return `<div class="empty-chart">${escapeHtml(t('charts.emptyExport'))}</div>`;
  }

  return `<div class="band-row">${labels
    .map((label, index) => {
      const band = getEfficiencyPresentation(values[index] ?? 0);
      return `<div class="band-pill" style="border-color:${band.color}55;background:${band.color}14">
        <span class="band-month">${escapeHtml(label)}</span>
        <span class="band-label" style="color:${band.color}">${escapeHtml(t(`domain.efficiency.${band.band}`))}</span>
      </div>`;
    })
    .join('')}</div>`;
}

async function waitForPrintableDocument(frameWindow: Window, frameDocument: Document): Promise<void> {
  if (frameDocument.readyState !== 'complete') {
    await new Promise<void>((resolve) => {
      frameWindow.addEventListener('load', () => resolve(), { once: true });
    });
  }
  const images = Array.from(frameDocument.images);
  await Promise.all(
    images.map((image) =>
      image.decode ? image.decode().catch(() => undefined) : Promise.resolve(),
    ),
  );
}

function printHtmlOnWeb(html: string): Promise<void> {
  const doc = (globalThis as { document?: Document }).document;
  if (!doc?.body) {
    return Promise.reject(new Error(translate('errors.printUnavailable')));
  }

  return new Promise((resolve, reject) => {
    const iframe = doc.createElement('iframe');
    iframe.setAttribute('aria-hidden', 'true');
    iframe.style.position = 'fixed';
    iframe.style.left = '0';
    iframe.style.top = '0';
    iframe.style.width = '794px';
    iframe.style.height = '1123px';
    iframe.style.opacity = '0';
    iframe.style.pointerEvents = 'none';
    iframe.style.border = '0';
    iframe.style.zIndex = '-1';
    doc.body.appendChild(iframe);

    const frameWindow = iframe.contentWindow;
    const frameDocument = iframe.contentDocument ?? frameWindow?.document;
    if (!frameWindow || !frameDocument) {
      iframe.remove();
      reject(new Error(translate('errors.pdfPrepare')));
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
    void waitForPrintableDocument(frameWindow, frameDocument)
      .then(() => {
        frameWindow.focus();
        frameWindow.print();
      })
      .catch(() => {
        iframe.remove();
        reject(new Error(translate('errors.pdfPrepare')));
      });
    globalThis.setTimeout(finish, 120000);
  });
}

function buildHtml(input: {
  user: ExportProfileInput['user'];
  profile: EfficiencyProfile;
  monthly: MonthlyEfficiencyEntry[];
  completedByCategory: Record<'active' | 'reactive' | 'preventive', number>;
  generatedAt: string;
  language: AppLanguageCode;
  t: (key: string, options?: Record<string, string | number>) => string;
}): string {
  const general = averageWithData([
    input.profile.activeEfficiency,
    input.profile.reactiveEfficiency,
    input.profile.preventiveEfficiency,
  ]);
  const generalBand = getEfficiencyPresentation(general);
  const activeBand = getEfficiencyPresentation(input.profile.activeEfficiency);
  const reactiveBand = getEfficiencyPresentation(input.profile.reactiveEfficiency);
  const preventiveBand = getEfficiencyPresentation(input.profile.preventiveEfficiency);
  const periodStart = formatMonthYearLabel(input.t, input.user.createdAt || input.profile.periodStart);
  const lastMonth = input.monthly[input.monthly.length - 1]?.month;
  const periodEnd = formatMonthYearLabel(input.t, lastMonth ? `${lastMonth}-28` : input.profile.periodEnd);
  const labels = input.monthly.map((entry) => monthShortLabel(input.t, entry.month));
  const totalProcesses =
    input.completedByCategory.active +
    input.completedByCategory.reactive +
    input.completedByCategory.preventive;
  const logo = `<img class="logo-img" src="${ASCENDRA_ICON_DATA_URI}" alt="Ascendra" />`;

  return `<!DOCTYPE html>
<html lang="${input.language === 'en' ? 'en' : 'pt-BR'}">
  <head>
    <meta charset="utf-8" />
    <title>${escapeHtml(input.t('export.docTitle', { name: input.user.name }))}</title>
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
      .kpi .value { font-size: 16px; font-weight: 800; margin-top: 6px; }
      .band-row { display: flex; flex-wrap: wrap; gap: 8px; }
      .band-pill {
        min-width: 72px;
        border: 1px solid ${BRAND.midGray};
        border-radius: 10px;
        padding: 8px 10px;
        text-align: center;
      }
      .band-month { display: block; font-size: 10px; color: ${BRAND.muted}; text-transform: uppercase; letter-spacing: 0.04em; }
      .band-label { display: block; font-size: 13px; font-weight: 800; margin-top: 4px; }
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
          <p class="brand-doc">${escapeHtml(input.t('export.brandDoc'))}</p>
        </div>
      </div>
      <p class="generated">${escapeHtml(input.t('export.generated'))}<br/>${escapeHtml(input.generatedAt)}</p>
    </header>

    <section class="identity">
      <h1>${escapeHtml(input.user.name)}</h1>
      <p>${escapeHtml(input.user.jobTitle || input.t('export.fallbackRole'))}</p>
      <p>${escapeHtml(input.t('export.period'))} <strong>${periodStart} — ${periodEnd}</strong></p>
    </section>

    <section class="kpis">
      <div class="kpi featured" style="border-color:${generalBand.color}55">
        <div class="label">${escapeHtml(input.t('export.general'))}</div>
        <div class="value" style="color:${generalBand.color}">${escapeHtml(input.t(`domain.efficiency.${generalBand.band}`))}</div>
      </div>
      <div class="kpi" style="border-color:${activeBand.color}44">
        <div class="label">${escapeHtml(input.t('domain.category.active'))}</div>
        <div class="value" style="color:${activeBand.color}">${escapeHtml(input.t(`domain.efficiency.${activeBand.band}`))}</div>
      </div>
      <div class="kpi" style="border-color:${reactiveBand.color}44">
        <div class="label">${escapeHtml(input.t('domain.category.reactive'))}</div>
        <div class="value" style="color:${reactiveBand.color}">${escapeHtml(input.t(`domain.efficiency.${reactiveBand.band}`))}</div>
      </div>
      <div class="kpi" style="border-color:${preventiveBand.color}44">
        <div class="label">${escapeHtml(input.t('domain.category.preventive'))}</div>
        <div class="value" style="color:${preventiveBand.color}">${escapeHtml(input.t(`domain.efficiency.${preventiveBand.band}`))}</div>
      </div>
    </section>

    <section class="section">
      <h2>${escapeHtml(input.t('export.completedTitle'))}</h2>
      <div class="counts">
        <div class="count-card">
          <div class="name" style="color:${BRAND.indigo}">${escapeHtml(input.t('domain.category.active'))}</div>
          <div class="num">${input.completedByCategory.active}</div>
          <div class="hint">${escapeHtml(input.t('export.completedHint'))}</div>
        </div>
        <div class="count-card">
          <div class="name" style="color:${BRAND.purple}">${escapeHtml(input.t('domain.category.reactive'))}</div>
          <div class="num">${input.completedByCategory.reactive}</div>
          <div class="hint">${escapeHtml(input.t('export.completedHint'))}</div>
        </div>
        <div class="count-card">
          <div class="name" style="color:${BRAND.green}">${escapeHtml(input.t('domain.category.preventive'))}</div>
          <div class="num">${input.completedByCategory.preventive}</div>
          <div class="hint">${escapeHtml(input.t('export.completedHint'))}</div>
        </div>
      </div>
      <p style="font-size:11px;color:${BRAND.muted};margin:8px 0 0;">
        ${escapeHtml(input.t('export.totalLine', { processes: totalProcesses, steps: input.profile.totalCompletedTasks }))}
      </p>
    </section>

    <section class="section">
      <h2>${escapeHtml(input.t('export.evolution'))}</h2>
      <div class="chart-box">
        <h3>${escapeHtml(input.t('domain.category.general'))}</h3>
        ${buildBandTimeline(labels, input.monthly.map((entry) => entry.general), input.t)}
      </div>
      <div class="chart-grid">
        <div class="chart-box">
          <h3>${escapeHtml(input.t('domain.category.active'))}</h3>
          ${buildBandTimeline(labels, input.monthly.map((entry) => entry.active), input.t)}
        </div>
        <div class="chart-box">
          <h3>${escapeHtml(input.t('domain.category.reactive'))}</h3>
          ${buildBandTimeline(labels, input.monthly.map((entry) => entry.reactive), input.t)}
        </div>
        <div class="chart-box">
          <h3>${escapeHtml(input.t('domain.category.preventive'))}</h3>
          ${buildBandTimeline(labels, input.monthly.map((entry) => entry.preventive), input.t)}
        </div>
      </div>
    </section>

    <footer class="footer">
      ${escapeHtml(input.t('export.footer'))}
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
  const language = input.language === 'en' ? 'en' : 'pt';
  const t = createTranslator(language);
  const locale = language === 'en' ? 'en-US' : 'pt-BR';
  const [monthlyAll, related] = await Promise.all([
    listMonthlyEfficiency(),
    listRelatedProcessesForUser(input.user.id),
  ]);

  const monthly = monthlyAll
    .filter((entry) => entry.userId === input.user.id)
    .sort((a, b) => a.month.localeCompare(b.month));

  const completedByCategory = countCompletedProcesses(related);

  const generatedAt = new Date().toLocaleString(locale, {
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
    generatedAt,
    language,
    t,
  });

  if (Platform.OS === 'web') {
    await printHtmlOnWeb(html);
    return;
  }

  const { uri } = await Print.printToFileAsync({ html });

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, {
      mimeType: 'application/pdf',
      dialogTitle: t('export.dialogTitle'),
      UTI: 'com.adobe.pdf',
    });
    return;
  }

  await Print.printAsync({ html });
}
