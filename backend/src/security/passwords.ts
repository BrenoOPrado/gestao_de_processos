import { randomBytes, scrypt, timingSafeEqual } from 'crypto';
import { MIN_PASSWORD_LENGTH } from '@ascendra/shared';
import { badRequest } from '../errors';

/** scrypt (OWASP): forte, nativo no Node — sem addon nativo. */
const N = 16384;
const R = 8;
const P = 1;
const KEY_LEN = 32;
const PREFIX = `scrypt$${N}$${R}$${P}$`;

function scryptKey(plain: string, salt: Buffer, n: number, r: number, p: number, length: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(plain, salt, length, { N: n, r, p }, (error, derived) => {
      if (error) reject(error);
      else resolve(derived as Buffer);
    });
  });
}

export function isHashedPassword(value: string): boolean {
  return value.startsWith('scrypt$');
}

export async function hashPassword(plain: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scryptKey(plain, salt, N, R, P, KEY_LEN);
  return `${PREFIX}${salt.toString('base64url')}$${key.toString('base64url')}`;
}

export function assertPasswordPair(password: string, confirmPassword: string): void {
  if (!password || password.length < MIN_PASSWORD_LENGTH) {
    throw badRequest(`A senha deve ter no mínimo ${MIN_PASSWORD_LENGTH} caracteres.`);
  }
  if (password !== confirmPassword) {
    throw badRequest('As senhas não coincidem.');
  }
}

export async function verifyPassword(plain: string, stored: string): Promise<boolean> {
  if (!isHashedPassword(stored)) return false;
  const parts = stored.split('$');
  if (parts.length !== 6) return false;
  const n = Number(parts[1]);
  const r = Number(parts[2]);
  const p = Number(parts[3]);
  const salt = Buffer.from(parts[4], 'base64url');
  const expected = Buffer.from(parts[5], 'base64url');
  const actual = await scryptKey(plain, salt, n, r, p, expected.length);
  if (actual.length !== expected.length) return false;
  return timingSafeEqual(actual, expected);
}
