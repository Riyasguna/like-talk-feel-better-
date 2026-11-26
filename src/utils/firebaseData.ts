import {
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import type { LikeUser } from './likeAppCore';

export interface FirestoreUserPresencePayload {
  uid: string;
  name?: string;
  role?: LikeUser['role'];
  isOnline: boolean;
  isLive: boolean;
  activeCallId: string | null;
  lastSeen?: unknown;
}

function hasFirebaseUserSession(uid: string): boolean {
  return Boolean(uid && auth.currentUser && auth.currentUser.uid === uid);
}

function safeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128) || 'id';
}

export async function syncUserPresenceOffline(uid: string): Promise<void> {
  if (!hasFirebaseUserSession(uid)) return;
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      isOnline: false,
      isLive: false,
      activeCallId: null,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes('No document to update')) {
      return;
    }
    try {
      handleFirestoreError(error, OperationType.UPDATE, path);
    } catch {
      // Keep presence teardown non-blocking on logout/unload
    }
  }
}

export async function syncUserPresenceOnline(params: {
  uid: string;
  isLive?: boolean;
  activeCallId?: string | null;
  name?: string;
  role?: LikeUser['role'];
}): Promise<void> {
  if (!hasFirebaseUserSession(params.uid)) return;
  const path = `users/${params.uid}`;
  try {
    const ref = doc(db, 'users', params.uid);
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        uid: params.uid,
        name: (params.name || 'LIKE User').slice(0, 100),
        role: params.role === 'listener' ? 'listener' : 'user',
        balanceRs: 20,
        freeMinutesUsed: 0,
        freeBonusClaimed: true,
        notificationsEnabled: true,
        isOnline: true,
        isLive: Boolean(params.isLive),
        activeCallId: params.activeCallId ?? null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        isOnline: true,
        isLive: Boolean(params.isLive),
        activeCallId: params.activeCallId ?? null,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.WRITE, path);
    } catch {
      // Presence sync failures are non-fatal for socket call flow
    }
  }
}

export async function updateActiveCallPresence(
  uid: string,
  activeCallId: string | null,
): Promise<void> {
  if (!hasFirebaseUserSession(uid)) return;
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      activeCallId,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.UPDATE, path);
    } catch {
      // Non-fatal
    }
  }
}

export async function fetchFirestoreUserDoc(
  uid: string,
): Promise<Record<string, unknown> | null> {
  if (!hasFirebaseUserSession(uid)) return null;
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? (snap.data() as Record<string, unknown>) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function syncChatDoc(params: {
  chatId: string;
  userId: string;
  listenerId: string;
  listenerUserId: string;
  freeChatCount: number;
  paidChatCount: number;
  messageId: string;
  senderId: string;
  senderRole: 'user' | 'listener';
  text: string;
  isFree: boolean;
  priceRs: number;
}): Promise<void> {
  if (!auth.currentUser) return;
  const cid = safeId(params.chatId);
  const mid = safeId(params.messageId);
  const chatPath = `chats/${cid}`;
  try {
    const chatRef = doc(db, 'chats', cid);
    const snap = await getDoc(chatRef);
    if (!snap.exists()) {
      await setDoc(chatRef, {
        userId: safeId(params.userId),
        listenerId: safeId(params.listenerId),
        listenerUserId: safeId(params.listenerUserId),
        freeChatCount: 0,
        paidChatCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await updateDoc(chatRef, {
      freeChatCount: Math.min(3, Math.max(0, params.freeChatCount)),
      paidChatCount: Math.max(0, params.paidChatCount),
      updatedAt: serverTimestamp(),
    });
    await setDoc(doc(db, 'chats', cid, 'messages', mid), {
      senderId: safeId(params.senderId),
      senderRole: params.senderRole,
      text: params.text.slice(0, 500),
      isFree: params.isFree,
      priceRs: params.priceRs,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, chatPath);
  }
}

export async function recordChatEarningDoc(params: {
  earningId: string;
  chatId: string;
  userId: string;
  listenerId: string;
  messageId: string;
  amountRs: number;
  listenerEarnedRs: number;
  adminCommissionRs: number;
  listenerPercent: number;
  adminPercent: number;
}): Promise<void> {
  if (!auth.currentUser) return;
  const eid = safeId(params.earningId);
  const path = `chatEarnings/${eid}`;
  try {
    await setDoc(doc(db, 'chatEarnings', eid), {
      chatId: safeId(params.chatId),
      userId: safeId(params.userId),
      listenerId: safeId(params.listenerId),
      messageId: safeId(params.messageId),
      amountRs: params.amountRs,
      listenerEarnedRs: params.listenerEarnedRs,
      adminCommissionRs: params.adminCommissionRs,
      listenerPercent: params.listenerPercent,
      adminPercent: params.adminPercent,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function submitReportDoc(params: {
  reportId: string;
  reporterId: string;
  reportedId: string;
  reportedName: string;
  source: 'profile' | 'history' | 'chat';
  reason: 'Abuse' | 'Contact Ask' | 'Fake Photo' | 'Harassment' | 'Spam' | 'Other';
  details: string;
}): Promise<void> {
  if (!auth.currentUser) return;
  const rid = safeId(params.reportId);
  const path = `reports/${rid}`;
  try {
    await setDoc(doc(db, 'reports', rid), {
      reporterId: safeId(params.reporterId),
      reportedId: safeId(params.reportedId),
      reportedName: params.reportedName.slice(0, 100),
      source: params.source,
      reason: params.reason,
      details: params.details.slice(0, 500),
      status: 'Open',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCommissionConfigDoc(params: {
  listenerPercent: number;
  adminPercent: number;
  updatedBy: string;
}): Promise<void> {
  if (!auth.currentUser) return;
  const path = 'appConfig/commission';
  try {
    await setDoc(doc(db, 'appConfig', 'commission'), {
      listenerPercent: params.listenerPercent,
      adminPercent: params.adminPercent,
      updatedBy: safeId(params.updatedBy),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function createNotificationDoc(params: {
  notifId: string;
  userId: string;
  title: string;
  body: string;
  type: 'chat' | 'call' | 'recharge' | 'withdraw' | 'verified' | 'block' | 'promo';
  targetTab: 'home' | 'calls' | 'wallet' | 'profile' | 'chat';
  targetId?: string;
}): Promise<void> {
  if (!auth.currentUser) return;
  const nid = safeId(params.notifId);
  const path = `notifications/${nid}`;
  try {
    await setDoc(doc(db, 'notifications', nid), {
      userId: safeId(params.userId),
      title: params.title.slice(0, 120),
      body: params.body.slice(0, 400),
      type: params.type,
      isRead: false,
      targetTab: params.targetTab,
      ...(params.targetId ? { targetId: safeId(params.targetId) } : {}),
      date: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteUserAccountFirestoreDocs(uid: string): Promise<void> {
  if (!hasFirebaseUserSession(uid)) return;
  const path = `users/${uid}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'private', 'pii')).catch(() => {});
    await deleteDoc(doc(db, 'users', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
