import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PhoneCall } from 'lucide-react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { BottomNav } from './components/BottomNav';
import { Calls } from './components/Calls';
import { ChatModal, type ChatTypingEvent } from './components/ChatModal';
import { Chats } from './components/Chats';
import { Home } from './components/Home';
import { LikeCallModal, type CallSignalMessage } from './components/LikeCallModal';
import { OnboardingFlow } from './components/OnboardingFlow';
import { PostCallRatingModal } from './components/PostCallRatingModal';
import { PreCallConfirmModal } from './components/PreCallConfirmModal';
import { Profile, type ProfileSheet } from './components/Profile';
import { ReportModal } from './components/ReportModal';
import { SplashScreen } from './components/SplashScreen';
import { TopHeader, type ActiveTab } from './components/TopHeader';
import { Wallet } from './components/Wallet';
import { FREE_CALL_SECONDS_ALLOWANCE } from './utils/chatAndSafety';
import {
  auth,
  ensureBrowserLocalPersistence,
  getFirestoreDb,
  requestFcmTokenSafely,
} from './firebase';
import { deleteUserAccountFirestoreDocs } from './utils/firebaseData';

const LikeAuthModal = lazy(() =>
  import('./components/LikeAuthModal').then((m) => ({
    default: m.LikeAuthModal,
  })),
);
const ProfileSetupModal = lazy(() =>
  import('./components/ProfileSetupModal').then((m) => ({
    default: m.ProfileSetupModal,
  })),
);
const BecomeListenerFormModal = lazy(() =>
  import('./components/BecomeListenerFormModal').then((m) => ({
    default: m.BecomeListenerFormModal,
  })),
);
const LikeAdminDashboard = lazy(() =>
  import('./components/LikeAdminDashboard').then((m) => ({
    default: m.LikeAdminDashboard,
  })),
);
const PrivacyPolicyModal = lazy(() =>
  import('./components/PrivacyPolicyModal').then((m) => ({
    default: m.PrivacyPolicyModal,
  })),
);
const TermsAndConditionsModal = lazy(() =>
  import('./components/TermsAndConditionsModal').then((m) => ({
    default: m.TermsAndConditionsModal,
  })),
);
import { LIKE_APP_COPY } from './i18n/likeAppCopy';
import {
  APP_LANGUAGES,
  computeUnreadChatCountForUser,
  createInitialLikeAppState,
  formatDurationMMSS,
  getUniqueOnlineListeners,
  normalizeLanguageCode,
  resolveListenerAvailability,
  type CallSessionRecord,
  type CallType,
  type LanguageCode,
  type LikeAppState,
  type ListenerApplication,
  type UserNotification,
  type WithdrawRecord,
} from './utils/likeAppCore';
import {
  buildOptimisticCallSession,
  createClientCallId,
} from './utils/fastCallConnect';
import { applyOptimisticWithdrawToState } from './utils/fastWithdraw';
import {
  executeOrderedLogout,
  releaseAllCallEngines,
} from './utils/logoutLifecycle';
import {
  playNotificationTing,
  stopLoudRingtoneLoop,
} from './utils/soundSystem';
import {
  clearPersistedSessionSnapshot,
  mergeSnapshotIntoState,
  readCachedAgoraConfig,
  readCachedAppState,
  readPersistedSessionSnapshot,
  readPersistedUserId,
  saveCachedAgoraConfig,
  saveCachedAppState,
  savePersistedSessionSnapshot,
  type CachedAgoraConfig,
} from './utils/sessionPersistence';
import {
  LIKE_DATA_GVIZ_URL,
  parseGvizSheetUsers,
  readCachedSheetUsers,
  saveCachedSheetUsers,
  type SheetUserProfile,
} from './utils/googleSheetSync';
import {
  clearPendingCashfreeOrder,
  readPendingCashfreeOrder,
} from './utils/cashfreeClient';
import { formatAddedPackMinutesMessage } from './utils/cashfreePayment';

const LANGUAGE_KEY = 'like_app_lang_v1';
const ACTIVE_CALL_KEY = 'like_app_active_call_id_v1';
const ONBOARDING_SEEN_KEY = 'like_onboarding_seen_v1';

function hasAutostartParam(): boolean {
  try {
    return new URLSearchParams(window.location.search).get('autostart') === '1';
  } catch {
    return false;
  }
}

export default function App() {
  const [appState, setAppState] = useState<LikeAppState>(() =>
    mergeSnapshotIntoState(
      readCachedAppState() ?? createInitialLikeAppState(),
      readPersistedSessionSnapshot(),
    ),
  );
  const [currentUserId, setCurrentUserId] = useState<string | null>(() =>
    readPersistedUserId(),
  );
  const [showSplash, setShowSplash] = useState<boolean>(() => !hasAutostartParam());
  const [showOnboarding, setShowOnboarding] = useState<boolean>(false);
  const [language, setLanguage] = useState<LanguageCode>(() => {
    try {
      const normalized = normalizeLanguageCode(localStorage.getItem(LANGUAGE_KEY));
      if (normalized && APP_LANGUAGES.some((l) => l.code === normalized)) {
        return normalized;
      }
      return 'ta';
    } catch {
      return 'ta';
    }
  });
  const [activeTab, setActiveTab] = useState<ActiveTab>('home');
  const [requestedProfileSheet, setRequestedProfileSheet] =
    useState<ProfileSheet>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [privacyPolicyOpen, setPrivacyPolicyOpen] = useState(false);
  const [termsOpen, setTermsOpen] = useState(false);
  const [listenerFormOpen, setListenerFormOpen] = useState(false);
  const [callMinimized, setCallMinimized] = useState<boolean>(false);
  const [optimisticCall, setOptimisticCall] = useState<CallSessionRecord | null>(null);
  const [pendingCallConfirm, setPendingCallConfirm] = useState<{
    listener: ListenerApplication;
    callType: CallType;
  } | null>(null);
  const [activeChatTarget, setActiveChatTarget] = useState<{
    userId: string;
    listener: ListenerApplication;
  } | null>(null);
  const [reportTarget, setReportTarget] = useState<{
    reportedId: string;
    reportedName: string;
    source: 'profile' | 'history' | 'chat';
  } | null>(null);
  const [ratingTarget, setRatingTarget] = useState<{
    callId: string;
    listenerId: string;
    listenerName: string;
    listenerPhotoUrl?: string;
  } | null>(null);
  const [postFreeRechargeOpen, setPostFreeRechargeOpen] = useState(false);
  const [noAnswerPrompt, setNoAnswerPrompt] = useState<{
    callType: CallType;
    triedListenerIds: string[];
    listenerName: string;
  } | null>(null);
  const [agoraConfig, setAgoraConfig] = useState<CachedAgoraConfig | null>(() =>
    readCachedAgoraConfig(),
  );
  const [bannerAlert, setBannerAlert] = useState<string | null>(null);
  const [initialStateLoaded, setInitialStateLoaded] = useState<boolean>(false);
  const [sessionRestoreComplete, setSessionRestoreComplete] =
    useState<boolean>(false);
  const [sheetUsers, setSheetUsers] = useState<SheetUserProfile[]>(() =>
    readCachedSheetUsers(),
  );
  const [sheetLoading, setSheetLoading] = useState<boolean>(
    () => readCachedSheetUsers().length === 0,
  );
  const [sheetError, setSheetError] = useState<string | null>(null);

  const fetchSheetUsers = useCallback(async (forceRefresh: boolean = false) => {
    setSheetLoading(true);
    setSheetError(null);
    try {
      const apiUrl = forceRefresh
        ? '/api/sheets/like-data?refresh=1'
        : '/api/sheets/like-data';
      const res = await fetch(apiUrl);
      if (res.ok) {
        const payload = (await res.json()) as {
          ok?: boolean;
          users?: SheetUserProfile[];
          error?: string;
        };
        if (payload.ok && Array.isArray(payload.users)) {
          setSheetUsers(payload.users);
          saveCachedSheetUsers(payload.users);
          return;
        }
      }
      // Direct gviz fallback if API route unavailable
      const directRes = await fetch(LIKE_DATA_GVIZ_URL);
      if (!directRes.ok) {
        throw new Error(`Sheet fetch failed (${directRes.status})`);
      }
      const raw = await directRes.text();
      const parsed = parseGvizSheetUsers(raw);
      setSheetUsers(parsed);
      saveCachedSheetUsers(parsed);
    } catch (err) {
      setSheetError(
        err instanceof Error
          ? err.message
          : 'Unable to load LIKE-DATA Google Sheet.',
      );
    } finally {
      setSheetLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchSheetUsers(false);
  }, [fetchSheetUsers]);

  const wsRef = useRef<WebSocket | null>(null);
  const currentUserIdRef = useRef<string | null>(currentUserId);
  const callSignalHandlersRef = useRef<Set<(msg: CallSignalMessage) => void>>(
    new Set(),
  );
  const chatTypingHandlersRef = useRef<Set<(msg: ChatTypingEvent) => void>>(
    new Set(),
  );
  const pendingOutboundSignalsRef = useRef<string[]>([]);
  const isLoggingOutRef = useRef<boolean>(false);
  const cancelledOptimisticCallIdsRef = useRef<Set<string>>(new Set());
  const registeredFcmUserRef = useRef<string | null>(null);
  const seenNotificationIdsRef = useRef<{
    userId: string;
    ids: Set<string>;
  } | null>(null);
  const lastRingingCallRef = useRef<{
    id: string;
    callerUserId: string;
    callType: CallType;
    listenerName: string;
    triedListenerIds: string[];
  } | null>(null);
  const lastConnectedCallRef = useRef<{
    id: string;
    callerUserId: string;
    listenerId: string;
    listenerName: string;
    listenerPhotoUrl?: string;
  } | null>(null);

  useEffect(() => {
    currentUserIdRef.current = currentUserId;
    if (currentUserId && wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({ type: 'ws:register', userId: currentUserId }),
      );
    }
  }, [currentUserId]);

  const sendCallSignal = useCallback((msg: Omit<CallSignalMessage, 'type'>) => {
    const serialized = JSON.stringify({ type: 'call:signal', ...msg });
    const socket = wsRef.current;
    if (!socket || socket.readyState !== WebSocket.OPEN) {
      pendingOutboundSignalsRef.current.push(serialized);
      if (pendingOutboundSignalsRef.current.length > 40) {
        pendingOutboundSignalsRef.current.shift();
      }
      return;
    }
    socket.send(serialized);
  }, []);

  const subscribeCallSignals = useCallback(
    (handler: (msg: CallSignalMessage) => void) => {
      callSignalHandlersRef.current.add(handler);
      return () => {
        callSignalHandlersRef.current.delete(handler);
      };
    },
    [],
  );

  const sendChatTyping = useCallback((msg: Omit<ChatTypingEvent, 'type'>) => {
    const socket = wsRef.current;
    if (!socket || socket.readyState !== WebSocket.OPEN) return;
    socket.send(JSON.stringify({ type: 'chat:typing', ...msg }));
  }, []);

  const subscribeChatTyping = useCallback(
    (handler: (msg: ChatTypingEvent) => void) => {
      chatTypingHandlersRef.current.add(handler);
      return () => {
        chatTypingHandlersRef.current.delete(handler);
      };
    },
    [],
  );

  const copy = LIKE_APP_COPY[language] ?? LIKE_APP_COPY.ta;

  const handleLanguageChange = (next: LanguageCode) => {
    setLanguage(next);
    try {
      localStorage.setItem(LANGUAGE_KEY, next);
    } catch {
      // Ignore storage failures
    }
  };

  // Load initial state, restore session via localStorage + Firebase onAuthStateChanged, and start WebSocket live sync
  useEffect(() => {
    let active = true;

    const restoreSessionFromSnapshotOrServer = async (
      prefetchedMePromise?: Promise<Response | null>,
    ) => {
      const snapshot = readPersistedSessionSnapshot();
      const storedUid = currentUserIdRef.current || snapshot?.userId || null;
      if (!storedUid) return;

      try {
        const meRes = prefetchedMePromise
          ? await prefetchedMePromise
          : await fetch(`/api/auth/me?userId=${encodeURIComponent(storedUid)}`);
        if (meRes && meRes.ok) {
          const meData = (await meRes.json()) as {
            found?: boolean;
            user?: LikeAppState['users'][number] | null;
            listener?: ListenerApplication | null;
            state?: LikeAppState;
          };
          if (meData.user) {
            if (active && meData.state) {
              setAppState(meData.state);
              setInitialStateLoaded(true);
            }
            if (active) {
              setCurrentUserId(meData.user.id);
              savePersistedSessionSnapshot(meData.user, meData.listener ?? null);
            }
            return;
          }
        }

        if (snapshot) {
          const restoreRes = await fetch('/api/auth/restore', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              userSnapshot: snapshot.user,
              listenerSnapshot: snapshot.listener,
            }),
          });
          if (restoreRes.ok) {
            const restored = (await restoreRes.json()) as {
              user?: LikeAppState['users'][number];
              listener?: ListenerApplication | null;
              state?: LikeAppState;
            };
            if (active && restored.state) {
              setAppState(restored.state);
              setInitialStateLoaded(true);
            }
            if (active && restored.user) {
              setCurrentUserId(restored.user.id);
              savePersistedSessionSnapshot(
                restored.user,
                restored.listener ?? null,
              );
            }
          }
        }
      } catch {
        // Keep cached snapshot intact on transient offline reloads
      }
    };

    const loadInitial = async () => {
      try {
        const snapshot = readPersistedSessionSnapshot();
        const storedUid = currentUserIdRef.current || snapshot?.userId || null;

        const [, stateRes, meRes, agoraRes] = await Promise.all([
          ensureBrowserLocalPersistence().catch(() => {}),
          fetch('/api/state').catch(() => null),
          storedUid
            ? fetch(`/api/auth/me?userId=${encodeURIComponent(storedUid)}`).catch(
                () => null,
              )
            : Promise.resolve(null),
          fetch('/api/agora/config').catch(() => null),
        ]);

        if (stateRes && stateRes.ok) {
          const data = (await stateRes.json()) as { state?: LikeAppState };
          if (active && data.state) {
            const snap = readPersistedSessionSnapshot();
            setAppState(mergeSnapshotIntoState(data.state, snap));
            setInitialStateLoaded(true);
          }
        }

        if (agoraRes && agoraRes.ok) {
          const cfg = (await agoraRes.json()) as {
            configured?: boolean;
            appId?: string | null;
          };
          const normalizedCfg: CachedAgoraConfig = {
            configured: Boolean(cfg.configured),
            appId: cfg.appId ?? null,
            checkedAtMs: Date.now(),
          };
          if (active) {
            setAgoraConfig(normalizedCfg);
          }
          saveCachedAgoraConfig(normalizedCfg);
          if (normalizedCfg.configured) {
            window.setTimeout(() => {
              void import('agora-rtc-sdk-ng').catch(() => {});
            }, 500);
          }
        }

        await restoreSessionFromSnapshotOrServer(Promise.resolve(meRes));
      } catch {
        // Ignore transient network errors; WS will sync
      } finally {
        if (active) setSessionRestoreComplete(true);
      }
    };
    void loadInitial();

    let unsubAuth: (() => void) | null = null;
    void ensureBrowserLocalPersistence().then(() => {
      if (!active) return;
      unsubAuth = onAuthStateChanged(auth, async (fbUser) => {
        if (!active || isLoggingOutRef.current) return;
        if (fbUser) {
          const snap = readPersistedSessionSnapshot();
          const matchingSnap =
            snap && snap.user.id === `gusr_${fbUser.uid}` ? snap.user : undefined;
          try {
            const res = await fetch('/api/auth/google', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                googleUid: fbUser.uid,
                name: fbUser.displayName || 'Like User',
                photoUrl: fbUser.photoURL || undefined,
                internalEmail: fbUser.email || undefined,
                fallbackUserSnapshot: matchingSnap,
              }),
            });
            if (res.ok) {
              const data = (await res.json()) as {
                user?: LikeAppState['users'][number];
                state?: LikeAppState;
              };
              if (active && data.state) {
                setAppState(data.state);
                setInitialStateLoaded(true);
              }
              if (active && data.user) {
                setCurrentUserId(data.user.id);
                setAuthModalOpen(false);
                savePersistedSessionSnapshot(data.user, snap?.listener ?? null);
              }
            }
          } catch {
            // Keep persisted snapshot if network temporarily unavailable
          } finally {
            if (active) setSessionRestoreComplete(true);
          }
        }
      });
    });

    const connectWs = () => {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const socket = new WebSocket(`${proto}//${window.location.host}/ws`);
      wsRef.current = socket;

      socket.onopen = () => {
        if (currentUserIdRef.current) {
          socket.send(
            JSON.stringify({ type: 'ws:register', userId: currentUserIdRef.current }),
          );
        }
        if (pendingOutboundSignalsRef.current.length > 0) {
          const queued = [...pendingOutboundSignalsRef.current];
          pendingOutboundSignalsRef.current = [];
          for (const frame of queued) {
            socket.send(frame);
          }
        }
      };

      socket.onmessage = (ev) => {
        try {
          const payload = JSON.parse(String(ev.data)) as {
            type?: string;
            state?: LikeAppState;
          } & Partial<CallSignalMessage> &
            Partial<ChatTypingEvent>;
          if (
            active &&
            payload.type === 'chat:typing' &&
            payload.chatId &&
            payload.fromUserId
          ) {
            const typingEvent: ChatTypingEvent = {
              type: 'chat:typing',
              chatId: payload.chatId,
              fromUserId: payload.fromUserId,
              toUserId: payload.toUserId || '',
              isTyping: Boolean(payload.isTyping),
            };
            chatTypingHandlersRef.current.forEach((fn) => fn(typingEvent));
            return;
          }
          if (
            active &&
            payload.type === 'call:signal' &&
            payload.callId &&
            payload.signalType
          ) {
            const signalMsg: CallSignalMessage = {
              type: 'call:signal',
              callId: payload.callId,
              fromUserId: payload.fromUserId,
              toUserId: payload.toUserId,
              signalType: payload.signalType,
              payload: payload.payload,
            };
            callSignalHandlersRef.current.forEach((fn) => fn(signalMsg));
            return;
          }
          if (active && payload.state) {
            const snap = readPersistedSessionSnapshot();
            const uid = currentUserIdRef.current;
            const nextState =
              uid &&
              snap &&
              snap.user.id === uid &&
              !payload.state.users.some((u) => u.id === uid)
                ? mergeSnapshotIntoState(payload.state, snap)
                : payload.state;
            setAppState(nextState);
            setInitialStateLoaded(true);
          }
        } catch {
          // Ignore malformed WS payloads
        }
      };

      socket.onclose = () => {
        if (!active) return;
        window.setTimeout(connectWs, 1000);
      };
    };

    connectWs();

    const wsKeepAliveId = window.setInterval(() => {
      const sock = wsRef.current;
      if (sock && sock.readyState === WebSocket.OPEN) {
        sock.send(JSON.stringify({ type: 'ws:ping' }));
      }
    }, 25000);

    return () => {
      active = false;
      window.clearInterval(wsKeepAliveId);
      unsubAuth?.();
      wsRef.current?.close();
    };
  }, []);

  const currentUser = useMemo(
    () =>
      currentUserId
        ? appState.users.find((u) => u.id === currentUserId) ?? null
        : null,
    [appState.users, currentUserId],
  );

  const myListenerApp = useMemo(
    () =>
      currentUser
        ? appState.listeners.find((l) => l.userId === currentUser.id) ?? null
        : null,
    [appState.listeners, currentUser],
  );

  useEffect(() => {
    if (!currentUser) return;
    savePersistedSessionSnapshot(currentUser, myListenerApp);
  }, [currentUser, myListenerApp]);

  useEffect(() => {
    if (!initialStateLoaded && !currentUser) return;
    saveCachedAppState(appState);
  }, [appState, initialStateLoaded, currentUser]);

  useEffect(() => {
    if (!initialStateLoaded || !sessionRestoreComplete) return;
    if (currentUserId && !currentUser) {
      const snap = readPersistedSessionSnapshot();
      if (snap && snap.user.id === currentUserId) {
        setAppState((prev) => mergeSnapshotIntoState(prev, snap));
      }
    }
  }, [initialStateLoaded, sessionRestoreComplete, currentUserId, currentUser]);

  // Strict /admin URL guard: ONLY Riyas Owner Admin may access /admin
  useEffect(() => {
    const isAdminUrl = () => {
      const path = window.location.pathname.toLowerCase();
      const hash = window.location.hash.toLowerCase();
      return path === '/admin' || path.startsWith('/admin/') || hash === '#/admin';
    };

    const enforceRouteGuard = () => {
      if (isAdminUrl()) {
        if (currentUser?.role === 'admin') {
          setActiveTab('admin');
        } else if (initialStateLoaded || !currentUserId) {
          window.history.replaceState(null, '', '/');
          setActiveTab('home');
        }
      } else if (activeTab === 'admin' && currentUser?.role !== 'admin') {
        setActiveTab('home');
      }
    };

    enforceRouteGuard();
    window.addEventListener('popstate', enforceRouteGuard);
    return () => window.removeEventListener('popstate', enforceRouteGuard);
  }, [initialStateLoaded, currentUserId, currentUser?.role, activeTab]);

  const currentCall = useMemo(() => {
    if (!currentUser) return null;
    const savedCallId = (() => {
      try {
        return localStorage.getItem(ACTIVE_CALL_KEY);
      } catch {
        return null;
      }
    })();

    const liveCalls = appState.calls.filter(
      (c) =>
        (c.status === 'ringing' ||
          c.status === 'active' ||
          c.status === 'reconnecting') &&
        (c.callerUserId === currentUser.id || c.listenerUserId === currentUser.id),
    );
    if (savedCallId) {
      const exact = liveCalls.find((c) => c.id === savedCallId);
      if (exact) return exact;
    }
    if (liveCalls[0]) return liveCalls[0];

    if (
      optimisticCall &&
      optimisticCall.callerUserId === currentUser.id &&
      !cancelledOptimisticCallIdsRef.current.has(optimisticCall.id)
    ) {
      return optimisticCall;
    }
    return null;
  }, [appState.calls, currentUser, optimisticCall]);

  const isCurrentCallOptimistic = Boolean(
    currentCall &&
      optimisticCall &&
      currentCall.id === optimisticCall.id &&
      !appState.calls.some((c) => c.id === optimisticCall.id),
  );

  const didCheckInitialResumeRef = useRef(false);
  useEffect(() => {
    if (!initialStateLoaded) return;

    if (!currentCall) {
      try {
        localStorage.removeItem(ACTIVE_CALL_KEY);
      } catch {
        // Ignore
      }
      setCallMinimized(false);
      didCheckInitialResumeRef.current = false;
      return;
    }

    try {
      const prevSaved = localStorage.getItem(ACTIVE_CALL_KEY);
      if (
        !didCheckInitialResumeRef.current &&
        prevSaved === currentCall.id &&
        (currentCall.status === 'active' || currentCall.status === 'reconnecting')
      ) {
        setCallMinimized(true);
      }
      didCheckInitialResumeRef.current = true;
      localStorage.setItem(ACTIVE_CALL_KEY, currentCall.id);
    } catch {
      // Ignore
    }
  }, [initialStateLoaded, currentCall?.id, currentCall?.status]);

  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden' && currentCall?.status === 'active') {
        void fetch('/api/calls/update', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ callId: currentCall.id }),
        });
      }
    };
    const handleAppClose = () => {
      const uid = currentUserIdRef.current;
      if (!uid) return;
      try {
        const payload = new Blob([JSON.stringify({ userId: uid })], {
          type: 'application/json',
        });
        navigator.sendBeacon('/api/auth/offline', payload);
      } catch {
        // Ignore beacon errors
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pagehide', handleAppClose);
    window.addEventListener('beforeunload', handleAppClose);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pagehide', handleAppClose);
      window.removeEventListener('beforeunload', handleAppClose);
    };
  }, [currentCall?.id, currentCall?.status]);

  const callerUserForCall = useMemo(() => {
    if (!currentCall) return null;
    return appState.users.find((u) => u.id === currentCall.callerUserId) ?? null;
  }, [appState.users, currentCall]);

  // Register FCM push token when user signs in (silently degrades if unsupported)
  useEffect(() => {
    if (!currentUser || currentUser.notificationsEnabled === false) return;
    if (registeredFcmUserRef.current === currentUser.id) return;
    registeredFcmUserRef.current = currentUser.id;
    const uid = currentUser.id;
    void requestFcmTokenSafely().then((fcmToken) => {
      if (!fcmToken) return;
      void fetch('/api/users/notifications/fcm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: uid, fcmToken }),
      }).catch(() => {});
    });
  }, [currentUser?.id, currentUser?.notificationsEnabled]);

  // Play short "ting" sound at 80% volume when a new unread notification arrives
  useEffect(() => {
    if (!currentUser) {
      seenNotificationIdsRef.current = null;
      return;
    }
    const ids = (currentUser.notifications || []).map((n) => n.id);
    if (
      !seenNotificationIdsRef.current ||
      seenNotificationIdsRef.current.userId !== currentUser.id
    ) {
      seenNotificationIdsRef.current = {
        userId: currentUser.id,
        ids: new Set(ids),
      };
      return;
    }

    const seen = seenNotificationIdsRef.current.ids;
    const newUnread = (currentUser.notifications || []).filter(
      (n) => !seen.has(n.id) && !n.read,
    );
    for (const id of ids) {
      seen.add(id);
    }

    if (newUnread.length > 0 && currentUser.notificationsEnabled !== false) {
      const hasOnlyIncomingCallNotif = newUnread.every((n) => n.type === 'call');
      const isIncomingRinging = Boolean(
        currentCall &&
          currentCall.status === 'ringing' &&
          currentCall.listenerUserId === currentUser.id,
      );
      if (!(hasOnlyIncomingCallNotif && isIncomingRinging)) {
        void playNotificationTing({ volume: 0.8 });
      }
    }
  }, [currentUser?.id, currentUser?.notifications, currentUser?.notificationsEnabled, currentCall?.id, currentCall?.status, currentCall?.listenerUserId]);

  // Track connected calls (Post-Call Rating) & unanswered 10s calls (No Answer -> Try Another, 0 charge)
  useEffect(() => {
    if (currentCall) {
      if (currentCall.status === 'ringing') {
        const tried = Array.isArray(currentCall.failoverQueue)
          ? currentCall.failoverQueue.map((t) => t.listenerId)
          : [currentCall.listenerId];
        lastRingingCallRef.current = {
          id: currentCall.id,
          callerUserId: currentCall.callerUserId,
          callType: currentCall.callType,
          listenerName: currentCall.listenerName,
          triedListenerIds: tried,
        };
      }
      if (
        currentCall.status === 'active' ||
        currentCall.status === 'reconnecting' ||
        Boolean(currentCall.acceptedAtMs) ||
        currentCall.billedSeconds > 0
      ) {
        lastConnectedCallRef.current = {
          id: currentCall.id,
          callerUserId: currentCall.callerUserId,
          listenerId: currentCall.listenerId,
          listenerName: currentCall.listenerName,
          listenerPhotoUrl: currentCall.listenerPhotoUrl,
        };
        lastRingingCallRef.current = null;
      }
      return;
    }

    const last = lastConnectedCallRef.current;
    if (last && currentUser && last.callerUserId === currentUser.id) {
      lastConnectedCallRef.current = null;
      lastRingingCallRef.current = null;

      const historyEntry = appState.callHistory.find((h) => h.callId === last.id);
      if (
        historyEntry?.endedReason === 'low_balance' &&
        ((currentUser.freeMinutesUsed ?? 0) >= FREE_CALL_SECONDS_ALLOWANCE ||
          (currentUser.balanceRs ?? 0) <= 0)
      ) {
        setPostFreeRechargeOpen(true);
      }

      if (!historyEntry?.rated) {
        setRatingTarget({
          callId: last.id,
          listenerId: last.listenerId,
          listenerName: last.listenerName,
          listenerPhotoUrl: last.listenerPhotoUrl,
        });
      }
      return;
    }

    lastConnectedCallRef.current = null;
    const lastRinging = lastRingingCallRef.current;
    if (lastRinging && currentUser && lastRinging.callerUserId === currentUser.id) {
      lastRingingCallRef.current = null;
      const historyEntry = appState.callHistory.find(
        (h) => h.callId === lastRinging.id,
      );
      if (
        historyEntry &&
        historyEntry.durationSeconds === 0 &&
        (historyEntry.endedReason === 'no_answer' ||
          historyEntry.endedReason === 'declined')
      ) {
        setNoAnswerPrompt({
          callType: lastRinging.callType,
          triedListenerIds: lastRinging.triedListenerIds,
          listenerName: lastRinging.listenerName,
        });
      }
      return;
    }
    lastRingingCallRef.current = null;
  }, [currentCall, appState.calls, appState.callHistory, currentUser]);

  const showTemporaryAlert = (msg: string) => {
    setBannerAlert(msg);
    window.setTimeout(() => {
      setBannerAlert((prev) => (prev === msg ? null : prev));
    }, 5000);
  };

  const handleAuthenticated = (result: {
    user: LikeAppState['users'][number];
    isNewUser: boolean;
  }) => {
    isLoggingOutRef.current = false;
    setCurrentUserId(result.user.id);
    const matchingListener =
      appState.listeners.find((l) => l.userId === result.user.id) ?? null;
    savePersistedSessionSnapshot(result.user, matchingListener);
    setAuthModalOpen(false);
    setActiveTab('home');
  };

  const handleLogout = async () => {
    stopLoudRingtoneLoop();
    isLoggingOutRef.current = true;
    const uid = currentUserIdRef.current;
    const fbUid = auth.currentUser?.uid;

    try {
      await executeOrderedLogout({
        leaveAndReleaseEngine: async () => {
          stopLoudRingtoneLoop();
          await releaseAllCallEngines();
        },
        updatePresenceOffline: async () => {
          if (uid) {
            await fetch('/api/auth/logout', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ userId: uid }),
            });
          }
          const firestoreDb = getFirestoreDb();
          if (fbUid && firestoreDb) {
            try {
              await Promise.race([
                setDoc(
                  doc(firestoreDb, 'users', fbUid),
                  {
                    isOnline: false,
                    isLive: false,
                    activeCallId: null,
                    lastSeen: serverTimestamp(),
                  },
                  { merge: true },
                ),
                new Promise<void>((resolve) => window.setTimeout(resolve, 1500)),
              ]);
            } catch {
              // Firestore rules/network may block unauthenticated or anonymous phone sessions
            }
          }
        },
        clearLocalCallState: () => {
          setOptimisticCall(null);
          setPendingCallConfirm(null);
          setCallMinimized(false);
          setListenerFormOpen(false);
          setBannerAlert(null);
          setCurrentUserId(null);
          clearPersistedSessionSnapshot();
          try {
            localStorage.removeItem(ACTIVE_CALL_KEY);
            localStorage.removeItem('like_active_call_signal_v1');
          } catch {
            // Ignore
          }
        },
        firebaseSignOut: async () => {
          await signOut(auth);
        },
        navigateToLogin: () => {
          setActiveTab('home');
          if (window.location.pathname.toLowerCase().startsWith('/admin')) {
            window.history.replaceState(null, '', '/');
          }
          setAuthModalOpen(true);
        },
      });
    } finally {
      window.setTimeout(() => {
        isLoggingOutRef.current = false;
      }, 300);
    }
  };

  const handleOpenBecomeListener = () => {
    if (!currentUser) {
      setAuthModalOpen(true);
      return;
    }
    if (currentUser.role === 'admin') {
      return;
    }
    setListenerFormOpen(true);
  };

  const handleStartCall = (
    listener: ListenerApplication,
    callType: CallType,
  ) => {
    if (!currentUser) {
      setAuthModalOpen(true);
      return;
    }
    setPendingCallConfirm({ listener, callType });
  };

  const executeStartCall = async (
    listener: ListenerApplication,
    callType: CallType,
  ) => {
    if (!currentUser) {
      setAuthModalOpen(true);
      return;
    }

    const clientCallId = createClientCallId();
    const immediateCall = buildOptimisticCallSession({
      callId: clientCallId,
      caller: currentUser,
      listener,
      callType,
    });

    // Show "Connecting..." immediately (< 50ms) without waiting for token, mic dialog, or server RTT
    setCallMinimized(false);
    setOptimisticCall(immediateCall);
    try {
      localStorage.setItem(ACTIVE_CALL_KEY, clientCallId);
    } catch {
      // Ignore
    }

    try {
      const res = await fetch('/api/calls/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          callerUserId: currentUser.id,
          listenerId: listener.id,
          callType,
          callId: clientCallId,
        }),
      });
      const data = (await res.json()) as {
        call?: CallSessionRecord;
        state?: LikeAppState;
        error?: string;
      };

      if (cancelledOptimisticCallIdsRef.current.has(clientCallId)) {
        if (res.ok && data.call?.id) {
          void fetch('/api/calls/end', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              callId: data.call.id,
              reason: 'declined',
            }),
          });
        }
        setOptimisticCall((prev) => (prev?.id === clientCallId ? null : prev));
        return;
      }

      if (!res.ok) {
        setOptimisticCall((prev) => (prev?.id === clientCallId ? null : prev));
        showTemporaryAlert(data.error || 'Unable to start call.');
        if (res.status === 402) {
          setActiveTab('wallet');
        }
        return;
      }

      if (data.state) {
        setAppState(data.state);
        setInitialStateLoaded(true);
      }
      setOptimisticCall((prev) => (prev?.id === clientCallId ? null : prev));
      if (data.call) {
        try {
          localStorage.setItem(ACTIVE_CALL_KEY, data.call.id);
        } catch {
          // Ignore
        }
      }
    } catch {
      setOptimisticCall((prev) => (prev?.id === clientCallId ? null : prev));
      showTemporaryAlert('Unable to connect call. Please check your internet connection.');
    }
  };

  const handleCancelOptimisticCall = useCallback((callId: string) => {
    cancelledOptimisticCallIdsRef.current.add(callId);
    setOptimisticCall((prev) => (prev?.id === callId ? null : prev));
    try {
      localStorage.removeItem(ACTIVE_CALL_KEY);
    } catch {
      // Ignore
    }
  }, []);

  const handleOptimisticWithdraw = useCallback((withdraw: WithdrawRecord) => {
    setAppState((prev) => applyOptimisticWithdrawToState(prev, withdraw));
  }, []);

  const handleRollbackWithdraw = useCallback(
    (
      withdrawId: string,
      prevSnapshot: {
        listenerId: string;
        availableEarningsRs: number;
        withdrawnRs: number;
        savedUpiId?: string;
      },
    ) => {
      setAppState((prev) => ({
        ...prev,
        withdraws: prev.withdraws.filter((w) => w.id !== withdrawId),
        listeners: prev.listeners.map((l) =>
          l.id === prevSnapshot.listenerId
            ? {
                ...l,
                availableEarningsRs: prevSnapshot.availableEarningsRs,
                withdrawnRs: prevSnapshot.withdrawnRs,
                savedUpiId: prevSnapshot.savedUpiId,
              }
            : l,
        ),
      }));
    },
    [],
  );

  const handleServerWithdrawSynced = useCallback((serverState: LikeAppState) => {
    setAppState(serverState);
    setInitialStateLoaded(true);
  }, []);

  const handleToggleFollow = async (listenerId: string) => {
    if (!currentUser) {
      setAuthModalOpen(true);
      return;
    }
    await fetch('/api/users/follow', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: currentUser.id, listenerId }),
    });
  };

  const handleSplashComplete = useCallback(() => {
    setShowSplash(false);
    try {
      const seen = localStorage.getItem(ONBOARDING_SEEN_KEY) === '1';
      if (!currentUserIdRef.current && !seen && !hasAutostartParam()) {
        setShowOnboarding(true);
      }
    } catch {
      // Ignore storage failures
    }
  }, []);

  const handleOnboardingFinish = useCallback(() => {
    setShowOnboarding(false);
    try {
      localStorage.setItem(ONBOARDING_SEEN_KEY, '1');
    } catch {
      // Ignore storage failures
    }
    if (!currentUserIdRef.current) {
      setAuthModalOpen(true);
    }
  }, []);

  const handleOpenChat = (listener: ListenerApplication, peerUserId?: string) => {
    if (!currentUser) {
      setAuthModalOpen(true);
      return;
    }
    const targetUserId = peerUserId || currentUser.id;
    const blocked = new Set(currentUser.blockedUserIds || []);
    if (blocked.has(listener.userId) || blocked.has(targetUserId)) {
      showTemporaryAlert('Unblock this user in Settings before chatting.');
      return;
    }
    setActiveChatTarget({ userId: targetUserId, listener });
  };

  const handleBlockPeer = async (targetUserId: string, targetName: string) => {
    if (!currentUser) {
      setAuthModalOpen(true);
      return;
    }
    try {
      const res = await fetch('/api/users/block-peer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: currentUser.id, targetUserId }),
      });
      const data = (await res.json()) as {
        state?: LikeAppState;
        error?: string;
      };
      if (!res.ok) {
        showTemporaryAlert(data.error || 'Could not block user.');
        return;
      }
      if (data.state) {
        setAppState(data.state);
        setInitialStateLoaded(true);
      }
      showTemporaryAlert(`Blocked ${targetName}.`);
    } catch {
      showTemporaryAlert('Network error while blocking user.');
    }
  };

  const handleOpenReport = (
    reportedId: string,
    reportedName: string,
    source: 'profile' | 'history' | 'chat',
  ) => {
    if (!currentUser) {
      setAuthModalOpen(true);
      return;
    }
    setReportTarget({ reportedId, reportedName, source });
  };

  const handleDeleteAccount = async () => {
    if (!currentUser) return;
    isLoggingOutRef.current = true;
    const uid = currentUser.id;
    const fbUid = auth.currentUser?.uid;
    try {
      const res = await fetch('/api/users/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: uid }),
      });
      const data = (await res.json()) as {
        state?: LikeAppState;
        error?: string;
      };
      if (!res.ok) {
        showTemporaryAlert(data.error || 'Unable to delete account.');
        return;
      }

      await releaseAllCallEngines().catch(() => {});
      if (fbUid) {
        await deleteUserAccountFirestoreDocs(fbUid).catch(() => {});
        await auth.currentUser?.delete().catch(() => {});
        await signOut(auth).catch(() => {});
      }

      setOptimisticCall(null);
      setPendingCallConfirm(null);
      setCallMinimized(false);
      setListenerFormOpen(false);
      setActiveChatTarget(null);
      setReportTarget(null);
      setRatingTarget(null);
      setPostFreeRechargeOpen(false);
      setBannerAlert(null);
      setCurrentUserId(null);
      clearPersistedSessionSnapshot();
      try {
        localStorage.removeItem(ACTIVE_CALL_KEY);
        localStorage.removeItem('like_active_call_signal_v1');
      } catch {
        // Ignore
      }
      if (data.state) {
        setAppState(data.state);
      }
      setActiveTab('home');
      setAuthModalOpen(true);
    } catch {
      showTemporaryAlert('Network error while deleting account.');
    } finally {
      window.setTimeout(() => {
        isLoggingOutRef.current = false;
      }, 300);
    }
  };

  const verifiedReturnOrderRef = useRef<string | null>(null);
  useEffect(() => {
    if (!currentUser || currentUser.role === 'listener') return;
    let urlOrderId = '';
    let urlPackId = '';
    try {
      const params = new URLSearchParams(window.location.search);
      urlOrderId = (params.get('cf_order_id') || '').trim();
      urlPackId = (params.get('cf_pack_id') || '').trim();
    } catch {
      return;
    }
    if (!urlOrderId || verifiedReturnOrderRef.current === urlOrderId) return;
    verifiedReturnOrderRef.current = urlOrderId;

    const pending = readPendingCashfreeOrder();
    const packId = urlPackId || pending?.packId;

    const verifyReturnOrder = async () => {
      try {
        const res = await fetch('/api/cashfree/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId: currentUser.id,
            orderId: urlOrderId,
            packId,
          }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          pack?: LikeAppState['payments'][number] extends never
            ? never
            : {
                id: string;
                priceRs: number;
                audioMinutes: number;
                videoMinutes: number;
              };
          state?: LikeAppState;
          error?: string;
        };
        if (res.ok && data.ok && data.state) {
          setAppState(data.state);
          setInitialStateLoaded(true);
          setActiveTab('wallet');
          if (data.pack) {
            showTemporaryAlert(
              formatAddedPackMinutesMessage(
                data.pack as Parameters<typeof formatAddedPackMinutesMessage>[0],
              ),
            );
          } else {
            showTemporaryAlert('Cashfree recharge verified and added to your wallet!');
          }
        } else if (!res.ok) {
          showTemporaryAlert(data.error || 'Cashfree payment was not completed.');
        }
      } catch {
        // Ignore transient network errors
      } finally {
        clearPendingCashfreeOrder();
        try {
          const cleanUrl = new URL(window.location.href);
          cleanUrl.searchParams.delete('cf_order_id');
          cleanUrl.searchParams.delete('cf_pack_id');
          window.history.replaceState(
            null,
            '',
            `${cleanUrl.pathname}${cleanUrl.search}${cleanUrl.hash}`,
          );
        } catch {
          // Ignore URL cleanup errors
        }
      }
    };
    void verifyReturnOrder();
  }, [currentUser?.id, currentUser?.role]);

  const handleNavigateFromNotification = (notif: UserNotification) => {
    if (notif.targetTab === 'chat' && notif.targetId) {
      const [uId, lId] = notif.targetId.split('__');
      const listener = appState.listeners.find((l) => l.id === lId);
      if (listener && uId) {
        setActiveChatTarget({ userId: uId, listener });
        return;
      }
      setActiveTab('profile');
      return;
    }
    if (notif.targetTab === 'calls' || notif.type === 'call') {
      setActiveTab('calls');
      return;
    }
    if (
      notif.targetTab === 'wallet' ||
      notif.type === 'recharge' ||
      notif.type === 'withdraw' ||
      notif.type === 'promo'
    ) {
      setActiveTab('wallet');
      return;
    }
    if (
      notif.targetTab === 'profile' ||
      notif.type === 'verified' ||
      notif.type === 'block'
    ) {
      setActiveTab('profile');
      return;
    }
    setActiveTab('home');
  };

  const showResumeCallBanner = Boolean(
    currentCall &&
      callMinimized &&
      (currentCall.status === 'active' ||
        currentCall.status === 'reconnecting' ||
        currentCall.status === 'ringing'),
  );

  const unreadChatCount = useMemo(
    () =>
      computeUnreadChatCountForUser(
        appState.chats,
        currentUser?.id,
        myListenerApp?.id,
      ),
    [appState.chats, currentUser?.id, myListenerApp?.id],
  );

  return (
    <div className="min-h-screen bg-[#F8FAFC] pb-20 text-slate-900 md:pb-10">
      {showSplash && <SplashScreen onComplete={handleSplashComplete} />}
      {!showSplash && showOnboarding && (
        <OnboardingFlow onFinish={handleOnboardingFinish} />
      )}

      <TopHeader
        copy={copy}
        language={language}
        onLanguageChange={handleLanguageChange}
        activeTab={activeTab}
        onSelectTab={(tab) => setActiveTab(tab)}
        unreadChatCount={unreadChatCount}
        currentUser={currentUser}
        onOpenAuth={() => setAuthModalOpen(true)}
        onOpenSettings={() => {
          setActiveTab('profile');
          setRequestedProfileSheet('settings');
        }}
        onNavigateFromNotification={handleNavigateFromNotification}
      />

      {showResumeCallBanner && currentCall && (
        <div
          data-testid="resume-call-banner"
          className="sticky top-14 z-30 border-b border-[#0082FB]/25 bg-white/95 px-4 py-2.5 shadow-sm backdrop-blur-md sm:top-16"
        >
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs font-bold text-slate-900">
              <span className="h-2.5 w-2.5 rounded-full bg-[#0082FB]" />
              <span>
                {copy.call.resumeCallBanner} ·{' '}
                {currentCall.listenerName} ·{' '}
                <span className="font-mono tabular-nums text-[#0082FB]">
                  {formatDurationMMSS(currentCall.billedSeconds)}
                </span>
              </span>
            </div>
            <button
              type="button"
              data-testid="resume-call-btn"
              onClick={() => setCallMinimized(false)}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#0082FB] to-[#A033FF] px-3.5 text-xs font-extrabold text-white shadow-sm hover:brightness-105 cursor-pointer shrink-0"
            >
              <PhoneCall className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{copy.call.resumeCallBtn}</span>
            </button>
          </div>
        </div>
      )}

      {bannerAlert && (
        <div className="mx-auto mt-4 max-w-7xl px-4 sm:px-6">
          <div
            role="alert"
            className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-bold text-amber-800"
          >
            {bannerAlert}
          </div>
        </div>
      )}

      <main className="mx-auto max-w-7xl px-4 pt-5 sm:px-6 sm:pt-7">
        {activeTab === 'home' && (
          <Home
            copy={copy}
            language={language}
            currentUser={currentUser}
            users={appState.users}
            listeners={appState.listeners}
            myListenerApp={myListenerApp}
            callHistory={appState.callHistory}
            chatEarnings={appState.chatEarnings ?? []}
            onStartCall={(l, t) => handleStartCall(l, t)}
            onOpenChat={(l) => handleOpenChat(l)}
            onToggleFollow={(lid) => void handleToggleFollow(lid)}
            onOpenBecomeListener={handleOpenBecomeListener}
            onOpenWallet={() => setActiveTab('wallet')}
            onOpenAuth={() => setAuthModalOpen(true)}
            onOpenAdmin={() => setActiveTab('admin')}
            sheetUsers={sheetUsers}
            sheetLoading={sheetLoading}
            sheetError={sheetError}
            onRefreshSheetUsers={() => void fetchSheetUsers(true)}
          />
        )}

        {activeTab === 'chat' && (
          <Chats
            copy={copy}
            language={language}
            currentUser={currentUser}
            users={appState.users}
            listeners={appState.listeners}
            chats={appState.chats ?? []}
            onOpenChat={(l, existing) =>
              handleOpenChat(l, existing?.userId)
            }
            onOpenAuth={() => setAuthModalOpen(true)}
          />
        )}

        {activeTab === 'calls' && (
          <Calls
            copy={copy}
            currentUser={currentUser}
            myListenerApp={myListenerApp}
            users={appState.users}
            listeners={appState.listeners}
            callHistory={appState.callHistory}
            onOpenAuth={() => setAuthModalOpen(true)}
            onOpenChat={handleOpenChat}
            onBlockPeer={handleBlockPeer}
            onOpenReport={(id, name, source) => handleOpenReport(id, name, source)}
          />
        )}

        {activeTab === 'wallet' && (
          <Wallet
            copy={copy}
            currentUser={currentUser}
            myListenerApp={myListenerApp}
            payments={appState.payments}
            withdraws={appState.withdraws}
            callHistory={appState.callHistory}
            chatEarnings={appState.chatEarnings ?? []}
            listeners={appState.listeners}
            users={appState.users}
            appConfig={appState.appConfig}
            onOpenAuth={() => setAuthModalOpen(true)}
            onOpenBecomeListener={handleOpenBecomeListener}
            onOptimisticWithdraw={handleOptimisticWithdraw}
            onRollbackWithdraw={handleRollbackWithdraw}
            onServerWithdrawSynced={handleServerWithdrawSynced}
          />
        )}

        {activeTab === 'profile' && (
          <Profile
            copy={copy}
            language={language}
            onLanguageChange={handleLanguageChange}
            currentUser={currentUser}
            myListenerApp={myListenerApp}
            listeners={appState.listeners}
            users={appState.users}
            callHistory={appState.callHistory}
            appConfig={appState.appConfig}
            requestedSheet={requestedProfileSheet}
            onClearRequestedSheet={() => setRequestedProfileSheet(null)}
            onOpenAuth={() => setAuthModalOpen(true)}
            onLogout={() => void handleLogout()}
            onOpenBecomeListener={handleOpenBecomeListener}
            onOpenWallet={() => setActiveTab('wallet')}
            onStartCall={(l, t) => handleStartCall(l, t)}
            onToggleFollow={(lid) => void handleToggleFollow(lid)}
            onOpenChat={handleOpenChat}
            onBlockPeer={handleBlockPeer}
            onOpenReport={(id, name, source) => handleOpenReport(id, name, source)}
            onDeleteAccount={handleDeleteAccount}
            onOpenAdmin={() => setActiveTab('admin')}
            onOpenPrivacyPolicy={() => setPrivacyPolicyOpen(true)}
            onOpenTerms={() => setTermsOpen(true)}
            onStateSynced={(nextState) => {
              setAppState(nextState);
              setInitialStateLoaded(true);
            }}
          />
        )}

        {activeTab === 'admin' && currentUser?.role === 'admin' && (
          <Suspense
            fallback={
              <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center text-sm font-bold text-slate-600 shadow-xs">
                Loading Dashboard...
              </div>
            }
          >
            <LikeAdminDashboard
              copy={copy}
              listeners={appState.listeners}
              users={appState.users}
              payments={appState.payments}
              withdraws={appState.withdraws}
              callHistory={appState.callHistory}
              activeCalls={appState.calls}
              chatEarnings={appState.chatEarnings ?? []}
              reports={appState.reports ?? []}
              appConfig={appState.appConfig}
              totalAppCommissionRs={appState.totalAppCommissionRs ?? 0}
              currentUserId={currentUser.id}
              onStateSynced={(nextState) => {
                setAppState(nextState);
                setInitialStateLoaded(true);
              }}
            />
          </Suspense>
        )}
      </main>

      <BottomNav
        copy={copy}
        activeTab={activeTab}
        unreadChatCount={unreadChatCount}
        onSelectTab={(tab) => setActiveTab(tab)}
      />

      {authModalOpen && (
        <Suspense fallback={null}>
          <LikeAuthModal
            open={authModalOpen}
            copy={copy}
            onClose={() => setAuthModalOpen(false)}
            onAuthenticated={handleAuthenticated}
            onOpenPrivacyPolicy={() => setPrivacyPolicyOpen(true)}
            onOpenTerms={() => setTermsOpen(true)}
          />
        </Suspense>
      )}

      {currentUser && !currentUser.profileCompleted && (
        <Suspense fallback={null}>
          <ProfileSetupModal
            open={true}
            copy={copy}
            user={currentUser}
            onOpenPrivacyPolicy={() => setPrivacyPolicyOpen(true)}
            onOpenTerms={() => setTermsOpen(true)}
            onCompleted={(updated, nextState) => {
              const matchingListener =
                (nextState?.listeners ?? appState.listeners).find(
                  (l) => l.userId === updated.id,
                ) ?? myListenerApp;
              savePersistedSessionSnapshot(updated, matchingListener ?? null);
              if (nextState) {
                setAppState(nextState);
                setInitialStateLoaded(true);
                saveCachedAppState(nextState);
              } else {
                setAppState((prev) => {
                  const updatedState = {
                    ...prev,
                    users: prev.users.some((u) => u.id === updated.id)
                      ? prev.users.map((u) => (u.id === updated.id ? updated : u))
                      : [updated, ...prev.users],
                  };
                  saveCachedAppState(updatedState);
                  return updatedState;
                });
              }
              if (updated.role === 'listener') {
                setListenerFormOpen(true);
              }
            }}
          />
        </Suspense>
      )}

      {currentUser && listenerFormOpen && (
        <Suspense fallback={null}>
          <BecomeListenerFormModal
            open={listenerFormOpen}
            copy={copy}
            currentUser={currentUser}
            existingApplication={myListenerApp}
            onClose={() => setListenerFormOpen(false)}
            onSubmitted={(listener) => {
              setListenerFormOpen(false);
              setActiveTab('profile');
              if (listener.approvalStatus === 'Rejected') {
                showTemporaryAlert('Your application was rejected (Applicants must be 18+).');
              } else {
                showTemporaryAlert('Application submitted! Status: Pending Approval.');
              }
            }}
          />
        </Suspense>
      )}

      {currentUser && pendingCallConfirm && !currentCall && (
        <PreCallConfirmModal
          listener={pendingCallConfirm.listener}
          callType={pendingCallConfirm.callType}
          currentUser={currentUser}
          copy={copy}
          onCancel={() => setPendingCallConfirm(null)}
          onOpenWallet={() => {
            setPendingCallConfirm(null);
            setActiveTab('wallet');
          }}
          onConfirmStart={() => {
            const target = pendingCallConfirm;
            setPendingCallConfirm(null);
            void executeStartCall(target.listener, target.callType);
          }}
        />
      )}

      {currentUser && currentCall && (
        <LikeCallModal
          call={currentCall}
          minimized={callMinimized}
          isOptimistic={isCurrentCallOptimistic}
          cachedAgoraConfig={agoraConfig}
          listenerPercent={appState.appConfig?.listenerPercent ?? 70}
          copy={copy}
          currentUser={currentUser}
          partnerPhotoUrl={
            currentCall.callerUserId === currentUser.id
              ? currentCall.listenerPhotoUrl
              : callerUserForCall?.photoUrl || currentCall.callerPhotoUrl
          }
          callerBalanceRs={callerUserForCall?.balanceRs ?? currentUser.balanceRs}
          onMinimize={() => setCallMinimized(true)}
          onOpenWallet={() => setActiveTab('wallet')}
          onStateSynced={(nextState) => {
            setAppState(nextState);
            setInitialStateLoaded(true);
          }}
          onCancelOptimistic={handleCancelOptimisticCall}
          sendCallSignal={sendCallSignal}
          subscribeCallSignals={subscribeCallSignals}
        />
      )}

      {currentUser && activeChatTarget && (() => {
        const peerUser =
          appState.users.find((u) => u.id === activeChatTarget.userId) ?? currentUser;
        const latestListener =
          appState.listeners.find((l) => l.id === activeChatTarget.listener.id) ??
          activeChatTarget.listener;
        const listenerAccount = appState.users.find(
          (u) => u.id === latestListener.userId,
        );
        const activeChat =
          (appState.chats ?? []).find(
            (c) =>
              c.userId === activeChatTarget.userId &&
              c.listenerId === latestListener.id,
          ) ?? null;
        return (
          <ChatModal
            open={true}
            copy={copy}
            currentUser={currentUser}
            userAccount={peerUser}
            listener={latestListener}
            listenerUserOnline={listenerAccount?.isOnline === true}
            chat={activeChat}
            onClose={() => setActiveChatTarget(null)}
            onOpenWallet={() => setActiveTab('wallet')}
            onStartCall={(l, t) => handleStartCall(l, t)}
            onOpenReport={(reportedId, reportedName) =>
              handleOpenReport(reportedId, reportedName, 'chat')
            }
            onBlockPeer={handleBlockPeer}
            onStateSynced={(nextState) => {
              setAppState(nextState);
              setInitialStateLoaded(true);
            }}
            sendChatTyping={sendChatTyping}
            subscribeChatTyping={subscribeChatTyping}
          />
        );
      })()}

      {currentUser && postFreeRechargeOpen && (
        <div
          data-testid="post-call-free-recharge-popup"
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[65] flex items-center justify-center bg-slate-900/65 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-6 text-center shadow-2xl space-y-4">
            <h3 className="text-lg font-black text-slate-900">
              {copy.call.endedLowBalance}
            </h3>
            <p className="text-xs leading-relaxed text-slate-600">
              {copy.call.freeMinuteEnded}
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setPostFreeRechargeOpen(false)}
                className="min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 text-xs font-extrabold text-slate-700 cursor-pointer"
              >
                Later
              </button>
              <button
                type="button"
                data-testid="post-free-recharge-go-btn"
                onClick={() => {
                  setPostFreeRechargeOpen(false);
                  setActiveTab('wallet');
                }}
                className="min-h-[44px] rounded-xl bg-gradient-to-r from-[#0082FB] to-[#A033FF] text-xs font-extrabold text-white cursor-pointer"
              >
                Recharge
              </button>
            </div>
          </div>
        </div>
      )}

      {currentUser && ratingTarget && !postFreeRechargeOpen && (
        <PostCallRatingModal
          open={true}
          listenerId={ratingTarget.listenerId}
          listenerName={ratingTarget.listenerName}
          listenerPhotoUrl={ratingTarget.listenerPhotoUrl}
          callId={ratingTarget.callId}
          onClose={() => setRatingTarget(null)}
          onSubmitted={(nextState) => {
            setAppState(nextState);
            setInitialStateLoaded(true);
          }}
        />
      )}

      {currentUser && noAnswerPrompt && !currentCall && (
        <div
          data-testid="no-answer-try-another-modal"
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[65] flex items-center justify-center bg-slate-900/65 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-6 text-center shadow-2xl space-y-4">
            <h3 className="text-lg font-black text-slate-900">No Answer</h3>
            <p className="text-xs leading-relaxed text-slate-600">
              Listeners did not answer within 10 seconds. Please try another online listener.
            </p>
            <p
              data-testid="no-answer-zero-charge-msg"
              className="rounded-xl border border-[#0082FB]/25 bg-[#0082FB]/10 px-3 py-2 text-xs font-extrabold text-[#0062CC]"
            >
              No charge · ₹0 deducted from your Wallet
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                data-testid="no-answer-close-btn"
                onClick={() => setNoAnswerPrompt(null)}
                className="min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 text-xs font-extrabold text-slate-700 cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                data-testid="try-another-listener-btn"
                onClick={() => {
                  const targetPrompt = noAnswerPrompt;
                  setNoAnswerPrompt(null);
                  const online = getUniqueOnlineListeners(
                    appState.listeners,
                    appState.users,
                    currentUser.id,
                    Date.now(),
                    language,
                  ).filter((l) => {
                    const avail = resolveListenerAvailability(l);
                    return targetPrompt.callType === 'video'
                      ? avail.videoAvailable
                      : avail.audioAvailable;
                  });
                  const untried = online.find(
                    (l) => !targetPrompt.triedListenerIds.includes(l.id),
                  );
                  const nextListener = untried ?? online[0];
                  if (nextListener) {
                    handleStartCall(nextListener, targetPrompt.callType);
                  } else {
                    setActiveTab('home');
                    showTemporaryAlert(
                      'No other online listeners available right now.',
                    );
                  }
                }}
                className="min-h-[44px] rounded-xl bg-gradient-to-r from-[#0082FB] to-[#A033FF] text-xs font-extrabold text-white cursor-pointer"
              >
                Try Another
              </button>
            </div>
          </div>
        </div>
      )}

      {currentUser && reportTarget && (
        <ReportModal
          open={true}
          reporterId={currentUser.id}
          reportedId={reportTarget.reportedId}
          reportedName={reportTarget.reportedName}
          source={reportTarget.source}
          onClose={() => setReportTarget(null)}
          onSubmitted={(nextState) => {
            setAppState(nextState);
            setInitialStateLoaded(true);
          }}
        />
      )}

      {privacyPolicyOpen && (
        <Suspense fallback={null}>
          <PrivacyPolicyModal
            open={privacyPolicyOpen}
            language={language}
            onLanguageChange={handleLanguageChange}
            onClose={() => setPrivacyPolicyOpen(false)}
          />
        </Suspense>
      )}

      {termsOpen && (
        <Suspense fallback={null}>
          <TermsAndConditionsModal
            open={termsOpen}
            language={language}
            onLanguageChange={handleLanguageChange}
            onClose={() => setTermsOpen(false)}
          />
        </Suspense>
      )}
    </div>
  );
}
