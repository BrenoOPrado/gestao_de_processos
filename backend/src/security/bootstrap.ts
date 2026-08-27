import * as db from '../db';
import { hashPassword, isHashedPassword } from './passwords';
import { sealFeedback, sealRecordComment } from './feedback-crypto';
import { signRecord } from './integrity';
import { securityConfig } from './secrets';
import { isSmtpConfigured } from '../config';

export async function bootstrapSecurity(): Promise<void> {
  if (securityConfig.usingDevSecrets) {
    console.warn(
      '[ascendra] AUTH_SECRET/DATA_SECRET não definidos. Usando chaves de desenvolvimento — defina-as em produção.',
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
