import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));

export const WEB_ROOT = resolve(__dirname, '../..');
export const MONOREPO_ROOT = resolve(WEB_ROOT, '..');
export const API_ROOT = resolve(MONOREPO_ROOT, 'durian-farm-api');

export const E2E_TMP_DIR = resolve(WEB_ROOT, '.e2e-tmp');
export const E2E_DB_PATH = resolve(E2E_TMP_DIR, 'e2e_testing.sqlite');
export const E2E_FIXTURES_PATH = resolve(E2E_TMP_DIR, 'fixtures.json');

export const E2E_API_PORT = Number(process.env.E2E_API_PORT || 8011);
export const E2E_WEB_PORT = Number(process.env.E2E_WEB_PORT || 5174);
export const E2E_API_URL = `http://127.0.0.1:${E2E_API_PORT}`;
export const E2E_WEB_URL = `http://127.0.0.1:${E2E_WEB_PORT}`;

export const E2E_TEST_PASSWORD = process.env.E2E_TEST_PASSWORD || 'E2eTestPass123!';

export function buildIsolatedApiEnv() {
  return {
    ...process.env,
    APP_ENV: 'testing',
    APP_DEBUG: 'true',
    APP_URL: E2E_API_URL,
    DB_CONNECTION: 'sqlite',
    DB_DATABASE: E2E_DB_PATH,
    DB_FOREIGN_KEYS: 'true',
    CACHE_STORE: 'array',
    SESSION_DRIVER: 'array',
    QUEUE_CONNECTION: 'sync',
    MAIL_MAILER: 'array',
    BCRYPT_ROUNDS: '4',
    E2E_FIXTURES_PATH,
    E2E_TEST_PASSWORD,
  };
}
