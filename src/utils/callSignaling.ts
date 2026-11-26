import {
  buildOptimisticCallSession,
  createClientCallId,
  isValidClientCallId,
  resolveConnectionStatusLabel,
} from './fastCallConnect';
import type { CallSessionRecord, CallType } from './likeAppCore';

export type CallSignalKind =
  | 'offer'
  | 'answer'
  | 'ice-candidate'
  | 'hangup'
  | 'accepted'
  | 'declined'
  | 'reconnecting'
  | 'ping';

export interface CallSignalEnvelope {
  type: 'call:signal';
  callId: string;
  fromUserId: string;
  toUserId: string;
  signalType: CallSignalKind;
  payload?: unknown;
  sentAtMs?: number;
}

export const ACTIVE_CALL_STORAGE_KEY = 'like_app_active_call_id_v1';
export const LOCAL_CALL_SIGNAL_KEY = 'like_active_call_signal_v1';

export function buildCallSignalEnvelope(params: {
  callId: string;
  fromUserId: string;
  toUserId: string;
  signalType: CallSignalKind;
  payload?: unknown;
  sentAtMs?: number;
}): CallSignalEnvelope {
  return {
    type: 'call:signal',
    callId: params.callId,
    fromUserId: params.fromUserId,
    toUserId: params.toUserId,
    signalType: params.signalType,
    payload: params.payload ?? null,
    sentAtMs: params.sentAtMs ?? Date.now(),
  };
}

export function isCallSignalForSession(
  signal: Partial<CallSignalEnvelope> | null | undefined,
  callId: string,
  currentUserId: string,
): signal is CallSignalEnvelope {
  if (!signal || signal.type !== 'call:signal') return false;
  if (!signal.callId || signal.callId !== callId) return false;
  if (!signal.signalType) return false;
  if (signal.toUserId && signal.toUserId !== currentUserId) return false;
  return true;
}

export {
  buildOptimisticCallSession,
  createClientCallId,
  isValidClientCallId,
  resolveConnectionStatusLabel,
  type CallSessionRecord,
  type CallType,
};
