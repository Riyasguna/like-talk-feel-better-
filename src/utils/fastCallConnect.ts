import {
  resolveListenerRates,
  type CallSessionRecord,
  type CallType,
  type LikeUser,
  type ListenerApplication,
} from './likeAppCore.ts';

export function createClientCallId(nowMs: number = Date.now()): string {
  const rand = Math.random().toString(36).slice(2, 6);
  return `call_${nowMs}_${rand}`;
}

export function isValidClientCallId(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^call_[a-zA-Z0-9_-]{4,64}$/.test(value.trim())
  );
}

export function buildOptimisticCallSession(params: {
  callId: string;
  caller: LikeUser;
  listener: ListenerApplication;
  callType: CallType;
  nowMs?: number;
}): CallSessionRecord {
  const { callId, caller, listener, callType, nowMs = Date.now() } = params;
  const cleanType: CallType = callType === 'video' ? 'video' : 'audio';
  const rates = resolveListenerRates(listener);
  const activeRatePerMin =
    cleanType === 'video' ? rates.videoRatePerMin : rates.audioRatePerMin;

  return {
    id: callId,
    callerUserId: caller.id,
    callerName: caller.name,
    ...(caller.photoUrl ? { callerPhotoUrl: caller.photoUrl } : {}),
    listenerId: listener.id,
    listenerUserId: listener.userId,
    listenerName: listener.fullName,
    listenerPhotoUrl: listener.profilePhotoUrl,
    callType: cleanType,
    ratePerMin: activeRatePerMin,
    status: 'ringing',
    videoPausedOnNetworkDrop: false,
    callerMuted: false,
    listenerMuted: false,
    callerCameraOn: cleanType === 'video',
    listenerCameraOn: cleanType === 'video',
    speakerOn: true,
    startedAtMs: nowMs,
    billedSeconds: 0,
    totalChargedRs: 0,
    listenerEarnedRs: 0,
    appCommissionRs: 0,
    lastHeartbeatMs: nowMs,
  };
}

export function resolveConnectionStatusLabel(params: {
  callStatus: CallSessionRecord['status'];
  isCaller: boolean;
  isOptimistic: boolean;
  isWebRtcConnected: boolean;
  connectingGraceElapsed: boolean;
  reconnectSecondsLeft: number;
  ringingText: string;
}): string {
  const {
    callStatus,
    isCaller,
    isOptimistic,
    isWebRtcConnected,
    connectingGraceElapsed,
    reconnectSecondsLeft,
    ringingText,
  } = params;

  if (callStatus === 'reconnecting') {
    return reconnectSecondsLeft > 0
      ? `Reconnecting... (${reconnectSecondsLeft}s)`
      : 'Reconnecting... (Audio Active)';
  }

  if (isOptimistic) {
    return 'Connecting...';
  }

  if (callStatus === 'ringing') {
    if (isCaller && !connectingGraceElapsed) {
      return 'Connecting...';
    }
    return ringingText;
  }

  return isWebRtcConnected ? 'Connected - Speak Now' : 'Connecting...';
}
