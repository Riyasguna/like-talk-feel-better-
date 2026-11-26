import { useState } from 'react';
import { Calendar, RefreshCw, Sparkles, Users } from 'lucide-react';
import type { LikeAppCopy } from '../i18n/likeAppCopy';
import {
  mergeSheetAndSignupUsers,
  type SheetUserProfile,
} from '../utils/googleSheetSync';
import type { LikeUser } from '../utils/likeAppCore';

interface SheetUserCardsSectionProps {
  copy: LikeAppCopy;
  sheetUsers: SheetUserProfile[];
  appUsers: LikeUser[];
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
}

function SheetUserCard({
  member,
  copy,
}: {
  member: SheetUserProfile;
  copy: LikeAppCopy;
}) {
  const [imgError, setImgError] = useState(false);
  const showPhoto = Boolean(member.photoUrl) && !imgError;

  return (
    <article
      data-testid={`sheet-user-card-${member.id}`}
      className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition-colors hover:border-[#0082FB]/40 sm:p-5"
    >
      <div>
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            {showPhoto ? (
              <img
                src={member.photoUrl}
                alt={member.name}
                loading="lazy"
                decoding="async"
                onError={() => setImgError(true)}
                className="h-12 w-12 shrink-0 rounded-2xl border border-slate-200 object-cover"
              />
            ) : (
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#0082FB] to-[#A033FF] text-sm font-black text-white">
                {member.name.slice(0, 2).toUpperCase()}
              </div>
            )}

            <div className="min-w-0">
              <h3 className="truncate text-base font-extrabold text-slate-900">
                {member.name}
              </h3>
              <p className="mt-0.5 text-xs font-bold text-[#6D28D9] tabular-nums">
                {member.age !== null
                  ? `${member.age} ${copy.home.yearsOld}`
                  : '18+'}
              </p>
            </div>
          </div>

          {member.source === 'signup' && (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#A033FF]/25 bg-[#A033FF]/10 px-2 py-0.5 text-[10px] font-extrabold text-[#6D28D9]">
              <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />
              <span>{copy.home.newMemberLabel}</span>
            </span>
          )}
        </div>

        {member.bio && (
          <p className="mt-3 text-xs leading-relaxed text-slate-600 line-clamp-3">
            {member.bio}
          </p>
        )}
      </div>

      {member.date && (
        <div className="mt-3 flex items-center gap-1.5 border-t border-slate-100 pt-2.5 text-[11px] font-semibold text-slate-500 tabular-nums">
          <Calendar className="h-3.5 w-3.5 text-[#0082FB]" aria-hidden="true" />
          <span>{member.date}</span>
        </div>
      )}
    </article>
  );
}

export function SheetUserCardsSection({
  copy,
  sheetUsers,
  appUsers,
  loading,
  error,
  onRefresh,
}: SheetUserCardsSectionProps) {
  const combinedUsers = mergeSheetAndSignupUsers(sheetUsers, appUsers);

  return (
    <section
      aria-labelledby="sheet-users-heading"
      data-testid="sheet-users-section"
      className="space-y-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2
            id="sheet-users-heading"
            className="flex items-center gap-2 text-lg font-extrabold tracking-tight text-slate-900 sm:text-xl"
          >
            <Users className="h-5 w-5 text-[#0082FB]" aria-hidden="true" />
            <span>{copy.home.sheetUsersHeading}</span>
          </h2>
          <p className="mt-0.5 text-xs font-medium text-slate-500">
            {copy.home.sheetUsersSub}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span
            data-testid="sheet-users-count"
            className="rounded-xl border border-[#0082FB]/20 bg-[#0082FB]/8 px-2.5 py-1 text-xs font-extrabold text-[#0082FB] tabular-nums"
          >
            {combinedUsers.length}
          </span>
          <button
            type="button"
            data-testid="refresh-sheet-users-btn"
            aria-label={copy.home.refreshList}
            disabled={loading}
            onClick={onRefresh}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 hover:border-[#0082FB]/40 hover:text-[#0082FB] disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>{copy.home.refreshList}</span>
          </button>
        </div>
      </div>

      {loading && combinedUsers.length === 0 ? (
        <div
          data-testid="sheet-users-loading"
          className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
        >
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="h-36 animate-pulse rounded-2xl border border-slate-200 bg-white p-4"
            >
              <div className="flex items-center gap-3">
                <div className="h-12 w-12 rounded-2xl bg-slate-200" />
                <div className="space-y-2 flex-1">
                  <div className="h-4 w-28 rounded bg-slate-200" />
                  <div className="h-3 w-16 rounded bg-slate-100" />
                </div>
              </div>
              <div className="mt-4 h-3 w-full rounded bg-slate-100" />
              <div className="mt-2 h-3 w-2/3 rounded bg-slate-100" />
            </div>
          ))}
        </div>
      ) : error && combinedUsers.length === 0 ? (
        <div
          data-testid="sheet-users-error"
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-4 text-xs text-rose-800"
        >
          <span className="font-semibold">{error}</span>
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex min-h-[36px] items-center rounded-xl bg-rose-600 px-3.5 text-xs font-bold text-white hover:bg-rose-500 cursor-pointer"
          >
            Retry
          </button>
        </div>
      ) : combinedUsers.length === 0 ? (
        <div
          data-testid="sheet-users-empty"
          className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm font-semibold text-slate-500"
        >
          No user profiles found yet.
        </div>
      ) : (
        <div
          data-testid="sheet-users-grid"
          className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
        >
          {combinedUsers.map((member) => (
            <SheetUserCard key={member.id} member={member} copy={copy} />
          ))}
        </div>
      )}
    </section>
  );
}
