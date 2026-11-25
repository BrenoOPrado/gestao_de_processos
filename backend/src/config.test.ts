/** Configuração lida do ambiente e carregador de .env (testado com o arquivo real do projeto ausente). */
import { afterEach, describe, expect, it, vi } from 'vitest';

const KEYS = [
  'PORT', 'CORS_ORIGIN', 'DATABASE_URL', 'DATABASE_RESET', 'PUBLIC_APP_URL', 'SUPPORT_EMAIL', 'NODE_ENV',
  'SMTP_HOST', 'SMTP_PORT', 'SMTP_SECURE', 'SMTP_USER', 'SMTP_PASS', 'MAIL_FROM',
  'REVIEWER_EMAIL', 'REVIEWER_PASSWORD', 'REVIEWER_NAME', 'REVIEWER_ORG',
];

afterEach(() => {
  for (const key of KEYS) delete process.env[key];
});

describe('configuração', () => {
  it('usa valores padrão quando nada é definido', async () => {
    const { config } = await import('./config');
    expect(config.port).toBe(4000);
    expect(config.corsOrigin).toBe('*');
    expect(config.databaseUrl).toContain('postgresql://');
    expect(config.databaseReset).toBe(false);
    expect(config.publicAppUrl).toBe('http://localhost:8081');
    expect(config.isProduction).toBe(false);
    expect(config.reviewer.name).toBe('Play Reviewer');
    expect(config.reviewer.organizationName).toBe('Ascendra Review');
  });

  it('lê o ambiente informado e remove a barra final da URL pública', async () => {
    process.env.PORT = '4100';
    process.env.CORS_ORIGIN = 'https://app.teste';
    process.env.DATABASE_RESET = '1';
    process.env.NODE_ENV = 'production';
    process.env.PUBLIC_APP_URL = 'https://ascendra.teste/';
    process.env.SUPPORT_EMAIL = ' suporte@teste.dev ';
    const { config } = await import('./config');
    expect(config.port).toBe(4100);
    expect(config.corsOrigin).toBe('https://app.teste');
    expect(config.databaseReset).toBe(true);
    expect(config.isProduction).toBe(true);
    expect(config.publicAppUrl).toBe('https://ascendra.teste');
    expect(config.supportEmail).toBe('suporte@teste.dev');
  });

  it('informa quais campos SMTP faltam e identifica contas Microsoft pessoais', async () => {
    const { isSmtpConfigured, smtpConfigStatus, isConsumerMicrosoftMailbox } = await import('./config');
    expect(isSmtpConfigured()).toBe(false);
    expect(smtpConfigStatus()).toContain('SMTP_HOST');
    process.env.SMTP_HOST = 'smtp.teste.local';
    process.env.SMTP_PORT = '465';
    process.env.SMTP_USER = 'ascendra@teste.dev';
    process.env.SMTP_PASS = 'senha de app';
    process.env.MAIL_FROM = 'ascendra@teste.dev';
    expect(isSmtpConfigured()).toBe(true);
    expect(smtpConfigStatus()).toContain('smtp.teste.local');
    expect(isConsumerMicrosoftMailbox('pessoa@outlook.com')).toBe(true);
    expect(isConsumerMicrosoftMailbox('pessoa@live.com')).toBe(true);
    expect(isConsumerMicrosoftMailbox('gestora@empresa.com.br')).toBe(false);
  });

  it('só considera o revisor configurado com e-mail e senha', async () => {
    const { isReviewerConfigured } = await import('./config');
    expect(isReviewerConfigured()).toBe(false);
    process.env.REVIEWER_EMAIL = 'revisor@teste.dev';
    expect(isReviewerConfigured()).toBe(false);
    process.env.REVIEWER_PASSWORD = 'senha-revisor-2026';
    expect(isReviewerConfigured()).toBe(true);
  });
});

describe('carregador de .env', () => {
  it('aplica o arquivo do backend ao ambiente sem falhar', async () => {
    vi.resetModules();
    vi.doUnmock('./load-env');
    await expect(import('./load-env')).resolves.toBeDefined();
    expect(process.env.NODE_ENV).toBeDefined();
    vi.doMock('./load-env', () => ({}));
  });
});
