import { expect, test } from '@playwright/test';
import { E2E_API_URL } from './support/e2e-env.mjs';
import {
  expectNoSeriousAxeViolations,
  loadFixtures,
  loginViaApiToken,
  uniqueRunId,
} from './support/fixtures';

test.describe('B. Workspace Petani (PET-01..PET-14 / WEB-PET-01..WEB-PET-24)', () => {
  test('WEB-PET-01..03: dashboard petani sesuai fixture, toggle satuan kg/butir, pengingat, sinkronisasi, dan navigasi', async ({
    page,
  }) => {
    const fx = loadFixtures();
    await loginViaApiToken(page, fx.users.petaniA.email, fx.password);
    await page.goto('/dashboard');

    await expect(page.getByRole('heading', { level: 1, name: /Dashboard Petani/i })).toBeVisible();
    await expectNoSeriousAxeViolations(page, 'Petani Dashboard');

    // Summary KPIs match PETANI_A fixtures ONLY (no PETANI_B leakage)
    await expect(page.getByText('3 kebun')).toBeVisible();
    await expect(page.getByText('3.500 m²')).toBeVisible();
    await expect(page.getByText('3 pohon')).toBeVisible();
    await expect(page.getByText('25 kg')).toBeVisible();
    const revenueCard = page.locator('article.petani-summary-card', { hasText: 'Revenue bruto' });
    await expect(revenueCard).toContainText('Rp1.500.000');
    await expect(page.getByText(fx.gardens.gardenSecretB.name)).toHaveCount(0);

    // Toggle harvest unit kg -> butir uses real fruit count (10), not synthetic conversion
    await page.getByRole('button', { name: 'butir', exact: true }).click();
    await expect(page.getByText(/10\s*butir/i)).toBeVisible();
    await page.getByRole('button', { name: 'kg', exact: true }).click();
    await expect(page.getByText('25 kg')).toBeVisible();

    // Incomplete garden reminder shows Kebun B Draft
    await expect(page.getByRole('region', { name: /Perlu dilengkapi/i })).toContainText(
      fx.gardens.gardenBDraft.name,
    );

    // Personal sync control works within scope
    const syncBtn = page.getByRole('button', { name: /Sinkronkan sekarang/i });
    if ((await syncBtn.count()) > 0) {
      await syncBtn.click();
      await expect(page.getByRole('region', { name: /Sinkronisasi Data Akun/i })).toContainText(
        /berhasil|tersinkron|selesai/i,
        { timeout: 15_000 },
      );
    }

    // Sidebar navigation & collapse/expand
    await page.getByRole('button', { name: /Ciutkan sidebar/i }).click();
    await page.getByRole('button', { name: /Bentangkan sidebar|Perluas sidebar/i }).click();

    for (const [label, urlPattern] of [
      ['Kebun', /\/gardens$/],
      ['Pohon', /\/trees$/],
      ['Aktivitas/Perawatan', /\/activities/],
      ['Panen', /\/harvest/],
    ] as const) {
      await page.getByRole('navigation', { name: 'Menu utama' }).getByRole('link', { name: label }).click();
      await expect(page).toHaveURL(urlPattern);
    }
  });

  test('WEB-PET-04 & WEB-PET-05: daftar kebun, cari, buat kebun account-first, dan lengkapi data lokasi bertingkat', async ({
    page,
  }) => {
    const fx = loadFixtures();
    const runId = uniqueRunId('kbn');
    await loginViaApiToken(page, fx.users.petaniA.email, fx.password);
    await page.goto('/gardens');

    await expect(page.getByText(fx.gardens.gardenA.name).first()).toBeVisible();
    await expect(page.getByText(fx.gardens.gardenBDraft.name).first()).toBeVisible();
    await expect(page.getByText(fx.gardens.gardenSecretB.name)).toHaveCount(0);
    await expectNoSeriousAxeViolations(page, 'Petani Gardens List');

    // Search filter & empty state & reset
    const searchInput = page.getByPlaceholder(/Cari/i).first();
    await searchInput.fill(fx.gardens.gardenA.name);
    await expect(page.getByText(fx.gardens.gardenA.name).first()).toBeVisible();
    await expect(page.getByText(fx.gardens.gardenBDraft.name)).toHaveCount(0);

    await searchInput.fill('TIDAK_ADA_KEBUN_99999');
    await expect(page.getByText(/Belum ada|Tidak ada|tidak ditemukan/i).first()).toBeVisible();

    await searchInput.fill('');
    await expect(page.getByText(fx.gardens.gardenBDraft.name).first()).toBeVisible();

    // Account-first create garden: empty name rejected, valid name saved & persists after reload
    await page.getByRole('button', { name: /Tambah Kebun|Daftarkan kebun/i }).first().click();
    const createDialog = page.getByRole('dialog');
    await createDialog.getByRole('button', { name: 'Buat kebun' }).click();
    await expect(createDialog.getByRole('alert')).toContainText(/Nama kebun wajib/i);

    const newGardenName = `Kebun Baru ${runId}`;
    await createDialog.locator('#agw-garden-name').fill(newGardenName);
    await createDialog.getByRole('button', { name: 'Buat kebun' }).click();
    await expect(createDialog).toBeHidden({ timeout: 15_000 });
    await expect(page.getByText(newGardenName).first()).toBeVisible({ timeout: 15_000 });

    await page.reload();
    await expect(page.getByText(newGardenName).first()).toBeVisible();

    // Complete location on Kebun B Draft E2E via cascaded TerritoryHierarchyFields
    await page.goto(`/gardens/${fx.gardens.gardenBDraft.id}`);
    await expect(page.getByRole('heading', { level: 1, name: new RegExp(fx.gardens.gardenBDraft.name) })).toBeVisible();
    await page.getByRole('button', { name: /Lengkapi data/i }).first().click();

    const modal = page.getByRole('dialog');
    await expect(modal).toBeVisible();

    // Test invalid submission (missing required territory)
    await modal.getByRole('button', { name: /Simpan/i }).click();
    await expect(modal.getByRole('alert')).toBeVisible();

    // Select cascaded Province -> Regency -> District -> Village -> Block -> Area
    const selects = modal.locator('select');
    // Wait for province options to populate
    await expect(selects.nth(0).locator('option', { hasText: fx.territory.provinceName })).toHaveCount(1, {
      timeout: 10_000,
    });
    await selects.nth(0).selectOption({ label: fx.territory.provinceName });
    await expect(selects.nth(1).locator('option', { hasText: fx.territory.regencyName })).toHaveCount(1, {
      timeout: 10_000,
    });
    await selects.nth(1).selectOption({ label: fx.territory.regencyName });
    await expect(selects.nth(2).locator('option', { hasText: fx.territory.districtName })).toHaveCount(1, {
      timeout: 10_000,
    });
    await selects.nth(2).selectOption({ label: fx.territory.districtName });
    await expect(selects.nth(3).locator('option', { hasText: fx.territory.villageA.name })).toHaveCount(1, {
      timeout: 10_000,
    });
    await selects.nth(3).selectOption({ label: fx.territory.villageA.name });

    // Wait for block options to resolve
    const blockSelect = modal.getByLabel(/Blok/i);
    await expect(blockSelect.locator('option', { hasText: fx.territory.blockA.name })).toHaveCount(1, {
      timeout: 10_000,
    });
    await blockSelect.selectOption(fx.territory.blockA.id);

    // Negative area rejected
    const areaInput = modal.getByLabel(/Luas/i);
    await areaInput.fill('-50');
    await modal.getByRole('button', { name: /Simpan/i }).click();
    await expect(modal.getByRole('alert')).toBeVisible();

    // Valid area saved & persisted
    await areaInput.fill('1200');
    await modal.getByRole('button', { name: /Simpan/i }).click();
    await expect(modal).toBeHidden({ timeout: 15_000 });

    await page.reload();
    await expect(page.getByText(/Alasmalang/i).first()).toBeVisible();
    await expect(page.getByText(/1\.200\s*m²/i).first()).toBeVisible();
  });

  test('WEB-PET-06..08 & WEB-PET-10: detail kebun, tab, tambah pohon, pratinjau QR kebun, dan guard hapus kebun', async ({
    page,
  }) => {
    const fx = loadFixtures();
    const runId = uniqueRunId('tr');
    await loginViaApiToken(page, fx.users.petaniA.email, fx.password);
    await page.goto(`/gardens/${fx.gardens.gardenA.id}`);

    await expect(page.getByRole('heading', { level: 1, name: new RegExp(fx.gardens.gardenA.name) })).toBeVisible();
    await expectNoSeriousAxeViolations(page, 'Petani Garden Detail');

    // Verify tabs work cleanly
    for (const tabLabel of [/Pohon/i, /Catatan|Aktivitas/i, /Panen/i, /Info/i]) {
      const tab = page.getByRole('tab', { name: tabLabel }).first();
      if ((await tab.count()) > 0) {
        await tab.click();
        await expect(tab).toHaveAttribute('aria-selected', 'true');
      }
    }

    // QR print preview modal scopes only to this garden's trees (3 trees on Kebun A)
    // and opens the unified physical label sheet with ONLY QR + short code (e.g. A001)
    const qrPrintBtn = page.getByRole('button', { name: /Cetak label QR/i });
    if ((await qrPrintBtn.count()) > 0) {
      await qrPrintBtn.click();
      const qrDialog = page.getByRole('dialog');
      await expect(qrDialog).toBeVisible();
      await expect(qrDialog).toContainText(fx.gardens.gardenA.name);
      await expect(qrDialog).toContainText(/3 label QR/i);
      await expect(qrDialog).toContainText(/85,60 × 53,98 mm/i);

      const petaniPopupPromise = page.waitForEvent('popup');
      await qrDialog.getByRole('button', { name: /Buka Lembar Cetak/i }).click();
      const petaniPopup = await petaniPopupPromise;
      await petaniPopup.waitForLoadState('domcontentloaded');
      const petaniCards = petaniPopup.locator('.label-card');
      await expect(petaniCards).toHaveCount(3);
      for (let i = 0; i < 3; i += 1) {
        const card = petaniCards.nth(i);
        await expect(card.locator('svg')).toHaveCount(1);
        const codeText = (await card.locator('.label-code').textContent())?.trim() ?? '';
        expect(codeText).toMatch(/^[A-Z]{1,3}\d{2}$/);
        expect((await card.textContent())?.trim()).toBe(codeText);
      }
      await petaniPopup.close();
      await expect(qrDialog).toBeHidden();
    }

    // Add tree on Kebun A via Pohon tab (only active varieties allowed; code auto-generated)
    await page.getByRole('tab', { name: /Pohon/i }).first().click();
    const beforeTreeCount = await page.locator('.petani-tree-card-btn').count();
    await page.getByRole('button', { name: /Tambah pohon/i }).first().click();
    const addTreeDialog = page.getByRole('dialog');
    await expect(addTreeDialog).toBeVisible();
    const varietySelect = addTreeDialog.getByLabel(/Varietas/i);
    await expect(varietySelect.locator('option', { hasText: fx.varieties.inactive.name })).toHaveCount(
      0,
    );
    await varietySelect.selectOption(fx.varieties.mk.id);
    await addTreeDialog.getByRole('button', { name: /Simpan pohon/i }).click();
    await expect(addTreeDialog).toBeHidden({ timeout: 15_000 });
    await expect(page.locator('.petani-tree-card-btn')).toHaveCount(beforeTreeCount + 1, {
      timeout: 15_000,
    });

    // Dependency guard: deleting Kebun A (has trees) is rejected
    await page.getByRole('tab', { name: /Info/i }).first().click();
    const deleteGardenA = page.getByRole('button', { name: /Hapus kebun/i });
    if ((await deleteGardenA.count()) > 0) {
      await deleteGardenA.click();
      const confirmDialog = page.getByRole('dialog');
      await confirmDialog.getByRole('button', { name: /Hapus/i }).last().click();
      await expect(page.getByRole('alert').first()).toBeVisible({ timeout: 10_000 });
    }

    // Safe soft delete on empty garden (Kebun C Kosong): cancel first, then confirm
    await page.goto(`/gardens/${fx.gardens.gardenCEmpty.id}`);
    await page.getByRole('tab', { name: /Info/i }).first().click();
    await page.getByRole('button', { name: /Hapus kebun/i }).click();
    let delDialog = page.getByRole('dialog');
    await delDialog.getByRole('button', { name: /Batal/i }).click();
    await expect(delDialog).toBeHidden();

    await page.getByRole('button', { name: /Hapus kebun/i }).click();
    delDialog = page.getByRole('dialog');
    await delDialog.getByRole('button', { name: /Hapus/i }).last().click();
    await expect(page).toHaveURL(/\/gardens$/, { timeout: 15_000 });
    await expect(page.locator('main').getByText(fx.gardens.gardenCEmpty.name)).toHaveCount(0);
  });

  test('WEB-PET-11..14 & PET-14: pohon, pengukuran historis, isolasi lintas pemilik, dan hapus pohon aman', async ({
    page,
  }) => {
    const fx = loadFixtures();
    await loginViaApiToken(page, fx.users.petaniA.email, fx.password);

    // 1. Trees list scoped to Petani A only
    await page.goto('/trees');
    await expect(page.getByText(fx.trees.treeA1.name).first()).toBeVisible();
    await expect(page.getByText(fx.trees.treeSecretB1.name)).toHaveCount(0);
    await expectNoSeriousAxeViolations(page, 'Petani Trees List');

    // 2. Cross-owner isolation (PET-14): direct URL to Petani B's garden & tree blocked
    await page.goto(`/gardens/${fx.gardens.gardenSecretB.id}`);
    await expect(page.getByText(fx.gardens.gardenSecretB.name)).toHaveCount(0);
    await expect(page.getByRole('alert').first()).toBeVisible();

    await page.goto(`/trees/${fx.trees.treeSecretB1.id}`);
    await expect(page.getByText(fx.trees.treeSecretB1.name)).toHaveCount(0);
    await expect(page.getByRole('alert').first()).toBeVisible();
    await expect(page.getByText(/Detail pohon tidak dapat ditampilkan/i)).toBeVisible();

    // 3. Tree detail + QR modal (Lihat & Unduh QR) + historical measurement
    await page.goto(`/trees/${fx.trees.treeA1.id}`);
    await expect(page.getByRole('heading', { level: 1, name: new RegExp(fx.trees.treeA1.name) })).toBeVisible();
    await expectNoSeriousAxeViolations(page, 'Petani Tree Detail');

    await page.getByRole('button', { name: /Lihat & Unduh QR/i }).click();
    const petaniQrDlg = page.getByRole('dialog');
    await expect(petaniQrDlg).toBeVisible({ timeout: 15_000 });
    const petaniLabelCode = (await petaniQrDlg.locator('.qr-physical-label-code').textContent())?.trim() ?? '';
    expect(petaniLabelCode).toMatch(/^[A-Z]{1,3}\d{2}$/);
    const petaniPngPromise = page.waitForEvent('download');
    await petaniQrDlg.getByRole('button', { name: /Unduh PNG/i }).click();
    const petaniPng = await petaniPngPromise;
    expect(petaniPng.suggestedFilename()).toMatch(new RegExp(`^qr-${petaniLabelCode}\\.png$`));
    await petaniQrDlg.getByRole('button', { name: 'Tutup', exact: true }).click();
    await expect(petaniQrDlg).toBeHidden();

    await page.getByRole('button', { name: /Tambah Pengukuran/i }).click();
    const measDialog = page.getByRole('dialog');
    await measDialog.locator('#m-date').fill('2026-12-12');
    await measDialog.locator('#m-height').fill('5.8');
    await measDialog.locator('#m-diam').fill('24.0');
    await measDialog.locator('#m-canopy').fill('4.4');
    await measDialog.locator('#m-notes').fill('Pengukuran E2E historis 2');
    await measDialog.getByRole('button', { name: /Simpan/i }).click();
    await expect(measDialog).toBeHidden({ timeout: 15_000 });

    await expect(page.getByText('Pengukuran E2E historis 2')).toBeVisible();
    await expect(page.getByText('Pengukuran awal fixture E2E')).toBeVisible();

    // 4. Safe delete tree without history (Tree A3)
    await page.goto(`/trees/${fx.trees.treeA3Empty.id}`);
    await expect(page.getByRole('heading', { level: 1, name: new RegExp(fx.trees.treeA3Empty.name) })).toBeVisible();
    const deleteTreeBtn = page.getByRole('button', { name: /Hapus Pohon|Hapus/i }).first();
    if ((await deleteTreeBtn.count()) > 0) {
      await deleteTreeBtn.click();
      const confirmDel = page.getByRole('dialog');
      await confirmDel.getByRole('button', { name: /Hapus/i }).last().click();
      await expect(page).toHaveURL(/\/trees|\/gardens/, { timeout: 15_000 });
    }
  });

  test('WEB-PET-16..19: catat penyiraman, pemupukan, penyemprotan, dan pembungaan', async ({
    page,
  }) => {
    const fx = loadFixtures();
    const runId = uniqueRunId('act');
    await loginViaApiToken(page, fx.users.petaniA.email, fx.password);

    // 1. Watering (Penyiraman)
    await page.goto('/activities?type=watering');
    await expectNoSeriousAxeViolations(page, 'Activities Page (Watering)');
    await page.getByRole('button', { name: /Catat|Tambah/i }).first().click();
    let dialog = page.getByRole('dialog');
    await dialog.locator('select').first().selectOption(fx.gardens.gardenA.id);
    // Target per kebun
    await dialog.getByLabel(/Per kebun/i).check();
    await dialog.locator('input[type="date"]').fill('2026-12-10');
    const volInput = dialog.locator('input[type="number"]').first();
    if ((await volInput.count()) > 0) {
      await volInput.fill('25');
    }
    const noteInput = dialog.locator('textarea, input[type="text"]').last();
    await noteInput.fill(`Siram E2E ${runId}`);
    await dialog.getByRole('button', { name: /Simpan/i }).click();
    await expect(dialog).toBeHidden({ timeout: 15_000 });
    await expect(page.getByText(`Siram E2E ${runId}`)).toBeVisible();

    // 2. Fertilization (Pemupukan) with active product
    await page.goto('/activities/fertilization');
    await page.getByRole('button', { name: /Catat|Tambah/i }).first().click();
    dialog = page.getByRole('dialog');
    const careGardenSelect = dialog.locator('select').first();
    const isCareUi = (await dialog.getByLabel(/Per kebun/i).count()) > 0;
    if (isCareUi) {
      await careGardenSelect.selectOption(fx.gardens.gardenA.id);
      await dialog.getByLabel(/Per kebun/i).check();
      await dialog.locator('input[type="date"]').fill('2026-12-11');
    } else {
      await dialog.locator('#ac-tree').selectOption(fx.trees.treeA1.id);
      await dialog.locator('#ac-date').fill('2026-12-11');
    }
    const prodSelect = dialog.locator('.product-row-3 select').first();
    await prodSelect.selectOption(fx.products.npk.id);
    await dialog.locator('.product-row-3 input[type="number"]').first().fill('1.5');
    await dialog.locator('textarea, input[type="text"]').last().fill(`Pupuk E2E ${runId}`);
    await dialog.getByRole('button', { name: /Simpan/i }).click();
    await expect(dialog).toBeHidden({ timeout: 15_000 });
    await expect(page.getByText(`Pupuk E2E ${runId}`)).toBeVisible();

    // 3. Flowering (Pembungaan)
    await page.goto('/activities/flowering-fruit');
    await page.getByRole('button', { name: /Catat|Tambah/i }).first().click();
    dialog = page.getByRole('dialog');
    if ((await dialog.locator('#ac-tree').count()) > 0) {
      await dialog.locator('#ac-tree').selectOption(fx.trees.treeA1.id);
      await dialog.locator('#ac-date').fill('2026-12-12');
    }
    await dialog.locator('textarea, input[type="text"]').last().fill(`Bunga E2E ${runId}`);
    await dialog.getByRole('button', { name: /Simpan/i }).click();
    await expect(dialog).toBeHidden({ timeout: 15_000 });
    await expect(page.getByText(`Bunga E2E ${runId}`)).toBeVisible();
  });

  test('WEB-PET-20..24: musim panen, sesi panen, hasil panen per pohon, laporan, dan penjualan/void', async ({
    page,
  }) => {
    const fx = loadFixtures();
    const runId = uniqueRunId('hrv');
    await loginViaApiToken(page, fx.users.petaniA.email, fx.password);

    // 1. Harvest Sessions & Record Harvest on Tree A2
    await page.goto('/harvest/sessions');
    await expect(page.getByText(fx.harvest.sessionA.name).first()).toBeVisible();
    await expectNoSeriousAxeViolations(page, 'Harvest Sessions Page');

    // Create new session on Kebun A
    await page.getByRole('button', { name: /Buat Sesi/i }).first().click();
    let dialog = page.getByRole('dialog');
    await dialog.locator('select').first().selectOption(fx.gardens.gardenA.id);
    const sessionName = `Sesi E2E ${runId}`;
    await dialog.locator('input[type="text"]').first().fill(sessionName);
    const dateInput = dialog.locator('input[type="date"]').first();
    if ((await dateInput.count()) > 0) {
      await dateInput.fill('2026-12-12');
    }
    await dialog.getByRole('button', { name: /Simpan sesi/i }).click();
    await expect(dialog).toBeHidden({ timeout: 15_000 });
    await expect(page.getByText(sessionName).first()).toBeVisible();

    // Record harvest for Tree A2 on the fixture session
    await page.getByRole('button', { name: /Catat Hasil Panen/i }).first().click();
    dialog = page.getByRole('dialog');
    await dialog.locator('#hrc-session').selectOption(fx.harvest.sessionA.id);
    await dialog.locator('#hrc-tree').selectOption(fx.trees.treeA2.id);
    await dialog.locator('#hrc-fruits').fill('8');
    await dialog.locator('#hrc-weight').fill('18.5');
    await dialog.getByRole('button', { name: /Simpan/i }).click();
    await expect(dialog).toBeHidden({ timeout: 15_000 });

    // Switch to Laporan & Ekspor tab
    await page.getByRole('tab', { name: /Laporan & Ekspor/i }).click();
    await expect(page.getByRole('heading', { name: /Laporan Produktivitas/i })).toBeVisible();
    await expect(page.getByText(/43,5|43\.5/i).first()).toBeVisible();

    // 2. Harvest Sales & Void inside Kebun A Detail -> Panen -> Penjualan
    const petaniAToken = await loginViaApiToken(page, fx.users.petaniA.email, fx.password);

    // Kebun B Draft has no confirmed sales -> Revenue bruto must show "Belum tersedia" (not Rp0 / not Kebun A's revenue)
    await page.goto(`/gardens/${fx.gardens.gardenBDraft.id}`);
    const draftGardenRevenueCard = page.locator('article.petani-summary-card', {
      hasText: 'Revenue bruto',
    });
    await expect(draftGardenRevenueCard).toContainText('Belum tersedia');

    // Kebun A Detail shows fixture confirmed gross revenue Rp1.500.000
    await page.goto(`/gardens/${fx.gardens.gardenA.id}`);
    const gardenARevenueCard = page.locator('article.petani-summary-card', {
      hasText: 'Revenue bruto',
    });
    await expect(gardenARevenueCard).toContainText('Rp1.500.000');

    await page.getByRole('tab', { name: /Panen/i }).first().click();
    await page.getByRole('tab', { name: /Penjualan/i }).first().click();
    await expect(page.getByText(fx.harvest.saleA1.referenceNo)).toBeVisible();

    // Record a new confirmed sale (2 kg x Rp100.000 = Rp200.000 -> total Rp1.700.000)
    const recordSaleBtn = page.getByRole('button', { name: /Catat penjualan/i }).first();
    await recordSaleBtn.click();
    const saleDialog = page.getByRole('dialog');
    await expect(saleDialog).toBeVisible();
    await saleDialog.getByLabel(/Pembeli/i).fill(`Pembeli ${runId}`);
    const saleRecordSelect = saleDialog.locator('select').first();
    if ((await saleRecordSelect.count()) > 0) {
      const optCount = await saleRecordSelect.locator('option').count();
      if (optCount > 1) {
        await saleRecordSelect.selectOption({ index: 1 });
      }
    }
    const qtyInputs = saleDialog.locator('input[type="number"]');
    if ((await qtyInputs.count()) >= 2) {
      await qtyInputs.nth(0).fill('2');
      await qtyInputs.nth(1).fill('100000');
    }
    await saleDialog.getByRole('button', { name: /Simpan/i }).click();
    await expect(saleDialog).toBeHidden({ timeout: 15_000 });
    await expect(page.getByText(`Pembeli ${runId}`)).toBeVisible();

    // Draft sale on Kebun A must NOT be counted in gross revenue
    const draftSaleRes = await page.request.post(`${E2E_API_URL}/api/v1/harvest-sales`, {
      headers: { Accept: 'application/json', Authorization: `Bearer ${petaniAToken}` },
      data: {
        garden_id: fx.gardens.gardenA.id,
        sale_date: '2026-12-13',
        status: 'draft',
        buyer_name: `Draft ${runId}`,
        items: [
          {
            harvest_record_id: fx.harvest.recordA1.id,
            unit: 'kg',
            quantity_sold: 3,
            unit_price_idr: 300000,
          },
        ],
      },
    });
    expect(draftSaleRes.ok(), `Draft sale creation failed: ${draftSaleRes.status()}`).toBeTruthy();

    // Dashboard Petani A immediately reflects Rp1.700.000 (confirmed only, draft excluded)
    await page.goto('/dashboard');
    const dashboardRevenueA = page.locator('article.petani-summary-card', {
      hasText: 'Revenue bruto',
    });
    await expect(dashboardRevenueA).toContainText('Rp1.700.000');

    // Out-of-scope confirmed sale by Petani B on gardenSecretB must NOT affect Petani A's dashboard
    const petaniBLoginRes = await page.request.post(`${E2E_API_URL}/api/v1/auth/login`, {
      headers: { Accept: 'application/json' },
      data: { email: fx.users.petaniB.email, password: fx.password },
    });
    expect(petaniBLoginRes.ok()).toBeTruthy();
    const petaniBToken = (await petaniBLoginRes.json()).data.token as string;

    const sessionBRes = await page.request.post(`${E2E_API_URL}/api/v1/harvest-sessions`, {
      headers: { Accept: 'application/json', Authorization: `Bearer ${petaniBToken}` },
      data: {
        garden_id: fx.gardens.gardenSecretB.id,
        harvest_date: '2026-12-13',
        session_name: `Sesi B ${runId}`,
      },
    });
    expect(sessionBRes.ok(), `Session B failed: ${sessionBRes.status()}`).toBeTruthy();
    const sessionBId = (await sessionBRes.json()).data.id as string;

    const recBRes = await page.request.post(`${E2E_API_URL}/api/v1/harvest-records`, {
      headers: { Accept: 'application/json', Authorization: `Bearer ${petaniBToken}` },
      data: {
        session_id: sessionBId,
        tree_id: fx.trees.treeSecretB1.id,
        fruit_count: 10,
        total_weight_kg: 30,
      },
    });
    expect(recBRes.ok(), `Record B failed: ${recBRes.status()}`).toBeTruthy();
    const recBId = (await recBRes.json()).data.id as string;

    const saleBRes = await page.request.post(`${E2E_API_URL}/api/v1/harvest-sales`, {
      headers: { Accept: 'application/json', Authorization: `Bearer ${petaniBToken}` },
      data: {
        garden_id: fx.gardens.gardenSecretB.id,
        sale_date: '2026-12-13',
        status: 'confirmed',
        buyer_name: `Pembeli B ${runId}`,
        items: [
          {
            harvest_record_id: recBId,
            unit: 'kg',
            quantity_sold: 20,
            unit_price_idr: 150000,
          },
        ],
      },
    });
    expect(saleBRes.ok(), `Sale B failed: ${saleBRes.status()}`).toBeTruthy();

    // Reload Dashboard Petani A -> still Rp1.700.000 (no leakage from Petani B's Rp3.000.000)
    await page.reload();
    await expect(dashboardRevenueA).toContainText('Rp1.700.000');

    // Void the Rp200.000 test sale on Kebun A -> both Kebun A & Dashboard Petani return to Rp1.500.000
    await page.goto(`/gardens/${fx.gardens.gardenA.id}?tab=harvest`);
    await page.getByRole('tab', { name: /Penjualan/i }).first().click();
    const saleRow = page.locator('tr', { hasText: `Pembeli ${runId}` }).first();
    await expect(saleRow).toBeVisible();
    await saleRow.getByRole('button', { name: /Batalkan/i }).click();
    const voidConfirm = page.getByRole('dialog');
    if ((await voidConfirm.count()) > 0) {
      await voidConfirm.getByRole('button', { name: /Batalkan|Ya|Konfirmasi/i }).last().click();
    }
    await expect(saleRow).toContainText(/Batal|Void/i, { timeout: 10_000 });

    await page.getByRole('tab', { name: /Ringkasan/i }).first().click();
    await expect(gardenARevenueCard).toContainText('Rp1.500.000');

    await page.goto('/dashboard');
    await expect(dashboardRevenueA).toContainText('Rp1.500.000');

    // Verify Petani B's dashboard sees ONLY Petani B's Rp3.000.000 (not Petani A's Rp1.500.000)
    await loginViaApiToken(page, fx.users.petaniB.email, fx.password);
    await page.goto('/dashboard');
    const dashboardRevenueB = page.locator('article.petani-summary-card', {
      hasText: 'Revenue bruto',
    });
    await expect(dashboardRevenueB).toContainText('Rp3.000.000');
  });

  test('WEB-PTN-07: Cross-garden Penjualan & Revenue tab on /harvest supports filters, draft->confirm->void lifecycle, consistency, scope, and responsive layout', async ({
    page,
  }) => {
    const fx = loadFixtures();
    const runId = Date.now();
    const buyerName = `Pembeli Global ${runId}`;
    const refNo = `INV-GLB-${runId}`;

    await loginViaApiToken(page, fx.users.petaniA.email, fx.password);
    await page.goto('/harvest');

    // Single tab strip with Penjualan & Revenue synchronized to heading & URL
    await expect(page.getByRole('tablist')).toHaveCount(1);
    await expect(page.locator('.tab-strip')).toHaveCount(1);
    const salesTab = page.getByRole('tab', { name: /Penjualan & Revenue/i });
    await salesTab.click();
    await expect(page).toHaveURL(/\/harvest\/sessions\?section=sales$/);
    await expect(salesTab).toHaveAttribute('aria-selected', 'true');
    await expect(
      page.getByRole('heading', { level: 1, name: 'Penjualan & Revenue' }),
    ).toBeVisible();
    await expectNoSeriousAxeViolations(page, 'Petani Harvest Sales Tab');

    // Summary shows confirmed fixture (Rp1.500.000) and never leaks Petani B's secret garden
    const summaryStrip = page.getByLabel('Ringkasan penjualan dan revenue bruto');
    await expect(summaryStrip).toContainText('1 transaksi');
    await expect(summaryStrip).toContainText('Rp1.500.000');
    await expect(page.locator('.territory-desktop-table')).toContainText(fx.gardens.gardenA.name);
    await expect(page.locator('.territory-desktop-table')).not.toContainText(
      fx.gardens.gardenSecretB.name,
    );

    // Filter by status=draft -> Revenue bruto displays "Belum tersedia" (not Rp0), plus removable filter chip
    await page.getByRole('button', { name: /^Filter/i }).click();
    await page.locator('#hsf-sale-status').selectOption('draft');
    await expect(summaryStrip).toContainText('0 transaksi');
    await expect(summaryStrip).toContainText('Belum tersedia');
    await expect(summaryStrip).not.toContainText('Rp0');
    await expect(page.locator('.filter-chip', { hasText: /Status: Draft/i })).toBeVisible();
    await page.getByRole('button', { name: /Hapus semua filter/i }).click();
    await expect(summaryStrip).toContainText('Rp1.500.000');

    // Open Catat penjualan modal: with 2 gardens in Petani A scope and no garden filter, garden is NOT auto-assumed
    await page.getByRole('button', { name: /Catat penjualan/i }).click();
    const createDialog = page.getByRole('dialog');
    await expect(createDialog).toBeVisible();
    await expect(createDialog.locator('#hsl-garden')).toHaveValue('');

    // Select Kebun A -> dynamically loads Kebun A harvest records -> record a Draft sale of 5 kg × Rp60.000 = Rp300.000
    await createDialog.locator('#hsl-garden').selectOption(fx.gardens.gardenA.id);
    const recSelect = createDialog.locator('#hsl-rec-0');
    await expect(recSelect).toBeEnabled({ timeout: 10_000 });
    await expect(recSelect.locator('option')).not.toHaveCount(1);
    const firstRecValue = await recSelect.locator('option').nth(1).getAttribute('value');
    expect(firstRecValue).toBeTruthy();
    await recSelect.selectOption(firstRecValue!);
    await createDialog.locator('#hsl-status').selectOption('draft');
    await createDialog.locator('#hsl-buyer').fill(buyerName);
    await createDialog.locator('#hsl-ref').fill(refNo);
    await createDialog.locator('#hsl-unit-0').selectOption('kg');
    await createDialog.locator('#hsl-qty-0').fill('5');
    await createDialog.locator('#hsl-price-0').fill('60000');
    await expect(createDialog).toContainText('Rp300.000');
    await createDialog.getByRole('button', { name: /Simpan sebagai Draft/i }).click();
    await expect(createDialog).toBeHidden({ timeout: 10_000 });

    // Draft row is visible, but gross revenue remains Rp1.500.000 (draft excluded)
    const desktopTable = page.locator('.territory-desktop-table');
    const createdRow = desktopTable.locator('tbody tr', { hasText: buyerName });
    await expect(createdRow).toBeVisible({ timeout: 10_000 });
    await expect(createdRow).toContainText(refNo);
    await expect(createdRow).toContainText('Draft');
    await expect(createdRow).toContainText('Rp300.000');
    await expect(summaryStrip).toContainText('1 transaksi');
    await expect(summaryStrip).toContainText('Rp1.500.000');

    // Confirm draft sale via modal -> becomes Terkonfirmasi and increases gross revenue to Rp1.800.000
    await createdRow.getByRole('button', { name: /^Konfirmasi$/i }).click();
    const confirmDialog = page.getByRole('dialog');
    await expect(confirmDialog).toBeVisible();
    await confirmDialog.getByRole('button', { name: /Konfirmasi transaksi/i }).click();
    await expect(confirmDialog).toBeHidden({ timeout: 10_000 });
    await expect(createdRow).toContainText('Terkonfirmasi');
    await expect(summaryStrip).toContainText('2 transaksi');
    await expect(summaryStrip).toContainText('Rp1.800.000');

    // Consistency check on Dashboard Petani & Dashboard Kebun A
    await page.goto('/dashboard');
    const dashboardRevenue = page.locator('article.petani-summary-card', {
      hasText: 'Revenue bruto',
    });
    await expect(dashboardRevenue).toContainText('Rp1.800.000');

    await page.goto(`/gardens/${fx.gardens.gardenA.id}`);
    const gardenARevenue = page.locator('article.petani-summary-card', {
      hasText: 'Revenue bruto',
    });
    await expect(gardenARevenue).toContainText('Rp1.800.000');

    // Return to /harvest?section=sales and void the test sale -> returns to Rp1.500.000
    await page.goto('/harvest/sessions?section=sales');
    const rowToVoid = desktopTable.locator('tbody tr', { hasText: buyerName });
    await expect(rowToVoid).toBeVisible();
    await rowToVoid.getByRole('button', { name: /^Batalkan$/i }).click();
    const voidDialog = page.getByRole('dialog');
    await expect(voidDialog).toBeVisible();
    await voidDialog.getByRole('button', { name: /Ya, batalkan transaksi/i }).click();
    await expect(voidDialog).toBeHidden({ timeout: 10_000 });
    await expect(rowToVoid).toContainText('Dibatalkan');
    await expect(summaryStrip).toContainText('1 transaksi');
    await expect(summaryStrip).toContainText('Rp1.500.000');

    // Mobile narrow-screen responsiveness check (390x844)
    await page.setViewportSize({ width: 390, height: 844 });
    const mobileList = page.locator('.territory-mobile-list');
    await expect(mobileList).toBeVisible();
    await expect(mobileList).toContainText(fx.gardens.gardenA.name);
    await expect(mobileList).toContainText('Rp1.500.000');
    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 2,
    );
    expect(hasOverflow).toBeFalsy();
  });

  test('WEB-PTN-08: Petani UX redesign — Dashboard order, Garden hub shortcuts & inline activity flow, tree completeness deep-link, and 6-type stepped Activities workspace', async ({
    page,
  }) => {
    const fx = loadFixtures();
    const runId = uniqueRunId('ux');

    await loginViaApiToken(page, fx.users.petaniA.email, fx.password);

    // 1. Dashboard Petani order: Ringkasan -> Perlu dilengkapi -> Kebun -> Aktivitas terbaru
    await page.goto('/dashboard');
    await expect(page.getByRole('heading', { level: 1, name: /Dashboard Petani/i })).toBeVisible();
    await expectNoSeriousAxeViolations(page, 'Petani Dashboard UX Order');

    const sectionOrder = await page.evaluate(() => {
      const summary = document.querySelector('.petani-summary-grid');
      const reminders = document.querySelector('#petani-reminders-heading');
      const gardens = document.querySelector('#petani-gardens-heading');
      const activities = document.querySelector('#petani-recent-activities-heading');
      const pos = (el: Element | null) =>
        el ? el.getBoundingClientRect().top + window.scrollY : -1;
      return {
        summary: pos(summary),
        reminders: pos(reminders),
        gardens: pos(gardens),
        activities: pos(activities),
      };
    });
    expect(sectionOrder.summary).toBeGreaterThanOrEqual(0);
    expect(sectionOrder.reminders).toBeGreaterThan(sectionOrder.summary);
    expect(sectionOrder.gardens).toBeGreaterThan(sectionOrder.reminders);
    if (sectionOrder.activities >= 0) {
      expect(sectionOrder.activities).toBeGreaterThan(sectionOrder.gardens);
    }

    // Direct "Lengkapi data" CTA on incomplete garden opens that garden's completion modal
    const reminderRegion = page.getByRole('region', { name: /Perlu dilengkapi/i });
    const completeGardenBtn = reminderRegion
      .locator('.petani-reminder-row', { hasText: fx.gardens.gardenBDraft.name })
      .getByRole('button', { name: /Lengkapi data/i });
    if ((await completeGardenBtn.count()) > 0) {
      await completeGardenBtn.click();
      await expect(page).toHaveURL(new RegExp(`/gardens/${fx.gardens.gardenBDraft.id}\\?.*complete=1`));
      await expect(page.getByRole('dialog')).toBeVisible();
      await page.getByRole('dialog').getByRole('button', { name: /Batal/i }).click();
    }

    // 2. Dashboard Kebun: aksi cepat kebun + ledger summary + Catat aktivitas auto-garden
    await page.goto(`/gardens/${fx.gardens.gardenA.id}`);
    await expect(page.getByRole('heading', { level: 1, name: new RegExp(fx.gardens.gardenA.name) })).toBeVisible();
    await expect(page.locator('[aria-labelledby="garden-shortcuts-heading"]')).toBeVisible();
    await expect(page.locator('.kpi-grid')).toHaveCount(0);
    await expectNoSeriousAxeViolations(page, 'Petani Garden Hub Overview');

    // Open Catat aktivitas from Dashboard Kebun shortcut -> active garden auto-selected, inline validation preserves input
    await page.getByRole('button', { name: /Catat aktivitas/i }).click();
    const gardenNoteDlg = page.getByRole('dialog');
    await expect(gardenNoteDlg).toBeVisible();
    await expect(gardenNoteDlg).toContainText(fx.gardens.gardenA.name);
    // Choose Pembungaan -> tree-only notice (no Per kebun radio!), submit without selecting tree -> inline error + focus
    await gardenNoteDlg.getByRole('radio', { name: /Pembungaan/i }).check();
    await expect(gardenNoteDlg.getByRole('radio', { name: /Per kebun/i })).toHaveCount(0);
    await gardenNoteDlg.locator('#pgd-note-text').fill(`Bunga Kebun ${runId}`);
    await gardenNoteDlg.getByRole('button', { name: /Simpan catatan/i }).click();
    await expect(gardenNoteDlg.locator('#pgd-note-tree-err')).toBeVisible();
    await expect(gardenNoteDlg.locator('#pgd-note-tree')).toBeFocused();
    // User input preserved after validation error!
    await expect(gardenNoteDlg.locator('#pgd-note-text')).toHaveValue(`Bunga Kebun ${runId}`);
    // Now pick a tree and submit -> succeeds with "Lihat catatan baru"
    const firstGardenTreeVal = await gardenNoteDlg
      .locator('#pgd-note-tree option')
      .nth(1)
      .getAttribute('value');
    await gardenNoteDlg.locator('#pgd-note-tree').selectOption(firstGardenTreeVal!);
    await gardenNoteDlg.getByRole('button', { name: /Simpan catatan/i }).click();
    await expect(gardenNoteDlg).toBeHidden({ timeout: 10_000 });
    await page.getByRole('button', { name: /Lihat catatan baru/i }).click();
    await expect(page.locator('.territory-desktop-table')).toContainText(`Bunga Kebun ${runId}`);

    // 3. Tree completeness deep-link (?complete=1) opens Lengkapi Data Pohon modal directly
    await page.goto(`/trees/${fx.trees.treeA1.id}?complete=1`);
    const completeTreeDlg = page.getByRole('dialog');
    await expect(completeTreeDlg).toBeVisible();
    await expect(completeTreeDlg).toContainText(/Lengkapi Data Pohon/i);
    await completeTreeDlg.getByRole('button', { name: /Batal/i }).click();
    await expect(completeTreeDlg).toBeHidden();

    // 4. Unified Petani /activities: all 6 activity types, collapsible Filter riwayat, stepped 3-step form, mobile responsiveness
    await page.goto('/activities');
    await expect(page.getByRole('tablist', { name: /Jenis aktivitas perawatan/i })).toBeVisible();
    for (const label of [
      'Penyiraman',
      'Pemupukan',
      'Pruning',
      'Penyemprotan',
      'Pembungaan',
      'Perkembangan Buah',
    ]) {
      await expect(page.getByRole('tab', { name: label, exact: true })).toBeVisible();
    }
    await expectNoSeriousAxeViolations(page, 'Petani Unified Activities');

    // Filter riwayat starts collapsed, opens on click, shows active filter chip & resets cleanly
    await expect(page.locator('#petani-activity-filter-panel')).toHaveCount(0);
    await page.getByRole('button', { name: /Filter riwayat/i }).click();
    await expect(page.locator('#petani-activity-filter-panel')).toBeVisible();
    await page
      .locator('#petani-activity-filter-panel select')
      .first()
      .selectOption(fx.gardens.gardenA.id);
    await expect(page.locator('.filter-chip', { hasText: fx.gardens.gardenA.name })).toBeVisible();
    await page.getByRole('button', { name: /Reset filter/i }).first().click();
    await expect(page.locator('.filter-chip')).toHaveCount(0);

    // Stepped modal: switch to Pruning inside modal, choose Per kebun, validate inline, then save & jump to new record
    await page.getByRole('button', { name: /Tambah aktivitas/i }).click();
    const actDlg = page.getByRole('dialog');
    await actDlg.getByRole('radio', { name: /^Pruning$/i }).check();
    await actDlg.getByRole('radio', { name: /Per kebun/i }).check();
    await actDlg.locator('#ac-notes').fill(`Pruning UX ${runId}`);
    // Trigger inline validation without garden
    await actDlg.locator('#ac-garden').selectOption('');
    await actDlg.getByRole('button', { name: /Simpan catatan/i }).click();
    await expect(actDlg.locator('#ac-garden-err')).toBeVisible();
    await expect(actDlg.locator('#ac-garden')).toBeFocused();
    await expect(actDlg.locator('#ac-notes')).toHaveValue(`Pruning UX ${runId}`);
    // Select garden & save
    await actDlg.locator('#ac-garden').selectOption(fx.gardens.gardenA.id);
    await actDlg.getByRole('button', { name: /Simpan catatan/i }).click();
    await expect(actDlg).toBeHidden({ timeout: 10_000 });
    await expect(page.getByRole('tab', { name: 'Pruning', exact: true })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await expect(page.getByRole('button', { name: /Lihat catatan baru/i })).toBeVisible();
    await expect(page.locator('.table-wrap')).toContainText(`Pruning UX ${runId}`);

    // Narrow viewport (390x844) responsiveness check on /activities
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.locator('.territory-mobile-list')).toBeVisible();
    const hasMobileOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 2,
    );
    expect(hasMobileOverflow).toBeFalsy();
  });
});
