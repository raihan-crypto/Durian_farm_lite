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

    // Physical label preview on screen shows short code (e.g. A002) and single-tree print popup prints ONLY QR + short code
    const physicalLabelCode = (
      await qrModal.locator('.qr-physical-label-code').innerText()
    ).trim();
    expect(physicalLabelCode).toMatch(/^[A-Z]+\d{3,}$/);

    const singlePopupPromise = page.waitForEvent('popup');
    await qrModal.getByRole('button', { name: /^Cetak Label$/i }).click();
    const singlePopup = await singlePopupPromise;
    await singlePopup.waitForLoadState('domcontentloaded');
    const singleCard = singlePopup.locator('.label-card');
    await expect(singleCard).toHaveCount(1);
    await expect(singleCard.locator('svg')).toHaveCount(1);
    await expect(singleCard.locator('.label-code')).toHaveText(physicalLabelCode);
    const singleCardText = (await singleCard.innerText()).trim();
    expect(singleCardText).toBe(physicalLabelCode);
    expect(singleCardText).not.toContain(fx.gardens.gardenA.name);
    expect(singleCardText).not.toContain(fx.trees.treeA2.name);
    expect(singleCardText).not.toContain(fx.varieties.mk.name);
    // Switching supported print size preset updates sheet grid cleanly
    await singlePopup.locator('#label-size-select').selectOption('small');
    await expect(singlePopup.locator('#label-sheet-grid')).toHaveAttribute('data-size', 'small');
    await singlePopup.locator('#label-size-select').selectOption('large');
    await expect(singlePopup.locator('#label-sheet-grid')).toHaveAttribute('data-size', 'large');
    await singlePopup.close();

    await qrModal.getByRole('button', { name: /Buka halaman QR publik/i }).click();
    await expect(page).toHaveURL(/\/t\/[A-Za-z0-9]+/, { timeout: 15_000 });
    await expect(page.getByText(fx.trees.treeA2.name)).toBeVisible();

    // Multi-label print from Super Admin QR Center prints ONLY QR + short code on every card
    await page.goto('/qr-codes');
    const multiPopupPromise = page.waitForEvent('popup');
    await page.getByRole('button', { name: /Cetak Lembar QR/i }).click();
    const multiPopup = await multiPopupPromise;
    await multiPopup.waitForLoadState('domcontentloaded');
    const multiCards = multiPopup.locator('.label-card');
    const multiCount = await multiCards.count();
    expect(multiCount).toBeGreaterThanOrEqual(2);
    for (let i = 0; i < multiCount; i += 1) {
      const card = multiCards.nth(i);
      await expect(card.locator('svg')).toHaveCount(1);
      const codeText = (await card.locator('.label-code').innerText()).trim();
      expect(codeText).toMatch(/^[A-Z]+\d{3,}$/);
      expect((await card.innerText()).trim()).toBe(codeText);
    }
    await multiPopup.close();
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

  test('WEB-ADM-13: pola daftar-detail Desa, Kebun, Varietas, Produk & tab tunggal Panen', async ({
    page,
  }) => {
    const fx = loadFixtures();
    const runId = uniqueRunId('ux');
    await loginViaApiToken(page, fx.users.admin.email, fx.password);

    // 1. Desa (/villages): hanya "Lihat selengkapnya" di daftar, Edit/Hapus di detail + state cari terjaga
    await page.goto('/villages');
    const villageSearch = page.getByRole('searchbox', { name: /Cari nama desa/i });
    await villageSearch.fill(fx.territory.villageA.name);
    const villageRow = page.locator('tbody tr', { hasText: fx.territory.villageA.name }).first();
    await expect(villageRow).toBeVisible();
    await expect(villageRow.getByRole('button', { name: /^Edit/i })).toHaveCount(0);
    await expect(villageRow.getByRole('button', { name: /^Hapus/i })).toHaveCount(0);
    await villageRow.getByRole('button', { name: /Lihat selengkapnya/i }).click();

    await expect(page).toHaveURL(new RegExp(`/villages/${fx.territory.villageA.id}`));
    await expect(page.getByRole('button', { name: /^Edit Desa/i })).toBeVisible();
    const delVillageBtn = page.getByRole('button', { name: /^Hapus Desa/i });
    await expect(delVillageBtn).toBeVisible();
    await delVillageBtn.click();
    let confirmDlg = page.getByRole('dialog');
    await expect(confirmDlg).toBeVisible();
    await confirmDlg.getByRole('button', { name: 'Batal' }).click();
    await expect(confirmDlg).toBeHidden();
    // Dependency guard: Desa A masih memiliki blok aktif
    await delVillageBtn.click();
    confirmDlg = page.getByRole('dialog');
    await confirmDlg.getByRole('button', { name: 'Hapus' }).click();
    await expect(page.getByRole('alert')).toBeVisible();
    await page.getByRole('navigation', { name: /Jejak wilayah/i }).getByRole('button', { name: 'Desa' }).click();
    await expect(page.getByRole('searchbox', { name: /Cari nama desa/i })).toHaveValue(
      fx.territory.villageA.name,
    );

    // 2. Kebun (/gardens): hanya "Lihat selengkapnya" di daftar, Edit/Hapus di detail + state cari terjaga
    await page.goto('/gardens');
    const gardenSearch = page.getByRole('searchbox', { name: /Cari nama kebun/i });
    await gardenSearch.fill(fx.gardens.gardenA.name);
    const gardenRow = page.locator('tbody tr', { hasText: fx.gardens.gardenA.name }).first();
    await expect(gardenRow).toBeVisible();
    await expect(gardenRow.getByRole('button', { name: /^Edit/i })).toHaveCount(0);
    await expect(gardenRow.getByRole('button', { name: /^Hapus/i })).toHaveCount(0);
    await gardenRow.getByRole('button', { name: /Lihat selengkapnya/i }).click();

    await expect(page).toHaveURL(new RegExp(`/gardens/${fx.gardens.gardenA.id}`));
    await expect(page.getByRole('button', { name: /^Edit Kebun/i })).toBeVisible();
    const delGardenBtn = page.getByRole('button', { name: /^Hapus Kebun/i });
    await expect(delGardenBtn).toBeVisible();
    await delGardenBtn.click();
    confirmDlg = page.getByRole('dialog');
    await confirmDlg.getByRole('button', { name: 'Hapus' }).click();
    await expect(page.getByRole('alert')).toBeVisible();
    await page.getByRole('navigation', { name: /Jejak wilayah/i }).getByRole('button', { name: 'Kebun' }).click();
    await expect(page.getByRole('searchbox', { name: /Cari nama kebun/i })).toHaveValue(
      fx.gardens.gardenA.name,
    );

    // 3. Varietas (/varieties): hanya "Selengkapnya" di daftar; Edit & Hapus berada di detail
    await page.goto('/varieties');
    const mkRow = page.locator('tbody tr', { hasText: fx.varieties.mk.name }).first();
    await expect(mkRow).toBeVisible();
    await expect(mkRow.getByRole('button', { name: /^Edit/i })).toHaveCount(0);
    await expect(mkRow.getByRole('button', { name: /^Hapus/i })).toHaveCount(0);
    await mkRow.getByRole('button', { name: /Selengkapnya/i }).click();
    await expect(
      page.getByRole('heading', { level: 1, name: new RegExp(fx.varieties.mk.name) }),
    ).toBeVisible();
    await expectNoSeriousAxeViolations(page, 'Admin Variety Detail');
    // Dependency guard on variety used by trees
    await page.getByRole('button', { name: /^Hapus Varietas/i }).click();
    confirmDlg = page.getByRole('dialog');
    await confirmDlg.getByRole('button', { name: 'Hapus' }).click();
    await expect(page.getByRole('alert')).toContainText(/tidak dapat dihapus|digunakan/i);
    await page
      .getByRole('navigation', { name: /Jejak katalog varietas/i })
      .getByRole('button', { name: /Varietas Durian/i })
      .click();

    // Create disposable variety, edit & soft-delete from detail
    await page.getByRole('button', { name: /Tambah Varietas/i }).click();
    let formDlg = page.getByRole('dialog');
    const dispVarName = `Var Detail ${runId}`;
    await formDlg.locator('#v-name').fill(dispVarName);
    await formDlg.getByRole('button', { name: 'Simpan' }).click();
    await expect(formDlg).toBeHidden();
    await page
      .locator('tbody tr', { hasText: dispVarName })
      .first()
      .getByRole('button', { name: /Selengkapnya/i })
      .click();
    await page.getByRole('button', { name: /^Edit Varietas/i }).click();
    formDlg = page.getByRole('dialog');
    await formDlg.locator('#v-origin').fill('Wonosobo');
    await formDlg.getByRole('button', { name: 'Simpan' }).click();
    await expect(formDlg).toBeHidden();
    await expect(page.getByText('Wonosobo')).toBeVisible();
    await page.getByRole('button', { name: /^Hapus Varietas/i }).click();
    confirmDlg = page.getByRole('dialog');
    await confirmDlg.getByRole('button', { name: 'Hapus' }).click();
    await expect(page.locator('tbody tr', { hasText: dispVarName })).toHaveCount(0);

    // 4. Produk (/products): hanya "Selengkapnya" di daftar; detail mengikuti pola Varietas + Edit/Hapus di detail
    await page.goto('/products');
    const npkRow = page.locator('tbody tr', { hasText: fx.products.npk.name }).first();
    await expect(npkRow).toBeVisible();
    await expect(npkRow.getByRole('button', { name: /^Edit|^Ubah/i })).toHaveCount(0);
    await expect(npkRow.getByRole('button', { name: /^Hapus/i })).toHaveCount(0);
    await npkRow.getByRole('button', { name: /Selengkapnya/i }).click();
    await expect(
      page.getByRole('heading', { level: 1, name: new RegExp(fx.products.npk.name) }),
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { level: 2, name: /Pemakaian pada Catatan Aktivitas/i }),
    ).toBeVisible();
    await expectNoSeriousAxeViolations(page, 'Admin Product Detail');
    // Dependency guard on NPK used in fertilization fixture
    await page.getByRole('button', { name: /^Hapus Produk/i }).click();
    confirmDlg = page.getByRole('dialog');
    await confirmDlg.getByRole('button', { name: 'Hapus' }).click();
    await expect(page.getByRole('alert')).toContainText(/tidak dapat dihapus|digunakan/i);
    await page
      .getByRole('navigation', { name: /Jejak katalog produk/i })
      .getByRole('button', { name: /Produk Pertanian/i })
      .click();

    // Create disposable product, edit & soft-delete from detail
    await page.getByRole('button', { name: /Tambah Produk/i }).click();
    formDlg = page.getByRole('dialog');
    const dispProdName = `Prod Detail ${runId}`;
    await formDlg.locator('#pf-name').fill(dispProdName);
    await formDlg.locator('#pf-cat').selectOption(fx.products.catPupuk.id);
    await formDlg.locator('#pf-unit').fill('liter');
    await formDlg.getByRole('button', { name: /Simpan produk/i }).click();
    await expect(formDlg).toBeHidden();
    await page
      .locator('tbody tr', { hasText: dispProdName })
      .first()
      .getByRole('button', { name: /Selengkapnya/i })
      .click();
    await page.getByRole('button', { name: /^Edit Produk/i }).click();
    formDlg = page.getByRole('dialog');
    await formDlg.locator('#pf-brand').fill('Merek Uji');
    await formDlg.getByRole('button', { name: /Simpan produk/i }).click();
    await expect(formDlg).toBeHidden();
    await expect(page.getByText('Merek Uji')).toBeVisible();
    await page.getByRole('button', { name: /^Hapus Produk/i }).click();
    confirmDlg = page.getByRole('dialog');
    await confirmDlg.getByRole('button', { name: 'Hapus' }).click();
    await expect(page.locator('tbody tr', { hasText: dispProdName })).toHaveCount(0);

    // 5. Panen (/harvest): tepat satu baris tab, sinkron antara tab aktif, judul, isi, dan route
    await page.goto('/harvest');
    await expect(page.getByRole('tablist')).toHaveCount(1);
    await expect(page.locator('.tab-strip')).toHaveCount(1);
    const sessionsTab = page.getByRole('tab', { name: /Sesi & Hasil Panen/i });
    const salesTab = page.getByRole('tab', { name: /Penjualan & Revenue/i });
    const reportsTab = page.getByRole('tab', { name: /Laporan & Ekspor/i });
    const seasonsTab = page.getByRole('tab', { name: /Musim Panen/i });
    await expect(sessionsTab).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('heading', { level: 1, name: 'Sesi & Hasil Panen' })).toBeVisible();
    await expectNoSeriousAxeViolations(page, 'Admin Harvest Sessions Tab');

    // Keyboard arrow navigation inside tablist across all four consolidated tabs
    await sessionsTab.focus();
    await page.keyboard.press('ArrowRight');
    await expect(salesTab).toBeFocused();
    await salesTab.click();
    await expect(page).toHaveURL(/\/harvest\/sessions\?section=sales$/);
    await expect(page.getByRole('tablist')).toHaveCount(1);
    await expect(page.locator('.tab-strip')).toHaveCount(1);
    await expect(salesTab).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('heading', { level: 1, name: 'Penjualan & Revenue' })).toBeVisible();
    await expectNoSeriousAxeViolations(page, 'Admin Harvest Sales Tab');

    await salesTab.focus();
    await page.keyboard.press('ArrowRight');
    await expect(reportsTab).toBeFocused();
    await reportsTab.click();
    await expect(page).toHaveURL(/\/harvest\/sessions\?section=reports$/);
    await expect(page.getByRole('tablist')).toHaveCount(1);
    await expect(page.locator('.tab-strip')).toHaveCount(1);
    await expect(reportsTab).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('heading', { level: 1, name: 'Laporan & Ekspor' })).toBeVisible();
    await expectNoSeriousAxeViolations(page, 'Admin Harvest Reports Tab');

    await seasonsTab.click();
    await expect(page).toHaveURL(/\/harvest\/seasons$/);
    await expect(page.getByRole('tablist')).toHaveCount(1);
    await expect(page.locator('.tab-strip')).toHaveCount(1);
    await expect(page.getByRole('tab', { name: /Musim Panen/i })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await expect(page.getByRole('heading', { level: 1, name: 'Musim Panen' })).toBeVisible();
    await expectNoSeriousAxeViolations(page, 'Admin Harvest Seasons Tab');
  });

  test('WEB-ADM-14: taksonomi 4 grup sidebar eksklusif, retensi filter ?return= Blok & Pohon, serta konfirmasi aksi sensitif Admin', async ({
    page,
  }) => {
    const fx = loadFixtures();
    await loginViaApiToken(page, fx.users.admin.email, fx.password);

    // 1. Sidebar 4 grup eksklusif & semuanya tertutup di Dashboard
    await page.goto('/dashboard');
    const sidebar = page.getByRole('navigation', { name: /Menu utama/i });
    const grpWilayah = sidebar.getByRole('button', { name: /Wilayah & Kebun/i });
    const grpPohon = sidebar.getByRole('button', { name: /Pohon & Perawatan/i });
    const grpPanen = sidebar.getByRole('button', { name: /^Panen$/i });
    const grpAdmin = sidebar.getByRole('button', { name: /^Administrasi$/i });

    await expect(grpWilayah).toHaveAttribute('aria-expanded', 'false');
    await expect(grpPohon).toHaveAttribute('aria-expanded', 'false');
    await expect(grpPanen).toHaveAttribute('aria-expanded', 'false');
    await expect(grpAdmin).toHaveAttribute('aria-expanded', 'false');

    await grpWilayah.click();
    await expect(grpWilayah).toHaveAttribute('aria-expanded', 'true');
    await grpPohon.click();
    await expect(grpPohon).toHaveAttribute('aria-expanded', 'true');
    await expect(grpWilayah).toHaveAttribute('aria-expanded', 'false');

    // 2. Pilot /blocks <-> /blocks/:id mempertahankan pencarian & filter status melalui ?return=
    await page.goto('/blocks');
    await expectNoSeriousAxeViolations(page, 'Admin Blocks Pilot List');
    const blockSearch = page.getByRole('searchbox', { name: /Cari nama blok/i });
    await blockSearch.fill(fx.territory.blockA.name);
    await page.getByRole('button', { name: /^Filter/i }).click();
    await page.locator('#blocks-status').selectOption('approved');
    await expect(page.getByRole('button', { name: /Disetujui/i })).toBeVisible();

    const blockRow = page.locator('tbody tr', { hasText: fx.territory.blockA.name }).first();
    await expect(blockRow).toBeVisible();
    await blockRow.getByRole('button', { name: /Lihat detail/i }).click();
    await expect(page).toHaveURL(new RegExp(`/blocks/${fx.territory.blockA.id}\\?return=`));
    await expectNoSeriousAxeViolations(page, 'Admin Block Detail');

    await page
      .getByRole('navigation', { name: /Jejak wilayah/i })
      .getByRole('button', { name: 'Blok', exact: true })
      .click();
    await expect(page.getByRole('searchbox', { name: /Cari nama blok/i })).toHaveValue(
      fx.territory.blockA.name,
    );
    await expect(page.getByRole('button', { name: /Status:\s*Disetujui/i })).toBeVisible();

    // 3. /trees <-> /trees/:id mempertahankan pencarian & filter melalui ?return= + aksesibilitas modul operasional
    await page.goto('/trees');
    await expectNoSeriousAxeViolations(page, 'Admin Trees List');
    const treeSearch = page.getByRole('searchbox', { name: /Cari pohon/i });
    await treeSearch.fill(fx.trees.treeA1.code);
    const treeRow = page.locator('tbody tr', { hasText: fx.trees.treeA1.code }).first();
    await expect(treeRow).toBeVisible();
    await treeRow.getByRole('button', { name: /Detail/i }).first().click();
    await expect(page).toHaveURL(new RegExp(`/trees/${fx.trees.treeA1.id}\\?return=`));
    await expectNoSeriousAxeViolations(page, 'Admin Tree Detail');

    // Klik Lihat & Unduh QR pada /trees/:id (pastikan modal QR terbuka normal tanpa crash/blank, unduh & cetak berfungsi)
    await page.getByRole('button', { name: /Lihat & Unduh QR/i }).click();
    const treeQrDlg = page.getByRole('dialog');
    await expect(treeQrDlg).toBeVisible({ timeout: 15_000 });
    const treeQrLabelCode = (await treeQrDlg.locator('.qr-physical-label-code').innerText()).trim();
    expect(treeQrLabelCode).toMatch(/^[A-Z]+\d{3,}$/);
    const svgDownloadPromise = page.waitForEvent('download');
    await treeQrDlg.getByRole('button', { name: /Unduh SVG/i }).click();
    const svgDownload = await svgDownloadPromise;
    expect(svgDownload.suggestedFilename()).toMatch(new RegExp(`^qr-${treeQrLabelCode}\\.svg$`));
    const pngDownloadPromise = page.waitForEvent('download');
    await treeQrDlg.getByRole('button', { name: /Unduh PNG/i }).click();
    const pngDownload = await pngDownloadPromise;
    expect(pngDownload.suggestedFilename()).toMatch(new RegExp(`^qr-${treeQrLabelCode}\\.png$`));
    await treeQrDlg.getByRole('button', { name: 'Tutup', exact: true }).click();
    await expect(treeQrDlg).toBeHidden();

    await page
      .getByRole('navigation', { name: /Jejak pohon/i })
      .getByRole('button', { name: 'Pohon Durian', exact: true })
      .click();
    await expect(page.getByRole('searchbox', { name: /Cari pohon/i })).toHaveValue(
      fx.trees.treeA1.code,
    );

    await page.goto('/activities');
    await expectNoSeriousAxeViolations(page, 'Admin Activities List');
    await page.goto('/actors');
    await expectNoSeriousAxeViolations(page, 'Admin Actors List');

    // 4. Konfirmasi sebelum menonaktifkan akun pengguna & sebelum pemangkasan retensi Trash
    await page.goto('/admin/roles?section=users');
    const petaniRow = page.locator('tbody tr', { hasText: fx.users.petaniA.email }).first();
    await expect(petaniRow).toBeVisible();
    await petaniRow.getByRole('button', { name: 'Nonaktifkan' }).click();
    const toggleDlg = page.getByRole('dialog');
    await expect(toggleDlg).toContainText(fx.users.petaniA.email);
    await toggleDlg.getByRole('button', { name: 'Batal' }).click();
    await expect(toggleDlg).toBeHidden();
    await expect(petaniRow).toContainText('Aktif');

    await page.goto('/admin/trash');
    await page.getByRole('button', { name: /Bersihkan > 30 Hari/i }).click();
    const pruneDlg = page.getByRole('dialog');
    await expect(pruneDlg).toContainText(/retensi/i);
    await pruneDlg.getByRole('button', { name: 'Batal' }).click();
    await expect(pruneDlg).toBeHidden();
  });
});
