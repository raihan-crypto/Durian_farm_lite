import { ApiError, type ApiClient, type UnauthorizedEvent } from '../api/client';
import type { TokenStorage } from './tokenStorage';
import {
  createWebSessionSyncChannel,
  type WebSessionBroadcastEvent,
  type WebSessionSyncChannel,
} from './webSessionSync';
import type { ApiUser, RegisterRequestPayload, WebSessionInfo } from '../types/api';

export interface AuthSnapshot {
  user: ApiUser | null;
  roles: string[];
  permissions: string[];
  loading: boolean;
}

export type WebSessionNoticeReason =
  | 'idle_expired'
  | 'daily_expired'
  | 'manual_logout'
  | 'account_inactive'
  | 'recovery_failed';

export interface WebSessionNotice {
  reason: WebSessionNoticeReason;
  message: string;
}

export interface WebSessionWarning {
  kind: 'idle' | 'daily';
  remainingSeconds: number;
}

export interface WebSessionUiState {
  idleExpiresAt: string | null;
  dailyExpiresAt: string | null;
  notice: WebSessionNotice | null;
  canRecoverDaily: boolean;
  recovering: boolean;
  warning: WebSessionWarning | null;
  returnPath: string | null;
}

export type AuthSnapshotListener = (snapshot: AuthSnapshot) => void;
export type WebSessionUiListener = (state: WebSessionUiState) => void;

export interface CreateAuthSessionOptions {
  syncChannel?: WebSessionSyncChannel | null;
  now?: () => number;
  activityTouchThrottleMs?: number;
  warningThresholdSeconds?: number;
  enableAutoRecovery?: boolean;
}

export interface AuthSession {
  getSnapshot(): AuthSnapshot;
  subscribe(listener: AuthSnapshotListener): () => void;
  getWebSessionState(): WebSessionUiState;
  subscribeWebSession(listener: WebSessionUiListener): () => void;
  start(): () => void;
  restoreSession(): Promise<void>;
  login(email: string, password: string): Promise<void>;
  register(payload: RegisterRequestPayload): Promise<void>;
  logout(): Promise<void>;
  recoverDailySession(): Promise<boolean>;
  recordUserActivity(options?: { forceTouch?: boolean }): void;
  evaluateSessionClock(): void;
  handleIdleTimeout(): Promise<void>;
  handleDailyTimeout(): void;
  dismissNotice(): void;
  setReturnPath(path: string | null): void;
  clearState(): void;
}

const DEFAULT_TOUCH_THROTTLE_MS = 60_000;
const DEFAULT_WARNING_THRESHOLD_SECONDS = 120;

const IDLE_EXPIRED_MESSAGE =
  'Sesi aktif Anda berakhir karena tidak ada aktivitas selama 15 menit.';
const DAILY_EXPIRED_MESSAGE =
  'Batas sesi login harian (23.59 WIB) telah berakhir. Silakan masuk kembali dengan email dan kata sandi.';
const ACCOUNT_INACTIVE_MESSAGE =
  'Akun Anda dinonaktifkan. Silakan hubungi administrator.';
const MANUAL_LOGOUT_MESSAGE =
  'Anda telah keluar. Masuk kembali dengan email dan kata sandi untuk melanjutkan.';

function parseTimestamp(iso: string | null | undefined): number | null {
  if (!iso) {
    return null;
  }
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : null;
}

export function createAuthSession(
  client: ApiClient,
  storage: TokenStorage,
  options: CreateAuthSessionOptions = {},
): AuthSession {
  const now = options.now ?? (() => Date.now());
  const touchThrottleMs = options.activityTouchThrottleMs ?? DEFAULT_TOUCH_THROTTLE_MS;
  const warningThresholdSeconds =
    options.warningThresholdSeconds ?? DEFAULT_WARNING_THRESHOLD_SECONDS;
  const enableAutoRecovery =
    options.enableAutoRecovery ?? (typeof window !== 'undefined');
  const syncChannel: WebSessionSyncChannel | null =
    options.syncChannel !== undefined
      ? options.syncChannel
      : typeof window !== 'undefined'
        ? createWebSessionSyncChannel()
        : null;

  let snapshot: AuthSnapshot = {
    user: null,
    roles: [],
    permissions: [],
    loading: true,
  };

  let webState: WebSessionUiState = {
    idleExpiresAt: null,
    dailyExpiresAt: null,
    notice: null,
    canRecoverDaily: false,
    recovering: false,
    warning: null,
    returnPath: null,
  };

  let sessionVersion = 0;
  let isLoggingOut = false;
  let isHandlingIdleExpiry = false;
  let lastTouchSentAt = 0;
  let touchInFlight = false;
  const listeners = new Set<AuthSnapshotListener>();
  const webListeners = new Set<WebSessionUiListener>();

  function setSnapshot(next: AuthSnapshot): void {
    snapshot = next;
    for (const listener of Array.from(listeners)) {
      listener(snapshot);
    }
  }

  function setWebState(patch: Partial<WebSessionUiState>): void {
    const next: WebSessionUiState = { ...webState, ...patch };
    const changed =
      next.idleExpiresAt !== webState.idleExpiresAt ||
      next.dailyExpiresAt !== webState.dailyExpiresAt ||
      next.canRecoverDaily !== webState.canRecoverDaily ||
      next.recovering !== webState.recovering ||
      next.returnPath !== webState.returnPath ||
      next.notice?.reason !== webState.notice?.reason ||
      next.notice?.message !== webState.notice?.message ||
      next.warning?.kind !== webState.warning?.kind ||
      next.warning?.remainingSeconds !== webState.warning?.remainingSeconds;

    if (!changed) {
      return;
    }

    webState = next;
    for (const listener of Array.from(webListeners)) {
      listener(webState);
    }
  }

  function applySessionInfo(info?: WebSessionInfo | null): void {
    if (!info) {
      return;
    }
    setWebState({
      idleExpiresAt: info.idle_expires_at ?? webState.idleExpiresAt,
      dailyExpiresAt: info.daily_expires_at ?? webState.dailyExpiresAt,
      warning: null,
    });
  }

  function isDailyStillValid(): boolean {
    const dailyMs = parseTimestamp(webState.dailyExpiresAt);
    return dailyMs !== null && dailyMs > now();
  }

  function clearState(): void {
    sessionVersion += 1;
    storage.clear();
    setWebState({
      idleExpiresAt: null,
      warning: null,
    });
    if (
      snapshot.user === null &&
      snapshot.roles.length === 0 &&
      snapshot.permissions.length === 0 &&
      snapshot.loading === false
    ) {
      return;
    }
    setSnapshot({
      user: null,
      roles: [],
      permissions: [],
      loading: false,
    });
  }

  function applyIdleExpiredState(broadcast: boolean, message?: string): void {
    const dailyValid = isDailyStillValid();
    clearState();
    setWebState({
      notice: {
        reason: dailyValid ? 'idle_expired' : 'daily_expired',
        message: dailyValid ? message || IDLE_EXPIRED_MESSAGE : DAILY_EXPIRED_MESSAGE,
      },
      canRecoverDaily: dailyValid,
      recovering: false,
      warning: null,
    });
    if (broadcast) {
      syncChannel?.publish({
        type: dailyValid ? 'idle_expired' : 'daily_expired',
        dailyExpiresAt: dailyValid ? webState.dailyExpiresAt : null,
        message: dailyValid ? message || IDLE_EXPIRED_MESSAGE : DAILY_EXPIRED_MESSAGE,
      });
    }
  }

  function applyDailyExpiredState(broadcast: boolean, message?: string): void {
    clearState();
    setWebState({
      dailyExpiresAt: null,
      notice: {
        reason: 'daily_expired',
        message: message || DAILY_EXPIRED_MESSAGE,
      },
      canRecoverDaily: false,
      recovering: false,
      warning: null,
    });
    if (broadcast) {
      syncChannel?.publish({
        type: 'daily_expired',
        message: message || DAILY_EXPIRED_MESSAGE,
      });
    }
  }

  function applyAccountInactiveState(broadcast: boolean, message?: string): void {
    clearState();
    setWebState({
      dailyExpiresAt: null,
      notice: {
        reason: 'account_inactive',
        message: message || ACCOUNT_INACTIVE_MESSAGE,
      },
      canRecoverDaily: false,
      recovering: false,
      warning: null,
    });
    if (broadcast) {
      syncChannel?.publish({
        type: 'account_inactive',
        message: message || ACCOUNT_INACTIVE_MESSAGE,
      });
    }
  }

  function applyManualLogoutState(broadcast: boolean): void {
    clearState();
    setWebState({
      dailyExpiresAt: null,
      notice: null,
      canRecoverDaily: false,
      recovering: false,
      warning: null,
      returnPath: null,
    });
    if (broadcast) {
      syncChannel?.publish({
        type: 'manual_logout',
        message: MANUAL_LOGOUT_MESSAGE,
      });
    }
  }

  function handleUnauthorizedEvent(event?: UnauthorizedEvent): void {
    const reason = event?.reason ?? 'unauthenticated';
    if (reason === 'session_daily_expired') {
      applyDailyExpiredState(true, event?.message);
      return;
    }
    if (reason === 'account_inactive') {
      applyAccountInactiveState(true, event?.message);
      return;
    }
    if (reason === 'session_idle_expired') {
      applyIdleExpiredState(true, event?.message);
      return;
    }
    clearState();
    setWebState({
      canRecoverDaily: false,
      recovering: false,
      warning: null,
    });
  }

  function handleIncomingBroadcast(event: WebSessionBroadcastEvent): void {
    if (event.type === 'manual_logout') {
      clearState();
      setWebState({
        dailyExpiresAt: null,
        notice: {
          reason: 'manual_logout',
          message: event.message || MANUAL_LOGOUT_MESSAGE,
        },
        canRecoverDaily: false,
        recovering: false,
        warning: null,
        returnPath: null,
      });
      return;
    }

    if (event.type === 'daily_expired') {
      applyDailyExpiredState(false, event.message);
      return;
    }

    if (event.type === 'account_inactive') {
      applyAccountInactiveState(false, event.message);
      return;
    }

    if (event.type === 'idle_expired') {
      if (event.dailyExpiresAt) {
        setWebState({ dailyExpiresAt: event.dailyExpiresAt });
      }
      applyIdleExpiredState(false, event.message);
      return;
    }

    if (event.type === 'activity' && snapshot.user !== null) {
      const incomingIdleMs = parseTimestamp(event.idleExpiresAt);
      const currentIdleMs = parseTimestamp(webState.idleExpiresAt);
      if (incomingIdleMs !== null && (currentIdleMs === null || incomingIdleMs > currentIdleMs)) {
        setWebState({
          idleExpiresAt: event.idleExpiresAt ?? webState.idleExpiresAt,
          dailyExpiresAt: event.dailyExpiresAt ?? webState.dailyExpiresAt,
          warning: null,
        });
      }
      return;
    }

    if (event.type === 'session_restored' && snapshot.user === null && enableAutoRecovery) {
      void recoverDailySession(true, false);
    }
  }

  async function recoverDailySession(
    silentUnavailable = false,
    broadcast = true,
  ): Promise<boolean> {
    if (!client.recoverWebSession) {
      return false;
    }

    const version = ++sessionVersion;
    setWebState({ recovering: true });

    try {
      const res = await client.recoverWebSession();
      if (version !== sessionVersion) {
        return false;
      }
      storage.set(res.token);
      lastTouchSentAt = now();
      setWebState({
        idleExpiresAt: res.session?.idle_expires_at ?? res.expires_at ?? null,
        dailyExpiresAt: res.session?.daily_expires_at ?? null,
        notice: null,
        canRecoverDaily: false,
        recovering: false,
        warning: null,
      });
      setSnapshot({
        user: res.user,
        roles: res.roles,
        permissions: res.permissions,
        loading: false,
      });
      if (broadcast) {
        syncChannel?.publish({
          type: 'session_restored',
          idleExpiresAt: res.session?.idle_expires_at ?? null,
          dailyExpiresAt: res.session?.daily_expires_at ?? null,
        });
      }
      return true;
    } catch (err) {
      if (version !== sessionVersion) {
        return false;
      }
      storage.clear();
      if (err instanceof ApiError) {
        if (err.errorCode === 'session_daily_expired') {
          setWebState({
            idleExpiresAt: null,
            dailyExpiresAt: null,
            notice: { reason: 'daily_expired', message: err.message || DAILY_EXPIRED_MESSAGE },
            canRecoverDaily: false,
            recovering: false,
            warning: null,
          });
        } else if (err.status === 403 || err.errorCode === 'account_inactive') {
          setWebState({
            idleExpiresAt: null,
            dailyExpiresAt: null,
            notice: { reason: 'account_inactive', message: err.message || ACCOUNT_INACTIVE_MESSAGE },
            canRecoverDaily: false,
            recovering: false,
            warning: null,
          });
        } else if (!silentUnavailable) {
          setWebState({
            idleExpiresAt: null,
            dailyExpiresAt: null,
            notice: {
              reason: 'recovery_failed',
              message:
                err.message ||
                'Sesi harian tidak dapat dipulihkan. Silakan masuk kembali dengan email dan kata sandi.',
            },
            canRecoverDaily: false,
            recovering: false,
            warning: null,
          });
        } else {
          setWebState({
            idleExpiresAt: null,
            canRecoverDaily: false,
            recovering: false,
            warning: null,
          });
        }
      } else {
        setWebState({
          recovering: false,
          canRecoverDaily: isDailyStillValid(),
          notice: silentUnavailable
            ? webState.notice
            : {
                reason: 'recovery_failed',
                message: 'Gagal menghubungi server untuk memulihkan sesi. Silakan coba lagi atau masuk dengan kata sandi.',
              },
        });
      }

      setSnapshot({
        user: null,
        roles: [],
        permissions: [],
        loading: false,
      });
      return false;
    }
  }

  async function handleIdleTimeout(): Promise<void> {
    if (isHandlingIdleExpiry || snapshot.user === null) {
      return;
    }
    isHandlingIdleExpiry = true;
    try {
      if (client.expireActiveWebSession && storage.get()) {
        try {
          await client.expireActiveWebSession();
        } catch {
          // Ignore network or already-expired errors; local & server idle expiry still holds
        }
      }
      applyIdleExpiredState(true);
    } finally {
      isHandlingIdleExpiry = false;
    }
  }

  function handleDailyTimeout(): void {
    if (snapshot.user === null && !webState.canRecoverDaily) {
      return;
    }
    applyDailyExpiredState(true);
  }

  function recordUserActivity(actOptions?: { forceTouch?: boolean }): void {
    if (snapshot.user === null || !storage.get()) {
      return;
    }

    const currentMs = now();
    const dailyMs = parseTimestamp(webState.dailyExpiresAt);
    if (dailyMs !== null && currentMs >= dailyMs) {
      handleDailyTimeout();
      return;
    }

    const idleMs = parseTimestamp(webState.idleExpiresAt);
    if (idleMs !== null && currentMs >= idleMs) {
      void handleIdleTimeout();
      return;
    }

    if (!client.touchWebSession || touchInFlight) {
      return;
    }

    const forceTouch = Boolean(actOptions?.forceTouch);
    if (!forceTouch && currentMs - lastTouchSentAt < touchThrottleMs) {
      return;
    }

    touchInFlight = true;
    lastTouchSentAt = currentMs;

    void client
      .touchWebSession()
      .then((res) => {
        if (res?.session) {
          applySessionInfo(res.session);
          syncChannel?.publish({
            type: 'activity',
            idleExpiresAt: res.session.idle_expires_at,
            dailyExpiresAt: res.session.daily_expires_at,
          });
        }
      })
      .catch(() => {
        // 401/403 already handled via onUnauthorized; ignore transient network errors
      })
      .finally(() => {
        touchInFlight = false;
      });
  }

  function evaluateSessionClock(): void {
    const currentMs = now();
    const dailyMs = parseTimestamp(webState.dailyExpiresAt);

    if (dailyMs !== null && currentMs >= dailyMs) {
      handleDailyTimeout();
      return;
    }

    if (snapshot.user === null) {
      return;
    }

    const idleMs = parseTimestamp(webState.idleExpiresAt);
    if (idleMs === null) {
      return;
    }

    if (currentMs >= idleMs) {
      void handleIdleTimeout();
      return;
    }

    const remainingIdleSec = Math.ceil((idleMs - currentMs) / 1000);
    const remainingDailySec = dailyMs !== null ? Math.ceil((dailyMs - currentMs) / 1000) : null;

    if (remainingIdleSec <= warningThresholdSeconds) {
      const isDailyLimiting =
        remainingDailySec !== null && remainingDailySec <= remainingIdleSec + 5;
      setWebState({
        warning: {
          kind: isDailyLimiting ? 'daily' : 'idle',
          remainingSeconds: remainingIdleSec,
        },
      });
    } else if (webState.warning !== null) {
      setWebState({ warning: null });
    }
  }

  return {
    getSnapshot(): AuthSnapshot {
      return snapshot;
    },

    subscribe(listener: AuthSnapshotListener): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    getWebSessionState(): WebSessionUiState {
      return webState;
    },

    subscribeWebSession(listener: WebSessionUiListener): () => void {
      webListeners.add(listener);
      return () => {
        webListeners.delete(listener);
      };
    },

    start(): () => void {
      const unsubUnauthorized = client.onUnauthorized((event) => {
        handleUnauthorizedEvent(event);
      });

      const unsubHeaders =
        client.onSessionHeaders?.((headers) => {
          if (snapshot.user === null) {
            return;
          }
          const nextIdle = headers.idleExpiresAt ?? webState.idleExpiresAt;
          const nextDaily = headers.dailyExpiresAt ?? webState.dailyExpiresAt;
          const prevIdle = webState.idleExpiresAt;
          setWebState({
            idleExpiresAt: nextIdle,
            dailyExpiresAt: nextDaily,
          });
          if (nextIdle && nextIdle !== prevIdle) {
            lastTouchSentAt = now();
            syncChannel?.publish({
              type: 'activity',
              idleExpiresAt: nextIdle,
              dailyExpiresAt: nextDaily,
            });
          }
        }) ?? (() => undefined);

      const unsubBroadcast =
        syncChannel?.subscribe((event) => {
          handleIncomingBroadcast(event);
        }) ?? (() => undefined);

      return () => {
        unsubUnauthorized();
        unsubHeaders();
        unsubBroadcast();
      };
    },

    async restoreSession(): Promise<void> {
      const version = ++sessionVersion;
      const token = storage.get();

      if (!token) {
        if (enableAutoRecovery && client.recoverWebSession) {
          await recoverDailySession(true);
          return;
        }
        if (snapshot.loading || snapshot.user !== null) {
          setSnapshot({
            user: null,
            roles: [],
            permissions: [],
            loading: false,
          });
        }
        return;
      }

      try {
        const res = await client.me({ background: true, suppressUnauthorized: true });
        if (version !== sessionVersion) {
          return;
        }
        applySessionInfo(res.session);
        setWebState({ notice: null, canRecoverDaily: false, recovering: false });
        setSnapshot({
          user: res.user,
          roles: res.roles,
          permissions: res.permissions,
          loading: false,
        });
      } catch (err) {
        if (version !== sessionVersion) {
          return;
        }
        if (err instanceof ApiError) {
          if (err.errorCode === 'session_daily_expired') {
            applyDailyExpiredState(false, err.message);
            return;
          }
          if (err.status === 403 && err.errorCode === 'account_inactive') {
            applyAccountInactiveState(false, err.message);
            return;
          }
          if (
            enableAutoRecovery &&
            client.recoverWebSession &&
            err.status === 401 &&
            err.errorCode === 'session_idle_expired'
          ) {
            await recoverDailySession(true, false);
            return;
          }
        }
        clearState();
      }
    },

    async login(email: string, password: string): Promise<void> {
      const version = ++sessionVersion;
      const res = await client.login(email, password);
      if (version !== sessionVersion) {
        return;
      }
      storage.set(res.token);
      lastTouchSentAt = now();
      setWebState({
        idleExpiresAt: res.session?.idle_expires_at ?? res.expires_at ?? null,
        dailyExpiresAt: res.session?.daily_expires_at ?? null,
        notice: null,
        canRecoverDaily: false,
        recovering: false,
        warning: null,
      });
      setSnapshot({
        user: res.user,
        roles: res.roles,
        permissions: res.permissions,
        loading: false,
      });
      syncChannel?.publish({
        type: 'session_restored',
        idleExpiresAt: res.session?.idle_expires_at ?? null,
        dailyExpiresAt: res.session?.daily_expires_at ?? null,
      });
    },

    async register(payload: RegisterRequestPayload): Promise<void> {
      const version = ++sessionVersion;
      const res = await client.register(payload);
      if (version !== sessionVersion) {
        return;
      }
      storage.set(res.token);
      lastTouchSentAt = now();
      setWebState({
        idleExpiresAt: res.session?.idle_expires_at ?? res.expires_at ?? null,
        dailyExpiresAt: res.session?.daily_expires_at ?? null,
        notice: null,
        canRecoverDaily: false,
        recovering: false,
        warning: null,
      });
      setSnapshot({
        user: res.user,
        roles: res.roles,
        permissions: res.permissions,
        loading: false,
      });
      syncChannel?.publish({
        type: 'session_restored',
        idleExpiresAt: res.session?.idle_expires_at ?? null,
        dailyExpiresAt: res.session?.daily_expires_at ?? null,
      });
    },

    async logout(): Promise<void> {
      if (isLoggingOut) {
        return;
      }
      isLoggingOut = true;
      sessionVersion += 1;
      const hadToken = Boolean(storage.get());
      try {
        if (hadToken) {
          await client.logout();
        } else if (client.logoutWebSession) {
          await client.logoutWebSession();
        }
      } catch (err) {
        if (err instanceof ApiError && err.status === 401 && client.logoutWebSession) {
          // Active token already expired; still revoke daily cookie on server.
          try {
            await client.logoutWebSession();
          } catch {
            // Proceed with local cleanup even if server is unreachable
          }
        }
      } finally {
        isLoggingOut = false;
        applyManualLogoutState(true);
      }
    },

    recoverDailySession: () => recoverDailySession(false),
    recordUserActivity,
    evaluateSessionClock,
    handleIdleTimeout,
    handleDailyTimeout,
    dismissNotice(): void {
      setWebState({ notice: null });
    },
    setReturnPath(path: string | null): void {
      setWebState({ returnPath: path });
    },
    clearState,
  };
}
