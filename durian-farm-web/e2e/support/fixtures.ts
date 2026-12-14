import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { E2E_API_URL, E2E_FIXTURES_PATH } from './e2e-env.mjs';

export interface E2eFixtures {
  password: string;
  users: {
    admin: { id: string; name: string; email: string };
    petaniA: { id: string; ownerId: string; name: string; email: string };
    petaniB: { id: string; ownerId: string; name: string; email: string };
  };
  territory: {
    provinceName: string;
    regencyName: string;
    districtName: string;
    villageA: { id: string; name: string; referenceCode: string };
    villageEmpty: { id: string; name: string; referenceCode: string };
    blockA: { id: string; name: string };
    blockPending: { id: string; name: string };
    blockEmpty: { id: string; name: string };
  };
  varieties: {
    mk: { id: string; name: string; code: string };
    bw: { id: string; name: string; code: string };
    inactive: { id: string; name: string; code: string };
  };
  products: {
    catPupuk: { id: string; name: string };
    catPestisida: { id: string; name: string };
    catEmpty: { id: string; name: string };
    npk: { id: string; name: string };
    inactive: { id: string; name: string };
    fungisida: { id: string; name: string };
  };
  gardens: {
    gardenA: { id: string; name: string; areaM2: number };
    gardenBDraft: { id: string; name: string };
    gardenCEmpty: { id: string; name: string };
    gardenSecretB: { id: string; name: string };
  };
  trees: {
    treeA1: { id: string; name: string; code: string; qrToken: string };
    treeA2: { id: string; name: string; code: string };
    treeA3Empty: { id: string; name: string; code: string };
    treeSecretB1: { id: string; name: string; code: string; qrToken: string };
  };
  harvest: {
    seasonA: { id: string; name: string };
    sessionA: { id: string; name: string };
    recordA1: { id: string; fruitCount: number; totalWeightKg: number };
    saleA1: { id: string; referenceNo: string; totalGrossIdr: number };
  };
  activities: {
    fertId: string;
    wateringId: string;
    measurementId: string;
  };
}

let cachedFixtures: E2eFixtures | null = null;

export function loadFixtures(): E2eFixtures {
  if (!cachedFixtures) {
    cachedFixtures = JSON.parse(readFileSync(E2E_FIXTURES_PATH, 'utf8')) as E2eFixtures;
  }
  return cachedFixtures;
}

export function uniqueRunId(prefix = 'e2e'): string {
  const rand = Math.random().toString(36).slice(2, 7);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

export async function loginViaUi(page: Page, email: string, password: string): Promise<void> {
  await page.goto('/login');
  await page.getByLabel(/Email/i).fill(email);
  await page.locator('input[name="password"]').fill(password);
  await page.getByRole('button', { name: 'Masuk', exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/, { timeout: 15_000 });
}

export async function logoutViaUi(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Keluar dari akun' }).first().click();
  await page.getByRole('button', { name: 'Keluar', exact: true }).click();
  await expect(page).toHaveURL(/\/(login)?$/, { timeout: 15_000 });
}

export async function loginViaApiToken(page: Page, email: string, password: string): Promise<string> {
  const response = await page.request.post(`${E2E_API_URL}/api/v1/auth/login`, {
    data: { email, password },
    headers: { Accept: 'application/json' },
  });
  expect(response.ok(), `API login failed for ${email}: ${response.status()}`).toBeTruthy();
  const body = (await response.json()) as { data?: { token?: string } };
  const token = body.data?.token;
  if (!token) {
    throw new Error(`Missing token from /api/v1/auth/login for ${email}`);
  }

  await page.goto('/');
  await page.evaluate((t) => {
    window.sessionStorage.setItem('durian_web_sanctum_token', t);
  }, token);
  return token;
}

export async function expectNoSeriousAxeViolations(page: Page, contextLabel: string): Promise<void> {
  const scan = await new AxeBuilder({ page }).analyze();
  const seriousOrCritical = scan.violations.filter(
    (v) => v.impact === 'critical' || v.impact === 'serious',
  );
  expect(
    seriousOrCritical,
    `Axe serious/critical violations on ${contextLabel}:\n${JSON.stringify(
      seriousOrCritical.map((v) => ({
        id: v.id,
        impact: v.impact,
        help: v.help,
        targets: v.nodes.map((n) => n.target),
      })),
      null,
      2,
    )}`,
  ).toEqual([]);
}
