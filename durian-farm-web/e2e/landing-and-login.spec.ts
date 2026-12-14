import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test.describe('Durian Farm Web — Alur Publik & Aksesibilitas', () => {
  test('halaman beranda tampil rapi dan lolos cek aksesibilitas axe', async ({ page }) => {
    await page.goto('/');

    await expect(page).toHaveTitle(/Durian Farm/i);
    await expect(
      page.getByRole('heading', {
        level: 1,
        name: /Kelola data kebun durian dengan lebih teratur/i,
      }),
    ).toBeVisible();

    const accessibilityScanResults = await new AxeBuilder({ page }).analyze();
    expect(accessibilityScanResults.violations).toEqual([]);
  });

  test('navigasi ke halaman login dan lolos cek aksesibilitas axe', async ({ page }) => {
    await page.goto('/');

    await page.getByRole('button', { name: 'Masuk' }).first().click();
    await expect(page).toHaveURL(/\/login$/);

    const accessibilityScanResults = await new AxeBuilder({ page }).analyze();
    expect(accessibilityScanResults.violations).toEqual([]);
  });
});
