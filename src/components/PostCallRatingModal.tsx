import { useState, type FormEvent } from 'react';
import { Star, X } from 'lucide-react';
import { PHONE_BLOCK_POPUP_MESSAGE, validateMessageSafety } from '../utils/chatAndSafety';
import type { LikeAppState } from '../utils/likeAppCore';

interface PostCallRatingModalProps {
  open: boolean;
  listenerId: string;
  listenerName: string;
  listenerPhotoUrl?: string;
  callId: string;
  onClose: () => void;
  onSubmitted: (state: LikeAppState) => void;
}

export function PostCallRatingModal({
  open,
  listenerId,
  listenerName,
  listenerPhotoUrl,
  callId,
  onClose,
  onSubmitted,
}: PostCallRatingModalProps) {
  const [stars, setStars] = useState(5);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const trimmed = comment.trim();
    if (trimmed) {
      const safety = validateMessageSafety(trimmed);
      if (!safety.allowed) {
        setErrorMsg(safety.popupMessage || PHONE_BLOCK_POPUP_MESSAGE);
        return;
      }
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/calls/rate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          listenerId,
          stars,
          comment: trimmed || undefined,
          callId,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        state?: LikeAppState;
      };
      if (!res.ok) {
        setErrorMsg(data.error || 'Could not submit rating.');
        return;
      }
      if (data.state) {
        onSubmitted(data.state);
      }
      onClose();
    } catch {
      setErrorMsg('Network error while submitting rating.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      data-testid="post-call-rating-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rating-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 text-slate-900 shadow-2xl space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3 min-w-0">
            {listenerPhotoUrl ? (
              <img
                src={listenerPhotoUrl}
                alt={listenerName}
                className="h-12 w-12 rounded-2xl border border-slate-200 object-cover"
              />
            ) : (
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#0082FB] to-[#A033FF] text-sm font-black text-white">
                {listenerName.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#0082FB]">
                Rate Your Call
              </p>
              <h2
                id="rating-modal-title"
                className="truncate text-lg font-black text-slate-900"
              >
                How was {listenerName}?
              </h2>
            </div>
          </div>

          <button
            type="button"
            aria-label="Skip rating"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-500 hover:bg-slate-200 cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div
            className="flex items-center justify-center gap-2 py-2"
            role="radiogroup"
            aria-label="Star rating"
          >
            {[1, 2, 3, 4, 5].map((value) => (
              <button
                key={value}
                type="button"
                data-testid={`rating-star-${value}`}
                aria-label={`${value} Star${value === 1 ? '' : 's'}`}
                onClick={() => setStars(value)}
                className="p-1.5 transition-transform hover:scale-110 cursor-pointer"
              >
                <Star
                  className={`h-9 w-9 ${
                    value <= stars
                      ? 'fill-amber-400 text-amber-400'
                      : 'text-slate-300'
                  }`}
                  aria-hidden="true"
                />
              </button>
            ))}
          </div>

          <div>
            <label
              htmlFor="rating-comment-input"
              className="block text-xs font-bold text-slate-700"
            >
              Comment (optional · No phone numbers)
            </label>
            <textarea
              id="rating-comment-input"
              data-testid="rating-comment-input"
              rows={2}
              value={comment}
              onChange={(e) => {
                setComment(e.target.value);
                setErrorMsg(null);
              }}
              placeholder="Share your feedback..."
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-900 focus:border-[#0082FB] focus:bg-white focus:outline-none"
            />
          </div>

          {errorMsg && (
            <p
              data-testid="rating-error-msg"
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-600"
            >
              {errorMsg}
            </p>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              data-testid="rating-skip-btn"
              onClick={onClose}
              className="min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 text-xs font-extrabold text-slate-700 cursor-pointer"
            >
              Skip
            </button>
            <button
              type="submit"
              data-testid="rating-submit-btn"
              disabled={submitting}
              className="min-h-[44px] rounded-xl bg-gradient-to-r from-[#0082FB] to-[#A033FF] text-xs font-extrabold text-white hover:opacity-95 disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'Submitting...' : 'Submit'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
