export type LanguageCode =
  | 'ta'
  | 'en'
  | 'hi'
  | 'te'
  | 'ml'
  | 'kn'
  | 'bn'
  | 'mr'
  | 'gu'
  | 'pa'
  | 'or'
  | 'bho';

export interface AppLanguageOption {
  code: LanguageCode;
  englishName: string;
  nativeLabel: string;
}

export const APP_LANGUAGES: readonly AppLanguageOption[] = [
  { code: 'ta', englishName: 'Tamil', nativeLabel: 'தமிழ்' },
  { code: 'en', englishName: 'English', nativeLabel: 'English' },
  { code: 'hi', englishName: 'Hindi', nativeLabel: 'हिन्दी' },
  { code: 'te', englishName: 'Telugu', nativeLabel: 'తెలుగు' },
  { code: 'ml', englishName: 'Malayalam', nativeLabel: 'മലയാളം' },
  { code: 'kn', englishName: 'Kannada', nativeLabel: 'ಕನ್ನಡ' },
  { code: 'bn', englishName: 'Bengali', nativeLabel: 'বাংলা' },
  { code: 'mr', englishName: 'Marathi', nativeLabel: 'मराठी' },
  { code: 'gu', englishName: 'Gujarati', nativeLabel: 'ગુજરાતી' },
  { code: 'pa', englishName: 'Punjabi', nativeLabel: 'ਪੰਜਾਬੀ' },
  { code: 'or', englishName: 'Odia', nativeLabel: 'ଓଡ଼ିଆ' },
  { code: 'bho', englishName: 'Bhojpuri', nativeLabel: 'भोजपुरी' },
] as const;

export function normalizeLanguageCode(raw?: string | null): LanguageCode | null {
  const clean = String(raw ?? '')
    .trim()
    .toLowerCase();
  if (!clean) return null;
  if (clean === 'ta' || clean === 'tamil' || clean === 'தமிழ்') return 'ta';
  if (clean === 'en' || clean === 'english') return 'en';
  if (clean === 'hi' || clean === 'hindi' || clean === 'हिन्दी') return 'hi';
  if (clean === 'te' || clean === 'telugu' || clean === 'తెలుగు') return 'te';
  if (clean === 'ml' || clean === 'malayalam' || clean === 'മലയാളം') return 'ml';
  if (clean === 'kn' || clean === 'kannada' || clean === 'ಕನ್ನಡ') return 'kn';
  if (clean === 'bn' || clean === 'bengali' || clean === 'bangla' || clean === 'বাংলা') return 'bn';
  if (clean === 'mr' || clean === 'marathi' || clean === 'मराठी') return 'mr';
  if (clean === 'gu' || clean === 'gujarati' || clean === 'ગુજરાતી') return 'gu';
  if (clean === 'pa' || clean === 'punjabi' || clean === 'ਪੰਜਾਬੀ') return 'pa';
  if (clean === 'or' || clean === 'odia' || clean === 'oriya' || clean === 'ଓଡ଼ିଆ') return 'or';
  if (clean === 'bho' || clean === 'bhojpuri' || clean === 'भोजपुरी') return 'bho';
  return null;
}

export function getLanguageOption(code: LanguageCode): AppLanguageOption {
  return APP_LANGUAGES.find((l) => l.code === code) ?? APP_LANGUAGES[0];
}

export function normalizeLanguagesArray(
  languages?: readonly string[] | null,
  legacyLanguage?: string | null,
): LanguageCode[] {
  const result: LanguageCode[] = [];
  const seen = new Set<LanguageCode>();
  if (Array.isArray(languages)) {
    for (const item of languages) {
      const code = normalizeLanguageCode(item);
      if (code && !seen.has(code)) {
        seen.add(code);
        result.push(code);
      }
    }
  }
  if (legacyLanguage) {
    const parts = legacyLanguage.split(/[&,/]+/);
    for (const part of parts) {
      const code = normalizeLanguageCode(part);
      if (code && !seen.has(code)) {
        seen.add(code);
        result.push(code);
      }
    }
  }
  if (result.length === 0) {
    return ['ta'];
  }
  return result;
}

export function formatLanguagesDisplay(
  languages?: readonly string[] | null,
  legacyLanguage?: string | null,
): string {
  const codes = normalizeLanguagesArray(languages, legacyLanguage);
  return codes.map((c) => getLanguageOption(c).englishName).join(', ');
}

export function listenerMatchesLanguage(
  listener: Pick<ListenerApplication, 'language' | 'languages'>,
  targetLang: LanguageCode,
): boolean {
  return normalizeLanguagesArray(listener.languages, listener.language).includes(targetLang);
}

export type UserRole = 'user' | 'listener' | 'admin';
export type CallType = 'audio' | 'video';
export type ListenerApprovalStatus = 'Pending Approval' | 'Approved' | 'Rejected';
export type IdProofType = 'Aadhaar' | 'PAN' | 'Driving License';
export type WithdrawStatus = 'Pending' | 'Approved' | 'Rejected' | 'SUCCESS' | 'Success';
export type ListenerVerificationStatus = 'none' | 'pending' | 'verified' | 'rejected';
export type ListenerBlockStatus = 'active' | 'blocked_temp' | 'blocked_permanent';
export type ListenerBlockDuration = '' | '1D' | '3D' | '7D' | 'Permanent';
export type ReportReason =
  | 'Abuse'
  | 'Contact Ask'
  | 'Fake Photo'
  | 'Harassment'
  | 'Spam'
  | 'Other';

export const AUDIO_RATE_PER_MIN = 3; // Default Rs.3 per 1 Minute (Rs.1.50 per 30s)
export const VIDEO_RATE_PER_MIN = 8; // Default Rs.8 per 1 Minute (Rs.4.00 per 30s)
export const LISTENER_AUDIO_RATE_MIN = 3;
export const LISTENER_AUDIO_RATE_MAX = 10;
export const LISTENER_VIDEO_RATE_MIN = 8;
export const LISTENER_VIDEO_RATE_MAX = 15;
export const LISTENER_COMMISSION_RATE = 0.7; // Listener gets 70%
export const APP_COMMISSION_RATE = 0.3; // App gets 30%
export const MIN_WITHDRAW_RS = 50;
export const WITHDRAW_FLAT_FEE_THRESHOLD_RS = 500;
export const WITHDRAW_FLAT_FEE_RS = 5;
export const WITHDRAW_PERCENT_FEE_RATE = 0.02;
export const MIN_WITHDRAW_MESSAGE = 'Minimum Rs.50 needed to withdraw';
export const LOW_BALANCE_WARNING_SECONDS = 30;
export const RECONNECT_TIMEOUT_SECONDS = 10;
export const ADMIN_OWNER_EMAIL = 'riyasguna8@gmail.com';
export const ADMIN_OWNER_PHONE = '7708248360';

export interface RechargePack {
  id: string;
  category: 'audio' | 'video' | 'combo';
  priceRs: number;
  audioMinutes: number;
  videoMinutes: number;
  titleEn: string;
  titleTa: string;
  badgeEn?: string;
}

export const RECHARGE_PACKS: readonly RechargePack[] = [
  {
    id: 'audio-30',
    category: 'audio',
    priceRs: 30,
    audioMinutes: 10,
    videoMinutes: 0,
    titleEn: 'Rs.30 = 10 Mins Audio Call',
    titleTa: '₹30 = 10 நிமிடம் ஆடியோ அழைப்பு',
  },
  {
    id: 'audio-50',
    category: 'audio',
    priceRs: 50,
    audioMinutes: 18,
    videoMinutes: 0,
    titleEn: 'Rs.50 = 18 Mins Audio Call',
    titleTa: '₹50 = 18 நிமிடம் ஆடியோ அழைப்பு',
    badgeEn: 'Popular',
  },
  {
    id: 'audio-100',
    category: 'audio',
    priceRs: 100,
    audioMinutes: 35,
    videoMinutes: 0,
    titleEn: 'Rs.100 = 35 Mins Audio Call',
    titleTa: '₹100 = 35 நிமிடம் ஆடியோ அழைப்பு',
  },
  {
    id: 'video-50',
    category: 'video',
    priceRs: 50,
    audioMinutes: 0,
    videoMinutes: 6,
    titleEn: 'Rs.50 = 6 Mins Video Call',
    titleTa: '₹50 = 6 நிமிடம் வீடியோ அழைப்பு',
  },
  {
    id: 'video-100',
    category: 'video',
    priceRs: 100,
    audioMinutes: 0,
    videoMinutes: 13,
    titleEn: 'Rs.100 = 13 Mins Video Call',
    titleTa: '₹100 = 13 நிமிடம் வீடியோ அழைப்பு',
    badgeEn: 'Best Video',
  },
  {
    id: 'video-200',
    category: 'video',
    priceRs: 200,
    audioMinutes: 0,
    videoMinutes: 27,
    titleEn: 'Rs.200 = 27 Mins Video Call',
    titleTa: '₹200 = 27 நிமிடம் வீடியோ அழைப்பு',
  },
  {
    id: 'combo-75',
    category: 'combo',
    priceRs: 75,
    audioMinutes: 15,
    videoMinutes: 4,
    titleEn: 'Rs.75 = 15 Min Audio + 4 Min Video',
    titleTa: '₹75 = 15 நிமிடம் ஆடியோ + 4 நிமிடம் வீடியோ',
  },
  {
    id: 'combo-150',
    category: 'combo',
    priceRs: 150,
    audioMinutes: 30,
    videoMinutes: 10,
    titleEn: 'Rs.150 = 30 Min Audio + 10 Min Video',
    titleTa: '₹150 = 30 நிமிடம் ஆடியோ + 10 நிமிடம் வீடியோ',
    badgeEn: 'Combo Value',
  },
] as const;

export interface VirtualGift {
  id: string;
  emoji: string;
  nameEn: string;
  nameTa: string;
  coins: number;
  priceRs: number;
}

export const VIRTUAL_GIFTS: readonly VirtualGift[] = [
  { id: 'rose', emoji: '🌹', nameEn: 'Rose', nameTa: 'ரோஜா', coins: 5, priceRs: 5 },
  { id: 'heart', emoji: '❤️', nameEn: 'Heart', nameTa: 'இதயம்', coins: 10, priceRs: 10 },
  { id: 'star', emoji: '⭐', nameEn: 'Star', nameTa: 'நட்சத்திரம்', coins: 20, priceRs: 20 },
  { id: 'teddy', emoji: '🧸', nameEn: 'Teddy', nameTa: 'டெடி', coins: 30, priceRs: 30 },
  { id: 'crown', emoji: '👑', nameEn: 'Crown', nameTa: 'மகுடம்', coins: 50, priceRs: 50 },
] as const;

export type AuthProvider = 'phone' | 'google';

export interface LikeUser {
  id: string;
  name: string;
  phone?: string;
  age?: number;
  role: UserRole;
  authProvider: AuthProvider;
  profileCompleted: boolean;
  photoUrl?: string;
  bio: string;
  language: string;
  languages?: LanguageCode[];
  balanceRs: number;
  audioPackMinutes: number;
  videoPackMinutes: number;
  followingListenerIds: string[];
  isBlocked: boolean;
  isOnline?: boolean;
  activeCallId?: string | null;
  lastSeenMs?: number;
  freeBonusClaimed?: boolean;
  freeMinutesUsed?: number; // Seconds consumed out of 60s (1 min) free first call allowance
  blockedUserIds?: string[];
  notificationsEnabled?: boolean;
  ringtoneEnabled?: boolean;
  fcmToken?: string;
  notifications: UserNotification[];
  createdAtMs: number;
  updatedAtMs: number;
}

export interface UserNotification {
  id: string;
  userId?: string;
  title: string;
  message: string;
  kind: 'info' | 'approved' | 'rejected' | 'payout';
  type?: 'chat' | 'call' | 'recharge' | 'withdraw' | 'verified' | 'block' | 'promo';
  targetTab?: 'home' | 'calls' | 'wallet' | 'profile' | 'chat';
  targetId?: string;
  read: boolean;
  createdAtMs: number;
}

export interface ListenerBlockHistoryEntry {
  action: 'blocked' | 'unblocked' | 'auto_unblocked';
  duration: ListenerBlockDuration;
  reason: string;
  by: string;
  timestampMs: number;
}

export interface ListenerApplication {
  id: string;
  userId: string;
  fullName: string;
  dob: string; // YYYY-MM-DD
  ageYears: number;
  profilePhotoUrl: string;
  voiceSampleUrl: string;
  voiceDurationSec: number;
  idProofType: IdProofType;
  idProofUrl: string;
  idProofNumberMasked?: string;
  selfieUrl?: string;
  aadhaarMasked?: string;
  verificationStatus?: ListenerVerificationStatus;
  topic: string;
  language: string;
  languages?: LanguageCode[];
  bio: string;
  approvalStatus: ListenerApprovalStatus;
  rejectionReason?: string;
  isLive: boolean;
  audioAvailable?: boolean;
  videoAvailable?: boolean;
  audioRatePerMin?: number;
  videoRatePerMin?: number;
  rating?: number;
  totalRating?: number;
  ratingCount?: number;
  avgRating?: number;
  status?: ListenerBlockStatus;
  blockReason?: string;
  blockDuration?: ListenerBlockDuration;
  blockedAtMs?: number | null;
  blockedUntilMs?: number | null;
  blockedBy?: string;
  blockHistory?: ListenerBlockHistoryEntry[];
  totalEarningsRs: number;
  availableEarningsRs: number;
  withdrawnRs: number;
  savedUpiId?: string;
  followersCount: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface CallSessionRecord {
  id: string;
  callerUserId: string;
  callerName: string;
  callerPhotoUrl?: string;
  listenerId: string;
  listenerUserId: string;
  listenerName: string;
  listenerPhotoUrl: string;
  callType: CallType;
  ratePerMin?: number;
  status: 'ringing' | 'active' | 'reconnecting' | 'ended' | 'declined';
  videoPausedOnNetworkDrop: boolean;
  callerMuted: boolean;
  listenerMuted: boolean;
  callerCameraOn: boolean;
  listenerCameraOn: boolean;
  speakerOn: boolean;
  startedAtMs: number;
  acceptedAtMs?: number;
  endedAtMs?: number;
  billedSeconds: number;
  freeSecondsUsed?: number;
  totalChargedRs: number;
  listenerEarnedRs: number;
  appCommissionRs: number;
  lastHeartbeatMs: number;
  ringExpiresAtMs?: number;
  failoverIndex?: number;
  endedReason?: CallHistoryEntry['endedReason'];
  failoverQueue?: Array<{
    listenerId: string;
    listenerUserId: string;
    listenerName: string;
    listenerPhotoUrl: string;
    ratePerMin: number;
    durationSec: number;
    startOffsetSec: number;
    endOffsetSec: number;
    status: 'pending' | 'ringing' | 'declined' | 'missed' | 'accepted';
  }>;
}

export interface CallHistoryEntry {
  id: string;
  callId: string;
  callerUserId: string;
  callerName: string;
  callerPhotoUrl?: string;
  listenerId: string;
  listenerName: string;
  listenerPhotoUrl?: string;
  callType: CallType;
  ratePerMin?: number;
  durationSeconds: number;
  chargedRs: number;
  listenerEarnedRs: number;
  appCommissionRs: number;
  endedReason:
    | 'ended_by_user'
    | 'low_balance'
    | 'disconnected'
    | 'declined'
    | 'no_answer';
  freeSecondsUsed?: number;
  rated?: boolean;
  ratingStars?: number;
  ratingComment?: string;
  timestampMs: number;
}

export interface LiveRoomChatMessage {
  id: string;
  roomId: string;
  senderId: string;
  senderName: string;
  text: string;
  kind: 'chat' | 'gift' | 'join';
  giftPriceRs?: number;
  timestampMs: number;
}

export interface LiveAudioRoom {
  id: string;
  title: string;
  topic: string;
  language: string;
  hostListenerId: string;
  hostUserId: string;
  hostName: string;
  hostPhotoUrl: string;
  isActive: boolean;
  likesCount: number;
  participants: Array<{
    userId: string;
    name: string;
    photoUrl?: string;
    role: 'host' | 'speaker' | 'audience';
    isMuted: boolean;
  }>;
  messages: LiveRoomChatMessage[];
  createdAtMs: number;
}

export interface PaymentRecord {
  id: string;
  userId: string;
  userName: string;
  packId: string;
  packTitle: string;
  amountRs: number;
  audioMinutesAdded: number;
  videoMinutesAdded: number;
  method: 'UPI' | 'Card' | 'NetBanking' | 'Wallet' | 'Cashfree';
  gateway?: 'cashfree';
  cashfreeOrderId: string;
  cashfreePaymentId: string;
  cfOrderId?: string;
  status: 'Captured';
  timestampMs: number;
}

export interface WithdrawRecord {
  id: string;
  listenerId: string;
  listenerUserId: string;
  listenerName: string;
  amountRs: number;
  feeRs: number;
  netAmountRs: number;
  upiId: string;
  status: WithdrawStatus;
  payoutRef: string;
  createdAtMs: number;
}

export interface DirectChatMessage {
  id: string;
  senderId: string;
  senderRole: 'user' | 'listener';
  text: string;
  kind?: 'text' | 'gift';
  giftId?: string;
  giftEmoji?: string;
  giftName?: string;
  giftCoins?: number;
  isFree: boolean;
  priceRs: number;
  timestampMs: number;
}

export interface DirectChatRecord {
  id: string;
  userId: string;
  listenerId: string;
  listenerUserId: string;
  messages: DirectChatMessage[];
  freeChatCount: number;
  paidChatCount: number;
  unreadByUser?: number;
  unreadByListener?: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface ChatEarningRecord {
  id: string;
  chatId: string;
  userId: string;
  listenerId: string;
  messageId: string;
  kind?: 'chat' | 'gift';
  giftId?: string;
  giftName?: string;
  giftEmoji?: string;
  amountRs: number;
  listenerEarnedRs: number;
  adminCommissionRs: number;
  listenerPercent: number;
  adminPercent: number;
  createdAtMs: number;
}

export interface SafetyReportRecord {
  id: string;
  reporterId: string;
  reporterName: string;
  reportedId: string;
  reportedName: string;
  source: 'profile' | 'history' | 'chat';
  reason: ReportReason;
  details: string;
  status: 'Open' | 'Reviewed';
  createdAtMs: number;
}

export interface CommissionConfig {
  listenerPercent: number;
  adminPercent: number;
  updatedAtMs: number;
  updatedBy: string;
}

export interface LikeAppState {
  users: LikeUser[];
  listeners: ListenerApplication[];
  calls: CallSessionRecord[];
  callHistory: CallHistoryEntry[];
  rooms: LiveAudioRoom[];
  payments: PaymentRecord[];
  withdraws: WithdrawRecord[];
  totalAppCommissionRs: number;
  appConfig?: CommissionConfig;
  chats?: DirectChatRecord[];
  chatEarnings?: ChatEarningRecord[];
  reports?: SafetyReportRecord[];
}

export function roundRs(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(Math.max(0, value) * 100) / 100;
}

export function formatRs(value: number): string {
  const rounded = roundRs(value);
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2);
}

export function formatDurationMMSS(totalSeconds: number): string {
  const clean = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clean / 60);
  const secs = clean % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function getRatePerMinute(
  callType: CallType,
  customRatePerMin?: number,
): number {
  if (
    typeof customRatePerMin === 'number' &&
    Number.isFinite(customRatePerMin) &&
    customRatePerMin > 0
  ) {
    return roundRs(customRatePerMin);
  }
  return callType === 'video' ? VIDEO_RATE_PER_MIN : AUDIO_RATE_PER_MIN;
}

export function validateAndNormalizeListenerRates(
  audioInput: number | string,
  videoInput: number | string,
):
  | { ok: true; audioRatePerMin: number; videoRatePerMin: number }
  | { ok: false; error: string } {
  const audioVal =
    typeof audioInput === 'number'
      ? audioInput
      : Number(String(audioInput ?? '').trim());
  const videoVal =
    typeof videoInput === 'number'
      ? videoInput
      : Number(String(videoInput ?? '').trim());

  if (
    !Number.isFinite(audioVal) ||
    audioVal < LISTENER_AUDIO_RATE_MIN ||
    audioVal > LISTENER_AUDIO_RATE_MAX
  ) {
    return {
      ok: false,
      error: `Audio rate must be between ₹${LISTENER_AUDIO_RATE_MIN} and ₹${LISTENER_AUDIO_RATE_MAX} per min.`,
    };
  }

  if (
    !Number.isFinite(videoVal) ||
    videoVal < LISTENER_VIDEO_RATE_MIN ||
    videoVal > LISTENER_VIDEO_RATE_MAX
  ) {
    return {
      ok: false,
      error: `Video rate must be between ₹${LISTENER_VIDEO_RATE_MIN} and ₹${LISTENER_VIDEO_RATE_MAX} per min.`,
    };
  }

  return {
    ok: true,
    audioRatePerMin: roundRs(audioVal),
    videoRatePerMin: roundRs(videoVal),
  };
}

export function resolveListenerRates(
  listener?: Pick<ListenerApplication, 'audioRatePerMin' | 'videoRatePerMin'> | null,
): { audioRatePerMin: number; videoRatePerMin: number } {
  const rawAudio = listener?.audioRatePerMin;
  const audioRate =
    typeof rawAudio === 'number' && Number.isFinite(rawAudio) && rawAudio > 0
      ? Math.min(
          LISTENER_AUDIO_RATE_MAX,
          Math.max(LISTENER_AUDIO_RATE_MIN, roundRs(rawAudio)),
        )
      : AUDIO_RATE_PER_MIN;

  const rawVideo = listener?.videoRatePerMin;
  const videoRate =
    typeof rawVideo === 'number' && Number.isFinite(rawVideo) && rawVideo > 0
      ? Math.min(
          LISTENER_VIDEO_RATE_MAX,
          Math.max(LISTENER_VIDEO_RATE_MIN, roundRs(rawVideo)),
        )
      : VIDEO_RATE_PER_MIN;

  return { audioRatePerMin: audioRate, videoRatePerMin: videoRate };
}

export function resolveListenerAvailability(
  listener?: Pick<
    ListenerApplication,
    'isLive' | 'audioAvailable' | 'videoAvailable'
  > | null,
): { audioAvailable: boolean; videoAvailable: boolean } {
  if (!listener) {
    return { audioAvailable: false, videoAvailable: false };
  }
  return {
    audioAvailable: listener.audioAvailable !== false,
    videoAvailable: listener.videoAvailable !== false,
  };
}

/**
 * Exact rate calculation:
 * - Default Audio: Rs.3/min -> 30s = Rs.1.50, 60s = Rs.3.00
 * - Default Video: Rs.8/min -> 30s = Rs.4.00, 60s = Rs.8.00
 * - Or custom listener ratePerMin when specified
 */
export function computeCallChargeBySeconds(
  callType: CallType,
  durationSeconds: number,
  customRatePerMin?: number,
): number {
  const cleanSeconds = Math.max(0, Math.floor(durationSeconds));
  const ratePerMin = getRatePerMinute(callType, customRatePerMin);
  return roundRs((cleanSeconds * ratePerMin) / 60);
}

export function getEstimatedRemainingMinutes(
  balanceRs: number,
  callType: CallType,
  customRatePerMin?: number,
): number {
  const rate = getRatePerMinute(callType, customRatePerMin);
  if (balanceRs <= 0 || rate <= 0) return 0;
  return Math.floor(roundRs(balanceRs) / rate);
}

export function getEstimatedRemainingSeconds(
  balanceRs: number,
  callType: CallType,
  customRatePerMin?: number,
): number {
  const rate = getRatePerMinute(callType, customRatePerMin);
  if (balanceRs <= 0 || rate <= 0) return 0;
  return Math.floor((roundRs(balanceRs) / rate) * 60);
}

export function isLowBalanceDuringCall(
  balanceRs: number,
  callType: CallType,
  customRatePerMin?: number,
): boolean {
  const remainingSecs = getEstimatedRemainingSeconds(
    balanceRs,
    callType,
    customRatePerMin,
  );
  return remainingSecs <= LOW_BALANCE_WARNING_SECONDS;
}

export function calculateAgeYears(
  dobIso: string,
  nowDate: Date = new Date(),
): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dobIso.trim());
  if (!match) return -1;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return -1;

  const birth = new Date(Date.UTC(year, month - 1, day));
  if (
    birth.getUTCFullYear() !== year ||
    birth.getUTCMonth() !== month - 1 ||
    birth.getUTCDate() !== day
  ) {
    return -1;
  }

  let age = nowDate.getUTCFullYear() - year;
  const currentMonth = nowDate.getUTCMonth() + 1;
  const currentDay = nowDate.getUTCDate();
  if (currentMonth < month || (currentMonth === month && currentDay < day)) {
    age -= 1;
  }
  return age;
}

export function evaluateListenerEligibility(
  dobIso: string,
  nowDate: Date = new Date(),
): {
  validDob: boolean;
  ageYears: number;
  status: ListenerApprovalStatus;
  rejectionReason?: string;
} {
  const ageYears = calculateAgeYears(dobIso, nowDate);
  if (ageYears < 0) {
    return {
      validDob: false,
      ageYears: -1,
      status: 'Rejected',
      rejectionReason: 'Please enter a valid Date of Birth.',
    };
  }
  if (ageYears < 18) {
    return {
      validDob: true,
      ageYears,
      status: 'Rejected',
      rejectionReason:
        'Your application was rejected: Applicants must be 18+ years old.',
    };
  }
  return {
    validDob: true,
    ageYears,
    status: 'Pending Approval',
  };
}

export function canListenerGoLive(
  listener: Pick<ListenerApplication, 'approvalStatus' | 'status' | 'blockedUntilMs'> | null | undefined,
  user?: Pick<LikeUser, 'isBlocked'> | null,
  nowMs: number = Date.now(),
): boolean {
  if (!listener) return false;
  if (user?.isBlocked) return false;
  const blockStatus = listener.status ?? 'active';
  if (blockStatus === 'blocked_permanent') return false;
  if (
    blockStatus === 'blocked_temp' &&
    (!listener.blockedUntilMs || nowMs < listener.blockedUntilMs)
  ) {
    return false;
  }
  return listener.approvalStatus === 'Approved';
}

export function isValidUpiId(upiId: string): boolean {
  const trimmed = upiId.trim();
  return /^[^\s@]{2,}@[^\s@]{2,}$/.test(trimmed);
}

export function calculateCallCommissionSplit(paidRs: number): {
  totalPaidRs: number;
  listenerShareRs: number;
  appCommissionRs: number;
} {
  const totalPaidRs = roundRs(paidRs);
  const listenerShareRs = roundRs(totalPaidRs * LISTENER_COMMISSION_RATE);
  const appCommissionRs = roundRs(Math.max(0, totalPaidRs - listenerShareRs));
  return { totalPaidRs, listenerShareRs, appCommissionRs };
}

export function calculateWithdrawFee(amountRs: number): {
  grossAmountRs: number;
  feeRs: number;
  netAmountRs: number;
} {
  const grossAmountRs = roundRs(amountRs);
  if (grossAmountRs <= 0) {
    return { grossAmountRs: 0, feeRs: 0, netAmountRs: 0 };
  }
  const feeRs =
    grossAmountRs < WITHDRAW_FLAT_FEE_THRESHOLD_RS
      ? WITHDRAW_FLAT_FEE_RS
      : roundRs(grossAmountRs * WITHDRAW_PERCENT_FEE_RATE);
  const netAmountRs = roundRs(Math.max(0, grossAmountRs - feeRs));
  return { grossAmountRs, feeRs, netAmountRs };
}

export function validateAndComputeWithdraw(params: {
  availableEarningsRs: number;
  amountInput: number | string;
  upiId?: string;
}):
  | {
      ok: true;
      amountRs: number;
      feeRs: number;
      netAmountRs: number;
      cleanUpiId: string;
    }
  | { ok: false; error: string } {
  const numericAmount =
    typeof params.amountInput === 'number'
      ? params.amountInput
      : Number(String(params.amountInput).trim());

  if (
    params.availableEarningsRs < MIN_WITHDRAW_RS ||
    !Number.isFinite(numericAmount) ||
    numericAmount < MIN_WITHDRAW_RS
  ) {
    return { ok: false, error: MIN_WITHDRAW_MESSAGE };
  }

  const cleanAmount = roundRs(numericAmount);
  if (cleanAmount > roundRs(params.availableEarningsRs)) {
    return {
      ok: false,
      error: `Insufficient earnings (Available: Rs.${formatRs(params.availableEarningsRs)})`,
    };
  }

  const cleanUpiId = (params.upiId ?? '').trim();
  if (!isValidUpiId(cleanUpiId)) {
    return {
      ok: false,
      error: 'Please enter and save a valid UPI ID (Example: name@okhdfcbank).',
    };
  }

  const { feeRs, netAmountRs } = calculateWithdrawFee(cleanAmount);
  return { ok: true, amountRs: cleanAmount, feeRs, netAmountRs, cleanUpiId };
}

export function applyCallBillingDeltaPure(params: {
  callerBalanceRs: number;
  callType: CallType;
  ratePerMin?: number;
  targetTotalSeconds: number;
  alreadyBilledSeconds: number;
  alreadyChargedRs: number;
  alreadyEarnedRs: number;
  alreadyAppCommissionRs?: number;
}): {
  deltaRs: number;
  listenerDeltaRs: number;
  appCommissionDeltaRs: number;
  nextBilledSeconds: number;
  nextTotalChargedRs: number;
  nextListenerEarnedRs: number;
  nextAppCommissionRs: number;
  nextCallerBalanceRs: number;
  depleted: boolean;
} {
  const cleanTargetSecs = Math.max(
    params.alreadyBilledSeconds,
    Math.floor(params.targetTotalSeconds),
  );
  const cumulativeTarget = computeCallChargeBySeconds(
    params.callType,
    cleanTargetSecs,
    params.ratePerMin,
  );
  const rawDelta = roundRs(Math.max(0, cumulativeTarget - params.alreadyChargedRs));
  const affordableDelta = roundRs(Math.min(Math.max(0, params.callerBalanceRs), rawDelta));
  const nextCallerBalanceRs = roundRs(Math.max(0, params.callerBalanceRs - affordableDelta));
  const depleted = rawDelta > 0 && nextCallerBalanceRs <= 0.01 && affordableDelta < rawDelta;

  const nextTotalChargedRs = roundRs(params.alreadyChargedRs + affordableDelta);
  const split = calculateCallCommissionSplit(nextTotalChargedRs);
  const nextListenerEarnedRs = split.listenerShareRs;
  const nextAppCommissionRs = split.appCommissionRs;
  const listenerDeltaRs = roundRs(Math.max(0, nextListenerEarnedRs - params.alreadyEarnedRs));
  const appCommissionDeltaRs = roundRs(
    Math.max(0, nextAppCommissionRs - (params.alreadyAppCommissionRs ?? 0)),
  );

  return {
    deltaRs: affordableDelta,
    listenerDeltaRs,
    appCommissionDeltaRs,
    nextBilledSeconds: cleanTargetSecs,
    nextTotalChargedRs,
    nextListenerEarnedRs,
    nextAppCommissionRs,
    nextCallerBalanceRs,
    depleted,
  };
}

export function computeTodayEarningsRs(
  callHistory: readonly CallHistoryEntry[],
  listenerId: string,
  nowMs: number = Date.now(),
  chatEarnings: readonly ChatEarningRecord[] = [],
): number {
  const nowDate = new Date(nowMs);
  const startOfDayMs = new Date(
    nowDate.getFullYear(),
    nowDate.getMonth(),
    nowDate.getDate(),
  ).getTime();

  const callTotal = callHistory
    .filter((h) => h.listenerId === listenerId && h.timestampMs >= startOfDayMs)
    .reduce((sum, h) => sum + (Number.isFinite(h.listenerEarnedRs) ? h.listenerEarnedRs : 0), 0);
  const chatAndGiftTotal = chatEarnings
    .filter((e) => e.listenerId === listenerId && e.createdAtMs >= startOfDayMs)
    .reduce((sum, e) => sum + (Number.isFinite(e.listenerEarnedRs) ? e.listenerEarnedRs : 0), 0);
  return roundRs(callTotal + chatAndGiftTotal);
}

export function computeTotalTalkMinutes(
  callHistory: readonly CallHistoryEntry[],
  listenerId: string,
): number {
  const totalSeconds = callHistory
    .filter((h) => h.listenerId === listenerId)
    .reduce((sum, h) => sum + Math.max(0, h.durationSeconds || 0), 0);
  return Math.round((totalSeconds / 60) * 10) / 10;
}

export function getCallLogStatus(
  entry: Pick<CallHistoryEntry, 'endedReason' | 'durationSeconds'>,
): 'Completed' | 'Missed' {
  if (
    entry.endedReason === 'declined' ||
    entry.endedReason === 'no_answer' ||
    entry.durationSeconds <= 0
  ) {
    return 'Missed';
  }
  return 'Completed';
}

export function summarizeCallStats(
  callHistory: readonly CallHistoryEntry[],
  filterFn: (entry: CallHistoryEntry) => boolean,
): {
  totalCalls: number;
  audioCalls: number;
  videoCalls: number;
} {
  let totalCalls = 0;
  let audioCalls = 0;
  let videoCalls = 0;
  for (const h of callHistory) {
    if (!filterFn(h)) continue;
    totalCalls += 1;
    if (h.callType === 'video') {
      videoCalls += 1;
    } else {
      audioCalls += 1;
    }
  }
  return { totalCalls, audioCalls, videoCalls };
}

export function normalizeTenDigitPhone(raw: string): string {
  const digits = String(raw ?? '').replace(/\D/g, '');
  if (digits.length >= 10) {
    return digits.slice(-10);
  }
  return digits;
}

export function isValidTenDigitPhone(raw: string): boolean {
  return /^\d{10}$/.test(normalizeTenDigitPhone(raw));
}

/**
 * Exclusive Owner Admin rule:
 * Admin is ONLY Phone = +917708248360 OR Gmail = Riyasguna8@gmail.com (case-insensitive).
 */
export function isRiyasOwnerAdmin(params: {
  phone?: string | null;
  googleEmail?: string | null;
}): boolean {
  const cleanPhone = params.phone ? normalizeTenDigitPhone(params.phone) : '';
  const cleanEmail = (params.googleEmail ?? '').trim().toLowerCase();
  return cleanPhone === ADMIN_OWNER_PHONE || cleanEmail === ADMIN_OWNER_EMAIL;
}

export function createInitialLikeAppState(): LikeAppState {
  return {
    users: [],
    listeners: [],
    calls: [],
    callHistory: [],
    rooms: [],
    payments: [],
    withdraws: [],
    totalAppCommissionRs: 0,
    appConfig: {
      listenerPercent: 70,
      adminPercent: 30,
      updatedAtMs: 0,
      updatedBy: 'system',
    },
    chats: [],
    chatEarnings: [],
    reports: [],
  };
}

export function normalizePersonName(name?: string | null): string {
  return String(name ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

const DUMMY_ID_PREFIX_RE = /^(seed|dummy|sample|demo|fake|mock)[_-]/i;
const DUMMY_NAME_PATTERNS: readonly RegExp[] = [
  /^anitha(\s+\d+|\s+[a-z]\.?)?$/i,
  /^(test|testing|tester|demo|sample|dummy|fake|mock)(\s+(user|listener|account|profile|caller))?(\s*\d+)?$/i,
  /^user\s*\d+$/i,
  /^(john|jane)(\s+doe)?(\s*\d+)?$/i,
];

export function isDummyOrTestUserName(
  name?: string | null,
  id?: string | null,
): boolean {
  if (id && DUMMY_ID_PREFIX_RE.test(id.trim())) {
    return true;
  }
  const clean = normalizePersonName(name);
  if (!clean) return false;
  return DUMMY_NAME_PATTERNS.some((re) => re.test(clean));
}

function listenerStatusRank(status: ListenerApprovalStatus): number {
  if (status === 'Approved') return 3;
  if (status === 'Pending Approval') return 2;
  return 1;
}

function pickPreferredUser(a: LikeUser, b: LikeUser): LikeUser {
  const score = (u: LikeUser): number =>
    (u.role === 'admin' ? 1000 : u.role === 'listener' ? 500 : 0) +
    (u.profileCompleted ? 100 : 0) +
    (u.phone ? 20 : 0) +
    (u.photoUrl ? 10 : 0) +
    (u.balanceRs > 0 ? 5 : 0);
  const diff = score(b) - score(a);
  if (diff !== 0) return diff > 0 ? b : a;
  return b.updatedAtMs > a.updatedAtMs ? b : a;
}

function mergeUsers(primary: LikeUser, duplicate: LikeUser): LikeUser {
  const notificationsMap = new Map<string, UserNotification>();
  for (const n of [...primary.notifications, ...duplicate.notifications]) {
    if (!notificationsMap.has(n.id)) notificationsMap.set(n.id, n);
  }
  const following = Array.from(
    new Set([
      ...(primary.followingListenerIds || []),
      ...(duplicate.followingListenerIds || []),
    ]),
  );
  return {
    ...primary,
    phone: primary.phone || duplicate.phone,
    photoUrl: primary.photoUrl || duplicate.photoUrl,
    age: primary.age ?? duplicate.age,
    role:
      primary.role === 'admin' || duplicate.role === 'admin'
        ? 'admin'
        : primary.role === 'listener' || duplicate.role === 'listener'
          ? 'listener'
          : 'user',
    profileCompleted: primary.profileCompleted || duplicate.profileCompleted,
    balanceRs: roundRs(Math.max(primary.balanceRs || 0, duplicate.balanceRs || 0)),
    audioPackMinutes: Math.max(
      primary.audioPackMinutes || 0,
      duplicate.audioPackMinutes || 0,
    ),
    videoPackMinutes: Math.max(
      primary.videoPackMinutes || 0,
      duplicate.videoPackMinutes || 0,
    ),
    followingListenerIds: following,
    isOnline: Boolean(primary.isOnline || duplicate.isOnline),
    activeCallId: primary.activeCallId ?? duplicate.activeCallId ?? null,
    lastSeenMs: Math.max(primary.lastSeenMs ?? 0, duplicate.lastSeenMs ?? 0) || undefined,
    freeBonusClaimed: Boolean(primary.freeBonusClaimed || duplicate.freeBonusClaimed),
    freeMinutesUsed: Math.max(primary.freeMinutesUsed ?? 0, duplicate.freeMinutesUsed ?? 0),
    blockedUserIds: Array.from(
      new Set([...(primary.blockedUserIds || []), ...(duplicate.blockedUserIds || [])]),
    ),
    notificationsEnabled:
      primary.notificationsEnabled !== false && duplicate.notificationsEnabled !== false,
    ringtoneEnabled:
      primary.ringtoneEnabled !== false && duplicate.ringtoneEnabled !== false,
    fcmToken: primary.fcmToken || duplicate.fcmToken,
    notifications: Array.from(notificationsMap.values()).sort(
      (x, y) => y.createdAtMs - x.createdAtMs,
    ),
    createdAtMs: Math.min(primary.createdAtMs, duplicate.createdAtMs),
    updatedAtMs: Math.max(primary.updatedAtMs, duplicate.updatedAtMs),
  };
}

function pickPreferredListener(
  a: ListenerApplication,
  b: ListenerApplication,
): ListenerApplication {
  const rankDiff =
    listenerStatusRank(b.approvalStatus) - listenerStatusRank(a.approvalStatus);
  if (rankDiff !== 0) return rankDiff > 0 ? b : a;
  if (a.isLive !== b.isLive) return b.isLive ? b : a;
  if (b.totalEarningsRs !== a.totalEarningsRs) {
    return b.totalEarningsRs > a.totalEarningsRs ? b : a;
  }
  return b.updatedAtMs > a.updatedAtMs ? b : a;
}

export function normalizeNotificationMessage(message: string): string {
  const raw = String(message ?? '');
  return raw
    .replace(/\b2\s+minutes?\s+FREE\b/gi, '1 minute FREE')
    .replace(/\b2\s+mins?\s+free\b/gi, '1 minute FREE')
    .replace(/2\s*நிமிடம்\s*இலவசம்/g, '1 நிமிடம் இலவசம்');
}

export function normalizeUserNotifications(
  notifications: readonly UserNotification[] | undefined | null,
): { notifications: UserNotification[]; changed: boolean } {
  if (!Array.isArray(notifications) || notifications.length === 0) {
    return { notifications: [], changed: false };
  }
  let changed = false;
  const normalized = notifications.map((n) => {
    if (!n) return n;
    const nextMessage = normalizeNotificationMessage(n.message);
    if (nextMessage !== n.message) {
      changed = true;
      return { ...n, message: nextMessage };
    }
    return n;
  });
  return { notifications: normalized, changed };
}

/**
 * Purges dummy/fake/test users & listeners ("Anitha", "Test", "Demo", "Sample", "User1", "John", etc.)
 * along with all of their call history, room chat/participants, payments, and withdraws,
 * and deduplicates duplicate real accounts (1 real person = 1 user & 1 listener card).
 */
export function sanitizeAndDeduplicateState(state: LikeAppState): {
  state: LikeAppState;
  changed: boolean;
} {
  const rawUsers = Array.isArray(state.users) ? state.users : [];
  const rawListeners = Array.isArray(state.listeners) ? state.listeners : [];
  const rawCalls = Array.isArray(state.calls) ? state.calls : [];
  const rawCallHistory = Array.isArray(state.callHistory) ? state.callHistory : [];
  const rawRooms = Array.isArray(state.rooms) ? state.rooms : [];
  const rawPayments = Array.isArray(state.payments) ? state.payments : [];
  const rawWithdraws = Array.isArray(state.withdraws) ? state.withdraws : [];

  const removedDummyUserIds = new Set<string>();
  const keptRealUsers: LikeUser[] = [];

  for (const user of rawUsers) {
    if (!user || typeof user.id !== 'string') continue;
    const isAdmin = isRiyasOwnerAdmin({ phone: user.phone });
    if (!isAdmin && isDummyOrTestUserName(user.name, user.id)) {
      removedDummyUserIds.add(user.id);
      continue;
    }
    keptRealUsers.push(user);
  }

  // Deduplicate real users: 1 real person = 1 account only
  const userIdToCanonical = new Map<string, string>();
  const dedupedUsers: LikeUser[] = [];
  const phoneIndexMap = new Map<string, number>();
  const namePhotoIndexMap = new Map<string, number>();
  const idIndexMap = new Map<string, number>();

  for (const candidate of keptRealUsers) {
    const cleanPhone = candidate.phone
      ? normalizeTenDigitPhone(candidate.phone)
      : '';
    const cleanName = normalizePersonName(candidate.name);
    const cleanPhoto = (candidate.photoUrl ?? '').trim();
    const namePhotoKey =
      cleanName && cleanPhoto ? `${cleanName}::${cleanPhoto}` : '';

    let matchIdx: number | undefined = idIndexMap.get(candidate.id);
    if (matchIdx === undefined && cleanPhone && isValidTenDigitPhone(cleanPhone)) {
      matchIdx = phoneIndexMap.get(cleanPhone);
    }
    if (matchIdx === undefined && namePhotoKey) {
      const idx = namePhotoIndexMap.get(namePhotoKey);
      if (idx !== undefined) {
        const existingPhone = dedupedUsers[idx].phone
          ? normalizeTenDigitPhone(dedupedUsers[idx].phone!)
          : '';
        // Merge when phones match OR either account lacks a phone number
        if (!cleanPhone || !existingPhone || cleanPhone === existingPhone) {
          matchIdx = idx;
        }
      }
    }

    if (matchIdx !== undefined) {
      const existing = dedupedUsers[matchIdx];
      const preferred = pickPreferredUser(existing, candidate);
      const other = preferred.id === existing.id ? candidate : existing;
      const merged = mergeUsers(preferred, other);
      dedupedUsers[matchIdx] = merged;

      userIdToCanonical.set(existing.id, merged.id);
      userIdToCanonical.set(candidate.id, merged.id);
      idIndexMap.set(merged.id, matchIdx);
      const mergedPhone = merged.phone ? normalizeTenDigitPhone(merged.phone) : '';
      if (mergedPhone && isValidTenDigitPhone(mergedPhone)) {
        phoneIndexMap.set(mergedPhone, matchIdx);
      }
      const mergedName = normalizePersonName(merged.name);
      const mergedPhoto = (merged.photoUrl ?? '').trim();
      if (mergedName && mergedPhoto) {
        namePhotoIndexMap.set(`${mergedName}::${mergedPhoto}`, matchIdx);
      }
    } else {
      const newIdx = dedupedUsers.length;
      dedupedUsers.push(candidate);
      userIdToCanonical.set(candidate.id, candidate.id);
      idIndexMap.set(candidate.id, newIdx);
      if (cleanPhone && isValidTenDigitPhone(cleanPhone)) {
        phoneIndexMap.set(cleanPhone, newIdx);
      }
      if (namePhotoKey) {
        namePhotoIndexMap.set(namePhotoKey, newIdx);
      }
    }
  }

  // Fix any multi-hop userId canonical pointers
  const resolveUserId = (uid: string): string => {
    let cur = uid;
    for (let i = 0; i < 4; i += 1) {
      const next = userIdToCanonical.get(cur);
      if (!next || next === cur) break;
      cur = next;
    }
    return cur;
  };
  const validUserMap = new Map<string, LikeUser>(
    dedupedUsers.map((u) => [u.id, u]),
  );

  // Filter & deduplicate listeners (1 person = 1 listener record)
  const removedDummyListenerIds = new Set<string>();
  const listenerIdToCanonical = new Map<string, string>();
  const dedupedListeners: ListenerApplication[] = [];
  const listenerByUserIdx = new Map<string, number>();
  const listenerByNamePhotoIdx = new Map<string, number>();

  for (const listener of rawListeners) {
    if (!listener || typeof listener.id !== 'string') continue;
    const canonicalUserId = resolveUserId(listener.userId);
    const linkedUser = validUserMap.get(canonicalUserId);

    if (
      removedDummyUserIds.has(listener.userId) ||
      !linkedUser ||
      isDummyOrTestUserName(listener.fullName, listener.id)
    ) {
      removedDummyListenerIds.add(listener.id);
      continue;
    }

    const normalizedRecord: ListenerApplication =
      canonicalUserId !== listener.userId
        ? { ...listener, userId: canonicalUserId }
        : listener;

    const cleanName = normalizePersonName(normalizedRecord.fullName);
    const cleanPhoto = (normalizedRecord.profilePhotoUrl ?? '').trim();
    const namePhotoKey =
      cleanName && cleanPhoto ? `${cleanName}::${cleanPhoto}` : '';

    let matchIdx = listenerByUserIdx.get(canonicalUserId);
    if (matchIdx === undefined && namePhotoKey) {
      matchIdx = listenerByNamePhotoIdx.get(namePhotoKey);
    }

    if (matchIdx !== undefined) {
      const existing = dedupedListeners[matchIdx];
      const winner = pickPreferredListener(existing, normalizedRecord);
      dedupedListeners[matchIdx] = winner;
      listenerIdToCanonical.set(existing.id, winner.id);
      listenerIdToCanonical.set(normalizedRecord.id, winner.id);
      listenerByUserIdx.set(winner.userId, matchIdx);
      if (namePhotoKey) listenerByNamePhotoIdx.set(namePhotoKey, matchIdx);
    } else {
      const newIdx = dedupedListeners.length;
      dedupedListeners.push(normalizedRecord);
      listenerIdToCanonical.set(normalizedRecord.id, normalizedRecord.id);
      listenerByUserIdx.set(canonicalUserId, newIdx);
      if (namePhotoKey) listenerByNamePhotoIdx.set(namePhotoKey, newIdx);
    }
  }

  const resolveListenerId = (lid: string): string => {
    let cur = lid;
    for (let i = 0; i < 4; i += 1) {
      const next = listenerIdToCanonical.get(cur);
      if (!next || next === cur) break;
      cur = next;
    }
    return cur;
  };
  const validListenerIdSet = new Set(dedupedListeners.map((l) => l.id));

  // Clean users' followingListenerIds and normalize legacy notification wording
  let notificationsNormalized = false;
  const finalUsers = dedupedUsers.map((u) => {
    const cleanedFollowing = Array.from(
      new Set(
        (u.followingListenerIds || [])
          .filter((lid) => !removedDummyListenerIds.has(lid))
          .map(resolveListenerId)
          .filter((lid) => validListenerIdSet.has(lid)),
      ),
    );
    const notifResult = normalizeUserNotifications(u.notifications);
    if (notifResult.changed) {
      notificationsNormalized = true;
    }
    const followingChanged =
      cleanedFollowing.length !== (u.followingListenerIds || []).length;
    if (!followingChanged && !notifResult.changed) return u;
    return {
      ...u,
      ...(followingChanged ? { followingListenerIds: cleanedFollowing } : {}),
      ...(notifResult.changed ? { notifications: notifResult.notifications } : {}),
    };
  });

  // Purge dummy calls & remap kept IDs
  const cleanCalls = rawCalls
    .filter((c) => {
      if (!c) return false;
      const callerUid = resolveUserId(c.callerUserId);
      const listenerUid = resolveUserId(c.listenerUserId);
      const lid = resolveListenerId(c.listenerId);
      return (
        !removedDummyUserIds.has(c.callerUserId) &&
        !removedDummyUserIds.has(c.listenerUserId) &&
        !removedDummyListenerIds.has(c.listenerId) &&
        validUserMap.has(callerUid) &&
        validUserMap.has(listenerUid) &&
        validListenerIdSet.has(lid) &&
        !isDummyOrTestUserName(c.callerName) &&
        !isDummyOrTestUserName(c.listenerName)
      );
    })
    .map((c) => ({
      ...c,
      callerUserId: resolveUserId(c.callerUserId),
      listenerUserId: resolveUserId(c.listenerUserId),
      listenerId: resolveListenerId(c.listenerId),
    }));

  // Purge dummy call history & deduplicate by callId
  const seenCallHistoryIds = new Set<string>();
  const cleanCallHistory: CallHistoryEntry[] = [];
  for (const h of rawCallHistory) {
    if (!h) continue;
    const callerUid = resolveUserId(h.callerUserId);
    const lid = resolveListenerId(h.listenerId);
    if (
      removedDummyUserIds.has(h.callerUserId) ||
      removedDummyListenerIds.has(h.listenerId) ||
      !validUserMap.has(callerUid) ||
      isDummyOrTestUserName(h.callerName) ||
      isDummyOrTestUserName(h.listenerName)
    ) {
      continue;
    }
    const key = h.callId || h.id;
    if (seenCallHistoryIds.has(key)) continue;
    seenCallHistoryIds.add(key);
    cleanCallHistory.push({
      ...h,
      callerUserId: callerUid,
      listenerId: lid,
    });
  }

  // Purge dummy rooms, participants, and room chat messages
  const cleanRooms: LiveAudioRoom[] = [];
  for (const room of rawRooms) {
    if (!room) continue;
    const hostUid = resolveUserId(room.hostUserId);
    const hostLid = resolveListenerId(room.hostListenerId);
    if (
      removedDummyUserIds.has(room.hostUserId) ||
      removedDummyListenerIds.has(room.hostListenerId) ||
      !validUserMap.has(hostUid) ||
      !validListenerIdSet.has(hostLid) ||
      isDummyOrTestUserName(room.hostName)
    ) {
      continue;
    }
    const seenParticipants = new Set<string>();
    const participants = (room.participants || [])
      .filter(
        (p) =>
          p &&
          !removedDummyUserIds.has(p.userId) &&
          validUserMap.has(resolveUserId(p.userId)) &&
          !isDummyOrTestUserName(p.name),
      )
      .map((p) => ({ ...p, userId: resolveUserId(p.userId) }))
      .filter((p) => {
        if (seenParticipants.has(p.userId)) return false;
        seenParticipants.add(p.userId);
        return true;
      });

    const messages = (room.messages || [])
      .filter(
        (m) =>
          m &&
          !removedDummyUserIds.has(m.senderId) &&
          validUserMap.has(resolveUserId(m.senderId)) &&
          !isDummyOrTestUserName(m.senderName),
      )
      .map((m) => ({ ...m, senderId: resolveUserId(m.senderId) }));

    cleanRooms.push({
      ...room,
      hostUserId: hostUid,
      hostListenerId: hostLid,
      participants,
      messages,
    });
  }

  // Purge dummy payments & withdraws
  const cleanPayments = rawPayments
    .filter(
      (p) =>
        p &&
        !removedDummyUserIds.has(p.userId) &&
        validUserMap.has(resolveUserId(p.userId)) &&
        !isDummyOrTestUserName(p.userName),
    )
    .map((p) => ({ ...p, userId: resolveUserId(p.userId) }));

  const cleanWithdraws = rawWithdraws
    .filter(
      (w) =>
        w &&
        !removedDummyUserIds.has(w.listenerUserId) &&
        !removedDummyListenerIds.has(w.listenerId) &&
        validUserMap.has(resolveUserId(w.listenerUserId)) &&
        !isDummyOrTestUserName(w.listenerName),
    )
    .map((w) => ({
      ...w,
      listenerUserId: resolveUserId(w.listenerUserId),
      listenerId: resolveListenerId(w.listenerId),
    }));

  const somethingRemovedOrDeduped =
    finalUsers.length !== rawUsers.length ||
    dedupedListeners.length !== rawListeners.length ||
    cleanCalls.length !== rawCalls.length ||
    cleanCallHistory.length !== rawCallHistory.length ||
    cleanRooms.length !== rawRooms.length ||
    cleanPayments.length !== rawPayments.length ||
    cleanWithdraws.length !== rawWithdraws.length ||
    removedDummyUserIds.size > 0 ||
    removedDummyListenerIds.size > 0 ||
    notificationsNormalized;

  const cleanChats = Array.isArray(state.chats)
    ? state.chats.filter(
        (c) =>
          c &&
          !removedDummyUserIds.has(c.userId) &&
          !removedDummyListenerIds.has(c.listenerId),
      )
    : [];
  const cleanChatEarnings = Array.isArray(state.chatEarnings)
    ? state.chatEarnings.filter(
        (e) =>
          e &&
          !removedDummyUserIds.has(e.userId) &&
          !removedDummyListenerIds.has(e.listenerId),
      )
    : [];

  const cleanTotalAppCommissionRs =
    cleanCallHistory.length !== rawCallHistory.length ||
    removedDummyUserIds.size > 0
      ? roundRs(
          cleanCallHistory.reduce(
            (sum, h) =>
              sum +
              (typeof h.appCommissionRs === 'number'
                ? h.appCommissionRs
                : roundRs((h.chargedRs || 0) - (h.listenerEarnedRs || 0))),
            0,
          ) +
            cleanChatEarnings.reduce(
              (sum, e) => sum + (e.adminCommissionRs || 0),
              0,
            ),
        )
      : roundRs(state.totalAppCommissionRs ?? 0);

  return {
    changed: somethingRemovedOrDeduped,
    state: {
      users: finalUsers,
      listeners: dedupedListeners,
      calls: cleanCalls,
      callHistory: cleanCallHistory,
      rooms: cleanRooms,
      payments: cleanPayments,
      withdraws: cleanWithdraws,
      totalAppCommissionRs: cleanTotalAppCommissionRs,
      appConfig: state.appConfig ?? {
        listenerPercent: 70,
        adminPercent: 30,
        updatedAtMs: 0,
        updatedBy: 'system',
      },
      chats: cleanChats,
      chatEarnings: cleanChatEarnings,
      reports: Array.isArray(state.reports)
        ? state.reports.filter(
            (r) =>
              r &&
              !removedDummyUserIds.has(r.reporterId) &&
              !removedDummyUserIds.has(r.reportedId),
          )
        : [],
    },
  };
}

/**
 * Returns ONLY real, approved, unblocked, currently-LIVE (online) listeners,
 * strictly deduplicated so 1 person = 1 card only.
 * Offline listeners and dummy/test entries are excluded.
 */
export function getUniqueOnlineListeners(
  listeners: readonly ListenerApplication[],
  users: readonly LikeUser[] = [],
  viewerUserId?: string,
  nowMs: number = Date.now(),
  languageFilter?: LanguageCode,
): ListenerApplication[] {
  const userById = new Map(users.map((u) => [u.id, u]));
  const viewer = viewerUserId ? userById.get(viewerUserId) : undefined;
  const viewerBlockedSet = new Set(viewer?.blockedUserIds || []);
  const seenUserIds = new Set<string>();
  const seenPhones = new Set<string>();
  const seenNamePhotos = new Set<string>();
  const result: ListenerApplication[] = [];

  for (const listener of listeners) {
    if (!listener) continue;
    if (listener.approvalStatus !== 'Approved') continue;
    const blockStatus = listener.status ?? 'active';
    if (blockStatus === 'blocked_permanent') continue;
    if (
      blockStatus === 'blocked_temp' &&
      (!listener.blockedUntilMs || nowMs < listener.blockedUntilMs)
    ) {
      continue;
    }
    if (!listener.isLive) continue;
    if (languageFilter && !listenerMatchesLanguage(listener, languageFilter)) {
      continue;
    }
    const { audioAvailable, videoAvailable } = resolveListenerAvailability(listener);
    if (!audioAvailable && !videoAvailable) continue;
    if (isDummyOrTestUserName(listener.fullName, listener.id)) continue;

    const linkedUser = userById.get(listener.userId);
    if (!linkedUser) continue;
    if (linkedUser.isOnline !== true) continue;
    if (linkedUser.isBlocked) continue;
    if (viewerUserId) {
      if (viewerBlockedSet.has(listener.userId) || viewerBlockedSet.has(listener.id)) {
        continue;
      }
      if ((linkedUser.blockedUserIds || []).includes(viewerUserId)) {
        continue;
      }
    }
    if (isDummyOrTestUserName(linkedUser.name, linkedUser.id)) {
      continue;
    }

    if (seenUserIds.has(listener.userId)) continue;

    const cleanPhone = linkedUser?.phone
      ? normalizeTenDigitPhone(linkedUser.phone)
      : '';
    if (cleanPhone && isValidTenDigitPhone(cleanPhone)) {
      if (seenPhones.has(cleanPhone)) continue;
      seenPhones.add(cleanPhone);
    }

    const cleanName = normalizePersonName(listener.fullName);
    const cleanPhoto = (listener.profilePhotoUrl ?? '').trim();
    const namePhotoKey =
      cleanName && cleanPhoto ? `${cleanName}::${cleanPhoto}` : '';
    if (namePhotoKey) {
      if (seenNamePhotos.has(namePhotoKey)) continue;
      seenNamePhotos.add(namePhotoKey);
    }

    seenUserIds.add(listener.userId);
    result.push(listener);
  }

  return result;
}

export function computeUnreadChatCountForUser(
  chats: readonly DirectChatRecord[] | undefined | null,
  currentUserId?: string | null,
  myListenerId?: string | null,
): number {
  if (!chats || !currentUserId) return 0;
  let total = 0;
  for (const chat of chats) {
    if (!chat) continue;
    if (chat.userId === currentUserId) {
      total += Math.max(0, chat.unreadByUser ?? 0);
    }
    if (
      chat.listenerUserId === currentUserId ||
      (myListenerId && chat.listenerId === myListenerId)
    ) {
      total += Math.max(0, chat.unreadByListener ?? 0);
    }
  }
  return total;
}

