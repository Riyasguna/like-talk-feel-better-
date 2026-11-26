import { useState } from 'react';
import {
  ArrowRight,
  Clock,
  Globe,
  Headphones,
  Phone,
  Plus,
  Power,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Video,
  Wallet as WalletIcon,
} from 'lucide-react';
import type { LikeAppCopy } from '../i18n/likeAppCopy';
import { FREE_CALL_SECONDS_ALLOWANCE } from '../utils/chatAndSafety';
import {
  APP_LANGUAGES,
  canListenerGoLive,
  computeTodayEarningsRs,
  formatDurationMMSS,
  formatRs,
  getLanguageOption,
  getUniqueOnlineListeners,
  normalizeLanguagesArray,
  resolveListenerAvailability,
  resolveListenerRates,
  summarizeCallStats,
  type CallHistoryEntry,
  type CallType,
  type ChatEarningRecord,
  type LanguageCode,
  type LikeUser,
  type ListenerApplication,
} from '../utils/likeAppCore';
import { preloadCallAudioOnUserGesture } from '../utils/soundSystem';
import type { SheetUserProfile } from '../utils/googleSheetSync';
import { BlockedListenerBanner } from './BlockedListenerBanner';
import { ListenerCard } from './ListenerCard';
import { SheetUserCardsSection } from './SheetUserCardsSection';

interface HomeProps {
  copy: LikeAppCopy;
  language: LanguageCode;
  currentUser: LikeUser | null;
  users?: LikeUser[];
  listeners: ListenerApplication[];
  myListenerApp?: ListenerApplication | null;
  callHistory?: CallHistoryEntry[];
  chatEarnings?: ChatEarningRecord[];
  onStartCall: (listener: ListenerApplication, callType: CallType) => void;
  onOpenChat?: (listener: ListenerApplication) => void;
  onToggleFollow: (listenerId: string) => void;
  onOpenBecomeListener: () => void;
  onOpenWallet: () => void;
  onOpenAuth: () => void;
  onOpenAdmin?: () => void;
  sheetUsers?: SheetUserProfile[];
  sheetLoading?: boolean;
  sheetError?: string | null;
  onRefreshSheetUsers?: () => void;
}

export function Home({
  copy,
  language,
  currentUser,
  users = [],
  listeners,
  myListenerApp = null,
  callHistory = [],
  chatEarnings = [],
  onStartCall,
  onOpenChat,
  onToggleFollow,
  onOpenBecomeListener,
  onOpenWallet,
  onOpenAuth,
  onOpenAdmin,
  sheetUsers = [],
  sheetLoading = false,
  sheetError = null,
  onRefreshSheetUsers,
}: HomeProps) {
  const [updatingSwitch, setUpdatingSwitch] = useState(false);

  const isOwnerAdmin = currentUser?.role === 'admin';
  const isListenerUser = currentUser?.role === 'listener';
  const onlineListeners = getUniqueOnlineListeners(
    listeners,
    users,
    currentUser?.id,
    Date.now(),
    language,
  );

  const approvedCount = listeners.filter(
    (l) => l.approvalStatus === 'Approved',
  ).length;
  const pendingCount = listeners.filter(
    (l) => l.approvalStatus === 'Pending Approval',
  ).length;

  const toggleHostLanguage = async (langCode: LanguageCode) => {
    if (!myListenerApp || updatingSwitch) return;
    const current = normalizeLanguagesArray(
      myListenerApp.languages,
      myListenerApp.language,
    );
    const exists = current.includes(langCode);
    const next = exists
      ? current.length > 1
        ? current.filter((c) => c !== langCode)
        : current
      : [...current, langCode];
    if (next.length === current.length && exists) return;
    setUpdatingSwitch(true);
    try {
      await fetch('/api/listeners/languages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          listenerId: myListenerApp.id,
          languages: next,
        }),
      });
    } finally {
      setUpdatingSwitch(false);
    }
  };

  const updateListenerAvailability = async (patch: {
    audioAvailable?: boolean;
    videoAvailable?: boolean;
    isLive?: boolean;
  }) => {
    if (!myListenerApp || updatingSwitch) return;
    // Unlock AudioContext & preload LOUD 100% ringtone during user gesture
    preloadCallAudioOnUserGesture();
    setUpdatingSwitch(true);
    try {
      await fetch('/api/listeners/availability', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          listenerId: myListenerApp.id,
          ...patch,
        }),
      });
    } finally {
      setUpdatingSwitch(false);
    }
  };

  // ============================================================================
  // LISTENER DASHBOARD VIEW ("Listener Status" + Audio/Video Cards + Stats + Go Online)
  // ============================================================================
  if (isListenerUser) {
    const canGoLive = canListenerGoLive(myListenerApp, currentUser);
    const availability = resolveListenerAvailability(myListenerApp);
    const rates = resolveListenerRates(myListenerApp);
    const myListenerCalls = myListenerApp
      ? callHistory.filter((h) => h.listenerId === myListenerApp.id)
      : [];
    const todayEarningsRs = myListenerApp
      ? computeTodayEarningsRs(callHistory, myListenerApp.id, Date.now(), chatEarnings)
      : 0;
    const callStats = myListenerApp
      ? summarizeCallStats(callHistory, (h) => h.listenerId === myListenerApp.id)
      : { totalCalls: 0, audioCalls: 0, videoCalls: 0 };

    const isAdminBlocked =
      Boolean(myListenerApp) && (myListenerApp?.status ?? 'active') !== 'active';

    return (
      <div data-testid="listener-home-dashboard" className="space-y-5">
        {myListenerApp && isAdminBlocked && (
          <BlockedListenerBanner listener={myListenerApp} />
        )}
        {/* Dark Blue-Purple Wallet Summary Card for Listener */}
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-gradient-to-br from-[#0F172A] via-[#1B124A] to-[#2B1055] p-5 text-white shadow-lg sm:p-6">
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/10 text-white">
              <WalletIcon className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xs font-semibold text-blue-200">
                {copy.wallet.availableBalance}
              </p>
              <p className="text-2xl font-black text-white tabular-nums">
                ₹{formatRs(myListenerApp?.availableEarningsRs ?? 0)}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenWallet}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#0082FB] to-[#A033FF] px-4 text-xs font-extrabold text-white shadow-sm cursor-pointer"
          >
            <span>Withdraw</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </section>

        {/* Listener Status Controls */}
        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#0082FB]">
                {copy.brand} · Listener Studio
              </p>
              <h1 className="mt-0.5 text-xl font-black tracking-tight text-slate-900 sm:text-2xl">
                {copy.home.listenerStatusHeading}
              </h1>
            </div>

            {myListenerApp && (
              <span
                className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-extrabold ${
                  myListenerApp.approvalStatus === 'Approved'
                    ? myListenerApp.isLive
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                      : 'border-slate-200 bg-slate-100 text-slate-600'
                    : myListenerApp.approvalStatus === 'Rejected'
                      ? 'border-rose-200 bg-rose-50 text-rose-700'
                      : 'border-amber-200 bg-amber-50 text-amber-700'
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    myListenerApp.approvalStatus === 'Approved' && myListenerApp.isLive
                      ? 'bg-emerald-500'
                      : 'bg-slate-400'
                  }`}
                />
                <span>
                  {myListenerApp.approvalStatus === 'Approved'
                    ? myListenerApp.isLive
                      ? copy.home.onlineBadge
                      : copy.home.offline
                    : myListenerApp.approvalStatus}
                </span>
              </span>
            )}
          </div>

          {!myListenerApp ? (
            <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 p-6 text-center space-y-3">
              <Headphones className="mx-auto h-9 w-9 text-[#A033FF]" aria-hidden="true" />
              <p className="text-sm font-bold text-slate-900">
                Complete 18+ Listener Verification to go Online
              </p>
              <p className="text-xs text-slate-600">
                Submit your Photo, 30s Voice Sample & ID Proof to unlock Audio & Video call availability.
              </p>
              <button
                type="button"
                data-testid="listener-home-apply-btn"
                onClick={onOpenBecomeListener}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-gradient-to-r from-[#0082FB] to-[#A033FF] px-6 text-sm font-extrabold text-white shadow-sm cursor-pointer"
              >
                <Headphones className="h-4 w-4" aria-hidden="true" />
                <span>{copy.nav.becomeListener}</span>
              </button>
            </div>
          ) : myListenerApp.approvalStatus === 'Pending Approval' ? (
            <div
              data-testid="listener-home-pending"
              className="mt-4 flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs font-bold text-amber-800 sm:text-sm"
            >
              <Clock className="h-5 w-5 shrink-0 text-amber-600" aria-hidden="true" />
              <span>{copy.profile.pendingApproval}</span>
            </div>
          ) : myListenerApp.approvalStatus === 'Rejected' ? (
            <div
              data-testid="listener-home-rejected"
              className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800 sm:text-sm"
            >
              <div className="flex items-start gap-2.5">
                <ShieldAlert className="h-5 w-5 shrink-0 text-rose-600" aria-hidden="true" />
                <div>
                  <p className="font-bold">{copy.profile.rejectedBanner}</p>
                  {myListenerApp.rejectionReason && (
                    <p className="mt-0.5 text-xs text-rose-600">
                      {myListenerApp.rejectionReason}
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={onOpenBecomeListener}
                className="inline-flex min-h-[42px] items-center rounded-xl bg-rose-600 px-4 text-xs font-bold text-white hover:bg-rose-500 cursor-pointer"
              >
                {copy.profile.applyAgain}
              </button>
            </div>
          ) : isAdminBlocked ? (
            <div className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs font-bold text-rose-800">
              Online status and Audio/Video call switches are disabled while your listener profile is blocked.
            </div>
          ) : (
            <>
              {/* Audio Available & Video Available Cards */}
              <div className="mt-4 grid gap-3.5 md:grid-cols-2">
                <div
                  data-testid="listener-audio-available-card"
                  className={`flex items-center justify-between gap-4 rounded-2xl border p-4 transition-colors ${
                    availability.audioAvailable
                      ? 'border-[#0082FB]/35 bg-[#0082FB]/5'
                      : 'border-slate-200 bg-slate-50 opacity-85'
                  }`}
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#0082FB] to-[#5F45FA] text-white">
                      <Headphones className="h-6 w-6" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-base font-extrabold text-slate-900">
                        {copy.home.audioAvailableTitle}
                      </h2>
                      <p className="mt-0.5 text-xs font-medium text-slate-600">
                        {availability.audioAvailable
                          ? copy.home.audioAvailableOnSub
                          : copy.home.audioAvailableOffSub}
                      </p>
                      <p className="mt-1 text-xs font-bold text-[#0082FB] tabular-nums">
                        ₹{formatRs(rates.audioRatePerMin)}/min
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={availability.audioAvailable}
                    aria-label="Toggle Audio Calls"
                    data-testid="toggle-audio-available"
                    disabled={updatingSwitch}
                    onClick={() =>
                      void updateListenerAvailability({
                        audioAvailable: !availability.audioAvailable,
                      })
                    }
                    className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                      availability.audioAvailable ? 'bg-[#0082FB]' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      className={`inline-block h-6 w-6 transform rounded-full bg-white shadow transition-transform ${
                        availability.audioAvailable ? 'translate-x-7' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>

                <div
                  data-testid="listener-video-available-card"
                  className={`flex items-center justify-between gap-4 rounded-2xl border p-4 transition-colors ${
                    availability.videoAvailable
                      ? 'border-[#A033FF]/35 bg-[#A033FF]/5'
                      : 'border-slate-200 bg-slate-50 opacity-85'
                  }`}
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#6D28D9] to-[#A033FF] text-white">
                      <Video className="h-6 w-6" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-base font-extrabold text-slate-900">
                        {copy.home.videoAvailableTitle}
                      </h2>
                      <p className="mt-0.5 text-xs font-medium text-slate-600">
                        {availability.videoAvailable
                          ? copy.home.videoAvailableOnSub
                          : copy.home.videoAvailableOffSub}
                      </p>
                      <p className="mt-1 text-xs font-bold text-[#A033FF] tabular-nums">
                        ₹{formatRs(rates.videoRatePerMin)}/min
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={availability.videoAvailable}
                    aria-label="Toggle Video Calls"
                    data-testid="toggle-video-available"
                    disabled={updatingSwitch}
                    onClick={() =>
                      void updateListenerAvailability({
                        videoAvailable: !availability.videoAvailable,
                      })
                    }
                    className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                      availability.videoAvailable ? 'bg-[#A033FF]' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      className={`inline-block h-6 w-6 transform rounded-full bg-white shadow transition-transform ${
                        availability.videoAvailable ? 'translate-x-7' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>
              </div>

              {canGoLive && (
                <div className="mt-4 space-y-4">
                  <button
                    type="button"
                    data-testid="listener-go-online-btn"
                    disabled={updatingSwitch}
                    onClick={() =>
                      void updateListenerAvailability({
                        isLive: !myListenerApp.isLive,
                      })
                    }
                    className={`inline-flex min-h-[50px] w-full items-center justify-center gap-2.5 rounded-2xl px-6 text-sm font-black shadow-sm transition-all cursor-pointer ${
                      myListenerApp.isLive
                        ? 'border border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                        : 'bg-gradient-to-r from-[#0082FB] to-[#A033FF] text-white hover:opacity-95'
                    }`}
                  >
                    <Power className="h-5 w-5" aria-hidden="true" />
                    <span>
                      {myListenerApp.isLive
                        ? copy.home.goOffline
                        : copy.home.goOnline}
                    </span>
                  </button>

                  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
                    <div className="flex items-center gap-2 text-xs font-extrabold text-slate-800">
                      <Globe className="h-4 w-4 text-[#0082FB]" aria-hidden="true" />
                      <span>{copy.listenerForm.language}</span>
                    </div>
                    <p className="mt-0.5 text-[11px] font-medium text-slate-500">
                      {copy.listenerForm.languagesHint}
                    </p>
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {APP_LANGUAGES.map((langOpt) => {
                        const selectedLangs = normalizeLanguagesArray(
                          myListenerApp.languages,
                          myListenerApp.language,
                        );
                        const isSelected = selectedLangs.includes(langOpt.code);
                        return (
                          <button
                            key={langOpt.code}
                            type="button"
                            data-testid={`host-lang-chip-${langOpt.code}`}
                            disabled={updatingSwitch}
                            onClick={() => void toggleHostLanguage(langOpt.code)}
                            className={`rounded-xl border px-2.5 py-1 text-xs font-bold transition-colors cursor-pointer ${
                              isSelected
                                ? 'border-[#0082FB] bg-[#0082FB] text-white shadow-xs'
                                : 'border-slate-200 bg-white text-slate-600 hover:border-[#0082FB]/40'
                            }`}
                          >
                            {langOpt.nativeLabel}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </section>

        {/* Stats Grid */}
        <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <p className="text-xs font-semibold text-slate-500">Today&apos;s Earnings</p>
            <p
              data-testid="listener-home-today-earnings"
              className="mt-1 text-2xl font-black text-[#0082FB] tabular-nums"
            >
              ₹{formatRs(todayEarningsRs)}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <p className="text-xs font-semibold text-slate-500">Total Calls</p>
            <p
              data-testid="listener-home-total-calls"
              className="mt-1 text-2xl font-black text-slate-900 tabular-nums"
            >
              {callStats.totalCalls}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <p className="text-xs font-semibold text-slate-500">Audio Calls</p>
            <p
              data-testid="listener-home-audio-calls"
              className="mt-1 text-2xl font-black text-[#6D28D9] tabular-nums"
            >
              {callStats.audioCalls}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <p className="text-xs font-semibold text-slate-500">Video Calls</p>
            <p
              data-testid="listener-home-video-calls"
              className="mt-1 text-2xl font-black text-[#A033FF] tabular-nums"
            >
              {callStats.videoCalls}
            </p>
          </div>
        </section>

        {/* Recent Calls or Empty State */}
        <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6">
          <h2 className="text-base font-extrabold text-slate-900">Recent Calls</h2>
          {myListenerCalls.length === 0 ? (
            <p
              data-testid="listener-home-empty-calls"
              className="mt-3 rounded-2xl border border-slate-100 bg-slate-50 p-6 text-center text-sm font-semibold text-slate-500"
            >
              {copy.home.noCallsYet}
            </p>
          ) : (
            <div className="mt-3 space-y-2">
              {myListenerCalls.slice(0, 5).map((h) => (
                <div
                  key={h.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-slate-50 px-4 py-3 text-xs"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {h.callType === 'video' ? (
                      <Video className="h-4 w-4 shrink-0 text-[#A033FF]" aria-hidden="true" />
                    ) : (
                      <Phone className="h-4 w-4 shrink-0 text-[#0082FB]" aria-hidden="true" />
                    )}
                    <div className="min-w-0">
                      <p className="truncate font-bold text-slate-900">{h.callerName}</p>
                      <p className="text-slate-500 tabular-nums">
                        {formatDurationMMSS(h.durationSeconds)} ·{' '}
                        {new Date(h.timestampMs).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </p>
                    </div>
                  </div>
                  <span className="font-extrabold text-[#0082FB] tabular-nums">
                    +₹{formatRs(h.listenerEarnedRs)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        <SheetUserCardsSection
          copy={copy}
          sheetUsers={sheetUsers}
          appUsers={users}
          loading={sheetLoading}
          error={sheetError}
          onRefresh={() => onRefreshSheetUsers?.()}
        />
      </div>
    );
  }

  // ============================================================================
  // USER / CALLER HOME VIEW (Dark Blue-Purple Wallet Card + Banner + Available Listeners)
  // ============================================================================
  return (
    <div className="space-y-5">
      {/* Private Owner Admin Banner — Visible ONLY for Riyas */}
      {isOwnerAdmin && (
        <section
          data-testid="home-owner-admin-banner"
          className="flex flex-col justify-between gap-3 rounded-2xl border border-[#0082FB]/25 bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:px-5"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#0082FB] to-[#A033FF] text-white">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#0082FB]">
                OWNER ADMIN DASHBOARD
              </p>
              <p className="text-sm font-extrabold text-slate-900">
                {pendingCount} Pending · {approvedCount} Approved Listeners
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="home-owner-admin-btn"
            onClick={() => onOpenAdmin?.()}
            className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0082FB] to-[#A033FF] px-4 py-2 text-xs font-extrabold text-white whitespace-nowrap cursor-pointer"
          >
            <span>Open Admin</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </section>
      )}

      {/* Dark Blue-Purple Wallet Card: Wallet - ₹X.XX + Add button */}
      <section
        data-testid="home-wallet-card"
        className="flex items-center justify-between gap-4 rounded-3xl bg-gradient-to-br from-[#0F172A] via-[#1B124A] to-[#2B1055] p-5 text-white shadow-lg sm:p-6"
      >
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/10 text-white">
            <WalletIcon className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-blue-200">{copy.nav.wallet}</p>
            <p className="truncate text-2xl font-black text-white tabular-nums sm:text-3xl">
              ₹{formatRs(currentUser?.balanceRs ?? 0)}
            </p>
            {currentUser &&
              Math.max(0, FREE_CALL_SECONDS_ALLOWANCE - (currentUser.freeMinutesUsed ?? 0)) > 0 && (
                <p
                  data-testid="home-free-call-badge"
                  className="mt-1 inline-flex items-center rounded-md bg-emerald-500/20 px-2 py-0.5 text-[11px] font-extrabold text-emerald-300"
                >
                  {copy.home.firstCallFreeBadge}:{' '}
                  {formatDurationMMSS(
                    Math.max(0, FREE_CALL_SECONDS_ALLOWANCE - (currentUser.freeMinutesUsed ?? 0)),
                  )}
                </p>
              )}
          </div>
        </div>

        <button
          type="button"
          data-testid="home-wallet-add-btn"
          onClick={() => (currentUser ? onOpenWallet() : onOpenAuth())}
          className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#0082FB] to-[#A033FF] px-4 py-2 text-xs font-extrabold text-white shadow-sm cursor-pointer sm:text-sm"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>{currentUser ? 'Add' : copy.nav.signIn}</span>
        </button>
      </section>

      {/* Support Banner */}
      <section className="flex flex-col gap-3 rounded-2xl border border-[#0082FB]/20 bg-gradient-to-r from-[#0082FB]/6 via-[#6344F5]/6 to-[#A033FF]/8 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#0082FB] to-[#A033FF] text-white">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <p className="text-sm font-extrabold text-slate-900">
              {copy.home.heroTitle}
            </p>
            <p className="mt-0.5 text-xs font-medium text-slate-600">
              {copy.home.heroSubtitle}
            </p>
          </div>
        </div>

        {!isOwnerAdmin && (
          <button
            type="button"
            data-testid="hero-become-listener-btn"
            onClick={onOpenBecomeListener}
            className="inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#0082FB]/30 bg-white px-3.5 py-1.5 text-xs font-bold text-[#0082FB] whitespace-nowrap hover:bg-[#0082FB]/5 cursor-pointer"
          >
            <Headphones className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{copy.nav.becomeListener}</span>
          </button>
        )}
      </section>

      {/* Available Online Hosts in Active Language OR Empty State */}
      <section aria-labelledby="online-listeners-heading" className="space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <h1
            id="online-listeners-heading"
            className="text-lg font-extrabold tracking-tight text-slate-900 sm:text-xl"
          >
            {copy.home.onlineListenersHeading} · {getLanguageOption(language).nativeLabel}
          </h1>
          <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-xs font-bold text-emerald-600 tabular-nums">
            <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden="true" />
            <span>
              {onlineListeners.length} {copy.home.onlineBadge}
            </span>
          </span>
        </div>

        {onlineListeners.length === 0 ? (
          <div
            data-testid="empty-listeners-state"
            className="rounded-3xl border border-slate-200 bg-white p-10 text-center"
          >
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0082FB]/10 text-[#0082FB]">
              <Headphones className="h-6 w-6" aria-hidden="true" />
            </div>
            <p className="mt-3 text-base font-extrabold text-slate-900">
              {copy.home.noUsersInLanguage.replace(
                '{language}',
                language === 'en'
                  ? getLanguageOption(language).englishName
                  : getLanguageOption(language).nativeLabel,
              )}
            </p>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {onlineListeners.map((listener) => {
              const talksCount = callHistory.filter(
                (h) => h.listenerId === listener.id,
              ).length;
              return (
                <ListenerCard
                  key={listener.id}
                  listener={listener}
                  copy={copy}
                  talksCount={talksCount}
                  isFavourite={Boolean(
                    currentUser?.followingListenerIds.includes(listener.id),
                  )}
                  isSelf={currentUser?.id === listener.userId}
                  isOnlineNow={true}
                  onStartCall={onStartCall}
                  onOpenChat={onOpenChat}
                  onToggleFollow={onToggleFollow}
                />
              );
            })}
          </div>
        )}
      </section>

      <SheetUserCardsSection
        copy={copy}
        sheetUsers={sheetUsers}
        appUsers={users}
        loading={sheetLoading}
        error={sheetError}
        onRefresh={() => onRefreshSheetUsers?.()}
      />
    </div>
  );
}
