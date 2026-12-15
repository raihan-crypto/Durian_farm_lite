# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: durian-farm-web/e2e/cross-cutting-errors-and-a11y.spec.ts >> D. Navigasi, Error API, Responsivitas Viewport & Aksesibilitas (UI & ERR / WEB-CROSS) >> WEB-CROSS-04: responsivitas viewport ponsel (390x844) tanpa overflow horizontal & kontrol dapat dijangkau
- Location: durian-farm-web/e2e/cross-cutting-errors-and-a11y.spec.ts:128:3

# Error details

```
Error: page.goto: Protocol error (Page.navigate): Cannot navigate to invalid URL
Call log:
  - navigating to "/", waiting until "load"

```

# Test source

```ts
  35  |     page,
  36  |   }) => {
  37  |     const fx = loadFixtures();
  38  |     await loginViaApiToken(page, fx.users.petaniA.email, fx.password);
  39  | 
  40  |     // 1. Empty state (ERR-04) on /gardens when API returns empty array
  41  |     await page.route('**/api/v1/gardens**', async (route) => {
  42  |       if (route.request().method() === 'GET') {
  43  |         await route.fulfill({
  44  |           status: 200,
  45  |           contentType: 'application/json',
  46  |           body: JSON.stringify({
  47  |             success: true,
  48  |             message: 'OK',
  49  |             data: [],
  50  |             meta: { current_page: 1, last_page: 1, per_page: 15, total: 0 },
  51  |           }),
  52  |         });
  53  |         return;
  54  |       }
  55  |       await route.continue();
  56  |     });
  57  |     await page.goto('/gardens');
  58  |     await expect(page.getByText(/Belum ada|Daftarkan kebun/i).first()).toBeVisible();
  59  |     await page.unroute('**/api/v1/gardens**');
  60  | 
  61  |     // 2. 422 Validation error (ERR-01) preserves input inside Add Garden modal
  62  |     await page.goto('/gardens');
  63  |     await expect(page.getByText(fx.gardens.gardenA.name).first()).toBeVisible();
  64  |     await page.route('**/api/v1/gardens', async (route) => {
  65  |       if (route.request().method() === 'POST') {
  66  |         await route.fulfill({
  67  |           status: 422,
  68  |           contentType: 'application/json',
  69  |           body: JSON.stringify({
  70  |             success: false,
  71  |             message: 'Nama kebun sudah dipakai di blok yang sama.',
  72  |             errors: { name: ['Nama kebun sudah dipakai di blok yang sama.'] },
  73  |           }),
  74  |         });
  75  |         return;
  76  |       }
  77  |       await route.continue();
  78  |     });
  79  | 
  80  |     await page.getByRole('button', { name: /Tambah Kebun|Daftarkan kebun/i }).first().click();
  81  |     const modal = page.getByRole('dialog');
  82  |     await modal.getByLabel(/Nama Kebun/i).fill('Kebun Uji 422');
  83  |     await modal.getByRole('button', { name: 'Buat kebun' }).click();
  84  |     await expect(modal.getByRole('alert')).toContainText(/sudah dipakai/i);
  85  |     await expect(modal.getByLabel(/Nama Kebun/i)).toHaveValue('Kebun Uji 422');
  86  |     // Keyboard Escape closes modal cleanly (WEB-CROSS-03)
  87  |     await page.keyboard.press('Escape');
  88  |     await expect(modal).toBeHidden();
  89  |     await page.unroute('**/api/v1/gardens');
  90  | 
  91  |     // 3. 500 error + Retry recovers cleanly (ERR-02 & ERR-04)
  92  |     let shouldFailTrees = true;
  93  |     await page.route('**/api/v1/trees**', async (route) => {
  94  |       if (route.request().method() === 'GET' && shouldFailTrees) {
  95  |         await route.fulfill({
  96  |           status: 500,
  97  |           contentType: 'application/json',
  98  |           body: JSON.stringify({ success: false, message: 'Server gangguan sementara' }),
  99  |         });
  100 |         return;
  101 |       }
  102 |       await route.continue();
  103 |     });
  104 | 
  105 |     await page.goto('/trees');
  106 |     await expect(page.getByRole('alert').first()).toBeVisible({ timeout: 10_000 });
  107 |     shouldFailTrees = false;
  108 |     const retryBtn = page.getByRole('button', { name: /Coba lagi|Muat ulang/i }).first();
  109 |     if ((await retryBtn.count()) > 0) {
  110 |       await retryBtn.click();
  111 |       await expect(page.getByText(fx.trees.treeA1.name).first()).toBeVisible({ timeout: 10_000 });
  112 |     }
  113 |     await page.unroute('**/api/v1/trees**');
  114 | 
  115 |     // 4. 401 Unauthorized clears session and redirects to /login (ERR-03)
  116 |     await page.route('**/api/v1/dashboard/summary**', async (route) => {
  117 |       await route.fulfill({
  118 |         status: 401,
  119 |         contentType: 'application/json',
  120 |         body: JSON.stringify({ success: false, message: 'Unauthenticated.' }),
  121 |       });
  122 |     });
  123 |     await page.goto('/dashboard');
  124 |     await expect(page).toHaveURL(/\/login$/, { timeout: 15_000 });
  125 |     await page.unroute('**/api/v1/dashboard/summary**');
  126 |   });
  127 | 
  128 |   test('WEB-CROSS-04: responsivitas viewport ponsel (390x844) tanpa overflow horizontal & kontrol dapat dijangkau', async ({
  129 |     page,
  130 |   }) => {
  131 |     const fx = loadFixtures();
  132 |     await page.setViewportSize({ width: 390, height: 844 });
  133 | 
  134 |     // Landing page on mobile viewport
> 135 |     await page.goto('/');
      |                ^ Error: page.goto: Protocol error (Page.navigate): Cannot navigate to invalid URL
  136 |     await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  137 |     const landingOverflow = await page.evaluate(
  138 |       () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  139 |     );
  140 |     expect(landingOverflow, 'Landing page should not overflow horizontally on 390px viewport').toBeLessThanOrEqual(
  141 |       2,
  142 |     );
  143 | 
  144 |     // Login page on mobile viewport
  145 |     await page.goto('/login');
  146 |     await expect(page.getByRole('button', { name: 'Masuk', exact: true })).toBeVisible();
  147 |     await expectNoSeriousAxeViolations(page, 'Login Page Mobile');
  148 | 
  149 |     // Petani Dashboard & Gardens on mobile viewport
  150 |     await loginViaApiToken(page, fx.users.petaniA.email, fx.password);
  151 |     await page.goto('/dashboard');
  152 |     await expect(page.getByRole('heading', { level: 1, name: /Dashboard Petani/i })).toBeVisible();
  153 |     const dashOverflow = await page.evaluate(
  154 |       () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  155 |     );
  156 |     expect(dashOverflow, 'Petani Dashboard should not overflow horizontally on 390px viewport').toBeLessThanOrEqual(
  157 |       2,
  158 |     );
  159 | 
  160 |     await page.goto('/gardens');
  161 |     await expect(page.getByText(fx.gardens.gardenA.name).first()).toBeVisible();
  162 |     await page.getByRole('button', { name: /Tambah Kebun|Daftarkan kebun/i }).first().click();
  163 |     const modal = page.getByRole('dialog');
  164 |     await expect(modal).toBeVisible();
  165 |     await expect(modal.getByRole('button', { name: 'Buat kebun' })).toBeVisible();
  166 |     await page.keyboard.press('Escape');
  167 |     await expect(modal).toBeHidden();
  168 |   });
  169 | });
  170 | 
```