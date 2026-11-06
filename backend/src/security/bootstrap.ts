import * as db from '../db';
import { hashPassword, isHashedPassword } from './passwords';
import { sealFeedback, sealRecordComment } from './feedback-crypto';
import { signRecord } from './integrity';
import { initSecuritySecrets, securityConfig } from './secrets';
import { config, isConsumerMicrosoftMailbox, isSmtpConfigured, smtpConfigStatus } from '../config';
import { verifySmtpConnection } from '../mail';

export async function bootstrapSecurity(): Promise<void> {
  initSecuritySecrets();
  if (securityConfig.createdSecretsThisRun) {
    const lock = securityConfig.secretsProtectedAtRest
      ? 'protegidas pelo Windows (DPAPI, só este usuário)'
      : 'com permissão restrita do arquivo';
    console.info(
      `[ascendra] AUTH_SECRET e DATA_SECRET gerados (256 bits), ${lock}. Cofre: ${securityConfig.secretsStorePath}`,
    );
  }
  if (!isSmtpConfigured()) {
    console.warn(
      `[ascendra] SMTP não configurado (${smtpConfigStatus()}). Convites e código de senha não saem até preencher SMTP_HOST, SMTP_USER e SMTP_PASS em backend/.env e reiniciar a API.`,
    );
  } else if (isConsumerMicrosoftMailbox(config.smtp.user) || isConsumerMicrosoftMailbox(config.smtp.from)) {
    console.warn(
      `[ascendra] SMTP lido (${smtpConfigStatus()}), mas Hotmail/Outlook.com pessoal recusa senha no SMTP. Use Gmail com senha de app.`,
    );
  } else {
    try {
      await verifySmtpConnection();
      console.info(`[ascendra] SMTP ok: ${smtpConfigStatus()}.`);
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      console.warn(`[ascendra] SMTP lido (${smtpConfigStatus()}), mas o login falhou: ${detail}`);
    }
  }

  for (const user of db.listUsers()) {
    if (!isHashedPassword(user.password)) {
      user.password = await hashPassword(user.password);
    }
  }

  db.listActivityFeedbacks().forEach((feedback) => sealFeedback(feedback));
  db.listAllIndividualRecords().forEach((record) => {
    sealRecordComment(record);
    signRecord(record);
  });
}
