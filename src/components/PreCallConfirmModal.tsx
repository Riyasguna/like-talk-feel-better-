import { Headphones, Star, Video, Wallet, X } from 'lucide-react';
import type { LikeAppCopy } from '../i18n/likeAppCopy';
import { FREE_CALL_SECONDS_ALLOWANCE } from '../utils/chatAndSafety';
import {
  formatRs,
  getEstimatedRemainingMinutes,
  resolveListenerRates,
  roundRs,
  type CallType,
  type LikeUser,
  type ListenerApplication,
} from '../utils/likeAppCore';

interface PreCallConfirmModalProps {
  listener: ListenerApplication;
  callType: CallType;
  currentUser: LikeUser;
  copy: LikeAppCopy;
  onCancel: () => void;
  onConfirmStart: () => void;
  onOpenWallet: () => void;
}

export function PreCallConfirmModal({
  listener,
  callType,
  currentUser,
  copy,
  onCancel,
  onConfirmStart,
  onOpenWallet,
}: PreCallConfirmModalProps) {
  const rates = resolveListenerRates(listener);
  const activeRatePerMin =
    callType === 'video' ? rates.videoRatePerMin : rates.audioRatePerMin;
  const minNeeded = roundRs(Math.max(0.5, activeRatePerMin / 6));
  const freeSecondsLeft = Math.max(
    0,
    FREE_CALL_SECONDS_ALLOWANCE - (currentUser.freeMinutesUsed ?? 0),
  );
  const hasEnoughBalance = freeSecondsLeft > 0 || currentUser.balanceRs >= minNeeded;
  const estMinutes = getEstimatedRemainingMinutes(
    currentUser.balanceRs,
    callType,
    activeRatePerMin,
  );
  const rawRating = listener.avgRating ?? listener.rating ?? 5.0;
  const ratingVal =
    typeof rawRating === 'number' && rawRating > 0 ? rawRating.toFixed(1) : '5.0';

  return (
    <div
      data-testid="pre-call-confirm-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pre-call-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
    >
      <div className="w-full max-w-md rounded-t-3xl border border-slate-200 bg-white p-5 text-slate-900 shadow-2xl sm:rounded-3xl sm:p-6 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {listener.profilePhotoUrl ? (
              <img
                src={listener.profilePhotoUrl}
                alt={listener.fullName}
                className="h-14 w-14 shrink-0 rounded-2xl border border-slate-200 object-cover"
              />
            ) : (
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#0082FB] to-[#A033FF] text-base font-black text-white">
                {listener.fullName.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#0082FB]">
                {callType === 'video' ? copy.home.videoCall : copy.home.audioCall}
              </p>
              <h2
                id="pre-call-title"
                className="truncate text-lg font-black text-slate-900"
              >
                {listener.fullName}
              </h2>
              <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                <Star
                  className="h-3.5 w-3.5 fill-amber-400 text-amber-400"
                  aria-hidden="true"
                />
                <span className="font-bold text-slate-700">{ratingVal}</span>
                <span>·</span>
                <span className="truncate">{listener.topic}</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="cancel-pre-call-btn"
            aria-label="Close"
            onClick={onCancel}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-500 hover:bg-slate-200 cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Listener Call Rate & Wallet Preview */}
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-2xl border border-[#0082FB]/25 bg-[#0082FB]/5 p-3.5">
            <p className="text-[11px] font-bold text-slate-600">Call Rate</p>
            <p
              data-testid="pre-call-rate"
              className="mt-1 text-xl font-black text-[#0082FB] tabular-nums"
            >
              ₹{formatRs(activeRatePerMin)}/min
            </p>
            <p className="mt-0.5 text-[11px] font-medium text-slate-500">
              Listener&apos;s {callType === 'video' ? 'Video' : 'Audio'} rate
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
            <p className="flex items-center gap-1 text-[11px] font-bold text-slate-600">
              <Wallet className="h-3.5 w-3.5 text-[#6D28D9]" aria-hidden="true" />
              <span>Wallet Balance</span>
            </p>
            <p
              data-testid="pre-call-balance"
              className="mt-1 text-xl font-black text-slate-900 tabular-nums"
            >
              ₹{formatRs(currentUser.balanceRs)}
            </p>
            <p className="mt-0.5 text-[11px] font-medium text-slate-500 tabular-nums">
              {freeSecondsLeft > 0
                ? `${Math.ceil(freeSecondsLeft)}s FREE + ~${estMinutes}m paid`
                : hasEnoughBalance
                  ? `~${estMinutes} min available`
                  : `Need min ₹${formatRs(minNeeded)}`}
            </p>
          </div>
        </div>

        {freeSecondsLeft > 0 && (
          <div
            data-testid="pre-call-free-badge"
            className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-extrabold text-emerald-700"
          >
            {copy.home.firstCallFreeBadge} ({Math.ceil(freeSecondsLeft)}s remaining)
          </div>
        )}

        <p className="rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2.5 text-xs font-medium text-slate-600">
          10s ring (tries up to 3 listeners) ·{' '}
          <span className="font-extrabold text-slate-900">No charge if not answered</span>.
          Wallet deduction starts only after a listener accepts at{' '}
          <span className="font-extrabold text-slate-900">
            ₹{formatRs(activeRatePerMin)}/min
          </span>
          .
        </p>

        {!hasEnoughBalance ? (
          <div className="space-y-2.5">
            <p
              data-testid="pre-call-low-balance-msg"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-bold text-rose-600"
            >
              Insufficient wallet balance for ₹{formatRs(activeRatePerMin)}/min call. Add money to continue.
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={onCancel}
                className="inline-flex min-h-[46px] items-center justify-center rounded-xl border border-slate-200 bg-white text-xs font-extrabold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                data-testid="pre-call-add-money-btn"
                onClick={onOpenWallet}
                className="inline-flex min-h-[46px] items-center justify-center rounded-xl bg-gradient-to-r from-[#0082FB] to-[#A033FF] text-xs font-extrabold text-white shadow-sm hover:opacity-95 cursor-pointer"
              >
                Add Money
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={onCancel}
              className="inline-flex min-h-[48px] items-center justify-center rounded-xl border border-slate-200 bg-white text-xs font-extrabold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              data-testid="confirm-start-call-btn"
              onClick={onConfirmStart}
              className="col-span-2 inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0082FB] to-[#A033FF] px-4 text-sm font-extrabold text-white shadow-sm shadow-[#0082FB]/25 hover:opacity-95 cursor-pointer"
            >
              {callType === 'video' ? (
                <Video className="h-4 w-4 shrink-0" aria-hidden="true" />
              ) : (
                <Headphones className="h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              <span>
                Start {callType === 'video' ? 'Video' : 'Audio'} · ₹
                {formatRs(activeRatePerMin)}/min
              </span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
