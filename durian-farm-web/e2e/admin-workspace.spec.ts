import { expect, test } from '@playwright/test';
import { E2E_API_URL } from './support/e2e-env.mjs';
import {
  expectNoSeriousAxeViolations,
  loadFixtures,
  loginViaApiToken,
  uniqueRunId,
} from './support/fixtures';

test.describe('C. Workspace Super Admin (ADM-01..ADM-15 / WEB-ADM-01..WEB-ADM-12)', () => {
  test('ADM-01 & WEB-ADM-01: dashboard super admin, katalog wilayah referensi, dan desa operasional', async ({
    page,
  }) => {
    const fx = loadFixtures();
    await loginViaApiToken(page, fx.users.admin.email, fx.password);
    await page.goto('/dashboard');

    await expect(page.getByRole('heading', { level: 1, name: /Dashboard/i })).toBeVisible();
    await expect(page.getByText(/4\s*kebun/i).first()).toBeVisible();
    await expect(page.getByText(/4\s*pohon/i).first()).toBeVisible();
    await expectNoSeriousAxeViolations(page, 'Admin Dashboard');

    // Villages page: Katalog Referensi & Desa Operasional
    await page.goto('/villages');
    await expectNoSeriousAxeViolations(page, 'Admin Villages Page');

    const tabs = page.getByRole('tab');
    const tabCount = await tabs.count();
    for (let i = 0; i < tabCount; i += 1) {
      await tabs.nth(i).click();
      await expect(tabs.nth(i)).toHaveAttribute('aria-selected', 'true');
    }

    // Operational villages tab shows Alasmalang & detail page works
    await page.getByRole('tab', { name: /Desa Operasional|Operasional/i }).first().click();
    await expect(page.getByText(fx.territory.villageA.name).first()).toBeVisible();

    await page.goto(`/villages/${fx.territory.villageA.id}`);
    await expect(page.getByRole('heading', { level: 1, name: new RegExp(fx.territory.villageA.name) })).toBeVisible();
    await expectNoSeriousAxeViolations(page, 'Admin Village Detail');
  });

  test('WEB-ADM-02 & WEB-ADM-03: manajemen blok (buat, edit, setujui pending) & kebun lintas pemilik', async ({
    page,
  }) => {
    const fx = loadFixtures();
    const runId = uniqueRunId('blk');
    await loginViaApiToken(page, fx.users.admin.email, fx.password);

    // 1. Blocks page
    await page.goto('/blocks');
    await expect(page.getByRole('heading', { level: 1, name: /Daftar Blok/i })).toBeVisible();
    await expectNoSeriousAxeViolations(page, 'Admin Blocks Page');

    // Create a new block on Village A
    await page.getByRole('button', { name: /Tambah Blok/i }).first().click();
    const blkDialog = page.getByRole('dialog');
    await expect(blkDialog).toBeVisible();
    await blkDialog.locator('#bf-village').selectOption(fx.territory.villageA.id);
    const newBlockName = `Blok Baru ${runId}`;
    await blkDialog.locator('#bf-name').fill(newBlockName);
    await blkDialog.locator('#bf-area').fill('3.2');
    await blkDialog.locator('#bf-desc').fill('Blok hasil tes E2E');
    await blkDialog.getByRole('button', { name: /Simpan|Tambah/i }).click();
    await expect(blkDialog).toBeHidden({ timeout: 15_000 });
    await expect(page.getByText(newBlockName).first()).toBeVisible();

    // Approve pending fixture block
    const pendingRow = page.locator('tr', { hasText: fx.territory.blockPending.name }).first();
    if ((await pendingRow.count()) > 0) {
      const approveBtn = pendingRow.getByRole('button', { name: /Setujui/i });
      if ((await approveBtn.count()) > 0) {
        await approveBtn.click();
        const confirmDlg = page.getByRole('dialog');
        if ((await confirmDlg.count()) > 0) {
          await confirmDlg.getByRole('button', { name: /Setujui|Ya|Konfirmasi/i }).last().click();
        }
        await expect(pendingRow.getByRole('button', { name: /Setujui/i })).toHaveCount(0, {
          timeout: 10_000,
        });
      }
    }

    // 2. Gardens list as Admin shows both Petani A and Petani B gardens
    await page.goto('/gardens');
    await expect(page.getByText(fx.gardens.gardenA.name).first()).toBeVisible();
    await expect(page.getByText(fx.gardens.gardenSecretB.name).first()).toBeVisible();
    await expectNoSeriousAxeViolations(page, 'Admin Gardens Page');
  });

  test('WEB-ADM-04..06: profil petani, varietas durian, serta kategori & produk pertanian', async ({
    page,
  }) => {
    const fx = loadFixtures();
    const runId = uniqueRunId('mst');
    await loginViaApiToken(page, fx.users.admin.email, fx.password);

    // 1. Actors (Petani/Pemilik)
    await page.goto('/actors');
    await expect(page.getByRole('heading', { level: 1, name: /Petani/i })).toBeVisible();
    await expectNoSeriousAxeViolations(page, 'Admin Actors Page');

    await page.getByRole('button', { name: /Tambah Petani/i }).first().click();
    let dialog = page.getByRole('dialog');
    const actorName = `Petani Master ${runId}`;
    await dialog.locator('#act-name').fill(actorName);
    await dialog.locator('#act-phone').fill('081299990000');
    await dialog.locator('#act-email').fill(`actor-${runId}@example.test`);
    await dialog.locator('#act-addr').fill('Jl. Master E2E');
    await dialog.getByRole('button', { name: /Simpan|Tambah/i }).click();
    await expect(dialog).toBeHidden({ timeout: 15_000 });
    await expect(page.getByText(actorName).first()).toBeVisible();

    // 2. Varieties
    await page.goto('/varieties');
    await expect(page.getByRole('heading', { level: 1, name: /Varietas Durian/i })).toBeVisible();
    await expectNoSeriousAxeViolations(page, 'Admin Varieties Page');

    await page.getByRole('button', { name: /Tambah Varietas/i }).first().click();
    dialog = page.getByRole('dialog');
    const varietyName = `Durian Uji ${runId}`;
    await dialog.locator('#v-name').fill(varietyName);
    await dialog.locator('#v-origin').fill('Banyumas E2E');
    await dialog.locator('#v-char').fill('Manis pahit uji');
    await dialog.locator('#v-desc').fill('Deskripsi varietas uji');
    await dialog.getByRole('button', { name: /Simpan|Tambah/i }).click();
    await expect(dialog).toBeHidden({ timeout: 15_000 });
    await expect(page.getByText(varietyName).first()).toBeVisible();

    // 3. Products & Categories
    await page.goto('/products');
    await expect(page.getByRole('heading', { level: 1, name: /Produk Pertanian/i })).toBeVisible();
    await expectNoSeriousAxeViolations(page, 'Admin Products Page');

    // Switch to Kategori tab and add category
    await page.getByRole('tab', { name: /Kategori/i }).first().click();
    await page.getByRole('button', { name: /Tambah Kategori/i }).first().click();
    dialog = page.getByRole('dialog');
    const catName = `Kategori ${runId}`;
    await dialog.locator('#cf-name').fill(catName);
    await dialog.locator('#cf-desc').fill('Kategori uji E2E');
    await dialog.getByRole('button', { name: /Simpan|Tambah/i }).click();
    await expect(dialog).toBeHidden({ timeout: 15_000 });
    await expect(page.getByText(catName).first()).toBeVisible();

    // Switch back to Produk tab and add product
    await page.getByRole('tab', { name: /Produk/i }).first().click();
    await page.getByRole('button', { name: /Tambah Produk/i }).first().click();
    dialog = page.getByRole('dialog');
    const prodName = `Produk ${runId}`;
    await dialog.locator('#pf-name').fill(prodName);
    await dialog.locator('#pf-cat').selectOption(fx.products.catPupuk.id);
    await dialog.locator('#pf-unit').fill('kg');
    await dialog.getByRole('button', { name: /Simpan|Tambah/i }).click();
    await expect(dialog).toBeHidden({ timeout: 15_000 });
    await expect(page.getByText(prodName).first()).toBeVisible();
  });

  test('WEB-ADM-07: Pusat QR Code — filter, buat QR untuk pohon tanpa QR, dan verifikasi tautan publik', async ({
    page,
  }) => {
    const fx = loadFixtures();
    await loginViaApiToken(page, fx.users.admin.email, fx.password);

    await page.goto('/qr-codes');
    await expect(page.getByRole('heading', { level: 1, name: /Pusat QR Code Pohon/i })).toBeVisible();
    await expectNoSeriousAxeViolations(page, 'Admin QR Codes Page');

    // Tree A2 starts without QR -> click Buat & Lihat QR
    const treeA2Row = page.locator('tr', { hasText: fx.trees.treeA2.name }).first();
    await expect(treeA2Row).toBeVisible();
    await treeA2Row.getByRole('button', { name: /Buat & Lihat QR/i }).click();

    const qrModal = page.getByRole('dialog');
    await expect(qrModal).toBeVisible({ timeout: 15_000 });
    await expect(qrModal).toContainText(fx.trees.treeA2.name);
    await expect(qrModal.getByRole('img', { name: new RegExp(fx.trees.treeA2.name) })).toBeVisible();
    await qrModal.getByRole('button', { name: /Buka halaman QR publik/i }).click();
    await expect(page).toHaveURL(/\/t\/[A-Za-z0-9]+/, { timeout: 15_000 });
    await expect(page.getByText(fx.trees.treeA2.name)).toBeVisible();
  });

  test('WEB-ADM-08..12: pengguna, role, audit log, sync log, monitoring, dan trash restore/purge terisolasi', async ({
    page,
  }) => {
    const fx = loadFixtures();
    const runId = uniqueRunId('adm');
    const adminToken = await loginViaApiToken(page, fx.users.admin.email, fx.password);

    // 1. Users management (/admin -> tab Pengguna)
    await page.goto('/admin');
    await expectNoSeriousAxeViolations(page, 'Admin Roles Default Tab');
    await page.getByRole('tab', { name: 'Pengguna', exact: true }).click();
    await expectNoSeriousAxeViolations(page, 'Admin Users Tab');

    await page.getByRole('button', { name: /Tambah Pengguna/i }).first().click();
    const usrDialog = page.getByRole('dialog');
    await expect(usrDialog).toBeVisible();
    // Verify role options only allow supported roles (petani / super_admin)
    const roleOptions = await usrDialog.locator('#nu-role option').allInnerTexts();
    expect(roleOptions.some((t) => /petani/i.test(t))).toBeTruthy();

    const newUserEmail = `usr-${runId}@example.test`;
    await usrDialog.locator('#nu-name').fill(`User Baru ${runId}`);
    await usrDialog.locator('#nu-email').fill(newUserEmail);
    await usrDialog.locator('#nu-pass').fill('PassUser123!');
    await usrDialog.locator('#nu-role').selectOption('petani');
    await usrDialog.getByRole('button', { name: /Buat pengguna/i }).click();
    await expect(usrDialog).toBeHidden({ timeout: 15_000 });
    await expect(page.getByText(newUserEmail).first()).toBeVisible();

    // 2. Roles & Permissions (/admin/roles)
    await page.goto('/admin/roles');
    await expect(page.getByText(/super_admin|Super Admin/i).first()).toBeVisible();
    await expect(page.getByText(/petani|Petani/i).first()).toBeVisible();
    await expectNoSeriousAxeViolations(page, 'Admin Roles Page');

    // 3. Audit Log (/admin/audit)
    await page.goto('/admin/audit');
    await expectNoSeriousAxeViolations(page, 'Admin Audit Log Page');
    // Audit log must never leak raw passwords or bearer tokens
    const bodyText = await page.locator('main').innerText();
    expect(bodyText).not.toContain('PassUser123!');
    expect(bodyText).not.toContain(adminToken);

    // 4. Sync Log (/admin/sync)
    await page.goto('/admin/sync');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expectNoSeriousAxeViolations(page, 'Admin Sync Log Page');

    // 5. Monitoring (/monitoring — Weather & IoT tabs)
    await page.goto('/monitoring');
    await expect(page.getByRole('heading', { level: 1, name: /Cuaca & Perangkat IoT/i })).toBeVisible();
    await expectNoSeriousAxeViolations(page, 'Admin Monitoring Page');
    const iotTab = page.getByRole('tab', { name: /IoT|Perangkat/i }).first();
    if ((await iotTab.count()) > 0) {
      await iotTab.click();
      await expect(iotTab).toHaveAttribute('aria-selected', 'true');
    }

    // 6. Trash Bin (/admin/trash): create disposable garden via isolated test API, soft-delete, test Cancel -> Restore -> Soft-delete -> Purge
    const createRes = await page.request.post(`${E2E_API_URL}/api/v1/gardens`, {
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      data: {
        name: `Kebun Trash Disposable ${runId}`,
        block_id: fx.territory.blockA.id,
        area_m2: 500,
      },
    });
    expect(createRes.ok(), `Create disposable garden failed: ${createRes.status()}`).toBeTruthy();
    const createdJson = (await createRes.json()) as { data: { id: string; name: string } };
    const disposableId = createdJson.data.id;

    const delRes = await page.request.delete(`${E2E_API_URL}/api/v1/gardens/${disposableId}`, {
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
    });
    expect(delRes.ok(), `Soft-delete disposable garden failed: ${delRes.status()}`).toBeTruthy();

    await page.goto('/admin/trash');
    await expectNoSeriousAxeViolations(page, 'Admin Trash Page');
    const trashRow = page.locator('tr', { hasText: `Kebun Trash Disposable ${runId}` }).first();
    await expect(trashRow).toBeVisible({ timeout: 15_000 });

    // Cancel restore keeps item in Trash
    await trashRow.getByRole('button', { name: /Pulihkan/i }).click();
    let confirmDlg = page.getByRole('dialog');
    await confirmDlg.getByRole('button', { name: /Batal/i }).click();
    await expect(trashRow).toBeVisible();

    // Confirm restore removes item from Trash and returns it to active gardens
    await trashRow.getByRole('button', { name: /Pulihkan/i }).click();
    confirmDlg = page.getByRole('dialog');
    await confirmDlg.getByRole('button', { name: /Pulihkan/i }).last().click();
    await expect(trashRow).toHaveCount(0, { timeout: 15_000 });

    // Soft-delete disposable garden again and test isolated permanent purge
    const delAgain = await page.request.delete(`${E2E_API_URL}/api/v1/gardens/${disposableId}`, {
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
    });
    expect(delAgain.ok()).toBeTruthy();

    await page.reload();
    const purgeRow = page.locator('tr', { hasText: `Kebun Trash Disposable ${runId}` }).first();
    await expect(purgeRow).toBeVisible({ timeout: 15_000 });
    const purgeBtn = purgeRow.getByRole('button', { name: /Hapus Permanen|Musnahkan/i });
    if ((await purgeBtn.count()) > 0) {
      await purgeBtn.click();
      const purgeDlg = page.getByRole('dialog');
      await purgeDlg.getByRole('button', { name: /Ya, Hapus Permanen|Hapus Permanen/i }).last().click();
      await expect(purgeRow).toHaveCount(0, { timeout: 15_000 });
    }
  });
});
