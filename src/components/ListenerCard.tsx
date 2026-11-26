import { useState } from 'react';
import {
  CheckCircle2,
  Headphones,
  Heart,
  MessageCircle,
  Phone,
  Star,
  Video,
} from 'lucide-react';
import type { LikeAppCopy } from '../i18n/likeAppCopy';
import {
  formatRs,
  resolveListenerAvailability,
  resolveListenerRates,
  type CallType,
  type ListenerApplication,
} from '../utils/likeAppCore';

interface ListenerCardProps {
  listener: ListenerApplication;
  copy: LikeAppCopy;
  talksCount: number;
  isFavourite: boolean;
  isSelf: boolean;
  isOnlineNow?: boolean;
  onStartCall: (listener: ListenerApplication, callType: CallType) => void;
  onOpenChat?: (listener: ListenerApplication) => void;
  onToggleFollow: (listenerId: string) => void;
}

export function ListenerCard({
  listener,
  copy,
  talksCount,
  isFavourite,
  isSelf,
  isOnlineNow = true,
  onStartCall,
  onOpenChat,
  onToggleFollow,
}: ListenerCardProps) {
  const [imgError, setImgError] = useState(false);

  const { audioAvailable, videoAvailable } = resolveListenerAvailability(listener);
  const rates = resolveListenerRates(listener);
  const rawRating = listener.avgRating ?? listener.rating ?? 5.0;
  const ratingVal =
    typeof rawRating === 'number' && rawRating > 0 ? rawRating.toFixed(1) : '5.0';
  const isVerified = listener.verificationStatus === 'verified';

  const showBothButtons = audioAvailable && videoAvailable;
  const showPhoto = Boolean(listener.profilePhotoUrl) && !imgError;

  return (
    <article
      data-testid={`listener-card-${listener.id}`}
      className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition-colors hover:border-[#0082FB]/40 sm:p-5"
    >
      <div>
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="relative shrink-0">
              {showPhoto ? (
                <img
                  src={listener.profilePhotoUrl}
                  alt={listener.fullName}
                  loading="lazy"
                  decoding="async"
                  onError={() => setImgError(true)}
                  className="h-14 w-14 rounded-2xl border border-slate-200 object-cover"
                />
              ) : (
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[#0082FB] to-[#A033FF] text-base font-black text-white">
                  {listener.fullName.slice(0, 2).toUpperCase()}
                </div>
              )}
              <span
                title={isOnlineNow ? copy.home.onlineBadge : copy.home.offline}
                data-testid={`listener-online-dot-${listener.id}`}
                className={`absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full border-2 border-white ${
                  isOnlineNow ? 'bg-emerald-500' : 'bg-slate-400'
                }`}
              />
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h3 className="truncate text-base font-extrabold text-slate-900">
                  {listener.fullName}
                </h3>
                {isVerified && (
                  <span
                    data-testid={`listener-verified-badge-${listener.id}`}
                    title="Verified Host"
                    className="inline-flex shrink-0 items-center text-emerald-500"
                  >
                    <CheckCircle2 className="h-4 w-4 fill-emerald-500 text-white" aria-hidden="true" />
                  </span>
                )}
                <span
                  className={`inline-flex shrink-0 items-center gap-1 text-[11px] font-bold ${
                    isOnlineNow ? 'text-emerald-600' : 'text-slate-400'
                  }`}
                >
                  {isOnlineNow && (
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
                  )}
                  <span>{isOnlineNow ? copy.home.onlineBadge : copy.home.offline}</span>
                </span>
              </div>

              <p className="mt-0.5 truncate text-xs font-medium text-slate-600">
                {listener.topic} · {listener.language}
              </p>

              <div className="mt-1 flex items-center gap-2 text-xs font-bold text-slate-700 tabular-nums">
                <span className="inline-flex items-center gap-1">
                  <Star
                    className="h-3.5 w-3.5 fill-amber-400 text-amber-400"
                    aria-hidden="true"
                  />
                  <span>{ratingVal}</span>
                </span>
                <span className="text-slate-300" aria-hidden="true">
                  ·
                </span>
                <span className="inline-flex items-center gap-1 text-slate-500 font-semibold">
                  <Phone className="h-3 w-3 text-[#0082FB]" aria-hidden="true" />
                  <span>{talksCount} Talks</span>
                </span>
              </div>
            </div>
          </div>

          {!isSelf && (
            <div className="flex shrink-0 items-center gap-1.5">
              {onOpenChat && (
                <button
                  type="button"
                  aria-label={`Chat with ${listener.fullName}`}
                  data-testid={`chat-btn-${listener.id}`}
                  onClick={() => onOpenChat(listener)}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#0082FB]/30 bg-[#0082FB]/10 text-[#0082FB] hover:bg-[#0082FB]/15 cursor-pointer"
                >
                  <MessageCircle className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                aria-label={
                  isFavourite
                    ? `Remove ${listener.fullName} from favourites`
                    : `Add ${listener.fullName} to favourites`
                }
                data-testid={`follow-btn-${listener.id}`}
                onClick={() => onToggleFollow(listener.id)}
                className={`inline-flex h-10 w-10 items-center justify-center rounded-xl border transition-colors cursor-pointer ${
                  isFavourite
                    ? 'border-[#A033FF]/35 bg-[#A033FF]/10 text-[#A033FF]'
                    : 'border-slate-200 bg-slate-50 text-slate-400 hover:text-slate-600'
                }`}
              >
                <Heart
                  className={`h-4 w-4 ${isFavourite ? 'fill-[#A033FF] text-[#A033FF]' : ''}`}
                  aria-hidden="true"
                />
              </button>
            </div>
          )}
        </div>

        <p
          data-testid={`listener-rate-${listener.id}`}
          className="mt-3 text-xs font-bold text-[#6D28D9] tabular-nums"
        >
          {audioAvailable && videoAvailable
            ? `₹${formatRs(rates.audioRatePerMin)}/min Audio · ₹${formatRs(rates.videoRatePerMin)}/min Video`
            : audioAvailable
              ? `₹${formatRs(rates.audioRatePerMin)}/min Audio`
              : `₹${formatRs(rates.videoRatePerMin)}/min Video`}
        </p>
      </div>

      <div
        className={`mt-3.5 grid gap-2 ${
          showBothButtons ? 'grid-cols-2' : 'grid-cols-1'
        }`}
      >
        {audioAvailable && (
          <button
            type="button"
            data-testid={`audio-call-btn-${listener.id}`}
            disabled={!isOnlineNow || isSelf}
            onClick={() => onStartCall(listener, 'audio')}
            className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-xl bg-gradient-to-r from-[#0082FB] to-[#A033FF] px-1.5 py-1.5 text-[10.5px] font-extrabold text-white shadow-sm shadow-[#0082FB]/20 transition-opacity hover:opacity-95 disabled:opacity-40 cursor-pointer sm:gap-1.5 sm:px-3 sm:text-xs"
          >
            <Headphones className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" aria-hidden="true" />
            <span className="leading-tight text-center">
              {copy.home.audioCall} · ₹{formatRs(rates.audioRatePerMin)}/m
            </span>
          </button>
        )}

        {videoAvailable && (
          <button
            type="button"
            data-testid={`video-call-btn-${listener.id}`}
            disabled={!isOnlineNow || isSelf}
            onClick={() => onStartCall(listener, 'video')}
            className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-xl bg-gradient-to-r from-[#6D28D9] to-[#A033FF] px-1.5 py-1.5 text-[10.5px] font-extrabold text-white shadow-sm shadow-[#A033FF]/20 transition-opacity hover:opacity-95 disabled:opacity-40 cursor-pointer sm:gap-1.5 sm:px-3 sm:text-xs"
          >
            <Video className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" aria-hidden="true" />
            <span className="leading-tight text-center">
              {copy.home.videoCall} · ₹{formatRs(rates.videoRatePerMin)}/m
            </span>
          </button>
        )}
      </div>
    </article>
  );
}
