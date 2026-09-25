const { spawn, spawnSync } = require('child_process');
const path = require('path');

const root = path.resolve(__dirname, '..');
const DATABASE_URL =
  process.env.DATABASE_URL?.trim() || 'postgresql://ascendra:ascendra@127.0.0.1:5432/ascendra';
const READY_TIMEOUT_MS = 180_000;
const READY_POLL_MS = 1_000;

function runSync(command, args) {
  return spawnSync(command, args, { cwd: root, stdio: 'inherit', shell: true });
}

function spawnInherit(command, args) {
  return spawn(command, args, { cwd: root, stdio: 'inherit', shell: true, windowsHide: false });
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function killChild(child) {
  if (!child.pid) return;
  if (process.platform === 'win32') {
    spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore', shell: true });
    return;
  }
  child.kill('SIGTERM');
}

async function canQueryPostgres() {
  let Client;
  try {
    ({ Client } = require('pg'));
  } catch {
    return false;
  }

  const client = new Client({
    connectionString: DATABASE_URL,
    connectionTimeoutMillis: 2000,
  });
  try {
    await client.connect();
    await client.query('SELECT 1');
    return true;
  } catch {
    return false;
  } finally {
    try {
      await client.end();
    } catch {
      // ignore
    }
  }
}

async function ensurePostgres() {
  console.log('[ascendra] npm run postgres');
  const up = runSync('npm', ['run', 'postgres']);
  if (up.status !== 0) {
    console.error('[ascendra] Falha ao subir o PostgreSQL. Abra o Docker Desktop e tente de novo.');
    process.exit(up.status ?? 1);
  }

  const started = Date.now();
  let lastLog = 0;
  while (Date.now() - started < READY_TIMEOUT_MS) {
    if (await canQueryPostgres()) {
      console.log('[ascendra] PostgreSQL pronto.');
      return;
    }
    const elapsed = Math.round((Date.now() - started) / 1000);
    if (elapsed === 0 || elapsed - lastLog >= 10) {
      lastLog = elapsed;
      console.log(`[ascendra] Aguardando PostgreSQL aceitar conexões… (${elapsed}s)`);
    }
    await sleep(READY_POLL_MS);
  }

  console.error('[ascendra] PostgreSQL não aceitou conexão a tempo. Confira o Docker Desktop e a porta 5432.');
  process.exit(1);
}

async function main() {
  await ensurePostgres();

  console.log('[ascendra] npm run backend');
  console.log('[ascendra] npm run mobile');
  const children = [spawnInherit('npm', ['run', 'backend']), spawnInherit('npm', ['run', 'mobile'])];

  let shuttingDown = false;
  const shutdown = () => {
    if (shuttingDown) return;
    shuttingDown = true;
    for (const child of children) killChild(child);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  for (const child of children) {
    child.on('exit', (code, signal) => {
      if (shuttingDown || signal === 'SIGTERM' || signal === 'SIGKILL') return;
      if (code && code !== 0) {
        shutdown();
        process.exit(code);
      }
    });
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
