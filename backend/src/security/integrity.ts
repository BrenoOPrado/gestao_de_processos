import { IndividualProcessRecord } from '@ascendra/shared';
import { hmac } from './secrets';

function canonicalRecord(record: IndividualProcessRecord): string {
  return [
    record.id,
    record.userId,
    record.processId,
    record.stepId,
    String(record.evaluationScore),
    String(record.estimatedHours),
    record.feedbackId ?? '',
    record.disregarded ? '1' : '0',
  ].join('|');
}

export function signRecord(record: IndividualProcessRecord): IndividualProcessRecord {
  record.integrity = hmac('record-integrity', canonicalRecord(record));
  return record;
}

export function verifyRecordIntegrity(record: IndividualProcessRecord): boolean {
  if (!record.integrity) return false;
  const expected = hmac('record-integrity', canonicalRecord(record));
  return record.integrity === expected;
}
