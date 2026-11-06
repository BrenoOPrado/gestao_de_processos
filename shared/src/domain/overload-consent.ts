import {
  OVERLOAD_CONSENT_MIN_MESSAGE,
  OVERLOAD_CONSENT_THRESHOLD,
} from '../types';

export function assignmentRequiresOverloadConsent(percentage: number): boolean {
  return percentage >= OVERLOAD_CONSENT_THRESHOLD;
}

export function validateOverloadConsentMessage(message: string, required = true): string | null {
  if (!required) return null;
  const trimmed = message.trim();
  if (trimmed.length < OVERLOAD_CONSENT_MIN_MESSAGE) {
    return `A mensagem deve ter pelo menos ${OVERLOAD_CONSENT_MIN_MESSAGE} caracteres.`;
  }
  return null;
}
