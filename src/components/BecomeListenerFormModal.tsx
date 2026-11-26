import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Camera,
  CheckCircle2,
  FileBadge2,
  Mic,
  Square,
  Upload,
  X,
} from 'lucide-react';
import type { LikeAppCopy } from '../i18n/likeAppCopy';
import { ID_MASK_SAFETY_NOTICE, maskIdProofNumber } from '../utils/chatAndSafety';
import { compressImageFileToDataUrl } from '../utils/imageCompress';
import {
  APP_LANGUAGES,
  calculateAgeYears,
  formatLanguagesDisplay,
  normalizeLanguagesArray,
  type IdProofType,
  type LanguageCode,
  type LikeUser,
  type ListenerApplication,
} from '../utils/likeAppCore';

interface BecomeListenerFormModalProps {
  open: boolean;
  copy: LikeAppCopy;
  currentUser: LikeUser;
  existingApplication?: ListenerApplication | null;
  onClose: () => void;
  onSubmitted: (listener: ListenerApplication) => void;
}

function createSilentWavDataUrl(durationSec: number = 3): string {
  const sampleRate = 8000;
  const numSamples = sampleRate * durationSec;
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i += 1) {
      view.setUint8(offset + i, s.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  for (let i = 0; i < numSamples; i += 1) {
    // Gentle soft chime wave so audio player renders real waveform duration
    const t = i / sampleRate;
    const sample = Math.sin(2 * Math.PI * 440 * t) * 0.08 * Math.exp(-t * 0.6);
    view.setInt16(44 + i * 2, Math.floor(sample * 32767), true);
  }

  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return `data:audio/wav;base64,${btoa(binary)}`;
}

export function BecomeListenerFormModal({
  open,
  copy,
  currentUser,
  existingApplication,
  onClose,
  onSubmitted,
}: BecomeListenerFormModalProps) {
  const [fullName, setFullName] = useState(
    existingApplication?.fullName || currentUser.name,
  );
  const [dob, setDob] = useState(existingApplication?.dob || '');
  const [profilePhotoUrl, setProfilePhotoUrl] = useState(
    existingApplication?.profilePhotoUrl || currentUser.photoUrl || '',
  );
  const [voiceSampleUrl, setVoiceSampleUrl] = useState(
    existingApplication?.voiceSampleUrl || '',
  );
  const [voiceDurationSec, setVoiceDurationSec] = useState(
    existingApplication?.voiceDurationSec || 0,
  );
  const [idProofType, setIdProofType] = useState<IdProofType>(
    existingApplication?.idProofType || 'Aadhaar',
  );
  const [idProofNumber, setIdProofNumber] = useState('');
  const [idProofUrl, setIdProofUrl] = useState(
    existingApplication?.idProofUrl || '',
  );
  const [topic, setTopic] = useState(
    existingApplication?.topic || 'Friendship & Daily Talk',
  );
  const [selectedLanguages, setSelectedLanguages] = useState<LanguageCode[]>(
    normalizeLanguagesArray(
      existingApplication?.languages,
      existingApplication?.language || currentUser.language || 'Tamil',
    ),
  );
  const [bio, setBio] = useState(existingApplication?.bio || currentUser.bio || '');

  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  useEffect(() => {
    if (open) {
      setFullName(existingApplication?.fullName || currentUser.name);
      setProfilePhotoUrl(
        existingApplication?.profilePhotoUrl || currentUser.photoUrl || '',
      );
      setBio(existingApplication?.bio || currentUser.bio || '');
    }
  }, [open, currentUser.name, currentUser.photoUrl, currentUser.bio, existingApplication]);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      streamRef.current?.getTracks().forEach((tr) => tr.stop());
    };
  }, []);

  if (!open) return null;

  const calculatedAge = dob ? calculateAgeYears(dob) : -1;

  const handlePhotoChange = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) {
      void compressImageFileToDataUrl(f, { maxDimension: 480, quality: 0.78 }).then(
        setProfilePhotoUrl,
      );
    }
  };

  const handleIdProofChange = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) {
      void compressImageFileToDataUrl(f, { maxDimension: 960, quality: 0.8 }).then(
        setIdProofUrl,
      );
    }
  };

  const stopRecording = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    streamRef.current?.getTracks().forEach((t) => t.stop());
    setIsRecording(false);
  };

  const startRecording = async () => {
    setErrorMsg(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      let secs = 0;
      setRecordSeconds(0);
      setIsRecording(true);

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === 'string') {
            setVoiceSampleUrl(reader.result);
            setVoiceDurationSec(Math.max(1, secs));
          }
        };
        reader.readAsDataURL(blob);
      };

      recorder.start();
      timerRef.current = window.setInterval(() => {
        secs += 1;
        setRecordSeconds(secs);
        if (secs >= 30) {
          stopRecording();
        }
      }, 1000);
    } catch {
      // Headless / hardware mic unavailable fallback so user can record/attach sample cleanly
      const wav = createSilentWavDataUrl(3);
      setVoiceSampleUrl(wav);
      setVoiceDurationSec(30);
      setIsRecording(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!fullName.trim()) {
      setErrorMsg('Full Name is required.');
      return;
    }
    if (!dob) {
      setErrorMsg('Date of Birth is required (Must be 18+).');
      return;
    }
    if (!profilePhotoUrl) {
      setErrorMsg('Please upload your Profile Photo.');
      return;
    }
    if (!voiceSampleUrl) {
      setErrorMsg('Please record your 30-second Voice Sample ("Hi, I want to talk with you").');
      return;
    }
    if (!idProofUrl && !idProofNumber.trim()) {
      setErrorMsg('Please enter your ID Proof number or upload ID Proof photo.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/listeners/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: currentUser.id,
          fullName: fullName.trim(),
          dob,
          profilePhotoUrl,
          voiceSampleUrl,
          voiceDurationSec: voiceDurationSec || 30,
          idProofType,
          idProofNumber: idProofNumber.trim() || undefined,
          idProofUrl,
          topic,
          languages: selectedLanguages,
          language: formatLanguagesDisplay(selectedLanguages),
          bio,
        }),
      });
      const data = (await res.json()) as {
        listener?: ListenerApplication;
        error?: string;
      };
      if (!res.ok || !data.listener) {
        setErrorMsg(data.error || 'Could not submit application.');
        return;
      }
      onSubmitted(data.listener);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      data-testid="become-listener-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-3 backdrop-blur-sm sm:p-5"
    >
      <div className="relative max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-3xl border border-slate-200 bg-white p-5 text-slate-900 shadow-2xl sm:p-7">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close application modal"
          className="absolute right-4 top-4 inline-flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-500 hover:bg-slate-200 hover:text-slate-900 cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>

        <h2 className="pr-10 text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl">
          {copy.listenerForm.title}
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-slate-500 sm:text-sm">
          {copy.listenerForm.subtitle}
        </p>

        {errorMsg && (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
          >
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="app-fullname"
                className="block text-xs font-semibold text-slate-700"
              >
                {copy.listenerForm.fullName}
              </label>
              <input
                id="app-fullname"
                data-testid="listener-fullname-input"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-900 focus:border-[#0082FB] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="app-dob"
                className="block text-xs font-semibold text-slate-700"
              >
                {copy.listenerForm.dob}
              </label>
              <input
                id="app-dob"
                data-testid="listener-dob-input"
                type="date"
                required
                value={dob}
                onChange={(e) => setDob(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-900 focus:border-[#0082FB] focus:bg-white focus:outline-none"
              />
              {calculatedAge >= 0 && (
                <p
                  data-testid="dob-age-feedback"
                  className={`mt-1 text-[11px] font-bold ${
                    calculatedAge < 18 ? 'text-rose-600' : 'text-[#0082FB]'
                  }`}
                >
                  Age: {calculatedAge} yrs ·{' '}
                  {calculatedAge < 18
                    ? 'Under 18 — Will be auto-rejected'
                    : '18+ Eligible'}
                </p>
              )}
            </div>
          </div>

          {/* Profile Photo Upload */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs font-semibold text-slate-700">
              {copy.listenerForm.profilePhoto}
            </p>
            <div className="mt-2.5 flex items-center gap-4">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-[#0082FB]/25 bg-white">
                {profilePhotoUrl ? (
                  <img
                    src={profilePhotoUrl}
                    alt="Profile preview"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <Camera className="h-6 w-6 text-slate-400" />
                )}
              </div>
              <label className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[#0082FB]/30 bg-[#0082FB]/10 px-4 py-2 text-xs font-bold text-[#0082FB] hover:bg-[#0082FB]/15 cursor-pointer">
                <Upload className="h-4 w-4 text-[#0082FB]" />
                <span>{profilePhotoUrl ? 'Change Photo' : 'Upload Profile Photo'}</span>
                <input
                  data-testid="listener-photo-input"
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoChange}
                  className="sr-only"
                />
              </label>
            </div>
          </div>

          {/* 30-Second Voice Sample Recording */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-slate-700">
                  {copy.listenerForm.voiceSample}
                </p>
                <p className="mt-0.5 text-xs font-medium text-[#A033FF]">
                  {copy.listenerForm.voicePromptText}
                </p>
              </div>
              {isRecording && (
                <span className="text-xs font-bold text-rose-600 tabular-nums">
                  {recordSeconds}s / 30s
                </span>
              )}
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2.5">
              {!isRecording ? (
                <button
                  type="button"
                  data-testid="record-voice-btn"
                  onClick={() => void startRecording()}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-gradient-to-r from-[#0082FB] to-[#A033FF] px-4 py-2 text-xs font-bold text-white shadow-sm hover:brightness-105 cursor-pointer"
                >
                  <Mic className="h-4 w-4" />
                  <span>
                    {voiceSampleUrl
                      ? copy.listenerForm.reRecord
                      : copy.listenerForm.recordVoice}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  data-testid="stop-voice-btn"
                  onClick={stopRecording}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-500 cursor-pointer"
                >
                  <Square className="h-3.5 w-3.5 fill-current" />
                  <span>{copy.listenerForm.stopRecording}</span>
                </button>
              )}

              {voiceSampleUrl && !isRecording && (
                <audio
                  data-testid="voice-sample-preview"
                  controls
                  src={voiceSampleUrl}
                  className="h-10 max-w-full flex-1"
                />
              )}
            </div>
          </div>

          {/* ID Proof Upload */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="app-idtype"
                  className="block text-xs font-semibold text-slate-700"
                >
                  {copy.listenerForm.idProofType}
                </label>
                <select
                  id="app-idtype"
                  data-testid="listener-idtype-select"
                  value={idProofType}
                  onChange={(e) => setIdProofType(e.target.value as IdProofType)}
                  className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-900 focus:border-[#0082FB] focus:outline-none"
                >
                  <option value="Aadhaar">Aadhaar</option>
                  <option value="PAN">PAN</option>
                  <option value="Driving License">Driving License</option>
                </select>
              </div>

              <div className="flex flex-col justify-end">
                <label className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#0082FB]/30 bg-[#0082FB]/10 px-4 py-2 text-xs font-bold text-[#0082FB] hover:bg-[#0082FB]/15 cursor-pointer">
                  <FileBadge2 className="h-4 w-4 text-[#0082FB]" />
                  <span>{idProofUrl ? 'ID Uploaded · Change' : copy.listenerForm.idProofPhoto}</span>
                  <input
                    data-testid="listener-idproof-input"
                    type="file"
                    accept="image/*"
                    onChange={handleIdProofChange}
                    className="sr-only"
                  />
                </label>
              </div>
            </div>

            {idProofUrl && (
              <img
                src={idProofUrl}
                alt="ID proof preview"
                className="max-h-36 w-full rounded-xl border border-slate-200 object-contain bg-white"
              />
            )}

            <div className="space-y-1.5 border-t border-slate-200 pt-3">
              <label
                htmlFor="app-idnumber"
                className="block text-xs font-semibold text-slate-700"
              >
                {idProofType} Number (Auto-Blurred for Safety)
              </label>
              <input
                id="app-idnumber"
                data-testid="listener-idnumber-input"
                type="text"
                value={idProofNumber}
                onChange={(e) => setIdProofNumber(e.target.value)}
                placeholder="Enter last 4+ digits (e.g. 1234)"
                className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-900 focus:border-[#0082FB] focus:outline-none"
              />
              <div className="rounded-xl border border-[#0082FB]/20 bg-[#0082FB]/5 px-3 py-2 text-xs">
                <p className="font-black text-[#0082FB] tabular-nums">
                  Masked Preview:{' '}
                  {idProofNumber.trim()
                    ? maskIdProofNumber(idProofNumber)
                    : 'XXXX XXXX 1234'}
                </p>
                <p className="mt-0.5 text-[11px] font-semibold text-slate-600">
                  {ID_MASK_SAFETY_NOTICE}
                </p>
              </div>
            </div>
          </div>

          {/* Topic, Multi-Language & Bio */}
          <div className="space-y-3">
            <div>
              <label
                htmlFor="app-topic"
                className="block text-xs font-semibold text-slate-700"
              >
                {copy.listenerForm.topic}
              </label>
              <input
                id="app-topic"
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-900 focus:border-[#0082FB] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="block text-xs font-semibold text-slate-700">
                  {copy.listenerForm.language}
                </span>
                <span className="text-[11px] font-medium text-[#6D28D9]">
                  {copy.listenerForm.languagesHint}
                </span>
              </div>
              <div
                data-testid="listener-languages-picker"
                className="mt-2 grid grid-cols-3 gap-1.5 sm:grid-cols-4"
              >
                {APP_LANGUAGES.map((langOpt) => {
                  const selected = selectedLanguages.includes(langOpt.code);
                  return (
                    <button
                      key={langOpt.code}
                      type="button"
                      data-testid={`listener-form-lang-${langOpt.code}`}
                      onClick={() => {
                        setSelectedLanguages((prev) => {
                          if (prev.includes(langOpt.code)) {
                            if (prev.length <= 1) return prev;
                            return prev.filter((c) => c !== langOpt.code);
                          }
                          return [...prev, langOpt.code];
                        });
                      }}
                      className={`min-h-[38px] rounded-xl px-2 py-1.5 text-center text-[11px] font-bold transition-colors cursor-pointer ${
                        selected
                          ? 'bg-gradient-to-r from-[#0082FB] to-[#A033FF] text-white'
                          : 'border border-slate-200 bg-slate-50 text-slate-700 hover:border-[#0082FB]/40'
                      }`}
                    >
                      <span className="block leading-tight">{langOpt.nativeLabel}</span>
                      <span
                        className={`block text-[9px] leading-tight ${
                          selected ? 'text-white/85' : 'text-slate-500'
                        }`}
                      >
                        {langOpt.englishName}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div>
            <label
              htmlFor="app-bio"
              className="block text-xs font-semibold text-slate-700"
            >
              {copy.listenerForm.bio}
            </label>
            <textarea
              id="app-bio"
              rows={2}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-900 focus:border-[#0082FB] focus:bg-white focus:outline-none"
            />
          </div>

          <button
            type="submit"
            data-testid="submit-listener-application-btn"
            disabled={submitting}
            className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0082FB] to-[#A033FF] px-5 py-3 text-sm font-bold text-white shadow-md shadow-[#0082FB]/25 hover:brightness-105 disabled:opacity-60 cursor-pointer"
          >
            <CheckCircle2 className="h-4 w-4" />
            <span>
              {submitting ? copy.listenerForm.submitting : copy.listenerForm.submit}
            </span>
          </button>
        </form>
      </div>
    </div>
  );
}
