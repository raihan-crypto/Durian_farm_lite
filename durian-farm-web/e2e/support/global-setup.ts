import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, unlinkSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { API_ROOT, buildIsolatedApiEnv, E2E_FIXTURES_PATH, E2E_TMP_DIR } from './e2e-env.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const seedScript = resolve(__dirname, 'seed-e2e-fixtures.php');

export default async function globalSetup() {
  mkdirSync(E2E_TMP_DIR, { recursive: true });
  if (existsSync(E2E_FIXTURES_PATH)) {
    unlinkSync(E2E_FIXTURES_PATH);
  }

  const result = spawnSync('php', [seedScript], {
    cwd: API_ROOT,
    env: buildIsolatedApiEnv(),
    stdio: 'inherit',
  });

  if (result.status !== 0 || !existsSync(E2E_FIXTURES_PATH)) {
    throw new Error(
      `E2E fixture seeding failed (exit=${result.status ?? 1}, manifestExists=${existsSync(E2E_FIXTURES_PATH)})`,
    );
  }
}
