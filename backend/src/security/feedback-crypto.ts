import { createCipheriv, createDecipheriv, randomBytes } from 'crypto';
import { ActivityFeedback, IndividualProcessRecord, StepCauseAttribution } from '@ascendra/shared';
import { deriveKey } from './secrets';

const PREFIX = 'enc1.';
const ALGO = 'aes-256-gcm';

function key(): Buffer {
  return deriveKey('feedback-at-rest', 32);
}

export function encryptText(plain?: string): string | undefined {
  if (!plain) return undefined;
  if (plain.startsWith(PREFIX)) return plain;
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALGO, key(), iv);
  const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${PREFIX}${iv.toString('base64url')}.${tag.toString('base64url')}.${encrypted.toString('base64url')}`;
}

export function decryptText(value?: string): string | undefined {
  if (!value) return undefined;
  if (!value.startsWith(PREFIX)) return value;
  const parts = value.slice(PREFIX.length).split('.');
  if (parts.length !== 3) return value;
  try {
    const iv = Buffer.from(parts[0], 'base64url');
    const tag = Buffer.from(parts[1], 'base64url');
    const encrypted = Buffer.from(parts[2], 'base64url');
    const decipher = createDecipheriv(ALGO, key(), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
  } catch {
    return undefined;
  }
}

export function sealFeedback(feedback: ActivityFeedback): ActivityFeedback {
  feedback.optionalNotes = encryptText(feedback.optionalNotes);
  feedback.attributions = feedback.attributions.map((item) => ({
    ...item,
    comment: encryptText(item.comment),
  }));
  return feedback;
}

export function unsealFeedback(feedback: ActivityFeedback): ActivityFeedback {
  return {
    ...feedback,
    optionalNotes: decryptText(feedback.optionalNotes),
    attributions: feedback.attributions.map((item: StepCauseAttribution) => ({
      ...item,
      comment: decryptText(item.comment),
    })),
  };
}

export function sealRecordComment(record: IndividualProcessRecord): IndividualProcessRecord {
  record.feedbackComment = encryptText(record.feedbackComment);
  return record;
}

export function publicRecord(record: IndividualProcessRecord): IndividualProcessRecord {
  const { integrity: _ignored, ...rest } = record;
  return {
    ...rest,
    feedbackComment: decryptText(record.feedbackComment),
  };
}
