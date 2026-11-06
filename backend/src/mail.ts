import nodemailer from 'nodemailer';
import { INVITE_TTL_HOURS, UserRole } from '@ascendra/shared';
import { config, isConsumerMicrosoftMailbox, isSmtpConfigured } from './config';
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
  if (isConsumerMicrosoftMailbox(config.smtp.user) || isConsumerMicrosoftMailbox(config.smtp.from)) {
    throw new HttpError(
      502,
      'O servidor de e-mail recusou o login. Conta Hotmail/Outlook pessoal não aceita senha no SMTP. Use Gmail com senha de app em SMTP_USER e SMTP_PASS.',
    );
  }
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: config.smtp.host,
      port: config.smtp.port,
      secure: config.smtp.secure,
      requireTLS: !config.smtp.secure,
      auth: { user: config.smtp.user, pass: config.smtp.pass },
    });
  }
  return transporter;
}

export async function verifySmtpConnection(): Promise<void> {
  await getTransporter().verify();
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

  await sendAscendraMail({ to: input.to, subject, text, html });
}

export async function sendPasswordResetEmail(input: { to: string; code: string; expiresAt: string }): Promise<void> {
  const expires = formatExpiry(input.expiresAt);
  const subject = 'Código para redefinir sua senha no Ascendra';
  const text = [
    'Use este código para redefinir sua senha no Ascendra:',
    input.code,
    '',
    `O código vale por 15 minutos e expira em ${expires} (horário de Brasília).`,
    'Se você não pediu esta troca, ignore este e-mail. Sua senha permanece a mesma.',
  ].join('\n');
  const html = `
    <p>Use este código para redefinir sua senha no Ascendra:</p>
    <p style="font-size:28px;font-weight:700;letter-spacing:6px">${escapeHtml(input.code)}</p>
    <p>O código vale <strong>15 minutos</strong> e expira em ${escapeHtml(expires)} (horário de Brasília).</p>
    <p style="color:#8A90A2;font-size:12px">Se você não pediu esta troca, ignore este e-mail. Sua senha permanece a mesma.</p>
  `;
  await sendAscendraMail({ to: input.to, subject, text, html });
}

async function sendAscendraMail(input: { to: string; subject: string; text: string; html: string }): Promise<void> {
  try {
    const sent = await getTransporter().sendMail({
      from: `Ascendra <${config.smtp.from}>`,
      to: input.to,
      subject: input.subject,
      text: input.text,
      html: input.html,
    });
    console.info(`[ascendra] E-mail enviado para ${input.to} (${sent.messageId || 'sem id'}).`);
  } catch (error) {
    console.error('[ascendra] Falha ao enviar e-mail:', error);
    const code = typeof error === 'object' && error && 'code' in error ? String((error as { code?: string }).code) : '';
    const responseCode =
      typeof error === 'object' && error && 'responseCode' in error
        ? Number((error as { responseCode?: number }).responseCode)
        : 0;
    if (code === 'EAUTH' || responseCode === 535) {
      if (isConsumerMicrosoftMailbox(config.smtp.user) || isConsumerMicrosoftMailbox(config.smtp.from)) {
        throw new HttpError(
          502,
          'O servidor de e-mail recusou o login. Conta Hotmail/Outlook pessoal não aceita senha no SMTP. Use Gmail com senha de app em SMTP_USER e SMTP_PASS.',
        );
      }
      throw new HttpError(
        502,
        'O Gmail recusou o login. Use uma senha de app (não a senha da conta) em SMTP_PASS, com verificação em duas etapas ligada.',
      );
    }
    throw new HttpError(502, 'Não foi possível enviar o e-mail para este endereço. Confira o SMTP e tente novamente.');
  }
}
