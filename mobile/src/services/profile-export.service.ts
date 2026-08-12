import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { EfficiencyProfile, User, CATEGORY_LABELS } from '@/types';

interface ExportProfileInput {
  user: Pick<User, 'name' | 'jobTitle'>;
  profile: EfficiencyProfile;
}

export async function exportEfficiencyProfilePdf(input: ExportProfileInput): Promise<void> {
  const { user, profile } = input;
  const period = `${profile.periodStart} — ${profile.periodEnd}`;

  const html = `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8" />
        <style>
          body { font-family: Arial, sans-serif; color: #171A21; padding: 32px; }
          h1 { color: #3F51B5; font-size: 28px; margin-bottom: 4px; }
          .subtitle { color: #3A3F52; margin-bottom: 24px; }
          .card { border: 1px solid #D9DCE3; border-radius: 12px; padding: 16px; margin-bottom: 12px; }
          .label { font-size: 12px; color: #8A90A2; text-transform: uppercase; letter-spacing: 0.08em; }
          .value { font-size: 24px; font-weight: bold; margin-top: 4px; }
          .footer { margin-top: 32px; font-size: 11px; color: #8A90A2; }
        </style>
      </head>
      <body>
        <h1>Ascendra — Perfil de Eficiência</h1>
        <p class="subtitle">${user.name}${user.jobTitle ? ` · ${user.jobTitle}` : ''}</p>
        <p class="subtitle">Período: ${period}</p>

        <div class="card">
          <div class="label">${CATEGORY_LABELS.active}</div>
          <div class="value">${profile.activeEfficiency}%</div>
        </div>
        <div class="card">
          <div class="label">${CATEGORY_LABELS.reactive}</div>
          <div class="value">${profile.reactiveEfficiency}%</div>
        </div>
        <div class="card">
          <div class="label">${CATEGORY_LABELS.preventive}</div>
          <div class="value">${profile.preventiveEfficiency}%</div>
        </div>
        <div class="card">
          <div class="label">Tarefas concluídas</div>
          <div class="value">${profile.totalCompletedTasks}</div>
        </div>

        <p class="footer">
          Documento gerado pelo Ascendra. Não contém avaliações internas do gestor nem dados organizacionais sensíveis.
        </p>
      </body>
    </html>
  `;

  const { uri } = await Print.printToFileAsync({ html });

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, {
      mimeType: 'application/pdf',
      dialogTitle: 'Exportar Perfil de Eficiência',
    });
  }
}
