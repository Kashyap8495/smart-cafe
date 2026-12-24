/**
 * Starts the built app and the realtime service against a dedicated `<db>_test` database.
 * The development database is never touched. Requires `npm run build` first.
 */
import { execSync, spawn, type ChildProcess } from 'node:child_process';
import { config } from 'dotenv';
import pg from 'pg';

config({ quiet: true });

export const TEST_PASSWORD = 'Test@Passw0rd';
export const WEBHOOK_SECRET = 'whsec_local_test_only';
// Deliberately not DATABASE_URL, which may point at a hosted database.
const LOCAL_DATABASE_URL = process.env.TEST_DATABASE_URL || 'postgres://smartcafe:smartcafe@localhost:5440/smartcafe';

export function testEnv(appPort: number, socketPort: number): NodeJS.ProcessEnv {
  const url = new URL(LOCAL_DATABASE_URL);
  if (!['localhost', '127.0.0.1'].includes(url.hostname)) throw new Error('Tests only run against a local database');
  if (!url.pathname.endsWith('_test')) url.pathname = `${url.pathname}_test`;
  return {
    ...process.env,
    DATABASE_URL: url.toString(),
    DATABASE_DIRECT_URL: url.toString(),
    DATABASE_SSL: 'false',
    APP_ENV: 'development',
    DEMO_MODE: 'true',
    PAYMENT_SIMULATION_ENABLED: 'true',
    RATE_LIMIT_DISABLED: 'true',
    RAZORPAY_KEY_ID: '',
    RAZORPAY_KEY_SECRET: '',
    RAZORPAY_WEBHOOK_SECRET: WEBHOOK_SECRET,
    SEED_PASSWORD: TEST_PASSWORD,
    PORT: String(appPort),
    NEXT_PUBLIC_APP_URL: `http://localhost:${appPort}`,
    SOCKET_PORT: String(socketPort),
    SOCKET_INTERNAL_URL: `http://127.0.0.1:${socketPort}`,
  };
}

async function prepareDatabase(env: NodeJS.ProcessEnv) {
  const target = new URL(env.DATABASE_URL!);
  const name = target.pathname.slice(1);
  const admin = new pg.Client({ connectionString: LOCAL_DATABASE_URL });
  await admin.connect();
  const found = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [name]);
  if (!found.rowCount) await admin.query(`CREATE DATABASE "${name.replace(/"/g, '')}"`);
  await admin.end();
  execSync('npx sequelize-cli db:migrate', { env, stdio: 'pipe' });
  execSync('npx tsx src/database/seeders/seed.ts', { env, stdio: 'pipe' });
}

async function waitFor(url: string) {
  for (let i = 0; i < 120; i++) {
    try {
      await fetch(url);
      return;
    } catch {
      await new Promise((r) => setTimeout(r, 500));
    }
  }
  throw new Error(`Server did not start: ${url}`);
}

const kill = (child: ChildProcess) => {
  if (!child.pid) return;
  if (process.platform === 'win32') {
    try {
      execSync(`taskkill /pid ${child.pid} /T /F`, { stdio: 'ignore' });
    } catch {
      // already gone
    }
  } else process.kill(-child.pid);
};

export async function startServers(appPort: number, socketPort: number) {
  for (const port of [appPort, socketPort]) {
    const busy = await fetch(`http://localhost:${port}`).then(() => true, () => false);
    if (busy) throw new Error(`Port ${port} is in use. Stop whatever is running there before testing.`);
  }
  const env = testEnv(appPort, socketPort);
  await prepareDatabase(env);
  const options = { env, shell: true, stdio: 'pipe' as const, detached: process.platform !== 'win32' };
  const children = [spawn(`npx next start -p ${appPort}`, options), spawn('npx tsx services/realtime/server.ts', options)];
  const log: string[] = [];
  for (const c of children) {
    c.stdout?.on('data', (d) => log.push(String(d)));
    c.stderr?.on('data', (d) => log.push(String(d)));
  }
  try {
    await waitFor(`http://localhost:${appPort}/auth/login`);
    await waitFor(`http://localhost:${socketPort}/health`);
  } catch (error) {
    children.forEach(kill);
    throw new Error(`${(error as Error).message}\n${log.join('')}`);
  }
  return {
    env,
    log,
    stop: () => children.forEach(kill),
  };
}
