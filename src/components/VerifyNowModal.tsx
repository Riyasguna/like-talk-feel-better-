import { useState, type ChangeEvent, type FormEvent } from 'react';
import { Camera, CheckCircle2, ShieldCheck, Upload, X } from 'lucide-react';
import { ID_MASK_SAFETY_NOTICE, maskIdProofNumber } from '../utils/chatAndSafety';
import { compressImageFileToDataUrl } from '../utils/imageCompress';
import type { LikeAppState, ListenerApplication } from '../utils/likeAppCore';

interface VerifyNowModalProps {
  open: boolean;
  listener: ListenerApplication;
  onClose: () => void;
  onSubmitted: (state: LikeAppState) => void;
}

export function VerifyNowModal({
  open,
  listener,
  onClose,
  onSubmitted,
}: VerifyNowModalProps) {
  const [selfieUrl, setSelfieUrl] = useState(listener.selfieUrl || '');
  const [aadhaarNumber, setAadhaarNumber] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!open) return null;

  const handleSelfieUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const compressed = await compressImageFileToDataUrl(f, {
      maxDimension: 480,
      quality: 0.78,
    });
    setSelfieUrl(compressed);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!selfieUrl.trim()) {
      setErrorMsg('Please upload a clear Selfie photo.');
      return;
    }
    const cleanDigits = aadhaarNumber.replace(/\s+/g, '');
    if (cleanDigits.length < 4) {
      setErrorMsg('Please enter your Aadhaar / PAN number (at least 4 digits).');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/listeners/verify-submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          listenerId: listener.id,
          selfieUrl,
          aadhaarNumber: cleanDigits,
        }),
      });
      const data = (await res.json()) as { state?: LikeAppState; error?: string };
      if (!res.ok) {
        setErrorMsg(data.error || 'Could not submit verification.');
        return;
      }
      if (data.state) {
        onSubmitted(data.state);
      }
      onClose();
    } catch {
      setErrorMsg('Network error while submitting verification.');
    } finally {
      setSubmitting(false);
    }
  };

  const maskedPreview = aadhaarNumber.trim()
    ? maskIdProofNumber(aadhaarNumber)
    : 'XXXX XXXX 1234';

  return (
    <div
      data-testid="verify-now-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="verify-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 text-slate-900 shadow-2xl space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 id="verify-modal-title" className="text-base font-black text-slate-900">
                Verify Now (Verified Badge)
              </h2>
              <p className="text-[11px] text-slate-500">
                Earn user trust with a Verified Green Tick on your profile
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close verify dialog"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-slate-500 cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs font-bold text-slate-700">1. Upload Live Selfie</p>
            <div className="mt-2.5 flex items-center gap-3.5">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-[#0082FB]/25 bg-white">
                {selfieUrl ? (
                  <img
                    src={selfieUrl}
                    alt="Selfie preview"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <Camera className="h-6 w-6 text-slate-400" aria-hidden="true" />
                )}
              </div>
              <label className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[#0082FB]/30 bg-[#0082FB]/10 px-4 text-xs font-bold text-[#0082FB] cursor-pointer">
                <Upload className="h-4 w-4" aria-hidden="true" />
                <span>{selfieUrl ? 'Change Selfie' : 'Upload Selfie'}</span>
                <input
                  data-testid="verify-selfie-input"
                  type="file"
                  accept="image/*"
                  onChange={(e) => void handleSelfieUpload(e)}
                  className="sr-only"
                />
              </label>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-2">
            <label
              htmlFor="verify-aadhaar-input"
              className="block text-xs font-bold text-slate-700"
            >
              2. Aadhaar / PAN Number (Auto-Blurred)
            </label>
            <input
              id="verify-aadhaar-input"
              data-testid="verify-aadhaar-input"
              type="text"
              value={aadhaarNumber}
              onChange={(e) => setAadhaarNumber(e.target.value)}
              placeholder="Enter Aadhaar or PAN number"
              className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-bold text-slate-900 focus:border-[#0082FB] focus:outline-none"
            />
            <div className="rounded-xl border border-[#0082FB]/20 bg-[#0082FB]/5 px-3 py-2 text-xs">
              <p className="font-black text-[#0082FB] tabular-nums">
                Blurred Preview: {maskedPreview}
              </p>
              <p className="mt-0.5 text-[11px] font-semibold text-slate-600">
                {ID_MASK_SAFETY_NOTICE}
              </p>
            </div>
          </div>

          {errorMsg && (
            <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-600">
              {errorMsg}
            </p>
          )}

          <button
            type="submit"
            data-testid="verify-submit-btn"
            disabled={submitting}
            className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0082FB] to-[#A033FF] text-xs font-extrabold text-white hover:opacity-95 disabled:opacity-50 cursor-pointer"
          >
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            <span>{submitting ? 'Submitting...' : 'Submit Verification'}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
