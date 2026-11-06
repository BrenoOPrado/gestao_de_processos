import fs from 'fs';
import path from 'path';

function stripQuotes(value: string): string {
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    return value.slice(1, -1);
  }
  return value;
}

function applyEnvFile(filePath: string): boolean {
  if (!fs.existsSync(filePath)) return false;
  const text = fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '');
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;
    const value = stripQuotes(line.slice(eq + 1).trim());
    if (!value && process.env[key]) continue;
    process.env[key] = value;
  }
  return true;
}

const candidates = [
  path.resolve(process.cwd(), '.env'),
  path.resolve(process.cwd(), 'backend/.env'),
  path.resolve(__dirname, '../.env'),
];

const loaded: string[] = [];
for (const envPath of [...new Set(candidates)]) {
  if (applyEnvFile(envPath)) loaded.push(envPath);
}

if (loaded.length) {
  console.info(`[ascendra] Ambiente lido de: ${loaded.join(' | ')}`);
} else {
  console.warn('[ascendra] Nenhum arquivo .env encontrado para a API.');
}
