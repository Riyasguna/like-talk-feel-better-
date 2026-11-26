import { useMemo, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  Clock,
  Flag,
  Headphones,
  MessageCircle,
  Phone,
  PhoneMissed,
  Video,
} from 'lucide-react';
import type { LikeAppCopy } from '../i18n/likeAppCopy';
import {
  formatDurationMMSS,
  formatRs,
  getCallLogStatus,
  type CallHistoryEntry,
  type CallType,
  type LikeUser,
  type ListenerApplication,
} from '../utils/likeAppCore';

interface CallsProps {
  copy: LikeAppCopy;
  currentUser: LikeUser | null;
  myListenerApp: ListenerApplication | null;
  users: LikeUser[];
  listeners: ListenerApplication[];
  callHistory: CallHistoryEntry[];
  onOpenAuth: () => void;
  onOpenChat?: (listener: ListenerApplication, peerUserId?: string) => void;
  onBlockPeer?: (targetUserId: string, targetName: string) => Promise<void>;
  onOpenReport?: (
    reportedId: string,
    reportedName: string,
    source: 'history',
  ) => void;
}

export function Calls({
  copy,
  currentUser,
  myListenerApp,
  users,
  listeners,
  callHistory,
  onOpenAuth,
  onOpenChat,
  onBlockPeer,
  onOpenReport,
}: CallsProps) {
  const [filterType, setFilterType] = useState<CallType>('audio');
  const [blockConfirmTarget, setBlockConfirmTarget] = useState<{
    userId: string;
    name: string;
  } | null>(null);

  const myLogs = useMemo(() => {
    if (!currentUser) return [];
    return callHistory.filter(
      (h) =>
        h.callerUserId === currentUser.id ||
        (myListenerApp && h.listenerId === myListenerApp.id),
    );
  }, [callHistory, currentUser, myListenerApp]);

  const audioLogs = useMemo(
    () => myLogs.filter((h) => h.callType === 'audio'),
    [myLogs],
  );
  const videoLogs = useMemo(
    () => myLogs.filter((h) => h.callType === 'video'),
    [myLogs],
  );

  const visibleLogs = filterType === 'audio' ? audioLogs : videoLogs;

  if (!currentUser) {
    return (
      <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-xs">
        <Phone className="mx-auto h-10 w-10 text-[#0082FB]" aria-hidden="true" />
        <h2 className="mt-3 text-xl font-extrabold text-slate-900">
          {copy.callLogs.title}
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          Login with Phone OTP or Google to view your 1-to-1 Audio &amp; Video call logs.
        </p>
        <button
          type="button"
          onClick={onOpenAuth}
          className="mt-5 inline-flex min-h-[46px] items-center justify-center rounded-xl bg-gradient-to-r from-[#0082FB] to-[#A033FF] px-6 text-sm font-bold text-white cursor-pointer"
        >
          {copy.nav.signIn}
        </button>
      </div>
    );
  }

  const resolvePartner = (entry: CallHistoryEntry) => {
    const isListenerSide =
      myListenerApp?.id === entry.listenerId ||
      (currentUser.role === 'listener' && entry.callerUserId !== currentUser.id);
    if (isListenerSide) {
      const caller = users.find((u) => u.id === entry.callerUserId);
      return {
        userId: entry.callerUserId,
        listener: myListenerApp,
        name: entry.callerName,
        photoUrl: entry.callerPhotoUrl || caller?.photoUrl || '',
        isListenerEarnings: true,
        amountRs: entry.listenerEarnedRs,
      };
    }
    const listener = listeners.find((l) => l.id === entry.listenerId) ?? null;
    return {
      userId: listener?.userId || entry.listenerId,
      listener,
      name: entry.listenerName,
      photoUrl: entry.listenerPhotoUrl || listener?.profilePhotoUrl || '',
      isListenerEarnings: false,
      amountRs: entry.chargedRs,
    };
  };

  return (
    <div data-testid="call-logs-page" className="space-y-5">
      <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl">
              {copy.callLogs.title}
            </h1>
            <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
              {copy.callLogs.subtitle}
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Call Logs Filter"
            className="grid grid-cols-2 gap-1.5 rounded-2xl border border-slate-200 bg-slate-100 p-1 sm:w-auto"
          >
            <button
              type="button"
              role="tab"
              aria-selected={filterType === 'audio'}
              data-testid="call-logs-tab-audio"
              onClick={() => setFilterType('audio')}
              className={`inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl px-4 text-xs font-extrabold whitespace-nowrap transition-all cursor-pointer sm:text-sm ${
                filterType === 'audio'
                  ? 'bg-gradient-to-r from-[#0082FB] to-[#A033FF] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Headphones className="h-4 w-4" aria-hidden="true" />
              <span>{copy.callLogs.tabAudio}</span>
              <span
                className={`rounded-md px-1.5 py-0.5 text-[11px] tabular-nums ${
                  filterType === 'audio' ? 'bg-white/20 text-white' : 'bg-white text-slate-700'
                }`}
              >
                {audioLogs.length}
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={filterType === 'video'}
              data-testid="call-logs-tab-video"
              onClick={() => setFilterType('video')}
              className={`inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl px-4 text-xs font-extrabold whitespace-nowrap transition-all cursor-pointer sm:text-sm ${
                filterType === 'video'
                  ? 'bg-gradient-to-r from-[#0082FB] to-[#A033FF] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Video className="h-4 w-4" aria-hidden="true" />
              <span>{copy.callLogs.tabVideo}</span>
              <span
                className={`rounded-md px-1.5 py-0.5 text-[11px] tabular-nums ${
                  filterType === 'video' ? 'bg-white/20 text-white' : 'bg-white text-slate-700'
                }`}
              >
                {videoLogs.length}
              </span>
            </button>
          </div>
        </div>
      </section>

      {visibleLogs.length === 0 ? (
        <div
          data-testid="empty-call-logs-state"
          className="rounded-3xl border border-slate-200 bg-white p-10 text-center shadow-xs"
        >
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#0082FB]/10 text-[#0082FB]">
            {filterType === 'audio' ? (
              <Headphones className="h-7 w-7" aria-hidden="true" />
            ) : (
              <Video className="h-7 w-7 text-[#A033FF]" aria-hidden="true" />
            )}
          </div>
          <p className="mt-4 text-base font-bold text-slate-900">
            {copy.callLogs.empty}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {filterType === 'audio'
              ? 'Your 1-to-1 Audio Calls will appear here.'
              : 'Your 1-to-1 Video Calls will appear here.'}
          </p>
        </div>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {visibleLogs.map((entry) => {
            const partner = resolvePartner(entry);
            const status = getCallLogStatus(entry);
            const isCompleted = status === 'Completed';
            const isAlreadyBlocked = (currentUser.blockedUserIds || []).includes(
              partner.userId,
            );
            const dateLabel = new Date(entry.timestampMs).toLocaleString([], {
              month: 'short',
              day: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            });

            return (
              <article
                key={entry.id}
                data-testid={`call-log-card-${entry.callId}`}
                className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3.5">
                    {partner.photoUrl ? (
                      <img
                        src={partner.photoUrl}
                        alt={partner.name}
                        loading="lazy"
                        decoding="async"
                        className="h-12 w-12 shrink-0 rounded-2xl border border-slate-200 object-cover"
                      />
                    ) : (
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#0082FB] to-[#A033FF] text-sm font-extrabold text-white">
                        {partner.name.slice(0, 2).toUpperCase()}
                      </div>
                    )}

                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="truncate text-sm font-extrabold text-slate-900 sm:text-base">
                          {partner.name}
                        </h3>
                        <span
                          className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ${
                            entry.callType === 'video'
                              ? 'bg-[#A033FF]/10 text-[#A033FF]'
                              : 'bg-[#0082FB]/10 text-[#0082FB]'
                          }`}
                        >
                          {entry.callType === 'video' ? (
                            <Video className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <Headphones className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                        </span>
                      </div>

                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-500 tabular-nums">
                        <span className="inline-flex items-center gap-1 whitespace-nowrap">
                          <Clock className="h-3 w-3 text-[#0082FB]" aria-hidden="true" />
                          {formatDurationMMSS(entry.durationSeconds)}
                        </span>
                        <span className="whitespace-nowrap">{dateLabel}</span>
                      </div>
                    </div>
                  </div>

                  <div className="shrink-0 text-right">
                    <p
                      className={`text-sm font-black tabular-nums ${
                        partner.isListenerEarnings ? 'text-[#0082FB]' : 'text-[#6D28D9]'
                      }`}
                    >
                      {partner.isListenerEarnings ? '+' : ''}₹{formatRs(partner.amountRs)}
                    </p>
                    <span
                      data-testid={`call-log-status-${entry.callId}`}
                      className={`mt-1 inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-bold ${
                        isCompleted
                          ? 'bg-[#0082FB]/10 text-[#0082FB]'
                          : 'bg-rose-50 text-rose-600'
                      }`}
                    >
                      {isCompleted ? (
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                      ) : (
                        <PhoneMissed className="h-3 w-3" aria-hidden="true" />
                      )}
                      <span>
                        {entry.endedReason === 'no_answer'
                          ? 'No Answer · ₹0'
                          : status}
                      </span>
                    </span>
                  </div>
                </div>

                {/* History Actions: Chat / Block / Report */}
                <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-2.5">
                  {onOpenChat && partner.listener && !isAlreadyBlocked && (
                    <button
                      type="button"
                      data-testid={`history-chat-btn-${entry.callId}`}
                      onClick={() =>
                        onOpenChat(
                          partner.listener!,
                          partner.isListenerEarnings ? partner.userId : undefined,
                        )
                      }
                      className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[#0082FB]/30 bg-[#0082FB]/8 px-2.5 text-[11px] font-bold text-[#0082FB] cursor-pointer"
                    >
                      <MessageCircle className="h-3 w-3" aria-hidden="true" />
                      <span>Chat</span>
                    </button>
                  )}

                  {onOpenReport && (
                    <button
                      type="button"
                      data-testid={`history-report-btn-${entry.callId}`}
                      onClick={() =>
                        onOpenReport(partner.userId, partner.name, 'history')
                      }
                      className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 text-[11px] font-bold text-amber-800 cursor-pointer"
                    >
                      <Flag className="h-3 w-3" aria-hidden="true" />
                      <span>Report</span>
                    </button>
                  )}

                  {onBlockPeer && !isAlreadyBlocked && (
                    <button
                      type="button"
                      data-testid={`history-block-btn-${entry.callId}`}
                      onClick={() =>
                        setBlockConfirmTarget({
                          userId: partner.userId,
                          name: partner.name,
                        })
                      }
                      className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 text-[11px] font-bold text-rose-700 cursor-pointer"
                    >
                      <Ban className="h-3 w-3" aria-hidden="true" />
                      <span>Block</span>
                    </button>
                  )}

                  {isAlreadyBlocked && (
                    <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-500">
                      Blocked
                    </span>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {blockConfirmTarget && onBlockPeer && (
        <div
          data-testid="history-block-confirm-modal"
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-4"
        >
          <div className="w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-5 text-center shadow-2xl space-y-4">
            <h3 className="text-base font-black text-slate-900">
              Block {blockConfirmTarget.name}?
            </h3>
            <p className="text-xs text-slate-600">
              You will stop receiving calls or messages from {blockConfirmTarget.name}. No notification will be sent.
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
                data-testid="history-confirm-block-btn"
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
    </div>
  );
}
