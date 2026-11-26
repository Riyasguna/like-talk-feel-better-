import { ArrowLeft, Mail, ShieldCheck } from 'lucide-react';
import type { LanguageCode } from '../utils/likeAppCore';
import { getPrivacyPolicyDocument } from '../utils/privacyPolicyContent';

interface PrivacyPolicyModalProps {
  open: boolean;
  language: LanguageCode;
  onLanguageChange: (lang: LanguageCode) => void;
  onClose: () => void;
}

export function PrivacyPolicyModal({
  open,
  language,
  onLanguageChange,
  onClose,
}: PrivacyPolicyModalProps) {
  if (!open) return null;

  const doc = getPrivacyPolicyDocument(language);
  const isTamil = doc.lang === 'ta';

  return (
    <div
      data-testid="privacy-policy-page"
      role="dialog"
      aria-modal="true"
      aria-label={doc.pageTitle}
      className="fixed inset-0 z-[95] flex flex-col bg-slate-50 text-slate-900"
    >
      {/* Sticky Purple Gradient Header */}
      <header className="sticky top-0 z-10 bg-gradient-to-r from-[#0082FB] via-[#5F45FA] to-[#A033FF] text-white shadow-md shadow-[#0082FB]/15">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              data-testid="privacy-policy-back-btn"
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
            aria-label="Privacy Policy Language"
            className="flex shrink-0 items-center gap-1 rounded-xl bg-white/15 p-1 backdrop-blur-xs"
          >
            <button
              type="button"
              data-testid="privacy-lang-en"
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
              data-testid="privacy-lang-ta"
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

      {/* Scrollable Full Privacy Policy Content */}
      <main className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-4xl space-y-5 px-4 py-6 pb-12 sm:px-6">
          {/* Summary Banner */}
          <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="flex items-start gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#0082FB]/10 text-[#0082FB]">
                <ShieldCheck className="h-5 w-5" aria-hidden="true" />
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

            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              {doc.highlights.map((item) => (
                <div
                  key={item.title}
                  className="rounded-2xl border border-slate-200 bg-slate-50 p-4"
                >
                  <p className="text-xs font-extrabold text-slate-900">{item.title}</p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    {item.detail}
                  </p>
                </div>
              ))}
            </div>
          </section>

          {/* All 9 Required Policy Sections */}
          <div className="space-y-4">
            {doc.sections.map((section) => (
              <section
                key={section.id}
                data-testid={`privacy-section-${section.id}`}
                className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs"
              >
                <h3 className="text-base font-extrabold text-slate-900 sm:text-lg">
                  <span className="mr-2 font-mono text-xs font-bold text-[#0082FB] tabular-nums">
                    {section.number}.
                  </span>
                  {section.title}
                </h3>

                <div className="mt-2.5 space-y-2.5 text-sm leading-relaxed text-slate-600">
                  {section.paragraphs.map((paragraph, index) => (
                    <p key={index}>{paragraph}</p>
                  ))}
                </div>

                {section.bullets && section.bullets.length > 0 && (
                  <ul className="mt-3 space-y-2 border-t border-slate-100 pt-3 pl-4 list-disc text-xs leading-relaxed text-slate-600 sm:text-sm marker:text-[#0082FB]">
                    {section.bullets.map((bullet, idx) => (
                      <li key={idx}>{bullet}</li>
                    ))}
                  </ul>
                )}

                {section.id === 'contact-us' && (
                  <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-4">
                    <a
                      data-testid="privacy-contact-email-link"
                      href={`mailto:${doc.contactEmail}?subject=${encodeURIComponent(
                        `${doc.appName} — Privacy Inquiry`,
                      )}`}
                      className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0082FB] to-[#A033FF] px-5 text-xs font-extrabold text-white hover:opacity-95"
                    >
                      <Mail className="h-4 w-4" aria-hidden="true" />
                      <span>{doc.emailCtaLabel}</span>
                    </a>
                  </div>
                )}
              </section>
            ))}
          </div>

          <footer className="pt-2 text-center text-xs font-semibold text-slate-500">
            {doc.footerNote}
          </footer>
        </div>
      </main>
    </div>
  );
}
