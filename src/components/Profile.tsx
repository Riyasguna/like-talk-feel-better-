import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ArrowRight,
  Ban,
  Bell,
  Camera,
  CheckCircle2,
  ChevronRight,
  Clock,
  CreditCard,
  FileText,
  Flag,
  Headphones,
  Heart,
  HelpCircle,
  IndianRupee,
  LogOut,
  Mail,
  MessageCircle,
  Pencil,
  Power,
  Settings,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Star,
  Trash2,
  User as UserIcon,
  Video,
  X,
} from 'lucide-react';
import type { LikeAppCopy } from '../i18n/likeAppCopy';
import { SUPPORT_EMAIL } from '../utils/chatAndSafety';
import { compressImageFileToDataUrl } from '../utils/imageCompress';
import {
  APP_LANGUAGES,
  LISTENER_AUDIO_RATE_MAX,
  LISTENER_AUDIO_RATE_MIN,
  LISTENER_VIDEO_RATE_MAX,
  LISTENER_VIDEO_RATE_MIN,
  canListenerGoLive,
  formatLanguagesDisplay,
  formatRs,
  getLanguageOption,
  normalizeLanguagesArray,
  normalizeNotificationMessage,
  resolveListenerAvailability,
  resolveListenerRates,
  summarizeCallStats,
  validateAndNormalizeListenerRates,
  type CallHistoryEntry,
  type CallType,
  type CommissionConfig,
  type LanguageCode,
  type LikeAppState,
  type LikeUser,
  type ListenerApplication,
} from '../utils/likeAppCore';
import {
  preloadCallAudioOnUserGesture,
  resolveRingtoneEnabled,
  saveRingtoneEnabledPref,
} from '../utils/soundSystem';
import { BlockedListenerBanner } from './BlockedListenerBanner';
import { VerifyNowModal } from './VerifyNowModal';

export type ProfileSheet =
  | null
  | 'rates'
  | 'availability'
  | 'payment'
  | 'favourites'
  | 'notifications'
  | 'help'
  | 'settings';

interface ProfileProps {
  copy: LikeAppCopy;
  language: LanguageCode;
  onLanguageChange: (lang: LanguageCode) => void;
  currentUser: LikeUser | null;
  myListenerApp: ListenerApplication | null;
  listeners: ListenerApplication[];
  users?: LikeUser[];
  callHistory: CallHistoryEntry[];
  appConfig?: CommissionConfig;
  requestedSheet?: ProfileSheet;
  onClearRequestedSheet?: () => void;
  onOpenAuth: () => void;
  onLogout: () => void;
  onOpenBecomeListener: () => void;
  onOpenWallet: () => void;
  onStartCall: (listener: ListenerApplication, callType: CallType) => void;
  onToggleFollow: (listenerId: string) => void;
  onOpenChat?: (listener: ListenerApplication, peerUserId?: string) => void;
  onBlockPeer?: (targetUserId: string, targetName: string) => Promise<void>;
  onOpenReport?: (
    reportedId: string,
    reportedName: string,
    source: 'profile',
  ) => void;
  onDeleteAccount?: () => Promise<void>;
  onOpenAdmin?: () => void;
  onOpenPrivacyPolicy?: () => void;
  onOpenTerms?: () => void;
  onStateSynced?: (state: LikeAppState) => void;
}

export function Profile({
  copy,
  language,
  onLanguageChange,
  currentUser,
  myListenerApp,
  listeners,
  users = [],
  callHistory,
  appConfig,
  requestedSheet = null,
  onClearRequestedSheet,
  onOpenAuth,
  onLogout,
  onOpenBecomeListener,
  onOpenWallet,
  onStartCall,
  onToggleFollow,
  onOpenChat,
  onBlockPeer,
  onOpenReport,
  onDeleteAccount,
  onOpenAdmin,
  onOpenPrivacyPolicy,
  onOpenTerms,
  onStateSynced,
}: ProfileProps) {
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState(currentUser?.name || '');
  const [editAge, setEditAge] = useState(
    currentUser?.age ? String(currentUser.age) : '',
  );
  const [editBio, setEditBio] = useState(currentUser?.bio || '');
  const [editLanguages, setEditLanguages] = useState<LanguageCode[]>(
    normalizeLanguagesArray(currentUser?.languages, currentUser?.language || 'Tamil'),
  );
  const [editPhoto, setEditPhoto] = useState(currentUser?.photoUrl || '');
  const [saving, setSaving] = useState(false);

  const [activeSheet, setActiveSheet] = useState<ProfileSheet>(null);
  const [verifyModalOpen, setVerifyModalOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [blockConfirmTarget, setBlockConfirmTarget] = useState<{
    userId: string;
    name: string;
  } | null>(null);
  const initialRates = resolveListenerRates(myListenerApp);
  const [audioRateInput, setAudioRateInput] = useState(
    String(initialRates.audioRatePerMin),
  );
  const [videoRateInput, setVideoRateInput] = useState(
    String(initialRates.videoRatePerMin),
  );
  const [savingRates, setSavingRates] = useState(false);
  const [ratesMsg, setRatesMsg] = useState<string | null>(null);
  const [ratesError, setRatesError] = useState<string | null>(null);
  const [upiInput, setUpiInput] = useState(myListenerApp?.savedUpiId || '');
  const [upiMsg, setUpiMsg] = useState<string | null>(null);

  useEffect(() => {
    if (requestedSheet) {
      setActiveSheet(requestedSheet);
      onClearRequestedSheet?.();
    }
  }, [requestedSheet, onClearRequestedSheet]);

  useEffect(() => {
    if (activeSheet !== 'rates') {
      const latest = resolveListenerRates(myListenerApp);
      setAudioRateInput(String(latest.audioRatePerMin));
      setVideoRateInput(String(latest.videoRatePerMin));
    }
  }, [myListenerApp?.audioRatePerMin, myListenerApp?.videoRatePerMin, activeSheet]);

  if (!currentUser) {
    return (
      <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-xs">
        <UserIcon className="mx-auto h-10 w-10 text-[#0082FB]" aria-hidden="true" />
        <h2 className="mt-3 text-xl font-extrabold text-slate-900">
          {copy.profile.title}
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          Login with your Phone Number OTP or Google Account to view &amp; edit your profile.
        </p>
        <button
          type="button"
          onClick={onOpenAuth}
          className="mt-5 inline-flex min-h-[46px] items-center justify-center rounded-xl bg-gradient-to-r from-[#0082FB] to-[#A033FF] px-6 text-sm font-bold text-white cursor-pointer"
        >
          {copy.nav.signIn}
        </button>
        {(onOpenPrivacyPolicy || onOpenTerms) && (
          <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
            {onOpenPrivacyPolicy && (
              <button
                type="button"
                data-testid="profile-loggedout-privacy-link"
                onClick={onOpenPrivacyPolicy}
                className="inline-flex min-h-[36px] items-center text-xs font-bold text-[#0082FB] underline underline-offset-2 hover:text-[#A033FF] cursor-pointer"
              >
                {copy.profile.privacyPolicy}
              </button>
            )}
            {onOpenTerms && (
              <button
                type="button"
                data-testid="profile-loggedout-terms-link"
                onClick={onOpenTerms}
                className="inline-flex min-h-[36px] items-center text-xs font-bold text-[#6D28D9] underline underline-offset-2 hover:text-[#A033FF] cursor-pointer"
              >
                {copy.profile.termsConditions}
              </button>
            )}
          </div>
        )}
      </div>
    );
  }

  const isListener = currentUser.role === 'listener';
  const isAdmin = currentUser.role === 'admin';

  const listenerStats = myListenerApp
    ? summarizeCallStats(callHistory, (h) => h.listenerId === myListenerApp.id)
    : { totalCalls: 0, audioCalls: 0, videoCalls: 0 };

  const userStats = summarizeCallStats(
    callHistory,
    (h) => h.callerUserId === currentUser.id,
  );

  const favouriteListeners = listeners.filter(
    (l) =>
      currentUser.followingListenerIds.includes(l.id) &&
      l.approvalStatus === 'Approved',
  );

  const openEditProfile = () => {
    setEditName(currentUser.name);
    setEditAge(currentUser.age ? String(currentUser.age) : '');
    setEditBio(currentUser.bio);
    setEditLanguages(
      normalizeLanguagesArray(currentUser.languages, currentUser.language || 'Tamil'),
    );
    setEditPhoto(currentUser.photoUrl || '');
    setEditing((v) => !v);
  };

  const handlePhotoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const compressed = await compressImageFileToDataUrl(f, {
      maxDimension: 480,
      quality: 0.78,
    });
    setEditPhoto(compressed);
  };

  const saveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/users/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: currentUser.id,
          name: editName.trim(),
          age: editAge ? Number(editAge) : undefined,
          bio: editBio.trim(),
          languages: editLanguages,
          language: formatLanguagesDisplay(editLanguages),
          photoUrl: editPhoto || undefined,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { state?: LikeAppState };
        if (data.state) onStateSynced?.(data.state);
      }
      setEditing(false);
    } finally {
      setSaving(false);
    }
  };

  const updateAvailability = async (patch: {
    audioAvailable?: boolean;
    videoAvailable?: boolean;
    isLive?: boolean;
  }) => {
    if (!myListenerApp) return;
    preloadCallAudioOnUserGesture();
    await fetch('/api/listeners/availability', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ listenerId: myListenerApp.id, ...patch }),
    });
  };

  const openRatesEditor = () => {
    const latest = resolveListenerRates(myListenerApp);
    setAudioRateInput(String(latest.audioRatePerMin));
    setVideoRateInput(String(latest.videoRatePerMin));
    setRatesMsg(null);
    setRatesError(null);
    setActiveSheet('rates');
  };

  const saveMyRates = async (e: FormEvent) => {
    e.preventDefault();
    if (!myListenerApp || savingRates) return;
    setRatesMsg(null);
    setRatesError(null);

    const check = validateAndNormalizeListenerRates(audioRateInput, videoRateInput);
    if (!check.ok) {
      setRatesError(check.error);
      return;
    }

    setSavingRates(true);
    try {
      const res = await fetch('/api/listeners/rates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          listenerId: myListenerApp.id,
          audioRatePerMin: check.audioRatePerMin,
          videoRatePerMin: check.videoRatePerMin,
        }),
      });
      const d = (await res.json()) as {
        error?: string;
        state?: LikeAppState;
      };
      if (!res.ok) {
        setRatesError(d.error || 'Could not update rates.');
      } else {
        if (d.state) {
          onStateSynced?.(d.state);
        }
        setRatesMsg(
          `Saved! Users will now see ₹${formatRs(check.audioRatePerMin)}/min Audio & ₹${formatRs(check.videoRatePerMin)}/min Video.`,
        );
      }
    } catch {
      setRatesError('Network error while saving rates. Please try again.');
    } finally {
      setSavingRates(false);
    }
  };

  const saveUpiSettings = async (e: FormEvent) => {
    e.preventDefault();
    if (!myListenerApp) return;
    setUpiMsg(null);
    const res = await fetch('/api/wallet/save-upi', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ listenerId: myListenerApp.id, upiId: upiInput }),
    });
    const d = (await res.json()) as { error?: string };
    if (!res.ok) {
      setUpiMsg(d.error || 'Invalid UPI ID');
    } else {
      setUpiMsg('Saved UPI ID for instant automatic payouts.');
    }
  };

  const markNotificationsRead = async () => {
    await fetch('/api/users/notifications/read', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: currentUser.id }),
    });
  };

  const toggleNotificationsEnabled = async () => {
    const nextEnabled = currentUser.notificationsEnabled === false;
    const res = await fetch('/api/users/notifications/toggle', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: currentUser.id, enabled: nextEnabled }),
    });
    if (res.ok) {
      const data = (await res.json()) as { state?: LikeAppState };
      if (data.state) onStateSynced?.(data.state);
    }
  };

  const ringtoneEnabled = resolveRingtoneEnabled(currentUser);
  const toggleRingtoneEnabled = async () => {
    const nextEnabled = !ringtoneEnabled;
    saveRingtoneEnabledPref(nextEnabled);
    if (nextEnabled) {
      preloadCallAudioOnUserGesture();
    }
    const res = await fetch('/api/users/ringtone/toggle', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: currentUser.id, enabled: nextEnabled }),
    });
    if (res.ok) {
      const data = (await res.json()) as { state?: LikeAppState };
      if (data.state) onStateSynced?.(data.state);
    }
  };

  const unblockPeer = async (targetUserId: string) => {
    const res = await fetch('/api/users/unblock-peer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: currentUser.id, targetUserId }),
    });
    if (res.ok) {
      const data = (await res.json()) as { state?: LikeAppState };
      if (data.state) onStateSynced?.(data.state);
    }
  };

  const isOnlineUser = (uid: string) =>
    Boolean(users.find((u) => u.id === uid)?.isOnline);

  const blockedSet = new Set(currentUser.blockedUserIds || []);
  const unblockedApprovedListeners = listeners.filter(
    (l) =>
      l.approvalStatus === 'Approved' &&
      l.userId !== currentUser.id &&
      !blockedSet.has(l.userId) &&
      !blockedSet.has(l.id) &&
      (l.status ?? 'active') === 'active',
  );

  const recentTalkers = myListenerApp
    ? Array.from(
        new Map(
          callHistory
            .filter(
              (h) =>
                h.listenerId === myListenerApp.id &&
                h.callerUserId !== currentUser.id &&
                !blockedSet.has(h.callerUserId),
            )
            .map((h) => [
              h.callerUserId,
              {
                userId: h.callerUserId,
                name: h.callerName,
                photoUrl:
                  h.callerPhotoUrl ||
                  users.find((u) => u.id === h.callerUserId)?.photoUrl ||
                  '',
              },
            ]),
        ).values(),
      ).slice(0, 6)
    : [];

  const listenerRates = resolveListenerRates(myListenerApp);
  const listenerAvail = resolveListenerAvailability(myListenerApp);
  const rawRating = myListenerApp?.avgRating ?? myListenerApp?.rating;
  const listenerRating =
    typeof rawRating === 'number' && rawRating > 0 ? rawRating.toFixed(1) : '5.0';
  const listenerPct = appConfig?.listenerPercent ?? 70;
  const adminPct = appConfig?.adminPercent ?? 30;

  const listenerSettingsRows: Array<{
    id: string;
    label: string;
    sub: string;
    Icon: typeof Pencil;
    onClick: () => void;
    danger?: boolean;
  }> = [
    {
      id: 'edit-profile',
      label: 'Edit Profile',
      sub: 'Name, Photo, Bio & Language',
      Icon: Pencil,
      onClick: openEditProfile,
    },
    {
      id: 'my-rates',
      label: 'My Rates',
      sub: `Audio ₹${formatRs(listenerRates.audioRatePerMin)}/min · Video ₹${formatRs(listenerRates.videoRatePerMin)}/min`,
      Icon: IndianRupee,
      onClick: openRatesEditor,
    },
    {
      id: 'availability-settings',
      label: 'Availability Settings',
      sub: `Audio ${listenerAvail.audioAvailable ? 'ON' : 'OFF'} · Video ${listenerAvail.videoAvailable ? 'ON' : 'OFF'}`,
      Icon: SlidersHorizontal,
      onClick: () => setActiveSheet('availability'),
    },
    {
      id: 'payment-settings',
      label: 'Payment Settings',
      sub: myListenerApp?.savedUpiId || 'Configure UPI ID for instant payout',
      Icon: CreditCard,
      onClick: () => {
        setUpiInput(myListenerApp?.savedUpiId || '');
        setUpiMsg(null);
        setActiveSheet('payment');
      },
    },
    {
      id: 'help',
      label: 'Help',
      sub: 'Listener guidelines & call support',
      Icon: HelpCircle,
      onClick: () => setActiveSheet('help'),
    },
    {
      id: 'settings',
      label: 'Settings',
      sub: `Language (${getLanguageOption(language).nativeLabel}) & Notifications`,
      Icon: Settings,
      onClick: () => setActiveSheet('settings'),
    },
    ...(onOpenPrivacyPolicy
      ? [
          {
            id: 'privacy-policy',
            label: copy.profile.privacyPolicy,
            sub: copy.profile.privacyPolicySub,
            Icon: ShieldCheck,
            onClick: onOpenPrivacyPolicy,
          },
        ]
      : []),
    ...(onOpenTerms
      ? [
          {
            id: 'terms-conditions',
            label: copy.profile.termsConditions,
            sub: copy.profile.termsConditionsSub,
            Icon: FileText,
            onClick: onOpenTerms,
          },
        ]
      : []),
    {
      id: 'logout',
      label: 'Logout',
      sub: 'Sign out safely and go offline',
      Icon: LogOut,
      onClick: onLogout,
      danger: true,
    },
  ];

  const userSettingsRows: Array<{
    id: string;
    label: string;
    sub: string;
    Icon: typeof Pencil;
    onClick: () => void;
    danger?: boolean;
  }> = [
    {
      id: 'edit-profile',
      label: 'Edit Profile',
      sub: 'Name, Age, Photo & Language',
      Icon: Pencil,
      onClick: openEditProfile,
    },
    {
      id: 'favourite-listeners',
      label: 'Favourite Listeners',
      sub:
        favouriteListeners.length > 0
          ? `${favouriteListeners.length} saved listener${favouriteListeners.length === 1 ? '' : 's'}`
          : copy.profile.noFavouritesYet,
      Icon: Heart,
      onClick: () => setActiveSheet('favourites'),
    },
    {
      id: 'payment-methods',
      label: 'Payment Methods',
      sub: 'Add money via Cashfree UPI / Card / NetBanking',
      Icon: CreditCard,
      onClick: onOpenWallet,
    },
    {
      id: 'notifications',
      label: 'Notifications',
      sub: `${currentUser.notifications.filter((n) => !n.read).length} unread alerts`,
      Icon: Bell,
      onClick: () => setActiveSheet('notifications'),
    },
    {
      id: 'help',
      label: 'Help',
      sub: '1-to-1 calling FAQ & support',
      Icon: HelpCircle,
      onClick: () => setActiveSheet('help'),
    },
    {
      id: 'settings',
      label: 'Settings',
      sub: `Language (${getLanguageOption(language).nativeLabel}) & Account`,
      Icon: Settings,
      onClick: () => setActiveSheet('settings'),
    },
    ...(onOpenPrivacyPolicy
      ? [
          {
            id: 'privacy-policy',
            label: copy.profile.privacyPolicy,
            sub: copy.profile.privacyPolicySub,
            Icon: ShieldCheck,
            onClick: onOpenPrivacyPolicy,
          },
        ]
      : []),
    ...(onOpenTerms
      ? [
          {
            id: 'terms-conditions',
            label: copy.profile.termsConditions,
            sub: copy.profile.termsConditionsSub,
            Icon: FileText,
            onClick: onOpenTerms,
          },
        ]
      : []),
    {
      id: 'logout',
      label: 'Logout',
      sub: 'Sign out of LIKE safely',
      Icon: LogOut,
      onClick: onLogout,
      danger: true,
    },
  ];

  const settingsRows = isListener ? listenerSettingsRows : userSettingsRows;

  return (
    <div
      data-testid={isListener ? 'listener-profile-page' : 'user-profile-page'}
      className="space-y-5"
    >
      {/* Profile Header Card */}
      <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-br from-[#0082FB] to-[#A033FF] text-xl font-black text-white">
              {currentUser.photoUrl ? (
                <img
                  src={currentUser.photoUrl}
                  alt={currentUser.name}
                  loading="lazy"
                  decoding="async"
                  className="h-full w-full object-cover"
                />
              ) : (
                currentUser.name.slice(0, 2).toUpperCase()
              )}
            </div>

            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1
                  data-testid="profile-user-name"
                  className="text-xl font-black text-slate-900 sm:text-2xl"
                >
                  {currentUser.name}
                </h1>

                {isListener && myListenerApp?.verificationStatus === 'verified' && (
                  <span
                    data-testid="profile-verified-badge"
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-black text-emerald-700"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                    <span>Verified</span>
                  </span>
                )}

                {isListener ? (
                  <span
                    data-testid="profile-role-badge"
                    className="rounded-lg bg-gradient-to-r from-[#0082FB] to-[#A033FF] px-2.5 py-0.5 text-[11px] font-black tracking-wider text-white"
                  >
                    LISTENER
                  </span>
                ) : (
                  <span
                    data-testid="profile-role-badge"
                    className="rounded-lg border border-[#0082FB]/30 bg-[#0082FB]/10 px-2.5 py-0.5 text-[11px] font-black tracking-wider text-[#0082FB]"
                  >
                    USER
                  </span>
                )}
              </div>

              <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs font-semibold text-slate-500">
                {isListener && (
                  <span className="inline-flex items-center gap-1 font-extrabold text-amber-600 tabular-nums">
                    <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" aria-hidden="true" />
                    {listenerRating} Rating
                  </span>
                )}
                {isListener && <span className="text-slate-300">·</span>}
                <span>
                  {currentUser.phone ? `+91 ${currentUser.phone}` : 'Google Account'}
                </span>
                <span className="text-slate-300">·</span>
                <span>{currentUser.language}</span>
              </div>

              {currentUser.bio && (
                <p className="mt-1 text-xs text-slate-600">{currentUser.bio}</p>
              )}
            </div>
          </div>

          <button
            type="button"
            data-testid="edit-profile-toggle-btn"
            onClick={openEditProfile}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#0082FB]/30 bg-[#0082FB]/8 px-4 text-xs font-extrabold text-[#0082FB] hover:bg-[#0082FB]/15 cursor-pointer"
          >
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{copy.profile.editProfile}</span>
          </button>
        </div>

        {/* Inline Edit Profile Form */}
        {editing && (
          <form
            onSubmit={saveProfile}
            className="mt-5 grid gap-3 border-t border-slate-100 pt-5 sm:grid-cols-2"
          >
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                {copy.auth.nameLabel}
              </label>
              <input
                type="text"
                required
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="mt-1 h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-900 focus:border-[#0082FB] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                {copy.auth.ageLabel}
              </label>
              <input
                type="number"
                min={18}
                max={99}
                value={editAge}
                onChange={(e) => setEditAge(e.target.value)}
                className="mt-1 h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-900 focus:border-[#0082FB] focus:bg-white focus:outline-none tabular-nums"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700">
                Spoken Languages (Multiple Allowed)
              </label>
              <div className="mt-1.5 grid grid-cols-3 gap-1.5 sm:grid-cols-4">
                {APP_LANGUAGES.map((opt) => {
                  const selected = editLanguages.includes(opt.code);
                  return (
                    <button
                      key={opt.code}
                      type="button"
                      onClick={() => {
                        setEditLanguages((prev) => {
                          if (prev.includes(opt.code)) {
                            if (prev.length <= 1) return prev;
                            return prev.filter((c) => c !== opt.code);
                          }
                          return [...prev, opt.code];
                        });
                      }}
                      className={`min-h-[36px] rounded-xl px-2 py-1 text-[11px] font-bold cursor-pointer ${
                        selected
                          ? 'bg-gradient-to-r from-[#0082FB] to-[#A033FF] text-white'
                          : 'border border-slate-200 bg-slate-50 text-slate-700'
                      }`}
                    >
                      {opt.nativeLabel}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-end">
              <label className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer">
                <Camera className="h-4 w-4 text-[#0082FB]" aria-hidden="true" />
                <span>{copy.auth.uploadPhoto}</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => void handlePhotoUpload(e)}
                  className="sr-only"
                />
              </label>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700">
                Bio
              </label>
              <input
                type="text"
                value={editBio}
                onChange={(e) => setEditBio(e.target.value)}
                className="mt-1 h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-[#0082FB] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2 flex justify-end gap-2">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#0082FB] to-[#A033FF] px-5 text-xs font-bold text-white hover:opacity-95 cursor-pointer"
              >
                {copy.profile.saveProfile}
              </button>
            </div>
          </form>
        )}

        {/* Role-Specific Backend Stats Grid */}
        {isListener ? (
          <div
            data-testid="listener-profile-stats"
            className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4"
          >
            <div className="rounded-2xl border border-[#0082FB]/25 bg-[#0082FB]/5 p-3.5">
              <p className="text-[11px] font-semibold text-slate-500">
                Total Earnings
              </p>
              <p className="mt-1 text-xl font-black text-[#0082FB] tabular-nums">
                ₹{formatRs(myListenerApp?.totalEarningsRs ?? 0)}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
              <p className="text-[11px] font-semibold text-slate-500">
                Total Calls
              </p>
              <p className="mt-1 text-xl font-black text-slate-900 tabular-nums">
                {listenerStats.totalCalls}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
              <p className="text-[11px] font-semibold text-slate-500">
                Audio Calls
              </p>
              <p className="mt-1 text-xl font-black text-[#6D28D9] tabular-nums">
                {listenerStats.audioCalls}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
              <p className="text-[11px] font-semibold text-slate-500">
                Video Calls
              </p>
              <p className="mt-1 text-xl font-black text-[#A033FF] tabular-nums">
                {listenerStats.videoCalls}
              </p>
            </div>
          </div>
        ) : (
          <div
            data-testid="user-profile-stats"
            className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4"
          >
            <div className="rounded-2xl border border-[#0082FB]/25 bg-[#0082FB]/5 p-3.5">
              <p className="text-[11px] font-semibold text-slate-500">
                Wallet Balance
              </p>
              <p className="mt-1 text-xl font-black text-[#0082FB] tabular-nums">
                ₹{formatRs(currentUser.balanceRs)}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
              <p className="text-[11px] font-semibold text-slate-500">
                Total Calls Made
              </p>
              <p className="mt-1 text-xl font-black text-slate-900 tabular-nums">
                {userStats.totalCalls}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
              <p className="text-[11px] font-semibold text-slate-500">
                Audio Calls
              </p>
              <p className="mt-1 text-xl font-black text-[#6D28D9] tabular-nums">
                {userStats.audioCalls}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
              <p className="text-[11px] font-semibold text-slate-500">
                Video Calls
              </p>
              <p className="mt-1 text-xl font-black text-[#A033FF] tabular-nums">
                {userStats.videoCalls}
              </p>
            </div>
          </div>
        )}
      </section>

      {isListener && myListenerApp && (myListenerApp.status ?? 'active') !== 'active' && (
        <BlockedListenerBanner listener={myListenerApp} />
      )}

      {/* LISTENER VERIFY NOW (GREEN TICK BADGE) */}
      {isListener && myListenerApp && myListenerApp.approvalStatus === 'Approved' && (
        <section
          data-testid="listener-verify-card"
          className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-slate-200 bg-white p-5 shadow-xs"
        >
          <div className="flex items-center gap-3">
            <div
              className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                myListenerApp.verificationStatus === 'verified'
                  ? 'bg-emerald-50 text-emerald-600'
                  : 'bg-[#0082FB]/10 text-[#0082FB]'
              }`}
            >
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold text-slate-900">
                Verified Badge
              </h2>
              <p className="text-xs text-slate-500">
                {myListenerApp.verificationStatus === 'verified'
                  ? 'Your profile has the Verified Green Tick badge.'
                  : myListenerApp.verificationStatus === 'pending'
                    ? 'Selfie & masked ID submitted. Pending Admin approval.'
                    : myListenerApp.verificationStatus === 'rejected'
                      ? 'Verification rejected. Submit selfie & masked Aadhaar to re-apply.'
                      : 'Upload Selfie + Aadhaar to get a Verified Green Tick badge.'}
              </p>
            </div>
          </div>

          {myListenerApp.verificationStatus === 'verified' ? (
            <span className="inline-flex items-center gap-1 rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2 text-xs font-extrabold text-emerald-700">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
              <span>Verified</span>
            </span>
          ) : myListenerApp.verificationStatus === 'pending' ? (
            <span className="inline-flex items-center gap-1 rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2 text-xs font-extrabold text-amber-800">
              <Clock className="h-4 w-4 text-amber-600" aria-hidden="true" />
              <span>Pending Review</span>
            </span>
          ) : (
            <button
              type="button"
              data-testid="open-verify-now-btn"
              onClick={() => setVerifyModalOpen(true)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#0082FB] to-[#A033FF] px-4 text-xs font-extrabold text-white cursor-pointer"
            >
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              <span>Verify Now</span>
            </button>
          )}
        </section>
      )}

      {/* LISTENER MY RATES CARD — Always Visible & Editable in Listener Profile */}
      {isListener && (
        <section
          data-testid="listener-my-rates-card"
          className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#0082FB] to-[#A033FF] text-white">
                <IndianRupee className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-base font-extrabold text-slate-900">My Rates</h2>
                <p className="text-xs text-slate-500">
                  Set your own per-minute rates · Wallet charges callers at your rate
                </p>
              </div>
            </div>

            <button
              type="button"
              data-testid="edit-my-rates-btn"
              disabled={!myListenerApp}
              onClick={openRatesEditor}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#0082FB] to-[#A033FF] px-4 text-xs font-extrabold text-white shadow-xs hover:opacity-95 disabled:opacity-40 cursor-pointer"
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Edit My Rates</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl border border-[#0082FB]/25 bg-[#0082FB]/5 p-3.5">
              <p className="text-[11px] font-bold text-slate-600">
                Audio Rate (Min ₹{LISTENER_AUDIO_RATE_MIN} · Max ₹{LISTENER_AUDIO_RATE_MAX})
              </p>
              <p
                data-testid="profile-audio-rate-value"
                className="mt-1 text-xl font-black text-[#0082FB] tabular-nums"
              >
                ₹{formatRs(listenerRates.audioRatePerMin)}/min
              </p>
            </div>

            <div className="rounded-2xl border border-[#A033FF]/25 bg-[#A033FF]/5 p-3.5">
              <p className="text-[11px] font-bold text-slate-600">
                Video Rate (Min ₹{LISTENER_VIDEO_RATE_MIN} · Max ₹{LISTENER_VIDEO_RATE_MAX})
              </p>
              <p
                data-testid="profile-video-rate-value"
                className="mt-1 text-xl font-black text-[#A033FF] tabular-nums"
              >
                ₹{formatRs(listenerRates.videoRatePerMin)}/min
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Private OWNER ADMIN DASHBOARD Card — Visible ONLY for Riyas */}
      {isAdmin && (
        <section
          data-testid="profile-owner-admin-card"
          className="flex flex-col justify-between gap-4 rounded-3xl bg-gradient-to-br from-[#0F172A] via-[#1B124A] to-[#2B1055] p-6 text-white shadow-lg sm:flex-row sm:items-center"
        >
          <div className="flex items-start gap-3.5 sm:items-center">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/10 text-blue-300">
              <ShieldCheck className="h-6 w-6" aria-hidden="true" />
            </div>
            <div>
              <p className="text-[11px] font-extrabold uppercase tracking-widest text-blue-300">
                OWNER ADMIN DASHBOARD
              </p>
              <h3 className="text-base font-extrabold text-white">
                Manage Pending Listener Requests, Approved Listeners &amp; Platform Earnings
              </h3>
            </div>
          </div>

          <button
            type="button"
            data-testid="profile-owner-admin-btn"
            onClick={() => onOpenAdmin?.()}
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0082FB] to-[#A033FF] px-5 py-2.5 text-xs font-extrabold text-white whitespace-nowrap cursor-pointer"
          >
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            <span>OWNER ADMIN DASHBOARD</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </section>
      )}

      {/* LISTENER VERIFICATION STATUS CARD */}
      {!isAdmin && (isListener || myListenerApp) && (
        <section className="rounded-3xl border border-slate-200 bg-white p-5 space-y-3 shadow-xs">
          <h3 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
            <Headphones className="h-4 w-4 text-[#0082FB]" aria-hidden="true" />
            <span>{copy.profile.listenerStatusCard}</span>
          </h3>

          {!myListenerApp ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <p className="text-xs text-slate-600">
                Complete your 18+ Verification (Photo + Voice Sample + ID Proof) to receive Audio &amp; Video calls.
              </p>
              <button
                type="button"
                data-testid="profile-apply-listener-btn"
                onClick={onOpenBecomeListener}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-gradient-to-r from-[#0082FB] to-[#A033FF] px-4 text-xs font-bold text-white cursor-pointer"
              >
                {copy.nav.becomeListener}
              </button>
            </div>
          ) : myListenerApp.approvalStatus === 'Pending Approval' ? (
            <div
              data-testid="listener-pending-status"
              className="flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs font-bold text-amber-800"
            >
              <Clock className="h-5 w-5 shrink-0 text-amber-600" aria-hidden="true" />
              <span>{copy.profile.pendingApproval}</span>
            </div>
          ) : myListenerApp.approvalStatus === 'Rejected' ? (
            <div
              data-testid="listener-rejected-status"
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4"
            >
              <div className="flex items-start gap-2.5 text-xs font-bold text-rose-800">
                <ShieldAlert className="h-5 w-5 shrink-0 text-rose-600" aria-hidden="true" />
                <div>
                  <p>{copy.profile.rejectedBanner}</p>
                  {myListenerApp.rejectionReason && (
                    <p className="mt-0.5 font-normal text-rose-600">
                      {myListenerApp.rejectionReason}
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={onOpenBecomeListener}
                className="inline-flex min-h-[40px] items-center rounded-xl bg-rose-600 px-4 text-xs font-bold text-white hover:bg-rose-500 cursor-pointer"
              >
                {copy.profile.applyAgain}
              </button>
            </div>
          ) : (
            <div
              data-testid="listener-approved-status"
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#0082FB]/25 bg-[#0082FB]/5 p-4"
            >
              <div className="flex items-center gap-2 text-xs font-extrabold text-slate-900 sm:text-sm">
                <CheckCircle2 className="h-5 w-5 text-[#0082FB]" aria-hidden="true" />
                <span>{copy.profile.approvedGoLive}</span>
              </div>

              <button
                type="button"
                data-testid="toggle-go-live-btn"
                onClick={() =>
                  void updateAvailability({ isLive: !myListenerApp.isLive })
                }
                className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-xl px-4 text-xs font-extrabold cursor-pointer ${
                  myListenerApp.isLive
                    ? 'border border-[#0082FB]/35 bg-white text-[#0082FB] hover:bg-slate-50'
                    : 'bg-gradient-to-r from-[#0082FB] to-[#A033FF] text-white'
                }`}
              >
                <Power className="h-4 w-4" aria-hidden="true" />
                <span>
                  {myListenerApp.isLive
                    ? `${copy.profile.goOffline} (Active)`
                    : copy.profile.goLiveNow}
                </span>
              </button>
            </div>
          )}
        </section>
      )}

      {/* LISTENER ONLY: Recent Talkers (Chat / Block / Report) */}
      {isListener && myListenerApp && recentTalkers.length > 0 && (
        <section
          data-testid="listener-recent-talkers-section"
          className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 space-y-3 shadow-xs"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900">
              <MessageCircle className="h-4 w-4 text-[#0082FB]" aria-hidden="true" />
              <span>Recent Callers (Chat &amp; Safety)</span>
            </h2>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {recentTalkers.map((talker) => (
              <div
                key={talker.userId}
                className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3.5"
              >
                <div className="flex items-center gap-3 min-w-0">
                  {talker.photoUrl ? (
                    <img
                      src={talker.photoUrl}
                      alt={talker.name}
                      className="h-10 w-10 rounded-xl object-cover"
                    />
                  ) : (
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#0082FB] to-[#A033FF] text-xs font-black text-white">
                      {talker.name.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <p className="truncate text-sm font-extrabold text-slate-900">
                    {talker.name}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {onOpenChat && (
                    <button
                      type="button"
                      onClick={() => onOpenChat(myListenerApp, talker.userId)}
                      aria-label={`Chat with ${talker.name}`}
                      className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#0082FB] px-2.5 text-[11px] font-bold text-white cursor-pointer"
                    >
                      <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Chat</span>
                    </button>
                  )}
                  {onOpenReport && (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenReport(talker.userId, talker.name, 'profile')
                      }
                      aria-label={`Report ${talker.name}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-amber-200 bg-amber-50 text-amber-700 cursor-pointer"
                    >
                      <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                  {onBlockPeer && (
                    <button
                      type="button"
                      onClick={() =>
                        setBlockConfirmTarget({
                          userId: talker.userId,
                          name: talker.name,
                        })
                      }
                      aria-label={`Block ${talker.name}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-rose-200 bg-rose-50 text-rose-700 cursor-pointer"
                    >
                      <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* USER PROFILE ONLY: Favourite Listeners Section */}
      {!isListener && (
        <section
          data-testid="user-favourite-listeners-section"
          className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 space-y-3 shadow-xs"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900">
              <Heart className="h-4 w-4 text-[#A033FF] fill-[#A033FF]" aria-hidden="true" />
              <span>Favourite Listeners</span>
            </h2>
            <span className="text-xs font-bold text-[#0082FB] tabular-nums">
              {favouriteListeners.length} Saved
            </span>
          </div>

          {favouriteListeners.length === 0 ? (
            <p
              data-testid="empty-favourites-state"
              className="rounded-2xl border border-slate-100 bg-slate-50 p-5 text-center text-xs font-semibold text-slate-500"
            >
              {copy.profile.noFavouritesYet}
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {favouriteListeners.map((listener) => {
                const rates = resolveListenerRates(listener);
                const avail = resolveListenerAvailability(listener);
                const liveNow =
                  listener.isLive &&
                  isOnlineUser(listener.userId) &&
                  (listener.status ?? 'active') === 'active';
                return (
                  <div
                    key={listener.id}
                    data-testid={`fav-listener-${listener.id}`}
                    className="flex flex-col gap-2.5 rounded-2xl border border-slate-200 bg-slate-50 p-3.5"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="relative shrink-0">
                          {listener.profilePhotoUrl ? (
                            <img
                              src={listener.profilePhotoUrl}
                              alt={listener.fullName}
                              loading="lazy"
                              decoding="async"
                              className="h-11 w-11 rounded-xl object-cover"
                            />
                          ) : (
                            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-[#0082FB] to-[#A033FF] text-xs font-black text-white">
                              {listener.fullName.slice(0, 2).toUpperCase()}
                            </div>
                          )}
                          <span
                            className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-white ${
                              liveNow ? 'bg-emerald-500' : 'bg-slate-400'
                            }`}
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1">
                            <p className="truncate text-sm font-extrabold text-slate-900">
                              {listener.fullName}
                            </p>
                            {listener.verificationStatus === 'verified' && (
                              <CheckCircle2
                                className="h-3.5 w-3.5 shrink-0 text-emerald-600"
                                aria-label="Verified"
                              />
                            )}
                          </div>
                          <p className="text-[11px] font-semibold text-[#6D28D9] tabular-nums">
                            ₹{formatRs(rates.audioRatePerMin)}/m Audio · ₹
                            {formatRs(rates.videoRatePerMin)}/m Video
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {avail.audioAvailable && liveNow && (
                          <button
                            type="button"
                            onClick={() => onStartCall(listener, 'audio')}
                            aria-label={`Audio call ${listener.fullName}`}
                            className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-r from-[#0082FB] to-[#A033FF] text-white cursor-pointer"
                          >
                            <Headphones className="h-4 w-4" aria-hidden="true" />
                          </button>
                        )}
                        {avail.videoAvailable && liveNow && (
                          <button
                            type="button"
                            onClick={() => onStartCall(listener, 'video')}
                            aria-label={`Video call ${listener.fullName}`}
                            className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-r from-[#6D28D9] to-[#A033FF] text-white cursor-pointer"
                          >
                            <Video className="h-4 w-4" aria-hidden="true" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onToggleFollow(listener.id)}
                          aria-label={`Remove ${listener.fullName} from favourites`}
                          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#A033FF]/30 bg-[#A033FF]/10 text-[#A033FF] cursor-pointer"
                        >
                          <Heart className="h-4 w-4 fill-[#A033FF]" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200/70 pt-2">
                      {onOpenChat && (
                        <button
                          type="button"
                          data-testid={`profile-fav-chat-btn-${listener.id}`}
                          onClick={() => onOpenChat(listener)}
                          className="inline-flex min-h-[30px] items-center gap-1 rounded-lg bg-[#0082FB] px-2.5 text-[11px] font-bold text-white cursor-pointer"
                        >
                          <MessageCircle className="h-3 w-3" aria-hidden="true" />
                          <span>Chat</span>
                        </button>
                      )}
                      {onOpenReport && (
                        <button
                          type="button"
                          onClick={() =>
                            onOpenReport(listener.userId, listener.fullName, 'profile')
                          }
                          className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 text-[11px] font-bold text-amber-800 cursor-pointer"
                        >
                          <Flag className="h-3 w-3" aria-hidden="true" />
                          <span>Report</span>
                        </button>
                      )}
                      {onBlockPeer && (
                        <button
                          type="button"
                          onClick={() =>
                            setBlockConfirmTarget({
                              userId: listener.userId,
                              name: listener.fullName,
                            })
                          }
                          className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 text-[11px] font-bold text-rose-700 cursor-pointer"
                        >
                          <Ban className="h-3 w-3" aria-hidden="true" />
                          <span>Block</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* USER PROFILE: Quick Chat & Safety Directory */}
      {!isListener && unblockedApprovedListeners.length > 0 && (
        <section
          data-testid="user-profile-listeners-chat-section"
          className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 space-y-3 shadow-xs"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900">
              <MessageCircle className="h-4 w-4 text-[#0082FB]" aria-hidden="true" />
              <span>Listeners · Chat &amp; Safety</span>
            </h2>
            <span className="text-[11px] font-bold text-slate-500">
              3 Free Msgs · ₹1.50/msg
            </span>
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2">
            {unblockedApprovedListeners.slice(0, 6).map((listener) => (
              <div
                key={listener.id}
                data-testid={`profile-listener-row-${listener.id}`}
                className="flex items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-3"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <img
                    src={listener.profilePhotoUrl}
                    alt={listener.fullName}
                    className="h-10 w-10 shrink-0 rounded-xl object-cover"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1">
                      <p className="truncate text-xs font-extrabold text-slate-900">
                        {listener.fullName}
                      </p>
                      {listener.verificationStatus === 'verified' && (
                        <CheckCircle2
                          className="h-3.5 w-3.5 shrink-0 text-emerald-600"
                          aria-label="Verified"
                        />
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500">
                      ★ {(listener.avgRating ?? listener.rating ?? 5).toFixed(1)} · {listener.topic}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {onOpenChat && (
                    <button
                      type="button"
                      data-testid={`profile-chat-btn-${listener.id}`}
                      onClick={() => onOpenChat(listener)}
                      className="inline-flex h-8 items-center gap-1 rounded-lg bg-gradient-to-r from-[#0082FB] to-[#A033FF] px-2.5 text-[11px] font-bold text-white cursor-pointer"
                    >
                      <MessageCircle className="h-3 w-3" aria-hidden="true" />
                      <span>Chat</span>
                    </button>
                  )}
                  {onOpenReport && (
                    <button
                      type="button"
                      data-testid={`profile-report-btn-${listener.id}`}
                      onClick={() =>
                        onOpenReport(listener.userId, listener.fullName, 'profile')
                      }
                      aria-label={`Report ${listener.fullName}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-amber-200 bg-amber-50 text-amber-800 cursor-pointer"
                    >
                      <Flag className="h-3 w-3" aria-hidden="true" />
                    </button>
                  )}
                  {onBlockPeer && (
                    <button
                      type="button"
                      data-testid={`profile-block-btn-${listener.id}`}
                      onClick={() =>
                        setBlockConfirmTarget({
                          userId: listener.userId,
                          name: listener.fullName,
                        })
                      }
                      aria-label={`Block ${listener.fullName}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-rose-200 bg-rose-50 text-rose-700 cursor-pointer"
                    >
                      <Ban className="h-3 w-3" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* SETTINGS LIST */}
      <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xs">
        {settingsRows.map((row, idx) => {
          const Icon = row.Icon;
          return (
            <button
              key={row.id}
              type="button"
              data-testid={
                row.id === 'logout' ? 'logout-btn' : `profile-row-${row.id}`
              }
              onClick={row.onClick}
              className={`flex min-h-[62px] w-full items-center justify-between gap-3 px-5 py-3.5 text-left transition-colors cursor-pointer ${
                idx < settingsRows.length - 1
                  ? 'border-b border-slate-100'
                  : ''
              } ${
                row.danger
                  ? 'hover:bg-rose-50 text-rose-600'
                  : 'hover:bg-slate-50 text-slate-900'
              }`}
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                    row.danger
                      ? 'bg-rose-50 text-rose-600'
                      : 'bg-[#0082FB]/10 text-[#0082FB]'
                  }`}
                >
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-extrabold">{row.label}</p>
                  <p className="truncate text-xs text-slate-500">{row.sub}</p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
            </button>
          );
        })}
      </section>

      {/* Interactive Settings Modal Sheets */}
      {activeSheet && (
        <div
          data-testid={`profile-sheet-${activeSheet}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md max-h-[85vh] overflow-y-auto rounded-3xl border border-slate-200 bg-white p-6 text-slate-900 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-extrabold text-slate-900">
                {activeSheet === 'rates'
                  ? 'My Rates'
                  : activeSheet === 'availability'
                    ? 'Availability Settings'
                    : activeSheet === 'payment'
                      ? 'Payment Settings'
                      : activeSheet === 'favourites'
                        ? 'Favourite Listeners'
                        : activeSheet === 'notifications'
                          ? 'Notifications'
                          : activeSheet === 'help'
                            ? 'Help & Support'
                            : 'Settings'}
              </h3>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setActiveSheet(null)}
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-500 hover:bg-slate-200 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {activeSheet === 'rates' && isListener && (
              <form noValidate onSubmit={saveMyRates} className="space-y-4">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="my-rates-audio-input"
                      className="block text-xs font-bold text-slate-700"
                    >
                      Audio Call Rate (₹ per minute)
                    </label>
                    <span className="text-[11px] font-bold text-[#0082FB]">
                      Min ₹{LISTENER_AUDIO_RATE_MIN} · Max ₹{LISTENER_AUDIO_RATE_MAX}
                    </span>
                  </div>
                  <input
                    id="my-rates-audio-input"
                    data-testid="my-rates-audio-input"
                    type="number"
                    min={LISTENER_AUDIO_RATE_MIN}
                    max={LISTENER_AUDIO_RATE_MAX}
                    step="1"
                    required
                    value={audioRateInput}
                    onChange={(e) => {
                      setAudioRateInput(e.target.value);
                      setRatesError(null);
                      setRatesMsg(null);
                    }}
                    className="mt-1 h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm font-bold text-slate-900 tabular-nums focus:border-[#0082FB] focus:bg-white focus:outline-none"
                  />
                  <p className="mt-1 text-[11px] text-slate-500">
                    Default Audio rate: ₹{LISTENER_AUDIO_RATE_MIN}/min
                  </p>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="my-rates-video-input"
                      className="block text-xs font-bold text-slate-700"
                    >
                      Video Call Rate (₹ per minute)
                    </label>
                    <span className="text-[11px] font-bold text-[#A033FF]">
                      Min ₹{LISTENER_VIDEO_RATE_MIN} · Max ₹{LISTENER_VIDEO_RATE_MAX}
                    </span>
                  </div>
                  <input
                    id="my-rates-video-input"
                    data-testid="my-rates-video-input"
                    type="number"
                    min={LISTENER_VIDEO_RATE_MIN}
                    max={LISTENER_VIDEO_RATE_MAX}
                    step="1"
                    required
                    value={videoRateInput}
                    onChange={(e) => {
                      setVideoRateInput(e.target.value);
                      setRatesError(null);
                      setRatesMsg(null);
                    }}
                    className="mt-1 h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm font-bold text-slate-900 tabular-nums focus:border-[#A033FF] focus:bg-white focus:outline-none"
                  />
                  <p className="mt-1 text-[11px] text-slate-500">
                    Default Video rate: ₹{LISTENER_VIDEO_RATE_MIN}/min
                  </p>
                </div>

                {ratesError && (
                  <p
                    data-testid="my-rates-error"
                    role="alert"
                    className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-600"
                  >
                    {ratesError}
                  </p>
                )}

                {ratesMsg && (
                  <p
                    data-testid="my-rates-success"
                    className="rounded-xl border border-[#0082FB]/25 bg-[#0082FB]/10 px-3 py-2 text-xs font-bold text-[#0082FB]"
                  >
                    {ratesMsg}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={savingRates}
                  data-testid="save-my-rates-btn"
                  className="inline-flex min-h-[46px] w-full items-center justify-center rounded-xl bg-gradient-to-r from-[#0082FB] to-[#A033FF] text-sm font-extrabold text-white hover:opacity-95 disabled:opacity-50 cursor-pointer"
                >
                  {savingRates ? 'Saving...' : 'Save My Rates'}
                </button>
              </form>
            )}

            {activeSheet === 'availability' && isListener && (
              <div className="space-y-3">
                {canListenerGoLive(myListenerApp, currentUser) ? (
                  <>
                    <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-slate-50 p-4">
                      <div>
                        <p className="text-sm font-extrabold text-slate-900">
                          Audio Calls
                        </p>
                        <p className="text-xs text-slate-500">
                          Allow callers to place 1-to-1 audio calls
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          void updateAvailability({
                            audioAvailable: !listenerAvail.audioAvailable,
                          })
                        }
                        className={`min-h-[38px] rounded-xl px-4 text-xs font-extrabold cursor-pointer ${
                          listenerAvail.audioAvailable
                            ? 'bg-[#0082FB] text-white'
                            : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {listenerAvail.audioAvailable ? 'ON' : 'OFF'}
                      </button>
                    </div>

                    <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-slate-50 p-4">
                      <div>
                        <p className="text-sm font-extrabold text-slate-900">
                          Video Calls
                        </p>
                        <p className="text-xs text-slate-500">
                          Allow callers to place 1-to-1 video calls
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          void updateAvailability({
                            videoAvailable: !listenerAvail.videoAvailable,
                          })
                        }
                        className={`min-h-[38px] rounded-xl px-4 text-xs font-extrabold cursor-pointer ${
                          listenerAvail.videoAvailable
                            ? 'bg-[#A033FF] text-white'
                            : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {listenerAvail.videoAvailable ? 'ON' : 'OFF'}
                      </button>
                    </div>
                  </>
                ) : (
                  <p className="text-xs text-slate-600">
                    Your listener application must be Approved before changing Audio/Video availability.
                  </p>
                )}
              </div>
            )}

            {activeSheet === 'payment' && isListener && (
              <form onSubmit={saveUpiSettings} className="space-y-4">
                <p className="text-xs text-slate-500">
                  Withdrawals are processed instantly to your saved UPI ID without waiting for approval.
                </p>
                <input
                  type="text"
                  value={upiInput}
                  onChange={(e) => setUpiInput(e.target.value)}
                  placeholder="name@okhdfcbank"
                  className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm font-semibold text-slate-900"
                />
                {upiMsg && (
                  <p className="text-xs font-bold text-[#0082FB]">{upiMsg}</p>
                )}
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="submit"
                    className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-gradient-to-r from-[#0082FB] to-[#A033FF] px-4 text-xs font-extrabold text-white cursor-pointer"
                  >
                    Save UPI ID
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveSheet(null);
                      onOpenWallet();
                    }}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-slate-200 bg-slate-50 px-4 text-xs font-extrabold text-slate-700 cursor-pointer"
                  >
                    Go to Wallet
                  </button>
                </div>
              </form>
            )}

            {activeSheet === 'favourites' && (
              <div className="space-y-2.5 max-h-72 overflow-y-auto">
                {favouriteListeners.length === 0 ? (
                  <p className="py-6 text-center text-xs font-semibold text-slate-500">
                    {copy.profile.noFavouritesYet}
                  </p>
                ) : (
                  favouriteListeners.map((l) => (
                    <div
                      key={l.id}
                      className="flex items-center justify-between rounded-2xl border border-slate-200 bg-slate-50 p-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={l.profilePhotoUrl}
                          alt={l.fullName}
                          loading="lazy"
                          decoding="async"
                          className="h-10 w-10 rounded-xl object-cover"
                        />
                        <p className="truncate text-sm font-bold text-slate-900">
                          {l.fullName}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onToggleFollow(l.id)}
                        className="rounded-lg border border-[#A033FF]/30 bg-[#A033FF]/10 px-3 py-1.5 text-xs font-bold text-[#A033FF] cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  ))
                )}
              </div>
            )}

            {activeSheet === 'notifications' && (
              <div className="space-y-3 max-h-80 overflow-y-auto">
                {currentUser.notifications.length === 0 ? (
                  <p className="py-6 text-center text-xs font-semibold text-slate-500">
                    No notifications right now.
                  </p>
                ) : (
                  <>
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => void markNotificationsRead()}
                        className="text-xs font-bold text-[#0082FB] hover:underline cursor-pointer"
                      >
                        Mark all read
                      </button>
                    </div>
                    {currentUser.notifications.map((n) => (
                      <div
                        key={n.id}
                        className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs"
                      >
                        <p className="font-bold text-slate-900">{n.title}</p>
                        <p className="mt-0.5 text-slate-600">
                          {normalizeNotificationMessage(n.message)}
                        </p>
                      </div>
                    ))}
                  </>
                )}
              </div>
            )}

            {activeSheet === 'help' && (
              <div
                data-testid="help-faq-content"
                className="max-h-[70vh] space-y-3.5 overflow-y-auto text-xs leading-relaxed text-slate-600"
              >
                <div className="space-y-2">
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
                    <p className="font-extrabold text-slate-900">How to Call?</p>
                    <p className="mt-0.5">Add money &gt; Select &gt; Call</p>
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
                    <p className="font-extrabold text-slate-900">How to Recharge?</p>
                    <p className="mt-0.5">Rs.30 = 10 Mins</p>
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
                    <p className="font-extrabold text-slate-900">How to Earn?</p>
                    <p className="mt-0.5">
                      {listenerPct}% / {adminPct}%, Min withdraw Rs.50 UPI
                    </p>
                  </div>
                </div>

                <div className="rounded-2xl border border-[#0082FB]/25 bg-[#0082FB]/5 p-3.5 space-y-1.5">
                  <p className="font-extrabold text-slate-900">Customer Support</p>
                  <p className="font-semibold text-[#0082FB]">{SUPPORT_EMAIL}</p>
                  <p>Chennai · 10AM - 8PM Mon-Sun · Reply in 24h</p>
                  <p className="text-[11px] text-slate-600">
                    Include Cashfree Order / Payment ID for payment issues.
                  </p>
                  <a
                    data-testid="help-contact-support-link"
                    href={`mailto:${SUPPORT_EMAIL}?subject=LIKE%20App%20Support`}
                    className="mt-2 inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0082FB] to-[#A033FF] px-4 text-xs font-extrabold text-white hover:opacity-95"
                  >
                    <Mail className="h-4 w-4" aria-hidden="true" />
                    <span>Contact Support</span>
                  </a>
                </div>

                {onOpenPrivacyPolicy && (
                  <button
                    type="button"
                    data-testid="help-privacy-policy-link"
                    onClick={onOpenPrivacyPolicy}
                    className="flex min-h-[46px] w-full items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-left text-xs font-extrabold text-slate-900 hover:bg-slate-50 cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5">
                      <ShieldCheck className="h-4 w-4 text-[#0082FB]" aria-hidden="true" />
                      <span>{copy.profile.privacyPolicy}</span>
                    </span>
                    <ChevronRight className="h-4 w-4 text-slate-400" aria-hidden="true" />
                  </button>
                )}

                {onOpenTerms && (
                  <button
                    type="button"
                    data-testid="help-terms-link"
                    onClick={onOpenTerms}
                    className="flex min-h-[46px] w-full items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-left text-xs font-extrabold text-slate-900 hover:bg-slate-50 cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5">
                      <FileText className="h-4 w-4 text-[#6D28D9]" aria-hidden="true" />
                      <span>{copy.profile.termsConditions}</span>
                    </span>
                    <ChevronRight className="h-4 w-4 text-slate-400" aria-hidden="true" />
                  </button>
                )}
              </div>
            )}

            {activeSheet === 'settings' && (
              <div
                data-testid="settings-sheet-content"
                className="max-h-[72vh] space-y-4 overflow-y-auto pr-1"
              >
                <div>
                  <p className="text-xs font-bold text-slate-700">App Language (12 Languages)</p>
                  <div className="mt-2 grid grid-cols-3 gap-1.5">
                    {APP_LANGUAGES.map((opt) => {
                      const active = language === opt.code;
                      return (
                        <button
                          key={opt.code}
                          type="button"
                          data-testid={`settings-lang-${opt.code}`}
                          onClick={() => onLanguageChange(opt.code)}
                          className={`min-h-[42px] rounded-xl px-2 py-1 text-center text-[11px] font-bold cursor-pointer ${
                            active
                              ? 'bg-gradient-to-r from-[#0082FB] to-[#A033FF] text-white'
                              : 'border border-slate-200 bg-slate-50 text-slate-700 hover:border-[#0082FB]/40'
                          }`}
                        >
                          <span className="block leading-tight">{opt.nativeLabel}</span>
                          <span
                            className={`block text-[9px] leading-tight ${
                              active ? 'text-white/85' : 'text-slate-500'
                            }`}
                          >
                            {opt.englishName}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Feature 11: Notification ON / OFF Toggle */}
                <div
                  data-testid="settings-notifications-row"
                  className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3.5"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-extrabold text-slate-900">
                      Notifications
                    </p>
                    <p
                      data-testid="settings-notifications-subtitle"
                      className="mt-0.5 text-[11px] leading-snug text-slate-500"
                    >
                      <span className="block">Chat, Call, Wallet &amp; Promo alerts</span>
                      <span className="block">(80% ting)</span>
                    </p>
                  </div>
                  <button
                    type="button"
                    data-testid="settings-notifications-toggle"
                    onClick={() => void toggleNotificationsEnabled()}
                    className={`min-h-[36px] shrink-0 rounded-xl px-4 text-xs font-extrabold cursor-pointer ${
                      currentUser.notificationsEnabled !== false
                        ? 'bg-[#0082FB] text-white'
                        : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {currentUser.notificationsEnabled !== false ? 'ON' : 'OFF'}
                  </button>
                </div>

                {/* Call Ringtone ON / OFF Toggle */}
                <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-extrabold text-slate-900">
                      Call Ringtone
                    </p>
                    <p className="mt-0.5 text-[11px] leading-snug text-slate-500">
                      Loud 100% ringtone + vibrate for incoming calls
                    </p>
                  </div>
                  <button
                    type="button"
                    data-testid="settings-ringtone-toggle"
                    onClick={() => void toggleRingtoneEnabled()}
                    className={`min-h-[36px] shrink-0 rounded-xl px-4 text-xs font-extrabold cursor-pointer ${
                      ringtoneEnabled
                        ? 'bg-[#A033FF] text-white'
                        : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {ringtoneEnabled ? 'ON' : 'OFF'}
                  </button>
                </div>

                {/* Feature 4: Blocked List with Unblock */}
                <div
                  data-testid="settings-blocked-list"
                  className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 space-y-2"
                >
                  <p className="text-xs font-extrabold text-slate-900">
                    Blocked List ({(currentUser.blockedUserIds || []).length})
                  </p>
                  {(currentUser.blockedUserIds || []).length === 0 ? (
                    <p className="text-[11px] text-slate-500">No blocked users.</p>
                  ) : (
                    <div className="space-y-1.5">
                      {(currentUser.blockedUserIds || []).map((blockedId) => {
                        const blockedLst = listeners.find(
                          (l) => l.userId === blockedId || l.id === blockedId,
                        );
                        const blockedUsr = users.find((u) => u.id === blockedId);
                        const displayName =
                          blockedLst?.fullName || blockedUsr?.name || blockedId;
                        return (
                          <div
                            key={blockedId}
                            className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                          >
                            <span className="truncate font-bold text-slate-900">
                              {displayName}
                            </span>
                            <button
                              type="button"
                              data-testid={`unblock-peer-btn-${blockedId}`}
                              onClick={() => void unblockPeer(blockedId)}
                              className="rounded-lg bg-[#0082FB]/10 px-2.5 py-1 text-[11px] font-extrabold text-[#0082FB] cursor-pointer"
                            >
                              Unblock
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Feature 13: Privacy Policy, Terms & Delete Account */}
                <div className="space-y-2.5 border-t border-slate-100 pt-3 text-xs">
                  <div
                    data-testid="settings-privacy-box"
                    className="rounded-2xl border border-slate-200 bg-slate-50 p-3"
                  >
                    {onOpenPrivacyPolicy ? (
                      <button
                        type="button"
                        data-testid="settings-privacy-policy-btn"
                        onClick={onOpenPrivacyPolicy}
                        className="flex min-h-[40px] w-full items-center justify-between gap-2 text-left cursor-pointer"
                      >
                        <div>
                          <p className="font-extrabold text-slate-900">
                            {copy.profile.privacyPolicy}
                          </p>
                          <p className="mt-0.5 text-[11px] text-slate-600">
                            LIKE - Talk &amp; Feel Better · {copy.profile.privacyPolicySub}
                          </p>
                        </div>
                        <ChevronRight className="h-4 w-4 shrink-0 text-[#0082FB]" aria-hidden="true" />
                      </button>
                    ) : (
                      <>
                        <p className="font-extrabold text-slate-900">Privacy</p>
                        <p className="mt-0.5 text-[11px] text-slate-600">
                          LIKE — Talk &amp; Feel Better · Updated 20 Nov 2026. Phone numbers are never shared, and ID numbers stay masked.
                        </p>
                      </>
                    )}
                  </div>

                  <div
                    data-testid="settings-terms-box"
                    className="rounded-2xl border border-slate-200 bg-slate-50 p-3"
                  >
                    {onOpenTerms ? (
                      <button
                        type="button"
                        data-testid="settings-terms-btn"
                        onClick={onOpenTerms}
                        className="flex min-h-[40px] w-full items-center justify-between gap-2 text-left cursor-pointer"
                      >
                        <div>
                          <p className="font-extrabold text-slate-900">
                            {copy.profile.termsConditions}
                          </p>
                          <p className="mt-0.5 text-[11px] text-slate-600">
                            LIKE - Talk &amp; Feel Better · {copy.profile.termsConditionsSub}
                          </p>
                        </div>
                        <ChevronRight className="h-4 w-4 shrink-0 text-[#6D28D9]" aria-hidden="true" />
                      </button>
                    ) : (
                      <>
                        <p className="font-extrabold text-slate-900">Terms</p>
                        <p className="mt-0.5 text-[11px] text-slate-600">
                          18+ only · Respectful conduct required · Wallet balance is non-refundable except failed payment.
                        </p>
                      </>
                    )}
                  </div>

                  {!isAdmin && onDeleteAccount && (
                    <button
                      type="button"
                      data-testid="delete-account-btn"
                      onClick={() => setDeleteConfirmOpen(true)}
                      className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 text-xs font-extrabold text-rose-700 hover:bg-rose-100 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                      <span>Delete Account</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setActiveSheet(null);
                      onLogout();
                    }}
                    className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white text-xs font-extrabold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <LogOut className="h-4 w-4" aria-hidden="true" />
                    <span>Logout</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {myListenerApp && (
        <VerifyNowModal
          open={verifyModalOpen}
          listener={myListenerApp}
          onClose={() => setVerifyModalOpen(false)}
          onSubmitted={(nextState) => onStateSynced?.(nextState)}
        />
      )}

      {blockConfirmTarget && onBlockPeer && (
        <div
          data-testid="profile-block-confirm-modal"
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/65 p-4"
        >
          <div className="w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-5 text-center shadow-2xl space-y-4">
            <h3 className="text-base font-black text-slate-900">
              Block {blockConfirmTarget.name}?
            </h3>
            <p className="text-xs text-slate-600">
              You will stop receiving calls or chat messages from {blockConfirmTarget.name}. No notification will be sent.
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setBlockConfirmTarget(null)}
                className="min-h-[42px] rounded-xl border border-slate-200 bg-slate-50 text-xs font-extrabold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                data-testid="profile-confirm-block-btn"
                onClick={async () => {
                  const target = blockConfirmTarget;
                  setBlockConfirmTarget(null);
                  await onBlockPeer(target.userId, target.name);
                }}
                className="min-h-[42px] rounded-xl bg-rose-600 text-xs font-extrabold text-white cursor-pointer"
              >
                Block
              </button>
            </div>
          </div>
        </div>
      )}

      {deleteConfirmOpen && onDeleteAccount && (
        <div
          data-testid="delete-account-confirm-modal"
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/70 p-4"
        >
          <div className="w-full max-w-sm rounded-3xl border border-rose-200 bg-white p-6 text-center shadow-2xl space-y-4">
            <h3 className="text-base font-black text-slate-900">Delete Account?</h3>
            <p className="text-xs font-semibold text-slate-600">
              Are you sure? Wallet + data deleted
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                data-testid="cancel-delete-account-btn"
                onClick={() => setDeleteConfirmOpen(false)}
                className="min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 text-xs font-extrabold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                data-testid="confirm-delete-account-btn"
                disabled={deletingAccount}
                onClick={async () => {
                  setDeletingAccount(true);
                  try {
                    await onDeleteAccount();
                    setDeleteConfirmOpen(false);
                    setActiveSheet(null);
                  } finally {
                    setDeletingAccount(false);
                  }
                }}
                className="min-h-[44px] rounded-xl bg-rose-600 text-xs font-extrabold text-white hover:bg-rose-500 disabled:opacity-50 cursor-pointer"
              >
                {deletingAccount ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
