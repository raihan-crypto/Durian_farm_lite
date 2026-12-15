import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { apiClient } from '../api/client';
import {
  createAuthSession,
  type WebSessionNotice,
  type WebSessionWarning,
} from './authSession';
import { tokenStorage } from './tokenStorage';
import { USER_ACTIVITY_DOM_EVENTS } from './webSessionSync';
import type { ApiUser, RegisterRequestPayload } from '../types/api';

interface AuthState {
  user: ApiUser | null;
  roles: string[];
  permissions: string[];
  loading: boolean;
  sessionNotice: WebSessionNotice | null;
  sessionWarning: WebSessionWarning | null;
  canRecoverDaily: boolean;
  recoveringSession: boolean;
  dailyExpiresAt: string | null;
  idleExpiresAt: string | null;
  returnPath: string | null;
  login: (email: string, password: string) => Promise<void>;
  register: (payload: RegisterRequestPayload) => Promise<void>;
  logout: () => Promise<void>;
  recoverDailySession: () => Promise<boolean>;
  extendActiveSession: () => void;
  recordNavigationActivity: () => void;
  dismissSessionNotice: () => void;
  setReturnPath: (path: string | null) => void;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const session = useMemo(() => createAuthSession(apiClient, tokenStorage), []);
  const snapshot = useSyncExternalStore(
    (onStoreChange) => session.subscribe(onStoreChange),
    () => session.getSnapshot(),
  );
  const webSession = useSyncExternalStore(
    (onStoreChange) => session.subscribeWebSession(onStoreChange),
    () => session.getWebSessionState(),
  );

  useEffect(() => {
    const unsubscribe = session.start();
    void session.restoreSession();
    return unsubscribe;
  }, [session]);

  // Listen strictly to genuine interactive user events (excluding passive mousemove)
  useEffect(() => {
    if (!snapshot.user || typeof window === 'undefined') {
      return;
    }

    const handleActivity = () => {
      session.recordUserActivity();
    };

    for (const eventName of USER_ACTIVITY_DOM_EVENTS) {
      window.addEventListener(eventName, handleActivity, { passive: true, capture: true });
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        session.evaluateSessionClock();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      for (const eventName of USER_ACTIVITY_DOM_EVENTS) {
        window.removeEventListener(eventName, handleActivity, { capture: true });
      }
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [session, snapshot.user]);

  // Lightweight UI clock synced with server deadlines (server remains authoritative on every request)
  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }
    if (!snapshot.user && !webSession.canRecoverDaily) {
      return;
    }
    if (!webSession.idleExpiresAt && !webSession.dailyExpiresAt) {
      return;
    }

    session.evaluateSessionClock();
    const intervalId = window.setInterval(() => {
      session.evaluateSessionClock();
    }, 1000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [session, snapshot.user, webSession.idleExpiresAt, webSession.dailyExpiresAt, webSession.canRecoverDaily]);

  const login = useCallback(
    (email: string, password: string) => session.login(email, password),
    [session],
  );

  const register = useCallback(
    (payload: RegisterRequestPayload) => session.register(payload),
    [session],
  );

  const logout = useCallback(() => session.logout(), [session]);

  const recoverDailySession = useCallback(
    () => session.recoverDailySession(),
    [session],
  );

  const extendActiveSession = useCallback(
    () => session.recordUserActivity({ forceTouch: true }),
    [session],
  );

  const recordNavigationActivity = useCallback(
    () => session.recordUserActivity(),
    [session],
  );

  const dismissSessionNotice = useCallback(
    () => session.dismissNotice(),
    [session],
  );

  const setReturnPath = useCallback(
    (path: string | null) => session.setReturnPath(path),
    [session],
  );

  const value = useMemo<AuthState>(
    () => ({
      user: snapshot.user,
      roles: snapshot.roles,
      permissions: snapshot.permissions,
      loading: snapshot.loading,
      sessionNotice: webSession.notice,
      sessionWarning: webSession.warning,
      canRecoverDaily: webSession.canRecoverDaily,
      recoveringSession: webSession.recovering,
      dailyExpiresAt: webSession.dailyExpiresAt,
      idleExpiresAt: webSession.idleExpiresAt,
      returnPath: webSession.returnPath,
      login,
      register,
      logout,
      recoverDailySession,
      extendActiveSession,
      recordNavigationActivity,
      dismissSessionNotice,
      setReturnPath,
    }),
    [
      snapshot,
      webSession,
      login,
      register,
      logout,
      recoverDailySession,
      extendActiveSession,
      recordNavigationActivity,
      dismissSessionNotice,
      setReturnPath,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
