import assert from 'node:assert/strict';
import test from 'node:test';
import { ApiError, createApiClient, extractPublicTreeToken } from '../src/api/client';
import { isSuperAdminOnlyRoute, parseRoute, resolveEffectiveRoute, routeToPath } from '../src/router';
import { normalizeDashboardSummary } from '../src/types/api';

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

test('extractPublicTreeToken accepts raw 40-char tokens and full /t/{token} URLs', () => {
  const token = 'QSbd89l5nnkXUqSMYOKYvlSCNQfteAhilCGuG45Z';
  assert.equal(extractPublicTreeToken(token), token);
  assert.equal(extractPublicTreeToken(`  ${token}  `), token);
  assert.equal(extractPublicTreeToken(`http://127.0.0.1:8000/t/${token}`), token);
  assert.equal(extractPublicTreeToken(`https://durian.example/t/${token}?ref=qr`), token);
  assert.equal(extractPublicTreeToken(''), '');
});

test('publicTree calls GET /api/v1/public/trees/{token} without Authorization header', async () => {
  const calls: Array<{ url: string; method: string; auth: string | null }> = [];

  const client = createApiClient({
    baseUrl: 'http://api.test',
    storage: {
      get: () => 'secret-token-should-not-be-sent',
      set: () => {},
      clear: () => {},
    },
    fetchImpl: async (input, init) => {
      const headers = new Headers(init?.headers);
      calls.push({
        url: String(input),
        method: init?.method ?? 'GET',
        auth: headers.get('Authorization'),
      });
      return jsonResponse(200, {
        success: true,
        message: 'Informasi publik pohon berhasil dimuat',
        data: {
          tree_code: 'MK-001',
          tree_name: 'Pohon Musang King Inti 1',
          status: 'Aktif',
        },
      });
    },
  });

  const payload = await client.publicTree('http://127.0.0.1:8000/t/QSbd89l5nnkXUqSMYOKYvlSCNQfteAhilCGuG45Z');
  assert.equal(payload.tree_code, 'MK-001');
  assert.deepEqual(calls, [
    {
      url: 'http://api.test/api/v1/public/trees/QSbd89l5nnkXUqSMYOKYvlSCNQfteAhilCGuG45Z',
      method: 'GET',
      auth: null,
    },
  ]);
});

test('publicTree propagates 404 ApiError for invalid token', async () => {
  const client = createApiClient({
    baseUrl: 'http://api.test',
    fetchImpl: async () =>
      jsonResponse(404, {
        success: false,
        message: 'Informasi pohon tidak ditemukan atau QR Code tidak aktif',
      }),
  });

  await assert.rejects(
    () => client.publicTree('invalid-token'),
    (err: unknown) => err instanceof ApiError && err.status === 404,
  );
});

test('dashboardSummary supports ?fresh=1 and normalizes actual backend contract', async () => {
  let requestedUrl = '';
  const client = createApiClient({
    baseUrl: 'http://api.test',
    storage: {
      get: () => 'valid-token',
      set: () => {},
      clear: () => {},
    },
    fetchImpl: async (input) => {
      requestedUrl = String(input);
      return jsonResponse(200, {
        success: true,
        message: 'Ringkasan dashboard berhasil dimuat',
        data: {
          territory: {
            villages_count: 5,
            blocks_count: 4,
            gardens_count: 3,
            trees_count: 9,
          },
          trees_by_status: { active: 7, monitoring: 2 },
          trees_by_variety: [
            { variety: 'Bawor', total: 4 },
            { variety: 'Musang King', total: 3 },
          ],
          activities_last_30_days: {
            measurements: 1,
            fertilizations: 2,
            sprayings: 0,
            flowerings: 1,
            fruit_developments: 0,
          },
          harvest_totals: {
            total_records: 3,
            total_fruits: 45,
            total_weight_kg: 112.5,
          },
        },
      });
    },
  });

  const raw = await client.dashboardSummary({ fresh: true });
  assert.equal(requestedUrl, 'http://api.test/api/v1/dashboard/summary?fresh=1');

  const normalized = normalizeDashboardSummary(raw);
  assert.deepEqual(normalized.territory, {
    villages: 5,
    blocks: 4,
    gardens: 3,
    trees: 9,
    treesMissingPlantingData: 0,
  });
  assert.deepEqual(normalized.treesByStatus, [
    { status: 'active', total: 7 },
    { status: 'monitoring', total: 2 },
  ]);
  assert.equal(normalized.treesByVariety[0]?.variety, 'Bawor');
  assert.equal(normalized.activitiesLast30Days.fertilizations, 2);
  assert.deepEqual(normalized.harvestTotals, {
    totalRecords: 3,
    totalFruits: 45,
    totalWeightKg: 112.5,
  });
});

test('router parses landing, login, register, dashboard, territory, and public tree paths with auth guards', () => {
  assert.deepEqual(parseRoute('/'), { page: 'landing', qrToken: null });
  assert.deepEqual(parseRoute('/login'), { page: 'login' });
  assert.deepEqual(parseRoute('/register'), { page: 'register' });
  assert.deepEqual(parseRoute('/dashboard'), { page: 'dashboard' });
  assert.deepEqual(parseRoute('/villages'), { page: 'villages' });
  assert.deepEqual(parseRoute('/villages/village-42'), {
    page: 'villageDetail',
    villageId: 'village-42',
  });
  assert.deepEqual(parseRoute('/blocks'), { page: 'blocks' });
  assert.deepEqual(parseRoute('/blocks/block-77'), {
    page: 'blockDetail',
    blockId: 'block-77',
  });
  assert.deepEqual(parseRoute('/gardens'), { page: 'gardens' });
  assert.deepEqual(parseRoute('/gardens/garden-123'), {
    page: 'gardenDetail',
    gardenId: 'garden-123',
  });
  assert.deepEqual(parseRoute('/trees'), { page: 'trees' });
  assert.deepEqual(parseRoute('/tree-measurements'), { page: 'treeMeasurements' });
  assert.deepEqual(parseRoute('/trees/tree-9'), { page: 'treeDetail', treeId: 'tree-9' });
  assert.deepEqual(parseRoute('/qr-codes'), { page: 'qrCodes' });
  assert.deepEqual(parseRoute('/varieties'), { page: 'varieties' });
  assert.deepEqual(parseRoute('/products'), { page: 'products' });
  assert.deepEqual(parseRoute('/activities'), { page: 'activities' });
  assert.deepEqual(parseRoute('/activities/fertilization'), { page: 'activityFertilization' });
  assert.deepEqual(parseRoute('/activities/spraying'), { page: 'activitySpraying' });
  assert.deepEqual(parseRoute('/activities/flowering-fruit'), { page: 'activityFloweringFruit' });
  assert.deepEqual(parseRoute('/harvest'), { page: 'harvest' });
  assert.deepEqual(parseRoute('/harvest/seasons'), { page: 'harvestSeasons' });
  assert.deepEqual(parseRoute('/harvest/sessions'), { page: 'harvestSessions' });
  assert.deepEqual(parseRoute('/actors'), { page: 'actors' });
  assert.deepEqual(parseRoute('/tenaga-kerja'), { page: 'legacyWorkers' });
  assert.deepEqual(parseRoute('/admin'), { page: 'admin' });
  assert.deepEqual(parseRoute('/admin/roles'), { page: 'adminRoles' });
  assert.deepEqual(parseRoute('/admin/audit'), { page: 'adminAudit' });
  assert.deepEqual(parseRoute('/admin/sync'), { page: 'adminSync' });
  assert.deepEqual(parseRoute('/admin/trash'), { page: 'adminTrash' });
  assert.deepEqual(parseRoute('/monitoring'), { page: 'monitoring' });
  assert.deepEqual(parseRoute('/t/ABC123'), { page: 'landing', qrToken: 'ABC123' });
  assert.deepEqual(parseRoute('/', '?token=XYZ999'), { page: 'landing', qrToken: 'XYZ999' });

  // Unauthenticated access to protected routes redirects to /login
  assert.deepEqual(resolveEffectiveRoute({ page: 'dashboard' }, false), { page: 'login' });
  assert.deepEqual(resolveEffectiveRoute({ page: 'villages' }, false), { page: 'login' });
  assert.deepEqual(resolveEffectiveRoute({ page: 'villageDetail', villageId: 'v-1' }, false), {
    page: 'login',
  });
  assert.deepEqual(resolveEffectiveRoute({ page: 'villageDetail', villageId: 'v-1' }, true), {
    page: 'villageDetail',
    villageId: 'v-1',
  });
  assert.deepEqual(resolveEffectiveRoute({ page: 'blocks' }, false), { page: 'login' });
  assert.deepEqual(resolveEffectiveRoute({ page: 'blockDetail', blockId: 'b-1' }, false), {
    page: 'login',
  });
  assert.deepEqual(resolveEffectiveRoute({ page: 'blockDetail', blockId: 'b-1' }, true), {
    page: 'blockDetail',
    blockId: 'b-1',
  });
  assert.deepEqual(resolveEffectiveRoute({ page: 'gardens' }, false), { page: 'login' });
  assert.deepEqual(resolveEffectiveRoute({ page: 'gardenDetail', gardenId: 'g-1' }, false), {
    page: 'login',
  });
  assert.deepEqual(resolveEffectiveRoute({ page: 'gardenDetail', gardenId: 'g-1' }, true), {
    page: 'gardenDetail',
    gardenId: 'g-1',
  });
  // Authenticated access to /login or /register redirects to /dashboard
  assert.deepEqual(resolveEffectiveRoute({ page: 'login' }, true), { page: 'dashboard' });
  assert.deepEqual(resolveEffectiveRoute({ page: 'register' }, true), { page: 'dashboard' });
  // Landing page stays accessible whether guest or authenticated
  assert.deepEqual(resolveEffectiveRoute({ page: 'landing', qrToken: null }, false), {
    page: 'landing',
    qrToken: null,
  });
  assert.deepEqual(resolveEffectiveRoute({ page: 'landing', qrToken: null }, true), {
    page: 'landing',
    qrToken: null,
  });

  assert.equal(routeToPath({ page: 'landing', qrToken: null }), '/');
  assert.equal(routeToPath({ page: 'landing', qrToken: 'ABC123' }), '/t/ABC123');
  assert.equal(routeToPath({ page: 'login' }), '/login');
  assert.equal(routeToPath({ page: 'register' }), '/register');
  assert.equal(routeToPath({ page: 'dashboard' }), '/dashboard');
  assert.equal(routeToPath({ page: 'villages' }), '/villages');
  assert.equal(routeToPath({ page: 'villageDetail', villageId: 'v-99' }), '/villages/v-99');
  assert.equal(routeToPath({ page: 'blocks' }), '/blocks');
  assert.equal(routeToPath({ page: 'blockDetail', blockId: 'b-88' }), '/blocks/b-88');
  assert.equal(routeToPath({ page: 'gardens' }), '/gardens');
  assert.equal(routeToPath({ page: 'gardenDetail', gardenId: 'garden-123' }), '/gardens/garden-123');
  assert.equal(routeToPath({ page: 'qrCodes' }), '/qr-codes');
  assert.equal(routeToPath({ page: 'products' }), '/products');
  assert.equal(routeToPath({ page: 'treeMeasurements' }), '/tree-measurements');
  assert.equal(routeToPath({ page: 'activityFertilization' }), '/activities/fertilization');
  assert.equal(routeToPath({ page: 'activitySpraying' }), '/activities/spraying');
  assert.equal(routeToPath({ page: 'activityFloweringFruit' }), '/activities/flowering-fruit');
  assert.equal(routeToPath({ page: 'harvestSeasons' }), '/harvest/seasons');
  assert.equal(routeToPath({ page: 'harvestSessions' }), '/harvest/sessions');
  assert.equal(routeToPath({ page: 'adminRoles' }), '/admin/roles');
  assert.equal(routeToPath({ page: 'adminAudit' }), '/admin/audit');
  assert.equal(routeToPath({ page: 'adminSync' }), '/admin/sync');
  assert.equal(routeToPath({ page: 'adminTrash' }), '/admin/trash');
  assert.equal(routeToPath({ page: 'legacyWorkers' }), '/actors');
  assert.deepEqual(resolveEffectiveRoute({ page: 'legacyWorkers' }, true), { page: 'actors' });
  assert.deepEqual(resolveEffectiveRoute({ page: 'legacyWorkers' }, false), { page: 'login' });
});

test('treeQrCode supports single-request includeSvg query and batchTreeQrCodes supports lifecycle modes', async () => {
  const seenCalls: Array<{ url: string; method: string; body: string | null }> = [];
  const client = createApiClient({
    baseUrl: 'http://api.test',
    storage: {
      get: () => 'qr-auth-token',
      set: () => {},
      clear: () => {},
    },
    fetchImpl: async (input, init) => {
      seenCalls.push({
        url: String(input),
        method: init?.method ?? 'GET',
        body: init?.body ? String(init.body) : null,
      });
      return new Response(
        JSON.stringify({
          success: true,
          message: 'OK',
          data: {
            id: 'qr-1',
            tree_id: 'tree-1',
            public_token: 'A'.repeat(40),
            is_active: true,
            svg: '<svg></svg>',
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    },
  });

  const qr = await client.treeQrCode('tree-1', { includeSvg: true, size: 320 });
  assert.equal(seenCalls[0]?.url, 'http://api.test/api/v1/trees/tree-1/qr-code?include_svg=1&size=320');
  assert.equal(qr.svg, '<svg></svg>');

  await client.batchTreeQrCodes({ mode: 'activate', tree_ids: ['tree-1'] });
  assert.equal(seenCalls[1]?.url, 'http://api.test/api/v1/trees/qr-codes/batch');
  assert.deepEqual(JSON.parse(seenCalls[1]?.body ?? '{}'), {
    mode: 'activate',
    tree_ids: ['tree-1'],
  });
});

test('fetchTreeQrImageBlob sends Authorization header and returns Blob', async () => {
  let seenAuth: string | null = null;
  let seenUrl = '';
  const client = createApiClient({
    baseUrl: 'http://api.test',
    storage: {
      get: () => 'qr-auth-token',
      set: () => {},
      clear: () => {},
    },
    fetchImpl: async (input, init) => {
      seenUrl = String(input);
      seenAuth = new Headers(init?.headers).get('Authorization');
      return new Response('<svg xmlns="http://www.w3.org/2000/svg"></svg>', {
        status: 200,
        headers: { 'Content-Type': 'image/svg+xml' },
      });
    },
  });

  const blob = await client.fetchTreeQrImageBlob('tree-abc', { format: 'svg', size: 320 });
  assert.equal(seenUrl, 'http://api.test/api/v1/trees/tree-abc/qr-code/image?format=svg&size=320');
  assert.equal(seenAuth, 'Bearer qr-auth-token');
  assert.equal(await blob.text(), '<svg xmlns="http://www.w3.org/2000/svg"></svg>');
});

test('normalizeDashboardSummary handles non-array varieties and array statuses safely without throwing', () => {
  const normalized = normalizeDashboardSummary({
    territory: { villages_count: 2, blocks_count: 3, gardens_count: 4, trees_count: 10 },
    trees_by_status: [],
    trees_by_variety: { a: { variety: 'Bawor', total: 5 } },
  });
  assert.equal(normalized.territory.villages, 2);
  assert.deepEqual(normalized.treesByStatus, []);
  assert.deepEqual(normalized.treesByVariety, [{ variety: 'Bawor', total: 5 }]);
  assert.equal(normalized.hasTerritoryData, true);
  assert.equal(normalized.hasActorsData, false);
  assert.equal(normalized.hasHarvestData, false);

  const withActors = normalizeDashboardSummary({
    actors: { owners_count: 3, farmers_count: 8 },
    harvest_totals: { total_records: 2, total_fruits: 20, total_weight_kg: 44.5 },
  });
  assert.equal(withActors.hasActorsData, true);
  assert.equal(withActors.actors.owners, 3);
  assert.equal(withActors.actors.farmers, 8);
  assert.equal(withActors.hasHarvestData, true);
});

test('isSuperAdminOnlyRoute separates Super Admin master/admin routes from Petani operational routes', () => {
  assert.equal(isSuperAdminOnlyRoute(parseRoute('/villages')), true);
  assert.equal(isSuperAdminOnlyRoute(parseRoute('/villages/v-1')), true);
  assert.equal(isSuperAdminOnlyRoute(parseRoute('/blocks')), true);
  assert.equal(isSuperAdminOnlyRoute(parseRoute('/blocks/b-1')), true);
  assert.equal(isSuperAdminOnlyRoute(parseRoute('/actors')), true);
  assert.equal(isSuperAdminOnlyRoute(parseRoute('/varieties')), true);
  assert.equal(isSuperAdminOnlyRoute(parseRoute('/qr-codes')), true);
  assert.equal(isSuperAdminOnlyRoute(parseRoute('/admin/roles')), true);
  assert.equal(isSuperAdminOnlyRoute(parseRoute('/admin/trash')), true);

  assert.equal(isSuperAdminOnlyRoute(parseRoute('/dashboard')), false);
  assert.equal(isSuperAdminOnlyRoute(parseRoute('/gardens')), false);
  assert.equal(isSuperAdminOnlyRoute(parseRoute('/gardens/g-1')), false);
  assert.equal(isSuperAdminOnlyRoute(parseRoute('/trees')), false);
  assert.equal(isSuperAdminOnlyRoute(parseRoute('/tree-measurements')), false);
  assert.equal(isSuperAdminOnlyRoute(parseRoute('/trees/t-1')), false);
  assert.equal(isSuperAdminOnlyRoute(parseRoute('/products')), false);
  assert.equal(isSuperAdminOnlyRoute(parseRoute('/activities/fertilization')), false);
  assert.equal(isSuperAdminOnlyRoute(parseRoute('/harvest/sessions')), false);
});
