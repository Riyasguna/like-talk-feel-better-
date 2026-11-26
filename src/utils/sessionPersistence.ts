import type {
  LikeAppState,
  LikeUser,
  ListenerApplication,
} from './likeAppCore';

export const SESSION_USER_KEY = 'like_app_session_user_id_v1';
export const OWNER_ADMIN_STORAGE_KEY = 'like_app_owner_admin_v1';
export const USER_SNAPSHOT_KEY = 'like_app_user_snapshot_v1';
export const APP_CACHE_KEY = 'like_app_cached_state_v1';
export const AGORA_CONFIG_CACHE_KEY = 'like_agora_config_cache_v1';

const MAX_CACHE_DATA_URL_LEN = 32_768;
const MAX_CACHE_LIST_ITEMS = 40;

export interface PersistedUserSnapshot {
  userId: string;
  user: LikeUser;
  listener: ListenerApplication | null;
  savedAtMs: number;
}

export interface CachedAgoraConfig {
  configured: boolean;
  appId: string | null;
  checkedAtMs: number;
}

function compactUrlForCache(url: string | undefined): string {
  if (!url || typeof url !== 'string') return '';
  if (url.length > MAX_CACHE_DATA_URL_LEN && url.startsWith('data:')) {
    return '';
  }
  return url;
}

export function compactStateForCache(state: LikeAppState): LikeAppState {
  const listeners = state.listeners.slice(0, MAX_CACHE_LIST_ITEMS).map((l) => ({
    ...l,
    profilePhotoUrl: compactUrlForCache(l.profilePhotoUrl),
    voiceSampleUrl:
      l.voiceSampleUrl && l.voiceSampleUrl.length <= 2048 ? l.voiceSampleUrl : '',
    idProofUrl: l.idProofUrl && l.idProofUrl.length <= 2048 ? l.idProofUrl : '',
  }));

  const users = state.users.slice(0, MAX_CACHE_LIST_ITEMS).map((u) => ({
    ...u,
    photoUrl: u.photoUrl ? compactUrlForCache(u.photoUrl) || undefined : undefined,
    notifications: u.notifications.slice(0, 15),
  }));

  return {
    users,
    listeners,
    calls: state.calls.slice(0, 10),
    callHistory: state.callHistory.slice(0, MAX_CACHE_LIST_ITEMS),
    rooms: [],
    payments: state.payments.slice(0, MAX_CACHE_LIST_ITEMS),
    withdraws: state.withdraws.slice(0, MAX_CACHE_LIST_ITEMS),
    totalAppCommissionRs: state.totalAppCommissionRs ?? 0,
    ...(state.appConfig ? { appConfig: state.appConfig } : {}),
    chats: (state.chats || []).slice(0, MAX_CACHE_LIST_ITEMS),
    chatEarnings: (state.chatEarnings || []).slice(0, MAX_CACHE_LIST_ITEMS),
  };
}

export function saveCachedAppState(
  state: LikeAppState,
  storage: Pick<Storage, 'setItem'> | undefined =
    typeof window !== 'undefined' ? window.localStorage : undefined,
): void {
  if (!storage || !state) return;
  try {
    const compacted = compactStateForCache(state);
    storage.setItem(APP_CACHE_KEY, JSON.stringify(compacted));
  } catch {
    // Ignore localStorage quota / private browsing errors
  }
}

export function readCachedAppState(
  storage: Pick<Storage, 'getItem'> | undefined =
    typeof window !== 'undefined' ? window.localStorage : undefined,
): LikeAppState | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(APP_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LikeAppState>;
    if (!Array.isArray(parsed.users) || !Array.isArray(parsed.listeners)) {
      return null;
    }
    return {
      users: parsed.users,
      listeners: parsed.listeners,
      calls: Array.isArray(parsed.calls) ? parsed.calls : [],
      callHistory: Array.isArray(parsed.callHistory) ? parsed.callHistory : [],
      rooms: Array.isArray(parsed.rooms) ? parsed.rooms : [],
      payments: Array.isArray(parsed.payments) ? parsed.payments : [],
      withdraws: Array.isArray(parsed.withdraws) ? parsed.withdraws : [],
      totalAppCommissionRs:
        typeof parsed.totalAppCommissionRs === 'number'
          ? parsed.totalAppCommissionRs
          : 0,
      ...(parsed.appConfig ? { appConfig: parsed.appConfig } : {}),
      chats: Array.isArray(parsed.chats) ? parsed.chats : [],
      chatEarnings: Array.isArray(parsed.chatEarnings) ? parsed.chatEarnings : [],
    };
  } catch {
    return null;
  }
}

export function saveCachedAgoraConfig(
  cfg: { configured: boolean; appId: string | null },
  storage: Pick<Storage, 'setItem'> | undefined =
    typeof window !== 'undefined' ? window.localStorage : undefined,
): void {
  if (!storage) return;
  try {
    const payload: CachedAgoraConfig = {
      configured: Boolean(cfg.configured),
      appId: cfg.appId ?? null,
      checkedAtMs: Date.now(),
    };
    storage.setItem(AGORA_CONFIG_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage errors
  }
}

export function readCachedAgoraConfig(
  storage: Pick<Storage, 'getItem'> | undefined =
    typeof window !== 'undefined' ? window.localStorage : undefined,
): CachedAgoraConfig | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(AGORA_CONFIG_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedAgoraConfig>;
    if (typeof parsed.configured !== 'boolean') return null;
    return {
      configured: parsed.configured,
      appId: typeof parsed.appId === 'string' ? parsed.appId : null,
      checkedAtMs: typeof parsed.checkedAtMs === 'number' ? parsed.checkedAtMs : 0,
    };
  } catch {
    return null;
  }
}

export function savePersistedSessionSnapshot(
  user: LikeUser,
  listener: ListenerApplication | null = null,
  storage: Pick<Storage, 'setItem' | 'removeItem'> | undefined =
    typeof window !== 'undefined' ? window.localStorage : undefined,
): void {
  if (!storage || !user?.id) return;
  try {
    storage.setItem(SESSION_USER_KEY, user.id);
    if (user.role === 'admin') {
      storage.setItem(OWNER_ADMIN_STORAGE_KEY, user.id);
    } else {
      storage.removeItem(OWNER_ADMIN_STORAGE_KEY);
    }
    const payload: PersistedUserSnapshot = {
      userId: user.id,
      user: {
        ...user,
        photoUrl: user.photoUrl
          ? compactUrlForCache(user.photoUrl) || undefined
          : undefined,
        notifications: user.notifications.slice(0, 15),
      },
      listener: listener
        ? {
            ...listener,
            profilePhotoUrl: compactUrlForCache(listener.profilePhotoUrl),
            voiceSampleUrl:
              listener.voiceSampleUrl && listener.voiceSampleUrl.length <= 2048
                ? listener.voiceSampleUrl
                : '',
            idProofUrl:
              listener.idProofUrl && listener.idProofUrl.length <= 2048
                ? listener.idProofUrl
                : '',
          }
        : null,
      savedAtMs: Date.now(),
    };
    storage.setItem(USER_SNAPSHOT_KEY, JSON.stringify(payload));
  } catch {
    // Ignore localStorage quota / private browsing errors
  }
}

export function readPersistedSessionSnapshot(
  storage: Pick<Storage, 'getItem'> | undefined =
    typeof window !== 'undefined' ? window.localStorage : undefined,
): PersistedUserSnapshot | null {
  if (!storage) return null;
  try {
    const rawSnapshot = storage.getItem(USER_SNAPSHOT_KEY);
    if (rawSnapshot) {
      const parsed = JSON.parse(rawSnapshot) as Partial<PersistedUserSnapshot>;
      if (parsed.user && typeof parsed.user.id === 'string') {
        return {
          userId: parsed.user.id,
          user: parsed.user,
          listener: parsed.listener ?? null,
          savedAtMs:
            typeof parsed.savedAtMs === 'number' ? parsed.savedAtMs : Date.now(),
        };
      }
    }
  } catch {
    // Ignore malformed snapshot
  }
  return null;
}

export function readPersistedUserId(
  storage: Pick<Storage, 'getItem'> | undefined =
    typeof window !== 'undefined' ? window.localStorage : undefined,
): string | null {
  if (!storage) return null;
  try {
    const direct = storage.getItem(SESSION_USER_KEY);
    if (direct && direct.trim()) return direct.trim();
    const snap = readPersistedSessionSnapshot(storage);
    return snap?.userId ?? null;
  } catch {
    return null;
  }
}

export function clearPersistedSessionSnapshot(
  storage: Pick<Storage, 'removeItem'> | undefined =
    typeof window !== 'undefined' ? window.localStorage : undefined,
): void {
  if (!storage) return;
  try {
    storage.removeItem(SESSION_USER_KEY);
    storage.removeItem(OWNER_ADMIN_STORAGE_KEY);
    storage.removeItem(USER_SNAPSHOT_KEY);
  } catch {
    // Ignore storage removal errors
  }
}

export function mergeSnapshotIntoState(
  state: LikeAppState,
  snapshot: PersistedUserSnapshot | null,
): LikeAppState {
  if (!snapshot) return state;
  const hasUser = state.users.some((u) => u.id === snapshot.user.id);
  const users = hasUser
    ? state.users
    : [snapshot.user, ...state.users];

  const hasListener =
    snapshot.listener &&
    state.listeners.some((l) => l.id === snapshot.listener!.id || l.userId === snapshot.user.id);
  const listeners =
    snapshot.listener && !hasListener
      ? [snapshot.listener, ...state.listeners]
      : state.listeners;

  return {
    ...state,
    users,
    listeners,
  };
}
