import { expect, test } from '@playwright/test';
import { E2E_API_URL } from './support/e2e-env.mjs';
import { loadFixtures, loginViaApiToken } from './support/fixtures';

test.describe('F. Integrasi Data Prakiraan Cuaca Terbuka BMKG pada Dashboard Kebun', () => {
  test('BMKG-01: Dashboard Petani global bebas cuaca; Dashboard Kebun menampilkan prakiraan 3 hari BMKG, timestamp sumber, dan atribusi wajib Sumber: BMKG', async ({
    page,
  }) => {
    const fx = loadFixtures();
    await loginViaApiToken(page, fx.users.petaniA.email, fx.password);

    // 1. Dashboard Petani global MUST NOT display weather panel or combined weather
    await page.goto('/dashboard');
    await expect(page.getByRole('heading', { level: 1, name: /Dashboard Petani/i })).toBeVisible();
    await expect(page.getByRole('heading', { name: /Cuaca Kebun/i })).toHaveCount(0);
    await expect(page.getByText(/Sumber: BMKG/i)).toHaveCount(0);

    // Confirm frontend NEVER calls bmkg.go.id or weather.googleapis.com directly
    const directProviderRequests: string[] = [];
    page.on('request', (req) => {
      if (req.url().includes('bmkg.go.id') || req.url().includes('weather.googleapis.com')) {
        directProviderRequests.push(req.url());
      }
    });

    // Mock Durian Farm backend BMKG weather responses (fixture/mock)
    await page.route('**/api/v1/weather/latest**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          message: 'Prakiraan cuaca BMKG berhasil dimuat',
          data: {
            id: 'w-bmkg-1',
            garden_id: fx.gardens.gardenA.id,
            garden: { id: fx.gardens.gardenA.id, name: fx.gardens.gardenA.name },
            village: {
              id: fx.territory.villageA.id,
              name: fx.territory.villageA.name,
              reference_code: fx.territory.villageA.referenceCode,
            },
            location_source: 'village_bmkg',
            location_label: 'Prakiraan BMKG tingkat Desa',
            is_realtime: false,
            recorded_at: '2026-12-15T05:00:00.000Z',
            local_datetime: '2026-12-15 12:00:00',
            analysis_date: '2026-12-15T00:00:00.000Z',
            fetched_at: '2026-12-15T05:05:00.000Z',
            expires_at: '2026-12-15T11:05:00.000Z',
            cached: true,
            temperature_c: 26.5,
            humidity_percent: 82,
            rainfall_mm: 1.4,
            wind_speed: 7.2,
            wind_speed_unit: 'km/jam',
            wind_direction: 'SW',
            cloud_cover_percent: 85,
            weather_condition: 'Hujan Ringan',
            timezone: 'Asia/Jakarta',
            source: 'bmkg',
            attribution: 'Sumber: BMKG',
          },
        }),
      });
    });

    await page.route('**/api/v1/weather/forecast**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          message: 'Prakiraan cuaca 3 hari BMKG berhasil dimuat',
          data: {
            garden: { id: fx.gardens.gardenA.id, name: fx.gardens.gardenA.name },
            village: {
              id: fx.territory.villageA.id,
              name: fx.territory.villageA.name,
              reference_code: fx.territory.villageA.referenceCode,
            },
            location_source: 'village_bmkg',
            location_label: 'Prakiraan BMKG tingkat Desa',
            is_realtime: false,
            provider: 'bmkg',
            attribution: 'Sumber: BMKG',
            timezone: 'Asia/Jakarta',
            analysis_date: '2026-12-15T00:00:00.000Z',
            fetched_at: '2026-12-15T05:05:00.000Z',
            expires_at: '2026-12-15T11:05:00.000Z',
            cached: true,
            days: [
              {
                date: '2026-12-15',
                weather_condition: 'Hujan Ringan',
                temperature_min_c: 22.0,
                temperature_max_c: 28.5,
                humidity_min_percent: 76,
                humidity_max_percent: 91,
                precipitation_sum_mm: 1.8,
                wind_speed_max: 7.2,
              },
              {
                date: '2026-12-16',
                weather_condition: 'Cerah Berawan',
                temperature_min_c: 21.5,
                temperature_max_c: 30.0,
                humidity_min_percent: 70,
                humidity_max_percent: 88,
                precipitation_sum_mm: 0.0,
                wind_speed_max: 6.4,
              },
              {
                date: '2026-12-17',
                weather_condition: 'Berawan',
                temperature_min_c: 22.2,
                temperature_max_c: 29.1,
                humidity_min_percent: 74,
                humidity_max_percent: 90,
                precipitation_sum_mm: 0.5,
                wind_speed_max: 8.1,
              },
            ],
          },
        }),
      });
    });

    // 2. Open active Garden Dashboard -> verifies nearest forecast period, 3-day forecast, BMKG timestamps, and attribution
    await page.goto(`/gardens/${fx.gardens.gardenA.id}`);
    const weatherSection = page.locator('section.weather-banner');
    await expect(weatherSection.getByRole('heading', { name: 'Cuaca Kebun' })).toBeVisible();
    await expect(weatherSection.getByText(new RegExp(`Desa ${fx.territory.villageA.name}`))).toBeVisible();
    await expect(
      weatherSection.getByText('Prakiraan BMKG tingkat Desa', { exact: true }),
    ).toBeVisible();
    await expect(weatherSection.getByText('Prakiraan Periode Terdekat')).toBeVisible();
    await expect(weatherSection.getByText('Hujan Ringan').first()).toBeVisible();
    await expect(weatherSection.getByText('26,5 °C')).toBeVisible();
    await expect(weatherSection.getByText('82 %')).toBeVisible();
    await expect(weatherSection.getByText(/7,2 km\/jam \(SW\)/)).toBeVisible();
    await expect(weatherSection.getByText(/Analisis BMKG:/i)).toBeVisible();
    await expect(weatherSection.getByText(/Data cache/i).first()).toBeVisible();
    await expect(weatherSection.getByRole('heading', { name: /Prakiraan 3 Hari/i })).toBeVisible();
    await expect(weatherSection.getByText('Cerah Berawan')).toBeVisible();
    await expect(weatherSection.getByText('Berawan', { exact: true })).toBeVisible();
    await expect(weatherSection.getByText('Sumber: BMKG', { exact: true })).toBeVisible();

    // Must NOT display real-time claims, Google attribution, or precision coordinates
    await expect(weatherSection).not.toContainText(/real-time|Source: Includes weather data from Google|Latitude|Longitude/i);

    expect(directProviderRequests).toHaveLength(0);

    await page.unroute('**/api/v1/weather/latest**');
    await page.unroute('**/api/v1/weather/forecast**');
  });

  test('BMKG-02: state Kode wilayah BMKG belum tersedia, error HTTP 429 terisolasi, dan proteksi scope kebun', async ({
    page,
  }) => {
    const fx = loadFixtures();
    const token = await loginViaApiToken(page, fx.users.petaniA.email, fx.password);

    // 1. Scope protection: Petani A cannot read weather for Petani B's garden via backend API (403)
    const crossScopeRes = await page.request.get(
      `${E2E_API_URL}/api/v1/weather/latest?garden_id=${fx.gardens.gardenSecretB.id}`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
        },
      },
    );
    expect(crossScopeRes.status()).toBe(403);

    // 1b. Petani cannot mutate Village map coordinates via API (403)
    const mutateCoordsRes = await page.request.put(
      `${E2E_API_URL}/api/v1/villages/${fx.territory.villageA.id}/coordinates`,
      {
        data: { latitude: -7.35, longitude: 109.18 },
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
        },
      },
    );
    expect(mutateCoordsRes.status()).toBe(403);

    // 2. Garden without Village/BMKG code hits real backend -> 422 weather_bmkg_code_missing -> UI shows "Kode wilayah BMKG belum tersedia"
    await page.goto(`/gardens/${fx.gardens.gardenBDraft.id}`);
    const weatherSection = page.locator('section.weather-banner');
    await expect(
      weatherSection.getByText('Kode wilayah BMKG belum tersedia', { exact: true }),
    ).toBeVisible({
      timeout: 10_000,
    });
    // Rest of Garden Dashboard remains usable (tabs work cleanly)
    await page.getByRole('tab', { name: /^Pohon/i }).click();
    await expect(page.getByRole('heading', { name: /Pohon di /i }).first()).toBeVisible();

    // 3. Isolated error state (HTTP 429 rate limit) only affects weather panel; retry button available
    await page.route('**/api/v1/weather/latest**', async (route) => {
      await route.fulfill({
        status: 429,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          error_code: 'weather_rate_limited',
          message:
            'Batas permintaan layanan cuaca BMKG sementara tercapai (60 req/menit). Silakan coba lagi beberapa saat.',
        }),
      });
    });
    await page.route('**/api/v1/weather/forecast**', async (route) => {
      await route.fulfill({
        status: 429,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          error_code: 'weather_rate_limited',
          message:
            'Batas permintaan layanan cuaca BMKG sementara tercapai (60 req/menit). Silakan coba lagi beberapa saat.',
        }),
      });
    });

    await page.goto(`/gardens/${fx.gardens.gardenA.id}`);
    await expect(weatherSection.getByRole('alert')).toContainText(/layanan cuaca BMKG/i);
    await expect(weatherSection.getByRole('button', { name: 'Coba lagi' })).toBeVisible();
    // Garden summary & trees tab still work cleanly despite weather outage
    await expect(page.getByText(fx.gardens.gardenA.name).first()).toBeVisible();
    await page.getByRole('tab', { name: /^Pohon/i }).click();
    await expect(page.getByText(fx.trees.treeA1.name).first()).toBeVisible();

    await page.unroute('**/api/v1/weather/latest**');
    await page.unroute('**/api/v1/weather/forecast**');
  });

  test('BMKG-03: Super Admin mengelola Lokasi perwakilan Desa untuk peta secara terpisah dari kode wilayah BMKG', async ({
    page,
  }) => {
    const fx = loadFixtures();
    await loginViaApiToken(page, fx.users.admin.email, fx.password);

    await page.goto(`/villages/${fx.territory.villageEmpty.id}`);
    const locationPanel = page.locator('.location-panel').first();
    await expect(
      locationPanel.getByRole('heading', { name: 'Lokasi perwakilan Desa' }),
    ).toBeVisible();
    await expect(locationPanel.getByText('Belum diatur', { exact: true })).toBeVisible();
    await expect(locationPanel.getByText('Titik perwakilan Desa')).toBeVisible();
    await expect(locationPanel.getByText(fx.territory.villageEmpty.referenceCode)).toBeVisible();

    // Open modal and verify partial/invalid input validation
    await locationPanel.getByRole('button', { name: 'Atur koordinat' }).click();
    const modal = page.getByRole('dialog');
    await expect(
      modal.getByRole('heading', { name: /Atur Koordinat Perwakilan Desa/i }),
    ).toBeVisible();

    await modal.getByLabel(/Latitude/i).fill('-7.348697');
    await modal.getByRole('button', { name: 'Simpan koordinat' }).click();
    await expect(modal.getByText(/Longitude harus diisi bersama latitude/i)).toBeVisible();

    await modal.getByLabel(/Latitude/i).fill('95.5');
    await modal.getByLabel(/Longitude/i).fill('109.185279');
    await modal.getByRole('button', { name: 'Simpan koordinat' }).click();
    await expect(modal.getByText(/antara -90 sampai 90/i)).toBeVisible();

    // Save valid representative map coordinates
    await modal.getByLabel(/Latitude/i).fill('-7.348697');
    await modal.getByLabel(/Longitude/i).fill('109.185279');
    await modal.getByLabel(/Sumber \/ Metode Penetapan/i).fill('Kantor Desa E2E');
    await modal.getByRole('button', { name: 'Simpan koordinat' }).click();

    await expect(modal).toBeHidden({ timeout: 10_000 });
    await expect(locationPanel.getByText('Sudah diatur', { exact: true })).toBeVisible();
    await expect(locationPanel.getByText('-7.348697', { exact: true })).toBeVisible();
    await expect(locationPanel.getByText('109.185279', { exact: true })).toBeVisible();
    await expect(locationPanel.getByText('Kantor Desa E2E', { exact: true })).toBeVisible();

    await page.reload();
    await expect(locationPanel.getByText('Sudah diatur', { exact: true })).toBeVisible();
    await expect(locationPanel.getByText('-7.348697', { exact: true })).toBeVisible();

    // Delete map coordinates via confirmation dialog (clarifies BMKG weather uses village code)
    await locationPanel.getByRole('button', { name: 'Hapus koordinat' }).click();
    const deleteDialog = page.getByRole('dialog');
    await expect(
      deleteDialog.getByRole('heading', { name: /Hapus Koordinat Perwakilan Desa/i }),
    ).toBeVisible();
    await expect(deleteDialog).toContainText(/prakiraan cuaca BMKG tetap menggunakan kode wilayah Desa tingkat IV/i);
    await deleteDialog.getByRole('button', { name: 'Hapus koordinat' }).click();

    await expect(deleteDialog).toBeHidden({ timeout: 10_000 });
    await expect(locationPanel.getByText('Belum diatur', { exact: true })).toBeVisible();
  });
});
