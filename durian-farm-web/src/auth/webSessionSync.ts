export type WebSessionBroadcastType =
  | 'activity'
  | 'idle_expired'
  | 'daily_expired'
  | 'manual_logout'
  | 'account_inactive'
  | 'session_restored';

export interface WebSessionBroadcastEvent {
  type: WebSessionBroadcastType;
  senderId: string;
  sentAt: number;
  idleExpiresAt?: string | null;
  dailyExpiresAt?: string | null;
  message?: string;
}

export interface WebSessionSyncChannel {
  publish(event: Omit<WebSessionBroadcastEvent, 'senderId' | 'sentAt'>): void;
  subscribe(listener: (event: WebSessionBroadcastEvent) => void): () => void;
  close(): void;
}

/**
 * Genuine interactive user events per WEB_LOGIN_SESSION_SPEC §2.5-§2.6.
 * Passive pointer movement (`mousemove`) is intentionally excluded.
 */
export const USER_ACTIVITY_DOM_EVENTS = [
  'keydown',
  'pointerdown',
  'touchstart',
  'submit',
] as const;

const CHANNEL_NAME = 'durian_web_session_sync_v1';
const STORAGE_SIGNAL_KEY = 'durian_web_session_event_v1';

function generateSenderId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `tab-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Cross-tab synchronization channel for web session lifecycle events.
 * Strictly transmits non-sensitive session state (deadlines/reasons) — NEVER tokens or credentials.
 */
export function createWebSessionSyncChannel(): WebSessionSyncChannel {
  const senderId = generateSenderId();
  const listeners = new Set<(event: WebSessionBroadcastEvent) => void>();
  let lastSeenKey = '';

  function dispatchIncoming(raw: unknown): void {
    if (!raw || typeof raw !== 'object') {
      return;
    }
    const candidate = raw as Partial<WebSessionBroadcastEvent>;
    if (
      typeof candidate.type !== 'string' ||
      typeof candidate.senderId !== 'string' ||
      typeof candidate.sentAt !== 'number'
    ) {
      return;
    }
    if (candidate.senderId === senderId) {
      return;
    }
    const dedupeKey = `${candidate.senderId}:${candidate.sentAt}:${candidate.type}`;
    if (dedupeKey === lastSeenKey) {
      return;
    }
    lastSeenKey = dedupeKey;

    const event: WebSessionBroadcastEvent = {
      type: candidate.type as WebSessionBroadcastType,
      senderId: candidate.senderId,
      sentAt: candidate.sentAt,
      idleExpiresAt: candidate.idleExpiresAt ?? null,
      dailyExpiresAt: candidate.dailyExpiresAt ?? null,
      message: typeof candidate.message === 'string' ? candidate.message : undefined,
    };

    for (const listener of Array.from(listeners)) {
      listener(event);
    }
  }

  let broadcastChannel: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      broadcastChannel = new BroadcastChannel(CHANNEL_NAME);
      broadcastChannel.addEventListener('message', (ev: MessageEvent) => {
        dispatchIncoming(ev.data);
      });
    } catch {
      broadcastChannel = null;
    }
  }

  function handleStorageEvent(ev: StorageEvent): void {
    if (ev.key !== STORAGE_SIGNAL_KEY || !ev.newValue) {
      return;
    }
    try {
      dispatchIncoming(JSON.parse(ev.newValue));
    } catch {
      // Ignore malformed storage signal
    }
  }

  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('storage', handleStorageEvent);
  }

  return {
    publish(partial): void {
      const payload: WebSessionBroadcastEvent = {
        type: partial.type,
        senderId,
        sentAt: Date.now(),
        idleExpiresAt: partial.idleExpiresAt ?? null,
        dailyExpiresAt: partial.dailyExpiresAt ?? null,
        message: partial.message,
      };

      if (broadcastChannel) {
        try {
          broadcastChannel.postMessage(payload);
        } catch {
          // Ignore closed channel errors
        }
      }

      if (typeof window !== 'undefined' && window.localStorage) {
        try {
          window.localStorage.setItem(STORAGE_SIGNAL_KEY, JSON.stringify(payload));
        } catch {
          // Ignore storage quota/privacy-mode errors
        }
      }
    },

    subscribe(listener): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    close(): void {
      listeners.clear();
      if (broadcastChannel) {
        try {
          broadcastChannel.close();
        } catch {
          // Ignore close errors
        }
        broadcastChannel = null;
      }
      if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
        window.removeEventListener('storage', handleStorageEvent);
      }
    },
  };
}
