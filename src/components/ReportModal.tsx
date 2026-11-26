import { useState, type FormEvent } from 'react';
import { Flag, X } from 'lucide-react';
import { REPORT_REASONS } from '../utils/chatAndSafety';
import { submitReportDoc } from '../utils/firebaseData';
import type { LikeAppState, ReportReason, SafetyReportRecord } from '../utils/likeAppCore';

interface ReportModalProps {
  open: boolean;
  reporterId: string;
  reportedId: string;
  reportedName: string;
  source: 'profile' | 'history' | 'chat';
  onClose: () => void;
  onSubmitted: (state: LikeAppState) => void;
}

export function ReportModal({
  open,
  reporterId,
  reportedId,
  reportedName,
  source,
  onClose,
  onSubmitted,
}: ReportModalProps) {
  const [reason, setReason] = useState<ReportReason>('Abuse');
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [doneMsg, setDoneMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reporterId,
          reportedId,
          source,
          reason,
          details: details.trim(),
        }),
      });
      const data = (await res.json()) as {
        report?: SafetyReportRecord;
        state?: LikeAppState;
        error?: string;
      };
      if (!res.ok) {
        setErrorMsg(data.error || 'Could not submit report.');
        return;
      }
      if (data.state) {
        onSubmitted(data.state);
      }
      if (data.report) {
        void submitReportDoc({
          reportId: data.report.id,
          reporterId: data.report.reporterId,
          reportedId: data.report.reportedId,
          reportedName: data.report.reportedName,
          source: data.report.source,
          reason: data.report.reason,
          details: data.report.details,
        });
      }
      setDoneMsg('Report submitted to LIKE Admin team.');
      window.setTimeout(() => {
        setDoneMsg(null);
        setDetails('');
        onClose();
      }, 900);
    } catch {
      setErrorMsg('Network error while submitting report.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      data-testid="report-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-modal-title"
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/65 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 text-slate-900 shadow-2xl space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
              <Flag className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2 id="report-modal-title" className="text-base font-black text-slate-900">
                Report {reportedName}
              </h2>
              <p className="text-[11px] text-slate-500">
                Reports are confidentially reviewed by Admin.
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close report dialog"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-slate-500 cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="report-reason-select"
              className="block text-xs font-bold text-slate-700"
            >
              Reason
            </label>
            <select
              id="report-reason-select"
              data-testid="report-reason-select"
              value={reason}
              onChange={(e) => setReason(e.target.value as ReportReason)}
              className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-900 focus:border-[#0082FB] focus:bg-white focus:outline-none"
            >
              {REPORT_REASONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="report-details-input"
              className="block text-xs font-bold text-slate-700"
            >
              Details
            </label>
            <textarea
              id="report-details-input"
              data-testid="report-details-input"
              rows={3}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Describe what happened..."
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-900 focus:border-[#0082FB] focus:bg-white focus:outline-none"
            />
          </div>

          {errorMsg && (
            <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-600">
              {errorMsg}
            </p>
          )}
          {doneMsg && (
            <p className="rounded-xl border border-[#0082FB]/25 bg-[#0082FB]/10 px-3 py-2 text-xs font-bold text-[#0082FB]">
              {doneMsg}
            </p>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 text-xs font-extrabold text-slate-700 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              data-testid="report-submit-btn"
              disabled={submitting}
              className="min-h-[44px] rounded-xl bg-rose-600 text-xs font-extrabold text-white hover:bg-rose-500 disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'Sending...' : 'Submit Report'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
