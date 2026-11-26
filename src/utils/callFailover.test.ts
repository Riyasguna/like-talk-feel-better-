import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TOTAL_CALL_RING_SECONDS,
  buildTenSecondFailoverPlan,
  computeRemainingRingSeconds,
  evaluateRingingFailoverStep,
  isZeroChargeUnansweredCall,
  pickEligibleFailoverListeners,
} from './callFailover.ts';
import {
  buildLoudRingtoneSamples,
  buildNotificationTingSamples,
  readRingtoneEnabledPref,
  resolveRingtoneEnabled,
  saveRingtoneEnabledPref,
} from './soundSystem.ts';
import type { LikeUser, ListenerApplication } from './likeAppCore.ts';

function makeCandidate(i: number) {
  return {
    listenerId: `lst_${i}`,
    listenerUserId: `usr_l${i}`,
    listenerName: `Listener ${i}`,
    listenerPhotoUrl: '',
    ratePerMin: 3,
  };
}

test('buildTenSecondFailoverPlan splits 3 listeners strictly 4s + 3s + 3s = 10s', () => {
  const plan = buildTenSecondFailoverPlan([
    makeCandidate(1),
    makeCandidate(2),
    makeCandidate(3),
    makeCandidate(4),
  ]);
  assert.equal(plan.length, 3);
  assert.deepEqual(
    plan.map((p) => ({
      id: p.listenerId,
      dur: p.durationSec,
      start: p.startOffsetSec,
      end: p.endOffsetSec,
      status: p.status,
    })),
    [
      { id: 'lst_1', dur: 4, start: 0, end: 4, status: 'ringing' },
      { id: 'lst_2', dur: 3, start: 4, end: 7, status: 'pending' },
      { id: 'lst_3', dur: 3, start: 7, end: 10, status: 'pending' },
    ],
  );
  assert.equal(
    plan.reduce((s, p) => s + p.durationSec, 0),
    TOTAL_CALL_RING_SECONDS,
  );
});

test('buildTenSecondFailoverPlan handles 2 listeners (5s+5s) and 1 listener (10s)', () => {
  const two = buildTenSecondFailoverPlan([makeCandidate(1), makeCandidate(2)]);
  assert.equal(two.length, 2);
  assert.deepEqual(two.map((t) => t.durationSec), [5, 5]);

  const one = buildTenSecondFailoverPlan([makeCandidate(1)]);
  assert.equal(one.length, 1);
  assert.equal(one[0].durationSec, 10);
});

test('computeRemainingRingSeconds counts down smoothly from 10 to 0', () => {
  const t0 = 1_700_000_000_000;
  assert.equal(computeRemainingRingSeconds(t0, t0), 10);
  assert.equal(computeRemainingRingSeconds(t0, t0 + 1000), 9);
  assert.equal(computeRemainingRingSeconds(t0, t0 + 4000), 6);
  assert.equal(computeRemainingRingSeconds(t0, t0 + 7000), 3);
  assert.equal(computeRemainingRingSeconds(t0, t0 + 9200), 1);
  assert.equal(computeRemainingRingSeconds(t0, t0 + 10000), 0);
  assert.equal(computeRemainingRingSeconds(t0, t0 + 12500), 0);
});

test('evaluateRingingFailoverStep switches 4s -> 3s -> 3s then cuts cleanly at 10s', () => {
  const t0 = 1_700_000_000_000;
  const ringExpiresAtMs = t0 + 10_000;
  const plan = buildTenSecondFailoverPlan([
    makeCandidate(1),
    makeCandidate(2),
    makeCandidate(3),
  ]);

  // At 3.5s -> still waiting on Listener 1
  const s1 = evaluateRingingFailoverStep({
    startedAtMs: t0,
    ringExpiresAtMs,
    nowMs: t0 + 3500,
    failoverQueue: plan,
    failoverIndex: 0,
  });
  assert.equal(s1.action, 'wait');

  // At 4.1s -> switch to Listener 2 (4s..7s)
  const s2 = evaluateRingingFailoverStep({
    startedAtMs: t0,
    ringExpiresAtMs,
    nowMs: t0 + 4100,
    failoverQueue: plan,
    failoverIndex: 0,
  });
  assert.equal(s2.action, 'switch');
  if (s2.action === 'switch') {
    assert.equal(s2.nextIndex, 1);
    assert.equal(s2.nextTarget.listenerId, 'lst_2');
    assert.equal(s2.nextQueue[0].status, 'missed');
    assert.equal(s2.nextQueue[1].status, 'ringing');
  }

  // At 7.1s -> switch to Listener 3 (7s..10s)
  const s3 = evaluateRingingFailoverStep({
    startedAtMs: t0,
    ringExpiresAtMs,
    nowMs: t0 + 7100,
    failoverQueue: s2.action === 'switch' ? s2.nextQueue : plan,
    failoverIndex: 1,
  });
  assert.equal(s3.action, 'switch');
  if (s3.action === 'switch') {
    assert.equal(s3.nextIndex, 2);
    assert.equal(s3.nextTarget.listenerId, 'lst_3');
  }

  // At 10.0s -> cut with no_answer
  const s4 = evaluateRingingFailoverStep({
    startedAtMs: t0,
    ringExpiresAtMs,
    nowMs: t0 + 10000,
    failoverQueue: s3.action === 'switch' ? s3.nextQueue : plan,
    failoverIndex: 2,
  });
  assert.equal(s4.action, 'cut');
  if (s4.action === 'cut') {
    assert.equal(s4.reason, 'no_answer');
  }
});

test('early decline advances immediately to next listener inside 10s ceiling', () => {
  const t0 = 1_700_000_000_000;
  const plan = buildTenSecondFailoverPlan([
    makeCandidate(1),
    makeCandidate(2),
    makeCandidate(3),
  ]);
  const res = evaluateRingingFailoverStep({
    startedAtMs: t0,
    ringExpiresAtMs: t0 + 10_000,
    nowMs: t0 + 1200,
    failoverQueue: plan,
    failoverIndex: 0,
    forceAdvanceFromDecline: true,
  });
  assert.equal(res.action, 'switch');
  if (res.action === 'switch') {
    assert.equal(res.nextIndex, 1);
    assert.equal(res.nextQueue[0].status, 'declined');
    assert.equal(res.nextQueue[1].status, 'ringing');
  }
});

test('isZeroChargeUnansweredCall enforces zero charges when never answered', () => {
  assert.equal(
    isZeroChargeUnansweredCall({
      billedSeconds: 0,
      totalChargedRs: 0,
      freeSecondsUsed: 0,
    }),
    true,
  );
  assert.equal(
    isZeroChargeUnansweredCall({
      billedSeconds: 1,
      totalChargedRs: 0,
      freeSecondsUsed: 1,
    }),
    false,
  );
});

test('pickEligibleFailoverListeners skips blocked, offline, and busy listeners and caps at 3', () => {
  const caller: LikeUser = {
    id: 'caller_1',
    name: 'Caller',
    role: 'user',
    authProvider: 'phone',
    profileCompleted: true,
    bio: '',
    language: 'English',
    balanceRs: 100,
    audioPackMinutes: 0,
    videoPackMinutes: 0,
    followingListenerIds: [],
    isBlocked: false,
    notifications: [],
    createdAtMs: 1,
    updatedAtMs: 1,
  };
  const makeLst = (id: string, opts: Partial<ListenerApplication> = {}): ListenerApplication => ({
    id,
    userId: `u_${id}`,
    fullName: `Name ${id}`,
    dob: '1998-01-01',
    ageYears: 26,
    profilePhotoUrl: '',
    voiceSampleUrl: '',
    voiceDurationSec: 30,
    idProofType: 'Aadhaar',
    idProofUrl: '',
    topic: 'Empathy',
    language: 'English',
    bio: '',
    approvalStatus: 'Approved',
    isLive: true,
    audioAvailable: true,
    videoAvailable: true,
    status: 'active',
    totalEarningsRs: 0,
    availableEarningsRs: 0,
    withdrawnRs: 0,
    followersCount: 0,
    createdAtMs: 1,
    updatedAtMs: 1,
    ...opts,
  });
  const makeUsr = (id: string): LikeUser => ({ ...caller, id, role: 'listener' });

  const l1 = makeLst('l1');
  const l2 = makeLst('l2', { isLive: false }); // skipped (not live)
  const l3 = makeLst('l3');
  const l4 = makeLst('l4', { status: 'blocked_temp', blockedUntilMs: Date.now() + 10000 }); // skipped
  const l5 = makeLst('l5');
  const l6 = makeLst('l6');

  const picked = pickEligibleFailoverListeners({
    primaryListener: l1,
    allListeners: [l1, l2, l3, l4, l5, l6],
    allUsers: [l1, l2, l3, l4, l5, l6].map((l) => makeUsr(l.userId)),
    caller,
    callType: 'audio',
    activeCalls: [],
  });

  assert.deepEqual(picked.map((p) => p.listenerId), ['l1', 'l3', 'l5']);
});

test('soundSystem ringtone preference and PCM audio generation', () => {
  const mem = new Map<string, string>();
  const storage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => {
      mem.set(k, v);
    },
  };
  assert.equal(readRingtoneEnabledPref(storage), true);
  saveRingtoneEnabledPref(false, storage);
  assert.equal(readRingtoneEnabledPref(storage), false);
  assert.equal(resolveRingtoneEnabled({ ringtoneEnabled: true }, storage), true);
  assert.equal(resolveRingtoneEnabled({}, storage), false);

  const ring = buildLoudRingtoneSamples();
  const ting = buildNotificationTingSamples();
  assert.ok(ring.length > 40000);
  assert.ok(ting.length > 5000);
  let ringPeak = 0;
  for (let i = 0; i < ring.length; i++) {
    ringPeak = Math.max(ringPeak, Math.abs(ring[i]));
  }
  assert.ok(ringPeak > 0.9, 'Loud ringtone should peak near 100% amplitude');
});
