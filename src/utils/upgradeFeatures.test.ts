import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyCallBillingWithFreeMinutesPure,
  applyRatingToListenerPure,
  autoUnblockExpiredListeners,
  blockListenerPure,
  buildUserNotificationIfAllowed,
  calculatePaidChatCommissionSplit,
  CHAT_PAID_MESSAGE_PRICE_RS,
  evaluateAndApplyChatGiftPure,
  evaluateAndApplyDirectChatSend,
  formatListenerGiftEarningLabel,
  FREE_CALL_SECONDS_ALLOWANCE,
  grantNewUserWelcomeBonus,
  maskIdProofNumber,
  NEW_USER_BONUS_RS,
  PHONE_BLOCK_POPUP_MESSAGE,
  processWithdrawDecisionPure,
  redactListenerIdFields,
  unblockListenerPure,
  updateAppConfigAndKeepHistoricalEarnings,
  validateCommissionSplit,
  validateMessageSafety,
  WALLET_LOW_CHAT_MESSAGE,
  WALLET_LOW_GIFT_MESSAGE,
} from './chatAndSafety.ts';
import {
  LOW_BALANCE_WARNING_SECONDS,
  VIRTUAL_GIFTS,
  canListenerGoLive,
  computeTodayEarningsRs,
  computeUnreadChatCountForUser,
  createInitialLikeAppState,
  getUniqueOnlineListeners,
  type DirectChatRecord,
  type LikeUser,
  type ListenerApplication,
  type WithdrawRecord,
} from './likeAppCore.ts';

function makeUser(overrides: Partial<LikeUser> = {}): LikeUser {
  return {
    id: 'usr_1',
    name: 'Karthik',
    role: 'user',
    authProvider: 'phone',
    profileCompleted: true,
    bio: 'Hi',
    language: 'Tamil & English',
    balanceRs: 100,
    audioPackMinutes: 0,
    videoPackMinutes: 0,
    followingListenerIds: [],
    isBlocked: false,
    isOnline: true,
    freeBonusClaimed: true,
    freeMinutesUsed: 0,
    blockedUserIds: [],
    notificationsEnabled: true,
    notifications: [],
    createdAtMs: 1000,
    updatedAtMs: 1000,
    ...overrides,
  };
}

function makeListener(overrides: Partial<ListenerApplication> = {}): ListenerApplication {
  return {
    id: 'lst_1',
    userId: 'usr_l1',
    fullName: 'Riya',
    dob: '1999-04-12',
    ageYears: 26,
    profilePhotoUrl: 'https://example.com/riya.jpg',
    voiceSampleUrl: '',
    voiceDurationSec: 20,
    idProofType: 'Aadhaar',
    idProofUrl: 'data:image/png;base64,SECRET',
    idProofNumberMasked: 'XXXX XXXX 1234',
    aadhaarMasked: 'XXXX XXXX 1234',
    verificationStatus: 'none',
    topic: 'Empathy',
    language: 'Tamil & English',
    bio: 'Here to listen',
    approvalStatus: 'Approved',
    isLive: true,
    audioAvailable: true,
    videoAvailable: true,
    audioRatePerMin: 3,
    videoRatePerMin: 8,
    rating: 4.5,
    totalRating: 45,
    ratingCount: 10,
    avgRating: 4.5,
    status: 'active',
    totalEarningsRs: 500,
    availableEarningsRs: 200,
    withdrawnRs: 50,
    savedUpiId: 'riya@okaxis',
    followersCount: 12,
    createdAtMs: 1000,
    updatedAtMs: 1000,
    ...overrides,
  };
}

test('Feature 1: New user bonus Rs.20 granted once & first 1 minute (60s) call free metering', () => {
  assert.equal(FREE_CALL_SECONDS_ALLOWANCE, 60);
  const fresh = makeUser({ balanceRs: 0, freeBonusClaimed: false, freeMinutesUsed: 0 });
  const firstGrant = grantNewUserWelcomeBonus(fresh);
  assert.equal(firstGrant.granted, true);
  assert.equal(firstGrant.user.balanceRs, NEW_USER_BONUS_RS);
  assert.equal(firstGrant.user.freeBonusClaimed, true);

  const secondGrant = grantNewUserWelcomeBonus(firstGrant.user);
  assert.equal(secondGrant.granted, false);
  assert.equal(secondGrant.user.balanceRs, NEW_USER_BONUS_RS);

  // First 60 seconds cost Rs.0
  const freeTick = applyCallBillingWithFreeMinutesPure({
    callerBalanceRs: 0,
    userFreeSecondsUsed: 0,
    callType: 'audio',
    ratePerMin: 3,
    targetTotalSeconds: 60,
    alreadyBilledSeconds: 0,
    alreadyFreeSecondsInCall: 0,
    alreadyChargedRs: 0,
    alreadyEarnedRs: 0,
  });
  assert.equal(freeTick.deltaRs, 0);
  assert.equal(freeTick.freeSecondsDelta, FREE_CALL_SECONDS_ALLOWANCE);
  assert.equal(freeTick.nextUserFreeSecondsUsed, FREE_CALL_SECONDS_ALLOWANCE);
  assert.equal(freeTick.freeAllowanceJustExhausted, true);
  assert.equal(freeTick.depleted, true); // 0 wallet balance after 1 free min triggers Recharge!

  // Second 60s after free allowance finished charges normal rate (Rs.3/min)
  const paidTick = applyCallBillingWithFreeMinutesPure({
    callerBalanceRs: 20,
    userFreeSecondsUsed: 60,
    callType: 'audio',
    ratePerMin: 3,
    targetTotalSeconds: 120,
    alreadyBilledSeconds: 60,
    alreadyFreeSecondsInCall: 60,
    alreadyChargedRs: 0,
    alreadyEarnedRs: 0,
  });
  assert.equal(paidTick.freeSecondsDelta, 0);
  assert.equal(paidTick.deltaRs, 3);
  assert.equal(paidTick.nextCallerBalanceRs, 17);
  assert.equal(paidTick.nextListenerEarnedRs, 2.1);
  assert.equal(paidTick.nextAppCommissionRs, 0.9);
});

test('Feature 2 & 3: Paid Chat 3 free then Rs.1.50 split & number/keyword block', () => {
  // Allowed age & normal text
  assert.equal(validateMessageSafety('Age 22, feeling stressed today').allowed, true);
  assert.equal(validateMessageSafety('I am 25').allowed, true);

  // Blocked digits & keywords
  for (const bad of [
    '123',
    '98765',
    '9876543210',
    '+91 98765 43210',
    '98765 43210',
    '98 76 54',
    'call me',
    'whatsapp me',
    'my insta id',
    'telegram link',
    'give your number',
    'phone pls',
    'contact me',
  ]) {
    const res = validateMessageSafety(bad);
    assert.equal(res.allowed, false, `Expected "${bad}" to be blocked`);
    assert.equal(res.popupMessage, PHONE_BLOCK_POPUP_MESSAGE);
  }

  let user = makeUser({ id: 'u1', balanceRs: 10 });
  const listenerUser = makeUser({ id: 'usr_l1', role: 'listener', balanceRs: 0 });
  const listener = makeListener();
  let chat: DirectChatRecord = {
    id: 'u1_lst_1',
    userId: 'u1',
    listenerId: 'lst_1',
    listenerUserId: 'usr_l1',
    messages: [],
    freeChatCount: 0,
    paidChatCount: 0,
    createdAtMs: 1000,
    updatedAtMs: 1000,
  };

  // First 3 messages are FREE
  for (let i = 1; i <= 3; i += 1) {
    const step = evaluateAndApplyDirectChatSend({
      chat,
      sender: user,
      userAccount: user,
      listener,
      text: `Hello message ${i}`,
      nowMs: 1000 + i,
    });
    assert.equal(step.ok, true);
    if (step.ok) {
      assert.equal(step.isFree, true);
      assert.equal(step.priceRs, 0);
      chat = {
        ...chat,
        freeChatCount: step.nextFreeChatCount,
        paidChatCount: step.nextPaidChatCount,
        messages: [...chat.messages, step.message],
      };
    }
  }
  assert.equal(chat.freeChatCount, 3);

  // Blocked 4th message must NOT deduct wallet
  const blocked4th = evaluateAndApplyDirectChatSend({
    chat,
    sender: user,
    userAccount: user,
    listener,
    text: 'My number 9876543210',
  });
  assert.equal(blocked4th.ok, false);
  if (!blocked4th.ok) assert.equal(blocked4th.code, 'SAFETY_BLOCKED');
  assert.equal(user.balanceRs, 10);

  // 4th message auto-deducts Rs.1.50 immediately (no confirm popup) and splits fixed 50/50 (Rs.0.75 / Rs.0.75)
  const paid4th = evaluateAndApplyDirectChatSend({
    chat,
    sender: user,
    userAccount: user,
    listener,
    text: 'Thanks for helping',
    commission: { listenerPercent: 70, adminPercent: 30 },
  });
  assert.equal(paid4th.ok, true);
  if (paid4th.ok) {
    assert.equal(paid4th.isFree, false);
    assert.equal(paid4th.priceRs, CHAT_PAID_MESSAGE_PRICE_RS);
    assert.equal(paid4th.nextUserBalanceRs, 8.5);
    assert.equal(paid4th.listenerEarnedRs, 0.75);
    assert.equal(paid4th.adminCommissionRs, 0.75);
    assert.equal(paid4th.earning?.listenerPercent, 50);
    assert.equal(paid4th.earning?.adminPercent, 50);
    user = { ...user, balanceRs: paid4th.nextUserBalanceRs };

    const listenerWalletBefore = 159.5;
    const listenerWalletAfter = Math.round((listenerWalletBefore + paid4th.listenerEarnedRs) * 100) / 100;
    assert.equal(listenerWalletAfter, 160.25);
  }

  // Listener reply is always free
  const listenerReply = evaluateAndApplyDirectChatSend({
    chat,
    sender: listenerUser,
    userAccount: user,
    listener,
    text: 'Anytime!',
  });
  assert.equal(listenerReply.ok, true);
  if (listenerReply.ok) {
    assert.equal(listenerReply.isFree, true);
    assert.equal(listenerReply.nextUserBalanceRs, 8.5);
  }

  // Rs.2 wallet edge case: allows 1 paid message -> leaves Rs.0.50 -> blocks next with WALLET_LOW_CHAT_MESSAGE
  const twoRsUser = { ...user, balanceRs: 2 };
  const oneMoreOk = evaluateAndApplyDirectChatSend({
    chat,
    sender: twoRsUser,
    userAccount: twoRsUser,
    listener,
    text: 'One message with Rs 2',
  });
  assert.equal(oneMoreOk.ok, true);
  if (oneMoreOk.ok) {
    assert.equal(oneMoreOk.nextUserBalanceRs, 0.5);
    const nextBlocked = evaluateAndApplyDirectChatSend({
      chat,
      sender: { ...twoRsUser, balanceRs: oneMoreOk.nextUserBalanceRs },
      userAccount: { ...twoRsUser, balanceRs: oneMoreOk.nextUserBalanceRs },
      listener,
      text: 'Second message blocked',
    });
    assert.equal(nextBlocked.ok, false);
    if (!nextBlocked.ok) {
      assert.equal(nextBlocked.code, 'INSUFFICIENT_BALANCE');
      assert.equal(nextBlocked.error, WALLET_LOW_CHAT_MESSAGE);
    }
  }
});

test('Feature 5, 7 & 8: Rating safety + low warning, Commission split without retroactive mutation, Aadhaar masking', () => {
  const listener = makeListener({ totalRating: 2, ratingCount: 1, avgRating: 2, rating: 2 });
  const badComment = applyRatingToListenerPure({
    listener,
    stars: 5,
    comment: 'whatsapp 9876543210',
  });
  assert.equal(badComment.ok, false);

  const lowRating = applyRatingToListenerPure({
    listener,
    stars: 2,
    comment: 'Age 22 here, felt rushed',
  });
  assert.equal(lowRating.ok, true);
  if (lowRating.ok) {
    assert.equal(lowRating.avgRating, 2);
    assert.equal(lowRating.lowRatingWarning, true);
  }

  const badSplit = validateCommissionSplit(75, 30);
  assert.equal(badSplit.ok, false);
  const goodSplit = validateCommissionSplit(80, 20);
  assert.equal(goodSplit.ok, true);

  const state = createInitialLikeAppState();
  state.chatEarnings = [
    {
      id: 'ce1',
      chatId: 'c1',
      userId: 'u1',
      listenerId: 'lst_1',
      messageId: 'm1',
      amountRs: 1.5,
      listenerEarnedRs: 1.05,
      adminCommissionRs: 0.45,
      listenerPercent: 70,
      adminPercent: 30,
      createdAtMs: 1000,
    },
  ];
  const updatedState = updateAppConfigAndKeepHistoricalEarnings(
    state,
    { listenerPercent: 80, adminPercent: 20 },
    'admin_1',
  );
  assert.equal(updatedState.appConfig?.listenerPercent, 80);
  assert.equal(updatedState.chatEarnings?.[0].listenerEarnedRs, 1.05);

  assert.equal(maskIdProofNumber('1234 5678 9012'), 'XXXX XXXX 9012');
  assert.equal(maskIdProofNumber('ABCDE1234F'), 'XXXX XXXX 234F');
  const redactedAdmin = redactListenerIdFields(listener, 'admin');
  assert.equal(redactedAdmin.idProofUrl, '');
  assert.equal(redactedAdmin.aadhaarMasked, 'XXXX XXXX 1234');
  const redactedPublic = redactListenerIdFields(listener, 'public');
  assert.equal(redactedPublic.aadhaarMasked, undefined);
});

test('Feature 9, 10 & 11: Withdraw Approve/Reject refund, Admin Block + Auto-Unblock + Notification Block Exclusion', () => {
  const listener = makeListener({ availableEarningsRs: 100, withdrawnRs: 100 });
  const wd: WithdrawRecord = {
    id: 'wd_1',
    listenerId: listener.id,
    listenerUserId: listener.userId,
    listenerName: listener.fullName,
    amountRs: 100,
    feeRs: 5,
    netAmountRs: 95,
    upiId: 'riya@okaxis',
    status: 'Pending',
    payoutRef: 'ref1',
    createdAtMs: 1000,
  };

  const rejected = processWithdrawDecisionPure({
    withdraw: wd,
    listener,
    decision: 'Rejected',
    nowMs: 2000,
  });
  assert.equal(rejected.ok, true);
  if (rejected.ok) {
    assert.equal(rejected.withdraw.status, 'Rejected');
    assert.equal(rejected.listener.availableEarningsRs, 200);
    assert.equal(rejected.listener.withdrawnRs, 0);
  }

  // Block 1D, then expire & auto-unblock
  const listenerUser = makeUser({ id: 'usr_l1', role: 'listener', isOnline: true });
  const caller = makeUser({ id: 'u1', blockedUserIds: [] });
  const blocked = blockListenerPure({
    listener,
    duration: '1D',
    reason: 'Contact Ask',
    adminId: 'admin_1',
    nowMs: 10_000,
  });
  assert.equal(blocked.status, 'blocked_temp');
  assert.equal(blocked.isLive, false);
  assert.equal(canListenerGoLive(blocked, listenerUser, 10_500), false);
  assert.equal(getUniqueOnlineListeners([blocked], [listenerUser, caller], 'u1', 10_500).length, 0);

  const afterDay = autoUnblockExpiredListeners([blocked], 10_000 + 25 * 60 * 60 * 1000);
  assert.equal(afterDay.changed, true);
  assert.equal(afterDay.listeners[0].status, 'active');
  assert.equal(canListenerGoLive(afterDay.listeners[0], listenerUser, 10_000 + 25 * 60 * 60 * 1000), true);

  // Blocked person must not receive notification
  const blockedRecipient = makeUser({ id: 'u_blocked', blockedUserIds: ['u_sender'] });
  const skippedNotif = buildUserNotificationIfAllowed({
    recipient: blockedRecipient,
    senderUserId: 'u_sender',
    title: 'New message',
    message: 'Hi',
    type: 'chat',
    targetTab: 'chat',
  });
  assert.equal(skippedNotif, null);

  // Unblocking manually restores active status
  const manualUnblock = unblockListenerPure({ listener: blocked, adminId: 'admin_1' });
  assert.equal(manualUnblock.status, 'active');
});

test('Tamil-First Upgrade: Virtual Gifts (5 gifts 1 Coin=1 Rs), 12-Language Multi-Host Filter, Unread Chat Badge & 30s Warning', () => {
  assert.equal(LOW_BALANCE_WARNING_SECONDS, 30);
  assert.deepEqual(
    VIRTUAL_GIFTS.map((g) => [g.id, g.coins]),
    [
      ['rose', 5],
      ['heart', 10],
      ['star', 20],
      ['teddy', 30],
      ['crown', 50],
    ],
  );

  const user = makeUser({ id: 'u1', balanceRs: 25 });
  const listener = makeListener({ languages: ['ta', 'hi'], language: 'Tamil, Hindi' });
  const listenerUser = makeUser({ id: 'usr_l1', role: 'listener', isOnline: true });
  const offlineListener = makeListener({
    id: 'lst_2',
    userId: 'usr_l2',
    fullName: 'Meera',
    languages: ['ta'],
    language: 'Tamil',
    isLive: false,
  });
  const offlineListenerUser = makeUser({ id: 'usr_l2', role: 'listener', isOnline: false });

  // Gift Rose (5 coins) deducts 5 and gives 100% (Rs.5) to Listener, Rs.0 to Admin
  const chat: DirectChatRecord = {
    id: 'u1_lst_1',
    userId: 'u1',
    listenerId: 'lst_1',
    listenerUserId: 'usr_l1',
    messages: [],
    freeChatCount: 0,
    paidChatCount: 0,
    unreadByUser: 2,
    unreadByListener: 1,
    createdAtMs: 1000,
    updatedAtMs: 1000,
  };
  const roseGift = evaluateAndApplyChatGiftPure({
    chat,
    sender: user,
    userAccount: user,
    listener,
    giftId: 'rose',
    commission: { listenerPercent: 70, adminPercent: 30 },
  });
  assert.equal(roseGift.ok, true);
  if (roseGift.ok) {
    assert.equal(roseGift.nextSenderBalanceRs, 20);
    assert.equal(roseGift.listenerEarnedRs, 5);
    assert.equal(roseGift.adminCommissionRs, 0);
    assert.equal(roseGift.earning.listenerPercent, 100);
    assert.equal(roseGift.earning.adminPercent, 0);
    assert.equal(roseGift.message.kind, 'gift');
  }

  // Crown (50 coins) fails when user balance is 25
  const crownFail = evaluateAndApplyChatGiftPure({
    chat,
    sender: user,
    userAccount: user,
    listener,
    giftId: 'crown',
  });
  assert.equal(crownFail.ok, false);
  if (!crownFail.ok) {
    assert.equal(crownFail.code, 'INSUFFICIENT_BALANCE');
    assert.equal(crownFail.error, WALLET_LOW_GIFT_MESSAGE);
  }

  // Multi-language online host filter: matches Tamil & Hindi, hides offline & non-matching
  const allListeners = [listener, offlineListener];
  const allUsers = [user, listenerUser, offlineListenerUser];
  assert.equal(getUniqueOnlineListeners(allListeners, allUsers, 'u1', 1000, 'ta').length, 1);
  assert.equal(getUniqueOnlineListeners(allListeners, allUsers, 'u1', 1000, 'hi').length, 1);
  assert.equal(getUniqueOnlineListeners(allListeners, allUsers, 'u1', 1000, 'te').length, 0);

  // Unread chat count per role
  assert.equal(computeUnreadChatCountForUser([chat], 'u1'), 2);
  assert.equal(computeUnreadChatCountForUser([chat], 'usr_l1'), 1);
});

test('Gift Bug Fix: User sends ₹45 Gift -> Listener gets full ₹45 (100%), App gets ₹0, Calls stay 70% / 30%', () => {
  const nowMs = Date.now();
  const caller = makeUser({ id: 'u_gift_1', balanceRs: 100 });
  const listener = makeListener({
    id: 'lst_gift_1',
    userId: 'usr_l_gift_1',
    totalEarningsRs: 0,
    availableEarningsRs: 0,
  });
  const chat: DirectChatRecord = {
    id: 'u_gift_1__lst_gift_1',
    userId: caller.id,
    listenerId: listener.id,
    listenerUserId: listener.userId,
    messages: [],
    freeChatCount: 0,
    paidChatCount: 0,
    unreadByUser: 0,
    unreadByListener: 0,
    createdAtMs: nowMs,
    updatedAtMs: nowMs,
  };

  // Send ₹45 Gift -> Listener gets full ₹45, App gets ₹0
  const gift45 = evaluateAndApplyChatGiftPure({
    chat,
    sender: caller,
    userAccount: caller,
    listener,
    giftId: 'custom_45',
    giftOverride: {
      id: 'custom_45',
      emoji: '🎁',
      nameEn: 'Special',
      nameTa: 'சிறப்பு',
      coins: 45,
      priceRs: 45,
    },
    commission: { listenerPercent: 70, adminPercent: 30 },
    nowMs,
  });
  assert.equal(gift45.ok, true);
  if (gift45.ok) {
    assert.equal(gift45.nextSenderBalanceRs, 55);
    assert.equal(gift45.listenerEarnedRs, 45);
    assert.equal(gift45.adminCommissionRs, 0);
    assert.equal(gift45.earning.listenerPercent, 100);
    assert.equal(gift45.earning.adminPercent, 0);
  }

  // Send Heart ₹10 Gift -> exact Listener Earnings formatting: "Heart Gift ₹10 - You got ₹10.00 (100%)"
  const heart10 = evaluateAndApplyChatGiftPure({
    chat,
    sender: { ...caller, balanceRs: 55 },
    userAccount: { ...caller, balanceRs: 55 },
    listener,
    giftId: 'heart',
    commission: { listenerPercent: 70, adminPercent: 30 },
    nowMs: nowMs + 100,
  });
  assert.equal(heart10.ok, true);
  if (heart10.ok) {
    assert.equal(heart10.nextSenderBalanceRs, 45);
    assert.equal(heart10.listenerEarnedRs, 10);
    assert.equal(heart10.adminCommissionRs, 0);
    assert.equal(
      formatListenerGiftEarningLabel('Heart', heart10.earning.amountRs, heart10.earning.listenerEarnedRs),
      'Heart Gift ₹10 - You got ₹10.00 (100%)',
    );
    const todayTotal = computeTodayEarningsRs([], listener.id, nowMs + 200, [
      ...(gift45.ok ? [gift45.earning] : []),
      heart10.earning,
    ]);
    assert.equal(todayTotal, 55);
  }

  // Call commission STILL 70% / 30%
  const callBill = applyCallBillingWithFreeMinutesPure({
    callerBalanceRs: 100,
    userFreeSecondsUsed: 60,
    callType: 'audio',
    ratePerMin: 10,
    commission: { listenerPercent: 70, adminPercent: 30 },
    targetTotalSeconds: 60,
    alreadyBilledSeconds: 0,
    alreadyFreeSecondsInCall: 0,
    alreadyChargedRs: 0,
    alreadyEarnedRs: 0,
    alreadyAppCommissionRs: 0,
  });
  assert.equal(callBill.nextTotalChargedRs, 10);
  assert.equal(callBill.nextListenerEarnedRs, 7);
  assert.equal(callBill.nextAppCommissionRs, 3);
});

test('Chat Commission 50/50 Bug Fix: First 3 free, 4th+ deducts Rs.1.50 -> Listener +0.75 (159.50 -> 160.25) & App +0.75', () => {
  const split = calculatePaidChatCommissionSplit(CHAT_PAID_MESSAGE_PRICE_RS);
  assert.equal(split.listenerPercent, 50);
  assert.equal(split.adminPercent, 50);
  assert.equal(split.listenerShareRs, 0.75);
  assert.equal(split.appCommissionRs, 0.75);

  const nowMs = Date.now();
  let caller = makeUser({ id: 'usr_c50', balanceRs: 20 });
  let listener = makeListener({
    id: 'lst_c50',
    userId: 'usr_l50',
    totalEarningsRs: 159.5,
    availableEarningsRs: 159.5,
  });
  let chat: DirectChatRecord = {
    id: 'usr_c50__lst_c50',
    userId: caller.id,
    listenerId: listener.id,
    listenerUserId: listener.userId,
    messages: [],
    freeChatCount: 0,
    paidChatCount: 0,
    createdAtMs: nowMs,
    updatedAtMs: nowMs,
  };

  for (let i = 1; i <= 3; i += 1) {
    const res = evaluateAndApplyDirectChatSend({
      chat,
      sender: caller,
      userAccount: caller,
      listener,
      text: `Free msg ${i}`,
      nowMs: nowMs + i,
    });
    assert.equal(res.ok, true);
    if (res.ok) {
      assert.equal(res.isFree, true);
      assert.equal(res.listenerEarnedRs, 0);
      assert.equal(res.adminCommissionRs, 0);
      chat = {
        ...chat,
        freeChatCount: res.nextFreeChatCount,
        paidChatCount: res.nextPaidChatCount,
        messages: [...chat.messages, res.message],
      };
    }
  }
  assert.equal(chat.freeChatCount, 3);
  assert.equal(caller.balanceRs, 20);
  assert.equal(listener.availableEarningsRs, 159.5);

  // 4th message -> User -1.50, Listener +0.75 (159.50 -> 160.25), App +0.75
  const fourth = evaluateAndApplyDirectChatSend({
    chat,
    sender: caller,
    userAccount: caller,
    listener,
    text: 'Paid msg 4',
    commission: { listenerPercent: 70, adminPercent: 30 },
    nowMs: nowMs + 10,
  });
  assert.equal(fourth.ok, true);
  if (fourth.ok) {
    assert.equal(fourth.isFree, false);
    assert.equal(fourth.nextUserBalanceRs, 18.5);
    assert.equal(fourth.listenerEarnedRs, 0.75);
    assert.equal(fourth.adminCommissionRs, 0.75);
    assert.equal(fourth.earning?.listenerPercent, 50);
    assert.equal(fourth.earning?.adminPercent, 50);
    caller = { ...caller, balanceRs: fourth.nextUserBalanceRs };
    listener = {
      ...listener,
      totalEarningsRs: Math.round((listener.totalEarningsRs + fourth.listenerEarnedRs) * 100) / 100,
      availableEarningsRs: Math.round((listener.availableEarningsRs + fourth.listenerEarnedRs) * 100) / 100,
    };
    assert.equal(listener.totalEarningsRs, 160.25);
    assert.equal(listener.availableEarningsRs, 160.25);
  }
});

