import type { LikeUser } from './likeAppCore';

export const LIKE_DATA_SPREADSHEET_ID =
  '1_Icf2-LbU2owpkMKJoqvALAwMoCCQ2pwbTr4hV9Zf9I';
export const LIKE_DATA_SHEET_NAME = 'LIKE-DATA';
export const LIKE_DATA_GVIZ_URL = `https://docs.google.com/spreadsheets/d/${LIKE_DATA_SPREADSHEET_ID}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent(
  LIKE_DATA_SHEET_NAME,
)}`;

export interface SheetUserProfile {
  id: string;
  name: string;
  age: number | null;
  bio: string;
  date: string;
  photoUrl?: string;
  source: 'sheet' | 'signup';
  userId?: string;
}

interface GvizCell {
  v?: unknown;
  f?: string;
}

interface GvizCol {
  id?: string;
  label?: string;
  type?: string;
}

interface GvizRow {
  c?: Array<GvizCell | null>;
}

interface GvizResponsePayload {
  version?: string;
  status?: string;
  errors?: Array<{ message?: string; detailed_message?: string }>;
  table?: {
    cols?: GvizCol[];
    rows?: GvizRow[];
  };
}

export function formatSheetDate(timestampMs: number = Date.now()): string {
  const d = new Date(Number.isFinite(timestampMs) ? timestampMs : Date.now());
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = String(d.getFullYear());
  return `${day}.${month}.${year}`;
}

export function extractGvizJsonPayload(rawText: string): GvizResponsePayload {
  const trimmed = String(rawText ?? '').trim();
  if (!trimmed) {
    throw new Error('Empty Google Sheet gviz response.');
  }

  let jsonText = trimmed;
  if (!trimmed.startsWith('{')) {
    const firstBrace = trimmed.indexOf('{');
    const lastBrace = trimmed.lastIndexOf('}');
    if (firstBrace === -1 || lastBrace <= firstBrace) {
      throw new Error('Invalid Google Sheet gviz response format.');
    }
    jsonText = trimmed.slice(firstBrace, lastBrace + 1);
  }

  const parsed = JSON.parse(jsonText) as GvizResponsePayload;
  if (parsed.status === 'error') {
    const firstErr =
      parsed.errors?.[0]?.detailed_message ||
      parsed.errors?.[0]?.message ||
      'Google Sheet query returned an error.';
    throw new Error(firstErr);
  }
  return parsed;
}

function readCellText(cell: GvizCell | null | undefined): string {
  if (!cell) return '';
  if (typeof cell.f === 'string' && cell.f.trim()) {
    return cell.f.trim();
  }
  if (cell.v === null || cell.v === undefined) return '';
  if (typeof cell.v === 'string') {
    const gvizDateMatch = /^Date\((\d{4}),\s*(\d{1,2}),\s*(\d{1,2})(?:,.*)?\)$/.exec(
      cell.v.trim(),
    );
    if (gvizDateMatch) {
      const year = gvizDateMatch[1];
      const month = String(Number(gvizDateMatch[2]) + 1).padStart(2, '0');
      const day = String(Number(gvizDateMatch[3])).padStart(2, '0');
      return `${day}.${month}.${year}`;
    }
    return cell.v.trim();
  }
  if (typeof cell.v === 'number') {
    return Number.isInteger(cell.v) ? String(cell.v) : String(Math.round(cell.v));
  }
  return String(cell.v).trim();
}

function readCellAge(cell: GvizCell | null | undefined): number | null {
  if (!cell) return null;
  if (typeof cell.v === 'number' && Number.isFinite(cell.v) && cell.v > 0) {
    return Math.round(cell.v);
  }
  const text = readCellText(cell);
  const num = Number(text);
  if (Number.isFinite(num) && num > 0 && num < 150) {
    return Math.round(num);
  }
  return null;
}

function makeSlug(raw: string): string {
  return (
    raw
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 32) || 'user'
  );
}

export function parseGvizSheetUsers(rawText: string): SheetUserProfile[] {
  const payload = extractGvizJsonPayload(rawText);
  const cols = Array.isArray(payload.table?.cols) ? payload.table!.cols! : [];
  const rows = Array.isArray(payload.table?.rows) ? payload.table!.rows! : [];

  const findColIdx = (labelName: string, fallbackIdx: number): number => {
    const idx = cols.findIndex(
      (c) => String(c?.label ?? '').trim().toUpperCase() === labelName,
    );
    return idx >= 0 ? idx : fallbackIdx;
  };

  const nameIdx = findColIdx('NAME', 0);
  const ageIdx = findColIdx('AGE', 1);
  const bioIdx = findColIdx('BIO', 2);
  const dateIdx = findColIdx('DATE', 3);

  const users: SheetUserProfile[] = [];

  rows.forEach((row, index) => {
    const cells = Array.isArray(row?.c) ? row!.c! : [];
    const name = readCellText(cells[nameIdx]);
    if (!name) return;

    const ageText = readCellText(cells[ageIdx]);
    if (name.toUpperCase() === 'NAME' && ageText.toUpperCase() === 'AGE') {
      return;
    }

    const age = readCellAge(cells[ageIdx]);
    const bio = readCellText(cells[bioIdx]);
    const date = readCellText(cells[dateIdx]);

    users.push({
      id: `sheet_${index}_${makeSlug(name)}`,
      name,
      age,
      bio,
      date,
      source: 'sheet',
    });
  });

  return users;
}

export function buildSignupSheetUser(
  user: Pick<
    LikeUser,
    'id' | 'name' | 'age' | 'bio' | 'photoUrl' | 'createdAtMs' | 'updatedAtMs'
  >,
): SheetUserProfile {
  const cleanName = (user.name ?? '').trim();
  const cleanBio = (user.bio ?? '').trim();
  const cleanAge =
    typeof user.age === 'number' && Number.isFinite(user.age) && user.age > 0
      ? Math.round(user.age)
      : null;
  return {
    id: `signup_${user.id}`,
    userId: user.id,
    name: cleanName || 'LIKE Member',
    age: cleanAge,
    bio: cleanBio || 'New member on LIKE.',
    date: formatSheetDate(user.createdAtMs || user.updatedAtMs || Date.now()),
    ...(user.photoUrl ? { photoUrl: user.photoUrl } : {}),
    source: 'signup',
  };
}

export function mergeSheetAndSignupUsers(
  sheetUsers: readonly SheetUserProfile[],
  appUsers: readonly LikeUser[] = [],
  persistedSignups: readonly SheetUserProfile[] = [],
): SheetUserProfile[] {
  const merged: SheetUserProfile[] = [];
  const seenUserIds = new Set<string>();
  const seenNameAgeKeys = new Map<string, number>();

  for (const s of sheetUsers) {
    if (!s || !s.name.trim()) continue;
    const key = `${s.name.trim().toLowerCase()}::${s.age ?? ''}`;
    if (!seenNameAgeKeys.has(key)) {
      seenNameAgeKeys.set(key, merged.length);
      merged.push(s);
    }
  }

  const signupCandidates: SheetUserProfile[] = [];
  const appUserById = new Map(appUsers.map((u) => [u.id, u]));

  for (const u of appUsers) {
    if (!u || !u.profileCompleted || u.isBlocked) continue;
    signupCandidates.push(buildSignupSheetUser(u));
  }

  for (const entry of persistedSignups) {
    if (!entry || !entry.name.trim()) continue;
    if (entry.userId && appUserById.has(entry.userId)) continue;
    signupCandidates.push(entry);
  }

  for (const candidate of signupCandidates) {
    if (candidate.userId && seenUserIds.has(candidate.userId)) {
      continue;
    }
    const nameAgeKey = `${candidate.name.trim().toLowerCase()}::${
      candidate.age ?? ''
    }`;
    const existingIdx = seenNameAgeKeys.get(nameAgeKey);
    if (existingIdx !== undefined) {
      const existing = merged[existingIdx];
      if (!existing.photoUrl && candidate.photoUrl) {
        merged[existingIdx] = { ...existing, photoUrl: candidate.photoUrl };
      }
      if (candidate.userId) seenUserIds.add(candidate.userId);
      continue;
    }

    if (candidate.userId) seenUserIds.add(candidate.userId);
    seenNameAgeKeys.set(nameAgeKey, merged.length);
    merged.push(candidate);
  }

  return merged;
}

export const SHEET_USERS_CACHE_KEY = 'like_sheet_users_cache_v1';

export function readCachedSheetUsers(
  storage: Pick<Storage, 'getItem'> | undefined =
    typeof window !== 'undefined' ? window.localStorage : undefined,
): SheetUserProfile[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(SHEET_USERS_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SheetUserProfile =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as SheetUserProfile).id === 'string' &&
        typeof (item as SheetUserProfile).name === 'string',
    );
  } catch {
    return [];
  }
}

export function saveCachedSheetUsers(
  users: readonly SheetUserProfile[],
  storage: Pick<Storage, 'setItem'> | undefined =
    typeof window !== 'undefined' ? window.localStorage : undefined,
): void {
  if (!storage) return;
  try {
    storage.setItem(SHEET_USERS_CACHE_KEY, JSON.stringify(users.slice(0, 100)));
  } catch {
    // Ignore storage quota or private browsing failures
  }
}

