import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { API_ROOT, buildIsolatedApiEnv, E2E_API_PORT, E2E_DB_PATH, E2E_TMP_DIR } from './e2e-env.mjs';

mkdirSync(E2E_TMP_DIR, { recursive: true });
if (!existsSync(E2E_DB_PATH)) {
  writeFileSync(E2E_DB_PATH, '');
}

const server = spawn(
  'php',
  ['artisan', 'serve', '--host=127.0.0.1', `--port=${E2E_API_PORT}`, '--no-reload'],
  {
    cwd: API_ROOT,
    env: buildIsolatedApiEnv(),
    stdio: 'inherit',
  },
);

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    server.kill(signal);
  });
}

server.on('exit', (code) => {
  process.exit(code ?? 0);
});
