import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialLikeAppState,
  type LikeUser,
  type ListenerApplication,
} from './likeAppCore';
import {
  buildOptimisticCallSession,
  createClientCallId,
  isValidClientCallId,
  resolveConnectionStatusLabel,
} from './fastCallConnect';
import {
  applyOptimisticWithdrawToState,
  createClientWithdrawId,
  isValidClientWithdrawId,
  prepareOptimisticWithdraw,
  reconcileWithdrawsList,
} from './fastWithdraw';
import {
  compactStateForCache,
  readCachedAgoraConfig,
  readCachedAppState,
  saveCachedAgoraConfig,
  saveCachedAppState,
} from './sessionPersistence';
import { computeScaledDimensions } from './imageCompress';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
  };
}

function makeUser(overrides: Partial<LikeUser> = {}): LikeUser {
  return {
    id: 'usr_1',
    name: 'Karthik',
    role: 'user',
    authProvider: 'phone',
    profileCompleted: true,
    bio: 'Hi',
    language: 'Tamil & English',
    balanceRs: 250,
    audioPackMinutes: 0,
    videoPackMinutes: 0,
    followingListenerIds: [],
    isBlocked: false,
    isOnline: true,
    notifications: [],
    createdAtMs: 1000,
    updatedAtMs: 1000,
    ...overrides,
  };
}

function makeListener(overrides: Partial<ListenerApplication> = {}): ListenerApplication {
  return {
    id: 'lst_1',
    userId: 'usr_listener_1',
    fullName: 'Meera',
    dob: '1998-05-10',
    ageYears: 27,
    profilePhotoUrl: 'https://example.com/meera.jpg',
    voiceSampleUrl: 'data:audio/webm;base64,' + 'A'.repeat(40000),
    voiceDurationSec: 30,
    idProofType: 'Aadhaar',
    idProofUrl: 'data:image/png;base64,' + 'B'.repeat(40000),
    topic: 'Friendship',
    language: 'Tamil & English',
    bio: 'Listener bio',
    approvalStatus: 'Approved',
    isLive: true,
    audioAvailable: true,
    videoAvailable: true,
    audioRatePerMin: 5,
    videoRatePerMin: 10,
    rating: 4.9,
    ratingCount: 12,
    totalEarningsRs: 500,
    availableEarningsRs: 320,
    withdrawnRs: 180,
    savedUpiId: 'meera@okaxis',
    followersCount: 10,
    createdAtMs: 1000,
    updatedAtMs: 1000,
    ...overrides,
  };
}

test('App Open Cache: saveCachedAppState compacts huge data URLs and restores Home listeners immediately', () => {
  const storage = createMemoryStorage();
  const base = createInitialLikeAppState();
  const caller = makeUser();
  const listener = makeListener();
  base.users.push(caller);
  base.listeners.push(listener);

  const compacted = compactStateForCache(base);
  assert.equal(compacted.listeners[0].voiceSampleUrl, '');
  assert.equal(compacted.listeners[0].idProofUrl, '');
  assert.equal(compacted.listeners[0].profilePhotoUrl, 'https://example.com/meera.jpg');

  saveCachedAppState(base, storage);
  const restored = readCachedAppState(storage);
  assert.ok(restored);
  assert.equal(restored!.listeners.length, 1);
  assert.equal(restored!.listeners[0].fullName, 'Meera');
  assert.equal(restored!.users[0].balanceRs, 250);

  saveCachedAgoraConfig({ configured: false, appId: null }, storage);
  const cachedAgora = readCachedAgoraConfig(storage);
  assert.ok(cachedAgora);
  assert.equal(cachedAgora!.configured, false);
  assert.equal(cachedAgora!.appId, null);
});

test('Fast Call Connect: builds optimistic call session and displays Connecting... immediately', () => {
  const callId = createClientCallId(1700000000000);
  assert.ok(isValidClientCallId(callId));
  assert.equal(isValidClientCallId('bad id with spaces'), false);

  const call = buildOptimisticCallSession({
    callId,
    caller: makeUser(),
    listener: makeListener(),
    callType: 'audio',
    nowMs: 1700000000000,
  });

  assert.equal(call.id, callId);
  assert.equal(call.status, 'ringing');
  assert.equal(call.ratePerMin, 5);

  assert.equal(
    resolveConnectionStatusLabel({
      callStatus: 'ringing',
      isCaller: true,
      isOptimistic: true,
      isWebRtcConnected: false,
      connectingGraceElapsed: false,
      reconnectSecondsLeft: 0,
      ringingText: 'Ringing...',
    }),
    'Connecting...',
  );

  assert.equal(
    resolveConnectionStatusLabel({
      callStatus: 'ringing',
      isCaller: true,
      isOptimistic: false,
      isWebRtcConnected: false,
      connectingGraceElapsed: false,
      reconnectSecondsLeft: 0,
      ringingText: 'Ringing...',
    }),
    'Connecting...',
  );

  assert.equal(
    resolveConnectionStatusLabel({
      callStatus: 'active',
      isCaller: true,
      isOptimistic: false,
      isWebRtcConnected: true,
      connectingGraceElapsed: true,
      reconnectSecondsLeft: 0,
      ringingText: 'Ringing...',
    }),
    'Connected - Speak Now',
  );
});

test('Fast Withdraw: prepares instant optimistic Pending withdraw, deducts balance, prepends history, and deduplicates on sync', () => {
  const wdId = createClientWithdrawId(1700000000000);
  assert.ok(isValidClientWithdrawId(wdId));

  const state = createInitialLikeAppState();
  const listenerUser = makeUser({ id: 'usr_listener_1', name: 'Meera', role: 'listener' });
  const listener = makeListener({ availableEarningsRs: 300, withdrawnRs: 0 });
  state.users.push(listenerUser);
  state.listeners.push(listener);

  const prep = prepareOptimisticWithdraw({
    listener,
    amountInput: 100,
    upiInput: 'meera@okicici',
    nowMs: 1700000000000,
    withdrawId: wdId,
  });

  assert.equal(prep.ok, true);
  if (prep.ok) {
    assert.equal(prep.withdraw.status, 'Pending');
    assert.equal(prep.withdraw.feeRs, 5);
    assert.equal(prep.withdraw.netAmountRs, 95);
    assert.equal(prep.nextAvailableEarningsRs, 200);
    assert.equal(prep.nextWithdrawnRs, 100);

    const nextState = applyOptimisticWithdrawToState(state, prep.withdraw);
    assert.equal(nextState.listeners[0].availableEarningsRs, 200);
    assert.equal(nextState.listeners[0].withdrawnRs, 100);
    assert.equal(nextState.listeners[0].savedUpiId, 'meera@okicici');
    assert.equal(nextState.withdraws.length, 1);
    assert.equal(nextState.withdraws[0].id, wdId);
    assert.equal(nextState.users[0].notifications.length, 1);

    // Reconcile when server returns the same record (must not duplicate)
    const reconciledSame = reconcileWithdrawsList([prep.withdraw], [prep.withdraw]);
    assert.equal(reconciledSame.length, 1);
  }

  // Rejects invalid / below-minimum withdraw synchronously
  const tooLow = prepareOptimisticWithdraw({
    listener,
    amountInput: 20,
    upiInput: 'meera@okicici',
  });
  assert.equal(tooLow.ok, false);
});

test('Image Compression: computeScaledDimensions preserves aspect ratio within maxDimension', () => {
  assert.deepEqual(computeScaledDimensions(1920, 1080, 480), {
    width: 480,
    height: 270,
  });
  assert.deepEqual(computeScaledDimensions(600, 1200, 480), {
    width: 240,
    height: 480,
  });
  assert.deepEqual(computeScaledDimensions(300, 200, 480), {
    width: 300,
    height: 200,
  });
});

