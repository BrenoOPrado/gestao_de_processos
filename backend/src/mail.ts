import nodemailer from 'nodemailer';
import { INVITE_TTL_HOURS, UserRole } from '@ascendra/shared';
import { config, isSmtpConfigured } from './config';
import { HttpError, serviceUnavailable } from './errors';

const ROLE_LABEL: Record<UserRole, string> = {
  manager: 'gestor',
  employee: 'colaborador',
};

let transporter: nodemailer.Transporter | undefined;

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatExpiry(iso: string): string {
  return new Date(iso).toLocaleString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getTransporter(): nodemailer.Transporter {
  if (!isSmtpConfigured()) {
    throw serviceUnavailable(
      'O envio de e-mail não está configurado. Defina SMTP_HOST, SMTP_USER e SMTP_PASS em backend/.env e reinicie a API.',
    );
  }
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: config.smtp.host,
      port: config.smtp.port,
      secure: config.smtp.secure,
      auth: { user: config.smtp.user, pass: config.smtp.pass },
    });
  }
  return transporter;
}

export async function sendInviteEmail(input: {
  to: string;
  organizationName: string;
  inviterName: string;
  role: UserRole;
  acceptUrl: string;
  expiresAt: string;
}): Promise<void> {
  const roleLabel = ROLE_LABEL[input.role];
  const expires = formatExpiry(input.expiresAt);
  const subject = `Convite para ${input.organizationName} no Ascendra`;
  const text = [
    `${input.inviterName} convidou você para entrar em ${input.organizationName} como ${roleLabel}.`,
    '',
    `Abra este link para criar sua conta (válido por ${INVITE_TTL_HOURS} horas e de uso único):`,
    input.acceptUrl,
    '',
    `Expira em ${expires} (horário de Brasília).`,
    'Se o link expirar, for usado ou vazar, peça ao gestor que envie o convite novamente.',
    '',
    'Se você não esperava este e-mail, ignore-o.',
  ].join('\n');

  const html = `
    <p>${escapeHtml(input.inviterName)} convidou você para entrar em <strong>${escapeHtml(input.organizationName)}</strong> como <strong>${escapeHtml(roleLabel)}</strong>.</p>
    <p><a href="${escapeHtml(input.acceptUrl)}" style="display:inline-block;padding:12px 18px;background:#3F51B5;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:700">Aceitar convite</a></p>
    <p>O link vale <strong>${INVITE_TTL_HOURS} horas</strong> e só pode ser usado <strong>uma vez</strong>. Expira em ${escapeHtml(expires)} (horário de Brasília).</p>
    <p>Se expirar, já tiver sido usado ou houver vazamento, peça ao gestor que envie o convite novamente.</p>
    <p style="color:#8A90A2;font-size:12px">Se o botão não abrir, copie: ${escapeHtml(input.acceptUrl)}</p>
    <p style="color:#8A90A2;font-size:12px">Se você não esperava este e-mail, ignore-o.</p>
  `;

  try {
    await getTransporter().sendMail({
      from: `Ascendra <${config.smtp.from}>`,
      to: input.to,
      subject,
      text,
      html,
    });
  } catch (error) {
    console.error('[ascendra] Falha ao enviar convite por e-mail:', error);
    throw new HttpError(502, 'Não foi possível enviar o e-mail para este endereço. Confira o SMTP e tente novamente.');
  }
}
