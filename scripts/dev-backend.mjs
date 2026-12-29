// Runs the API in watch mode, and runs dev-setup.mjs once the API responds.
// A setup problem is reported but never stops the API.
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));

const api = spawn('pnpm --filter ./apps/sp-api start:dev', {
  cwd: root,
  shell: true,
  stdio: 'inherit',
});
const setup = spawn(process.execPath, ['scripts/dev-setup.mjs', '--wait'], {
  cwd: root,
  stdio: ['ignore', 'pipe', 'pipe'],
});

for (const stream of [setup.stdout, setup.stderr]) {
  createInterface({ input: stream }).on('line', (line) => console.log(`[setup] ${line}`));
}
setup.on('exit', (code) => {
  if (code) {
    console.log('[setup] Not finished, but the API is unaffected. Retry with: pnpm run dev:setup');
  }
});

// Ctrl+C reaches the API directly, so only wait for it to stop.
process.on('SIGINT', () => {});
process.on('SIGTERM', () => api.kill('SIGTERM'));

api.on('exit', (code) => {
  setup.removeAllListeners('exit');
  setup.kill();
  process.exitCode = code ?? 0;
});
