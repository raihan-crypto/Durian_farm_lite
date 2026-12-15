# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: durian-farm-web/e2e/cross-cutting-errors-and-a11y.spec.ts >> D. Navigasi, Error API, Responsivitas Viewport & Aksesibilitas (UI & ERR / WEB-CROSS) >> WEB-CROSS-02 (ERR-01..ERR-04): validasi 422, empty state, error 500 + retry, dan sesi 401
- Location: durian-farm-web/e2e/cross-cutting-errors-and-a11y.spec.ts:34:3

# Error details

```
Error: apiRequestContext.post: connect ECONNREFUSED 127.0.0.1:8011
Call log:
  - → POST http://127.0.0.1:8011/api/v1/auth/login
    - user-agent: Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/160.0.8195.19 Safari/537.36
    - accept: application/json
    - accept-encoding: gzip,deflate,br
    - content-type: application/json
    - content-length: 69

```

# Test source

```ts
  1   | import AxeBuilder from '@axe-core/playwright';
  2   | import { expect, type Page } from '@playwright/test';
  3   | import { readFileSync } from 'node:fs';
  4   | import { E2E_API_URL, E2E_FIXTURES_PATH } from './e2e-env.mjs';
  5   | 
  6   | export interface E2eFixtures {
  7   |   password: string;
  8   |   users: {
  9   |     admin: { id: string; name: string; email: string };
  10  |     petaniA: { id: string; ownerId: string; name: string; email: string };
  11  |     petaniB: { id: string; ownerId: string; name: string; email: string };
  12  |   };
  13  |   territory: {
  14  |     provinceName: string;
  15  |     regencyName: string;
  16  |     districtName: string;
  17  |     villageA: { id: string; name: string; referenceCode: string };
  18  |     villageEmpty: { id: string; name: string; referenceCode: string };
  19  |     blockA: { id: string; name: string };
  20  |     blockPending: { id: string; name: string };
  21  |     blockEmpty: { id: string; name: string };
  22  |   };
  23  |   varieties: {
  24  |     mk: { id: string; name: string; code: string };
  25  |     bw: { id: string; name: string; code: string };
  26  |     inactive: { id: string; name: string; code: string };
  27  |   };
  28  |   products: {
  29  |     catPupuk: { id: string; name: string };
  30  |     catPestisida: { id: string; name: string };
  31  |     catEmpty: { id: string; name: string };
  32  |     npk: { id: string; name: string };
  33  |     inactive: { id: string; name: string };
  34  |     fungisida: { id: string; name: string };
  35  |   };
  36  |   gardens: {
  37  |     gardenA: { id: string; name: string; areaM2: number };
  38  |     gardenBDraft: { id: string; name: string };
  39  |     gardenCEmpty: { id: string; name: string };
  40  |     gardenSecretB: { id: string; name: string };
  41  |   };
  42  |   trees: {
  43  |     treeA1: { id: string; name: string; code: string; qrToken: string };
  44  |     treeA2: { id: string; name: string; code: string };
  45  |     treeA3Empty: { id: string; name: string; code: string };
  46  |     treeSecretB1: { id: string; name: string; code: string; qrToken: string };
  47  |   };
  48  |   harvest: {
  49  |     seasonA: { id: string; name: string };
  50  |     sessionA: { id: string; name: string };
  51  |     recordA1: { id: string; fruitCount: number; totalWeightKg: number };
  52  |     saleA1: { id: string; referenceNo: string; totalGrossIdr: number };
  53  |   };
  54  |   activities: {
  55  |     fertId: string;
  56  |     wateringId: string;
  57  |     measurementId: string;
  58  |   };
  59  | }
  60  | 
  61  | let cachedFixtures: E2eFixtures | null = null;
  62  | 
  63  | export function loadFixtures(): E2eFixtures {
  64  |   if (!cachedFixtures) {
  65  |     cachedFixtures = JSON.parse(readFileSync(E2E_FIXTURES_PATH, 'utf8')) as E2eFixtures;
  66  |   }
  67  |   return cachedFixtures;
  68  | }
  69  | 
  70  | export function uniqueRunId(prefix = 'e2e'): string {
  71  |   const rand = Math.random().toString(36).slice(2, 7);
  72  |   return `${prefix}-${Date.now().toString(36)}-${rand}`;
  73  | }
  74  | 
  75  | export async function loginViaUi(page: Page, email: string, password: string): Promise<void> {
  76  |   await page.goto('/login');
  77  |   await page.getByLabel(/Email/i).fill(email);
  78  |   await page.locator('input[name="password"]').fill(password);
  79  |   await page.getByRole('button', { name: 'Masuk', exact: true }).click();
  80  |   await expect(page).toHaveURL(/\/dashboard$/, { timeout: 15_000 });
  81  | }
  82  | 
  83  | export async function logoutViaUi(page: Page): Promise<void> {
  84  |   await page.getByRole('button', { name: 'Keluar dari akun' }).first().click();
  85  |   await page.getByRole('button', { name: 'Keluar', exact: true }).click();
  86  |   await expect(page).toHaveURL(/\/(login)?$/, { timeout: 15_000 });
  87  | }
  88  | 
  89  | export async function loginViaApiToken(page: Page, email: string, password: string): Promise<string> {
> 90  |   const response = await page.request.post(`${E2E_API_URL}/api/v1/auth/login`, {
      |                                       ^ Error: apiRequestContext.post: connect ECONNREFUSED 127.0.0.1:8011
  91  |     data: { email, password },
  92  |     headers: { Accept: 'application/json' },
  93  |   });
  94  |   expect(response.ok(), `API login failed for ${email}: ${response.status()}`).toBeTruthy();
  95  |   const body = (await response.json()) as { data?: { token?: string } };
  96  |   const token = body.data?.token;
  97  |   if (!token) {
  98  |     throw new Error(`Missing token from /api/v1/auth/login for ${email}`);
  99  |   }
  100 | 
  101 |   await page.goto('/');
  102 |   await page.evaluate((t) => {
  103 |     window.sessionStorage.setItem('durian_web_sanctum_token', t);
  104 |   }, token);
  105 |   return token;
  106 | }
  107 | 
  108 | export async function expectNoSeriousAxeViolations(page: Page, contextLabel: string): Promise<void> {
  109 |   const scan = await new AxeBuilder({ page }).analyze();
  110 |   const seriousOrCritical = scan.violations.filter(
  111 |     (v) => v.impact === 'critical' || v.impact === 'serious',
  112 |   );
  113 |   expect(
  114 |     seriousOrCritical,
  115 |     `Axe serious/critical violations on ${contextLabel}:\n${JSON.stringify(
  116 |       seriousOrCritical.map((v) => ({
  117 |         id: v.id,
  118 |         impact: v.impact,
  119 |         help: v.help,
  120 |         targets: v.nodes.map((n) => n.target),
  121 |       })),
  122 |       null,
  123 |       2,
  124 |     )}`,
  125 |   ).toEqual([]);
  126 | }
  127 | 
```