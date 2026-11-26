import { useState, type ChangeEvent, type FormEvent } from 'react';
import { Camera, CheckCircle2, Headphones, User as UserIcon } from 'lucide-react';
import type { LikeAppCopy } from '../i18n/likeAppCopy';
import { compressImageFileToDataUrl } from '../utils/imageCompress';
import type { LikeAppState, LikeUser } from '../utils/likeAppCore';

interface ProfileSetupModalProps {
  open: boolean;
  copy: LikeAppCopy;
  user: LikeUser;
  onCompleted: (updatedUser: LikeUser, nextState?: LikeAppState) => void;
  onOpenPrivacyPolicy?: () => void;
  onOpenTerms?: () => void;
}

export function ProfileSetupModal({
  open,
  copy,
  user,
  onCompleted,
  onOpenPrivacyPolicy,
  onOpenTerms,
}: ProfileSetupModalProps) {
  const [name, setName] = useState(
    user.name.startsWith('User ') ? '' : user.name,
  );
  const [age, setAge] = useState(user.age ? String(user.age) : '');
  const [bio, setBio] = useState(
    user.bio && user.bio !== 'Excited to connect on Like App.' ? user.bio : '',
  );
  const [photoUrl, setPhotoUrl] = useState(user.photoUrl || '');
  const [role, setRole] = useState<'user' | 'listener'>(
    user.role === 'listener' ? 'listener' : 'user',
  );
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!open) return null;

  const handlePhotoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const compressed = await compressImageFileToDataUrl(file, {
      maxDimension: 480,
      quality: 0.78,
    });
    setPhotoUrl(compressed);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const cleanName = name.trim();
    const numericAge = Number(age);
    if (cleanName.length < 2) {
      setErrorMsg('Please enter your Name (minimum 2 characters).');
      return;
    }
    if (!Number.isFinite(numericAge) || numericAge < 18 || numericAge > 99) {
      setErrorMsg('Please enter your Age (18 to 99 years).');
      return;
    }

    setSaving(true);
    try {
      const res = await fetch('/api/users/complete-profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: user.id,
          name: cleanName,
          age: numericAge,
          bio: bio.trim() || undefined,
          photoUrl: photoUrl || undefined,
          role,
        }),
      });
      const data = (await res.json()) as {
        user?: LikeUser;
        state?: LikeAppState;
        error?: string;
      };
      if (!res.ok || !data.user) {
        setErrorMsg(data.error || 'Could not save profile.');
        return;
      }
      onCompleted(data.user, data.state);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      data-testid="profile-setup-modal"
      role="dialog"
      aria-modal="true"
      aria-label={copy.auth.profileSetupTitle}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 text-slate-900 shadow-2xl sm:p-7">
        <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">
          {copy.auth.profileSetupTitle}
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          {copy.auth.profileSetupSubtitle}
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
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 text-lg font-extrabold text-[#0082FB]">
              {photoUrl ? (
                <img
                  src={photoUrl}
                  alt={name || 'Profile'}
                  className="h-full w-full object-cover"
                />
              ) : (
                <UserIcon className="h-7 w-7 text-[#0082FB]" />
              )}
            </div>
            <label className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer">
              <Camera className="h-4 w-4 text-[#0082FB]" />
              <span>{copy.auth.uploadPhoto}</span>
              <input
                data-testid="setup-photo-input"
                type="file"
                accept="image/*"
                onChange={(e) => void handlePhotoUpload(e)}
                className="sr-only"
              />
            </label>
          </div>

          <div>
            <label
              htmlFor="setup-name"
              className="block text-xs font-semibold text-slate-700"
            >
              {copy.auth.nameLabel}
            </label>
            <input
              id="setup-name"
              data-testid="setup-name-input"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Karthik Raja"
              className="mt-1.5 h-12 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:border-[#0082FB] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label
                htmlFor="setup-age"
                className="block text-xs font-semibold text-slate-700"
              >
                {copy.auth.ageLabel}
              </label>
              <input
                id="setup-age"
                data-testid="setup-age-input"
                type="number"
                min={18}
                max={99}
                required
                value={age}
                onChange={(e) => setAge(e.target.value)}
                placeholder="24"
                className="mt-1.5 h-12 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:border-[#0082FB] focus:bg-white focus:outline-none tabular-nums"
              />
            </div>

            <div className="col-span-2">
              <label
                htmlFor="setup-bio"
                className="block text-xs font-semibold text-slate-700"
              >
                {copy.auth.bioLabel}
              </label>
              <input
                id="setup-bio"
                data-testid="setup-bio-input"
                type="text"
                maxLength={160}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder={copy.auth.bioPlaceholder}
                className="mt-1.5 h-12 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:border-[#0082FB] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          {user.role !== 'admin' && (
            <div>
              <p className="text-xs font-semibold text-slate-700">
                {copy.auth.roleQuestion}
              </p>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  data-testid="setup-role-user"
                  onClick={() => setRole('user')}
                  className={`flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold cursor-pointer transition-colors ${
                    role === 'user'
                      ? 'border-[#0082FB] bg-[#0082FB]/10 text-[#0082FB]'
                      : 'border-slate-200 bg-slate-50 text-slate-600'
                  }`}
                >
                  <UserIcon className="h-3.5 w-3.5" />
                  <span>{copy.auth.roleUser}</span>
                </button>
                <button
                  type="button"
                  data-testid="setup-role-listener"
                  onClick={() => setRole('listener')}
                  className={`flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold cursor-pointer transition-colors ${
                    role === 'listener'
                      ? 'border-[#A033FF] bg-[#A033FF]/10 text-[#A033FF]'
                      : 'border-slate-200 bg-slate-50 text-slate-600'
                  }`}
                >
                  <Headphones className="h-3.5 w-3.5" />
                  <span>{copy.auth.roleListener}</span>
                </button>
              </div>
            </div>
          )}

          <button
            type="submit"
            data-testid="setup-save-btn"
            disabled={saving}
            className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0082FB] to-[#A033FF] px-5 py-3 text-sm font-bold text-white shadow-md hover:opacity-95 disabled:opacity-60 cursor-pointer"
          >
            <CheckCircle2 className="h-4 w-4" />
            <span>{copy.auth.saveContinue}</span>
          </button>
          {(onOpenPrivacyPolicy || onOpenTerms) && (
            <div className="border-t border-slate-100 pt-3 text-center text-xs text-slate-500">
              <span>{copy.auth.privacyPolicyAgree} </span>
              {onOpenPrivacyPolicy && (
                <button
                  type="button"
                  data-testid="setup-privacy-policy-link"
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
                  data-testid="setup-terms-link"
                  onClick={onOpenTerms}
                  className="inline-flex min-h-[36px] items-center font-extrabold text-[#6D28D9] underline underline-offset-2 hover:text-[#A033FF] cursor-pointer"
                >
                  {copy.profile.termsConditions}
                </button>
              )}
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
