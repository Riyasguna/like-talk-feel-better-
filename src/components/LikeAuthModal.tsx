import {
  useEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import { signInWithPopup } from 'firebase/auth';
import { ArrowLeft, MessageSquare, Phone, ShieldCheck, X } from 'lucide-react';
import { auth, ensureBrowserLocalPersistence, googleProvider } from '../firebase';
import type { LikeAppCopy } from '../i18n/likeAppCopy';
import { isValidTenDigitPhone, normalizeTenDigitPhone, type LikeUser } from '../utils/likeAppCore';

interface LikeAuthModalProps {
  open: boolean;
  copy: LikeAppCopy;
  onClose: () => void;
  onAuthenticated: (result: { user: LikeUser; isNewUser: boolean }) => void;
  onOpenPrivacyPolicy?: () => void;
  onOpenTerms?: () => void;
}

export function LikeAuthModal({
  open,
  copy,
  onClose,
  onAuthenticated,
  onOpenPrivacyPolicy,
  onOpenTerms,
}: LikeAuthModalProps) {
  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const [phoneDigits, setPhoneDigits] = useState('');
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [smsPreviewCode, setSmsPreviewCode] = useState<string | null>(null);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const otpInputRefs = useRef<(HTMLInputElement | null)[]>([]);
  const autoSubmittedCodeRef = useRef<string>('');

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    setStep('phone');
    setOtpDigits(['', '', '', '', '', '']);
    setSmsPreviewCode(null);
    autoSubmittedCodeRef.current = '';
  }, [open]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = window.setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(t);
  }, [resendCooldown]);

  const verifyOtpCode = async (code: string) => {
    if (verifying || code.length !== 6) return;
    setErrorMsg(null);
    setVerifying(true);
    try {
      const cleanPhone = normalizeTenDigitPhone(phoneDigits);
      const res = await fetch('/api/auth/phone/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: cleanPhone,
          otp: code,
        }),
      });
      const data = (await res.json()) as {
        user?: LikeUser;
        isNewUser?: boolean;
        error?: string;
      };
      if (!res.ok || !data.user) {
        setErrorMsg(data.error || 'OTP verification failed.');
        return;
      }
      onAuthenticated({ user: data.user, isNewUser: Boolean(data.isNewUser) });
    } catch {
      setErrorMsg('Invalid OTP code. Please check the 6 digits and try again.');
    } finally {
      setVerifying(false);
    }
  };

  // Auto verify OTP and Login as soon as 6 digits are entered
  useEffect(() => {
    if (!open || step !== 'otp') return;
    const code = otpDigits.join('');
    if (code.length === 6 && autoSubmittedCodeRef.current !== code && !verifying) {
      autoSubmittedCodeRef.current = code;
      void verifyOtpCode(code);
    }
    if (code.length < 6) {
      autoSubmittedCodeRef.current = '';
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [otpDigits, step, open]);

  if (!open) return null;

  const sendOtp = async () => {
    const cleanPhone = normalizeTenDigitPhone(phoneDigits);
    if (!isValidTenDigitPhone(cleanPhone)) {
      setErrorMsg('Please enter a valid 10-digit Mobile Number.');
      return;
    }

    setErrorMsg(null);
    setSendingOtp(true);
    setSmsPreviewCode(null);

    try {
      const res = await fetch('/api/auth/phone/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: cleanPhone }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        otpPreview?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setErrorMsg(data.error || 'Failed to send SMS OTP.');
        return;
      }
      if (data.otpPreview) {
        setSmsPreviewCode(data.otpPreview);
      }

      setOtpDigits(['', '', '', '', '', '']);
      autoSubmittedCodeRef.current = '';
      setStep('otp');
      setResendCooldown(30);
      window.setTimeout(() => otpInputRefs.current[0]?.focus(), 60);
    } finally {
      setSendingOtp(false);
    }
  };

  const handleSendSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await sendOtp();
  };

  const handleOtpChange = (index: number, rawValue: string) => {
    const clean = rawValue.replace(/\D/g, '');
    if (!clean) {
      const next = [...otpDigits];
      next[index] = '';
      setOtpDigits(next);
      return;
    }
    if (clean.length > 1) {
      const chars = clean.slice(0, 6).split('');
      const next = ['', '', '', '', '', ''];
      chars.forEach((ch, idx) => {
        next[idx] = ch;
      });
      setOtpDigits(next);
      otpInputRefs.current[Math.min(chars.length, 5)]?.focus();
      return;
    }
    const next = [...otpDigits];
    next[index] = clean;
    setOtpDigits(next);
    if (index < 5) {
      otpInputRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otpDigits[index] && index > 0) {
      const next = [...otpDigits];
      next[index - 1] = '';
      setOtpDigits(next);
      otpInputRefs.current[index - 1]?.focus();
    }
  };

  const handleOtpPaste = (e: ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;
    e.preventDefault();
    const next = ['', '', '', '', '', ''];
    pasted.split('').forEach((ch, idx) => {
      next[idx] = ch;
    });
    setOtpDigits(next);
    otpInputRefs.current[Math.min(pasted.length, 5)]?.focus();
  };

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    setGoogleLoading(true);
    try {
      await ensureBrowserLocalPersistence();
      const cred = await signInWithPopup(auth, googleProvider);
      const res = await fetch('/api/auth/google', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          googleUid: cred.user.uid,
          name: cred.user.displayName || 'Like User',
          photoUrl: cred.user.photoURL || undefined,
          internalEmail: cred.user.email || undefined,
        }),
      });
      const data = (await res.json()) as {
        user?: LikeUser;
        isNewUser?: boolean;
        error?: string;
      };
      if (!res.ok || !data.user) {
        setErrorMsg(data.error || 'Google login failed.');
        return;
      }
      onAuthenticated({ user: data.user, isNewUser: Boolean(data.isNewUser) });
    } catch (err) {
      const code =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      if (code.includes('popup-closed-by-user')) {
        setErrorMsg('Google sign-in popup was closed before completing.');
      } else {
        setErrorMsg('Unable to complete Google sign-in on this window. Please try Phone OTP.');
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <div
      data-testid="auth-modal"
      role="dialog"
      aria-modal="true"
      aria-label={copy.auth.title}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
    >
      <div className="relative w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 text-slate-900 shadow-2xl sm:p-7">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close login modal"
          className="absolute right-4 top-4 inline-flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-500 hover:bg-slate-200 hover:text-slate-900 cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>

        <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">
          {copy.auth.title}
        </h2>
        <p className="mt-1 text-sm text-slate-500">{copy.auth.subtitle}</p>

        {errorMsg && (
          <div
            role="alert"
            data-testid="auth-error-banner"
            className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
          >
            {errorMsg}
          </div>
        )}

        {/* Option 1: Phone Number Login with OTP */}
        {step === 'phone' ? (
          <form onSubmit={handleSendSubmit} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="like-phone-input"
                className="block text-xs font-semibold text-slate-700"
              >
                {copy.auth.phoneLabel}
              </label>
              <div className="mt-1.5 flex items-center rounded-xl border border-slate-200 bg-slate-50 focus-within:border-[#0082FB] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#0082FB]/20">
                <span className="flex h-12 items-center border-r border-slate-200 px-3.5 text-sm font-bold text-[#0082FB] select-none">
                  +91
                </span>
                <input
                  id="like-phone-input"
                  data-testid="phone-input"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel-national"
                  maxLength={10}
                  value={phoneDigits}
                  onChange={(e) =>
                    setPhoneDigits(e.target.value.replace(/\D/g, '').slice(0, 10))
                  }
                  placeholder={copy.auth.phonePlaceholder}
                  className="h-12 w-full bg-transparent px-3.5 text-base font-bold tracking-wider text-slate-900 placeholder:text-slate-400 focus:outline-none tabular-nums"
                />
              </div>
            </div>

            <button
              type="submit"
              data-testid="send-otp-btn"
              disabled={sendingOtp}
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0082FB] to-[#A033FF] px-5 py-3 text-sm font-bold text-white shadow-md shadow-[#0082FB]/20 transition-opacity hover:opacity-95 disabled:opacity-60 cursor-pointer"
            >
              <Phone className="h-4 w-4" aria-hidden="true" />
              <span>{sendingOtp ? copy.auth.sendingOtp : copy.auth.sendOtp}</span>
            </button>
          </form>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void verifyOtpCode(otpDigits.join(''));
            }}
            className="mt-5 space-y-4"
          >
            <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
              <span className="text-slate-600">
                {copy.auth.otpSentTo}{' '}
                <strong className="text-slate-900 tabular-nums">
                  +91 {normalizeTenDigitPhone(phoneDigits)}
                </strong>
              </span>
              <button
                type="button"
                onClick={() => {
                  setStep('phone');
                  setErrorMsg(null);
                  setSmsPreviewCode(null);
                }}
                className="inline-flex items-center gap-1 font-bold text-[#0082FB] hover:underline cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>{copy.auth.changeNumber}</span>
              </button>
            </div>

            {smsPreviewCode && (
              <div
                data-testid="sms-otp-banner"
                className="flex items-center justify-between gap-2 rounded-xl border border-[#0082FB]/30 bg-[#0082FB]/10 px-3.5 py-2 text-xs text-[#0082FB]"
              >
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <MessageSquare className="h-3.5 w-3.5 text-[#0082FB]" />
                  <span>{copy.auth.smsHintTitle}:</span>
                </span>
                <strong className="font-mono text-sm tracking-widest text-slate-900">
                  {smsPreviewCode}
                </strong>
              </div>
            )}

            <div>
              <p className="text-xs font-semibold text-slate-700">
                {copy.auth.otpLabel}
              </p>
              <div className="mt-2 grid grid-cols-6 gap-2">
                {otpDigits.map((digit, index) => (
                  <input
                    key={index}
                    ref={(el) => {
                      otpInputRefs.current[index] = el;
                    }}
                    data-testid={`otp-digit-${index}`}
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    aria-label={`OTP digit ${index + 1}`}
                    value={digit}
                    onChange={(e) => handleOtpChange(index, e.target.value)}
                    onKeyDown={(e) => handleOtpKeyDown(index, e)}
                    onPaste={handleOtpPaste}
                    className="h-12 w-full rounded-xl border border-slate-200 bg-slate-50 text-center text-lg font-extrabold text-slate-900 focus:border-[#0082FB] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0082FB]/20 tabular-nums"
                  />
                ))}
              </div>
            </div>

            <button
              type="submit"
              data-testid="verify-otp-btn"
              disabled={verifying || otpDigits.join('').length !== 6}
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0082FB] to-[#A033FF] px-5 py-3 text-sm font-bold text-white disabled:opacity-60 cursor-pointer"
            >
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              <span>
                {verifying ? copy.auth.autoVerifying : copy.auth.verifyOtp}
              </span>
            </button>

            <div className="text-center">
              <button
                type="button"
                disabled={resendCooldown > 0 || sendingOtp}
                onClick={() => void sendOtp()}
                className="text-xs font-bold text-[#0082FB] hover:underline disabled:text-slate-400 cursor-pointer"
              >
                {resendCooldown > 0
                  ? `${copy.auth.resendIn} ${resendCooldown}s`
                  : copy.auth.resendOtp}
              </button>
            </div>
          </form>
        )}

        <div className="my-5 flex items-center gap-3">
          <span className="h-px flex-1 bg-slate-200" aria-hidden="true" />
          <span className="text-xs font-semibold text-slate-400">
            {copy.auth.orDivider}
          </span>
          <span className="h-px flex-1 bg-slate-200" aria-hidden="true" />
        </div>

        {/* Option 2: Google Login */}
        <button
          type="button"
          data-testid="google-signin-btn"
          disabled={googleLoading}
          onClick={() => void handleGoogleSignIn()}
          className="inline-flex min-h-[48px] w-full items-center justify-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-5 py-3 text-sm font-bold text-slate-800 transition-colors hover:bg-slate-100 disabled:opacity-60 cursor-pointer"
        >
          <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#EA4335"
              d="M12 10.2v3.9h5.4c-.2 1.2-1.4 3.6-5.4 3.6-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.1 14.6 2.2 12 2.2 6.6 2.2 2.2 6.6 2.2 12s4.4 9.8 9.8 9.8c5.7 0 9.4-4 9.4-9.6 0-.6-.1-1.1-.2-1.6H12z"
            />
          </svg>
          <span>
            {googleLoading ? copy.auth.signingInGoogle : copy.auth.googleButton}
          </span>
        </button>

        {(onOpenPrivacyPolicy || onOpenTerms) && (
          <div className="mt-5 border-t border-slate-100 pt-3.5 text-center text-xs text-slate-500">
            <span>{copy.auth.privacyPolicyAgree} </span>
            {onOpenPrivacyPolicy && (
              <button
                type="button"
                data-testid="auth-privacy-policy-link"
                onClick={onOpenPrivacyPolicy}
                className="inline-flex min-h-[36px] items-center font-extrabold text-[#0082FB] underline underline-offset-2 hover:text-[#A033FF] cursor-pointer"
              >
                {copy.profile.privacyPolicy}
              </button>
            )}
            {onOpenPrivacyPolicy && onOpenTerms && (
              <span className="mx-1.5 text-slate-300" aria-hidden="true">
                ·
              </span>
            )}
            {onOpenTerms && (
              <button
                type="button"
                data-testid="auth-terms-link"
                onClick={onOpenTerms}
                className="inline-flex min-h-[36px] items-center font-extrabold text-[#6D28D9] underline underline-offset-2 hover:text-[#A033FF] cursor-pointer"
              >
                {copy.profile.termsConditions}
              </button>
            )}
          </div>
        )}

        <div id="like-recaptcha-container" />
      </div>
    </div>
  );
}
