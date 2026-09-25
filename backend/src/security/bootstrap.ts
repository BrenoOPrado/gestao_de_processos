import * as db from '../db';
import { hashPassword, isHashedPassword } from './passwords';
import { sealFeedback, sealRecordComment } from './feedback-crypto';
import { signRecord } from './integrity';
import { initSecuritySecrets, securityConfig } from './secrets';
import { isSmtpConfigured } from '../config';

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
      '[ascendra] SMTP não configurado. Convites por e-mail não serão enviados até definir SMTP_HOST, SMTP_USER e SMTP_PASS em backend/.env.',
    );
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
