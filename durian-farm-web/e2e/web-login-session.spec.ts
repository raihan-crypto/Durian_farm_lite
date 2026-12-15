import { expect, test } from '@playwright/test';
import { loadFixtures, loginViaUi, logoutViaUi } from './support/fixtures';
import { E2E_API_URL } from './support/e2e-env.mjs';

test.describe('E. Sesi Login Harian Web, Idle Timeout, Pemulihan & Sinkronisasi Multi-Tab', () => {
  test('SESSION-01: login web menyimpan credential harian pada HttpOnly cookie (bukan web storage) dan memulihkan tab baru tanpa kata sandi', async ({
    browser,
  }) => {
    const fx = loadFixtures();
    const context = await browser.newContext();
    const tabA = await context.newPage();

    try {
      await loginViaUi(tabA, fx.users.petaniA.email, fx.password);

      // 1. Verify HttpOnly daily cookie exists strictly on /api/v1/auth path and is NOT accessible to JS or stored in localStorage/sessionStorage
      const rootCookies = await context.cookies(E2E_API_URL);
      expect(rootCookies.find((c) => c.name === 'durian_web_daily_auth')).toBeUndefined();

      const authCookies = await context.cookies(`${E2E_API_URL}/api/v1/auth`);
      const dailyCookie = authCookies.find((c) => c.name === 'durian_web_daily_auth');
      expect(dailyCookie, 'HttpOnly daily auth cookie must be set on /api/v1/auth').toBeTruthy();
      expect(dailyCookie?.httpOnly).toBe(true);
      expect(dailyCookie?.path).toBe('/api/v1/auth');

      const clientStorageAudit = await tabA.evaluate((cookieVal) => {
        const lsDump = JSON.stringify(window.localStorage);
        const ssDump = JSON.stringify(window.sessionStorage);
        return {
          documentCookieHasDaily: document.cookie.includes('durian_web_daily_auth'),
          localStorageHasCookieValue: Boolean(cookieVal && lsDump.includes(cookieVal)),
          sessionStorageHasCookieValue: Boolean(cookieVal && ssDump.includes(cookieVal)),
        };
      }, dailyCookie?.value ?? '');

      expect(clientStorageAudit.documentCookieHasDaily).toBe(false);
      expect(clientStorageAudit.localStorageHasCookieValue).toBe(false);
      expect(clientStorageAudit.sessionStorageHasCookieValue).toBe(false);

      // 2. Open Tab B in same browser (empty sessionStorage) -> automatically recovers active session without typing credentials!
      const tabB = await context.newPage();
      await tabB.goto('/dashboard');
      await expect(tabB).toHaveURL(/\/dashboard$/, { timeout: 15_000 });
      await expect(tabB.getByText(fx.users.petaniA.name).first()).toBeVisible();

      // 3. Manual logout in Tab A revokes daily cookie AND logs out Tab B automatically across tabs
      await logoutViaUi(tabA);
      await expect(tabB).toHaveURL(/\/login$/, { timeout: 15_000 });

      // 4. Attempting to open protected route after manual logout requires credentials again
      await tabB.goto('/gardens');
      await expect(tabB).toHaveURL(/\/login$/, { timeout: 15_000 });
      await expect(tabB.getByRole('button', { name: /Pulihkan sesi tanpa kata sandi/i })).toHaveCount(0);
    } finally {
      await context.close();
    }
  });

  test('SESSION-02: sesi idle berakhir di layar masuk dengan pesan jelas, lalu pulih tanpa kata sandi selama status harian masih berlaku (Super Admin)', async ({
    browser,
  }) => {
    const fx = loadFixtures();
    const context = await browser.newContext();
    const page = await context.newPage();

    try {
      await loginViaUi(page, fx.users.admin.email, fx.password);
      await page.goto('/gardens');
      await expect(page.getByRole('heading', { level: 1, name: /Kebun/i })).toBeVisible();

      // Simulate server rejecting an idle-expired active token on a protected GET request
      await page.route('**/api/v1/villages**', async (route) => {
        if (route.request().method() === 'GET') {
          await route.fulfill({
            status: 401,
            contentType: 'application/json',
            body: JSON.stringify({
              success: false,
              error_code: 'session_idle_expired',
              message: 'Sesi aktif Anda berakhir karena tidak ada aktivitas selama 15 menit.',
            }),
          });
          return;
        }
        await route.continue();
      });

      await page.goto('/villages');
      await expect(page).toHaveURL(/\/login$/, { timeout: 15_000 });
      await expect(page.getByText(/berakhir karena tidak ada aktivitas selama 15 menit/i)).toBeVisible();

      // Remove mock before recovering so post-recovery /villages loads cleanly from server
      await page.unroute('**/api/v1/villages**');

      // Daily recovery button restores active session without username/password and returns to workspace
      const recoverBtn = page.getByRole('button', { name: /Pulihkan sesi tanpa kata sandi/i });
      await expect(recoverBtn).toBeVisible();
      await recoverBtn.click();

      await expect(page).toHaveURL(/\/villages$/, { timeout: 15_000 });
      await expect(page.getByText(fx.users.admin.name).first()).toBeVisible();
    } finally {
      await context.close();
    }
  });

  test('SESSION-03: saat batas login harian berakhir (23.59 WIB), pemulihan tanpa kata sandi ditolak dan wajib login dengan email & kata sandi', async ({
    browser,
  }) => {
    const fx = loadFixtures();
    const context = await browser.newContext();
    const page = await context.newPage();

    try {
      await loginViaUi(page, fx.users.petaniA.email, fx.password);

      // Simulate server rejecting active session due to crossing 23:59:59 Asia/Jakarta
      await page.route('**/api/v1/trees**', async (route) => {
        await route.fulfill({
          status: 401,
          contentType: 'application/json',
          body: JSON.stringify({
            success: false,
            error_code: 'session_daily_expired',
            message:
              'Batas sesi login harian (23.59 WIB) telah berakhir. Silakan masuk kembali dengan email dan kata sandi.',
          }),
        });
      });

      await page.goto('/trees');
      await expect(page).toHaveURL(/\/login$/, { timeout: 15_000 });
      await expect(page.getByRole('alert')).toContainText(/23\.59 WIB|login harian/i);
      await expect(page.getByRole('button', { name: /Pulihkan sesi tanpa kata sandi/i })).toHaveCount(0);

      await page.unroute('**/api/v1/trees**');

      // Re-authenticating with email & password works cleanly
      await page.getByLabel(/Email/i).fill(fx.users.petaniA.email);
      await page.locator('input[name="password"]').fill(fx.password);
      await page.getByRole('button', { name: 'Masuk', exact: true }).click();
      await expect(page).not.toHaveURL(/\/login$/, { timeout: 15_000 });
      await expect(page.getByText(fx.users.petaniA.name).first()).toBeVisible();
    } finally {
      await context.close();
    }
  });
});
