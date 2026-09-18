import { MIN_PASSWORD_LENGTH } from '@ascendra/shared';
import { config, isReviewerConfigured } from '../config';
import * as db from '../db';
import { createOrganizationAccount } from '../services/invites.service';

export async function ensureReviewerAccount(): Promise<void> {
  if (!isReviewerConfigured()) return;

  const email = config.reviewer.email;
  if (db.findUserByEmail(email)) {
    console.info(`[ascendra] Conta de revisor pronta (${email}).`);
    return;
  }

  if (config.reviewer.password.length < MIN_PASSWORD_LENGTH) {
    throw new Error(
      `REVIEWER_PASSWORD deve ter no mínimo ${MIN_PASSWORD_LENGTH} caracteres (exigência da Play Store e do app).`,
    );
  }

  await createOrganizationAccount({
    organizationName: config.reviewer.organizationName,
    name: config.reviewer.name,
    email,
    password: config.reviewer.password,
    jobTitle: 'Gestor',
  });
  console.info(`[ascendra] Conta de revisor criada (${email}). Informe-a no Play Console → Acesso ao app.`);
}
