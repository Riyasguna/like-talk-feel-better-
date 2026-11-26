import { useEffect, useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { SUPPORT_EMAIL, formatBlockCountdown } from '../utils/chatAndSafety';
import type { ListenerApplication } from '../utils/likeAppCore';

interface BlockedListenerBannerProps {
  listener: ListenerApplication;
}

export function BlockedListenerBanner({ listener }: BlockedListenerBannerProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (listener.status !== 'blocked_temp') return;
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 30000);
    return () => window.clearInterval(id);
  }, [listener.status]);

  if ((listener.status ?? 'active') === 'active') return null;

  const duration =
    listener.blockDuration ||
    (listener.status === 'blocked_permanent' ? 'Permanent' : 'Temp');
  const reason = listener.blockReason || 'Policy violation';
  const countdown =
    listener.status === 'blocked_temp'
      ? formatBlockCountdown(listener.blockedUntilMs, nowMs)
      : 'Permanent';

  return (
    <div
      data-testid="blocked-listener-banner"
      role="alert"
      className="rounded-3xl border border-rose-300 bg-rose-50 p-5 text-rose-900 shadow-xs space-y-2"
    >
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-600 text-white">
          <ShieldAlert className="h-5 w-5" aria-hidden="true" />
        </div>
        <div className="min-w-0 space-y-1">
          <p className="text-sm font-black text-rose-900">
            Blocked {duration}. Reason: {reason}. Contact {SUPPORT_EMAIL}
          </p>
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-rose-700">
            <span
              data-testid="blocked-listener-countdown"
              className="rounded-lg bg-rose-100 px-2.5 py-0.5 tabular-nums"
            >
              Countdown: {countdown}
            </span>
            <a
              href={`mailto:${SUPPORT_EMAIL}`}
              className="text-[#0082FB] underline hover:opacity-80"
            >
              Contact Support ({SUPPORT_EMAIL})
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
