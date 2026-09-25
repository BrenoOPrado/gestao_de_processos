/** Configuração do servidor lida a partir de variáveis de ambiente. */
const smtpPort = Number(process.env.SMTP_PORT ?? 587);
const isProduction = process.env.NODE_ENV === 'production';

export const config = {
  isProduction,
  port: Number(process.env.PORT ?? 4000),
  corsOrigin: process.env.CORS_ORIGIN ?? '*',
  /** URL do PostgreSQL. Padrão local: postgresql://ascendra:ascendra@127.0.0.1:5432/ascendra */
  databaseUrl: process.env.DATABASE_URL?.trim() || 'postgresql://ascendra:ascendra@127.0.0.1:5432/ascendra',
  databaseReset: process.env.DATABASE_RESET === '1',
  /**
   * Origem pública HTTPS da API (páginas /privacy e /invite, links de convite).
   * Em desenvolvimento o padrão continua sendo o Metro.
   */
  publicAppUrl: (process.env.PUBLIC_APP_URL ?? 'http://localhost:8081').replace(/\/$/, ''),
  appScheme: 'ascendra',
  supportEmail: process.env.SUPPORT_EMAIL?.trim() ?? '',
  reviewer: {
    email: process.env.REVIEWER_EMAIL?.trim() ?? '',
    password: process.env.REVIEWER_PASSWORD ?? '',
    name: process.env.REVIEWER_NAME?.trim() || 'Play Reviewer',
    organizationName: process.env.REVIEWER_ORG?.trim() || 'Ascendra Review',
  },
  smtp: {
    host: process.env.SMTP_HOST?.trim() ?? '',
    port: smtpPort,
    secure: process.env.SMTP_SECURE === 'true' || smtpPort === 465,
    user: process.env.SMTP_USER?.trim() ?? '',
    pass: process.env.SMTP_PASS ?? '',
    from: (process.env.MAIL_FROM?.trim() || process.env.SMTP_USER?.trim() || '').trim(),
  },
};

export function isSmtpConfigured(): boolean {
  return Boolean(config.smtp.host && config.smtp.user && config.smtp.pass && config.smtp.from);
}

export function isReviewerConfigured(): boolean {
  return Boolean(config.reviewer.email && config.reviewer.password);
}
