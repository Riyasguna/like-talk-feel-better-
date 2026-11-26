import { FREE_CALL_SECONDS_ALLOWANCE, isPairBlocked } from './chatAndSafety.ts';
import {
  canListenerGoLive,
  resolveListenerAvailability,
  resolveListenerRates,
  roundRs,
  type CallSessionRecord,
  type CallType,
  type LikeUser,
  type ListenerApplication,
} from './likeAppCore.ts';

export const TOTAL_CALL_RING_SECONDS = 10;
export const TOTAL_CALL_RING_MS = TOTAL_CALL_RING_SECONDS * 1000;
export const FAILOVER_THREE_SLOT_SECONDS = [4, 3, 3] as const;

export interface CallFailoverCandidate {
  listenerId: string;
  listenerUserId: string;
  listenerName: string;
  listenerPhotoUrl: string;
  ratePerMin: number;
}

export interface CallFailoverTarget extends CallFailoverCandidate {
  durationSec: number;
  startOffsetSec: number;
  endOffsetSec: number;
  status: 'pending' | 'ringing' | 'declined' | 'missed' | 'accepted';
}

/**
 * Splits the 10-second ring window across up to 3 listeners:
 * - 3+ listeners -> 3 attempts: 4s + 3s + 3s (= 10s)
 * - 2 listeners  -> 2 attempts: 5s + 5s (= 10s)
 * - 1 listener   -> 1 attempt: 10s (= 10s)
 */
export function buildTenSecondFailoverPlan(
  candidates: readonly CallFailoverCandidate[],
): CallFailoverTarget[] {
  const unique: CallFailoverCandidate[] = [];
  const seenListenerIds = new Set<string>();
  for (const c of candidates) {
    if (!c.listenerId || seenListenerIds.has(c.listenerId)) continue;
    seenListenerIds.add(c.listenerId);
    unique.push(c);
    if (unique.length >= 3) break;
  }

  if (unique.length === 0) return [];

  const durations: readonly number[] =
    unique.length >= 3
      ? FAILOVER_THREE_SLOT_SECONDS
      : unique.length === 2
        ? [5, 5]
        : [TOTAL_CALL_RING_SECONDS];

  let offset = 0;
  return unique.map((candidate, idx) => {
    const durationSec = durations[idx] ?? 3;
    const startOffsetSec = offset;
    const endOffsetSec = offset + durationSec;
    offset = endOffsetSec;
    return {
      ...candidate,
      durationSec,
      startOffsetSec,
      endOffsetSec,
      status: idx === 0 ? 'ringing' : 'pending',
    };
  });
}

export function pickEligibleFailoverListeners(params: {
  primaryListener: ListenerApplication;
  allListeners: readonly ListenerApplication[];
  allUsers: readonly LikeUser[];
  caller: LikeUser;
  callType: CallType;
  activeCalls: readonly CallSessionRecord[];
  maxCandidates?: number;
}): CallFailoverCandidate[] {
  const {
    primaryListener,
    allListeners,
    allUsers,
    caller,
    callType,
    activeCalls,
    maxCandidates = 3,
  } = params;

  const busyUserIds = new Set<string>();
  for (const c of activeCalls) {
    if (c.status === 'ringing' || c.status === 'active' || c.status === 'reconnecting') {
      busyUserIds.add(c.callerUserId);
      busyUserIds.add(c.listenerUserId);
    }
  }

  const freeSecondsLeft = Math.max(
    0,
    FREE_CALL_SECONDS_ALLOWANCE - (caller.freeMinutesUsed ?? 0),
  );

  const toCandidateIfEligible = (
    listener: ListenerApplication,
    requireFreeSlot: boolean,
  ): CallFailoverCandidate | null => {
    if (listener.userId === caller.id) return null;
    const listenerUser = allUsers.find((u) => u.id === listener.userId);
    if (isPairBlocked(caller, listenerUser)) return null;
    if (!canListenerGoLive(listener, listenerUser) || !listener.isLive) return null;
    if (requireFreeSlot && busyUserIds.has(listener.userId)) return null;

    const availability = resolveListenerAvailability(listener);
    if (callType === 'audio' && !availability.audioAvailable) return null;
    if (callType === 'video' && !availability.videoAvailable) return null;

    const rates = resolveListenerRates(listener);
    const ratePerMin =
      callType === 'video' ? rates.videoRatePerMin : rates.audioRatePerMin;
    const minNeeded = roundRs(Math.max(0.5, ratePerMin / 6));
    if (freeSecondsLeft <= 0 && caller.balanceRs < minNeeded) return null;

    return {
      listenerId: listener.id,
      listenerUserId: listener.userId,
      listenerName: listener.fullName,
      listenerPhotoUrl: listener.profilePhotoUrl,
      ratePerMin,
    };
  };

  const results: CallFailoverCandidate[] = [];
  const primaryCandidate = toCandidateIfEligible(primaryListener, false);
  if (primaryCandidate) {
    results.push(primaryCandidate);
  }

  for (const listener of allListeners) {
    if (results.length >= maxCandidates) break;
    if (listener.id === primaryListener.id) continue;
    const cand = toCandidateIfEligible(listener, true);
    if (cand) {
      results.push(cand);
    }
  }

  return results;
}

/**
 * Computes integer countdown from 10 down to 0 during ringing.
 */
export function computeRemainingRingSeconds(
  ringStartedAtMs: number,
  nowMs: number,
  totalSeconds: number = TOTAL_CALL_RING_SECONDS,
): number {
  const expiresAtMs = ringStartedAtMs + totalSeconds * 1000;
  const remainingMs = expiresAtMs - nowMs;
  if (remainingMs <= 0) return 0;
  return Math.min(totalSeconds, Math.ceil(remainingMs / 1000));
}

/**
 * Ensures unanswered / missed / declined calls NEVER deduct wallet balance or free seconds.
 */
export function isZeroChargeUnansweredCall(call: {
  acceptedAtMs?: number;
  billedSeconds: number;
  totalChargedRs: number;
  freeSecondsUsed?: number;
}): boolean {
  if (call.acceptedAtMs) return true;
  return (
    call.billedSeconds === 0 &&
    call.totalChargedRs === 0 &&
    (call.freeSecondsUsed ?? 0) === 0
  );
}

/**
 * Checks whether the current ringing target slot has expired and determines
 * whether to advance to the next listener or cut the call after 10s.
 */
export function evaluateRingingFailoverStep(params: {
  startedAtMs: number;
  ringExpiresAtMs: number;
  nowMs: number;
  failoverQueue: readonly CallFailoverTarget[];
  failoverIndex: number;
  forceAdvanceFromDecline?: boolean;
}):
  | { action: 'wait' }
  | {
      action: 'switch';
      nextIndex: number;
      nextQueue: CallFailoverTarget[];
      previousListenerUserId: string;
      nextTarget: CallFailoverTarget;
    }
  | {
      action: 'cut';
      reason: 'no_answer' | 'declined';
      nextQueue: CallFailoverTarget[];
    } {
  const {
    startedAtMs,
    ringExpiresAtMs,
    nowMs,
    failoverQueue,
    failoverIndex,
    forceAdvanceFromDecline = false,
  } = params;

  if (!failoverQueue.length) {
    return {
      action: nowMs >= ringExpiresAtMs || forceAdvanceFromDecline ? 'cut' : 'wait',
      reason: forceAdvanceFromDecline ? 'declined' : 'no_answer',
      nextQueue: [],
    };
  }

  const safeIdx = Math.max(0, Math.min(failoverIndex, failoverQueue.length - 1));
  const currentTarget = failoverQueue[safeIdx];
  const slotDeadlineMs = startedAtMs + currentTarget.endOffsetSec * 1000;

  if (!forceAdvanceFromDecline && nowMs < ringExpiresAtMs && nowMs < slotDeadlineMs) {
    return { action: 'wait' };
  }

  const nextQueue: CallFailoverTarget[] = failoverQueue.map((item, idx) =>
    idx === safeIdx
      ? {
          ...item,
          status: forceAdvanceFromDecline ? 'declined' : 'missed',
        }
      : item,
  );

  // If 10s window has fully expired, cut immediately
  if (nowMs >= ringExpiresAtMs) {
    return {
      action: 'cut',
      reason: 'no_answer',
      nextQueue,
    };
  }

  // Find next pending listener in the 3-listener queue
  const nextPendingIdx = nextQueue.findIndex(
    (item, idx) => idx > safeIdx && item.status === 'pending',
  );

  if (nextPendingIdx < 0) {
    return {
      action: 'cut',
      reason: forceAdvanceFromDecline ? 'declined' : 'no_answer',
      nextQueue,
    };
  }

  // If current listener declined early, re-slice remaining time evenly across remaining candidates up to ringExpiresAtMs
  if (forceAdvanceFromDecline) {
    const elapsedSec = Math.max(0, (nowMs - startedAtMs) / 1000);
    const totalSec = Math.max(1, (ringExpiresAtMs - startedAtMs) / 1000);
    const remainingTargetsCount = nextQueue.length - nextPendingIdx;
    const remainingSec = Math.max(0.5, totalSec - elapsedSec);
    const perTargetSec = remainingSec / remainingTargetsCount;
    let cursor = elapsedSec;
    for (let i = nextPendingIdx; i < nextQueue.length; i++) {
      const end = i === nextQueue.length - 1 ? totalSec : cursor + perTargetSec;
      nextQueue[i] = {
        ...nextQueue[i],
        startOffsetSec: cursor,
        endOffsetSec: end,
        durationSec: Math.max(1, Math.round(end - cursor)),
      };
      cursor = end;
    }
  }

  nextQueue[nextPendingIdx] = {
    ...nextQueue[nextPendingIdx],
    status: 'ringing',
  };

  return {
    action: 'switch',
    nextIndex: nextPendingIdx,
    nextQueue,
    previousListenerUserId: currentTarget.listenerUserId,
    nextTarget: nextQueue[nextPendingIdx],
  };
}
