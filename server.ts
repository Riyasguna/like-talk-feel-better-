import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import { WebSocket, WebSocketServer } from 'ws';
import { createAgoraTokenRouter } from './src/utils/agoraTokenServerCore.ts';
import {
  FREE_CALL_SECONDS_ALLOWANCE,
  applyCallBillingWithFreeMinutesPure,
  applyRatingToListenerPure,
  autoUnblockExpiredListeners,
  blockListenerPure,
  buildUserNotificationIfAllowed,
  evaluateAndApplyChatGiftPure,
  evaluateAndApplyDirectChatSend,
  grantNewUserWelcomeBonus,
  isPairBlocked,
  maskIdProofNumber,
  normalizeCommissionConfig,
  processWithdrawDecisionPure,
  redactListenerIdFields,
  unblockListenerPure,
  updateAppConfigAndKeepHistoricalEarnings,
  validateCommissionSplit,
} from './src/utils/chatAndSafety.ts';
import {
  TOTAL_CALL_RING_MS,
  buildTenSecondFailoverPlan,
  evaluateRingingFailoverStep,
  pickEligibleFailoverListeners,
} from './src/utils/callFailover.ts';
import { isValidClientCallId } from './src/utils/fastCallConnect.ts';
import { isValidClientWithdrawId } from './src/utils/fastWithdraw.ts';
import {
  LIKE_DATA_GVIZ_URL,
  LIKE_DATA_SHEET_NAME,
  LIKE_DATA_SPREADSHEET_ID,
  parseGvizSheetUsers,
  type SheetUserProfile,
} from './src/utils/googleSheetSync.ts';
import {
  CASHFREE_API_VERSION,
  buildSafeCashfreeReturnUrl,
  evaluateCashfreeOrderVerification,
  getCashfreeApiBase,
  normalizeCashfreeMode,
  normalizeCashfreePaymentMethod,
  sanitizeCashfreeCustomerId,
  sanitizeCashfreePhone,
} from './src/utils/cashfreePayment.ts';
import {
  ADMIN_OWNER_EMAIL,
  ADMIN_OWNER_PHONE,
  AUDIO_RATE_PER_MIN,
  RECHARGE_PACKS,
  canListenerGoLive,
  createInitialLikeAppState,
  evaluateListenerEligibility,
  formatLanguagesDisplay,
  formatRs,
  isRiyasOwnerAdmin,
  isValidTenDigitPhone,
  isValidUpiId,
  normalizeLanguagesArray,
  normalizePersonName,
  normalizeTenDigitPhone,
  normalizeUserNotifications,
  resolveListenerAvailability,
  resolveListenerRates,
  roundRs,
  sanitizeAndDeduplicateState,
  validateAndComputeWithdraw,
  validateAndNormalizeListenerRates,
  type CallHistoryEntry,
  type CallSessionRecord,
  type CallType,
  type IdProofType,
  type LikeAppState,
  type LikeUser,
  type ListenerApplication,
  type ListenerBlockDuration,
  type PaymentRecord,
  type ReportReason,
  type WithdrawRecord,
} from './src/utils/likeAppCore.ts';

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.resolve(process.cwd(), '.data');
const STATE_FILE = path.join(DATA_DIR, 'like-app-state.json');

const CASHFREE_ENV = normalizeCashfreeMode(process.env.CASHFREE_ENV);
const CASHFREE_APP_ID = (process.env.CASHFREE_APP_ID || '').trim();
const CASHFREE_SECRET_KEY = (process.env.CASHFREE_SECRET_KEY || '').trim();

const pendingCashfreeOrders = new Map<
  string,
  {
    orderId: string;
    cfOrderId?: string;
    userId: string;
    packId: string;
    amountRs: number;
    createdAtMs: number;
  }
>();

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function loadPersistedState(): LikeAppState {
  ensureDataDir();
  try {
    if (fs.existsSync(STATE_FILE)) {
      const raw = fs.readFileSync(STATE_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<LikeAppState>;
      const loaded: LikeAppState = {
        users: Array.isArray(parsed.users) ? parsed.users : [],
        listeners: Array.isArray(parsed.listeners) ? parsed.listeners : [],
        calls: Array.isArray(parsed.calls) ? parsed.calls : [],
        callHistory: Array.isArray(parsed.callHistory) ? parsed.callHistory : [],
        rooms: Array.isArray(parsed.rooms) ? parsed.rooms : [],
        payments: Array.isArray(parsed.payments) ? parsed.payments : [],
        withdraws: Array.isArray(parsed.withdraws) ? parsed.withdraws : [],
        totalAppCommissionRs:
          typeof parsed.totalAppCommissionRs === 'number'
            ? roundRs(parsed.totalAppCommissionRs)
            : 0,
        appConfig: normalizeCommissionConfig(parsed.appConfig),
        chats: Array.isArray(parsed.chats) ? parsed.chats : [],
        chatEarnings: Array.isArray(parsed.chatEarnings) ? parsed.chatEarnings : [],
        reports: Array.isArray(parsed.reports) ? parsed.reports : [],
      };
      const cleaned = sanitizeAndDeduplicateState(loaded);
      if (cleaned.changed) {
        try {
          fs.writeFileSync(STATE_FILE, JSON.stringify(cleaned.state), 'utf8');
        } catch {
          // Ignore disk write failure during cleanup
        }
      }
      return cleaned.state;
    }
  } catch {
    // Fallback to clean state
  }
  return createInitialLikeAppState();
}

let appState: LikeAppState = loadPersistedState();

let persistInFlight = false;
let persistDirty = false;

function flushStateAsync(): void {
  if (persistInFlight) {
    persistDirty = true;
    return;
  }
  persistInFlight = true;
  persistDirty = false;
  ensureDataDir();
  const snapshotJson = JSON.stringify(appState);
  void fs.promises
    .writeFile(STATE_FILE, snapshotJson, 'utf8')
    .catch(() => {
      // Ignore transient disk write errors
    })
    .finally(() => {
      persistInFlight = false;
      if (persistDirty) {
        flushStateAsync();
      }
    });
}

function persistState(): void {
  flushStateAsync();
}

function upsertHistoryForCall(
  call: CallSessionRecord,
  endedReason: CallHistoryEntry['endedReason'],
  timestampMs: number = Date.now(),
): void {
  const caller = appState.users.find((u) => u.id === call.callerUserId);
  const listener = appState.listeners.find((l) => l.id === call.listenerId);
  const neverAnswered = !call.acceptedAtMs;
  if (neverAnswered) {
    call.billedSeconds = 0;
    call.freeSecondsUsed = 0;
    call.totalChargedRs = 0;
    call.listenerEarnedRs = 0;
    call.appCommissionRs = 0;
  }
  const existingIdx = appState.callHistory.findIndex((h) => h.callId === call.id);
  const entry: CallHistoryEntry = {
    id: existingIdx >= 0 ? appState.callHistory[existingIdx].id : `ch_${call.id}`,
    callId: call.id,
    callerUserId: call.callerUserId,
    callerName: call.callerName,
    ...(call.callerPhotoUrl || caller?.photoUrl
      ? { callerPhotoUrl: call.callerPhotoUrl || caller?.photoUrl }
      : {}),
    listenerId: call.listenerId,
    listenerName: call.listenerName,
    ...(call.listenerPhotoUrl || listener?.profilePhotoUrl
      ? { listenerPhotoUrl: call.listenerPhotoUrl || listener?.profilePhotoUrl }
      : {}),
    callType: call.callType,
    ...(typeof call.ratePerMin === 'number' ? { ratePerMin: call.ratePerMin } : {}),
    durationSeconds: neverAnswered ? 0 : call.billedSeconds,
    chargedRs: neverAnswered ? 0 : call.totalChargedRs,
    listenerEarnedRs: neverAnswered ? 0 : call.listenerEarnedRs,
    appCommissionRs: neverAnswered ? 0 : (call.appCommissionRs ?? 0),
    endedReason,
    timestampMs,
  };
  if (existingIdx >= 0) {
    appState.callHistory[existingIdx] = entry;
  } else {
    appState.callHistory.unshift(entry);
    appState.callHistory = appState.callHistory.slice(0, 100);
  }
}

interface PendingOtpChallenge {
  phone: string;
  otp: string;
  expiresAtMs: number;
}

const pendingOtpChallenges = new Map<string, PendingOtpChallenge>();
const internalGoogleUserIndex = new Map<string, string>(); // googleUid -> userId
const pendingOfflineTimers = new Map<string, NodeJS.Timeout>();

function cancelPendingOfflineTimer(userId: string): void {
  const existingTimer = pendingOfflineTimers.get(userId);
  if (existingTimer) {
    clearTimeout(existingTimer);
    pendingOfflineTimers.delete(userId);
  }
}

function markUserOfflineInState(
  userId: string,
  options: { endCallsAndRooms?: boolean; clearLive?: boolean } = {},
): boolean {
  const user = appState.users.find((u) => u.id === userId);
  if (!user) return false;
  const nowMs = Date.now();
  let mutated = false;

  if (user.isOnline !== false) {
    user.isOnline = false;
    mutated = true;
  }
  user.lastSeenMs = nowMs;
  user.updatedAtMs = nowMs;

  if (options.endCallsAndRooms) {
    if (user.activeCallId) {
      user.activeCallId = null;
      mutated = true;
    }
    for (const call of appState.calls) {
      if (
        (call.callerUserId === userId || call.listenerUserId === userId) &&
        (call.status === 'ringing' ||
          call.status === 'active' ||
          call.status === 'reconnecting')
      ) {
        const wasRinging = call.status === 'ringing';
        call.status = wasRinging ? 'declined' : 'ended';
        call.endedAtMs = nowMs;
        upsertHistoryForCall(
          call,
          wasRinging ? 'declined' : 'ended_by_user',
          nowMs,
        );
        const caller = appState.users.find((u) => u.id === call.callerUserId);
        const callee = appState.users.find((u) => u.id === call.listenerUserId);
        if (caller) caller.activeCallId = null;
        if (callee) callee.activeCallId = null;
        mutated = true;
      }
    }
    for (const room of appState.rooms) {
      const beforeCount = room.participants.length;
      room.participants = room.participants.filter((p) => p.userId !== userId);
      if (room.participants.length !== beforeCount) mutated = true;
      if (room.hostUserId === userId && room.isActive) {
        room.isActive = false;
        mutated = true;
      }
    }
  }

  if (options.clearLive) {
    const listener = appState.listeners.find((l) => l.userId === userId);
    if (listener && listener.isLive) {
      listener.isLive = false;
      listener.updatedAtMs = nowMs;
      mutated = true;
    }
  }

  return mutated;
}

function stripPrivateUserFields(user: LikeUser): LikeUser {
  const rec = user as LikeUser & { email?: string; password?: string };
  const { email: _em, password: _pw, ...safe } = rec;
  return {
    ...safe,
    authProvider: safe.authProvider || 'phone',
    profileCompleted:
      typeof safe.profileCompleted === 'boolean' ? safe.profileCompleted : true,
  };
}

function sanitizePublicState(): LikeAppState {
  return {
    ...appState,
    users: appState.users.map(stripPrivateUserFields),
    listeners: appState.listeners.map((l) => redactListenerIdFields(l, 'admin')),
    appConfig: normalizeCommissionConfig(appState.appConfig),
    chats: Array.isArray(appState.chats) ? appState.chats : [],
    chatEarnings: Array.isArray(appState.chatEarnings) ? appState.chatEarnings : [],
    reports: Array.isArray(appState.reports) ? appState.reports : [],
  };
}

function pushUserNotification(
  recipient: LikeUser | undefined,
  params: Omit<Parameters<typeof buildUserNotificationIfAllowed>[0], 'recipient'>,
): void {
  if (!recipient) return;
  const notif = buildUserNotificationIfAllowed({
    recipient,
    ...params,
  });
  if (!notif) return;
  recipient.notifications = [notif, ...(recipient.notifications || [])].slice(0, 80);
}

const wsClients = new Set<WebSocket>();

function broadcastState(eventType: string = 'state:sync'): void {
  persistState();
  const payload = JSON.stringify({
    type: eventType,
    state: sanitizePublicState(),
    serverTimeMs: Date.now(),
  });
  for (const client of wsClients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(payload);
    }
  }
}

// Authoritative per-second call billing, 1-min free first call metering, & auto-unblock tick
setInterval(() => {
  const nowMs = Date.now();
  let changed = false;

  const autoCheck = autoUnblockExpiredListeners(appState.listeners, nowMs);
  if (autoCheck.changed) {
    appState.listeners = autoCheck.listeners;
    for (const uid of autoCheck.unblockedUserIds) {
      const targetUser = appState.users.find((u) => u.id === uid);
      pushUserNotification(targetUser, {
        title: 'Account Unblocked',
        message: 'Your temporary block duration ended. You can go online again.',
        type: 'block',
        targetTab: 'profile',
        kind: 'approved',
        nowMs,
      });
    }
    changed = true;
  }

  for (const call of appState.calls) {
    if (call.status !== 'active' || !call.acceptedAtMs) continue;

    const caller = appState.users.find((u) => u.id === call.callerUserId);
    const listener = appState.listeners.find((l) => l.id === call.listenerId);
    if (!caller || !listener) continue;

    const callExt = call as CallSessionRecord & { freeSecondsUsed?: number };
    const targetSecs = call.billedSeconds + 1;
    const tick = applyCallBillingWithFreeMinutesPure({
      callerBalanceRs: caller.balanceRs,
      userFreeSecondsUsed: caller.freeMinutesUsed ?? 0,
      callType: call.callType,
      ratePerMin: call.ratePerMin,
      commission: appState.appConfig,
      targetTotalSeconds: targetSecs,
      alreadyBilledSeconds: call.billedSeconds,
      alreadyFreeSecondsInCall: callExt.freeSecondsUsed ?? 0,
      alreadyChargedRs: call.totalChargedRs,
      alreadyEarnedRs: call.listenerEarnedRs,
      alreadyAppCommissionRs: call.appCommissionRs ?? 0,
    });

    caller.balanceRs = tick.nextCallerBalanceRs;
    caller.freeMinutesUsed = tick.nextUserFreeSecondsUsed;
    caller.updatedAtMs = nowMs;

    if (tick.listenerDeltaRs > 0) {
      listener.totalEarningsRs = roundRs(
        listener.totalEarningsRs + tick.listenerDeltaRs,
      );
      listener.availableEarningsRs = roundRs(
        listener.availableEarningsRs + tick.listenerDeltaRs,
      );
      listener.updatedAtMs = nowMs;
    }

    if (tick.appCommissionDeltaRs > 0) {
      appState.totalAppCommissionRs = roundRs(
        (appState.totalAppCommissionRs ?? 0) + tick.appCommissionDeltaRs,
      );
    }

    call.billedSeconds = tick.nextBilledSeconds;
    callExt.freeSecondsUsed = tick.nextFreeSecondsInCall;
    call.totalChargedRs = tick.nextTotalChargedRs;
    call.listenerEarnedRs = tick.nextListenerEarnedRs;
    call.appCommissionRs = tick.nextAppCommissionRs;
    call.lastHeartbeatMs = nowMs;

    upsertHistoryForCall(call, 'ended_by_user', nowMs);
    changed = true;

    const ratePerSec = (call.ratePerMin ?? AUDIO_RATE_PER_MIN) / 60;
    if (
      tick.depleted ||
      (caller.freeMinutesUsed >= FREE_CALL_SECONDS_ALLOWANCE &&
        caller.balanceRs < Math.max(0.02, ratePerSec))
    ) {
      call.status = 'ended';
      call.endedAtMs = nowMs;
      upsertHistoryForCall(call, 'low_balance', nowMs);
    }
  }

  if (changed) {
    broadcastState('call:tick');
  }
}, 1000);

// Fast 250ms 10-second multi-listener ring failover scheduler (4s + 3s + 3s = 10s, 0 charge if unanswered)
setInterval(() => {
  const ringingCalls = appState.calls.filter((c) => c.status === 'ringing');
  if (ringingCalls.length === 0) return;

  const nowMs = Date.now();
  let switchedAny = false;
  let cutAny = false;

  for (const call of ringingCalls) {
    const queue = Array.isArray(call.failoverQueue) ? call.failoverQueue : [];
    const ringExpiresAtMs = call.ringExpiresAtMs ?? call.startedAtMs + TOTAL_CALL_RING_MS;
    const step = evaluateRingingFailoverStep({
      startedAtMs: call.startedAtMs,
      ringExpiresAtMs,
      nowMs,
      failoverQueue: queue,
      failoverIndex: call.failoverIndex ?? 0,
    });

    if (step.action === 'wait') continue;

    if (step.action === 'switch') {
      call.failoverQueue = step.nextQueue;
      call.failoverIndex = step.nextIndex;
      call.listenerId = step.nextTarget.listenerId;
      call.listenerUserId = step.nextTarget.listenerUserId;
      call.listenerName = step.nextTarget.listenerName;
      call.listenerPhotoUrl = step.nextTarget.listenerPhotoUrl;
      call.ratePerMin = step.nextTarget.ratePerMin;
      call.lastHeartbeatMs = nowMs;

      const prevListenerUser = appState.users.find(
        (u) => u.id === step.previousListenerUserId,
      );
      if (prevListenerUser && prevListenerUser.activeCallId === call.id) {
        prevListenerUser.activeCallId = null;
      }

      const nextListenerUser = appState.users.find(
        (u) => u.id === step.nextTarget.listenerUserId,
      );
      const caller = appState.users.find((u) => u.id === call.callerUserId);
      if (nextListenerUser) {
        nextListenerUser.activeCallId = call.id;
        pushUserNotification(nextListenerUser, {
          senderUserId: call.callerUserId,
          title: `${caller?.name || call.callerName} is calling`,
          message: `Incoming 1-to-1 ${call.callType} call`,
          type: 'call',
          targetTab: 'calls',
          targetId: call.id,
          kind: 'info',
          nowMs,
        });
      }
      switchedAny = true;
    } else if (step.action === 'cut') {
      call.failoverQueue = step.nextQueue;
      call.status = 'declined';
      call.endedReason = step.reason;
      call.endedAtMs = nowMs;
      call.billedSeconds = 0;
      call.freeSecondsUsed = 0;
      call.totalChargedRs = 0;
      call.listenerEarnedRs = 0;
      call.appCommissionRs = 0;

      const caller = appState.users.find((u) => u.id === call.callerUserId);
      if (caller && caller.activeCallId === call.id) {
        caller.activeCallId = null;
      }
      const listenerUser = appState.users.find((u) => u.id === call.listenerUserId);
      if (listenerUser && listenerUser.activeCallId === call.id) {
        listenerUser.activeCallId = null;
      }
      for (const target of step.nextQueue) {
        const u = appState.users.find((usr) => usr.id === target.listenerUserId);
        if (u && u.activeCallId === call.id) u.activeCallId = null;
      }
      upsertHistoryForCall(call, step.reason, nowMs);
      cutAny = true;
    }
  }

  if (cutAny) {
    broadcastState('call:no_answer');
  } else if (switchedAny) {
    broadcastState('call:failover');
  }
}, 250);

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '12mb', type: ['application/json', 'text/plain'] }));
  app.use(createAgoraTokenRouter(process.env));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, timeMs: Date.now() });
  });

  app.get('/api/state', (_req, res) => {
    res.json({ state: sanitizePublicState(), serverTimeMs: Date.now() });
  });

  let likeDataSheetCache: {
    users: SheetUserProfile[];
    fetchedAtMs: number;
  } | null = null;

  app.get('/api/sheets/like-data', async (req, res) => {
    const forceRefresh = String(req.query.refresh ?? '') === '1';
    const nowMs = Date.now();
    if (
      !forceRefresh &&
      likeDataSheetCache &&
      nowMs - likeDataSheetCache.fetchedAtMs < 60_000
    ) {
      res.json({
        ok: true,
        users: likeDataSheetCache.users,
        fetchedAtMs: likeDataSheetCache.fetchedAtMs,
        sheetName: LIKE_DATA_SHEET_NAME,
        spreadsheetId: LIKE_DATA_SPREADSHEET_ID,
        cached: true,
      });
      return;
    }

    try {
      let rawText = '';
      let lastErr: unknown = null;
      for (let attempt = 0; attempt < 2; attempt += 1) {
        try {
          const upstream = await fetch(LIKE_DATA_GVIZ_URL, {
            signal: AbortSignal.timeout(10_000),
            headers: {
              Accept: 'application/json, text/plain, */*',
            },
          });
          if (!upstream.ok) {
            throw new Error(`Google Sheet responded with HTTP ${upstream.status}`);
          }
          rawText = await upstream.text();
          lastErr = null;
          break;
        } catch (attemptErr) {
          lastErr = attemptErr;
        }
      }
      if (lastErr) {
        throw lastErr;
      }
      const parsedUsers = parseGvizSheetUsers(rawText);
      likeDataSheetCache = {
        users: parsedUsers,
        fetchedAtMs: Date.now(),
      };
      res.json({
        ok: true,
        users: parsedUsers,
        fetchedAtMs: likeDataSheetCache.fetchedAtMs,
        sheetName: LIKE_DATA_SHEET_NAME,
        spreadsheetId: LIKE_DATA_SPREADSHEET_ID,
        cached: false,
      });
    } catch (err) {
      if (likeDataSheetCache) {
        res.json({
          ok: true,
          users: likeDataSheetCache.users,
          fetchedAtMs: likeDataSheetCache.fetchedAtMs,
          sheetName: LIKE_DATA_SHEET_NAME,
          spreadsheetId: LIKE_DATA_SPREADSHEET_ID,
          stale: true,
        });
        return;
      }
      res.status(502).json({
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : 'Unable to fetch LIKE-DATA public Google Sheet.',
      });
    }
  });

  // Authoritative role & session verification on login/reload
  app.get('/api/auth/me', (req, res) => {
    const userId = String(req.query.userId ?? '').trim();
    if (!userId) {
      res.status(401).json({ error: 'Not authenticated.' });
      return;
    }
    const user = appState.users.find((u) => u.id === userId);
    if (!user) {
      res.json({ found: false, user: null, listener: null });
      return;
    }
    cancelPendingOfflineTimer(user.id);
    const wasOffline = user.isOnline !== true;
    user.isOnline = true;
    user.lastSeenMs = Date.now();
    const listener = appState.listeners.find((l) => l.userId === user.id) ?? null;
    if (user.role !== 'admin' && listener?.approvalStatus === 'Approved' && user.role !== 'listener') {
      user.role = 'listener';
      user.updatedAtMs = Date.now();
    }
    if (wasOffline) {
      broadcastState('user:online');
    }
    res.json({
      user: stripPrivateUserFields(user),
      role: user.role,
      listener,
      state: sanitizePublicState(),
    });
  });

  // Restore persisted user/wallet session across page refresh or ephemeral container restart
  app.post('/api/auth/restore', (req, res) => {
    const { userSnapshot, listenerSnapshot } = (req.body || {}) as {
      userSnapshot?: Partial<LikeUser>;
      listenerSnapshot?: Partial<ListenerApplication> | null;
    };

    const uid = String(userSnapshot?.id ?? '').trim();
    if (!uid) {
      res.status(400).json({ error: 'Missing persisted user id.' });
      return;
    }

    const nowMs = Date.now();
    const existing =
      appState.users.find((u) => u.id === uid) ??
      (userSnapshot?.phone
        ? appState.users.find(
            (u) =>
              u.phone &&
              normalizeTenDigitPhone(u.phone) ===
                normalizeTenDigitPhone(userSnapshot.phone!),
          )
        : undefined);

    if (existing) {
      cancelPendingOfflineTimer(existing.id);
      const wasOffline = existing.isOnline !== true;
      existing.isOnline = true;
      existing.lastSeenMs = nowMs;
      const listener =
        appState.listeners.find((l) => l.userId === existing.id) ?? null;
      if (
        existing.role !== 'admin' &&
        listener?.approvalStatus === 'Approved' &&
        existing.role !== 'listener'
      ) {
        existing.role = 'listener';
        existing.updatedAtMs = nowMs;
      }
      if (wasOffline) {
        broadcastState('user:online');
      }
      res.json({
        user: stripPrivateUserFields(existing),
        listener,
        state: sanitizePublicState(),
      });
      return;
    }

    const cleanPhone = userSnapshot?.phone
      ? normalizeTenDigitPhone(userSnapshot.phone)
      : '';
    const isOwner = isRiyasOwnerAdmin({ phone: cleanPhone });
    const restoredRole = isOwner
      ? 'admin'
      : userSnapshot?.role === 'listener'
        ? 'listener'
        : 'user';

    const restoredUser: LikeUser = {
      id: uid,
      name: String(userSnapshot?.name ?? '').trim() || (isOwner ? 'Riyas' : 'Like User'),
      ...(cleanPhone && isValidTenDigitPhone(cleanPhone) ? { phone: cleanPhone } : {}),
      ...(typeof userSnapshot?.age === 'number' ? { age: userSnapshot.age } : {}),
      role: restoredRole,
      authProvider: userSnapshot?.authProvider === 'google' ? 'google' : 'phone',
      profileCompleted:
        typeof userSnapshot?.profileCompleted === 'boolean'
          ? userSnapshot.profileCompleted
          : true,
      ...(userSnapshot?.photoUrl ? { photoUrl: userSnapshot.photoUrl } : {}),
      bio: String(userSnapshot?.bio ?? 'Excited to connect on Like App.'),
      language:
        userSnapshot?.language === 'Tamil' ||
        userSnapshot?.language === 'English' ||
        userSnapshot?.language === 'Tamil & English'
          ? userSnapshot.language
          : 'Tamil & English',
      balanceRs: roundRs(Number(userSnapshot?.balanceRs) || 0),
      audioPackMinutes: Math.max(0, Math.floor(Number(userSnapshot?.audioPackMinutes) || 0)),
      videoPackMinutes: Math.max(0, Math.floor(Number(userSnapshot?.videoPackMinutes) || 0)),
      followingListenerIds: Array.isArray(userSnapshot?.followingListenerIds)
        ? userSnapshot.followingListenerIds
        : [],
      isBlocked: Boolean(userSnapshot?.isBlocked),
      isOnline: true,
      activeCallId: null,
      lastSeenMs: nowMs,
      notifications: Array.isArray(userSnapshot?.notifications)
        ? userSnapshot.notifications
        : [],
      createdAtMs: Number(userSnapshot?.createdAtMs) || nowMs,
      updatedAtMs: nowMs,
    };

    appState.users.push(restoredUser);

    let restoredListener: ListenerApplication | null = null;
    if (listenerSnapshot && typeof listenerSnapshot.id === 'string') {
      const existingListener = appState.listeners.find(
        (l) => l.id === listenerSnapshot.id || l.userId === restoredUser.id,
      );
      if (!existingListener) {
        restoredListener = {
          id: listenerSnapshot.id,
          userId: restoredUser.id,
          fullName: listenerSnapshot.fullName || restoredUser.name,
          dob: listenerSnapshot.dob || '1998-01-01',
          ageYears: Number(listenerSnapshot.ageYears) || 25,
          profilePhotoUrl:
            listenerSnapshot.profilePhotoUrl || restoredUser.photoUrl || '',
          voiceSampleUrl: listenerSnapshot.voiceSampleUrl || '',
          voiceDurationSec: Number(listenerSnapshot.voiceDurationSec) || 10,
          idProofType: listenerSnapshot.idProofType || 'Aadhaar',
          idProofUrl: listenerSnapshot.idProofUrl || '',
          topic: listenerSnapshot.topic || 'Friendship & Talk',
          language: listenerSnapshot.language || 'Tamil & English',
          bio: listenerSnapshot.bio || restoredUser.bio,
          approvalStatus: listenerSnapshot.approvalStatus || 'Pending Approval',
          ...(listenerSnapshot.rejectionReason
            ? { rejectionReason: listenerSnapshot.rejectionReason }
            : {}),
          isLive: Boolean(listenerSnapshot.isLive),
          audioAvailable: listenerSnapshot.audioAvailable !== false,
          videoAvailable: listenerSnapshot.videoAvailable !== false,
          audioRatePerMin: resolveListenerRates(listenerSnapshot).audioRatePerMin,
          videoRatePerMin: resolveListenerRates(listenerSnapshot).videoRatePerMin,
          rating:
            typeof listenerSnapshot.rating === 'number' && listenerSnapshot.rating > 0
              ? listenerSnapshot.rating
              : 5.0,
          ratingCount: Math.max(0, Number(listenerSnapshot.ratingCount) || 0),
          totalEarningsRs: roundRs(Number(listenerSnapshot.totalEarningsRs) || 0),
          availableEarningsRs: roundRs(
            Number(listenerSnapshot.availableEarningsRs) || 0,
          ),
          withdrawnRs: roundRs(Number(listenerSnapshot.withdrawnRs) || 0),
          ...(listenerSnapshot.savedUpiId
            ? { savedUpiId: listenerSnapshot.savedUpiId }
            : {}),
          followersCount: Math.max(0, Number(listenerSnapshot.followersCount) || 0),
          createdAtMs: Number(listenerSnapshot.createdAtMs) || nowMs,
          updatedAtMs: nowMs,
        };
        appState.listeners.push(restoredListener);
      } else {
        restoredListener = existingListener;
      }
    }

    broadcastState('user:restored');
    res.json({
      user: stripPrivateUserFields(restoredUser),
      listener: restoredListener,
      state: sanitizePublicState(),
    });
  });

  // Explicit logout: leave active calls/rooms, set isOnline=false, isLive=false, activeCallId=null
  app.post('/api/auth/logout', (req, res) => {
    const { userId } = (req.body || {}) as { userId?: string };
    const cleanId = String(userId ?? '').trim();
    if (cleanId) {
      cancelPendingOfflineTimer(cleanId);
      markUserOfflineInState(cleanId, {
        endCallsAndRooms: true,
        clearLive: true,
      });
      broadcastState('user:logout');
    }
    res.json({ ok: true, state: sanitizePublicState() });
  });

  // App close / unload beacon: set isOnline=false & isLive=false immediately
  app.post('/api/auth/offline', (req, res) => {
    const { userId } = (req.body || {}) as { userId?: string };
    const cleanId = String(userId ?? '').trim();
    if (cleanId) {
      cancelPendingOfflineTimer(cleanId);
      const changed = markUserOfflineInState(cleanId, {
        endCallsAndRooms: false,
        clearLive: true,
      });
      if (changed) {
        broadcastState('user:offline');
      }
    }
    res.json({ ok: true });
  });

  app.get('/api/cashfree/config', (_req, res) => {
    res.json({
      configured: Boolean(CASHFREE_APP_ID && CASHFREE_SECRET_KEY),
      mode: CASHFREE_ENV,
    });
  });

  // Reset helper for clean E2E verification (no fake data)
  app.post('/api/dev/reset', (_req, res) => {
    appState = createInitialLikeAppState();
    broadcastState('state:reset');
    res.json({ ok: true, state: sanitizePublicState() });
  });

  // Option 1A: Send 6-digit SMS OTP to 10-digit Phone Number
  app.post('/api/auth/phone/send-otp', (req, res) => {
    const { phone } = req.body as { phone?: string };
    const cleanPhone = normalizeTenDigitPhone(phone ?? '');
    if (!isValidTenDigitPhone(cleanPhone)) {
      res.status(400).json({ error: 'Please enter a valid 10-digit Mobile Number.' });
      return;
    }

    const otp = String(Math.floor(100000 + Math.random() * 900000));
    pendingOtpChallenges.set(cleanPhone, {
      phone: cleanPhone,
      otp,
      expiresAtMs: Date.now() + 5 * 60 * 1000,
    });

    res.json({
      ok: true,
      phone: cleanPhone,
      e164: `+91${cleanPhone}`,
      smsSent: true,
      otpPreview: otp,
    });
  });

  // Option 1B: Verify 6-digit OTP & Login / Start Profile Setup
  app.post('/api/auth/phone/verify-otp', (req, res) => {
    const { phone, otp, firebaseVerified, role } = req.body as {
      phone?: string;
      otp?: string;
      firebaseVerified?: boolean;
      role?: 'user' | 'listener' | 'admin';
    };

    const cleanPhone = normalizeTenDigitPhone(phone ?? '');
    if (!isValidTenDigitPhone(cleanPhone)) {
      res.status(400).json({ error: 'Please enter a valid 10-digit Mobile Number.' });
      return;
    }

    if (!firebaseVerified) {
      const challenge = pendingOtpChallenges.get(cleanPhone);
      if (!challenge || challenge.expiresAtMs < Date.now()) {
        res.status(400).json({ error: 'OTP has expired. Please tap Resend OTP.' });
        return;
      }
      if (challenge.otp !== String(otp ?? '').trim()) {
        res.status(401).json({ error: 'Incorrect 6-digit OTP. Please try again.' });
        return;
      }
      pendingOtpChallenges.delete(cleanPhone);
    }

    const nowMs = Date.now();
    const isOwnerPhone = isRiyasOwnerAdmin({ phone: cleanPhone });
    const existing = appState.users.find((u) => u.phone === cleanPhone);

    if (existing) {
      if (existing.isBlocked) {
        res.status(403).json({ error: 'Your account has been blocked by Admin.' });
        return;
      }
      if (isOwnerPhone) {
        existing.role = 'admin';
      } else if (role === 'user' || role === 'listener') {
        existing.role = role;
      } else if (existing.role === 'admin') {
        existing.role = 'user';
      } else if (
        appState.listeners.some(
          (l) => l.userId === existing.id && l.approvalStatus === 'Approved',
        )
      ) {
        existing.role = 'listener';
      }
      existing.isOnline = true;
      existing.lastSeenMs = nowMs;
      existing.updatedAtMs = nowMs;
      cancelPendingOfflineTimer(existing.id);
      broadcastState('user:updated');
      res.json({
        user: stripPrivateUserFields(existing),
        isNewUser: !existing.profileCompleted,
        state: sanitizePublicState(),
      });
      return;
    }

    const baseCreated: LikeUser = {
      id: `usr_${nowMs}_${Math.random().toString(36).slice(2, 7)}`,
      name: isOwnerPhone ? 'Riyas' : `User ${cleanPhone.slice(-4)}`,
      phone: cleanPhone,
      role: isOwnerPhone ? 'admin' : role === 'listener' ? 'listener' : 'user',
      authProvider: 'phone',
      profileCompleted: false,
      bio: 'Excited to connect on Like App.',
      language: 'Tamil & English',
      balanceRs: 0,
      audioPackMinutes: 0,
      videoPackMinutes: 0,
      followingListenerIds: [],
      isBlocked: false,
      isOnline: true,
      activeCallId: null,
      lastSeenMs: nowMs,
      freeBonusClaimed: false,
      freeMinutesUsed: 0,
      blockedUserIds: [],
      notificationsEnabled: true,
      notifications: [],
      createdAtMs: nowMs,
      updatedAtMs: nowMs,
    };
    const bonusGrant = grantNewUserWelcomeBonus(baseCreated);
    const created = bonusGrant.user;
    if (bonusGrant.granted) {
      pushUserNotification(created, {
        title: 'Welcome Rs.20 Bonus Added!',
        message: 'You got Rs.20 bonus + 1 minute FREE on your first call.',
        type: 'recharge',
        targetTab: 'wallet',
        kind: 'approved',
        nowMs,
      });
    }
    appState.users.push(created);
    broadcastState('user:created');
    res.json({
      user: stripPrivateUserFields(created),
      isNewUser: true,
      state: sanitizePublicState(),
    });
  });

  // Option 2: Google Login (No password, no email fields rendered anywhere)
  app.post('/api/auth/google', (req, res) => {
    const {
      googleUid,
      name,
      photoUrl,
      internalEmail,
      role,
      fallbackUserSnapshot,
    } = req.body as {
      googleUid?: string;
      name?: string;
      photoUrl?: string;
      internalEmail?: string;
      role?: 'user' | 'listener' | 'admin';
      fallbackUserSnapshot?: Partial<LikeUser>;
    };

    const cleanUid = (googleUid ?? '').trim();
    if (!cleanUid) {
      res.status(400).json({ error: 'Google account verification failed.' });
      return;
    }

    const nowMs = Date.now();
    const isOwnerAdmin = isRiyasOwnerAdmin({ googleEmail: internalEmail });

    const mappedUserId = internalGoogleUserIndex.get(cleanUid);
    const existing =
      (mappedUserId
        ? appState.users.find((u) => u.id === mappedUserId)
        : undefined) ??
      appState.users.find((u) => u.id === `gusr_${cleanUid}`);

    if (existing) {
      if (existing.isBlocked) {
        res.status(403).json({ error: 'Your account has been blocked by Admin.' });
        return;
      }
      if (name?.trim() && !existing.profileCompleted) existing.name = name.trim();
      if (photoUrl?.trim() && !existing.photoUrl) existing.photoUrl = photoUrl.trim();
      if (isOwnerAdmin) {
        existing.role = 'admin';
      } else if (role === 'user' || role === 'listener') {
        existing.role = role;
      } else if (existing.role === 'admin') {
        existing.role = 'user';
      } else if (
        appState.listeners.some(
          (l) => l.userId === existing.id && l.approvalStatus === 'Approved',
        )
      ) {
        existing.role = 'listener';
      }
      existing.isOnline = true;
      existing.lastSeenMs = nowMs;
      existing.updatedAtMs = nowMs;
      cancelPendingOfflineTimer(existing.id);
      internalGoogleUserIndex.set(cleanUid, existing.id);
      broadcastState('user:updated');
      res.json({
        user: stripPrivateUserFields(existing),
        isNewUser: !existing.profileCompleted,
        state: sanitizePublicState(),
      });
      return;
    }

    const canUseSnapshot =
      fallbackUserSnapshot &&
      (!fallbackUserSnapshot.id || fallbackUserSnapshot.id === `gusr_${cleanUid}`);
    const snap = canUseSnapshot ? fallbackUserSnapshot : undefined;

    const baseCreated: LikeUser = {
      id: `gusr_${cleanUid}`,
      name:
        (snap?.name ?? '').trim() ||
        (name ?? '').trim() ||
        (isOwnerAdmin ? 'Riyas' : 'Like User'),
      ...(typeof snap?.age === 'number' ? { age: snap.age } : {}),
      role: isOwnerAdmin
        ? 'admin'
        : role === 'listener' || snap?.role === 'listener'
          ? 'listener'
          : 'user',
      authProvider: 'google',
      profileCompleted:
        typeof snap?.profileCompleted === 'boolean' ? snap.profileCompleted : false,
      ...(snap?.photoUrl?.trim()
        ? { photoUrl: snap.photoUrl.trim() }
        : photoUrl?.trim()
          ? { photoUrl: photoUrl.trim() }
          : {}),
      bio: snap?.bio || 'Excited to connect on Like App.',
      language: snap?.language || 'Tamil & English',
      balanceRs: roundRs(Number(snap?.balanceRs) || 0),
      audioPackMinutes: Math.max(0, Math.floor(Number(snap?.audioPackMinutes) || 0)),
      videoPackMinutes: Math.max(0, Math.floor(Number(snap?.videoPackMinutes) || 0)),
      followingListenerIds: Array.isArray(snap?.followingListenerIds)
        ? snap.followingListenerIds
        : [],
      isBlocked: false,
      isOnline: true,
      activeCallId: null,
      lastSeenMs: nowMs,
      freeBonusClaimed: Boolean(snap?.freeBonusClaimed),
      freeMinutesUsed: Math.max(0, Number(snap?.freeMinutesUsed) || 0),
      blockedUserIds: Array.isArray(snap?.blockedUserIds) ? snap.blockedUserIds : [],
      notificationsEnabled: snap?.notificationsEnabled !== false,
      notifications: Array.isArray(snap?.notifications)
        ? normalizeUserNotifications(snap.notifications).notifications
        : [],
      createdAtMs: Number(snap?.createdAtMs) || nowMs,
      updatedAtMs: nowMs,
    };
    const bonusGrant = snap?.freeBonusClaimed
      ? { user: baseCreated, granted: false }
      : grantNewUserWelcomeBonus(baseCreated);
    const created = bonusGrant.user;
    if (bonusGrant.granted) {
      pushUserNotification(created, {
        title: 'Welcome Rs.20 Bonus Added!',
        message: 'You got Rs.20 bonus + 1 minute FREE on your first call.',
        type: 'recharge',
        targetTab: 'wallet',
        kind: 'approved',
        nowMs,
      });
    }
    internalGoogleUserIndex.set(cleanUid, created.id);
    appState.users.push(created);
    broadcastState('user:created');
    res.json({
      user: stripPrivateUserFields(created),
      isNewUser: !created.profileCompleted,
      state: sanitizePublicState(),
    });
  });

  // Complete Initial Profile Setup (Name + Photo + Age + Bio)
  app.post('/api/users/complete-profile', (req, res) => {
    const { userId, name, photoUrl, age, bio, role } = req.body as {
      userId: string;
      name: string;
      photoUrl?: string;
      age: number;
      bio?: string;
      role?: 'user' | 'listener';
    };
    const user = appState.users.find((u) => u.id === userId);
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    const cleanName = (name ?? '').trim();
    if (cleanName.length < 2) {
      res.status(400).json({ error: 'Please enter your Name (at least 2 characters).' });
      return;
    }
    const numericAge = Number(age);
    if (!Number.isFinite(numericAge) || numericAge < 18 || numericAge > 99) {
      res.status(400).json({ error: 'Please enter a valid Age (18 - 99).' });
      return;
    }

    user.name = cleanName;
    user.age = Math.floor(numericAge);
    if (typeof bio === 'string' && bio.trim()) {
      user.bio = bio.trim().slice(0, 220);
    } else if (!user.bio || user.bio === 'Excited to connect on Like App.') {
      user.bio = 'New member on LIKE.';
    }
    if (photoUrl?.trim()) {
      user.photoUrl = photoUrl.trim();
    }
    if (user.role !== 'admin' && (role === 'user' || role === 'listener')) {
      user.role = role;
    }
    user.profileCompleted = true;
    user.updatedAtMs = Date.now();

    broadcastState('user:profile_completed');
    res.json({ user: stripPrivateUserFields(user), state: sanitizePublicState() });
  });

  // Update User Profile
  app.post('/api/users/profile', (req, res) => {
    const { userId, name, bio, language, languages, photoUrl, age } = req.body as {
      userId: string;
      name?: string;
      bio?: string;
      language?: string;
      languages?: string[];
      photoUrl?: string;
      age?: number;
    };
    const user = appState.users.find((u) => u.id === userId);
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    if (name?.trim()) user.name = name.trim();
    if (typeof bio === 'string') user.bio = bio.trim();
    if (Array.isArray(languages) && languages.length > 0) {
      const normalized = normalizeLanguagesArray(languages, language);
      user.languages = normalized;
      user.language = formatLanguagesDisplay(normalized);
    } else if (language) {
      user.language = language;
      user.languages = normalizeLanguagesArray(undefined, language);
    }
    if (photoUrl?.trim()) user.photoUrl = photoUrl.trim();
    if (typeof age === 'number' && age >= 18 && age <= 99) user.age = Math.floor(age);
    user.profileCompleted = true;
    user.updatedAtMs = Date.now();

    const listener = appState.listeners.find((l) => l.userId === userId);
    if (listener) {
      if (name?.trim()) listener.fullName = name.trim();
      if (photoUrl?.trim()) listener.profilePhotoUrl = photoUrl.trim();
      if (Array.isArray(languages) && languages.length > 0) {
        const normalized = normalizeLanguagesArray(languages, language);
        listener.languages = normalized;
        listener.language = formatLanguagesDisplay(normalized);
      }
      listener.updatedAtMs = Date.now();
    }

    broadcastState('user:updated');
    res.json({ user: stripPrivateUserFields(user), state: sanitizePublicState() });
  });

  // Follow / Unfollow Listener
  app.post('/api/users/follow', (req, res) => {
    const { userId, listenerId } = req.body as {
      userId: string;
      listenerId: string;
    };
    const user = appState.users.find((u) => u.id === userId);
    const listener = appState.listeners.find((l) => l.id === listenerId);
    if (!user || !listener) {
      res.status(404).json({ error: 'User or listener not found.' });
      return;
    }
    const already = user.followingListenerIds.includes(listenerId);
    if (already) {
      user.followingListenerIds = user.followingListenerIds.filter(
        (id) => id !== listenerId,
      );
      listener.followersCount = Math.max(0, listener.followersCount - 1);
    } else {
      user.followingListenerIds = [...user.followingListenerIds, listenerId];
      listener.followersCount += 1;
    }
    broadcastState('user:follow');
    res.json({ following: !already, state: sanitizePublicState() });
  });

  // Clear Notification
  app.post('/api/users/notifications/read', (req, res) => {
    const { userId, notificationId } = req.body as {
      userId: string;
      notificationId?: string;
    };
    const user = appState.users.find((u) => u.id === userId);
    if (user) {
      user.notifications = user.notifications.map((n) =>
        !notificationId || n.id === notificationId ? { ...n, read: true } : n,
      );
      broadcastState('user:notifications');
    }
    res.json({ ok: true, state: sanitizePublicState() });
  });

  // Feature 11: Notification ON / OFF Toggle + FCM Token Registration
  app.post('/api/users/notifications/toggle', (req, res) => {
    const { userId, enabled } = req.body as { userId: string; enabled: boolean };
    const user = appState.users.find((u) => u.id === userId);
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    user.notificationsEnabled = Boolean(enabled);
    user.updatedAtMs = Date.now();
    broadcastState('user:notifications_toggle');
    res.json({ notificationsEnabled: user.notificationsEnabled, state: sanitizePublicState() });
  });

  // Ringtone ON / OFF Toggle
  app.post('/api/users/ringtone/toggle', (req, res) => {
    const { userId, enabled } = req.body as { userId: string; enabled: boolean };
    const user = appState.users.find((u) => u.id === userId);
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    user.ringtoneEnabled = Boolean(enabled);
    user.updatedAtMs = Date.now();
    broadcastState('user:ringtone_toggle');
    res.json({ ringtoneEnabled: user.ringtoneEnabled, state: sanitizePublicState() });
  });

  app.post('/api/users/notifications/fcm', (req, res) => {
    const { userId, fcmToken } = req.body as { userId: string; fcmToken: string };
    const user = appState.users.find((u) => u.id === userId);
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    user.fcmToken = String(fcmToken ?? '').trim().slice(0, 512);
    user.updatedAtMs = Date.now();
    persistState();
    res.json({ ok: true });
  });

  // Feature 4: Block / Unblock Peer (No notification sent to blocked person)
  app.post('/api/users/block-peer', (req, res) => {
    const { userId, targetUserId } = req.body as {
      userId: string;
      targetUserId: string;
    };
    const user = appState.users.find((u) => u.id === userId);
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    const cleanTarget = String(targetUserId ?? '').trim();
    if (!cleanTarget || cleanTarget === userId) {
      res.status(400).json({ error: 'Invalid target user.' });
      return;
    }
    user.blockedUserIds = Array.from(
      new Set([...(user.blockedUserIds || []), cleanTarget]),
    ).slice(0, 100);
    // Also remove from following if it matches a listener id or user id
    const matchedListener = appState.listeners.find(
      (l) => l.userId === cleanTarget || l.id === cleanTarget,
    );
    if (matchedListener) {
      user.followingListenerIds = user.followingListenerIds.filter(
        (id) => id !== matchedListener.id,
      );
    }
    user.updatedAtMs = Date.now();
    broadcastState('user:peer_blocked');
    res.json({ ok: true, blockedUserIds: user.blockedUserIds, state: sanitizePublicState() });
  });

  app.post('/api/users/unblock-peer', (req, res) => {
    const { userId, targetUserId } = req.body as {
      userId: string;
      targetUserId: string;
    };
    const user = appState.users.find((u) => u.id === userId);
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    const cleanTarget = String(targetUserId ?? '').trim();
    user.blockedUserIds = (user.blockedUserIds || []).filter((id) => id !== cleanTarget);
    user.updatedAtMs = Date.now();
    broadcastState('user:peer_unblocked');
    res.json({ ok: true, blockedUserIds: user.blockedUserIds, state: sanitizePublicState() });
  });

  // Feature 4: Submit Safety Report (Profile / History / Chat)
  app.post('/api/reports', (req, res) => {
    const { reporterId, reportedId, source, reason, details } = req.body as {
      reporterId: string;
      reportedId: string;
      source: 'profile' | 'history' | 'chat';
      reason: ReportReason;
      details?: string;
    };
    const reporter = appState.users.find((u) => u.id === reporterId);
    if (!reporter) {
      res.status(404).json({ error: 'Reporter account not found.' });
      return;
    }
    const reportedUser =
      appState.users.find((u) => u.id === reportedId) ??
      (() => {
        const lst = appState.listeners.find((l) => l.id === reportedId);
        return lst ? appState.users.find((u) => u.id === lst.userId) : undefined;
      })();
    const reportedListener = appState.listeners.find(
      (l) => l.id === reportedId || l.userId === reportedId,
    );
    const reportedName =
      reportedListener?.fullName || reportedUser?.name || 'User';

    const nowMs = Date.now();
    const record = {
      id: `rep_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
      reporterId: reporter.id,
      reporterName: reporter.name,
      reportedId: reportedUser?.id || reportedId,
      reportedName,
      source: source === 'history' || source === 'chat' ? source : ('profile' as const),
      reason: reason || 'Other',
      details: String(details ?? '').trim().slice(0, 500),
      status: 'Open' as const,
      createdAtMs: nowMs,
    };
    appState.reports = [record, ...(appState.reports || [])].slice(0, 200);
    broadcastState('report:created');
    res.json({ report: record, state: sanitizePublicState() });
  });

  app.post('/api/admin/report-status', (req, res) => {
    const { reportId, status } = req.body as {
      reportId: string;
      status: 'Open' | 'Reviewed';
    };
    const report = (appState.reports || []).find((r) => r.id === reportId);
    if (!report) {
      res.status(404).json({ error: 'Report not found.' });
      return;
    }
    report.status = status === 'Reviewed' ? 'Reviewed' : 'Open';
    broadcastState('admin:report_updated');
    res.json({ report, state: sanitizePublicState() });
  });

  // Feature 2 & 3: 1-to-1 Paid Chat (3 FREE then Rs.1.50/msg, Number & Keyword Block)
  app.post('/api/chats/send', (req, res) => {
    const { senderId, userId, listenerId, text, confirmPaid } = req.body as {
      senderId: string;
      userId: string;
      listenerId: string;
      text: string;
      confirmPaid?: boolean;
    };
    const sender = appState.users.find((u) => u.id === senderId);
    const userAccount = appState.users.find((u) => u.id === userId);
    const listener = appState.listeners.find((l) => l.id === listenerId);
    if (!sender || !userAccount || !listener) {
      res.status(404).json({ error: 'Chat participant not found.' });
      return;
    }
    const listenerUser = appState.users.find((u) => u.id === listener.userId);
    if (isPairBlocked(userAccount, listenerUser)) {
      res.status(403).json({
        code: 'PEER_BLOCKED',
        error: 'Messaging is unavailable because one user blocked the other.',
      });
      return;
    }

    const nowMs = Date.now();
    const chats = (appState.chats = appState.chats || []);
    let chat = chats.find(
      (c) => c.userId === userAccount.id && c.listenerId === listener.id,
    );
    if (!chat) {
      chat = {
        id: `${userAccount.id}__${listener.id}`,
        userId: userAccount.id,
        listenerId: listener.id,
        listenerUserId: listener.userId,
        messages: [],
        freeChatCount: 0,
        paidChatCount: 0,
        createdAtMs: nowMs,
        updatedAtMs: nowMs,
      };
      chats.unshift(chat);
    }

    const result = evaluateAndApplyDirectChatSend({
      chat,
      sender,
      userAccount,
      listener,
      text,
      confirmPaid,
      commission: appState.appConfig,
      nowMs,
    });

    if (!result.ok) {
      const status =
        result.code === 'SAFETY_BLOCKED'
          ? 400
          : result.code === 'INSUFFICIENT_BALANCE'
            ? 402
            : 403;
      res.status(status).json({ code: result.code, error: result.error });
      return;
    }

    chat.freeChatCount = result.nextFreeChatCount;
    chat.paidChatCount = result.nextPaidChatCount;
    chat.messages = [...chat.messages, result.message].slice(-200);
    chat.updatedAtMs = nowMs;

    const sentByUser = sender.id === userAccount.id;
    if (sentByUser) {
      chat.unreadByListener = (chat.unreadByListener ?? 0) + 1;
    } else {
      chat.unreadByUser = (chat.unreadByUser ?? 0) + 1;
    }

    userAccount.balanceRs = result.nextUserBalanceRs;
    userAccount.updatedAtMs = nowMs;

    if (!result.isFree && result.earning) {
      listener.totalEarningsRs = roundRs(
        (Number(listener.totalEarningsRs) || 0) + result.listenerEarnedRs,
      );
      listener.availableEarningsRs = roundRs(
        (Number(listener.availableEarningsRs) || 0) + result.listenerEarnedRs,
      );
      listener.updatedAtMs = nowMs;
      appState.totalAppCommissionRs = roundRs(
        (Number(appState.totalAppCommissionRs) || 0) + result.adminCommissionRs,
      );
      appState.chatEarnings = [
        result.earning,
        ...(appState.chatEarnings || []),
      ].slice(0, 500);
    }

    broadcastState('chat:message');
    res.json({
      chat,
      message: result.message,
      earning: result.earning ?? null,
      listenerWallet: {
        totalEarningsRs: listener.totalEarningsRs,
        availableEarningsRs: listener.availableEarningsRs,
      },
      state: sanitizePublicState(),
    });
  });

  // 1-to-1 Chat Virtual Gift (Rose 5, Heart 10, Star 20, Teddy 30, Crown 50 — tap & instant deduct)
  app.post('/api/chats/gift', (req, res) => {
    const { senderId, userId, listenerId, giftId } = req.body as {
      senderId: string;
      userId: string;
      listenerId: string;
      giftId: string;
    };
    const sender = appState.users.find((u) => u.id === senderId);
    const userAccount = appState.users.find((u) => u.id === userId);
    const listener = appState.listeners.find((l) => l.id === listenerId);
    if (!sender || !userAccount || !listener) {
      res.status(404).json({ error: 'Chat participant not found.' });
      return;
    }
    const listenerUser = appState.users.find((u) => u.id === listener.userId);
    if (isPairBlocked(userAccount, listenerUser)) {
      res.status(403).json({
        code: 'PEER_BLOCKED',
        error: 'Messaging is unavailable because one user blocked the other.',
      });
      return;
    }

    const nowMs = Date.now();
    const chats = (appState.chats = appState.chats || []);
    let chat = chats.find(
      (c) => c.userId === userAccount.id && c.listenerId === listener.id,
    );
    if (!chat) {
      chat = {
        id: `${userAccount.id}__${listener.id}`,
        userId: userAccount.id,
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
      chats.unshift(chat);
    }

    const result = evaluateAndApplyChatGiftPure({
      chat,
      sender,
      userAccount,
      listener,
      giftId,
      commission: appState.appConfig,
      nowMs,
    });

    if (!result.ok) {
      const status =
        result.code === 'INSUFFICIENT_BALANCE'
          ? 402
          : result.code === 'INVALID_GIFT'
            ? 400
            : 403;
      res.status(status).json({ code: result.code, error: result.error });
      return;
    }

    sender.balanceRs = result.nextSenderBalanceRs;
    sender.updatedAtMs = nowMs;

    chat.messages = [...chat.messages, result.message].slice(-200);
    chat.updatedAtMs = nowMs;
    if (sender.id === userAccount.id) {
      chat.unreadByListener = (chat.unreadByListener ?? 0) + 1;
    } else {
      chat.unreadByUser = (chat.unreadByUser ?? 0) + 1;
    }

    listener.totalEarningsRs = roundRs(
      listener.totalEarningsRs + result.listenerEarnedRs,
    );
    listener.availableEarningsRs = roundRs(
      listener.availableEarningsRs + result.listenerEarnedRs,
    );
    listener.updatedAtMs = nowMs;

    appState.totalAppCommissionRs = roundRs(
      (appState.totalAppCommissionRs ?? 0) + result.adminCommissionRs,
    );
    appState.chatEarnings = [
      result.earning,
      ...(appState.chatEarnings || []),
    ].slice(0, 500);

    broadcastState('chat:gift');
    res.json({
      chat,
      message: result.message,
      earning: result.earning,
      state: sanitizePublicState(),
    });
  });

  // Mark a 1-to-1 Chat Thread as Read for Current Viewer
  app.post('/api/chats/read', (req, res) => {
    const { chatId, readerUserId } = req.body as {
      chatId: string;
      readerUserId: string;
    };
    const chat = (appState.chats || []).find((c) => c.id === chatId);
    if (!chat) {
      res.json({ ok: true, state: sanitizePublicState() });
      return;
    }
    let dirty = false;
    if (chat.userId === readerUserId && (chat.unreadByUser ?? 0) > 0) {
      chat.unreadByUser = 0;
      dirty = true;
    }
    if (chat.listenerUserId === readerUserId && (chat.unreadByListener ?? 0) > 0) {
      chat.unreadByListener = 0;
      dirty = true;
    }
    if (dirty) {
      broadcastState('chat:read');
    }
    res.json({ ok: true, state: sanitizePublicState() });
  });

  // Feature 13: Delete Account & Wallet Data
  app.post('/api/users/delete', (req, res) => {
    const { userId } = req.body as { userId: string };
    const user = appState.users.find((u) => u.id === userId);
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    if (user.role === 'admin' || isRiyasOwnerAdmin({ phone: user.phone })) {
      res.status(403).json({ error: 'Owner Admin account cannot be deleted here.' });
      return;
    }

    cancelPendingOfflineTimer(userId);
    markUserOfflineInState(userId, { endCallsAndRooms: true, clearLive: true });

    const ownedListenerIds = new Set(
      appState.listeners.filter((l) => l.userId === userId).map((l) => l.id),
    );
    appState.listeners = appState.listeners.filter((l) => l.userId !== userId);
    appState.users = appState.users
      .filter((u) => u.id !== userId)
      .map((u) => ({
        ...u,
        followingListenerIds: (u.followingListenerIds || []).filter(
          (id) => !ownedListenerIds.has(id),
        ),
        blockedUserIds: (u.blockedUserIds || []).filter(
          (id) => id !== userId && !ownedListenerIds.has(id),
        ),
      }));
    appState.chats = (appState.chats || []).filter(
      (c) => c.userId !== userId && c.listenerUserId !== userId,
    );
    appState.payments = appState.payments.filter((p) => p.userId !== userId);
    appState.withdraws = appState.withdraws.filter((w) => w.listenerUserId !== userId);

    broadcastState('user:deleted');
    res.json({ ok: true, state: sanitizePublicState() });
  });

  // Become a Listener Application Form (18+ Auto-Reject + Voice Sample + Photo + ID Proof)
  app.post('/api/listeners/apply', (req, res) => {
    const {
      userId,
      fullName,
      dob,
      profilePhotoUrl,
      voiceSampleUrl,
      voiceDurationSec,
      idProofType,
      idProofUrl,
      idProofNumber,
      topic,
      language,
      languages,
      bio,
    } = req.body as {
      userId: string;
      fullName: string;
      dob: string;
      profilePhotoUrl: string;
      voiceSampleUrl: string;
      voiceDurationSec?: number;
      idProofType: IdProofType;
      idProofUrl: string;
      idProofNumber?: string;
      topic?: string;
      language?: string;
      languages?: string[];
      bio?: string;
    };

    const user = appState.users.find((u) => u.id === userId);
    if (!user) {
      res.status(404).json({ error: 'Please log in first before applying.' });
      return;
    }
    if (user.role === 'admin' || isRiyasOwnerAdmin({ phone: user.phone })) {
      res.status(403).json({ error: 'Owner Admin cannot apply as a Listener.' });
      return;
    }
    if (!fullName?.trim() || fullName.trim().length < 2) {
      res.status(400).json({ error: 'Please enter your Full Name.' });
      return;
    }
    if (!profilePhotoUrl) {
      res.status(400).json({ error: 'Profile Photo upload is required.' });
      return;
    }
    if (!voiceSampleUrl) {
      res.status(400).json({
        error: '30-second Voice Sample recording ("Hi, I want to talk with you") is required.',
      });
      return;
    }
    if (!idProofUrl && !idProofNumber?.trim()) {
      res.status(400).json({
        error: 'ID Proof (Aadhaar / PAN / Driving License) is required.',
      });
      return;
    }

    const eligibility = evaluateListenerEligibility(dob);
    const nowMs = Date.now();
    const cleanFullNameKey = normalizePersonName(fullName);
    const cleanPhotoKey = profilePhotoUrl.trim();
    const existing =
      appState.listeners.find((l) => l.userId === userId) ??
      appState.listeners.find(
        (l) =>
          cleanFullNameKey &&
          cleanPhotoKey &&
          normalizePersonName(l.fullName) === cleanFullNameKey &&
          l.profilePhotoUrl.trim() === cleanPhotoKey,
      );

    // Feature 8: Auto-blur ID Proof Number -> "XXXX XXXX 1234", NEVER expose raw ID image
    const maskedId = maskIdProofNumber(idProofNumber || '1234');
    const normalizedLangs = normalizeLanguagesArray(languages, language);
    const formattedLangDisplay = formatLanguagesDisplay(normalizedLangs);

    const record: ListenerApplication = {
      id: existing?.id ?? `lst_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
      userId,
      fullName: fullName.trim(),
      dob,
      ageYears: eligibility.ageYears,
      profilePhotoUrl,
      voiceSampleUrl,
      voiceDurationSec: Math.max(1, Math.min(30, Number(voiceDurationSec) || 10)),
      idProofType: idProofType || 'Aadhaar',
      idProofUrl: '',
      idProofNumberMasked: maskedId,
      aadhaarMasked: maskedId,
      verificationStatus: existing?.verificationStatus ?? 'none',
      status: existing?.status ?? 'active',
      topic: topic?.trim() || 'Friendship & Talk',
      language: formattedLangDisplay,
      languages: normalizedLangs,
      bio: bio?.trim() || 'Friendly listener ready for audio & video talks.',
      approvalStatus: eligibility.status,
      ...(eligibility.rejectionReason
        ? { rejectionReason: eligibility.rejectionReason }
        : {}),
      isLive: false,
      audioAvailable: existing?.audioAvailable !== false,
      videoAvailable: existing?.videoAvailable !== false,
      audioRatePerMin: resolveListenerRates(existing).audioRatePerMin,
      videoRatePerMin: resolveListenerRates(existing).videoRatePerMin,
      rating: existing?.rating ?? 5.0,
      totalRating: existing?.totalRating ?? 0,
      ratingCount: existing?.ratingCount ?? 0,
      avgRating: existing?.avgRating ?? existing?.rating ?? 5.0,
      totalEarningsRs: existing?.totalEarningsRs ?? 0,
      availableEarningsRs: existing?.availableEarningsRs ?? 0,
      withdrawnRs: existing?.withdrawnRs ?? 0,
      ...(existing?.savedUpiId ? { savedUpiId: existing.savedUpiId } : {}),
      followersCount: existing?.followersCount ?? 0,
      createdAtMs: existing?.createdAtMs ?? nowMs,
      updatedAtMs: nowMs,
    };

    if (existing) {
      appState.listeners = appState.listeners.map((l) =>
        l.id === existing.id ? record : l,
      );
    } else {
      appState.listeners.unshift(record);
    }

    if (!user.profileCompleted || /^user\s*\d+$/i.test(user.name?.trim() || '')) {
      user.name = record.fullName;
      user.profileCompleted = true;
    }
    user.photoUrl = record.profilePhotoUrl;
    user.language = record.language;
    user.languages = record.languages;
    user.updatedAtMs = nowMs;

    if (eligibility.status === 'Rejected') {
      user.notifications.unshift({
        id: `notif_${nowMs}`,
        userId: user.id,
        title: 'Application Rejected',
        message: 'Your application was rejected (Must be 18+ years old).',
        kind: 'rejected',
        type: 'verified',
        targetTab: 'profile',
        read: false,
        createdAtMs: nowMs,
      });
    } else {
      user.notifications.unshift({
        id: `notif_${nowMs}`,
        userId: user.id,
        title: 'Application Submitted',
        message: 'Your listener application is Pending Approval from Admin.',
        kind: 'info',
        type: 'verified',
        targetTab: 'profile',
        read: false,
        createdAtMs: nowMs,
      });
    }

    broadcastState('listener:applied');
    res.json({ listener: redactListenerIdFields(record, 'admin'), state: sanitizePublicState() });
  });

  // Feature 6 & 8: Listener Verify Now (Selfie + Masked Aadhaar) & Admin Verify Decision
  app.post('/api/listeners/verify-submit', (req, res) => {
    const { listenerId, selfieUrl, aadhaarNumber } = req.body as {
      listenerId: string;
      selfieUrl: string;
      aadhaarNumber: string;
    };
    const listener = appState.listeners.find((l) => l.id === listenerId);
    if (!listener) {
      res.status(404).json({ error: 'Listener profile not found.' });
      return;
    }
    if (!selfieUrl?.trim()) {
      res.status(400).json({ error: 'Selfie upload is required.' });
      return;
    }
    const cleanDigits = String(aadhaarNumber ?? '').replace(/\s+/g, '');
    if (cleanDigits.length < 4) {
      res.status(400).json({ error: 'Please enter valid Aadhaar / PAN number.' });
      return;
    }
    const nowMs = Date.now();
    listener.selfieUrl = selfieUrl.trim();
    listener.aadhaarMasked = maskIdProofNumber(cleanDigits);
    listener.idProofNumberMasked = listener.aadhaarMasked;
    listener.verificationStatus = 'pending';
    listener.updatedAtMs = nowMs;

    broadcastState('listener:verify_submitted');
    res.json({ listener: redactListenerIdFields(listener, 'admin'), state: sanitizePublicState() });
  });

  app.post('/api/admin/verify-decision', (req, res) => {
    const { listenerId, decision, reason } = req.body as {
      listenerId: string;
      decision: 'verified' | 'rejected';
      reason?: string;
    };
    const listener = appState.listeners.find((l) => l.id === listenerId);
    if (!listener) {
      res.status(404).json({ error: 'Listener not found.' });
      return;
    }
    const nowMs = Date.now();
    listener.verificationStatus = decision === 'verified' ? 'verified' : 'rejected';
    listener.updatedAtMs = nowMs;

    const user = appState.users.find((u) => u.id === listener.userId);
    pushUserNotification(user, {
      title: decision === 'verified' ? 'Verified Approved' : 'Verification Rejected',
      message:
        decision === 'verified'
          ? 'Your profile is now Verified with a green tick badge!'
          : `Verification was rejected${reason ? `: ${reason}` : '.'}`,
      type: 'verified',
      targetTab: 'profile',
      kind: decision === 'verified' ? 'approved' : 'rejected',
      nowMs,
    });

    broadcastState('admin:verify_decision');
    res.json({ listener: redactListenerIdFields(listener, 'admin'), state: sanitizePublicState() });
  });

  // Feature 7: Dynamic Commission Settings (Future Call + Chat only)
  app.post('/api/admin/commission', (req, res) => {
    const { adminId, listenerPercent, adminPercent } = req.body as {
      adminId?: string;
      listenerPercent: number | string;
      adminPercent: number | string;
    };
    const check = validateCommissionSplit(listenerPercent, adminPercent);
    if (!check.ok) {
      res.status(400).json({ error: check.error });
      return;
    }
    appState = updateAppConfigAndKeepHistoricalEarnings(
      appState,
      { listenerPercent: check.listenerPercent, adminPercent: check.adminPercent },
      adminId || 'admin',
      Date.now(),
    );
    broadcastState('admin:commission_updated');
    res.json({ appConfig: appState.appConfig, state: sanitizePublicState() });
  });

  // Feature 10: Admin Listener Block (1D, 3D, 7D, Permanent) & Unblock Now
  app.post('/api/admin/listener-block', (req, res) => {
    const { listenerId, duration, reason, adminId } = req.body as {
      listenerId: string;
      duration: Exclude<ListenerBlockDuration, ''>;
      reason: string;
      adminId?: string;
    };
    const listenerIdx = appState.listeners.findIndex((l) => l.id === listenerId);
    if (listenerIdx < 0) {
      res.status(404).json({ error: 'Listener not found.' });
      return;
    }
    const validDurations = ['1D', '3D', '7D', 'Permanent'] as const;
    if (!validDurations.includes(duration)) {
      res.status(400).json({ error: 'Invalid block duration.' });
      return;
    }
    const nowMs = Date.now();
    const updatedListener = blockListenerPure({
      listener: appState.listeners[listenerIdx],
      duration,
      reason: reason || 'Policy violation',
      adminId: adminId || 'admin',
      nowMs,
    });
    appState.listeners[listenerIdx] = updatedListener;

    // End any active call for the blocked listener immediately
    for (const call of appState.calls) {
      if (
        call.listenerId === updatedListener.id &&
        (call.status === 'ringing' || call.status === 'active' || call.status === 'reconnecting')
      ) {
        call.status = 'ended';
        call.endedAtMs = nowMs;
        upsertHistoryForCall(call, 'disconnected', nowMs);
      }
    }

    const user = appState.users.find((u) => u.id === updatedListener.userId);
    pushUserNotification(user, {
      title: `Blocked (${duration})`,
      message: `Blocked ${duration}. Reason: ${updatedListener.blockReason}. Contact likeapp.support@gmail.com`,
      type: 'block',
      targetTab: 'profile',
      kind: 'rejected',
      nowMs,
    });

    broadcastState('admin:listener_blocked');
    res.json({ listener: updatedListener, state: sanitizePublicState() });
  });

  app.post('/api/admin/listener-unblock', (req, res) => {
    const { listenerId, adminId, reason } = req.body as {
      listenerId: string;
      adminId?: string;
      reason?: string;
    };
    const listenerIdx = appState.listeners.findIndex((l) => l.id === listenerId);
    if (listenerIdx < 0) {
      res.status(404).json({ error: 'Listener not found.' });
      return;
    }
    const nowMs = Date.now();
    const updatedListener = unblockListenerPure({
      listener: appState.listeners[listenerIdx],
      adminId: adminId || 'admin',
      reason,
      nowMs,
    });
    appState.listeners[listenerIdx] = updatedListener;

    const user = appState.users.find((u) => u.id === updatedListener.userId);
    pushUserNotification(user, {
      title: 'Listener Unblocked',
      message: 'Your listener profile is Active again. You can Go Online.',
      type: 'block',
      targetTab: 'profile',
      kind: 'approved',
      nowMs,
    });

    broadcastState('admin:listener_unblocked');
    res.json({ listener: updatedListener, state: sanitizePublicState() });
  });

  // Feature 11: Admin Promo Notification Broadcast
  app.post('/api/admin/promo-notification', (req, res) => {
    const { title, body } = req.body as { title: string; body: string };
    const cleanTitle = String(title ?? '').trim() || 'New Offer!';
    const cleanBody = String(body ?? '').trim();
    if (!cleanBody) {
      res.status(400).json({ error: 'Promo message is required.' });
      return;
    }
    const nowMs = Date.now();
    for (const u of appState.users) {
      if (u.isBlocked) continue;
      pushUserNotification(u, {
        title: cleanTitle,
        message: cleanBody,
        type: 'promo',
        targetTab: 'wallet',
        kind: 'info',
        nowMs,
      });
    }
    broadcastState('admin:promo_sent');
    res.json({ ok: true, state: sanitizePublicState() });
  });

  // Admin: Approve or Reject Listener Application
  app.post('/api/admin/listener-decision', (req, res) => {
    const { listenerId, decision, reason } = req.body as {
      listenerId: string;
      decision: 'Approved' | 'Rejected';
      reason?: string;
    };
    const listener = appState.listeners.find((l) => l.id === listenerId);
    if (!listener) {
      res.status(404).json({ error: 'Listener application not found.' });
      return;
    }
    const user = appState.users.find((u) => u.id === listener.userId);
    const nowMs = Date.now();

    listener.approvalStatus = decision;
    listener.updatedAtMs = nowMs;

    if (decision === 'Approved') {
      delete listener.rejectionReason;
      listener.isLive = true;
      listener.audioAvailable = listener.audioAvailable !== false;
      listener.videoAvailable = listener.videoAvailable !== false;
      listener.audioRatePerMin = resolveListenerRates(listener).audioRatePerMin;
      listener.videoRatePerMin = resolveListenerRates(listener).videoRatePerMin;
      listener.rating = listener.rating ?? 5.0;
      listener.ratingCount = listener.ratingCount ?? 0;
      if (user) {
        if (user.role !== 'admin') user.role = 'listener';
        if (!user.profileCompleted || /^user\s*\d+$/i.test(user.name?.trim() || '')) {
          user.name = listener.fullName;
          user.profileCompleted = true;
        }
        user.isOnline = true;
        user.lastSeenMs = nowMs;
        user.photoUrl = listener.profilePhotoUrl;
        if (listener.languages?.length) {
          user.languages = listener.languages;
          user.language = listener.language;
        }
        user.notifications.unshift({
          id: `notif_${nowMs}`,
          title: 'Listener Approved',
          message: 'Congratulations! You are approved and live now in Online Listeners.',
          kind: 'approved',
          read: false,
          createdAtMs: nowMs,
        });
      }
    } else {
      listener.isLive = false;
      listener.rejectionReason =
        reason?.trim() || 'ID proof or voice sample did not meet guidelines.';
      if (user) {
        user.notifications.unshift({
          id: `notif_${nowMs}`,
          title: 'Application Rejected',
          message: `Your application was rejected (${listener.rejectionReason})`,
          kind: 'rejected',
          read: false,
          createdAtMs: nowMs,
        });
      }
    }

    broadcastState('admin:listener_decision');
    res.json({ listener, state: sanitizePublicState() });
  });

  // Admin: Remove Approved Listener
  app.post('/api/admin/listener-remove', (req, res) => {
    const { listenerId } = req.body as { listenerId: string };
    const listener = appState.listeners.find((l) => l.id === listenerId);
    if (!listener) {
      res.status(404).json({ error: 'Listener not found.' });
      return;
    }

    appState.listeners = appState.listeners.filter((l) => l.id !== listenerId);
    const user = appState.users.find((u) => u.id === listener.userId);
    if (user && user.role !== 'admin') {
      user.role = 'user';
      user.updatedAtMs = Date.now();
    }
    for (const room of appState.rooms) {
      if (room.hostListenerId === listenerId) {
        room.isActive = false;
      }
    }

    broadcastState('admin:listener_removed');
    res.json({ ok: true, state: sanitizePublicState() });
  });

  // Listener: Toggle Live status (ONLY Approved & Unblocked)
  app.post('/api/listeners/toggle-live', (req, res) => {
    const { listenerId, isLive } = req.body as {
      listenerId: string;
      isLive: boolean;
    };
    const listener = appState.listeners.find((l) => l.id === listenerId);
    if (!listener) {
      res.status(404).json({ error: 'Listener profile not found.' });
      return;
    }
    const user = appState.users.find((u) => u.id === listener.userId);
    if (!canListenerGoLive(listener, user)) {
      res.status(403).json({
        error: 'Only Admin-Approved Listeners can go Live.',
      });
      return;
    }
    listener.isLive = Boolean(isLive);
    if (listener.isLive && listener.audioAvailable === false && listener.videoAvailable === false) {
      listener.audioAvailable = true;
    }
    listener.updatedAtMs = Date.now();
    if (listener.isLive && user) {
      user.isOnline = true;
      user.lastSeenMs = Date.now();
    }
    broadcastState('listener:live');
    res.json({ listener, state: sanitizePublicState() });
  });

  // Listener: Separate Audio / Video Availability Toggles + Go Online
  app.post('/api/listeners/availability', (req, res) => {
    const { listenerId, audioAvailable, videoAvailable, isLive } = req.body as {
      listenerId: string;
      audioAvailable?: boolean;
      videoAvailable?: boolean;
      isLive?: boolean;
    };
    const listener = appState.listeners.find((l) => l.id === listenerId);
    if (!listener) {
      res.status(404).json({ error: 'Listener profile not found.' });
      return;
    }
    const user = appState.users.find((u) => u.id === listener.userId);
    if (!canListenerGoLive(listener, user)) {
      res.status(403).json({
        error: 'Only Admin-Approved Listeners can update availability.',
      });
      return;
    }

    if (typeof audioAvailable === 'boolean') {
      listener.audioAvailable = audioAvailable;
    }
    if (typeof videoAvailable === 'boolean') {
      listener.videoAvailable = videoAvailable;
    }
    if (typeof isLive === 'boolean') {
      listener.isLive = isLive;
    }
    if (listener.audioAvailable === false && listener.videoAvailable === false) {
      if (isLive === true) {
        listener.audioAvailable = true;
      } else {
        listener.isLive = false;
      }
    }
    listener.updatedAtMs = Date.now();
    if (listener.isLive && user) {
      user.isOnline = true;
      user.lastSeenMs = Date.now();
    }
    broadcastState('listener:availability');
    res.json({ listener, state: sanitizePublicState() });
  });

  // Host: Update Spoken Languages (supports 1..12 languages; host appears in every selected language)
  app.post('/api/listeners/languages', (req, res) => {
    const { listenerId, languages } = req.body as {
      listenerId: string;
      languages: string[];
    };
    const listener = appState.listeners.find((l) => l.id === listenerId);
    if (!listener) {
      res.status(404).json({ error: 'Host profile not found.' });
      return;
    }
    const normalized = normalizeLanguagesArray(languages);
    listener.languages = normalized;
    listener.language = formatLanguagesDisplay(normalized);
    listener.updatedAtMs = Date.now();

    const user = appState.users.find((u) => u.id === listener.userId);
    if (user) {
      user.languages = normalized;
      user.language = listener.language;
      user.updatedAtMs = Date.now();
    }

    broadcastState('listener:languages');
    res.json({ listener, state: sanitizePublicState() });
  });

  // Listener: Set Custom Audio (₹3-₹10/min) & Video (₹8-₹15/min) Per-Minute Rates
  app.post('/api/listeners/rates', (req, res) => {
    const { listenerId, audioRatePerMin, videoRatePerMin } = req.body as {
      listenerId: string;
      audioRatePerMin?: number | string;
      videoRatePerMin?: number | string;
    };
    const listener = appState.listeners.find((l) => l.id === listenerId);
    if (!listener) {
      res.status(404).json({ error: 'Listener profile not found.' });
      return;
    }

    const rateCheck = validateAndNormalizeListenerRates(
      audioRatePerMin ?? '',
      videoRatePerMin ?? '',
    );
    if (!rateCheck.ok) {
      res.status(400).json({ error: rateCheck.error });
      return;
    }

    listener.audioRatePerMin = rateCheck.audioRatePerMin;
    listener.videoRatePerMin = rateCheck.videoRatePerMin;
    listener.updatedAtMs = Date.now();

    broadcastState('listener:rates');
    res.json({ listener, state: sanitizePublicState() });
  });

  // Admin: Block / Unblock User
  app.post('/api/admin/user-block', (req, res) => {
    const { userId, isBlocked } = req.body as {
      userId: string;
      isBlocked: boolean;
    };
    const user = appState.users.find((u) => u.id === userId);
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    user.isBlocked = Boolean(isBlocked);
    user.updatedAtMs = Date.now();

    const listener = appState.listeners.find((l) => l.userId === userId);
    if (listener && user.isBlocked) {
      listener.isLive = false;
    }
    if (user.isBlocked) {
      for (const room of appState.rooms) {
        if (room.hostUserId === userId) room.isActive = false;
      }
    }

    broadcastState('admin:user_block');
    res.json({ ok: true, state: sanitizePublicState() });
  });

  // Cashfree Create Order (Caller Only — Listeners receive Access Denied)
  app.post('/api/cashfree/create-order', async (req, res) => {
    const { userId, packId, returnOrigin } = (req.body || {}) as {
      userId?: string;
      packId?: string;
      returnOrigin?: string;
    };
    const user = appState.users.find((u) => u.id === userId);
    const pack = RECHARGE_PACKS.find((p) => p.id === packId);
    if (!user) {
      res.status(400).json({ error: 'Invalid user or recharge pack.' });
      return;
    }
    if (user.role === 'listener') {
      res.status(403).json({ error: 'Access Denied' });
      return;
    }
    if (!pack) {
      res.status(400).json({ error: 'Invalid user or recharge pack.' });
      return;
    }
    if (!CASHFREE_APP_ID || !CASHFREE_SECRET_KEY) {
      res.status(503).json({
        error:
          'Cashfree Test Mode credentials are not configured on the server.',
      });
      return;
    }

    const nowMs = Date.now();
    for (const [k, v] of pendingCashfreeOrders.entries()) {
      if (nowMs - v.createdAtMs > 24 * 60 * 60 * 1000) {
        pendingCashfreeOrders.delete(k);
      }
    }

    const orderId = `like_${pack.id}_${nowMs}_${crypto
      .randomBytes(3)
      .toString('hex')}`;
    const hostHeader = String(
      req.get('x-forwarded-host') || req.get('host') || 'localhost:3000',
    ).split(',')[0].trim();
    const protoHeader = String(
      req.get('x-forwarded-proto') || req.protocol || 'http',
    ).split(',')[0].trim();
    const fallbackOrigin = `${protoHeader}://${hostHeader}`;
    const returnUrl = buildSafeCashfreeReturnUrl(
      returnOrigin,
      fallbackOrigin,
      pack.id,
    );

    try {
      const cfRes = await fetch(`${getCashfreeApiBase(CASHFREE_ENV)}/orders`, {
        method: 'POST',
        signal: AbortSignal.timeout(12_000),
        headers: {
          'Content-Type': 'application/json',
          'x-api-version': CASHFREE_API_VERSION,
          'x-client-id': CASHFREE_APP_ID,
          'x-client-secret': CASHFREE_SECRET_KEY,
        },
        body: JSON.stringify({
          order_id: orderId,
          order_amount: pack.priceRs,
          order_currency: 'INR',
          customer_details: {
            customer_id: sanitizeCashfreeCustomerId(user.id),
            customer_phone: sanitizeCashfreePhone(user.phone),
            customer_name: (user.name || 'LIKE User').slice(0, 60),
          },
          order_meta: {
            return_url: returnUrl,
          },
          order_tags: {
            packId: pack.id,
            userId: user.id.slice(0, 120),
          },
          order_note: `LIKE Pack ${pack.id}`,
        }),
      });

      const cfData = (await cfRes.json()) as {
        order_id?: string;
        cf_order_id?: string | number;
        payment_session_id?: string;
        order_amount?: number;
        order_currency?: string;
        message?: string;
      };

      if (!cfRes.ok || !cfData.payment_session_id || !cfData.order_id) {
        res.status(502).json({
          error:
            cfData.message ||
            `Cashfree order creation failed (HTTP ${cfRes.status}).`,
        });
        return;
      }

      const createdOrderId = String(cfData.order_id);
      const createdCfOrderId = cfData.cf_order_id
        ? String(cfData.cf_order_id)
        : undefined;

      pendingCashfreeOrders.set(createdOrderId, {
        orderId: createdOrderId,
        cfOrderId: createdCfOrderId,
        userId: user.id,
        packId: pack.id,
        amountRs: pack.priceRs,
        createdAtMs: nowMs,
      });

      res.json({
        ok: true,
        orderId: createdOrderId,
        cfOrderId: createdCfOrderId,
        paymentSessionId: cfData.payment_session_id,
        orderAmount: Number(cfData.order_amount ?? pack.priceRs),
        currency: cfData.order_currency || 'INR',
        mode: CASHFREE_ENV,
        pack,
      });
    } catch (err) {
      res.status(502).json({
        error:
          err instanceof Error
            ? `Cashfree connection failed: ${err.message}`
            : 'Unable to reach Cashfree Checkout.',
      });
    }
  });

  // Cashfree Verify Order & Credit Wallet + Minutes
  app.post('/api/cashfree/verify', async (req, res) => {
    const { userId, packId, orderId } = (req.body || {}) as {
      userId?: string;
      packId?: string;
      orderId?: string;
    };

    const cleanOrderId = String(orderId ?? '').trim();
    if (!cleanOrderId || !/^[a-zA-Z0-9_-]{4,100}$/.test(cleanOrderId)) {
      res.status(400).json({ error: 'Invalid Cashfree order ID.' });
      return;
    }

    const user = appState.users.find((u) => u.id === userId);
    if (!user) {
      res.status(400).json({ error: 'Invalid user.' });
      return;
    }
    if (user.role === 'listener') {
      res.status(403).json({ error: 'Access Denied' });
      return;
    }

    // Idempotent check: prevent double-crediting the same Cashfree order
    const alreadyRecorded = appState.payments.find(
      (p) => p.cashfreeOrderId === cleanOrderId,
    );
    if (alreadyRecorded) {
      if (alreadyRecorded.userId !== user.id) {
        res.status(403).json({ error: 'Order belongs to another account.' });
        return;
      }
      res.json({
        ok: true,
        verified: true,
        alreadyCredited: true,
        payment: alreadyRecorded,
        state: sanitizePublicState(),
      });
      return;
    }

    if (!CASHFREE_APP_ID || !CASHFREE_SECRET_KEY) {
      res.status(503).json({
        error:
          'Cashfree Test Mode credentials are not configured on the server.',
      });
      return;
    }

    try {
      const orderRes = await fetch(
        `${getCashfreeApiBase(CASHFREE_ENV)}/orders/${encodeURIComponent(
          cleanOrderId,
        )}`,
        {
          method: 'GET',
          signal: AbortSignal.timeout(12_000),
          headers: {
            'x-api-version': CASHFREE_API_VERSION,
            'x-client-id': CASHFREE_APP_ID,
            'x-client-secret': CASHFREE_SECRET_KEY,
          },
        },
      );

      const cfOrder = (await orderRes.json()) as {
        order_id?: string;
        cf_order_id?: string | number;
        order_status?: string;
        order_amount?: number | string;
        order_currency?: string;
        order_tags?: { packId?: string; userId?: string } | null;
        message?: string;
      };

      if (!orderRes.ok) {
        res.status(400).json({
          ok: false,
          verified: false,
          error: cfOrder.message || 'Unable to verify Cashfree order.',
        });
        return;
      }

      const pending = pendingCashfreeOrders.get(cleanOrderId);
      const taggedUserId = cfOrder.order_tags?.userId;
      if (
        (pending && pending.userId !== user.id) ||
        (taggedUserId && taggedUserId !== user.id)
      ) {
        res.status(403).json({ error: 'Order does not belong to this user.' });
        return;
      }

      const resolvedPackId =
        pending?.packId || cfOrder.order_tags?.packId || packId;
      const pack = RECHARGE_PACKS.find((p) => p.id === resolvedPackId);
      if (!pack) {
        res.status(400).json({ error: 'Invalid recharge pack for order.' });
        return;
      }

      const verification = evaluateCashfreeOrderVerification({
        orderStatus: cfOrder.order_status,
        orderAmount: cfOrder.order_amount,
        orderCurrency: cfOrder.order_currency,
        pack,
      });

      if (!verification.ok) {
        res.status(400).json({
          ok: false,
          verified: false,
          orderStatus: verification.orderStatus,
          error: verification.reason,
        });
        return;
      }

      let cfPaymentId = `cf_pay_${Date.now()}`;
      let paymentMethod = normalizeCashfreePaymentMethod(undefined);
      try {
        const payRes = await fetch(
          `${getCashfreeApiBase(CASHFREE_ENV)}/orders/${encodeURIComponent(
            cleanOrderId,
          )}/payments`,
          {
            method: 'GET',
            signal: AbortSignal.timeout(8_000),
            headers: {
              'x-api-version': CASHFREE_API_VERSION,
              'x-client-id': CASHFREE_APP_ID,
              'x-client-secret': CASHFREE_SECRET_KEY,
            },
          },
        );
        if (payRes.ok) {
          const payList = (await payRes.json()) as Array<{
            cf_payment_id?: string | number;
            payment_status?: string;
            payment_group?: string;
          }>;
          const paidEntry =
            payList.find(
              (item) =>
                String(item.payment_status ?? '').toUpperCase() === 'SUCCESS',
            ) ?? payList[0];
          if (paidEntry?.cf_payment_id) {
            cfPaymentId = String(paidEntry.cf_payment_id);
          }
          if (paidEntry?.payment_group) {
            paymentMethod = normalizeCashfreePaymentMethod(
              paidEntry.payment_group,
            );
          }
        }
      } catch {
        // Non-fatal; order_status === PAID already confirmed by Cashfree Orders API
      }

      const nowMs = Date.now();
      user.balanceRs = roundRs(user.balanceRs + pack.priceRs);
      user.audioPackMinutes += pack.audioMinutes;
      user.videoPackMinutes += pack.videoMinutes;
      user.updatedAtMs = nowMs;

      const payment: PaymentRecord = {
        id: `pay_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
        userId: user.id,
        userName: user.name,
        packId: pack.id,
        packTitle: pack.titleEn,
        amountRs: pack.priceRs,
        audioMinutesAdded: pack.audioMinutes,
        videoMinutesAdded: pack.videoMinutes,
        method: paymentMethod,
        gateway: 'cashfree',
        cashfreeOrderId: cleanOrderId,
        cashfreePaymentId: cfPaymentId,
        cfOrderId: cfOrder.cf_order_id ? String(cfOrder.cf_order_id) : undefined,
        status: 'Captured',
        timestampMs: nowMs,
      };
      appState.payments.unshift(payment);
      pendingCashfreeOrders.delete(cleanOrderId);

      const minsAddedSummary = [
        pack.audioMinutes > 0 ? `${pack.audioMinutes} Audio Mins` : '',
        pack.videoMinutes > 0 ? `${pack.videoMinutes} Video Mins` : '',
      ]
        .filter(Boolean)
        .join(' & ');

      pushUserNotification(user, {
        title: 'Recharge Success',
        message: minsAddedSummary
          ? `Rs.${formatRs(pack.priceRs)} & ${minsAddedSummary} added to your LIKE Wallet.`
          : `Rs.${formatRs(pack.priceRs)} added to your LIKE Wallet.`,
        type: 'recharge',
        targetTab: 'wallet',
        kind: 'approved',
        nowMs,
      });

      broadcastState('wallet:recharged');
      res.json({
        ok: true,
        verified: true,
        payment,
        pack,
        state: sanitizePublicState(),
      });
    } catch (err) {
      res.status(502).json({
        ok: false,
        error:
          err instanceof Error
            ? `Cashfree verification error: ${err.message}`
            : 'Unable to verify Cashfree payment.',
      });
    }
  });

  // Save UPI ID once on Listener Profile
  app.post('/api/wallet/save-upi', (req, res) => {
    const { listenerId, upiId } = req.body as {
      listenerId: string;
      upiId: string;
    };
    const listener = appState.listeners.find((l) => l.id === listenerId);
    if (!listener) {
      res.status(404).json({ error: 'Listener profile not found.' });
      return;
    }
    const clean = (upiId ?? '').trim();
    if (!isValidUpiId(clean)) {
      res.status(400).json({
        error: 'Please enter a valid UPI ID (Example: name@okhdfcbank).',
      });
      return;
    }
    listener.savedUpiId = clean;
    listener.updatedAtMs = Date.now();
    broadcastState('wallet:upi_saved');
    res.json({ listener, state: sanitizePublicState() });
  });

  // Listener Auto-Payout Withdraw (Minimum Rs.50)
  app.post('/api/wallet/withdraw', (req, res) => {
    const { listenerId, amountInput, upiId, withdrawId } = req.body as {
      listenerId: string;
      amountInput: number | string;
      upiId?: string;
      withdrawId?: string;
    };
    const listener = appState.listeners.find((l) => l.id === listenerId);
    if (!listener) {
      res.status(404).json({ error: 'Listener profile not found.' });
      return;
    }

    const targetUpi = (upiId?.trim() || listener.savedUpiId || '').trim();
    const check = validateAndComputeWithdraw({
      availableEarningsRs: listener.availableEarningsRs,
      amountInput,
      upiId: targetUpi,
    });
    if (!check.ok) {
      res.status(400).json({ error: check.error });
      return;
    }

    const nowMs = Date.now();
    listener.savedUpiId = check.cleanUpiId;
    listener.availableEarningsRs = roundRs(
      Math.max(0, listener.availableEarningsRs - check.amountRs),
    );
    listener.withdrawnRs = roundRs(listener.withdrawnRs + check.amountRs);
    listener.updatedAtMs = nowMs;

    const resolvedWithdrawId =
      isValidClientWithdrawId(withdrawId) &&
      !appState.withdraws.some((w) => w.id === withdrawId.trim())
        ? withdrawId.trim()
        : `wd_${nowMs}_${Math.random().toString(36).slice(2, 6)}`;

    const withdraw: WithdrawRecord = {
      id: resolvedWithdrawId,
      listenerId: listener.id,
      listenerUserId: listener.userId,
      listenerName: listener.fullName,
      amountRs: check.amountRs,
      feeRs: check.feeRs,
      netAmountRs: check.netAmountRs,
      upiId: check.cleanUpiId,
      status: 'Pending',
      payoutRef: `cf_payout_${nowMs}`,
      createdAtMs: nowMs,
    };
    appState.withdraws.unshift(withdraw);

    const user = appState.users.find((u) => u.id === listener.userId);
    pushUserNotification(user, {
      title: 'Withdraw Request Submitted',
      message: `₹${formatRs(check.netAmountRs)} payout to ${check.cleanUpiId} is Pending admin review.`,
      type: 'withdraw',
      targetTab: 'wallet',
      kind: 'payout',
      nowMs,
    });

    broadcastState('wallet:withdraw');
    res.json({ withdraw, state: sanitizePublicState() });
  });

  // Feature 9: Admin Payout Decision (Approve / Reject -> Return to wallet)
  app.post('/api/admin/withdraw-decision', (req, res) => {
    const { withdrawId, decision } = req.body as {
      withdrawId: string;
      decision: 'Approved' | 'Rejected';
    };
    const wdIdx = appState.withdraws.findIndex((w) => w.id === withdrawId);
    if (wdIdx < 0) {
      res.status(404).json({ error: 'Withdrawal record not found.' });
      return;
    }
    const withdraw = appState.withdraws[wdIdx];
    const listenerIdx = appState.listeners.findIndex((l) => l.id === withdraw.listenerId);
    if (listenerIdx < 0) {
      res.status(404).json({ error: 'Listener not found.' });
      return;
    }
    const nowMs = Date.now();
    const result = processWithdrawDecisionPure({
      withdraw,
      listener: appState.listeners[listenerIdx],
      decision: decision === 'Approved' ? 'Approved' : 'Rejected',
      nowMs,
    });
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }

    appState.withdraws[wdIdx] = result.withdraw;
    appState.listeners[listenerIdx] = result.listener;
    const recipient = appState.users.find((u) => u.id === result.listener.userId);
    pushUserNotification(recipient, {
      title: result.notification.title,
      message: result.notification.message,
      type: 'withdraw',
      targetTab: 'wallet',
      kind: result.notification.kind,
      nowMs,
    });

    broadcastState('admin:withdraw_decision');
    res.json({ withdraw: result.withdraw, state: sanitizePublicState() });
  });

  // 1-to-1 Calls: Start, Accept, Update Controls/Resume/Reconnect, End
  app.post('/api/calls/start', (req, res) => {
    const { callerUserId, listenerId, callType, callId } = req.body as {
      callerUserId: string;
      listenerId: string;
      callType: CallType;
      callId?: string;
    };
    const caller = appState.users.find((u) => u.id === callerUserId);
    const listener = appState.listeners.find((l) => l.id === listenerId);
    if (!caller || !listener) {
      res.status(404).json({ error: 'Caller or listener not found.' });
      return;
    }
    if (caller.isBlocked) {
      res.status(403).json({ error: 'Your account is blocked.' });
      return;
    }
    const listenerUser = appState.users.find((u) => u.id === listener.userId);
    if (isPairBlocked(caller, listenerUser)) {
      res.status(403).json({ error: 'You cannot call a blocked contact.' });
      return;
    }
    if (!canListenerGoLive(listener, listenerUser) || !listener.isLive) {
      res.status(409).json({ error: 'Listener is not live right now.' });
      return;
    }

    const cleanType: CallType = callType === 'video' ? 'video' : 'audio';
    const availability = resolveListenerAvailability(listener);
    if (cleanType === 'audio' && !availability.audioAvailable) {
      res.status(409).json({ error: 'Listener has Audio calls turned off right now.' });
      return;
    }
    if (cleanType === 'video' && !availability.videoAvailable) {
      res.status(409).json({ error: 'Listener has Video calls turned off right now.' });
      return;
    }

    const rates = resolveListenerRates(listener);
    const activeRatePerMin =
      cleanType === 'video' ? rates.videoRatePerMin : rates.audioRatePerMin;
    const freeSecondsLeft = Math.max(
      0,
      FREE_CALL_SECONDS_ALLOWANCE - (caller.freeMinutesUsed ?? 0),
    );
    const minNeeded = roundRs(Math.max(0.5, activeRatePerMin / 6));
    if (freeSecondsLeft <= 0 && caller.balanceRs < minNeeded) {
      res.status(402).json({
        error: 'Insufficient balance. Please add money to your wallet to start a call.',
      });
      return;
    }

    const nowMs = Date.now();
    const resolvedCallId =
      isValidClientCallId(callId) &&
      !appState.calls.some((c) => c.id === callId.trim())
        ? callId.trim()
        : `call_${nowMs}_${Math.random().toString(36).slice(2, 6)}`;

    const candidates = pickEligibleFailoverListeners({
      primaryListener: listener,
      allListeners: appState.listeners,
      allUsers: appState.users,
      caller,
      callType: cleanType,
      activeCalls: appState.calls,
      maxCandidates: 3,
    });
    const failoverQueue = buildTenSecondFailoverPlan(
      candidates.length > 0
        ? candidates
        : [
            {
              listenerId: listener.id,
              listenerUserId: listener.userId,
              listenerName: listener.fullName,
              listenerPhotoUrl: listener.profilePhotoUrl,
              ratePerMin: activeRatePerMin,
            },
          ],
    );
    const firstTarget = failoverQueue[0];

    const call: CallSessionRecord = {
      id: resolvedCallId,
      callerUserId: caller.id,
      callerName: caller.name,
      ...(caller.photoUrl ? { callerPhotoUrl: caller.photoUrl } : {}),
      listenerId: firstTarget.listenerId,
      listenerUserId: firstTarget.listenerUserId,
      listenerName: firstTarget.listenerName,
      listenerPhotoUrl: firstTarget.listenerPhotoUrl,
      callType: cleanType,
      ratePerMin: firstTarget.ratePerMin,
      status: 'ringing',
      videoPausedOnNetworkDrop: false,
      callerMuted: false,
      listenerMuted: false,
      callerCameraOn: cleanType === 'video',
      listenerCameraOn: cleanType === 'video',
      speakerOn: true,
      startedAtMs: nowMs,
      ringExpiresAtMs: nowMs + TOTAL_CALL_RING_MS,
      failoverIndex: 0,
      failoverQueue,
      billedSeconds: 0,
      totalChargedRs: 0,
      listenerEarnedRs: 0,
      appCommissionRs: 0,
      lastHeartbeatMs: nowMs,
    };
    appState.calls.unshift(call);
    appState.calls = appState.calls.slice(0, 50);
    caller.activeCallId = call.id;
    const firstListenerUser =
      appState.users.find((u) => u.id === firstTarget.listenerUserId) ?? listenerUser;
    if (firstListenerUser) {
      firstListenerUser.activeCallId = call.id;
      pushUserNotification(firstListenerUser, {
        senderUserId: caller.id,
        title: `${caller.name} is calling`,
        message: `Incoming 1-to-1 ${cleanType} call`,
        type: 'call',
        targetTab: 'calls',
        targetId: call.id,
        kind: 'info',
        nowMs,
      });
    }

    broadcastState('call:ringing');
    res.json({ call, state: sanitizePublicState() });
  });

  app.post('/api/calls/accept', (req, res) => {
    const { callId, acceptedByUserId } = req.body as {
      callId: string;
      acceptedByUserId?: string;
    };
    const call = appState.calls.find((c) => c.id === callId);
    if (!call) {
      res.status(404).json({ error: 'Call not found.' });
      return;
    }
    if (call.status !== 'ringing') {
      res.status(409).json({ error: 'Call is no longer ringing.' });
      return;
    }
    if (acceptedByUserId && acceptedByUserId !== call.listenerUserId) {
      res.status(409).json({ error: 'Call has moved to another listener.' });
      return;
    }
    const nowMs = Date.now();
    call.status = 'active';
    call.acceptedAtMs = call.acceptedAtMs ?? nowMs;
    call.lastHeartbeatMs = nowMs;
    if (Array.isArray(call.failoverQueue)) {
      const idx = call.failoverIndex ?? 0;
      call.failoverQueue = call.failoverQueue.map((target, i) =>
        i === idx ? { ...target, status: 'accepted' } : target,
      );
    }
    const caller = appState.users.find((u) => u.id === call.callerUserId);
    const listenerUser = appState.users.find((u) => u.id === call.listenerUserId);
    if (caller) caller.activeCallId = call.id;
    if (listenerUser) listenerUser.activeCallId = call.id;
    upsertHistoryForCall(call, 'ended_by_user', nowMs);

    broadcastState('call:accepted');
    res.json({ call, state: sanitizePublicState() });
  });

  app.post('/api/calls/update', (req, res) => {
    const {
      callId,
      status,
      videoPausedOnNetworkDrop,
      callerMuted,
      listenerMuted,
      callerCameraOn,
      listenerCameraOn,
      speakerOn,
    } = req.body as Partial<CallSessionRecord> & { callId: string };

    const call = appState.calls.find((c) => c.id === callId);
    if (!call) {
      res.status(404).json({ error: 'Call not found.' });
      return;
    }
    if (status && status !== 'ended' && status !== 'declined') {
      call.status = status;
    }
    if (typeof videoPausedOnNetworkDrop === 'boolean') {
      call.videoPausedOnNetworkDrop = videoPausedOnNetworkDrop;
    }
    if (typeof callerMuted === 'boolean') call.callerMuted = callerMuted;
    if (typeof listenerMuted === 'boolean') call.listenerMuted = listenerMuted;
    if (typeof callerCameraOn === 'boolean') call.callerCameraOn = callerCameraOn;
    if (typeof listenerCameraOn === 'boolean') {
      call.listenerCameraOn = listenerCameraOn;
    }
    if (typeof speakerOn === 'boolean') call.speakerOn = speakerOn;
    call.lastHeartbeatMs = Date.now();

    broadcastState('call:updated');
    res.json({ call, state: sanitizePublicState() });
  });

  app.post('/api/calls/end', (req, res) => {
    const { callId, reason, endedByUserId } = req.body as {
      callId: string;
      reason?: CallHistoryEntry['endedReason'];
      endedByUserId?: string;
    };
    const call = appState.calls.find((c) => c.id === callId);
    if (!call) {
      res.status(404).json({ error: 'Call not found.' });
      return;
    }
    const nowMs = Date.now();
    const wasRinging = call.status === 'ringing';

    // If current ringing listener declines while another listener remains in the 10s queue, advance immediately
    if (
      wasRinging &&
      reason === 'declined' &&
      endedByUserId &&
      endedByUserId === call.listenerUserId &&
      Array.isArray(call.failoverQueue) &&
      call.failoverQueue.length > 1
    ) {
      const step = evaluateRingingFailoverStep({
        startedAtMs: call.startedAtMs,
        ringExpiresAtMs: call.ringExpiresAtMs ?? call.startedAtMs + TOTAL_CALL_RING_MS,
        nowMs,
        failoverQueue: call.failoverQueue,
        failoverIndex: call.failoverIndex ?? 0,
        forceAdvanceFromDecline: true,
      });

      if (step.action === 'switch') {
        call.failoverQueue = step.nextQueue;
        call.failoverIndex = step.nextIndex;
        call.listenerId = step.nextTarget.listenerId;
        call.listenerUserId = step.nextTarget.listenerUserId;
        call.listenerName = step.nextTarget.listenerName;
        call.listenerPhotoUrl = step.nextTarget.listenerPhotoUrl;
        call.ratePerMin = step.nextTarget.ratePerMin;
        call.lastHeartbeatMs = nowMs;

        const prevListenerUser = appState.users.find(
          (u) => u.id === step.previousListenerUserId,
        );
        if (prevListenerUser && prevListenerUser.activeCallId === call.id) {
          prevListenerUser.activeCallId = null;
        }
        const nextListenerUser = appState.users.find(
          (u) => u.id === step.nextTarget.listenerUserId,
        );
        const caller = appState.users.find((u) => u.id === call.callerUserId);
        if (nextListenerUser) {
          nextListenerUser.activeCallId = call.id;
          pushUserNotification(nextListenerUser, {
            senderUserId: call.callerUserId,
            title: `${caller?.name || call.callerName} is calling`,
            message: `Incoming 1-to-1 ${call.callType} call`,
            type: 'call',
            targetTab: 'calls',
            targetId: call.id,
            kind: 'info',
            nowMs,
          });
        }

        broadcastState('call:failover');
        res.json({ call, failoverAdvanced: true, state: sanitizePublicState() });
        return;
      }
    }

    call.status = reason === 'declined' || reason === 'no_answer' || wasRinging ? 'declined' : 'ended';
    const resolvedReason: CallHistoryEntry['endedReason'] =
      wasRinging || !call.acceptedAtMs
        ? reason === 'no_answer'
          ? 'no_answer'
          : 'declined'
        : reason ?? 'ended_by_user';
    call.endedReason = resolvedReason;
    call.endedAtMs = nowMs;
    if (!call.acceptedAtMs) {
      call.billedSeconds = 0;
      call.freeSecondsUsed = 0;
      call.totalChargedRs = 0;
      call.listenerEarnedRs = 0;
      call.appCommissionRs = 0;
    }

    const caller = appState.users.find((u) => u.id === call.callerUserId);
    const listenerUser = appState.users.find((u) => u.id === call.listenerUserId);
    if (caller && caller.activeCallId === call.id) caller.activeCallId = null;
    if (listenerUser && listenerUser.activeCallId === call.id) {
      listenerUser.activeCallId = null;
    }
    if (Array.isArray(call.failoverQueue)) {
      for (const target of call.failoverQueue) {
        const u = appState.users.find((usr) => usr.id === target.listenerUserId);
        if (u && u.activeCallId === call.id) u.activeCallId = null;
      }
    }
    upsertHistoryForCall(call, resolvedReason, nowMs);

    broadcastState('call:ended');
    res.json({ call, state: sanitizePublicState() });
  });

  // Feature 5: Submit Call Rating (1 - 5 stars + Filtered Comment) to update Listener's real rating
  app.post('/api/calls/rate', (req, res) => {
    const { listenerId, stars, comment, callId } = req.body as {
      listenerId: string;
      stars: number;
      comment?: string;
      callId?: string;
    };
    const listenerIdx = appState.listeners.findIndex((l) => l.id === listenerId);
    if (listenerIdx < 0) {
      res.status(404).json({ error: 'Listener not found.' });
      return;
    }
    const result = applyRatingToListenerPure({
      listener: appState.listeners[listenerIdx],
      stars,
      comment,
    });
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    appState.listeners[listenerIdx] = {
      ...result.listener,
      updatedAtMs: Date.now(),
    };
    if (callId) {
      appState.callHistory = appState.callHistory.map((h) =>
        h.callId === callId
          ? {
              ...h,
              rated: true,
              ratingStars: Math.round(Number(stars)),
              ...(comment?.trim() ? { ratingComment: comment.trim() } : {}),
            }
          : h,
      );
    }
    broadcastState('listener:rated');
    res.json({
      listener: appState.listeners[listenerIdx],
      lowRatingWarning: result.lowRatingWarning,
      state: sanitizePublicState(),
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({
    server,
    path: '/ws',
    perMessageDeflate: false,
  });
  const socketUserMap = new Map<WebSocket, string>();

  wss.on('connection', (socket) => {
    wsClients.add(socket);
    socket.send(
      JSON.stringify({
        type: 'state:init',
        state: sanitizePublicState(),
        serverTimeMs: Date.now(),
      }),
    );

    socket.on('message', (raw) => {
      try {
        const msg = JSON.parse(String(raw)) as {
          type?: string;
          userId?: string;
          callId?: string;
          fromUserId?: string;
          toUserId?: string;
          signalType?: string;
          payload?: unknown;
        };

        if (msg.type === 'ws:ping') {
          if (socket.readyState === 1) {
            socket.send(JSON.stringify({ type: 'ws:pong', ts: Date.now() }));
          }
          return;
        }

        if (msg.type === 'ws:register' && msg.userId) {
          socketUserMap.set(socket, msg.userId);
          cancelPendingOfflineTimer(msg.userId);
          const user = appState.users.find((u) => u.id === msg.userId);
          if (user) {
            const wasOffline = user.isOnline !== true;
            user.isOnline = true;
            user.lastSeenMs = Date.now();
            if (wasOffline) {
              broadcastState('user:online');
            }
          }
          return;
        }

        if (msg.type === 'chat:typing') {
          const typingMsg = msg as {
            type: 'chat:typing';
            chatId?: string;
            fromUserId?: string;
            toUserId?: string;
            isTyping?: boolean;
          };
          if (typingMsg.chatId && typingMsg.fromUserId && typingMsg.toUserId) {
            const relayPayload = JSON.stringify({
              type: 'chat:typing',
              chatId: typingMsg.chatId,
              fromUserId: typingMsg.fromUserId,
              toUserId: typingMsg.toUserId,
              isTyping: Boolean(typingMsg.isTyping),
            });
            for (const client of wsClients) {
              if (client === socket || client.readyState !== 1) continue;
              const clientUserId = socketUserMap.get(client);
              if (clientUserId === typingMsg.toUserId) {
                client.send(relayPayload);
              }
            }
          }
          return;
        }

        if (msg.type === 'call:signal' && msg.callId && msg.signalType) {
          const relayPayload = JSON.stringify({
            type: 'call:signal',
            callId: msg.callId,
            fromUserId: msg.fromUserId,
            toUserId: msg.toUserId,
            signalType: msg.signalType,
            payload: msg.payload ?? null,
          });

          let deliveredTargeted = false;
          for (const client of wsClients) {
            if (client === socket || client.readyState !== 1) continue;
            const clientUserId = socketUserMap.get(client);
            if (msg.toUserId && clientUserId === msg.toUserId) {
              client.send(relayPayload);
              deliveredTargeted = true;
            }
          }

          // Fallback relay to active sockets if target hasn't registered userId yet
          if (!deliveredTargeted) {
            for (const client of wsClients) {
              if (client === socket || client.readyState !== 1) continue;
              client.send(relayPayload);
            }
          }
        }
      } catch {
        // Ignore malformed WS incoming frames
      }
    });

    socket.on('close', () => {
      const uid = socketUserMap.get(socket);
      wsClients.delete(socket);
      socketUserMap.delete(socket);
      if (uid) {
        const stillConnected = Array.from(socketUserMap.values()).includes(uid);
        if (!stillConnected) {
          cancelPendingOfflineTimer(uid);
          const timer = setTimeout(() => {
            pendingOfflineTimers.delete(uid);
            const reconnected = Array.from(socketUserMap.values()).includes(uid);
            if (!reconnected) {
              const changed = markUserOfflineInState(uid, {
                endCallsAndRooms: false,
                clearLive: true,
              });
              if (changed) {
                broadcastState('user:offline');
              }
            }
          }, 3000);
          pendingOfflineTimers.set(uid, timer);
        }
      }
    });
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Like App server running at http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Like App server:', err);
  process.exit(1);
});
