/** Runs `next dev|start` on the PORT from .env (Next does not read PORT from .env files itself). */
import { spawn } from 'node:child_process';
import { config } from 'dotenv';

config({ quiet: true });
const mode = process.argv[2] ?? 'dev';
spawn('npx', ['next', mode, '-p', process.env.PORT ?? '3000'], { stdio: 'inherit', shell: true }).on('exit', (c) =>
  process.exit(c ?? 0),
);
