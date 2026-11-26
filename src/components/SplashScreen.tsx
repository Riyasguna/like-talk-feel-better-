import { useEffect } from 'react';
import { Heart } from 'lucide-react';

interface SplashScreenProps {
  onComplete: () => void;
}

export function SplashScreen({ onComplete }: SplashScreenProps) {
  useEffect(() => {
    const timer = window.setTimeout(() => {
      onComplete();
    }, 2000);
    return () => window.clearTimeout(timer);
  }, [onComplete]);

  return (
    <div
      data-testid="splash-screen"
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-gradient-to-br from-[#0082FB] via-[#5F45FA] to-[#A033FF] px-6 text-white select-none"
    >
      <div className="flex flex-col items-center text-center animate-fade-in">
        <div className="flex h-24 w-24 items-center justify-center rounded-3xl border border-white/25 bg-white/15 shadow-2xl backdrop-blur-md">
          <Heart className="h-12 w-12 fill-white text-white" aria-hidden="true" />
        </div>
        <h1 className="mt-6 text-4xl font-black tracking-tight text-white">LIKE</h1>
        <p className="mt-2 text-base font-bold tracking-wide text-white/90">
          Talk &amp; Feel Better
        </p>
      </div>
    </div>
  );
}
