import { useEffect, useState, type ComponentType } from 'react';
import {
  ArrowLeft,
  Ban,
  CheckCircle2,
  EyeOff,
  FileText,
  HeartHandshake,
  Lock,
  Scale,
  ShieldCheck,
  Smartphone,
  Stethoscope,
  Trash2,
  UserCheck,
  Wallet,
} from 'lucide-react';
import type { LanguageCode } from '../utils/likeAppCore';
import {
  getTermsDocument,
  readAcceptedTermsState,
  saveAcceptedTermsState,
  type TermsSectionId,
} from '../utils/termsContent';

interface TermsAndConditionsModalProps {
  open: boolean;
  language: LanguageCode;
  onLanguageChange: (lang: LanguageCode) => void;
  onClose: () => void;
  onAccepted?: () => void;
}

const SECTION_ICONS: Record<
  TermsSectionId,
  ComponentType<{ className?: string; 'aria-hidden'?: boolean }>
> = {
  'about-like': HeartHandshake,
  'adults-18-plus': UserCheck,
  'host-verification': ShieldCheck,
  'not-medical-service': Stethoscope,
  'otp-login': Smartphone,
  'chat-privacy': Lock,
  'wallet-cashfree-payments': Wallet,
  'no-refund': Ban,
  'user-rules': Scale,
  'data-deletion': Trash2,
  'no-data-selling': EyeOff,
};

export function TermsAndConditionsModal({
  open,
  language,
  onLanguageChange,
  onClose,
  onAccepted,
}: TermsAndConditionsModalProps) {
  const [agreed, setAgreed] = useState<boolean>(
    () => readAcceptedTermsState().accepted,
  );
  const [acceptedFeedback, setAcceptedFeedback] = useState(false);

  useEffect(() => {
    if (!open) return;
    setAgreed(readAcceptedTermsState().accepted);
    setAcceptedFeedback(false);
  }, [open]);

  if (!open) return null;

  const doc = getTermsDocument(language);
  const isTamil = doc.lang === 'ta';

  const handleAccept = () => {
    if (!agreed) return;
    saveAcceptedTermsState();
    setAcceptedFeedback(true);
    onAccepted?.();
    onClose();
  };

  return (
    <div
      data-testid="terms-conditions-page"
      role="dialog"
      aria-modal="true"
      aria-label={doc.pageTitle}
      className="fixed inset-0 z-[95] flex flex-col bg-[#F8FAFC] text-slate-900"
    >
      {/* Sticky Purple Gradient Header matching LIKE Theme */}
      <header
        data-testid="terms-gradient-header"
        className="sticky top-0 z-10 bg-gradient-to-r from-[#0082FB] via-[#5F45FA] to-[#A033FF] text-white shadow-md shadow-[#0082FB]/15"
      >
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              data-testid="terms-back-btn"
              onClick={onClose}
              aria-label={doc.backLabel}
              className="inline-flex h-11 min-w-[44px] items-center justify-center gap-1.5 rounded-xl bg-white/15 px-3 text-xs font-extrabold text-white backdrop-blur-xs hover:bg-white/25 cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline whitespace-nowrap">{doc.backLabel}</span>
            </button>

            <div className="min-w-0">
              <h1 className="truncate text-base font-extrabold tracking-tight text-white sm:text-lg">
                {doc.pageTitle}
              </h1>
              <p className="truncate text-[11px] font-semibold text-white/85">
                {doc.appName}
              </p>
            </div>
          </div>

          {/* English + Tamil Toggle */}
          <div
            role="group"
            aria-label="Terms Language"
            className="flex shrink-0 items-center gap-1 rounded-xl bg-white/15 p-1 backdrop-blur-xs"
          >
            <button
              type="button"
              data-testid="terms-lang-en"
              aria-pressed={!isTamil}
              onClick={() => onLanguageChange('en')}
              className={`min-h-[36px] rounded-lg px-3 text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                !isTamil
                  ? 'bg-white text-[#0082FB] shadow-xs'
                  : 'text-white/90 hover:text-white'
              }`}
            >
              English
            </button>
            <button
              type="button"
              data-testid="terms-lang-ta"
              aria-pressed={isTamil}
              onClick={() => onLanguageChange('ta')}
              className={`min-h-[36px] rounded-lg px-3 text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                isTamil
                  ? 'bg-white text-[#A033FF] shadow-xs'
                  : 'text-white/90 hover:text-white'
              }`}
            >
              தமிழ்
            </button>
          </div>
        </div>
      </header>

      {/* Scrollable Terms & Conditions Content */}
      <main className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-4xl space-y-4 px-4 py-6 pb-12 sm:px-6">
          {/* Intro Summary Card */}
          <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="flex items-start gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#0082FB]/12 to-[#A033FF]/15 text-[#6D28D9]">
                <FileText className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0 space-y-1">
                <p className="text-xs font-bold text-[#0082FB]">
                  {doc.appName} <span aria-hidden="true">·</span> {doc.lastUpdated}
                </p>
                <h2 className="text-xl font-black tracking-tight text-slate-900 sm:text-2xl">
                  {doc.pageTitle}
                </h2>
                <p className="max-w-2xl text-sm leading-relaxed text-slate-600">
                  {doc.subtitle}
                </p>
              </div>
            </div>
          </section>

          {/* All 11 Required Terms Sections */}
          <div className="space-y-3.5">
            {doc.sections.map((section) => {
              const SectionIcon = SECTION_ICONS[section.id];
              return (
                <section
                  key={section.id}
                  data-testid={`terms-section-${section.id}`}
                  className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs"
                >
                  <div className="flex items-start gap-3.5">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0082FB]/10 text-[#0082FB]">
                      <SectionIcon className="h-5 w-5" aria-hidden={true} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="text-base font-extrabold text-slate-900 sm:text-lg">
                        <span className="mr-2 font-mono text-xs font-bold text-[#6D28D9] tabular-nums">
                          {section.number}.
                        </span>
                        {section.title}
                      </h3>

                      <div className="mt-2 space-y-2 text-sm leading-relaxed text-slate-600">
                        {section.paragraphs.map((paragraph, idx) => (
                          <p key={idx}>{paragraph}</p>
                        ))}
                      </div>
                    </div>
                  </div>
                </section>
              );
            })}
          </div>

          {/* Bottom Agreement Checkbox + Accept Action Card */}
          <section
            data-testid="terms-agreement-card"
            className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-4"
          >
            <label
              htmlFor="terms-agree-checkbox"
              className="flex min-h-[44px] items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 cursor-pointer hover:border-[#0082FB]/40"
            >
              <input
                id="terms-agree-checkbox"
                data-testid="terms-agree-checkbox"
                type="checkbox"
                checked={agreed}
                onChange={(e) => {
                  setAgreed(e.target.checked);
                  setAcceptedFeedback(false);
                }}
                className="h-5 w-5 shrink-0 rounded border-slate-300 accent-[#6D28D9] cursor-pointer"
              />
              <span className="text-sm font-bold text-slate-900 select-none">
                {doc.agreeCheckboxLabel}
              </span>
            </label>

            <div className="flex flex-wrap items-center justify-between gap-3">
              {acceptedFeedback ? (
                <p className="inline-flex items-center gap-1.5 text-xs font-extrabold text-emerald-700">
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  <span>{doc.acceptedBadgeLabel}</span>
                </p>
              ) : (
                <p className="text-xs font-semibold text-slate-500">
                  {doc.appName}
                </p>
              )}

              <button
                type="button"
                data-testid="terms-accept-btn"
                disabled={!agreed}
                onClick={handleAccept}
                className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0082FB] to-[#A033FF] px-6 text-sm font-extrabold text-white shadow-md shadow-[#0082FB]/20 transition-opacity hover:opacity-95 disabled:opacity-45 disabled:cursor-not-allowed sm:w-auto sm:min-w-[180px] cursor-pointer"
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                <span>{doc.acceptButtonLabel}</span>
              </button>
            </div>
          </section>

          <footer className="pt-2 text-center text-xs font-semibold text-slate-500">
            {doc.footerNote}
          </footer>
        </div>
      </main>
    </div>
  );
}
