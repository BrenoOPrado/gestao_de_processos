/** Inicialização de segurança, conta de revisor e avisos de configuração de e-mail. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { closeApp, call } from '../test/harness';

const SMTP_KEYS = ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASS', 'MAIL_FROM'];
const SAVED = Object.fromEntries(SMTP_KEYS.map((key) => [key, process.env[key]]));

beforeEach(() => {
  vi.spyOn(console, 'info').mockImplementation(() => undefined);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(async () => {
  vi.restoreAllMocks();
  for (const key of SMTP_KEYS) {
    if (SAVED[key] === undefined) delete process.env[key];
    else process.env[key] = SAVED[key] as string;
  }
  delete process.env.REVIEWER_EMAIL;
  delete process.env.REVIEWER_PASSWORD;
  await closeApp();
});

describe('conta de revisor', () => {
  it('não faz nada sem configuração e cria a conta quando configurada', async () => {
    const { ensureReviewerAccount } = await import('./reviewer-seed');
    await expect(ensureReviewerAccount()).resolves.toBeUndefined();

    process.env.REVIEWER_EMAIL = 'revisor.loja@teste.dev';
    process.env.REVIEWER_PASSWORD = 'senha-revisor-2026';
    await ensureReviewerAccount();
    const login = await call('POST', '/api/auth/login', undefined, {
      email: 'revisor.loja@teste.dev',
      password: 'senha-revisor-2026',
    });
    expect(login.status).toBe(200);

    // Segunda chamada reconhece a conta existente.
    await expect(ensureReviewerAccount()).resolves.toBeUndefined();
  });

  it('recusa senha de revisor curta demais', async () => {
    const { ensureReviewerAccount } = await import('./reviewer-seed');
    process.env.REVIEWER_EMAIL = 'revisor.curto@teste.dev';
    process.env.REVIEWER_PASSWORD = 'curta';
    await expect(ensureReviewerAccount()).rejects.toThrow(/REVIEWER_PASSWORD/);
  });
});

describe('inicialização de segurança', () => {
  it('avisa quando o SMTP não está configurado', async () => {
    for (const key of SMTP_KEYS) process.env[key] = '';
    const { bootstrapSecurity } = await import('./bootstrap');
    await bootstrapSecurity();
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('SMTP não configurado'));
  });

  it('avisa sobre Hotmail/Outlook pessoal e não tenta conectar', async () => {
    process.env.SMTP_HOST = 'smtp.office365.com';
    process.env.SMTP_USER = 'pessoa@hotmail.com';
    process.env.SMTP_PASS = 'senha';
    process.env.MAIL_FROM = 'pessoa@hotmail.com';
    const { bootstrapSecurity } = await import('./bootstrap');
    await bootstrapSecurity();
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('Hotmail'));
  });

  it('confirma a conexão SMTP quando configurada e corretamente', async () => {
    process.env.SMTP_HOST = 'smtp.teste.local';
    process.env.SMTP_USER = 'ascendra.teste@gmail.com';
    process.env.SMTP_PASS = 'senha-de-app';
    process.env.MAIL_FROM = 'ascendra.teste@gmail.com';
    const { bootstrapSecurity } = await import('./bootstrap');
    await bootstrapSecurity();
    expect(console.info).toHaveBeenCalledWith(expect.stringContaining('SMTP ok'));
  });
});
