/** Configuração do servidor lida a partir de variáveis de ambiente. */
const smtpPort = Number(process.env.SMTP_PORT ?? 587);

export const config = {
  port: Number(process.env.PORT ?? 4000),
  corsOrigin: process.env.CORS_ORIGIN ?? '*',
  /** Caminho do SQLite. Vazio = pasta de dados do usuário (fora do OneDrive). */
  databasePath: process.env.DATABASE_PATH?.trim() ?? '',
  databaseReset: process.env.DATABASE_RESET === '1',
  /** Base do app (web) para montar o link de convite. */
  publicAppUrl: (process.env.PUBLIC_APP_URL ?? 'http://localhost:8081').replace(/\/$/, ''),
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
