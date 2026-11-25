/** Envio de e-mail (convite e código de senha) com transporte SMTP simulado. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// O módulo de e-mail real é usado aqui; o nodemailer é simulado.
vi.unmock('./mail');
const sendMail = vi.fn(async (_message: unknown) => ({ messageId: 'id-teste' }));
const verify = vi.fn(async () => true);
vi.mock('nodemailer', () => ({
  default: { createTransport: vi.fn(() => ({ sendMail, verify })) },
}));

const SMTP_ENV = {
  SMTP_HOST: 'smtp.gmail.com',
  SMTP_PORT: '587',
  SMTP_USER: 'ascendra.teste@gmail.com',
  SMTP_PASS: 'senha-de-app-16-chars',
  MAIL_FROM: 'ascendra.teste@gmail.com',
};

// Chaves vazias (e não removidas) impedem que o carregador de .env preencha o SMTP real.
function setSmtp(env: Record<string, string>) {
  for (const key of Object.keys(SMTP_ENV)) process.env[key] = '';
  Object.assign(process.env, env);
}

beforeEach(() => {
  sendMail.mockClear();
  verify.mockClear();
  setSmtp(SMTP_ENV);
});

afterEach(() => {
  setSmtp({});
});

describe('envio de e-mail', () => {
  it('recusa o envio quando o SMTP não está configurado', async () => {
    setSmtp({});
    const mail = await import('./mail');
    await expect(
      mail.sendPasswordResetEmail({ to: 'a@b.com', code: '123456', expiresAt: '2030-01-01T00:00:00.000Z' }),
    ).rejects.toThrow(/e-mail/);
  });

  it('recusa Hotmail/Outlook pessoal, que não aceita senha no SMTP', async () => {
    setSmtp({ ...SMTP_ENV, SMTP_USER: 'pessoa@hotmail.com', MAIL_FROM: 'pessoa@hotmail.com' });
    const mail = await import('./mail');
    await expect(
      mail.sendPasswordResetEmail({ to: 'a@b.com', code: '123456', expiresAt: '2030-01-01T00:00:00.000Z' }),
    ).rejects.toMatchObject({ status: 502 });
  });

  it('envia o convite com link, prazo e papel, escapando o HTML', async () => {
    const mail = await import('./mail');
    await mail.sendInviteEmail({
      to: 'convidada@teste.dev',
      organizationName: 'Grupo <Aurora>',
      inviterName: 'Carla & Filhos',
      role: 'employee',
      acceptUrl: 'https://app.teste/register?invite=1&token=abc',
      expiresAt: '2030-01-01T12:00:00.000Z',
    });
    expect(sendMail).toHaveBeenCalledTimes(1);
    const message = sendMail.mock.calls[0][0] as unknown as { to: string; subject: string; text: string; html: string };
    expect(message.to).toBe('convidada@teste.dev');
    expect(message.subject).toContain('Grupo <Aurora>');
    expect(message.text).toContain('https://app.teste/register?invite=1&token=abc');
    expect(message.text).toContain('colaborador');
    expect(message.html).toContain('Grupo &lt;Aurora&gt;');
    expect(message.html).toContain('Carla &amp; Filhos');
    expect(message.html).not.toContain('<Aurora>');
  });

  it('envia o código de redefinição de senha', async () => {
    const mail = await import('./mail');
    await mail.sendPasswordResetEmail({ to: 'senha@teste.dev', code: '654321', expiresAt: '2030-01-01T00:00:00.000Z' });
    const message = sendMail.mock.calls[0][0] as unknown as { text: string; html: string };
    expect(message.text).toContain('654321');
    expect(message.html).toContain('654321');
  });

  it('testa a conexão SMTP', async () => {
    const mail = await import('./mail');
    await mail.verifySmtpConnection();
    expect(verify).toHaveBeenCalledTimes(1);
  });

  it('informa falha de autenticação quando o servidor recusa a senha', async () => {
    sendMail.mockRejectedValueOnce(Object.assign(new Error('535 bad'), { code: 'EAUTH', responseCode: 535 }));
    const mail = await import('./mail');
    await expect(
      mail.sendPasswordResetEmail({ to: 'senha@teste.dev', code: '000000', expiresAt: '2030-01-01T00:00:00.000Z' }),
    ).rejects.toBeDefined();
  });
});
