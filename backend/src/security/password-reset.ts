import { createHash, randomInt, timingSafeEqual } from 'crypto';
import { badRequest, tooManyRequests } from '../errors';

const CODE_TTL_MS = 15 * 60 * 1000;
const RESEND_MS = 60 * 1000;
const MAX_CODE_ATTEMPTS = 5;
const MAX_REQUESTS = 5;
const REQUEST_WINDOW_MS = 15 * 60 * 1000;

interface ResetRecord {
  email: string;
  codeHash: string;
  expiresAt: number;
  attempts: number;
  sentAt: number;
}

interface RequestWindow {
  count: number;
  startedAt: number;
}

const pending = new Map<string, ResetRecord>();
const requests = new Map<string, RequestWindow>();

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function hashCode(email: string, code: string): string {
  return createHash('sha256').update(`${email}:${code}`).digest('hex');
}

function hashesEqual(left: string, right: string): boolean {
  const a = Buffer.from(left, 'hex');
  const b = Buffer.from(right, 'hex');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function assertResetRequestAllowed(email: string): void {
  const key = normalizeEmail(email);
  const now = Date.now();
  const window = requests.get(key);
  if (!window || now - window.startedAt > REQUEST_WINDOW_MS) {
    requests.set(key, { count: 1, startedAt: now });
    return;
  }
  if (window.count >= MAX_REQUESTS) {
    const minutes = Math.max(1, Math.ceil((window.startedAt + REQUEST_WINDOW_MS - now) / 60000));
    throw tooManyRequests(`Muitas tentativas. Tente de novo em ${minutes} min.`);
  }
  window.count += 1;
}

export function issueResetCode(email: string): { code: string; expiresAt: string } {
  const key = normalizeEmail(email);
  const previous = pending.get(key);
  const now = Date.now();
  if (previous && now - previous.sentAt < RESEND_MS) {
    const seconds = Math.max(1, Math.ceil((previous.sentAt + RESEND_MS - now) / 1000));
    throw badRequest(`Aguarde ${seconds} segundos para pedir outro código.`);
  }

  const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
  const expiresAt = now + CODE_TTL_MS;
  pending.set(key, {
    email: key,
    codeHash: hashCode(key, code),
    expiresAt,
    attempts: 0,
    sentAt: now,
  });
  return { code, expiresAt: new Date(expiresAt).toISOString() };
}

export function consumeResetCode(email: string, code: string): void {
  const key = normalizeEmail(email);
  const record = pending.get(key);
  const now = Date.now();
  if (!record || record.expiresAt <= now) {
    pending.delete(key);
    throw badRequest('Código inválido ou expirado.');
  }

  const digits = code.trim();
  if (!/^\d{6}$/.test(digits) || !hashesEqual(record.codeHash, hashCode(key, digits))) {
    record.attempts += 1;
    if (record.attempts >= MAX_CODE_ATTEMPTS) {
      pending.delete(key);
      throw badRequest('Muitas tentativas com este código. Peça um novo.');
    }
    throw badRequest('Código inválido ou expirado.');
  }

  pending.delete(key);
}

export function discardResetCode(email: string): void {
  pending.delete(normalizeEmail(email));
}
