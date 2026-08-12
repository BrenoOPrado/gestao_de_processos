/** Configuração do servidor lida a partir de variáveis de ambiente. */
export const config = {
  port: Number(process.env.PORT ?? 4000),
  corsOrigin: process.env.CORS_ORIGIN ?? '*',
};
