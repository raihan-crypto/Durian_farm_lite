import { expect, test } from '@playwright/test';
import {
  expectNoSeriousAxeViolations,
  loadFixtures,
  loginViaApiToken,
} from './support/fixtures';

test.describe('D. Navigasi, Error API, Responsivitas Viewport & Aksesibilitas (UI & ERR / WEB-CROSS)', () => {
  test('WEB-CROSS-01: seluruh menu sidebar dan route detail invalid tertangani tanpa crash', async ({
    page,
  }) => {
    const fx = loadFixtures();
    await loginViaApiToken(page, fx.users.petaniA.email, fx.password);
    await page.goto('/dashboard');

    const petaniMenuLinks = ['/dashboard', '/gardens', '/trees', '/activities', '/harvest'];
    for (const path of petaniMenuLinks) {
      await page.goto(path);
      await expect(page.locator('main')).toBeVisible();
      await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
    }

    // Invalid UUID on detail routes shows safe error state without crashing shell
    for (const invalidPath of [
      '/gardens/00000000-0000-0000-0000-000000000000',
      '/trees/00000000-0000-0000-0000-000000000000',
    ]) {
      await page.goto(invalidPath);
      await expect(page.locator('main')).toBeVisible();
      await expect(page.getByRole('alert').first()).toBeVisible({ timeout: 10_000 });
    }
  });

  test('WEB-CROSS-02 (ERR-01..ERR-04): validasi 422, empty state, error 500 + retry, dan sesi 401', async ({
    page,
  }) => {
    const fx = loadFixtures();
    await loginViaApiToken(page, fx.users.petaniA.email, fx.password);

    // 1. Empty state (ERR-04) on /gardens when API returns empty array
    await page.route('**/api/v1/gardens**', async (route) => {
      if (route.request().method() === 'GET') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            success: true,
            message: 'OK',
            data: [],
            meta: { current_page: 1, last_page: 1, per_page: 15, total: 0 },
          }),
        });
        return;
      }
      await route.continue();
    });
    await page.goto('/gardens');
    await expect(page.getByText(/Belum ada|Daftarkan kebun/i).first()).toBeVisible();
    await page.unroute('**/api/v1/gardens**');

    // 2. 422 Validation error (ERR-01) preserves input inside Add Garden modal
    await page.goto('/gardens');
    await expect(page.getByText(fx.gardens.gardenA.name).first()).toBeVisible();
    await page.route('**/api/v1/gardens', async (route) => {
      if (route.request().method() === 'POST') {
        await route.fulfill({
          status: 422,
          contentType: 'application/json',
          body: JSON.stringify({
            success: false,
            message: 'Nama kebun sudah dipakai di blok yang sama.',
            errors: { name: ['Nama kebun sudah dipakai di blok yang sama.'] },
          }),
        });
        return;
      }
      await route.continue();
    });

    await page.getByRole('button', { name: /Tambah Kebun|Daftarkan kebun/i }).first().click();
    const modal = page.getByRole('dialog');
    await modal.getByLabel(/Nama Kebun/i).fill('Kebun Uji 422');
    await modal.getByRole('button', { name: 'Buat kebun' }).click();
    await expect(modal.getByRole('alert')).toContainText(/sudah dipakai/i);
    await expect(modal.getByLabel(/Nama Kebun/i)).toHaveValue('Kebun Uji 422');
    // Keyboard Escape closes modal cleanly (WEB-CROSS-03)
    await page.keyboard.press('Escape');
    await expect(modal).toBeHidden();
    await page.unroute('**/api/v1/gardens');

    // 3. 500 error + Retry recovers cleanly (ERR-02 & ERR-04)
    let shouldFailTrees = true;
    await page.route('**/api/v1/trees**', async (route) => {
      if (route.request().method() === 'GET' && shouldFailTrees) {
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ success: false, message: 'Server gangguan sementara' }),
        });
        return;
      }
      await route.continue();
    });

    await page.goto('/trees');
    await expect(page.getByRole('alert').first()).toBeVisible({ timeout: 10_000 });
    shouldFailTrees = false;
    const retryBtn = page.getByRole('button', { name: /Coba lagi|Muat ulang/i }).first();
    if ((await retryBtn.count()) > 0) {
      await retryBtn.click();
      await expect(page.getByText(fx.trees.treeA1.name).first()).toBeVisible({ timeout: 10_000 });
    }
    await page.unroute('**/api/v1/trees**');

    // 4. 401 Unauthorized clears session and redirects to /login (ERR-03)
    await page.route('**/api/v1/dashboard/summary**', async (route) => {
      await route.fulfill({
        status: 401,
        contentType: 'application/json',
        body: JSON.stringify({ success: false, message: 'Unauthenticated.' }),
      });
    });
    await page.goto('/dashboard');
    await expect(page).toHaveURL(/\/login$/, { timeout: 15_000 });
    await page.unroute('**/api/v1/dashboard/summary**');
  });

  test('WEB-CROSS-04: responsivitas viewport ponsel (390x844) tanpa overflow horizontal & kontrol dapat dijangkau', async ({
    page,
  }) => {
    const fx = loadFixtures();
    await page.setViewportSize({ width: 390, height: 844 });

    // Landing page on mobile viewport
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const landingOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(landingOverflow, 'Landing page should not overflow horizontally on 390px viewport').toBeLessThanOrEqual(
      2,
    );

    // Login page on mobile viewport
    await page.goto('/login');
    await expect(page.getByRole('button', { name: 'Masuk', exact: true })).toBeVisible();
    await expectNoSeriousAxeViolations(page, 'Login Page Mobile');

    // Petani Dashboard & Gardens on mobile viewport
    await loginViaApiToken(page, fx.users.petaniA.email, fx.password);
    await page.goto('/dashboard');
    await expect(page.getByRole('heading', { level: 1, name: /Dashboard Petani/i })).toBeVisible();
    const dashOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(dashOverflow, 'Petani Dashboard should not overflow horizontally on 390px viewport').toBeLessThanOrEqual(
      2,
    );

    await page.goto('/gardens');
    await expect(page.getByText(fx.gardens.gardenA.name).first()).toBeVisible();
    await page.getByRole('button', { name: /Tambah Kebun|Daftarkan kebun/i }).first().click();
    const modal = page.getByRole('dialog');
    await expect(modal).toBeVisible();
    await expect(modal.getByRole('button', { name: 'Buat kebun' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(modal).toBeHidden();
  });
});
