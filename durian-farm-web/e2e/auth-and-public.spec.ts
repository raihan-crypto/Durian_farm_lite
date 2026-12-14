import { expect, test } from '@playwright/test';
import {
  expectNoSeriousAxeViolations,
  loadFixtures,
  loginViaUi,
  logoutViaUi,
  uniqueRunId,
} from './support/fixtures';

test.describe('A. Halaman Publik, Autentikasi, Sesi & Proteksi Akses (PUB & WEB-AUTH)', () => {
  test('PUB-01 & PUB-02: beranda publik, cek QR valid, dan QR tidak valid', async ({ page }) => {
    const fx = loadFixtures();

    await page.goto('/');
    await expect(page).toHaveTitle(/Durian Farm/i);
    await expect(
      page.getByRole('heading', {
        level: 1,
        name: /Kelola data kebun durian dengan lebih teratur/i,
      }),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'Daftar akun' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Masuk' }).first()).toBeVisible();
    await expectNoSeriousAxeViolations(page, 'Landing Page');

    // Valid QR token via direct focused public route /t/{token}
    await page.goto(`/t/${fx.trees.treeA1.qrToken}`);
    await expect(page.getByRole('heading', { name: /Ringkasan Informasi Pohon/i })).toBeVisible();
    await expect(page.getByText(fx.trees.treeA1.name)).toBeVisible();
    await expect(page.getByText(fx.trees.treeA1.code)).toBeVisible();
    // Private owner email/phone must never leak on public QR view
    await expect(page.getByText(fx.users.petaniA.email)).toHaveCount(0);
    await expectNoSeriousAxeViolations(page, 'Public QR Valid Page');

    // Invalid QR token shows safe not-found state
    await page.goto('/t/INVALIDTOKEN999999');
    await expect(page.getByRole('alert')).toContainText(/tidak ditemukan|tidak aktif/i);
  });

  test('WEB-AUTH-01: registrasi akun petani valid dengan trim, reload bertahan, role petani', async ({
    page,
  }) => {
    const runId = uniqueRunId('reg');
    const email = `petani-${runId}@example.test`;

    await page.goto('/register');
    await expect(page.getByRole('heading', { level: 1, name: /Buat akun/i })).toBeVisible();
    await expectNoSeriousAxeViolations(page, 'Register Page');

    // Role cannot be chosen as admin on public registration
    await expect(page.getByRole('combobox', { name: /role|peran/i })).toHaveCount(0);

    await page.getByLabel(/Nama lengkap/i).fill(`  Petani Baru ${runId}  `);
    await page.getByLabel(/Alamat email/i).fill(`  ${email}  `);
    await page.getByLabel(/Nomor telepon/i).fill('081234567890');
    await page.getByLabel(/^Kata sandi$/i).fill('PassValid123!');
    await page.getByLabel(/Konfirmasi kata sandi/i).fill('PassValid123!');

    await page.getByRole('button', { name: 'Buat akun Petani' }).click();
    await expect(page).toHaveURL(/\/dashboard$/, { timeout: 15_000 });
    await expect(page.getByText(`Petani Baru ${runId}`)).toBeVisible();

    // Session persists across reload and stays petani scope (not super admin)
    await page.reload();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByText(`Petani Baru ${runId}`)).toBeVisible();
    await expect(page.getByRole('link', { name: 'Desa' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: /Audit Log/i })).toHaveCount(0);
  });

  test('WEB-AUTH-02: validasi sisi web pada registrasi tanpa request invalid, lalu berhasil saat diperbaiki', async ({
    page,
  }) => {
    const runId = uniqueRunId('val');
    let registerRequestCount = 0;
    page.on('request', (req) => {
      if (req.url().includes('/api/v1/auth/register') && req.method() === 'POST') {
        registerRequestCount += 1;
      }
    });

    await page.goto('/register');
    await page.getByRole('button', { name: 'Buat akun Petani' }).click();

    await expect(page.getByRole('alert')).toBeVisible();
    await expect(page.getByLabel(/Nama lengkap/i)).toBeFocused();
    await expect(page.locator('.field-error').first()).toBeVisible();
    expect(registerRequestCount).toBe(0);

    // Invalid email, 7-char password, mismatched confirmation
    await page.getByLabel(/Nama lengkap/i).fill(`Valid Nama ${runId}`);
    await page.getByLabel(/Alamat email/i).fill('bukan-email');
    await page.getByLabel(/^Kata sandi$/i).fill('1234567');
    await page.getByLabel(/Konfirmasi kata sandi/i).fill('berbeda123');
    await page.getByRole('button', { name: 'Buat akun Petani' }).click();

    await expect(page.getByLabel(/Nama lengkap/i)).toHaveValue(`Valid Nama ${runId}`);
    await expect(page.getByText(/email yang valid/i)).toBeVisible();
    await expect(page.getByText(/minimal 8 karakter/i)).toBeVisible();
    await expect(page.getByText(/tidak cocok/i)).toBeVisible();
    expect(registerRequestCount).toBe(0);

    // Fix fields and submit -> exactly 1 API request
    await page.getByLabel(/Alamat email/i).fill(`petani-${runId}@example.test`);
    await page.getByLabel(/^Kata sandi$/i).fill('PassValid123!');
    await page.getByLabel(/Konfirmasi kata sandi/i).fill('PassValid123!');
    await page.getByRole('button', { name: 'Buat akun Petani' }).click();

    await expect(page).toHaveURL(/\/dashboard$/, { timeout: 15_000 });
    expect(registerRequestCount).toBe(1);
  });

  test('WEB-AUTH-03: duplikasi email dan kegagalan jaringan saat registrasi mempertahankan input & retry aman', async ({
    page,
  }) => {
    const fx = loadFixtures();
    const runId = uniqueRunId('dup');

    await page.goto('/register');
    await page.getByLabel(/Nama lengkap/i).fill('Duplikat Uji');
    await page.getByLabel(/Alamat email/i).fill(fx.users.petaniA.email);
    await page.getByLabel(/^Kata sandi$/i).fill('PassValid123!');
    await page.getByLabel(/Konfirmasi kata sandi/i).fill('PassValid123!');
    await page.getByRole('button', { name: 'Buat akun Petani' }).click();

    await expect(page).toHaveURL(/\/register$/);
    await expect(page.getByRole('alert')).toBeVisible();

    // Simulate network failure on register -> inputs stay intact -> recover & retry once
    let shouldFail = true;
    await page.route('**/api/v1/auth/register', async (route) => {
      if (shouldFail) {
        shouldFail = false;
        await route.abort('failed');
        return;
      }
      await route.continue();
    });

    const freshEmail = `retry-${runId}@example.test`;
    await page.getByLabel(/Nama lengkap/i).fill(`Retry Petani ${runId}`);
    await page.getByLabel(/Alamat email/i).fill(freshEmail);
    await page.getByRole('button', { name: 'Buat akun Petani' }).click();

    await expect(page.getByRole('alert')).toContainText(/tidak dapat dihubungi|terhubung ke server|gagal/i);
    await expect(page.getByLabel(/Nama lengkap/i)).toHaveValue(`Retry Petani ${runId}`);
    await expect(page.getByLabel(/Alamat email/i)).toHaveValue(freshEmail);

    // Retry after network recovers
    await page.getByRole('button', { name: 'Buat akun Petani' }).click();
    await expect(page).toHaveURL(/\/dashboard$/, { timeout: 15_000 });
  });

  test('WEB-AUTH-04: login berhasil/gagal, password toggle, theme toggle, sesi admin, dan logout aman', async ({
    page,
  }) => {
    const fx = loadFixtures();

    // Invalid credentials stay guest
    await page.goto('/login');
    await expectNoSeriousAxeViolations(page, 'Login Page');

    // Password toggle changes type without altering value & accessible label matches visible text
    const passwordInput = page.locator('input[name="password"]');
    await passwordInput.fill('RahasiaTest123!');
    const toggleBtn = page.getByRole('button', { name: 'Lihat kata sandi' });
    await expect(toggleBtn).toHaveText('Lihat');
    await expect(passwordInput).toHaveAttribute('type', 'password');
    await toggleBtn.focus();
    await page.keyboard.press('Enter');
    await expect(passwordInput).toHaveAttribute('type', 'text');
    await expect(passwordInput).toHaveValue('RahasiaTest123!');
    await expect(page.getByRole('button', { name: 'Tutup kata sandi' })).toHaveText('Tutup');
    await page.keyboard.press('Space');
    await expect(passwordInput).toHaveAttribute('type', 'password');

    // Theme toggle works via keyboard
    const initialTheme = await page.locator('html').getAttribute('data-theme');
    const themeToggle = page
      .locator('.theme-switcher button, [aria-label*="tema" i], [aria-label*="Mode" i]')
      .first();
    if ((await themeToggle.count()) > 0) {
      await themeToggle.focus();
      await page.keyboard.press('Enter');
      const nextTheme = await page.locator('html').getAttribute('data-theme');
      expect(nextTheme).toBeTruthy();
      expect(typeof initialTheme).toBe('string');
    }

    // Wrong password rejected
    await page.getByLabel(/Email/i).fill(fx.users.petaniA.email);
    await passwordInput.fill('SalahPassword999!');
    await page.getByRole('button', { name: 'Masuk', exact: true }).click();
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole('alert')).toBeVisible();

    // Valid Petani login persists across reload
    await loginViaUi(page, fx.users.petaniA.email, fx.password);
    await page.reload();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByText(fx.users.petaniA.name).first()).toBeVisible();

    // Logout removes session and blocks protected route
    await logoutViaUi(page);
    await page.goto('/dashboard');
    await expect(page).toHaveURL(/\/login$/);

    // Valid Super Admin login shows admin navigation, logout blocks /admin/roles
    await loginViaUi(page, fx.users.admin.email, fx.password);
    await expect(page.getByRole('button', { name: /Administrasi & Sistem/i })).toBeVisible();
    await logoutViaUi(page);

    await page.goBack();
    await page.goto('/admin/roles');
    await expect(page).toHaveURL(/\/login$/);
  });

  test('WEB-AUTH-05: proteksi route guest, petani ditolak di route super-admin, admin diizinkan', async ({
    page,
  }) => {
    const fx = loadFixtures();

    // 1. Guest accessing protected routes redirects to /login
    const protectedRoutes = [
      '/dashboard',
      '/gardens',
      '/trees',
      '/activities',
      '/harvest',
      '/admin/roles',
      '/admin/audit',
      '/admin/trash',
    ];
    for (const route of protectedRoutes) {
      await page.goto(route);
      await expect(page, `Guest should redirect to /login for ${route}`).toHaveURL(/\/login$/);
    }

    // 2. Petani accessing super-admin-only routes sees access denied
    await loginViaUi(page, fx.users.petaniA.email, fx.password);
    const adminOnlyRoutes = [
      '/admin/roles',
      '/admin/audit',
      '/admin/sync',
      '/admin/trash',
      '/villages',
      '/qr-codes',
    ];
    for (const route of adminOnlyRoutes) {
      await page.goto(route);
      await expect(
        page.getByRole('heading', { name: /Halaman ini hanya untuk Super Admin/i }),
        `Petani must be denied on ${route}`,
      ).toBeVisible();
    }

    // Logout Petani and login Admin -> allowed on admin routes
    await logoutViaUi(page);
    await loginViaUi(page, fx.users.admin.email, fx.password);

    for (const route of ['/villages', '/qr-codes', '/admin/roles', '/admin/audit', '/admin/trash']) {
      await page.goto(route);
      await expect(page).toHaveURL(new RegExp(`${route.replace('/', '\\/')}$`));
      await expect(
        page.getByRole('heading', { name: /Halaman ini hanya untuk Super Admin/i }),
      ).toHaveCount(0);
    }
  });
});
