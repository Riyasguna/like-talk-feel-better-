import {
  VIRTUAL_GIFTS,
  formatRs,
  getRatePerMinute,
  roundRs,
  type CallType,
  type ChatEarningRecord,
  type CommissionConfig,
  type DirectChatMessage,
  type DirectChatRecord,
  type LikeAppState,
  type LikeUser,
  type ListenerApplication,
  type ListenerBlockDuration,
  type UserNotification,
  type VirtualGift,
  type WithdrawRecord,
} from './likeAppCore.ts';

export const NEW_USER_BONUS_RS = 20;
export const FREE_CALL_SECONDS_ALLOWANCE = 60; // First 1 minute free once
export const CHAT_FREE_MESSAGE_LIMIT = 3;
export const CHAT_PAID_MESSAGE_PRICE_RS = 1.5;
export const CHAT_LISTENER_COMMISSION_PERCENT = 50;
export const CHAT_ADMIN_COMMISSION_PERCENT = 50;
export const LOW_RATING_WARNING_THRESHOLD = 2.5;
export const SUPPORT_EMAIL = 'likeapp.support@gmail.com';
export const PAID_CHAT_OVER_NOTICE =
  'Free messages over. Rs.1.50 per message will be deducted';
export const WALLET_LOW_CHAT_MESSAGE = 'Wallet low. Recharge to continue chatting';
export const WALLET_LOW_GIFT_MESSAGE = 'Wallet low. Recharge to send gift';
export const PHONE_BLOCK_POPUP_MESSAGE =
  'Phone numbers not allowed. Age only (e.g. 22). Use LIKE Call for safety.';
export const ID_MASK_SAFETY_NOTICE =
  'Number is blurred for safety. Only Name, Age, Photo visible to Admin.';

export const REPORT_REASONS = [
  'Abuse',
  'Contact Ask',
  'Fake Photo',
  'Harassment',
  'Spam',
  'Other',
] as const;

export const BLOCK_DURATION_MS: Record<
  Exclude<ListenerBlockDuration, '' | 'Permanent'>,
  number
> = {
  '1D': 24 * 60 * 60 * 1000,
  '3D': 3 * 24 * 60 * 60 * 1000,
  '7D': 7 * 24 * 60 * 60 * 1000,
};

export interface MessageSafetyResult {
  allowed: boolean;
  reason?: 'empty' | 'number_blocked' | 'keyword_blocked';
  popupMessage?: string;
}

/**
 * Feature 3: Chat Number Block (also applied to Rating Comment).
 * - Allows max 2 digits together (e.g., "Age 22", "25", "Rs.1.50").
 * - Blocks 3+ consecutive digits ("123", "98765", "9876543210", "98765 43210").
 * - Blocks country codes like "+91" and spaced/dashed multi-digit sequences ("98 76 54").
 * - Blocks keywords: call me, whatsapp, insta, telegram, number, phone, contact.
 */
export function validateMessageSafety(rawText: string): MessageSafetyResult {
  const text = String(rawText ?? '').trim();
  if (!text) {
    return { allowed: false, reason: 'empty', popupMessage: 'Please enter a message.' };
  }

  // Country code +digits (e.g. +91, +1)
  if (/\+\s*\d+/.test(text)) {
    return {
      allowed: false,
      reason: 'number_blocked',
      popupMessage: PHONE_BLOCK_POPUP_MESSAGE,
    };
  }

  // 3 or more digits together anywhere (123, 98765, 9876543210, 98765 43210)
  if (/\d{3,}/.test(text)) {
    return {
      allowed: false,
      reason: 'number_blocked',
      popupMessage: PHONE_BLOCK_POPUP_MESSAGE,
    };
  }

  // Grouped spaced/dashed digits forming 5+ digits (e.g., 98 76 54, 12-34-56)
  if (/\d(?:[\s\-._/()]*\d){4,}/.test(text)) {
    return {
      allowed: false,
      reason: 'number_blocked',
      popupMessage: PHONE_BLOCK_POPUP_MESSAGE,
    };
  }

  const forbiddenKeywordRe =
    /(call\s*me|whats\s*app|whatsapp|insta(?:gram)?|telegram|\bnumber\b|\bphone\b|\bcontact\b)/i;
  if (forbiddenKeywordRe.test(text)) {
    return {
      allowed: false,
      reason: 'keyword_blocked',
      popupMessage: PHONE_BLOCK_POPUP_MESSAGE,
    };
  }

  return { allowed: true };
}

/**
 * Feature 8: Auto-blur Aadhaar / PAN number to "XXXX XXXX 1234" format.
 */
export function maskIdProofNumber(raw: string): string {
  const compact = String(raw ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  if (!compact) return 'XXXX XXXX 0000';
  const last4 = compact.slice(-4).padStart(4, 'X');
  return `XXXX XXXX ${last4}`;
}

/**
 * Strips raw ID proof images and unmasked ID numbers from public / admin views.
 * Feature 8: Admin sees ONLY Name, Age, Photo + blurred "XXXX XXXX 1234"; Users see NO ID fields.
 */
export function redactListenerIdFields(
  listener: ListenerApplication,
  audience: 'public' | 'admin' | 'owner',
): ListenerApplication {
  const masked =
    listener.aadhaarMasked ||
    listener.idProofNumberMasked ||
    (listener.idProofUrl ? 'XXXX XXXX 1234' : undefined);
  if (audience === 'public') {
    return {
      ...listener,
      idProofUrl: '',
      idProofNumberMasked: undefined,
      aadhaarMasked: undefined,
      selfieUrl: undefined,
    };
  }
  return {
    ...listener,
    idProofUrl: '', // Never expose raw ID card image
    idProofNumberMasked: masked ? maskIdProofNumber(masked) : 'XXXX XXXX 1234',
    aadhaarMasked: masked ? maskIdProofNumber(masked) : 'XXXX XXXX 1234',
  };
}

/**
 * Feature 7: Dynamic Commission Split (defaults to 70/30).
 */
export function normalizeCommissionConfig(
  cfg?: Partial<CommissionConfig> | null,
): CommissionConfig {
  const lp =
    typeof cfg?.listenerPercent === 'number' &&
    Number.isFinite(cfg.listenerPercent) &&
    cfg.listenerPercent >= 0 &&
    cfg.listenerPercent <= 100
      ? Math.round(cfg.listenerPercent * 100) / 100
      : 70;
  const ap = Math.round((100 - lp) * 100) / 100;
  return {
    listenerPercent: lp,
    adminPercent: ap,
    updatedAtMs: cfg?.updatedAtMs ?? 0,
    updatedBy: cfg?.updatedBy ?? 'system',
  };
}

export function validateCommissionSplit(
  listenerPercentInput: number | string,
  adminPercentInput: number | string,
):
  | { ok: true; listenerPercent: number; adminPercent: number }
  | { ok: false; error: string } {
  const lp = Number(listenerPercentInput);
  const ap = Number(adminPercentInput);
  if (!Number.isFinite(lp) || !Number.isFinite(ap) || lp < 0 || ap < 0 || lp > 100 || ap > 100) {
    return { ok: false, error: 'Percentages must be between 0 and 100.' };
  }
  if (Math.round((lp + ap) * 100) !== 10000) {
    return { ok: false, error: 'Listener % + Admin % must equal 100%.' };
  }
  return {
    ok: true,
    listenerPercent: Math.round(lp * 100) / 100,
    adminPercent: Math.round(ap * 100) / 100,
  };
}

export function calculateDynamicCommissionSplit(
  amountRs: number,
  config?: Partial<CommissionConfig> | null,
): {
  totalPaidRs: number;
  listenerShareRs: number;
  appCommissionRs: number;
  listenerPercent: number;
  adminPercent: number;
} {
  const { listenerPercent, adminPercent } = normalizeCommissionConfig(config);
  const totalPaidRs = roundRs(amountRs);
  const listenerShareRs = roundRs((totalPaidRs * listenerPercent) / 100);
  const appCommissionRs = roundRs(Math.max(0, totalPaidRs - listenerShareRs));
  return {
    totalPaidRs,
    listenerShareRs,
    appCommissionRs,
    listenerPercent,
    adminPercent,
  };
}

/**
 * Feature 1: New User Signup Bonus (Rs.20 once) & First Call 1-Minute Free Metering.
 */
export function grantNewUserWelcomeBonus(
  user: LikeUser,
): { user: LikeUser; granted: boolean } {
  if (user.freeBonusClaimed) {
    return {
      user: {
        ...user,
        freeMinutesUsed: user.freeMinutesUsed ?? 0,
        blockedUserIds: user.blockedUserIds ?? [],
        notificationsEnabled: user.notificationsEnabled ?? true,
      },
      granted: false,
    };
  }
  return {
    granted: true,
    user: {
      ...user,
      balanceRs: roundRs((user.balanceRs || 0) + NEW_USER_BONUS_RS),
      freeBonusClaimed: true,
      freeMinutesUsed: user.freeMinutesUsed ?? 0,
      blockedUserIds: user.blockedUserIds ?? [],
      notificationsEnabled: user.notificationsEnabled ?? true,
    },
  };
}

export function applyCallBillingWithFreeMinutesPure(params: {
  callerBalanceRs: number;
  userFreeSecondsUsed: number;
  callType: CallType;
  ratePerMin?: number;
  commission?: Partial<CommissionConfig> | null;
  targetTotalSeconds: number;
  alreadyBilledSeconds: number;
  alreadyFreeSecondsInCall: number;
  alreadyChargedRs: number;
  alreadyEarnedRs: number;
  alreadyAppCommissionRs?: number;
}): {
  deltaRs: number;
  listenerDeltaRs: number;
  appCommissionDeltaRs: number;
  freeSecondsDelta: number;
  nextBilledSeconds: number;
  nextFreeSecondsInCall: number;
  nextUserFreeSecondsUsed: number;
  nextTotalChargedRs: number;
  nextListenerEarnedRs: number;
  nextAppCommissionRs: number;
  nextCallerBalanceRs: number;
  freeAllowanceJustExhausted: boolean;
  depleted: boolean;
} {
  const cleanTarget = Math.max(
    params.alreadyBilledSeconds,
    Math.floor(params.targetTotalSeconds),
  );
  const stepSeconds = Math.max(0, cleanTarget - params.alreadyBilledSeconds);
  const remainingUserFreeSecs = Math.max(
    0,
    FREE_CALL_SECONDS_ALLOWANCE - Math.max(0, Math.floor(params.userFreeSecondsUsed)),
  );
  const freeSecondsDelta = Math.min(stepSeconds, remainingUserFreeSecs);
  const paidStepSeconds = stepSeconds - freeSecondsDelta;
  const nextFreeSecondsInCall = params.alreadyFreeSecondsInCall + freeSecondsDelta;
  const nextUserFreeSecondsUsed = Math.min(
    FREE_CALL_SECONDS_ALLOWANCE,
    Math.max(0, Math.floor(params.userFreeSecondsUsed)) + freeSecondsDelta,
  );
  const freeAllowanceJustExhausted =
    freeSecondsDelta > 0 && nextUserFreeSecondsUsed >= FREE_CALL_SECONDS_ALLOWANCE;

  const ratePerMin = getRatePerMinute(params.callType, params.ratePerMin);
  const alreadyPaidSeconds = Math.max(
    0,
    params.alreadyBilledSeconds - params.alreadyFreeSecondsInCall,
  );
  const targetPaidSeconds = alreadyPaidSeconds + paidStepSeconds;
  const targetPaidRs = roundRs((targetPaidSeconds * ratePerMin) / 60);
  const rawDelta = roundRs(Math.max(0, targetPaidRs - params.alreadyChargedRs));
  const affordableDelta = roundRs(
    Math.min(Math.max(0, params.callerBalanceRs), rawDelta),
  );
  const nextCallerBalanceRs = roundRs(
    Math.max(0, params.callerBalanceRs - affordableDelta),
  );
  const depleted =
    (rawDelta > 0 && nextCallerBalanceRs <= 0.01 && affordableDelta < rawDelta) ||
    (freeAllowanceJustExhausted && nextCallerBalanceRs < ratePerMin / 60);

  const nextTotalChargedRs = roundRs(params.alreadyChargedRs + affordableDelta);
  const split = calculateDynamicCommissionSplit(nextTotalChargedRs, params.commission);
  const listenerDeltaRs = roundRs(Math.max(0, split.listenerShareRs - params.alreadyEarnedRs));
  const appCommissionDeltaRs = roundRs(
    Math.max(0, split.appCommissionRs - (params.alreadyAppCommissionRs ?? 0)),
  );

  return {
    deltaRs: affordableDelta,
    listenerDeltaRs,
    appCommissionDeltaRs,
    freeSecondsDelta,
    nextBilledSeconds: cleanTarget,
    nextFreeSecondsInCall,
    nextUserFreeSecondsUsed,
    nextTotalChargedRs,
    nextListenerEarnedRs: split.listenerShareRs,
    nextAppCommissionRs: split.appCommissionRs,
    nextCallerBalanceRs,
    freeAllowanceJustExhausted,
    depleted,
  };
}

/**
 * Feature 4: Mutual Block Check.
 */
export function isPairBlocked(
  userA?: Pick<LikeUser, 'id' | 'blockedUserIds'> | null,
  userB?: Pick<LikeUser, 'id' | 'blockedUserIds'> | null,
): boolean {
  if (!userA || !userB) return false;
  const aBlocksB = (userA.blockedUserIds || []).includes(userB.id);
  const bBlocksA = (userB.blockedUserIds || []).includes(userA.id);
  return aBlocksB || bBlocksA;
}

/**
 * Feature 2 & 3: 1-to-1 Paid Chat Evaluation & Send.
 */
export type SendChatDecision =
  | {
      ok: true;
      isFree: boolean;
      priceRs: number;
      nextFreeChatCount: number;
      nextPaidChatCount: number;
      nextUserBalanceRs: number;
      listenerEarnedRs: number;
      adminCommissionRs: number;
      message: DirectChatMessage;
      earning?: ChatEarningRecord;
    }
  | {
      ok: false;
      code:
        | 'SAFETY_BLOCKED'
        | 'PEER_BLOCKED'
        | 'LISTENER_SUSPENDED'
        | 'INSUFFICIENT_BALANCE';
      error: string;
    };

export function evaluateAndApplyDirectChatSend(params: {
  chat: DirectChatRecord;
  sender: LikeUser;
  userAccount: LikeUser;
  listener: ListenerApplication;
  text: string;
  confirmPaid?: boolean;
  commission?: Partial<CommissionConfig> | null;
  nowMs?: number;
  messageId?: string;
}): SendChatDecision {
  const nowMs = params.nowMs ?? Date.now();
  const senderRole: 'user' | 'listener' =
    params.sender.id === params.listener.userId ? 'listener' : 'user';

  if ((params.listener.status ?? 'active') !== 'active') {
    return {
      ok: false,
      code: 'LISTENER_SUSPENDED',
      error: 'Listener is currently unavailable.',
    };
  }

  const safety = validateMessageSafety(params.text);
  if (!safety.allowed) {
    return {
      ok: false,
      code: 'SAFETY_BLOCKED',
      error: safety.popupMessage || PHONE_BLOCK_POPUP_MESSAGE,
    };
  }

  if (
    (params.userAccount.blockedUserIds || []).includes(params.listener.userId) ||
    (params.userAccount.blockedUserIds || []).includes(params.listener.id)
  ) {
    return {
      ok: false,
      code: 'PEER_BLOCKED',
      error: 'Messaging is unavailable because one user blocked the other.',
    };
  }

  // Listener is always free
  if (senderRole === 'listener') {
    const msgId = params.messageId || `msg_${nowMs}_${Math.random().toString(36).slice(2, 6)}`;
    return {
      ok: true,
      isFree: true,
      priceRs: 0,
      nextFreeChatCount: params.chat.freeChatCount,
      nextPaidChatCount: params.chat.paidChatCount,
      nextUserBalanceRs: params.userAccount.balanceRs,
      listenerEarnedRs: 0,
      adminCommissionRs: 0,
      message: {
        id: msgId,
        senderId: params.sender.id,
        senderRole: 'listener',
        kind: 'text',
        text: params.text.trim(),
        isFree: true,
        priceRs: 0,
        timestampMs: nowMs,
      },
    };
  }

  // User side: first 3 messages free per User-Listener pair
  if (params.chat.freeChatCount < CHAT_FREE_MESSAGE_LIMIT) {
    const msgId = params.messageId || `msg_${nowMs}_${Math.random().toString(36).slice(2, 6)}`;
    return {
      ok: true,
      isFree: true,
      priceRs: 0,
      nextFreeChatCount: params.chat.freeChatCount + 1,
      nextPaidChatCount: params.chat.paidChatCount,
      nextUserBalanceRs: params.userAccount.balanceRs,
      listenerEarnedRs: 0,
      adminCommissionRs: 0,
      message: {
        id: msgId,
        senderId: params.sender.id,
        senderRole: 'user',
        kind: 'text',
        text: params.text.trim(),
        isFree: true,
        priceRs: 0,
        timestampMs: nowMs,
      },
    };
  }

  // 4th+ message for User: auto-deduct Rs.1.50/msg (no extra confirmation popup)
  if (roundRs(Number(params.userAccount.balanceRs) || 0) < CHAT_PAID_MESSAGE_PRICE_RS) {
    return {
      ok: false,
      code: 'INSUFFICIENT_BALANCE',
      error: WALLET_LOW_CHAT_MESSAGE,
    };
  }

  const msgId = params.messageId || `msg_${nowMs}_${Math.random().toString(36).slice(2, 6)}`;
  const split = calculatePaidChatCommissionSplit(CHAT_PAID_MESSAGE_PRICE_RS);
  const earning: ChatEarningRecord = {
    id: `ce_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
    chatId: params.chat.id,
    userId: params.userAccount.id,
    listenerId: params.listener.id,
    messageId: msgId,
    amountRs: CHAT_PAID_MESSAGE_PRICE_RS,
    listenerEarnedRs: split.listenerShareRs,
    adminCommissionRs: split.appCommissionRs,
    listenerPercent: split.listenerPercent,
    adminPercent: split.adminPercent,
    createdAtMs: nowMs,
  };

  return {
    ok: true,
    isFree: false,
    priceRs: CHAT_PAID_MESSAGE_PRICE_RS,
    nextFreeChatCount: params.chat.freeChatCount,
    nextPaidChatCount: params.chat.paidChatCount + 1,
    nextUserBalanceRs: roundRs(
      (Number(params.userAccount.balanceRs) || 0) - CHAT_PAID_MESSAGE_PRICE_RS,
    ),
    listenerEarnedRs: split.listenerShareRs,
    adminCommissionRs: split.appCommissionRs,
    message: {
      id: msgId,
      senderId: params.sender.id,
      senderRole: 'user',
      kind: 'text',
      text: params.text.trim(),
      isFree: false,
      priceRs: CHAT_PAID_MESSAGE_PRICE_RS,
      timestampMs: nowMs,
    },
    earning,
  };
}

export function calculatePaidChatCommissionSplit(amountRs: number): {
  listenerPercent: number;
  adminPercent: number;
  listenerShareRs: number;
  appCommissionRs: number;
} {
  const cleanAmount = roundRs(Math.max(0, amountRs));
  const listenerShareRs = roundRs(
    (cleanAmount * CHAT_LISTENER_COMMISSION_PERCENT) / 100,
  );
  const appCommissionRs = roundRs(Math.max(0, cleanAmount - listenerShareRs));
  return {
    listenerPercent: CHAT_LISTENER_COMMISSION_PERCENT,
    adminPercent: CHAT_ADMIN_COMMISSION_PERCENT,
    listenerShareRs,
    appCommissionRs,
  };
}

export type SendChatGiftDecision =
  | {
      ok: true;
      gift: VirtualGift;
      nextSenderBalanceRs: number;
      listenerEarnedRs: number;
      adminCommissionRs: number;
      message: DirectChatMessage;
      earning: ChatEarningRecord;
    }
  | {
      ok: false;
      code:
        | 'INVALID_GIFT'
        | 'PEER_BLOCKED'
        | 'LISTENER_SUSPENDED'
        | 'INSUFFICIENT_BALANCE';
      error: string;
    };

export function isGiftChatEarning(
  earning: Pick<ChatEarningRecord, 'id' | 'messageId' | 'kind'>,
): boolean {
  return (
    earning.kind === 'gift' ||
    earning.id.startsWith('ge_') ||
    earning.messageId.startsWith('gift_')
  );
}

export function resolveGiftMetadataFromEarning(
  earning: Pick<
    ChatEarningRecord,
    'giftId' | 'giftName' | 'giftEmoji' | 'amountRs'
  >,
): { name: string; emoji: string } {
  const matched =
    (earning.giftId
      ? VIRTUAL_GIFTS.find((g) => g.id === earning.giftId)
      : undefined) || VIRTUAL_GIFTS.find((g) => g.priceRs === earning.amountRs);
  return {
    name: earning.giftName || matched?.nameEn || 'Gift',
    emoji: earning.giftEmoji || matched?.emoji || '🎁',
  };
}

export function formatListenerGiftEarningLabel(
  giftName: string,
  amountRs: number,
  listenerEarnedRs: number,
): string {
  const cleanName = giftName.trim() || 'Gift';
  const cleanTitle = cleanName.toLowerCase().endsWith('gift')
    ? cleanName
    : `${cleanName} Gift`;
  return `${cleanTitle} ₹${formatRs(amountRs)} - You got ₹${roundRs(listenerEarnedRs).toFixed(2)} (100%)`;
}

export function evaluateAndApplyChatGiftPure(params: {
  chat: DirectChatRecord;
  sender: LikeUser;
  userAccount: LikeUser;
  listener: ListenerApplication;
  giftId: string;
  giftOverride?: VirtualGift;
  commission?: Partial<CommissionConfig> | null;
  nowMs?: number;
  messageId?: string;
}): SendChatGiftDecision {
  const nowMs = params.nowMs ?? Date.now();
  const gift =
    params.giftOverride && params.giftOverride.priceRs > 0
      ? params.giftOverride
      : VIRTUAL_GIFTS.find((g) => g.id === params.giftId);
  if (!gift) {
    return {
      ok: false,
      code: 'INVALID_GIFT',
      error: 'Gift not found.',
    };
  }
  if (params.sender.id === params.listener.userId) {
    return {
      ok: false,
      code: 'INVALID_GIFT',
      error: 'You cannot send a gift to yourself.',
    };
  }
  if ((params.listener.status ?? 'active') !== 'active') {
    return {
      ok: false,
      code: 'LISTENER_SUSPENDED',
      error: 'Host is currently unavailable.',
    };
  }
  if (
    (params.userAccount.blockedUserIds || []).includes(params.listener.userId) ||
    (params.userAccount.blockedUserIds || []).includes(params.listener.id)
  ) {
    return {
      ok: false,
      code: 'PEER_BLOCKED',
      error: 'Messaging is unavailable because one user blocked the other.',
    };
  }
  if (roundRs(params.sender.balanceRs) < gift.priceRs) {
    return {
      ok: false,
      code: 'INSUFFICIENT_BALANCE',
      error: WALLET_LOW_GIFT_MESSAGE,
    };
  }

  const senderRole: 'user' | 'listener' =
    params.sender.id === params.listener.userId ? 'listener' : 'user';
  const msgId =
    params.messageId || `gift_${nowMs}_${Math.random().toString(36).slice(2, 6)}`;

  // Gifts are a 100% Tip to Listener — NO commission on Gifts (Admin gets ₹0)
  const giftAmountRs = roundRs(gift.priceRs);
  const listenerEarnedRs = giftAmountRs;
  const adminCommissionRs = 0;

  const earning: ChatEarningRecord = {
    id: `ge_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
    chatId: params.chat.id,
    userId: params.sender.id,
    listenerId: params.listener.id,
    messageId: msgId,
    kind: 'gift',
    giftId: gift.id,
    giftName: gift.nameEn,
    giftEmoji: gift.emoji,
    amountRs: giftAmountRs,
    listenerEarnedRs,
    adminCommissionRs,
    listenerPercent: 100,
    adminPercent: 0,
    createdAtMs: nowMs,
  };

  return {
    ok: true,
    gift,
    nextSenderBalanceRs: roundRs(params.sender.balanceRs - giftAmountRs),
    listenerEarnedRs,
    adminCommissionRs,
    message: {
      id: msgId,
      senderId: params.sender.id,
      senderRole,
      kind: 'gift',
      giftId: gift.id,
      giftEmoji: gift.emoji,
      giftName: gift.nameEn,
      giftCoins: gift.coins,
      text: `${gift.emoji} ${gift.nameEn} (${gift.coins} Coins · ₹${gift.priceRs})`,
      isFree: false,
      priceRs: giftAmountRs,
      timestampMs: nowMs,
    },
    earning,
  };
}

/**
 * Feature 5: Rating Update & Low Rating Warning (< 2.5).
 */
export function applyRatingToListenerPure(params: {
  listener: ListenerApplication;
  stars: number;
  comment?: string;
}):
  | {
      ok: true;
      listener: ListenerApplication;
      avgRating: number;
      lowRatingWarning: boolean;
    }
  | { ok: false; error: string } {
  const stars = Math.round(Number(params.stars));
  if (!Number.isFinite(stars) || stars < 1 || stars > 5) {
    return { ok: false, error: 'Rating must be between 1 and 5 stars.' };
  }
  const cleanComment = String(params.comment ?? '').trim();
  if (cleanComment) {
    const safety = validateMessageSafety(cleanComment);
    if (!safety.allowed) {
      return {
        ok: false,
        error: safety.popupMessage || PHONE_BLOCK_POPUP_MESSAGE,
      };
    }
  }

  const prevCount = Math.max(0, params.listener.ratingCount ?? 0);
  const prevTotal =
    typeof params.listener.totalRating === 'number'
      ? params.listener.totalRating
      : roundRs((params.listener.avgRating ?? params.listener.rating ?? 0) * prevCount);
  const nextCount = prevCount + 1;
  const nextTotal = roundRs(prevTotal + stars);
  const nextAvg = Math.round((nextTotal / nextCount) * 10) / 10;

  return {
    ok: true,
    avgRating: nextAvg,
    lowRatingWarning: nextAvg < LOW_RATING_WARNING_THRESHOLD,
    listener: {
      ...params.listener,
      totalRating: nextTotal,
      ratingCount: nextCount,
      avgRating: nextAvg,
      rating: nextAvg,
    },
  };
}

/**
 * Feature 9: Admin Withdraw Decision (Pending -> Approved / Rejected).
 * Reject returns amountRs back to listener wallet!
 */
export function processWithdrawDecisionPure(params: {
  withdraw: WithdrawRecord;
  listener: ListenerApplication;
  decision: 'Approved' | 'Rejected';
  nowMs?: number;
}):
  | {
      ok: true;
      withdraw: WithdrawRecord;
      listener: ListenerApplication;
      notification: Omit<UserNotification, 'id'>;
    }
  | { ok: false; error: string } {
  const nowMs = params.nowMs ?? Date.now();
  if (params.withdraw.status !== 'Pending') {
    return {
      ok: false,
      error: `Withdraw request is already ${params.withdraw.status}.`,
    };
  }

  if (params.decision === 'Approved') {
    const netRs =
      typeof params.withdraw.netAmountRs === 'number'
        ? params.withdraw.netAmountRs
        : params.withdraw.amountRs;
    return {
      ok: true,
      withdraw: {
        ...params.withdraw,
        status: 'Approved',
      },
      listener: {
        ...params.listener,
        updatedAtMs: nowMs,
      },
      notification: {
        userId: params.listener.userId,
        title: 'Withdraw Approved',
        message: `Rs.${formatRs(netRs)} sent to UPI ${params.withdraw.upiId}.`,
        kind: 'payout',
        type: 'withdraw',
        targetTab: 'wallet',
        read: false,
        createdAtMs: nowMs,
      },
    };
  }

  // Rejected -> return deducted amount back to listener's availableEarningsRs
  return {
    ok: true,
    withdraw: {
      ...params.withdraw,
      status: 'Rejected',
    },
    listener: {
      ...params.listener,
      availableEarningsRs: roundRs(
        (params.listener.availableEarningsRs || 0) + params.withdraw.amountRs,
      ),
      withdrawnRs: roundRs(
        Math.max(0, (params.listener.withdrawnRs || 0) - params.withdraw.amountRs),
      ),
      updatedAtMs: nowMs,
    },
    notification: {
      userId: params.listener.userId,
      title: 'Withdraw Rejected',
      message: `Rs.${formatRs(params.withdraw.amountRs)} returned to your wallet. Check UPI & retry.`,
      kind: 'rejected',
      type: 'withdraw',
      targetTab: 'wallet',
      read: false,
      createdAtMs: nowMs,
    },
  };
}

/**
 * Feature 10: Admin Block / Unblock / Auto-Unblock + Countdown.
 */
export function blockListenerPure(params: {
  listener: ListenerApplication;
  duration: Exclude<ListenerBlockDuration, ''>;
  reason: string;
  adminId: string;
  nowMs?: number;
}): ListenerApplication {
  const nowMs = params.nowMs ?? Date.now();
  const blockedUntilMs =
    params.duration === 'Permanent'
      ? null
      : nowMs + BLOCK_DURATION_MS[params.duration];
  const nextStatus =
    params.duration === 'Permanent' ? 'blocked_permanent' : 'blocked_temp';
  const entry = {
    action: 'blocked' as const,
    duration: params.duration,
    reason: params.reason.trim() || 'Policy violation',
    by: params.adminId,
    timestampMs: nowMs,
  };

  return {
    ...params.listener,
    isLive: false,
    status: nextStatus,
    blockReason: entry.reason,
    blockDuration: params.duration,
    blockedAtMs: nowMs,
    blockedUntilMs,
    blockedBy: params.adminId,
    blockHistory: [entry, ...(params.listener.blockHistory || [])],
    updatedAtMs: nowMs,
  };
}

export function unblockListenerPure(params: {
  listener: ListenerApplication;
  adminId: string;
  reason?: string;
  nowMs?: number;
  auto?: boolean;
}): ListenerApplication {
  const nowMs = params.nowMs ?? Date.now();
  const entry = {
    action: params.auto ? ('auto_unblocked' as const) : ('unblocked' as const),
    duration: '' as const,
    reason: params.reason || (params.auto ? 'Temporary block expired' : 'Unblocked by Admin'),
    by: params.adminId,
    timestampMs: nowMs,
  };

  return {
    ...params.listener,
    status: 'active',
    blockReason: '',
    blockDuration: '',
    blockedAtMs: null,
    blockedUntilMs: null,
    blockedBy: '',
    blockHistory: [entry, ...(params.listener.blockHistory || [])],
    updatedAtMs: nowMs,
  };
}

export function autoUnblockExpiredListeners(
  listeners: readonly ListenerApplication[],
  nowMs: number = Date.now(),
): { listeners: ListenerApplication[]; changed: boolean; unblockedUserIds: string[] } {
  let changed = false;
  const unblockedUserIds: string[] = [];
  const next = listeners.map((listener) => {
    if (
      listener.status === 'blocked_temp' &&
      typeof listener.blockedUntilMs === 'number' &&
      nowMs >= listener.blockedUntilMs
    ) {
      changed = true;
      unblockedUserIds.push(listener.userId);
      return unblockListenerPure({
        listener,
        adminId: 'system',
        nowMs,
        auto: true,
      });
    }
    return listener;
  });
  return { listeners: next, changed, unblockedUserIds };
}

export function formatBlockCountdown(
  blockedUntilMs?: number | null,
  nowMs: number = Date.now(),
): string {
  if (!blockedUntilMs || !Number.isFinite(blockedUntilMs)) {
    return 'Permanent';
  }
  const diff = Math.max(0, blockedUntilMs - nowMs);
  if (diff === 0) return 'Expiring now';
  const totalMinutes = Math.floor(diff / 60000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const mins = totalMinutes % 60;
  if (days > 0) return `${days}d ${hours}h ${mins}m left`;
  if (hours > 0) return `${hours}h ${mins}m left`;
  return `${Math.max(1, mins)}m left`;
}

/**
 * Helper to create a notification respecting block and notification toggle rules (Feature 11).
 */
export function buildUserNotificationIfAllowed(params: {
  recipient: LikeUser;
  senderUserId?: string;
  title: string;
  message: string;
  type: NonNullable<UserNotification['type']>;
  targetTab: NonNullable<UserNotification['targetTab']>;
  targetId?: string;
  kind?: UserNotification['kind'];
  nowMs?: number;
}): UserNotification | null {
  if (params.recipient.notificationsEnabled === false) {
    return null;
  }
  if (
    params.senderUserId &&
    (params.recipient.blockedUserIds || []).includes(params.senderUserId)
  ) {
    return null;
  }
  const nowMs = params.nowMs ?? Date.now();
  return {
    id: `notif_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
    userId: params.recipient.id,
    title: params.title,
    message: params.message,
    kind: params.kind || 'info',
    type: params.type,
    targetTab: params.targetTab,
    targetId: params.targetId,
    read: false,
    createdAtMs: nowMs,
  };
}

export function updateAppConfigAndKeepHistoricalEarnings(
  state: LikeAppState,
  nextCommission: { listenerPercent: number; adminPercent: number },
  adminId: string,
  nowMs: number = Date.now(),
): LikeAppState {
  return {
    ...state,
    appConfig: {
      listenerPercent: nextCommission.listenerPercent,
      adminPercent: nextCommission.adminPercent,
      updatedAtMs: nowMs,
      updatedBy: adminId,
    },
  };
}
