export interface PersistedGuestSession {
  guestId: string;
  createdAt: number;
  lastActiveAt: number;
  active: boolean;
}

export type GuestRecoveryStatus = 'active' | 'expired' | 'legacy_migrated' | 'none';

const GUEST_SESSION_KEY = 'orbit_guest_session_v1';
const LEGACY_GUEST_KEY = 'orbit_guest_mode';
const GUEST_SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days of inactivity

function generateGuestId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `guest_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
  }
  return `guest_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

function readStoredSession(): PersistedGuestSession | null {
  try {
    const raw = localStorage.getItem(GUEST_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedGuestSession>;
    if (!parsed || typeof parsed.guestId !== 'string' || !parsed.guestId.startsWith('guest_')) {
      return null;
    }
    return {
      guestId: parsed.guestId,
      createdAt: typeof parsed.createdAt === 'number' ? parsed.createdAt : Date.now(),
      lastActiveAt: typeof parsed.lastActiveAt === 'number' ? parsed.lastActiveAt : Date.now(),
      active: Boolean(parsed.active),
    };
  } catch {
    return null;
  }
}

function writeStoredSession(session: PersistedGuestSession): void {
  try {
    localStorage.setItem(GUEST_SESSION_KEY, JSON.stringify(session));
    if (session.active) {
      localStorage.setItem(LEGACY_GUEST_KEY, '1');
    } else {
      localStorage.removeItem(LEGACY_GUEST_KEY);
    }
  } catch {
    // Storage may be unavailable in restricted contexts
  }
}

export function initGuestSessionState(): {
  active: boolean;
  guestId: string;
  status: GuestRecoveryStatus;
  notice: string;
} {
  const now = Date.now();
  const stored = readStoredSession();

  if (stored) {
    const age = now - stored.lastActiveAt;
    if (stored.active && age <= GUEST_SESSION_TTL_MS) {
      const refreshed: PersistedGuestSession = { ...stored, lastActiveAt: now, active: true };
      writeStoredSession(refreshed);
      return {
        active: true,
        guestId: refreshed.guestId,
        status: 'active',
        notice: '',
      };
    }

    if (stored.active && age > GUEST_SESSION_TTL_MS) {
      writeStoredSession({ ...stored, active: false });
      return {
        active: false,
        guestId: '',
        status: 'expired',
        notice:
          'Your previous guest session expired after 30 days of inactivity and could not be restored. You can start a new guest browsing session below or sign in to a registered account.',
      };
    }
  }

  let hasLegacy = false;
  try {
    hasLegacy = localStorage.getItem(LEGACY_GUEST_KEY) === '1';
  } catch {
    hasLegacy = false;
  }

  if (hasLegacy) {
    const migrated: PersistedGuestSession = {
      guestId: generateGuestId(),
      createdAt: now,
      lastActiveAt: now,
      active: true,
    };
    writeStoredSession(migrated);
    return {
      active: true,
      guestId: migrated.guestId,
      status: 'legacy_migrated',
      notice:
        'Started a persistent guest browsing session. Earlier temporary guest data from this browser could not be recovered.',
    };
  }

  return {
    active: false,
    guestId: '',
    status: 'none',
    notice: '',
  };
}

export function startOrResumeGuestSession(): PersistedGuestSession {
  const now = Date.now();
  const existing = readStoredSession();
  if (existing && now - existing.lastActiveAt <= GUEST_SESSION_TTL_MS) {
    const resumed: PersistedGuestSession = {
      ...existing,
      lastActiveAt: now,
      active: true,
    };
    writeStoredSession(resumed);
    return resumed;
  }

  const fresh: PersistedGuestSession = {
    guestId: generateGuestId(),
    createdAt: now,
    lastActiveAt: now,
    active: true,
  };
  writeStoredSession(fresh);
  return fresh;
}

export function touchGuestSession(): void {
  const existing = readStoredSession();
  if (!existing || !existing.active) return;
  writeStoredSession({ ...existing, lastActiveAt: Date.now() });
}

export function pauseGuestSession(): void {
  const existing = readStoredSession();
  if (existing) {
    writeStoredSession({ ...existing, active: false });
  } else {
    try {
      localStorage.removeItem(LEGACY_GUEST_KEY);
    } catch {
      // ignore
    }
  }
}
