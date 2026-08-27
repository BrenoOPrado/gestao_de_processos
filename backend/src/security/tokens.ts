import { createHmac, timingSafeEqual } from 'crypto';
import { UserRole } from '@ascendra/shared';
import { securityConfig } from './secrets';

export interface AuthActor {
  userId: string;
  role: UserRole;
  organizationId: string;
}

interface TokenPayload extends AuthActor {
  iat: number;
  exp: number;
}

function toBase64Url(value: string | Buffer): string {
  return Buffer.from(value).toString('base64url');
}

function sign(data: string): string {
  return createHmac('sha256', securityConfig.authSecret).update(data).digest('base64url');
}

export function issueToken(actor: AuthActor): string {
  const now = Math.floor(Date.now() / 1000);
  const payload: TokenPayload = {
    ...actor,
    iat: now,
    exp: now + securityConfig.tokenTtlSeconds,
  };
  const header = toBase64Url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = toBase64Url(JSON.stringify(payload));
  const unsigned = `${header}.${body}`;
  return `${unsigned}.${sign(unsigned)}`;
}

export function verifyToken(token: string): AuthActor {
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Token inválido.');
  }
  const [header, body, signature] = parts;
  const unsigned = `${header}.${body}`;
  const expected = sign(unsigned);
  const left = Buffer.from(signature);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !timingSafeEqual(left, right)) {
    throw new Error('Token inválido.');
  }
  const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as TokenPayload;
  if (!payload.userId || !payload.role || !payload.organizationId) {
    throw new Error('Token inválido.');
  }
  if (payload.exp * 1000 < Date.now()) {
    throw new Error('Sessão expirada. Entre novamente.');
  }
  return {
    userId: payload.userId,
    role: payload.role,
    organizationId: payload.organizationId,
  };
}
