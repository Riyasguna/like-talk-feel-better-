import { useRef, useState } from 'react';
import { ArrowRight, Heart, MessageCircle, ShieldCheck } from 'lucide-react';

interface OnboardingFlowProps {
  onFinish: () => void;
}

const PAGES = [
  {
    id: 0,
    title: 'Talk & Feel Better',
    description:
      'Connect 1-to-1 over private Audio or Video calls with empathetic verified listeners anytime, 24/7.',
    highlight: 'First Call 1 Minute FREE + ₹20 Welcome Bonus',
    Icon: Heart,
  },
  {
    id: 1,
    title: 'Chat Rs.1.50',
    description:
      'Start with 3 FREE messages per listener. Continue messaging anytime for just Rs.1.50/msg or switch to a live call.',
    highlight: '3 Free Messages Included',
    Icon: MessageCircle,
  },
  {
    id: 2,
    title: '100% Private & Safe',
    description:
      'Strict number-sharing protection, instant block & report tools, and verified listeners keep every conversation safe.',
    highlight: 'Privacy-First Safety Shield',
    Icon: ShieldCheck,
  },
] as const;

export function OnboardingFlow({ onFinish }: OnboardingFlowProps) {
  const [pageIndex, setPageIndex] = useState(0);
  const touchStartXRef = useRef<number | null>(null);

  const page = PAGES[pageIndex];
  const Icon = page.Icon;
  const isLast = pageIndex === PAGES.length - 1;

  const handleTouchStart = (x: number) => {
    touchStartXRef.current = x;
  };

  const handleTouchEnd = (x: number) => {
    if (touchStartXRef.current === null) return;
    const dx = x - touchStartXRef.current;
    touchStartXRef.current = null;
    if (dx < -45 && pageIndex < PAGES.length - 1) {
      setPageIndex((p) => p + 1);
    } else if (dx > 45 && pageIndex > 0) {
      setPageIndex((p) => p - 1);
    }
  };

  return (
    <div
      data-testid="onboarding-flow"
      onTouchStart={(e) => handleTouchStart(e.touches[0].clientX)}
      onTouchEnd={(e) => handleTouchEnd(e.changedTouches[0].clientX)}
      className="fixed inset-0 z-[90] flex flex-col justify-between bg-gradient-to-br from-[#0F172A] via-[#1B124A] to-[#2B1055] p-6 text-white sm:p-10"
    >
      {/* Top Right Skip */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#0082FB] to-[#A033FF]">
            <Heart className="h-4 w-4 fill-white text-white" aria-hidden="true" />
          </div>
          <span className="text-lg font-black tracking-tight text-white">LIKE</span>
        </div>

        <button
          type="button"
          data-testid="onboarding-skip-btn"
          onClick={onFinish}
          className="min-h-[38px] rounded-xl border border-white/20 bg-white/10 px-4 text-xs font-extrabold text-white hover:bg-white/20 cursor-pointer"
        >
          Skip
        </button>
      </div>

      {/* Center Card */}
      <div className="mx-auto flex w-full max-w-md flex-col items-center text-center">
        <div className="flex h-24 w-24 items-center justify-center rounded-3xl bg-gradient-to-br from-[#0082FB] to-[#A033FF] shadow-2xl shadow-[#0082FB]/30">
          <Icon className="h-12 w-12 text-white" aria-hidden="true" />
        </div>

        <span className="mt-6 rounded-full border border-white/20 bg-white/10 px-3.5 py-1 text-[11px] font-extrabold text-blue-200">
          {page.highlight}
        </span>

        <h1
          data-testid="onboarding-title"
          className="mt-4 text-3xl font-black tracking-tight text-white sm:text-4xl"
        >
          {page.title}
        </h1>

        <p className="mt-3 text-sm leading-relaxed text-slate-200 sm:text-base">
          {page.description}
        </p>
      </div>

      {/* Bottom Dots + CTA */}
      <div className="mx-auto flex w-full max-w-md flex-col items-center gap-5">
        <div className="flex items-center gap-2" role="tablist" aria-label="Onboarding pages">
          {PAGES.map((p, idx) => (
            <button
              key={p.id}
              type="button"
              aria-label={`Page ${idx + 1}: ${p.title}`}
              aria-selected={idx === pageIndex}
              onClick={() => setPageIndex(idx)}
              className={`h-2.5 rounded-full transition-all cursor-pointer ${
                idx === pageIndex
                  ? 'w-8 bg-gradient-to-r from-[#0082FB] to-[#A033FF]'
                  : 'w-2.5 bg-white/30 hover:bg-white/50'
              }`}
            />
          ))}
        </div>

        {isLast ? (
          <button
            type="button"
            data-testid="onboarding-get-started-btn"
            onClick={onFinish}
            className="inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#0082FB] to-[#A033FF] px-6 text-sm font-black text-white shadow-lg shadow-[#0082FB]/30 hover:opacity-95 cursor-pointer"
          >
            <span>Get Started</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : (
          <button
            type="button"
            data-testid="onboarding-next-btn"
            onClick={() => setPageIndex((prev) => Math.min(PAGES.length - 1, prev + 1))}
            className="inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#0082FB] to-[#A033FF] px-6 text-sm font-black text-white shadow-lg shadow-[#0082FB]/30 hover:opacity-95 cursor-pointer"
          >
            <span>Next</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}
