import {
  AGORA_PRE_EXPIRY_REFRESH_SECONDS,
  DEFAULT_AGORA_TOKEN_EXPIRY_SECONDS,
  computeTokenRefreshDelayMs,
  createAgoraTokenAutoRefresher,
  fetchAgoraTokenFromServer,
  getAgoraTokenEndpoint,
  type AgoraTokenApiResponse,
  type AgoraTokenAutoRefresher,
  type AgoraTokenFetchParams,
} from './agoraTokenClient';
import {
  LOW_LATENCY_AUDIO_CONSTRAINTS,
  LOW_LATENCY_RTC_CONFIG,
  applyLowLatencyAudioSenderSettings,
  applyLowLatencyReceiverSettings,
  optimizeSdpForLowLatency,
} from './webrtcLowLatency';

export interface PublicAgoraConfig {
  configured: boolean;
  appId: string | null;
  expirySeconds: number;
  refreshBufferSeconds: number;
}

export const AGORA_LOW_LATENCY_AUDIO_PROFILE = 'speech_low_latency' as const;

export async function fetchPublicAgoraConfig(): Promise<PublicAgoraConfig> {
  const res = await fetch('/api/agora/config');
  if (!res.ok) {
    return {
      configured: false,
      appId: null,
      expirySeconds: DEFAULT_AGORA_TOKEN_EXPIRY_SECONDS,
      refreshBufferSeconds: AGORA_PRE_EXPIRY_REFRESH_SECONDS,
    };
  }
  const data = (await res.json()) as Partial<PublicAgoraConfig>;
  return {
    configured: Boolean(data.configured),
    appId: typeof data.appId === 'string' && data.appId ? data.appId : null,
    expirySeconds:
      typeof data.expirySeconds === 'number'
        ? data.expirySeconds
        : DEFAULT_AGORA_TOKEN_EXPIRY_SECONDS,
    refreshBufferSeconds:
      typeof data.refreshBufferSeconds === 'number'
        ? data.refreshBufferSeconds
        : AGORA_PRE_EXPIRY_REFRESH_SECONDS,
  };
}

export function buildAgoraChannelKey(
  userId: string,
  listenerId: string,
  callId?: string,
): string {
  const cleanUser = String(userId ?? '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '');
  const cleanListener = String(listenerId ?? '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '');
  const cleanCall = String(callId ?? '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '');
  const raw = cleanCall
    ? `${cleanUser}_${cleanListener}_${cleanCall}`
    : `${cleanUser}_${cleanListener}`;
  return raw.slice(0, 63);
}

export {
  AGORA_PRE_EXPIRY_REFRESH_SECONDS,
  DEFAULT_AGORA_TOKEN_EXPIRY_SECONDS,
  computeTokenRefreshDelayMs,
  createAgoraTokenAutoRefresher,
  fetchAgoraTokenFromServer,
  getAgoraTokenEndpoint,
  LOW_LATENCY_AUDIO_CONSTRAINTS,
  LOW_LATENCY_RTC_CONFIG,
  applyLowLatencyAudioSenderSettings,
  applyLowLatencyReceiverSettings,
  optimizeSdpForLowLatency,
  type AgoraTokenApiResponse,
  type AgoraTokenAutoRefresher,
  type AgoraTokenFetchParams,
};
