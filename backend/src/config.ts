import './load-env';

/** Configuração do servidor lida a partir de variáveis de ambiente. */

function env(name: string): string {
  return process.env[name] ?? '';
}

function trimmed(name: string): string {
  return env(name).trim();
}

function smtpPort(): number {
  return Number(process.env.SMTP_PORT ?? 587);
}

function readSmtp() {
  const port = smtpPort();
  const user = trimmed('SMTP_USER');
  return {
    host: trimmed('SMTP_HOST'),
    port,
    secure: process.env.SMTP_SECURE === 'true' || port === 465,
    user,
    pass: env('SMTP_PASS').replace(/\s+/g, ''),
    from: (trimmed('MAIL_FROM') || user).trim(),
  };
}

function readReviewer() {
  return {
    email: trimmed('REVIEWER_EMAIL'),
    password: env('REVIEWER_PASSWORD'),
    name: trimmed('REVIEWER_NAME') || 'Play Reviewer',
    organizationName: trimmed('REVIEWER_ORG') || 'Ascendra Review',
  };
}

export const config = {
  get isProduction() {
    return process.env.NODE_ENV === 'production';
  },
  get port() {
    return Number(process.env.PORT ?? 4000);
  },
  get corsOrigin() {
    return process.env.CORS_ORIGIN ?? '*';
  },
  get databaseUrl() {
    return trimmed('DATABASE_URL') || 'postgresql://ascendra:ascendra@127.0.0.1:5432/ascendra';
  },
  get databaseReset() {
    return process.env.DATABASE_RESET === '1';
  },
  get publicAppUrl() {
    return (process.env.PUBLIC_APP_URL ?? 'http://localhost:8081').replace(/\/$/, '');
  },
  appScheme: 'ascendra',
  get supportEmail() {
    return trimmed('SUPPORT_EMAIL');
  },
  get reviewer() {
    return readReviewer();
  },
  get smtp() {
    return readSmtp();
  },
};

export function isSmtpConfigured(): boolean {
  const smtp = readSmtp();
  return Boolean(smtp.host && smtp.user && smtp.pass && smtp.from);
}

export function smtpConfigStatus(): string {
  const smtp = readSmtp();
  const missing = [
    !smtp.host && 'SMTP_HOST',
    !smtp.user && 'SMTP_USER',
    !smtp.pass && 'SMTP_PASS',
    !smtp.from && 'MAIL_FROM',
  ].filter(Boolean);
  if (missing.length) return `faltando ${missing.join(', ')}`;
  return `${smtp.host}:${smtp.port} como ${smtp.user}`;
}

export function isConsumerMicrosoftMailbox(address: string): boolean {
  const host = address.trim().toLowerCase().split('@')[1] ?? '';
  return host === 'hotmail.com' || host === 'outlook.com' || host === 'live.com' || host === 'msn.com';
}

export function isReviewerConfigured(): boolean {
  const reviewer = readReviewer();
  return Boolean(reviewer.email && reviewer.password);
}
