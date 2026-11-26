export const DEFAULT_AGORA_TOKEN_EXPIRY_SECONDS = 7200; // 2 hours
export const AGORA_PRE_EXPIRY_REFRESH_SECONDS = 300; // 5 minutes before expiry

export interface AgoraTokenApiResponse {
  token: string;
  channelName: string;
  uid: string | number;
  expiry: number;
}

export interface AgoraTokenFetchParams {
  callType: 'audio' | 'video';
  userId: string;
  listenerId: string;
  callId?: string;
  uid: string | number;
  channelName?: string;
  baseUrl?: string;
}

export function getAgoraTokenEndpoint(
  callType: 'audio' | 'video',
  baseUrl?: string,
): string {
  const envBase =
    typeof import.meta !== 'undefined'
      ? (import.meta as unknown as { env?: Record<string, string | undefined> }).env
          ?.VITE_TOKEN_SERVER_URL
      : undefined;
  const resolvedBase = (baseUrl ?? envBase ?? '').trim().replace(/\/+$/, '');
  const path = callType === 'video' ? '/get-video-token' : '/get-token';
  return resolvedBase ? `${resolvedBase}${path}` : path;
}

export async function fetchAgoraTokenFromServer(
  params: AgoraTokenFetchParams,
  fetchImpl: typeof fetch = fetch,
): Promise<AgoraTokenApiResponse> {
  const endpoint = getAgoraTokenEndpoint(params.callType, params.baseUrl);
  const res = await fetchImpl(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      userId: params.userId,
      listenerId: params.listenerId,
      ...(params.callId ? { callId: params.callId } : {}),
      ...(params.channelName ? { channelName: params.channelName } : {}),
      uid: params.uid,
    }),
  });

  const data = (await res.json()) as Partial<AgoraTokenApiResponse> & {
    error?: string;
  };
  if (!res.ok || !data.token || !data.channelName) {
    throw new Error(data.error || 'Failed to fetch Agora RTC token from Token Server.');
  }

  return {
    token: data.token,
    channelName: data.channelName,
    uid: data.uid ?? params.uid,
    expiry:
      typeof data.expiry === 'number' && data.expiry > 0
        ? data.expiry
        : DEFAULT_AGORA_TOKEN_EXPIRY_SECONDS,
  };
}

/**
 * Computes when to refresh the Agora token automatically before expiration.
 * If expiry is > 5 minutes (e.g., 7200s), schedules refresh at expiry - 300s (1h55m).
 * If expiry <= 5 minutes, refreshes halfway through remaining lifetime (minimum 5s).
 */
export function computeTokenRefreshDelayMs(
  expirySeconds: number,
  refreshBufferSeconds: number = AGORA_PRE_EXPIRY_REFRESH_SECONDS,
): number {
  const safeExpiry = Math.max(10, Math.floor(expirySeconds));
  if (safeExpiry > refreshBufferSeconds) {
    return (safeExpiry - refreshBufferSeconds) * 1000;
  }
  return Math.max(5_000, Math.floor((safeExpiry * 1000) / 2));
}

export interface AgoraTokenAutoRefresher {
  scheduleNext: (expirySeconds: number) => void;
  refreshNow: () => Promise<AgoraTokenApiResponse | null>;
  stop: () => void;
  getRefreshCount: () => number;
}

export interface AutoRefresherTimers {
  setTimeoutFn?: (fn: () => void, ms: number) => ReturnType<typeof setTimeout>;
  clearTimeoutFn?: (id: ReturnType<typeof setTimeout>) => void;
}

/**
 * Creates a leak-free auto-refresh controller that renews Agora RTC tokens
 * automatically 5 minutes before expiry (and on demand when Agora fires
 * token-privilege-will-expire / token-privilege-did-expire) without cutting the call.
 */
export function createAgoraTokenAutoRefresher(params: {
  fetchToken: () => Promise<AgoraTokenApiResponse>;
  onTokenRenewed: (tokenData: AgoraTokenApiResponse) => Promise<void> | void;
  onError?: (err: unknown) => void;
  timers?: AutoRefresherTimers;
}): AgoraTokenAutoRefresher {
  const setTimer = params.timers?.setTimeoutFn ?? setTimeout;
  const clearTimer = params.timers?.clearTimeoutFn ?? clearTimeout;

  let timerId: ReturnType<typeof setTimeout> | null = null;
  let stopped = false;
  let inFlight: Promise<AgoraTokenApiResponse | null> | null = null;
  let refreshCount = 0;

  const clearExistingTimer = () => {
    if (timerId !== null) {
      clearTimer(timerId);
      timerId = null;
    }
  };

  const refreshNow = async (): Promise<AgoraTokenApiResponse | null> => {
    if (stopped) return null;
    if (inFlight) return inFlight;

    inFlight = (async () => {
      try {
        const fresh = await params.fetchToken();
        if (stopped) return null;
        refreshCount += 1;
        await params.onTokenRenewed(fresh);
        if (!stopped) {
          scheduleNext(fresh.expiry);
        }
        return fresh;
      } catch (err) {
        if (!stopped) {
          params.onError?.(err);
          // Retry after 15 seconds if transient failure so live call stays connected
          clearExistingTimer();
          timerId = setTimer(() => {
            void refreshNow();
          }, 15_000);
        }
        return null;
      } finally {
        inFlight = null;
      }
    })();

    return inFlight;
  };

  const scheduleNext = (expirySeconds: number) => {
    if (stopped) return;
    clearExistingTimer();
    const delayMs = computeTokenRefreshDelayMs(expirySeconds);
    timerId = setTimer(() => {
      void refreshNow();
    }, delayMs);
  };

  const stop = () => {
    stopped = true;
    clearExistingTimer();
  };

  return {
    scheduleNext,
    refreshNow,
    stop,
    getRefreshCount: () => refreshCount,
  };
}
