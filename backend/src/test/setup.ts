/**
 * Ambiente comum dos testes do backend: segredos fixos (sem gravar cofre no
 * disco), modo de teste e e-mail simulado (nenhum SMTP real é usado).
 */
import { vi } from 'vitest';

process.env.AUTH_SECRET ??= 'test-auth-secret-0123456789abcdef';
process.env.DATA_SECRET ??= 'test-data-secret-0123456789abcdef';
process.env.NODE_ENV = 'test';
// SMTP fictício: o envio é simulado (ver vi.mock abaixo), mas o serviço exige configuração.
process.env.SMTP_HOST ??= 'smtp.teste.local';
process.env.SMTP_PORT ??= '587';
process.env.SMTP_USER ??= 'ascendra.teste@gmail.com';
process.env.SMTP_PASS ??= 'senha-de-teste';
process.env.MAIL_FROM ??= 'ascendra.teste@gmail.com';

// O carregador de .env do projeto não roda nos testes: o ambiente é o definido aqui e nos testes.
vi.mock('../load-env', () => ({}));

vi.mock('../mail', () => ({
  sendInviteEmail: vi.fn(async () => undefined),
  sendPasswordResetEmail: vi.fn(async () => undefined),
  verifySmtpConnection: vi.fn(async () => undefined),
}));
