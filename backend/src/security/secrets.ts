import { createHash, createHmac } from 'crypto';

const DEV_AUTH_SECRET = 'ascendra-dev-auth-secret-change-in-production';
const DEV_DATA_SECRET = 'ascendra-dev-data-secret-change-in-production';

function readSecret(name: 'AUTH_SECRET' | 'DATA_SECRET', fallback: string): string {
  const value = process.env[name]?.trim();
  return value && value.length >= 16 ? value : fallback;
}

export const securityConfig = {
  authSecret: readSecret('AUTH_SECRET', DEV_AUTH_SECRET),
  dataSecret: readSecret('DATA_SECRET', DEV_DATA_SECRET),
  tokenTtlSeconds: Number(process.env.AUTH_TOKEN_TTL_SECONDS ?? 8 * 60 * 60),
  usingDevSecrets:
    readSecret('AUTH_SECRET', DEV_AUTH_SECRET) === DEV_AUTH_SECRET ||
    readSecret('DATA_SECRET', DEV_DATA_SECRET) === DEV_DATA_SECRET,
};

export function deriveKey(purpose: string, length = 32): Buffer {
  return createHash('sha256')
    .update(`${securityConfig.dataSecret}:${purpose}`)
    .digest()
    .subarray(0, length);
}

export function hmac(purpose: string, payload: string): string {
  return createHmac('sha256', deriveKey(purpose)).update(payload).digest('base64url');
}
