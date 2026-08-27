import { tooManyRequests } from '../errors';

interface Attempt {
  fails: number;
  blockedUntil: number;
}

const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILS = 5;
const attempts = new Map<string, Attempt>();

export function assertLoginAllowed(email: string): void {
  const current = attempts.get(email.toLowerCase());
  if (current && current.blockedUntil > Date.now()) {
    const minutes = Math.max(1, Math.ceil((current.blockedUntil - Date.now()) / 60000));
    throw tooManyRequests(`Muitas tentativas. Tente de novo em ${minutes} min.`);
  }
}

export function registerLoginFailure(email: string): void {
  const key = email.toLowerCase();
  const current = attempts.get(key) ?? { fails: 0, blockedUntil: 0 };
  const fails = current.blockedUntil < Date.now() && current.fails >= MAX_FAILS ? 1 : current.fails + 1;
  attempts.set(key, {
    fails,
    blockedUntil: fails >= MAX_FAILS ? Date.now() + WINDOW_MS : 0,
  });
}

export function clearLoginFailures(email: string): void {
  attempts.delete(email.toLowerCase());
}
