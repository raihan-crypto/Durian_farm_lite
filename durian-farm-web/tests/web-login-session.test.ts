import assert from 'node:assert/strict';
import test from 'node:test';
import { createApiClient } from '../src/api/client';
import { createAuthSession } from '../src/auth/authSession';
import type { TokenStorage } from '../src/auth/tokenStorage';
import {
  USER_ACTIVITY_DOM_EVENTS,
  type WebSessionBroadcastEvent,
  type WebSessionSyncChannel,
} from '../src/auth/webSessionSync';
import type { ApiUser, LoginPayload, MePayload } from '../src/types/api';

function createMemoryStorage(initialToken: string | null = null): TokenStorage {
  let value = initialToken;
  return {
    get: () => value,
    set: (token: string) => {
      value = token;
    },
    clear: () => {
      value = null;
    },
  };
}

function createFakeSyncBus(): {
  createChannel: (senderId: string) => WebSessionSyncChannel;
  events: WebSessionBroadcastEvent[];
} {
  const events: WebSessionBroadcastEvent[] = [];
  const subscribers = new Map<string, Set<(ev: WebSessionBroadcastEvent) => void>>();

  return {
    events,
    createChannel(senderId: string): WebSessionSyncChannel {
      const localListeners = new Set<(ev: WebSessionBroadcastEvent) => void>();
      subscribers.set(senderId, localListeners);
      return {
        publish(partial) {
          const ev: WebSessionBroadcastEvent = {
            ...partial,
            senderId,
            sentAt: Date.now(),
          };
          events.push(ev);
          for (const [otherId, set] of subscribers.entries()) {
            if (otherId === senderId) continue;
            for (const fn of Array.from(set)) {
              fn(ev);
            }
          }
        },
        subscribe(listener) {
          localListeners.add(listener);
          return () => localListeners.delete(listener);
        },
        close() {
          localListeners.clear();
          subscribers.delete(senderId);
        },
      };
    },
  };
}

function jsonResponse(status: number, body: unknown, headers?: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...(headers ?? {}) },
  });
}

const petaniUser: ApiUser = {
  id: 'usr-petani-1',
  name: 'Petani Sesi',
  email: 'petani@durian.test',
  is_active: true,
};

test('passive mousemove is excluded from genuine user activity DOM events', () => {
  const events = Array.from(USER_ACTIVITY_DOM_EVENTS) as string[];
  assert.equal(events.includes('mousemove'), false);
  assert.equal(events.includes('keydown'), true);
  assert.equal(events.includes('pointerdown'), true);
  assert.equal(events.includes('touchstart'), true);
  assert.equal(events.includes('submit'), true);
});

test('idle timeout revokes active session, notifies sibling tab, and allows daily recovery before 23:59:59 WIB', async () => {
  let clockMs = Date.parse('2026-12-15T03:00:00.000Z'); // 10:00:00 WIB
  const idleIso = '2026-12-15T03:15:00.000Z'; // 10:15:00 WIB
  const dailyIso = '2026-12-15T16:59:59.000Z'; // 23:59:59 WIB
  let expireActiveCalled = 0;
  let recoverCalled = 0;

  const bus = createFakeSyncBus();
  const storageA = createMemoryStorage();
  const storageB = createMemoryStorage('token-tab-b');

  const fetchImpl: typeof fetch = async (input) => {
    const url = String(input);
    if (url.endsWith('/api/v1/auth/login')) {
      const data: LoginPayload = {
        token: 'token-tab-a',
        token_type: 'Bearer',
        expires_at: idleIso,
        session: {
          mode: 'web_daily',
          timezone: 'Asia/Jakarta',
          idle_timeout_seconds: 900,
          idle_expires_at: idleIso,
          daily_expires_at: dailyIso,
        },
        user: petaniUser,
        roles: ['petani'],
        permissions: ['dashboard.view'],
      };
      return jsonResponse(200, { success: true, message: 'Login berhasil', data });
    }
    if (url.endsWith('/api/v1/auth/me')) {
      const data: MePayload = {
        user: petaniUser,
        roles: ['petani'],
        permissions: ['dashboard.view'],
        is_farmer: true,
        session: {
          mode: 'web_daily',
          timezone: 'Asia/Jakarta',
          idle_timeout_seconds: 900,
          idle_expires_at: idleIso,
          daily_expires_at: dailyIso,
        },
      };
      return jsonResponse(200, { success: true, message: 'OK', data });
    }
    if (url.endsWith('/api/v1/auth/web-session/expire-active')) {
      expireActiveCalled += 1;
      return jsonResponse(200, { success: true, message: 'Expired' });
    }
    if (url.endsWith('/api/v1/auth/web-session/recover')) {
      recoverCalled += 1;
      const newIdleIso = new Date(clockMs + 15 * 60 * 1000).toISOString();
      const data: LoginPayload = {
        token: 'token-recovered-1',
        token_type: 'Bearer',
        expires_at: newIdleIso,
        session: {
          mode: 'web_daily',
          timezone: 'Asia/Jakarta',
          idle_timeout_seconds: 900,
          idle_expires_at: newIdleIso,
          daily_expires_at: dailyIso,
        },
        user: petaniUser,
        roles: ['petani'],
        permissions: ['dashboard.view'],
      };
      return jsonResponse(200, { success: true, message: 'Dipulihkan', data });
    }
    return jsonResponse(200, { success: true, message: 'OK' });
  };

  const clientA = createApiClient({ baseUrl: 'http://api.test', storage: storageA, fetchImpl });
  const clientB = createApiClient({ baseUrl: 'http://api.test', storage: storageB, fetchImpl });

  const sessionA = createAuthSession(clientA, storageA, {
    syncChannel: bus.createChannel('tab-a'),
    now: () => clockMs,
    enableAutoRecovery: true,
  });
  const sessionB = createAuthSession(clientB, storageB, {
    syncChannel: bus.createChannel('tab-b'),
    now: () => clockMs,
    enableAutoRecovery: true,
  });

  const stopA = sessionA.start();
  const stopB = sessionB.start();

  await sessionA.login('petani@durian.test', 'SecretPass123!');
  await sessionB.restoreSession();

  assert.equal(sessionA.getSnapshot().user?.email, 'petani@durian.test');
  assert.equal(sessionB.getSnapshot().user?.email, 'petani@durian.test');

  // Advance clock by 14 minutes -> warning appears
  clockMs = Date.parse('2026-12-15T03:14:00.000Z');
  sessionA.evaluateSessionClock();
  assert.equal(sessionA.getWebSessionState().warning?.kind, 'idle');

  // Advance clock past 15 minutes -> Tab A expires active session AND broadcasts to Tab B
  clockMs = Date.parse('2026-12-15T03:15:01.000Z');
  await sessionA.handleIdleTimeout();

  assert.equal(expireActiveCalled, 1);
  assert.equal(storageA.get(), null);
  assert.equal(sessionA.getSnapshot().user, null);
  assert.equal(sessionA.getWebSessionState().notice?.reason, 'idle_expired');
  assert.equal(sessionA.getWebSessionState().canRecoverDaily, true);

  // Sibling Tab B also immediately lost its active session
  assert.equal(storageB.get(), null);
  assert.equal(sessionB.getSnapshot().user, null);
  assert.equal(sessionB.getWebSessionState().notice?.reason, 'idle_expired');

  // Recover on Tab A without credentials -> both Tab A and Tab B restore cleanly!
  const recovered = await sessionA.recoverDailySession();
  assert.equal(recovered, true);
  assert.ok(recoverCalled >= 1);
  assert.equal(storageA.get(), 'token-recovered-1');
  assert.equal(sessionA.getSnapshot().user?.email, 'petani@durian.test');
  assert.equal(sessionA.getWebSessionState().dailyExpiresAt, dailyIso);

  stopA();
  stopB();
});

test('manual logout revokes daily session and synchronizes logout to sibling tabs', async () => {
  const bus = createFakeSyncBus();
  const storageA = createMemoryStorage('token-a');
  const storageB = createMemoryStorage('token-b');
  let loggedOutOnServer = false;

  const fetchImpl: typeof fetch = async (input) => {
    const url = String(input);
    if (url.endsWith('/api/v1/auth/me')) {
      return jsonResponse(200, {
        success: true,
        message: 'OK',
        data: {
          user: petaniUser,
          roles: ['petani'],
          permissions: ['dashboard.view'],
          is_farmer: true,
          session: {
            mode: 'web_daily',
            timezone: 'Asia/Jakarta',
            idle_timeout_seconds: 900,
            idle_expires_at: '2026-12-15T03:15:00.000Z',
            daily_expires_at: '2026-12-15T16:59:59.000Z',
          },
        },
      });
    }
    if (url.endsWith('/api/v1/auth/logout')) {
      loggedOutOnServer = true;
      return jsonResponse(200, { success: true, message: 'Logout berhasil' });
    }
    if (url.endsWith('/api/v1/auth/web-session/recover')) {
      return jsonResponse(401, {
        success: false,
        error_code: 'daily_recovery_unavailable',
        message: 'Sesi login harian sudah tidak berlaku.',
      });
    }
    return jsonResponse(200, { success: true, message: 'OK' });
  };

  const clientA = createApiClient({ baseUrl: 'http://api.test', storage: storageA, fetchImpl });
  const clientB = createApiClient({ baseUrl: 'http://api.test', storage: storageB, fetchImpl });

  const sessionA = createAuthSession(clientA, storageA, {
    syncChannel: bus.createChannel('tab-a'),
    enableAutoRecovery: true,
  });
  const sessionB = createAuthSession(clientB, storageB, {
    syncChannel: bus.createChannel('tab-b'),
    enableAutoRecovery: true,
  });

  const stopA = sessionA.start();
  const stopB = sessionB.start();

  await sessionA.restoreSession();
  await sessionB.restoreSession();
  assert.ok(sessionA.getSnapshot().user);
  assert.ok(sessionB.getSnapshot().user);

  // Manual logout in Tab A -> clears Tab A & Tab B and blocks recovery
  await sessionA.logout();
  assert.equal(loggedOutOnServer, true);
  assert.equal(storageA.get(), null);
  assert.equal(storageB.get(), null);
  assert.equal(sessionA.getSnapshot().user, null);
  assert.equal(sessionB.getSnapshot().user, null);
  assert.equal(sessionB.getWebSessionState().notice?.reason, 'manual_logout');
  assert.equal(sessionB.getWebSessionState().canRecoverDaily, false);

  const recoveredAfterLogout = await sessionB.recoverDailySession();
  assert.equal(recoveredAfterLogout, false);

  stopA();
  stopB();
});

test('daily expiry and deactivated accounts strictly forbid daily recovery', async () => {
  const storage = createMemoryStorage();
  let mode: 'daily_expired' | 'inactive' = 'daily_expired';

  const client = createApiClient({
    baseUrl: 'http://api.test',
    storage,
    fetchImpl: async () => {
      if (mode === 'daily_expired') {
        return jsonResponse(401, {
          success: false,
          error_code: 'session_daily_expired',
          message: 'Batas sesi login harian (23.59 WIB) telah berakhir.',
        });
      }
      return jsonResponse(403, {
        success: false,
        error_code: 'account_inactive',
        message: 'Akun Anda dinonaktifkan.',
      });
    },
  });

  const session = createAuthSession(client, storage, { enableAutoRecovery: true });
  const stop = session.start();

  const okExpired = await session.recoverDailySession();
  assert.equal(okExpired, false);
  assert.equal(session.getWebSessionState().notice?.reason, 'daily_expired');
  assert.equal(session.getWebSessionState().canRecoverDaily, false);

  mode = 'inactive';
  const okInactive = await session.recoverDailySession();
  assert.equal(okInactive, false);
  assert.equal(session.getWebSessionState().notice?.reason, 'account_inactive');
  assert.equal(session.getWebSessionState().canRecoverDaily, false);

  stop();
});

test('background requests set X-Background-Request header so server does not extend idle timeout', async () => {
  const storage = createMemoryStorage('active-token');
  let capturedHeader: string | null = null;

  const client = createApiClient({
    baseUrl: 'http://api.test',
    storage,
    fetchImpl: async (_input, init) => {
      const headers = new Headers(init?.headers);
      capturedHeader = headers.get('X-Background-Request');
      return jsonResponse(200, { success: true, message: 'OK', data: {} });
    },
  });

  await client.dashboardSummary({ background: true });
  assert.equal(capturedHeader, '1');

  await client.dashboardSummary();
  assert.equal(capturedHeader, null);
});
