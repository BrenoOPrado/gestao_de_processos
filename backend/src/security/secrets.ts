import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFileSync } from 'child_process';
import { createHash, createHmac, randomBytes } from 'crypto';

const SECRET_BYTES = 32;
const MIN_SECRET_LENGTH = 16;

interface ResolvedSecrets {
  authSecret: string;
  dataSecret: string;
  tokenTtlSeconds: number;
  createdThisRun: boolean;
  storePath: string;
  protectedAtRest: boolean;
}

let resolved: ResolvedSecrets | null = null;

function isStrongSecret(value: string | undefined | null): value is string {
  return Boolean(value && value.trim().length >= MIN_SECRET_LENGTH);
}

function readEnvSecret(name: 'AUTH_SECRET' | 'DATA_SECRET'): string | null {
  const value = process.env[name]?.trim();
  return isStrongSecret(value) ? value : null;
}

function generateSecret(): string {
  return randomBytes(SECRET_BYTES).toString('base64url');
}

function defaultOsDataDir(): string {
  if (process.platform === 'win32') {
    const base = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
    return path.join(base, 'Ascendra');
  }
  const xdg = process.env.XDG_DATA_HOME || path.join(os.homedir(), '.local', 'share');
  return path.join(xdg, 'ascendra');
}

function repoRoot(): string {
  return path.resolve(__dirname, '../../..');
}

function isUnsafeDirectory(dir: string): boolean {
  const resolvedDir = path.resolve(dir).toLowerCase();
  const project = repoRoot().toLowerCase();
  if (resolvedDir === project || resolvedDir.startsWith(`${project}${path.sep}`)) return true;
  if (resolvedDir.includes(`${path.sep}onedrive${path.sep}`) || resolvedDir.includes('\\onedrive\\')) {
    return true;
  }
  return false;
}

/** Chaves fora do repositório/OneDrive. No Docker, use SECRETS_DIR no volume. */
function resolveSecretsDir(): string {
  const override = process.env.SECRETS_DIR?.trim();
  if (override) {
    const resolvedDir = path.resolve(override);
    if (!isUnsafeDirectory(resolvedDir)) return resolvedDir;
  }
  return defaultOsDataDir();
}

function secretsFilePath(): string {
  return path.join(resolveSecretsDir(), 'secrets.json');
}

function protectPayload(plain: string): { payload: string; protectedAtRest: boolean } {
  if (process.platform !== 'win32') {
    return { payload: plain, protectedAtRest: false };
  }
  try {
    const script = [
      'Add-Type -AssemblyName System.Security',
      '$in = [Console]::In.ReadToEnd()',
      '$bytes = [System.Text.Encoding]::UTF8.GetBytes($in)',
      '$prot = [System.Security.Cryptography.ProtectedData]::Protect($bytes, $null, [System.Security.Cryptography.DataProtectionScope]::CurrentUser)',
      '[Convert]::ToBase64String($prot)',
    ].join('; ');
    const blob = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {
      input: plain,
      encoding: 'utf8',
      windowsHide: true,
      timeout: 20000,
    }).trim();
    if (!blob) throw new Error('empty dpapi blob');
    return { payload: blob, protectedAtRest: true };
  } catch {
    return { payload: plain, protectedAtRest: false };
  }
}

function unprotectPayload(payload: string, protectedAtRest: boolean): string | null {
  if (!protectedAtRest) return payload;
  try {
    const script = [
      'Add-Type -AssemblyName System.Security',
      '$in = [Console]::In.ReadToEnd().Trim()',
      '$prot = [Convert]::FromBase64String($in)',
      '$bytes = [System.Security.Cryptography.ProtectedData]::Unprotect($prot, $null, [System.Security.Cryptography.DataProtectionScope]::CurrentUser)',
      '[System.Text.Encoding]::UTF8.GetString($bytes)',
    ].join('; ');
    const plain = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {
      input: payload,
      encoding: 'utf8',
      windowsHide: true,
      timeout: 20000,
    });
    return plain.trimEnd();
  } catch {
    return null;
  }
}

function readStoredSecrets(filePath: string): { authSecret?: string; dataSecret?: string } {
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8')) as {
      authSecret?: unknown;
      dataSecret?: unknown;
      payload?: unknown;
      protected?: unknown;
    };
    if (typeof parsed.payload === 'string') {
      const plain = unprotectPayload(parsed.payload, parsed.protected === true);
      if (!plain) return {};
      const inner = JSON.parse(plain) as { authSecret?: unknown; dataSecret?: unknown };
      return {
        authSecret: typeof inner.authSecret === 'string' ? inner.authSecret : undefined,
        dataSecret: typeof inner.dataSecret === 'string' ? inner.dataSecret : undefined,
      };
    }
    return {
      authSecret: typeof parsed.authSecret === 'string' ? parsed.authSecret : undefined,
      dataSecret: typeof parsed.dataSecret === 'string' ? parsed.dataSecret : undefined,
    };
  } catch {
    return {};
  }
}

function persistSecretsFile(
  filePath: string,
  authSecret: string,
  dataSecret: string,
): { protectedAtRest: boolean } {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const inner = JSON.stringify({ authSecret, dataSecret });
  const { payload, protectedAtRest } = protectPayload(inner);
  const body = protectedAtRest
    ? { v: 1, protected: true, payload }
    : { v: 1, protected: false, authSecret, dataSecret };
  fs.writeFileSync(filePath, `${JSON.stringify(body)}\n`, { encoding: 'utf8', mode: 0o600 });
  return { protectedAtRest };
}

function projectEnvFiles(): string[] {
  return [...new Set([path.resolve(process.cwd(), '.env'), path.resolve(process.cwd(), 'backend/.env')])].filter(
    (filePath) => fs.existsSync(filePath),
  );
}

/** Tira as chaves do .env do projeto (OneDrive/git) depois de migrar para o cofre local. */
function scrubProjectEnvSecrets(): void {
  for (const filePath of projectEnvFiles()) {
    const original = fs.readFileSync(filePath, 'utf8');
    const next = original
      .replace(/^AUTH_SECRET=.*$/m, 'AUTH_SECRET=')
      .replace(/^DATA_SECRET=.*$/m, 'DATA_SECRET=');
    if (next !== original) {
      fs.writeFileSync(filePath, next, { encoding: 'utf8' });
    }
  }
}

function resolveSecrets(): ResolvedSecrets {
  const storePath = secretsFilePath();
  const stored = readStoredSecrets(storePath);
  const envAuth = readEnvSecret('AUTH_SECRET');
  const envData = readEnvSecret('DATA_SECRET');

  let createdThisRun = false;
  let authSecret = envAuth ?? (isStrongSecret(stored.authSecret) ? stored.authSecret : '');
  let dataSecret = envData ?? (isStrongSecret(stored.dataSecret) ? stored.dataSecret : '');

  if (!authSecret) {
    authSecret = generateSecret();
    createdThisRun = true;
  }
  if (!dataSecret) {
    dataSecret = generateSecret();
    createdThisRun = true;
  }

  const needsStore =
    createdThisRun || !isStrongSecret(stored.authSecret) || !isStrongSecret(stored.dataSecret);
  let protectedAtRest = false;
  if (needsStore) {
    protectedAtRest = persistSecretsFile(storePath, authSecret, dataSecret).protectedAtRest;
  } else {
    try {
      const parsed = JSON.parse(fs.readFileSync(storePath, 'utf8')) as { protected?: unknown };
      protectedAtRest = parsed.protected === true;
    } catch {
      protectedAtRest = false;
    }
  }

  scrubProjectEnvSecrets();

  return {
    authSecret,
    dataSecret,
    tokenTtlSeconds: Number(process.env.AUTH_TOKEN_TTL_SECONDS ?? 8 * 60 * 60),
    createdThisRun,
    storePath,
    protectedAtRest,
  };
}

export function initSecuritySecrets(): ResolvedSecrets {
  if (!resolved) {
    resolved = resolveSecrets();
  }
  return resolved;
}

export const securityConfig = {
  get authSecret(): string {
    return initSecuritySecrets().authSecret;
  },
  get dataSecret(): string {
    return initSecuritySecrets().dataSecret;
  },
  get tokenTtlSeconds(): number {
    return initSecuritySecrets().tokenTtlSeconds;
  },
  get usingDevSecrets(): boolean {
    return false;
  },
  get createdSecretsThisRun(): boolean {
    return initSecuritySecrets().createdThisRun;
  },
  get secretsStorePath(): string {
    return initSecuritySecrets().storePath;
  },
  get secretsProtectedAtRest(): boolean {
    return initSecuritySecrets().protectedAtRest;
  },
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
