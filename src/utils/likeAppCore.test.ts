import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MIN_WITHDRAW_MESSAGE,
  RECHARGE_PACKS,
  applyCallBillingDeltaPure,
  calculateAgeYears,
  calculateCallCommissionSplit,
  calculateWithdrawFee,
  canListenerGoLive,
  computeCallChargeBySeconds,
  computeTodayEarningsRs,
  computeTotalTalkMinutes,
  createInitialLikeAppState,
  evaluateListenerEligibility,
  getUniqueOnlineListeners,
  isDummyOrTestUserName,
  isRiyasOwnerAdmin,
  isValidTenDigitPhone,
  normalizeNotificationMessage,
  normalizeTenDigitPhone,
  sanitizeAndDeduplicateState,
  validateAndComputeWithdraw,
  type LikeAppState,
} from './likeAppCore.ts';
import {
  executeOrderedLogout,
  registerCallEngineCleanup,
  releaseAllCallEngines,
} from './logoutLifecycle.ts';

test('exact Audio (Rs.3/min) and Video (Rs.8/min) per-second rate calculation + 70/30 commission split', () => {
  // Audio: 30s -> Rs.1.50, 60s -> Rs.3.00
  assert.equal(computeCallChargeBySeconds('audio', 30), 1.5);
  assert.equal(computeCallChargeBySeconds('audio', 60), 3);

  // Video: 30s -> Rs.4.00, 60s -> Rs.8.00
  assert.equal(computeCallChargeBySeconds('video', 30), 4);
  assert.equal(computeCallChargeBySeconds('video', 60), 8);

  // Explicit commission split example: Rs.100 paid -> Rs.70 Listener, Rs.30 App
  const split100 = calculateCallCommissionSplit(100);
  assert.equal(split100.listenerShareRs, 70);
  assert.equal(split100.appCommissionRs, 30);

  // Incremental live per-second ticks stay exact over 60 seconds (Rs.3.00 -> Rs.2.10 Listener / Rs.0.90 App)
  let callerBal = 50;
  let billedSecs = 0;
  let totalCharged = 0;
  let totalEarned = 0;
  let totalAppComm = 0;
  for (let s = 1; s <= 60; s += 1) {
    const tick = applyCallBillingDeltaPure({
      callerBalanceRs: callerBal,
      callType: 'audio',
      targetTotalSeconds: s,
      alreadyBilledSeconds: billedSecs,
      alreadyChargedRs: totalCharged,
      alreadyEarnedRs: totalEarned,
      alreadyAppCommissionRs: totalAppComm,
    });
    callerBal = tick.nextCallerBalanceRs;
    billedSecs = tick.nextBilledSeconds;
    totalCharged = tick.nextTotalChargedRs;
    totalEarned = tick.nextListenerEarnedRs;
    totalAppComm = tick.nextAppCommissionRs;
  }
  assert.equal(totalCharged, 3);
  assert.equal(totalEarned, 2.1);
  assert.equal(totalAppComm, 0.9);
  assert.equal(callerBal, 47);
});

test('18+ DOB validation auto-rejects minors and sets 18+ to Pending Approval', () => {
  const refDate = new Date('2026-11-17T00:00:00Z');
  assert.equal(calculateAgeYears('2010-05-01', refDate), 16);
  const under18 = evaluateListenerEligibility('2010-05-01', refDate);
  assert.equal(under18.status, 'Rejected');
  assert.match(under18.rejectionReason ?? '', /rejected/i);

  const adult = evaluateListenerEligibility('2004-03-10', refDate);
  assert.equal(adult.ageYears, 22);
  assert.equal(adult.status, 'Pending Approval');

  assert.equal(canListenerGoLive({ approvalStatus: 'Pending Approval' }), false);
  assert.equal(canListenerGoLive({ approvalStatus: 'Rejected' }), false);
  assert.equal(canListenerGoLive({ approvalStatus: 'Approved' }), true);
});

test('withdraw enforces Minimum Rs.50 and computes Rs.5 flat (50..499) or 2% (>=500) fees', () => {
  const lowAvail = validateAndComputeWithdraw({
    availableEarningsRs: 42,
    amountInput: 42,
    upiId: 'listener@okhdfcbank',
  });
  assert.equal(lowAvail.ok, false);
  if (!lowAvail.ok) assert.equal(lowAvail.error, MIN_WITHDRAW_MESSAGE);

  const lowReq = validateAndComputeWithdraw({
    availableEarningsRs: 150,
    amountInput: 40,
    upiId: 'listener@okhdfcbank',
  });
  assert.equal(lowReq.ok, false);
  if (!lowReq.ok) assert.equal(lowReq.error, MIN_WITHDRAW_MESSAGE);

  // Flat Rs.5 fee for 50..499
  const fee50 = calculateWithdrawFee(50);
  assert.equal(fee50.feeRs, 5);
  assert.equal(fee50.netAmountRs, 45);

  const fee499 = calculateWithdrawFee(499);
  assert.equal(fee499.feeRs, 5);
  assert.equal(fee499.netAmountRs, 494);

  // 2% fee at Rs.500 and above: Rs.500 -> Fee Rs.10, Net Rs.490; Rs.1000 -> Fee Rs.20, Net Rs.980
  const fee500 = calculateWithdrawFee(500);
  assert.equal(fee500.feeRs, 10);
  assert.equal(fee500.netAmountRs, 490);

  const valid1000 = validateAndComputeWithdraw({
    availableEarningsRs: 1500,
    amountInput: 1000,
    upiId: 'name@okhdfcbank',
  });
  assert.equal(valid1000.ok, true);
  if (valid1000.ok) {
    assert.equal(valid1000.amountRs, 1000);
    assert.equal(valid1000.feeRs, 20);
    assert.equal(valid1000.netAmountRs, 980);
    assert.equal(valid1000.cleanUpiId, 'name@okhdfcbank');
  }
});

test('listener today earnings and total talk minutes summarize call history accurately', () => {
  const nowMs = new Date('2026-11-18T14:00:00Z').getTime();
  const yesterdayMs = new Date('2026-11-17T10:00:00Z').getTime();
  const history = [
    {
      id: 'h1',
      callId: 'c1',
      callerUserId: 'u1',
      callerName: 'Caller',
      listenerId: 'l1',
      listenerName: 'Listener',
      callType: 'audio' as const,
      durationSeconds: 90,
      chargedRs: 4.5,
      listenerEarnedRs: 3.15,
      appCommissionRs: 1.35,
      endedReason: 'ended_by_user' as const,
      timestampMs: nowMs,
    },
    {
      id: 'h2',
      callId: 'c2',
      callerUserId: 'u2',
      callerName: 'Caller 2',
      listenerId: 'l1',
      listenerName: 'Listener',
      callType: 'video' as const,
      durationSeconds: 30,
      chargedRs: 4,
      listenerEarnedRs: 2.8,
      appCommissionRs: 1.2,
      endedReason: 'ended_by_user' as const,
      timestampMs: yesterdayMs,
    },
  ];
  assert.equal(computeTodayEarningsRs(history, 'l1', nowMs), 3.15);
  assert.equal(computeTotalTalkMinutes(history, 'l1'), 2);
});

test('recharge packs include Audio, Video, and Combo categories', () => {
  assert.ok(RECHARGE_PACKS.some((p) => p.category === 'audio' && p.priceRs === 30 && p.audioMinutes === 10));
  assert.ok(RECHARGE_PACKS.some((p) => p.category === 'video' && p.priceRs === 50 && p.videoMinutes === 6));
  assert.ok(RECHARGE_PACKS.some((p) => p.category === 'combo' && p.audioMinutes > 0 && p.videoMinutes > 0));
});

test('phone helper normalizes +91 and validates 10-digit Indian mobile numbers', () => {
  assert.equal(normalizeTenDigitPhone('+91 98765-43210'), '9876543210');
  assert.equal(isValidTenDigitPhone('+91 98765 43210'), true);
  assert.equal(isValidTenDigitPhone('12345'), false);
});

test('only Riyas (+917708248360 or Riyasguna8@gmail.com) is Owner Admin', () => {
  assert.equal(isRiyasOwnerAdmin({ phone: '+917708248360' }), true);
  assert.equal(isRiyasOwnerAdmin({ phone: '7708248360' }), true);
  assert.equal(isRiyasOwnerAdmin({ googleEmail: 'Riyasguna8@gmail.com' }), true);
  assert.equal(isRiyasOwnerAdmin({ googleEmail: 'riyasguna8@gmail.com' }), true);
  assert.equal(isRiyasOwnerAdmin({ phone: '9999999999' }), false);
  assert.equal(isRiyasOwnerAdmin({ phone: '9876500001', googleEmail: 'other@gmail.com' }), false);
});

test('initial app state has zero dummy/seed users and dummy detector avoids real names', () => {
  const init = createInitialLikeAppState();
  assert.equal(init.users.length, 0);
  assert.equal(init.listeners.length, 0);
  assert.equal(init.callHistory.length, 0);

  assert.equal(isDummyOrTestUserName('Anitha'), true);
  assert.equal(isDummyOrTestUserName('Test User'), true);
  assert.equal(isDummyOrTestUserName('Demo'), true);
  assert.equal(isDummyOrTestUserName('Sample'), true);
  assert.equal(isDummyOrTestUserName('User1'), true);
  assert.equal(isDummyOrTestUserName('John'), true);

  assert.equal(isDummyOrTestUserName('Riyas'), false);
  assert.equal(isDummyOrTestUserName('Meera Devi'), false);
  assert.equal(isDummyOrTestUserName('Karthik'), false);
});

test('sanitizeAndDeduplicateState deletes dummy users/listeners/history/chat/earnings and deduplicates real accounts', () => {
  const now = 1_760_000_000_000;
  const dirtyState: LikeAppState = {
    users: [
      {
        id: 'u_anitha_1',
        name: 'Anitha',
        phone: '9000000001',
        role: 'listener',
        authProvider: 'phone',
        profileCompleted: true,
        photoUrl: 'data:image/png;base64,anitha',
        bio: '',
        language: 'Tamil',
        balanceRs: 0,
        audioPackMinutes: 0,
        videoPackMinutes: 0,
        followingListenerIds: [],
        isBlocked: false,
        notifications: [],
        createdAtMs: now,
        updatedAtMs: now,
      },
      {
        id: 'u_anitha_2',
        name: 'Anitha',
        phone: '9000000002',
        role: 'listener',
        authProvider: 'phone',
        profileCompleted: true,
        photoUrl: 'data:image/png;base64,anitha',
        bio: '',
        language: 'Tamil',
        balanceRs: 0,
        audioPackMinutes: 0,
        videoPackMinutes: 0,
        followingListenerIds: [],
        isBlocked: false,
        notifications: [],
        createdAtMs: now + 10,
        updatedAtMs: now + 10,
      },
      {
        id: 'u_john',
        name: 'John',
        phone: '9000000003',
        role: 'user',
        authProvider: 'phone',
        profileCompleted: true,
        bio: '',
        language: 'English',
        balanceRs: 200,
        audioPackMinutes: 0,
        videoPackMinutes: 0,
        followingListenerIds: ['l_anitha_1'],
        isBlocked: false,
        notifications: [],
        createdAtMs: now,
        updatedAtMs: now,
      },
      // Duplicate real user (same phone + same name + same photo)
      {
        id: 'u_karthik_1',
        name: 'Karthik',
        phone: '9888877771',
        role: 'user',
        authProvider: 'phone',
        profileCompleted: true,
        photoUrl: 'data:image/png;base64,karthik',
        bio: 'Real caller',
        language: 'Tamil & English',
        balanceRs: 100,
        audioPackMinutes: 10,
        videoPackMinutes: 0,
        followingListenerIds: ['l_meera_1', 'l_anitha_1'],
        isBlocked: false,
        notifications: [],
        createdAtMs: now,
        updatedAtMs: now,
      },
      {
        id: 'u_meera_1',
        name: 'Meera',
        phone: '9888877772',
        role: 'listener',
        authProvider: 'phone',
        profileCompleted: true,
        photoUrl: 'data:image/png;base64,meera',
        bio: 'Real listener',
        language: 'Tamil & English',
        balanceRs: 0,
        audioPackMinutes: 0,
        videoPackMinutes: 0,
        followingListenerIds: [],
        isBlocked: false,
        notifications: [],
        createdAtMs: now,
        updatedAtMs: now,
      },
      {
        id: 'u_meera_dup',
        name: 'Meera',
        phone: '9888877772',
        role: 'listener',
        authProvider: 'phone',
        profileCompleted: true,
        photoUrl: 'data:image/png;base64,meera',
        bio: 'Real listener duplicate',
        language: 'Tamil & English',
        balanceRs: 0,
        audioPackMinutes: 0,
        videoPackMinutes: 0,
        followingListenerIds: [],
        isBlocked: false,
        notifications: [],
        createdAtMs: now + 50,
        updatedAtMs: now + 50,
      },
    ],
    listeners: [
      {
        id: 'l_anitha_1',
        userId: 'u_anitha_1',
        fullName: 'Anitha',
        dob: '2000-01-01',
        ageYears: 26,
        profilePhotoUrl: 'data:image/png;base64,anitha',
        voiceSampleUrl: 'data:audio/webm;base64,aa',
        voiceDurationSec: 15,
        idProofType: 'Aadhaar',
        idProofUrl: 'data:image/png;base64,id',
        topic: 'Talk',
        language: 'Tamil',
        bio: 'Sample',
        approvalStatus: 'Approved',
        isLive: true,
        totalEarningsRs: 500,
        availableEarningsRs: 500,
        withdrawnRs: 0,
        followersCount: 10,
        createdAtMs: now,
        updatedAtMs: now,
      },
      {
        id: 'l_anitha_2',
        userId: 'u_anitha_2',
        fullName: 'Anitha',
        dob: '2000-01-01',
        ageYears: 26,
        profilePhotoUrl: 'data:image/png;base64,anitha',
        voiceSampleUrl: 'data:audio/webm;base64,aa',
        voiceDurationSec: 15,
        idProofType: 'Aadhaar',
        idProofUrl: 'data:image/png;base64,id',
        topic: 'Talk',
        language: 'Tamil',
        bio: 'Sample 2',
        approvalStatus: 'Approved',
        isLive: true,
        totalEarningsRs: 300,
        availableEarningsRs: 300,
        withdrawnRs: 0,
        followersCount: 5,
        createdAtMs: now + 10,
        updatedAtMs: now + 10,
      },
      {
        id: 'l_meera_1',
        userId: 'u_meera_1',
        fullName: 'Meera',
        dob: '1999-04-12',
        ageYears: 27,
        profilePhotoUrl: 'data:image/png;base64,meera',
        voiceSampleUrl: 'data:audio/webm;base64,bb',
        voiceDurationSec: 20,
        idProofType: 'Aadhaar',
        idProofUrl: 'data:image/png;base64,id2',
        topic: 'Motivation',
        language: 'Tamil & English',
        bio: 'Real approved online listener',
        approvalStatus: 'Approved',
        isLive: true,
        totalEarningsRs: 70,
        availableEarningsRs: 70,
        withdrawnRs: 0,
        followersCount: 2,
        createdAtMs: now,
        updatedAtMs: now,
      },
      {
        id: 'l_meera_dup',
        userId: 'u_meera_dup',
        fullName: 'Meera',
        dob: '1999-04-12',
        ageYears: 27,
        profilePhotoUrl: 'data:image/png;base64,meera',
        voiceSampleUrl: 'data:audio/webm;base64,bb',
        voiceDurationSec: 20,
        idProofType: 'Aadhaar',
        idProofUrl: 'data:image/png;base64,id2',
        topic: 'Motivation',
        language: 'Tamil & English',
        bio: 'Duplicate meera card',
        approvalStatus: 'Approved',
        isLive: true,
        totalEarningsRs: 70,
        availableEarningsRs: 70,
        withdrawnRs: 0,
        followersCount: 2,
        createdAtMs: now + 50,
        updatedAtMs: now + 50,
      },
    ],
    calls: [],
    callHistory: [
      {
        id: 'ch_dummy',
        callId: 'c_dummy',
        callerUserId: 'u_john',
        callerName: 'John',
        listenerId: 'l_anitha_1',
        listenerName: 'Anitha',
        callType: 'audio',
        durationSeconds: 120,
        chargedRs: 100,
        listenerEarnedRs: 70,
        appCommissionRs: 30,
        endedReason: 'ended_by_user',
        timestampMs: now,
      },
      {
        id: 'ch_real',
        callId: 'c_real',
        callerUserId: 'u_karthik_1',
        callerName: 'Karthik',
        listenerId: 'l_meera_1',
        listenerName: 'Meera',
        callType: 'audio',
        durationSeconds: 60,
        chargedRs: 10,
        listenerEarnedRs: 7,
        appCommissionRs: 3,
        endedReason: 'ended_by_user',
        timestampMs: now,
      },
    ],
    rooms: [
      {
        id: 'r_dummy',
        title: 'Anitha Room',
        topic: 'Chat',
        language: 'Tamil',
        hostListenerId: 'l_anitha_1',
        hostUserId: 'u_anitha_1',
        hostName: 'Anitha',
        hostPhotoUrl: 'data:image/png;base64,anitha',
        isActive: true,
        likesCount: 5,
        participants: [],
        messages: [],
        createdAtMs: now,
      },
      {
        id: 'r_real',
        title: 'Meera Lounge',
        topic: 'Music',
        language: 'Tamil',
        hostListenerId: 'l_meera_1',
        hostUserId: 'u_meera_1',
        hostName: 'Meera',
        hostPhotoUrl: 'data:image/png;base64,meera',
        isActive: true,
        likesCount: 1,
        participants: [
          { userId: 'u_anitha_1', name: 'Anitha', role: 'audience', isMuted: false },
          { userId: 'u_karthik_1', name: 'Karthik', role: 'speaker', isMuted: false },
        ],
        messages: [
          {
            id: 'm1',
            roomId: 'r_real',
            senderId: 'u_john',
            senderName: 'John',
            text: 'Fake message',
            kind: 'chat',
            timestampMs: now,
          },
          {
            id: 'm2',
            roomId: 'r_real',
            senderId: 'u_karthik_1',
            senderName: 'Karthik',
            text: 'Real hello!',
            kind: 'chat',
            timestampMs: now,
          },
        ],
        createdAtMs: now,
      },
    ],
    payments: [
      {
        id: 'p_dummy',
        userId: 'u_john',
        userName: 'John',
        packId: 'audio-50',
        packTitle: 'Rs.50',
        amountRs: 50,
        audioMinutesAdded: 18,
        videoMinutesAdded: 0,
        method: 'UPI',
        gateway: 'cashfree',
        cashfreeOrderId: 'cf_ord1',
        cashfreePaymentId: 'cf_pay1',
        status: 'Captured',
        timestampMs: now,
      },
      {
        id: 'p_real',
        userId: 'u_karthik_1',
        userName: 'Karthik',
        packId: 'audio-100',
        packTitle: 'Rs.100',
        amountRs: 100,
        audioMinutesAdded: 35,
        videoMinutesAdded: 0,
        method: 'UPI',
        gateway: 'cashfree',
        cashfreeOrderId: 'cf_ord2',
        cashfreePaymentId: 'cf_pay2',
        status: 'Captured',
        timestampMs: now,
      },
    ],
    withdraws: [
      {
        id: 'w_dummy',
        listenerId: 'l_anitha_1',
        listenerUserId: 'u_anitha_1',
        listenerName: 'Anitha',
        amountRs: 100,
        feeRs: 5,
        netAmountRs: 95,
        upiId: 'anitha@okaxis',
        status: 'SUCCESS',
        payoutRef: 'ref1',
        createdAtMs: now,
      },
    ],
    totalAppCommissionRs: 33,
  };

  const result = sanitizeAndDeduplicateState(dirtyState);
  assert.equal(result.changed, true);

  // Only 2 real unique users kept: Karthik + Meera
  assert.deepEqual(
    result.state.users.map((u) => u.name).sort(),
    ['Karthik', 'Meera'],
  );

  // Only 1 real unique listener kept: Meera
  assert.equal(result.state.listeners.length, 1);
  assert.equal(result.state.listeners[0].fullName, 'Meera');

  // Dummy callHistory, room, chat messages, payments, withdraws purged; real data intact
  assert.equal(result.state.callHistory.length, 1);
  assert.equal(result.state.callHistory[0].id, 'ch_real');
  assert.equal(result.state.totalAppCommissionRs, 3);
  assert.equal(result.state.rooms.length, 1);
  assert.equal(result.state.rooms[0].participants.length, 1);
  assert.equal(result.state.rooms[0].messages.length, 1);
  assert.equal(result.state.rooms[0].messages[0].senderName, 'Karthik');
  assert.equal(result.state.payments.length, 1);
  assert.equal(result.state.withdraws.length, 0);

  // Clean state stays unchanged on second pass
  const secondPass = sanitizeAndDeduplicateState(result.state);
  assert.equal(secondPass.changed, false);
});

test('getUniqueOnlineListeners hides offline, unapproved, blocked, dummy, and duplicate cards', () => {
  const now = 1_760_000_000_000;
  const users = [
    {
      id: 'u_online',
      name: 'Divya Priya',
      phone: '9888811111',
      role: 'listener' as const,
      authProvider: 'phone' as const,
      profileCompleted: true,
      bio: '',
      language: 'Tamil' as const,
      balanceRs: 0,
      audioPackMinutes: 0,
      videoPackMinutes: 0,
      followingListenerIds: [],
      isBlocked: false,
      isOnline: true,
      notifications: [],
      createdAtMs: now,
      updatedAtMs: now,
    },
    {
      id: 'u_offline',
      name: 'Kavya',
      phone: '9888822222',
      role: 'listener' as const,
      authProvider: 'phone' as const,
      profileCompleted: true,
      bio: '',
      language: 'Tamil' as const,
      balanceRs: 0,
      audioPackMinutes: 0,
      videoPackMinutes: 0,
      followingListenerIds: [],
      isBlocked: false,
      isOnline: false,
      notifications: [],
      createdAtMs: now,
      updatedAtMs: now,
    },
  ];
  const baseListener = {
    dob: '1998-01-01',
    ageYears: 28,
    voiceSampleUrl: 'data:audio/webm;base64,aa',
    voiceDurationSec: 20,
    idProofType: 'Aadhaar' as const,
    idProofUrl: 'data:image/png;base64,id',
    topic: 'Talk',
    language: 'Tamil' as const,
    bio: 'Friendly',
    totalEarningsRs: 0,
    availableEarningsRs: 0,
    withdrawnRs: 0,
    followersCount: 0,
    createdAtMs: now,
    updatedAtMs: now,
  };

  const listeners = [
    {
      ...baseListener,
      id: 'l_online_1',
      userId: 'u_online',
      fullName: 'Divya Priya',
      profilePhotoUrl: 'data:image/png;base64,p1',
      approvalStatus: 'Approved' as const,
      isLive: true,
    },
    {
      ...baseListener,
      id: 'l_online_dup',
      userId: 'u_online',
      fullName: 'Divya Priya',
      profilePhotoUrl: 'data:image/png;base64,p1',
      approvalStatus: 'Approved' as const,
      isLive: true,
    },
    {
      ...baseListener,
      id: 'l_offline',
      userId: 'u_offline',
      fullName: 'Kavya',
      profilePhotoUrl: 'data:image/png;base64,p2',
      approvalStatus: 'Approved' as const,
      isLive: false,
    },
  ];

  const online = getUniqueOnlineListeners(listeners, users);
  assert.equal(online.length, 1);
  assert.equal(online[0].id, 'l_online_1');
  assert.equal(
    getUniqueOnlineListeners([{ ...listeners[2] }], users).length,
    0,
  );
  // Even if listener.isLive is true, isOnline=false excludes them from Online Listeners list
  assert.equal(
    getUniqueOnlineListeners(
      [{ ...listeners[2], isLive: true }],
      users,
    ).length,
    0,
  );
});

test('executeOrderedLogout runs engine release -> offline presence -> clear local call state -> signOut -> login in strict order', async () => {
  const order: string[] = [];
  let engineReleased = false;
  const unregister = registerCallEngineCleanup(async () => {
    engineReleased = true;
    order.push('0.engine_callback');
  });

  await executeOrderedLogout({
    leaveAndReleaseEngine: async () => {
      await releaseAllCallEngines();
      order.push('1.leave_and_release_engine');
    },
    updatePresenceOffline: async () => {
      order.push('2.update_presence_offline');
    },
    clearLocalCallState: () => {
      order.push('3.clear_local_call_state');
    },
    firebaseSignOut: async () => {
      order.push('4.firebase_sign_out');
    },
    navigateToLogin: () => {
      order.push('5.navigate_to_login');
    },
  });
  unregister();

  assert.equal(engineReleased, true);
  assert.deepEqual(order, [
    '0.engine_callback',
    '1.leave_and_release_engine',
    '2.update_presence_offline',
    '3.clear_local_call_state',
    '4.firebase_sign_out',
    '5.navigate_to_login',
  ]);
});

test('localStorage session persistence preserves user, wallet balance, and minutes across refresh', async () => {
  const {
    SESSION_USER_KEY,
    USER_SNAPSHOT_KEY,
    clearPersistedSessionSnapshot,
    mergeSnapshotIntoState,
    readPersistedSessionSnapshot,
    readPersistedUserId,
    savePersistedSessionSnapshot,
  } = await import('./sessionPersistence.ts');

  const backing = new Map<string, string>();
  const mockStorage: Storage = {
    get length() {
      return backing.size;
    },
    clear() {
      backing.clear();
    },
    key(i: number) {
      return Array.from(backing.keys())[i] ?? null;
    },
    getItem(k: string) {
      return backing.get(k) ?? null;
    },
    setItem(k: string, v: string) {
      backing.set(k, v);
    },
    removeItem(k: string) {
      backing.delete(k);
    },
  };

  const now = 1_760_000_000_000;
  const user = {
    id: 'usr_persist_1',
    name: 'Karthik',
    phone: '9876543210',
    role: 'user' as const,
    authProvider: 'phone' as const,
    profileCompleted: true,
    bio: 'Real user',
    language: 'Tamil & English' as const,
    balanceRs: 150,
    audioPackMinutes: 30,
    videoPackMinutes: 10,
    followingListenerIds: [],
    isBlocked: false,
    notifications: [],
    createdAtMs: now,
    updatedAtMs: now,
  };

  savePersistedSessionSnapshot(user, null, mockStorage);
  assert.equal(backing.get(SESSION_USER_KEY), 'usr_persist_1');
  assert.ok(backing.get(USER_SNAPSHOT_KEY));
  assert.equal(readPersistedUserId(mockStorage), 'usr_persist_1');

  const restored = readPersistedSessionSnapshot(mockStorage);
  assert.ok(restored);
  assert.equal(restored.user.balanceRs, 150);
  assert.equal(restored.user.audioPackMinutes, 30);
  assert.equal(restored.user.videoPackMinutes, 10);

  const merged = mergeSnapshotIntoState(createInitialLikeAppState(), restored);
  assert.equal(merged.users.length, 1);
  assert.equal(merged.users[0].balanceRs, 150);

  clearPersistedSessionSnapshot(mockStorage);
  assert.equal(readPersistedUserId(mockStorage), null);
  assert.equal(readPersistedSessionSnapshot(mockStorage), null);
});

test('WebRTC low-latency optimization enables Opus minptime=10, echoCancellation/NS/AGC, fast ICE, and playoutDelayHint=0', async () => {
  const {
    LOW_LATENCY_AUDIO_CONSTRAINTS,
    LOW_LATENCY_RTC_CONFIG,
    applyLowLatencyReceiverSettings,
    optimizeSdpForLowLatency,
  } = await import('./webrtcLowLatency.ts');

  assert.equal(LOW_LATENCY_RTC_CONFIG.bundlePolicy, 'max-bundle');
  assert.equal(LOW_LATENCY_RTC_CONFIG.rtcpMuxPolicy, 'require');
  assert.equal(LOW_LATENCY_RTC_CONFIG.iceCandidatePoolSize, 10);
  assert.equal(LOW_LATENCY_AUDIO_CONSTRAINTS.echoCancellation, true);
  assert.equal(LOW_LATENCY_AUDIO_CONSTRAINTS.noiseSuppression, true);
  assert.equal(LOW_LATENCY_AUDIO_CONSTRAINTS.autoGainControl, true);
  assert.equal(
    (LOW_LATENCY_AUDIO_CONSTRAINTS as Record<string, unknown>).googMinPlayoutDelay,
    0,
  );

  const rawSdp = [
    'v=0',
    'o=- 123 2 IN IP4 127.0.0.1',
    's=-',
    't=0 0',
    'm=audio 9 UDP/TLS/RTP/SAVPF 0 111 103',
    'a=rtpmap:0 PCMU/8000',
    'a=rtpmap:111 opus/48000/2',
    'a=fmtp:111 minptime=20;useinbandfec=1',
    'a=rtpmap:103 ISAC/16000',
    'a=ptime:20',
    '',
  ].join('\r\n');

  const tuned = optimizeSdpForLowLatency(rawSdp);
  assert.match(tuned, /m=audio 9 UDP\/TLS\/RTP\/SAVPF 111 0 103/);
  assert.match(tuned, /a=fmtp:111 .*minptime=10/);
  assert.match(tuned, /a=fmtp:111 .*ptime=10/);
  assert.match(tuned, /a=fmtp:111 .*maxptime=20/);
  assert.match(tuned, /a=fmtp:111 .*useinbandfec=1/);
  assert.match(tuned, /a=fmtp:111 .*usedtx=1/);
  assert.match(tuned, /a=ptime:10/);
  assert.match(tuned, /a=maxptime:20/);

  const mockReceiver = {
    playoutDelayHint: 0.5,
    jitterBufferTarget: 500,
    googMinPlayoutDelay: 500,
  } as unknown as RTCRtpReceiver;
  applyLowLatencyReceiverSettings(mockReceiver);
  assert.equal((mockReceiver as unknown as { playoutDelayHint: number }).playoutDelayHint, 0);
  assert.equal((mockReceiver as unknown as { jitterBufferTarget: number }).jitterBufferTarget, 0);
  assert.equal((mockReceiver as unknown as { googMinPlayoutDelay: number }).googMinPlayoutDelay, 0);
});

test('custom listener audio/video rates, availability filtering, and call log status helpers work accurately', async () => {
  const {
    getCallLogStatus,
    resolveListenerAvailability,
    resolveListenerRates,
    summarizeCallStats,
  } = await import('./likeAppCore.ts');

  // Custom listener rate billing: ₹10/min audio -> 30s = ₹5.00 -> 70% = ₹3.50, 30% = ₹1.50
  assert.equal(computeCallChargeBySeconds('audio', 30, 10), 5);
  const customTick = applyCallBillingDeltaPure({
    callerBalanceRs: 100,
    callType: 'audio',
    ratePerMin: 10,
    targetTotalSeconds: 60,
    alreadyBilledSeconds: 0,
    alreadyChargedRs: 0,
    alreadyEarnedRs: 0,
    alreadyAppCommissionRs: 0,
  });
  assert.equal(customTick.nextTotalChargedRs, 10);
  assert.equal(customTick.nextListenerEarnedRs, 7);
  assert.equal(customTick.nextAppCommissionRs, 3);
  assert.equal(customTick.nextCallerBalanceRs, 90);

  // Rate & availability resolution
  assert.deepEqual(resolveListenerRates({ audioRatePerMin: 6, videoRatePerMin: 15 }), {
    audioRatePerMin: 6,
    videoRatePerMin: 15,
  });
  assert.deepEqual(
    resolveListenerAvailability({ isLive: true, audioAvailable: true, videoAvailable: false }),
    { audioAvailable: true, videoAvailable: false },
  );

  // If BOTH audioAvailable & videoAvailable are false, listener is hidden from Online Listeners
  const now = 1_760_000_000_000;
  const online = getUniqueOnlineListeners(
    [
      {
        id: 'l_none',
        userId: 'u_none',
        fullName: 'Priya',
        dob: '1999-01-01',
        ageYears: 27,
        profilePhotoUrl: 'p.png',
        voiceSampleUrl: 'v.webm',
        voiceDurationSec: 20,
        idProofType: 'Aadhaar',
        idProofUrl: 'id.png',
        topic: 'Talk',
        language: 'English',
        bio: 'Hi',
        approvalStatus: 'Approved',
        isLive: true,
        audioAvailable: false,
        videoAvailable: false,
        totalEarningsRs: 0,
        availableEarningsRs: 0,
        withdrawnRs: 0,
        followersCount: 0,
        createdAtMs: now,
        updatedAtMs: now,
      },
    ],
    [
      {
        id: 'u_none',
        name: 'Priya',
        phone: '9876543219',
        role: 'listener',
        authProvider: 'phone',
        profileCompleted: true,
        bio: 'Hi',
        language: 'English',
        balanceRs: 0,
        audioPackMinutes: 0,
        videoPackMinutes: 0,
        followingListenerIds: [],
        isBlocked: false,
        isOnline: true,
        notifications: [],
        createdAtMs: now,
        updatedAtMs: now,
      },
    ],
  );
  assert.equal(online.length, 0);

  // Call log status & stats summary
  assert.equal(getCallLogStatus({ endedReason: 'ended_by_user', durationSeconds: 45 }), 'Completed');
  assert.equal(getCallLogStatus({ endedReason: 'declined', durationSeconds: 0 }), 'Missed');
  assert.equal(getCallLogStatus({ endedReason: 'ended_by_user', durationSeconds: 0 }), 'Missed');

  const stats = summarizeCallStats(
    [
      {
        id: '1',
        callId: 'c1',
        callerUserId: 'u1',
        callerName: 'Karthik',
        listenerId: 'l1',
        listenerName: 'Priya',
        callType: 'audio',
        durationSeconds: 60,
        chargedRs: 5,
        listenerEarnedRs: 3.5,
        appCommissionRs: 1.5,
        endedReason: 'ended_by_user',
        timestampMs: now,
      },
      {
        id: '2',
        callId: 'c2',
        callerUserId: 'u1',
        callerName: 'Karthik',
        listenerId: 'l1',
        listenerName: 'Priya',
        callType: 'video',
        durationSeconds: 30,
        chargedRs: 4,
        listenerEarnedRs: 2.8,
        appCommissionRs: 1.2,
        endedReason: 'ended_by_user',
        timestampMs: now,
      },
    ],
    (e) => e.callerUserId === 'u1',
  );
  assert.deepEqual(stats, { totalCalls: 2, audioCalls: 1, videoCalls: 1 });
});

test('listener rate defaults, min/max limits (Audio 3-10, Video 8-15), clamping, and listener-rate wallet deduction', async () => {
  const {
    AUDIO_RATE_PER_MIN,
    LISTENER_AUDIO_RATE_MAX,
    LISTENER_AUDIO_RATE_MIN,
    LISTENER_VIDEO_RATE_MAX,
    LISTENER_VIDEO_RATE_MIN,
    VIDEO_RATE_PER_MIN,
    resolveListenerRates,
    validateAndNormalizeListenerRates,
  } = await import('./likeAppCore.ts');

  // Defaults for all listeners
  assert.equal(AUDIO_RATE_PER_MIN, 3);
  assert.equal(VIDEO_RATE_PER_MIN, 8);
  assert.equal(LISTENER_AUDIO_RATE_MIN, 3);
  assert.equal(LISTENER_AUDIO_RATE_MAX, 10);
  assert.equal(LISTENER_VIDEO_RATE_MIN, 8);
  assert.equal(LISTENER_VIDEO_RATE_MAX, 15);
  assert.deepEqual(resolveListenerRates(null), {
    audioRatePerMin: 3,
    videoRatePerMin: 8,
  });

  // Bounds validation: reject below min / above max
  assert.equal(validateAndNormalizeListenerRates(2, 8).ok, false);
  assert.equal(validateAndNormalizeListenerRates(11, 8).ok, false);
  assert.equal(validateAndNormalizeListenerRates(3, 7).ok, false);
  assert.equal(validateAndNormalizeListenerRates(3, 16).ok, false);
  assert.equal(validateAndNormalizeListenerRates('abc', 10).ok, false);

  // Bounds validation: accept min, mid, and max
  assert.deepEqual(validateAndNormalizeListenerRates(3, 8), {
    ok: true,
    audioRatePerMin: 3,
    videoRatePerMin: 8,
  });
  assert.deepEqual(validateAndNormalizeListenerRates('7', '12'), {
    ok: true,
    audioRatePerMin: 7,
    videoRatePerMin: 12,
  });
  assert.deepEqual(validateAndNormalizeListenerRates(10, 15), {
    ok: true,
    audioRatePerMin: 10,
    videoRatePerMin: 15,
  });

  // Clamping out-of-range legacy snapshots
  assert.deepEqual(resolveListenerRates({ audioRatePerMin: 1, videoRatePerMin: 25 }), {
    audioRatePerMin: 3,
    videoRatePerMin: 15,
  });

  // Wallet deduction strictly follows listener's custom Audio/Video rate
  const audioWalletTick = applyCallBillingDeltaPure({
    callerBalanceRs: 50,
    callType: 'audio',
    ratePerMin: 7,
    targetTotalSeconds: 60,
    alreadyBilledSeconds: 0,
    alreadyChargedRs: 0,
    alreadyEarnedRs: 0,
    alreadyAppCommissionRs: 0,
  });
  assert.equal(audioWalletTick.nextTotalChargedRs, 7);
  assert.equal(audioWalletTick.nextCallerBalanceRs, 43);
  assert.equal(audioWalletTick.nextListenerEarnedRs, 4.9);

  const videoWalletTick = applyCallBillingDeltaPure({
    callerBalanceRs: 50,
    callType: 'video',
    ratePerMin: 15,
    targetTotalSeconds: 60,
    alreadyBilledSeconds: 0,
    alreadyChargedRs: 0,
    alreadyEarnedRs: 0,
    alreadyAppCommissionRs: 0,
  });
  assert.equal(videoWalletTick.nextTotalChargedRs, 15);
  assert.equal(videoWalletTick.nextCallerBalanceRs, 35);
  assert.equal(videoWalletTick.nextListenerEarnedRs, 10.5);
});

test('First call free allowance is strictly 1 minute (60s) and legacy "2 minutes FREE" notifications normalize to "1 minute FREE"', async () => {
  const { FREE_CALL_SECONDS_ALLOWANCE } = await import('./chatAndSafety.ts');
  assert.equal(FREE_CALL_SECONDS_ALLOWANCE, 60);

  assert.equal(
    normalizeNotificationMessage('You got Rs.20 bonus + 2 minutes FREE on your first call.'),
    'You got Rs.20 bonus + 1 minute FREE on your first call.',
  );

  const stateWithLegacyNotif: LikeAppState = {
    ...createInitialLikeAppState(),
    users: [
      {
        id: 'usr_real_karthik',
        name: 'Karthik',
        phone: '9876501234',
        role: 'user',
        authProvider: 'phone',
        profileCompleted: true,
        bio: 'Hi',
        language: 'Tamil',
        balanceRs: 20,
        audioPackMinutes: 0,
        videoPackMinutes: 0,
        isBlocked: false,
        followingListenerIds: [],
        notifications: [
          {
            id: 'notif_welcome_1',
            userId: 'usr_real_karthik',
            title: 'Welcome Rs.20 Bonus Added!',
            message: 'You got Rs.20 bonus + 2 minutes FREE on your first call.',
            kind: 'approved',
            type: 'recharge',
            targetTab: 'wallet',
            read: false,
            createdAtMs: 1795255064418,
          },
        ],
        createdAtMs: 1795255064418,
        updatedAtMs: 1795255064418,
      },
    ],
  };

  const normalized = sanitizeAndDeduplicateState(stateWithLegacyNotif);
  assert.equal(normalized.changed, true);
  assert.equal(
    normalized.state.users[0].notifications[0].message,
    'You got Rs.20 bonus + 1 minute FREE on your first call.',
  );
});

