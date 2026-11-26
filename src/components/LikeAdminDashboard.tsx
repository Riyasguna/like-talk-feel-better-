import { useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  CreditCard,
  Flag,
  Headphones,
  History,
  IndianRupee,
  Megaphone,
  Percent,
  Phone,
  Search,
  ShieldAlert,
  ShieldCheck,
  Star,
  Trash2,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import type { LikeAppCopy } from '../i18n/likeAppCopy';
import {
  ID_MASK_SAFETY_NOTICE,
  LOW_RATING_WARNING_THRESHOLD,
  formatBlockCountdown,
  isGiftChatEarning,
  maskIdProofNumber,
  resolveGiftMetadataFromEarning,
  validateCommissionSplit,
} from '../utils/chatAndSafety';
import { updateCommissionConfigDoc } from '../utils/firebaseData';
import {
  formatRs,
  roundRs,
  type CallHistoryEntry,
  type CallSessionRecord,
  type ChatEarningRecord,
  type CommissionConfig,
  type LikeAppState,
  type LikeUser,
  type ListenerApplication,
  type ListenerBlockDuration,
  type PaymentRecord,
  type SafetyReportRecord,
  type WithdrawRecord,
} from '../utils/likeAppCore';

interface LikeAdminDashboardProps {
  copy: LikeAppCopy;
  listeners: ListenerApplication[];
  users: LikeUser[];
  payments: PaymentRecord[];
  withdraws: WithdrawRecord[];
  callHistory?: CallHistoryEntry[];
  activeCalls?: CallSessionRecord[];
  chatEarnings?: ChatEarningRecord[];
  reports?: SafetyReportRecord[];
  appConfig?: CommissionConfig;
  totalAppCommissionRs?: number;
  currentUserId?: string;
  onStateSynced?: (state: LikeAppState) => void;
}

const BLOCK_REASONS = [
  'Abuse / Misconduct',
  'Contact Number Sharing',
  'Fake Photo / Profile',
  'Low Rating (<2.5)',
  'Spam',
  'Other',
] as const;

export function LikeAdminDashboard({
  copy,
  listeners,
  users,
  payments,
  withdraws,
  callHistory = [],
  activeCalls = [],
  chatEarnings = [],
  reports = [],
  appConfig,
  totalAppCommissionRs = 0,
  currentUserId = 'admin',
  onStateSynced,
}: LikeAdminDashboardProps) {
  const [tab, setTab] = useState<
    | 'applications'
    | 'approved'
    | 'verify'
    | 'earnings'
    | 'calls'
    | 'withdraws'
    | 'reports'
    | 'users'
    | 'payments'
    | 'settings'
  >('approved');
  const [reasonMap, setReasonMap] = useState<Record<string, string>>({});

  // Approved listeners filter & block modals (Feature 10)
  const [listenerFilter, setListenerFilter] = useState<
    'All' | 'Active' | 'Temp' | 'Permanent'
  >('All');
  const [blockTarget, setBlockTarget] = useState<ListenerApplication | null>(null);
  const [blockDuration, setBlockDuration] =
    useState<Exclude<ListenerBlockDuration, ''>>('1D');
  const [blockReasonPreset, setBlockReasonPreset] = useState<string>(BLOCK_REASONS[0]);
  const [blockReasonText, setBlockReasonText] = useState('');
  const [unblockConfirmTarget, setUnblockConfirmTarget] =
    useState<ListenerApplication | null>(null);
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);

  // Payouts filter & search (Feature 9)
  const [withdrawFilter, setWithdrawFilter] = useState<
    'All' | 'Pending' | 'Approved' | 'Rejected'
  >('All');
  const [withdrawSearch, setWithdrawSearch] = useState('');

  // Commission settings (Feature 7)
  const [listenerPctInput, setListenerPctInput] = useState(
    String(appConfig?.listenerPercent ?? 70),
  );
  const [adminPctInput, setAdminPctInput] = useState(
    String(appConfig?.adminPercent ?? 30),
  );
  const [commissionMsg, setCommissionMsg] = useState<string | null>(null);
  const [commissionErr, setCommissionErr] = useState<string | null>(null);
  const [savingCommission, setSavingCommission] = useState(false);

  // Promo notification broadcast (Feature 11)
  const [promoTitle, setPromoTitle] = useState('Special Offer!');
  const [promoBody, setPromoBody] = useState('');
  const [promoStatus, setPromoStatus] = useState<string | null>(null);

  const [actionBusy, setActionBusy] = useState(false);

  const pendingListeners = listeners.filter(
    (l) => l.approvalStatus === 'Pending Approval',
  );
  const approvedListeners = listeners.filter(
    (l) => l.approvalStatus === 'Approved',
  );
  const rejectedListeners = listeners.filter(
    (l) => l.approvalStatus === 'Rejected',
  );
  const pendingVerifications = listeners.filter(
    (l) => l.verificationStatus === 'pending',
  );
  const completedVerifications = listeners.filter(
    (l) =>
      l.verificationStatus === 'verified' || l.verificationStatus === 'rejected',
  );

  const listenerEarningsRs = roundRs(
    listeners.reduce(
      (sum, l) => sum + (Number.isFinite(l.totalEarningsRs) ? l.totalEarningsRs : 0),
      0,
    ),
  );
  const callGrossRs = roundRs(
    callHistory.reduce((sum, h) => sum + (h.chargedRs || 0), 0),
  );
  const callHostShareRs = roundRs(
    callHistory.reduce((sum, h) => sum + (h.listenerEarnedRs || 0), 0),
  );
  const callAdminShareRs = roundRs(
    callHistory.reduce(
      (sum, h) =>
        sum +
        (typeof h.appCommissionRs === 'number'
          ? h.appCommissionRs
          : roundRs((h.chargedRs || 0) - (h.listenerEarnedRs || 0))),
      0,
    ),
  );
  const chatAndGiftGrossRs = roundRs(
    chatEarnings.reduce((sum, e) => sum + (e.amountRs || 0), 0),
  );
  const chatGiftEarningsOnly = chatEarnings.filter((e) =>
    isGiftChatEarning(e),
  );
  const chatMessageEarningsOnly = chatEarnings.filter(
    (e) => !isGiftChatEarning(e),
  );
  const giftRevenueRs = roundRs(
    chatGiftEarningsOnly.reduce((sum, e) => sum + (e.amountRs || 0), 0),
  );
  const paidChatRevenueRs = roundRs(
    chatMessageEarningsOnly.reduce((sum, e) => sum + (e.amountRs || 0), 0),
  );
  const chatHostShareRs = roundRs(
    chatMessageEarningsOnly.reduce((sum, e) => sum + (e.listenerEarnedRs || 0), 0),
  );
  const chatAndGiftAdminShareRs = roundRs(
    chatEarnings.reduce((sum, e) => sum + (e.adminCommissionRs || 0), 0),
  );
  const computedAppCommissionRs = roundRs(
    totalAppCommissionRs > 0
      ? totalAppCommissionRs
      : callAdminShareRs + chatAndGiftAdminShareRs,
  );
  const totalCallVolumeRs = roundRs(
    callGrossRs + chatAndGiftGrossRs > 0
      ? callGrossRs + chatAndGiftGrossRs
      : listenerEarningsRs + computedAppCommissionRs,
  );
  const liveListenersCount = approvedListeners.filter(
    (l) => l.isLive && (l.status ?? 'active') === 'active',
  ).length;
  const liveActiveCalls = activeCalls.filter(
    (c) => c.status === 'active' || c.status === 'ringing' || c.status === 'reconnecting',
  );
  const listenerPct = appConfig?.listenerPercent ?? 70;
  const adminPct = appConfig?.adminPercent ?? 30;
  const pendingWithdrawsCount = withdraws.filter((w) => w.status === 'Pending').length;
  const openReportsCount = reports.filter((r) => r.status === 'Open').length;

  const findApplicantUser = (userId: string) =>
    users.find((u) => u.id === userId) ?? null;

  const syncFromResponse = async (res: Response) => {
    if (!res.ok) return;
    const data = (await res.json()) as { state?: LikeAppState };
    if (data.state) onStateSynced?.(data.state);
  };

  const decideListener = async (
    listenerId: string,
    decision: 'Approved' | 'Rejected',
  ) => {
    const res = await fetch('/api/admin/listener-decision', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        listenerId,
        decision,
        reason: reasonMap[listenerId] || undefined,
      }),
    });
    await syncFromResponse(res);
  };

  const decideVerification = async (
    listenerId: string,
    decision: 'verified' | 'rejected',
  ) => {
    const res = await fetch('/api/admin/verify-decision', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        listenerId,
        decision,
        reason: reasonMap[`verify_${listenerId}`] || undefined,
      }),
    });
    await syncFromResponse(res);
  };

  const removeApprovedListener = async (listenerId: string) => {
    const res = await fetch('/api/admin/listener-remove', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ listenerId }),
    });
    await syncFromResponse(res);
  };

  const toggleUserBlock = async (userId: string, isBlocked: boolean) => {
    const res = await fetch('/api/admin/user-block', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, isBlocked }),
    });
    await syncFromResponse(res);
  };

  const confirmListenerBlock = async (e: FormEvent) => {
    e.preventDefault();
    if (!blockTarget || actionBusy) return;
    setActionBusy(true);
    try {
      const combinedReason = blockReasonText.trim()
        ? `${blockReasonPreset} — ${blockReasonText.trim()}`
        : blockReasonPreset;
      const res = await fetch('/api/admin/listener-block', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          listenerId: blockTarget.id,
          duration: blockDuration,
          reason: combinedReason,
          adminId: currentUserId,
        }),
      });
      await syncFromResponse(res);
      setBlockTarget(null);
      setBlockReasonText('');
    } finally {
      setActionBusy(false);
    }
  };

  const confirmListenerUnblock = async () => {
    if (!unblockConfirmTarget || actionBusy) return;
    setActionBusy(true);
    try {
      const res = await fetch('/api/admin/listener-unblock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          listenerId: unblockConfirmTarget.id,
          adminId: currentUserId,
          reason: 'Unblocked by Admin',
        }),
      });
      await syncFromResponse(res);
      setUnblockConfirmTarget(null);
    } finally {
      setActionBusy(false);
    }
  };

  const decideWithdraw = async (
    withdrawId: string,
    decision: 'Approved' | 'Rejected',
  ) => {
    const res = await fetch('/api/admin/withdraw-decision', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ withdrawId, decision }),
    });
    await syncFromResponse(res);
  };

  const updateReportStatus = async (
    reportId: string,
    status: 'Open' | 'Reviewed',
  ) => {
    const res = await fetch('/api/admin/report-status', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reportId, status }),
    });
    await syncFromResponse(res);
  };

  const saveCommission = async (e: FormEvent) => {
    e.preventDefault();
    setCommissionMsg(null);
    setCommissionErr(null);
    const check = validateCommissionSplit(listenerPctInput, adminPctInput);
    if (!check.ok) {
      setCommissionErr(check.error);
      return;
    }
    setSavingCommission(true);
    try {
      const res = await fetch('/api/admin/commission', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          adminId: currentUserId,
          listenerPercent: check.listenerPercent,
          adminPercent: check.adminPercent,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        state?: LikeAppState;
      };
      if (!res.ok) {
        setCommissionErr(data.error || 'Could not save commission split.');
        return;
      }
      if (data.state) onStateSynced?.(data.state);
      void updateCommissionConfigDoc({
        listenerPercent: check.listenerPercent,
        adminPercent: check.adminPercent,
        updatedBy: currentUserId,
      });
      setCommissionMsg(
        `Saved ${check.listenerPercent}% Listener / ${check.adminPercent}% Admin for future Call & Chat transactions.`,
      );
    } catch {
      setCommissionErr('Network error while saving commission settings.');
    } finally {
      setSavingCommission(false);
    }
  };

  const sendPromoNotification = async (e: FormEvent) => {
    e.preventDefault();
    if (!promoBody.trim()) return;
    setPromoStatus(null);
    const res = await fetch('/api/admin/promo-notification', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: promoTitle.trim(), body: promoBody.trim() }),
    });
    if (res.ok) {
      await syncFromResponse(res);
      setPromoBody('');
      setPromoStatus('Promo notification sent to all active users!');
    }
  };

  const filteredApprovedListeners = approvedListeners.filter((l) => {
    const st = l.status ?? 'active';
    if (listenerFilter === 'Active') return st === 'active';
    if (listenerFilter === 'Temp') return st === 'blocked_temp';
    if (listenerFilter === 'Permanent') return st === 'blocked_permanent';
    return true;
  });

  const filteredWithdraws = withdraws.filter((w) => {
    const matchesStatus =
      withdrawFilter === 'All' ? true : w.status === withdrawFilter;
    const q = withdrawSearch.trim().toLowerCase();
    const matchesQuery =
      !q ||
      w.listenerName.toLowerCase().includes(q) ||
      w.upiId.toLowerCase().includes(q) ||
      w.payoutRef.toLowerCase().includes(q);
    return matchesStatus && matchesQuery;
  });

  return (
    <div data-testid="admin-dashboard" className="space-y-5">
      <div className="rounded-3xl border border-slate-200 bg-white p-6 space-y-5 shadow-xs">
        <div>
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-6 w-6 text-[#0082FB]" aria-hidden="true" />
            <h1 className="text-2xl font-extrabold text-slate-900">
              OWNER ADMIN DASHBOARD
            </h1>
          </div>
          <p className="mt-1 text-sm text-slate-500">{copy.admin.subtitle}</p>
        </div>

        {/* Platform Summary KPIs */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div
            data-testid="admin-stat-total-users"
            className="rounded-2xl border border-slate-200 bg-slate-50 p-4"
          >
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
              <Users className="h-4 w-4 text-[#0082FB]" aria-hidden="true" />
              <span>Total Users</span>
            </div>
            <p className="mt-1.5 text-2xl font-extrabold text-slate-900 tabular-nums">
              {users.length}
            </p>
          </div>

          <div
            data-testid="admin-stat-total-listeners"
            className="rounded-2xl border border-slate-200 bg-slate-50 p-4"
          >
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
              <Headphones className="h-4 w-4 text-[#A033FF]" aria-hidden="true" />
              <span>Total Listeners</span>
            </div>
            <p className="mt-1.5 text-2xl font-extrabold text-slate-900 tabular-nums">
              {approvedListeners.length}
              <span className="ml-2 text-xs font-bold text-[#0082FB]">
                ({liveListenersCount} Live)
              </span>
            </p>
          </div>

          <div
            data-testid="admin-stat-total-earnings"
            className="rounded-2xl border border-[#0082FB]/25 bg-[#0082FB]/5 p-4"
          >
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
              <IndianRupee className="h-4 w-4 text-[#0082FB]" aria-hidden="true" />
              <span>Listeners ({listenerPct}%)</span>
            </div>
            <p className="mt-1.5 text-2xl font-extrabold text-[#0082FB] tabular-nums">
              ₹{formatRs(listenerEarningsRs)}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
              Total Volume: ₹{formatRs(totalCallVolumeRs)}
            </p>
          </div>

          <div
            data-testid="admin-stat-app-commission"
            className="rounded-2xl border border-[#A033FF]/25 bg-[#A033FF]/5 p-4"
          >
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
              <IndianRupee className="h-4 w-4 text-[#A033FF]" aria-hidden="true" />
              <span>App Commission ({adminPct}%)</span>
            </div>
            <p className="mt-1.5 text-2xl font-extrabold text-[#A033FF] tabular-nums">
              ₹{formatRs(computedAppCommissionRs)}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Current Split: {listenerPct}% Listener / {adminPct}% Admin
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {(
            [
              ['approved', `${copy.admin.tabHosts || 'Hosts'} (${approvedListeners.length})`],
              ['applications', `${copy.admin.tabApplications} (${pendingListeners.length})`],
              ['users', `${copy.admin.tabUsers} (${users.length})`],
              ['earnings', `${copy.admin.tabEarnings || 'Earnings'} (₹${formatRs(totalCallVolumeRs)})`],
              ['calls', `${copy.admin.tabCalls || 'Calls'} (${callHistory.length + liveActiveCalls.length})`],
              ['withdraws', `${copy.admin.tabWithdraws} (${pendingWithdrawsCount} Pending)`],
              ['verify', `Verify List (${pendingVerifications.length})`],
              ['reports', `Reports (${openReportsCount} Open)`],
              ['payments', `${copy.admin.tabPayments} (${payments.length})`],
              ['settings', 'Settings & Commission'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              data-testid={`admin-tab-${key}`}
              onClick={() => setTab(key)}
              className={`min-h-[40px] rounded-xl px-4 text-xs font-bold whitespace-nowrap cursor-pointer ${
                tab === key
                  ? 'bg-gradient-to-r from-[#0082FB] to-[#A033FF] text-white'
                  : 'border border-slate-200 bg-slate-50 text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* 1. Pending Listener Applications (Feature 8: NO raw ID photo, ONLY Name, Age, Photo + Blurred XXXX XXXX 1234) */}
      {tab === 'applications' && (
        <div className="space-y-4">
          {pendingListeners.length === 0 ? (
            <div
              data-testid="admin-no-pending-apps"
              className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500"
            >
              No pending listener applications right now.
            </div>
          ) : (
            pendingListeners.map((app) => {
              const applicantUser = findApplicantUser(app.userId);
              const maskedId =
                app.aadhaarMasked ||
                app.idProofNumberMasked ||
                maskIdProofNumber('1234');
              return (
                <div
                  key={app.id}
                  data-testid={`admin-app-card-${app.id}`}
                  className="rounded-3xl border border-slate-200 bg-white p-5 space-y-4 shadow-xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="flex items-center gap-3.5">
                      <img
                        src={app.profilePhotoUrl}
                        alt={app.fullName}
                        loading="lazy"
                        decoding="async"
                        className="h-16 w-16 shrink-0 rounded-2xl border border-slate-200 object-cover"
                      />
                      <div>
                        <h3 className="text-lg font-extrabold text-slate-900">
                          {app.fullName}
                        </h3>
                        <p className="text-xs font-semibold text-[#6D28D9]">
                          Age {app.ageYears} yrs (DOB: {app.dob}) · {app.topic} ·{' '}
                          {app.language}
                        </p>
                        <p className="mt-0.5 flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                          <Phone className="h-3.5 w-3.5 text-[#0082FB]" aria-hidden="true" />
                          <span>
                            {applicantUser?.phone
                              ? `+91 ${applicantUser.phone}`
                              : 'Google Account'}
                          </span>
                        </p>
                        <p className="mt-1 text-xs font-bold text-amber-700">
                          Status: {app.approvalStatus}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
                      <p className="mb-2 text-xs font-bold text-slate-700">
                        {copy.admin.voiceSample} ({app.voiceDurationSec}s)
                      </p>
                      <audio controls src={app.voiceSampleUrl} className="h-10 w-full" />
                    </div>

                    {/* Feature 8: Blurred ID Proof Only — Never render raw ID image */}
                    <div
                      data-testid={`admin-masked-id-box-${app.id}`}
                      className="rounded-2xl border border-[#0082FB]/25 bg-[#0082FB]/5 p-3.5 space-y-1.5"
                    >
                      <p className="text-xs font-bold text-slate-700">
                        {copy.admin.idProof}: {app.idProofType}
                      </p>
                      <p className="font-mono text-base font-black text-[#0082FB] tabular-nums">
                        {maskedId}
                      </p>
                      <p className="text-[11px] font-semibold text-slate-600">
                        {ID_MASK_SAFETY_NOTICE}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-3 border-t border-slate-100 pt-3">
                    <input
                      type="text"
                      value={reasonMap[app.id] ?? ''}
                      onChange={(e) =>
                        setReasonMap((prev) => ({
                          ...prev,
                          [app.id]: e.target.value,
                        }))
                      }
                      placeholder={copy.admin.rejectReasonPlaceholder}
                      className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0082FB] focus:outline-none"
                    />

                    <div className="grid grid-cols-2 gap-3">
                      <button
                        type="button"
                        data-testid={`admin-approve-btn-${app.id}`}
                        onClick={() => void decideListener(app.id, 'Approved')}
                        className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#0082FB] to-[#A033FF] px-4 text-xs font-extrabold text-white hover:opacity-95 cursor-pointer"
                      >
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        <span>{copy.admin.approve}</span>
                      </button>
                      <button
                        type="button"
                        data-testid={`admin-reject-btn-${app.id}`}
                        onClick={() => void decideListener(app.id, 'Rejected')}
                        className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 text-xs font-extrabold text-rose-700 hover:bg-rose-100 cursor-pointer"
                      >
                        <XCircle className="h-4 w-4" aria-hidden="true" />
                        <span>{copy.admin.reject}</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}

          {rejectedListeners.length > 0 && (
            <div className="rounded-3xl border border-slate-200 bg-white p-5 space-y-3">
              <h2 className="text-sm font-extrabold text-rose-700">
                Rejected Applications ({rejectedListeners.length})
              </h2>
              <div className="space-y-2">
                {rejectedListeners.map((app) => (
                  <div
                    key={app.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs"
                  >
                    <div>
                      <p className="font-bold text-slate-900">
                        {app.fullName} · Age {app.ageYears} yrs
                      </p>
                      <p className="text-rose-700">
                        {app.rejectionReason || 'Rejected'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void decideListener(app.id, 'Approved')}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-[#0082FB] px-3 text-xs font-bold text-white cursor-pointer"
                    >
                      Approve
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 2. Approved Listeners with Filter [All|Active|Temp|Permanent], Low Rating Warning, Block 1D/3D/7D/Permanent, Unblock Now & Block History */}
      {tab === 'approved' && (
        <div data-testid="admin-approved-list" className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white p-3">
            {(['All', 'Active', 'Temp', 'Permanent'] as const).map((filterKey) => (
              <button
                key={filterKey}
                type="button"
                data-testid={`admin-listener-filter-${filterKey.toLowerCase()}`}
                onClick={() => setListenerFilter(filterKey)}
                className={`min-h-[34px] rounded-xl px-3.5 text-xs font-extrabold cursor-pointer ${
                  listenerFilter === filterKey
                    ? 'bg-gradient-to-r from-[#0082FB] to-[#A033FF] text-white'
                    : 'bg-slate-100 text-slate-600 hover:text-slate-900'
                }`}
              >
                {filterKey}
              </button>
            ))}
          </div>

          {filteredApprovedListeners.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              No listeners matching {listenerFilter}.
            </div>
          ) : (
            filteredApprovedListeners.map((listener) => {
              const listenerUser = findApplicantUser(listener.userId);
              const blockStatus = listener.status ?? 'active';
              const avgRating = listener.avgRating ?? listener.rating ?? 5.0;
              const isLowRating =
                (listener.ratingCount ?? 0) > 0 &&
                avgRating < LOW_RATING_WARNING_THRESHOLD;
              const historyList = listener.blockHistory ?? [];
              const historyExpanded = expandedHistoryId === listener.id;

              return (
                <div
                  key={listener.id}
                  data-testid={`admin-approved-card-${listener.id}`}
                  className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5">
                      <img
                        src={listener.profilePhotoUrl}
                        alt={listener.fullName}
                        loading="lazy"
                        decoding="async"
                        className="h-14 w-14 shrink-0 rounded-2xl border border-slate-200 object-cover"
                      />
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-extrabold text-slate-900">
                            {listener.fullName}
                          </h3>
                          {listener.verificationStatus === 'verified' && (
                            <CheckCircle2
                              className="h-4 w-4 text-emerald-600"
                              aria-label="Verified"
                            />
                          )}
                          <span
                            data-testid={`admin-listener-status-badge-${listener.id}`}
                            className={`rounded-md px-2 py-0.5 text-[10px] font-extrabold ${
                              blockStatus === 'blocked_permanent'
                                ? 'bg-rose-100 text-rose-700'
                                : blockStatus === 'blocked_temp'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-emerald-50 text-emerald-700'
                            }`}
                          >
                            {blockStatus === 'blocked_permanent'
                              ? 'Permanent Blocked'
                              : blockStatus === 'blocked_temp'
                                ? `Temp Blocked (${listener.blockDuration || 'Temp'} · ${formatBlockCountdown(listener.blockedUntilMs)})`
                                : listener.isLive
                                  ? 'Active · LIVE'
                                  : 'Active · Offline'}
                          </span>
                          {isLowRating && (
                            <span
                              data-testid={`admin-low-rating-warning-${listener.id}`}
                              className="inline-flex items-center gap-1 rounded-md bg-rose-50 border border-rose-200 px-2 py-0.5 text-[10px] font-extrabold text-rose-700"
                            >
                              <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                              Low Rating ({avgRating.toFixed(1)} &lt; 2.5)
                            </span>
                          )}
                        </div>
                        <p className="text-xs font-semibold text-[#6D28D9]">
                          Age {listener.ageYears} yrs · ★ {avgRating.toFixed(1)} (
                          {listener.ratingCount ?? 0}) · {listener.topic}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {listenerUser?.phone
                            ? `+91 ${listenerUser.phone}`
                            : 'Google Account'}{' '}
                          · Earned: ₹{formatRs(listener.totalEarningsRs)}
                        </p>
                        {blockStatus !== 'active' && listener.blockReason && (
                          <p className="mt-1 text-xs font-bold text-rose-700">
                            Reason: {listener.blockReason}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {historyList.length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedHistoryId(historyExpanded ? null : listener.id)
                          }
                          className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-slate-700 cursor-pointer"
                        >
                          <History className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Block History ({historyList.length})</span>
                        </button>
                      )}

                      {blockStatus === 'active' ? (
                        <button
                          type="button"
                          data-testid={`admin-block-listener-btn-${listener.id}`}
                          onClick={() => {
                            setBlockTarget(listener);
                            setBlockDuration('1D');
                            setBlockReasonPreset(BLOCK_REASONS[0]);
                            setBlockReasonText('');
                          }}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 text-xs font-extrabold text-rose-700 hover:bg-rose-100 cursor-pointer"
                        >
                          <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Block</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          data-testid={`admin-unblock-listener-btn-${listener.id}`}
                          onClick={() => setUnblockConfirmTarget(listener)}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-extrabold text-white hover:bg-emerald-500 cursor-pointer"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Unblock Now</span>
                        </button>
                      )}

                      <button
                        type="button"
                        data-testid={`admin-remove-listener-btn-${listener.id}`}
                        onClick={() => void removeApprovedListener(listener.id)}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 text-xs font-extrabold text-amber-800 hover:bg-amber-100 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Remove</span>
                      </button>
                    </div>
                  </div>

                  {historyExpanded && historyList.length > 0 && (
                    <div
                      data-testid={`admin-block-history-${listener.id}`}
                      className="rounded-2xl border border-slate-200 bg-slate-50 p-3 space-y-1.5 text-xs"
                    >
                      <p className="font-extrabold text-slate-700">Block History</p>
                      {historyList.map((entry, idx) => (
                        <div
                          key={idx}
                          className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/60 pt-1.5"
                        >
                          <span className="font-bold text-slate-800">
                            {entry.action.toUpperCase()}{' '}
                            {entry.duration ? `(${entry.duration})` : ''} —{' '}
                            {entry.reason}
                          </span>
                          <span className="text-slate-500">
                            {new Date(entry.timestampMs).toLocaleString()}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* 3. Verify List (Feature 6 & 8: Selfie + Masked Aadhaar ONLY) */}
      {tab === 'verify' && (
        <div data-testid="admin-verify-list" className="space-y-4">
          {pendingVerifications.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              No pending verification requests right now.
            </div>
          ) : (
            pendingVerifications.map((listener) => (
              <div
                key={listener.id}
                data-testid={`admin-verify-card-${listener.id}`}
                className="rounded-3xl border border-slate-200 bg-white p-5 space-y-4 shadow-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <img
                      src={listener.selfieUrl || listener.profilePhotoUrl}
                      alt={listener.fullName}
                      className="h-16 w-16 rounded-2xl border border-slate-200 object-cover"
                    />
                    <div>
                      <h3 className="text-base font-extrabold text-slate-900">
                        {listener.fullName}
                      </h3>
                      <p className="text-xs font-semibold text-[#6D28D9]">
                        Age {listener.ageYears} yrs · Selfie Uploaded
                      </p>
                      <p className="mt-1 font-mono text-sm font-black text-[#0082FB]">
                        {listener.aadhaarMasked || 'XXXX XXXX 1234'}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {ID_MASK_SAFETY_NOTICE}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    data-testid={`admin-verify-approve-${listener.id}`}
                    onClick={() => void decideVerification(listener.id, 'verified')}
                    className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-emerald-600 text-xs font-extrabold text-white cursor-pointer"
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    <span>Approve</span>
                  </button>
                  <button
                    type="button"
                    data-testid={`admin-verify-reject-${listener.id}`}
                    onClick={() => void decideVerification(listener.id, 'rejected')}
                    className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 text-xs font-extrabold text-rose-700 cursor-pointer"
                  >
                    <XCircle className="h-4 w-4" aria-hidden="true" />
                    <span>Reject</span>
                  </button>
                </div>
              </div>
            ))
          )}

          {completedVerifications.length > 0 && (
            <div className="rounded-3xl border border-slate-200 bg-white p-5 space-y-2.5">
              <h2 className="text-sm font-extrabold text-slate-900">
                Verification History
              </h2>
              {completedVerifications.map((l) => (
                <div
                  key={l.id}
                  className="flex items-center justify-between rounded-2xl border border-slate-100 bg-slate-50 px-4 py-2.5 text-xs"
                >
                  <span className="font-bold text-slate-900">
                    {l.fullName} · {l.aadhaarMasked || 'XXXX XXXX 1234'}
                  </span>
                  <span
                    className={`rounded-md px-2 py-0.5 font-extrabold ${
                      l.verificationStatus === 'verified'
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-rose-50 text-rose-700'
                    }`}
                  >
                    {l.verificationStatus === 'verified' ? 'Verified' : 'Rejected'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Earnings Breakdown Tab (Calls + Paid Chats + Gifts + Commissions) */}
      {tab === 'earnings' && (
        <div data-testid="admin-earnings-panel" className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <p className="text-xs font-semibold text-slate-500">Total Platform Volume</p>
              <p className="mt-1 text-2xl font-black text-slate-900 tabular-nums">
                ₹{formatRs(totalCallVolumeRs)}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                Calls ₹{formatRs(callGrossRs)} · Chats ₹{formatRs(paidChatRevenueRs)} · Gifts ₹{formatRs(giftRevenueRs)}
              </p>
            </div>

            <div className="rounded-2xl border border-[#0082FB]/25 bg-[#0082FB]/5 p-4 shadow-xs">
              <p className="text-xs font-semibold text-slate-600">Hosts Share</p>
              <p className="mt-1 text-2xl font-black text-[#0082FB] tabular-nums">
                ₹{formatRs(listenerEarningsRs)}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                Calls: ₹{formatRs(callHostShareRs)} · Chats (50%): ₹{formatRs(chatHostShareRs)} · Gifts (100%): ₹{formatRs(giftRevenueRs)}
              </p>
            </div>

            <div className="rounded-2xl border border-[#A033FF]/25 bg-[#A033FF]/5 p-4 shadow-xs">
              <p className="text-xs font-semibold text-slate-600">Admin Commission</p>
              <p className="mt-1 text-2xl font-black text-[#A033FF] tabular-nums">
                ₹{formatRs(computedAppCommissionRs)}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                Calls: {listenerPct}%/{adminPct}% · Chats: 50%/50% · Gifts: ₹0
              </p>
            </div>

            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 shadow-xs">
              <p className="text-xs font-semibold text-emerald-700">Cashfree Deposits</p>
              <p className="mt-1 text-2xl font-black text-emerald-700 tabular-nums">
                ₹{formatRs(payments.reduce((sum, p) => sum + (p.amountRs || 0), 0))}
              </p>
              <p className="mt-0.5 text-[11px] text-emerald-700/80 tabular-nums">
                {payments.length} successful recharges
              </p>
            </div>
          </div>

          <div className="rounded-3xl border border-slate-200 bg-white p-5 space-y-3 shadow-xs">
            <h2 className="text-sm font-extrabold text-slate-900">
              Chat &amp; Gift Commission Ledger ({chatEarnings.length})
            </h2>
            {chatEarnings.length === 0 ? (
              <p className="py-4 text-center text-xs text-slate-500">
                No paid chat or gift transactions recorded yet.
              </p>
            ) : (
              <div className="space-y-2 max-h-96 overflow-y-auto">
                {[...chatEarnings].reverse().map((ce) => {
                  const isGift = isGiftChatEarning(ce);
                  const giftMeta = isGift
                    ? resolveGiftMetadataFromEarning(ce)
                    : null;
                  const listenerObj = listeners.find((l) => l.id === ce.listenerId);
                  return (
                    <div
                      key={ce.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-100 bg-slate-50 px-4 py-2.5 text-xs"
                    >
                      <div>
                        <p className="font-extrabold text-slate-900">
                          {isGift && giftMeta
                            ? `${giftMeta.emoji} ${giftMeta.name} Gift`
                            : 'Paid Chat Msg'}{' '}
                          · {listenerObj?.fullName || ce.listenerId}
                        </p>
                        <p className="text-[11px] text-slate-500 tabular-nums">
                          {new Date(ce.createdAtMs).toLocaleString()} ·{' '}
                          {isGift
                            ? 'Split 100% / 0% (No Commission)'
                            : `Split ${ce.listenerPercent}% / ${ce.adminPercent}%`}
                        </p>
                      </div>
                      <div className="text-right tabular-nums">
                        <p className="font-black text-slate-900">₹{formatRs(ce.amountRs)}</p>
                        <p className="text-[11px] text-[#0082FB]">
                          Host ₹{formatRs(ce.listenerEarnedRs)} · Admin ₹
                          {formatRs(ce.adminCommissionRs)}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Calls Tab (Active Calls + Full Call History) */}
      {tab === 'calls' && (
        <div data-testid="admin-calls-panel" className="space-y-4">
          {liveActiveCalls.length > 0 && (
            <div className="rounded-3xl border border-emerald-200 bg-emerald-50/70 p-5 space-y-2.5">
              <h2 className="text-sm font-extrabold text-emerald-800">
                Live &amp; Ringing Calls ({liveActiveCalls.length})
              </h2>
              {liveActiveCalls.map((c) => (
                <div
                  key={c.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-white px-4 py-3 text-xs"
                >
                  <div>
                    <p className="font-extrabold text-slate-900">
                      {c.callerName} → {c.listenerName} ({c.callType.toUpperCase()})
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Status: {c.status.toUpperCase()} · Billed: {c.billedSeconds}s
                    </p>
                  </div>
                  <span className="font-black text-[#0082FB] tabular-nums">
                    ₹{formatRs(c.totalChargedRs)}
                  </span>
                </div>
              ))}
            </div>
          )}

          <div className="rounded-3xl border border-slate-200 bg-white p-5 space-y-3 shadow-xs">
            <h2 className="text-sm font-extrabold text-slate-900">
              Completed Calls ({callHistory.length})
            </h2>
            {callHistory.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">
                No call logs recorded yet.
              </p>
            ) : (
              <div className="space-y-2.5">
                {callHistory.map((h) => (
                  <div
                    key={h.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-slate-50 px-4 py-3 text-xs"
                  >
                    <div>
                      <p className="font-extrabold text-slate-900">
                        {h.callerName} → {h.listenerName} · {h.callType.toUpperCase()}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                        {h.durationSeconds}s · {new Date(h.timestampMs).toLocaleString()} · Ended: {h.endedReason}
                      </p>
                    </div>
                    <div className="text-right tabular-nums">
                      <p className="font-black text-slate-900">₹{formatRs(h.chargedRs)}</p>
                      <p className="text-[11px] text-[#6D28D9]">
                        Host ₹{formatRs(h.listenerEarnedRs)} · Admin ₹{formatRs(h.appCommissionRs)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 4. Payouts / Withdraw Requests (Feature 9: Filter + Search + Approve / Reject) */}
      {tab === 'withdraws' && (
        <div data-testid="admin-payouts-panel" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5">
            <div className="flex flex-wrap gap-1.5">
              {(['All', 'Pending', 'Approved', 'Rejected'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  data-testid={`admin-withdraw-filter-${st.toLowerCase()}`}
                  onClick={() => setWithdrawFilter(st)}
                  className={`min-h-[34px] rounded-xl px-3 text-xs font-extrabold cursor-pointer ${
                    withdrawFilter === st
                      ? 'bg-gradient-to-r from-[#0082FB] to-[#A033FF] text-white'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>

            <div className="relative flex-1 min-w-[200px] max-w-xs">
              <Search
                className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="text"
                data-testid="admin-withdraw-search"
                value={withdrawSearch}
                onChange={(e) => setWithdrawSearch(e.target.value)}
                placeholder="Search Listener or UPI..."
                className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50 pr-3 pl-9 text-xs text-slate-900 focus:border-[#0082FB] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          {filteredWithdraws.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              No withdraw requests found.
            </div>
          ) : (
            filteredWithdraws.map((w) => {
              const feeRs = typeof w.feeRs === 'number' ? w.feeRs : 0;
              const netRs =
                typeof w.netAmountRs === 'number' ? w.netAmountRs : w.amountRs;
              return (
                <div
                  key={w.id}
                  data-testid={`admin-withdraw-card-${w.id}`}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3.5 text-xs shadow-xs"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="font-extrabold text-slate-900">
                        {w.listenerName} · {w.upiId}
                      </p>
                      <span
                        data-testid={`admin-withdraw-status-${w.id}`}
                        className={`rounded-md px-2 py-0.5 text-[10px] font-extrabold ${
                          w.status === 'Pending'
                            ? 'bg-amber-100 text-amber-800'
                            : w.status === 'Rejected'
                              ? 'bg-rose-100 text-rose-700'
                              : 'bg-emerald-50 text-emerald-700'
                        }`}
                      >
                        {w.status}
                      </span>
                    </div>
                    <p className="mt-0.5 text-slate-500 tabular-nums">
                      Gross: ₹{formatRs(w.amountRs)} · Fee: ₹{formatRs(feeRs)} · Net: ₹
                      {formatRs(netRs)} · {new Date(w.createdAtMs).toLocaleString()}
                    </p>
                  </div>

                  {w.status === 'Pending' ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        data-testid={`admin-withdraw-approve-${w.id}`}
                        onClick={() => void decideWithdraw(w.id, 'Approved')}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-xl bg-emerald-600 px-3.5 text-xs font-extrabold text-white cursor-pointer"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Approve</span>
                      </button>
                      <button
                        type="button"
                        data-testid={`admin-withdraw-reject-${w.id}`}
                        onClick={() => void decideWithdraw(w.id, 'Rejected')}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3.5 text-xs font-extrabold text-rose-700 cursor-pointer"
                      >
                        <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Reject</span>
                      </button>
                    </div>
                  ) : (
                    <span className="font-extrabold text-[#0082FB] tabular-nums">
                      ₹{formatRs(netRs)} · {w.status}
                    </span>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* 5. Safety Reports (Feature 4) */}
      {tab === 'reports' && (
        <div data-testid="admin-reports-list" className="space-y-3">
          {reports.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              No safety reports submitted yet.
            </div>
          ) : (
            reports.map((rep) => {
              const reportedListener = listeners.find(
                (l) => l.userId === rep.reportedId || l.id === rep.reportedId,
              );
              return (
                <div
                  key={rep.id}
                  data-testid={`admin-report-card-${rep.id}`}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-xs shadow-xs"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Flag className="h-4 w-4 text-rose-600" aria-hidden="true" />
                      <span className="font-extrabold text-slate-900">
                        {rep.reporterName} reported {rep.reportedName}
                      </span>
                      <span className="rounded-md bg-rose-50 px-2 py-0.5 text-[10px] font-extrabold text-rose-700">
                        {rep.reason}
                      </span>
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                        via {rep.source}
                      </span>
                      <span
                        className={`rounded-md px-2 py-0.5 text-[10px] font-extrabold ${
                          rep.status === 'Reviewed'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {rep.status}
                      </span>
                    </div>
                    {rep.details && <p className="text-slate-600">{rep.details}</p>}
                    <p className="text-[11px] text-slate-400">
                      {new Date(rep.createdAtMs).toLocaleString()}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      data-testid={`admin-report-toggle-${rep.id}`}
                      onClick={() =>
                        void updateReportStatus(
                          rep.id,
                          rep.status === 'Open' ? 'Reviewed' : 'Open',
                        )
                      }
                      className="min-h-[34px] rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-extrabold text-slate-700 cursor-pointer"
                    >
                      {rep.status === 'Open' ? 'Mark Reviewed' : 'Reopen'}
                    </button>
                    {reportedListener && (reportedListener.status ?? 'active') === 'active' && (
                      <button
                        type="button"
                        onClick={() => {
                          setBlockTarget(reportedListener);
                          setBlockDuration('1D');
                          setBlockReasonPreset(rep.reason);
                          setBlockReasonText(rep.details || '');
                        }}
                        className="min-h-[34px] rounded-xl bg-rose-600 px-3 text-xs font-extrabold text-white cursor-pointer"
                      >
                        Block Listener
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* 6. Manage Users */}
      {tab === 'users' && (
        <div className="space-y-2.5">
          {users.map((u) => (
            <div
              key={u.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-xs shadow-xs"
            >
              <div className="flex items-center gap-3">
                <Users className="h-4 w-4 text-[#0082FB]" aria-hidden="true" />
                <div>
                  <p className="font-bold text-slate-900">
                    {u.name} · Role: {u.role}
                  </p>
                  <p className="text-slate-500">
                    {u.phone ? `+91 ${u.phone}` : 'Google Account'} · Wallet: ₹
                    {formatRs(u.balanceRs)} · {u.isBlocked ? 'BLOCKED' : 'Active'}
                  </p>
                </div>
              </div>

              {u.role !== 'admin' && (
                <button
                  type="button"
                  onClick={() => void toggleUserBlock(u.id, !u.isBlocked)}
                  className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-3 text-xs font-bold cursor-pointer ${
                    u.isBlocked
                      ? 'bg-[#0082FB] text-white'
                      : 'border border-rose-200 bg-rose-50 text-rose-700'
                  }`}
                >
                  <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {u.isBlocked ? copy.admin.unblockUser : copy.admin.blockUser}
                  </span>
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* 7. Cashfree Payments */}
      {tab === 'payments' && (
        <div className="space-y-2.5">
          {payments.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              No Cashfree payments yet.
            </div>
          ) : (
            payments.map((p) => (
              <div
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-xs shadow-xs"
              >
                <div className="flex items-center gap-2.5">
                  <CreditCard className="h-4 w-4 text-[#0082FB]" aria-hidden="true" />
                  <div>
                    <p className="font-bold text-slate-900">
                      {p.userName} · {p.packTitle}
                    </p>
                    <p className="text-slate-500">
                      {p.method} ·{' '}
                      {p.cashfreePaymentId ||
                        p.cashfreeOrderId ||
                        (p as { razorpayPaymentId?: string }).razorpayPaymentId ||
                        p.id}{' '}
                      · {new Date(p.timestampMs).toLocaleString()}
                    </p>
                  </div>
                </div>
                <span className="font-extrabold text-[#0082FB] tabular-nums">
                  ₹{p.amountRs}
                </span>
              </div>
            ))
          )}
        </div>
      )}

      {/* 8. Settings: Dynamic Commission + Promo Notification (Features 7 & 11) */}
      {tab === 'settings' && (
        <div className="grid gap-5 md:grid-cols-2">
          <form
            data-testid="admin-commission-form"
            onSubmit={saveCommission}
            className="rounded-3xl border border-slate-200 bg-white p-5 space-y-4 shadow-xs"
          >
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0082FB]/10 text-[#0082FB]">
                <Percent className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  Commission Split
                </h2>
                <p className="text-xs text-slate-500">
                  Applies to future Call earnings only (Paid Chats stay 50%/50%, Gifts 100%). Past records stay unchanged.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="admin-commission-listener-pct"
                  className="block text-xs font-bold text-slate-700"
                >
                  Listener %
                </label>
                <input
                  id="admin-commission-listener-pct"
                  data-testid="admin-commission-listener-input"
                  type="number"
                  min={0}
                  max={100}
                  step="1"
                  value={listenerPctInput}
                  onChange={(e) => {
                    const v = e.target.value;
                    setListenerPctInput(v);
                    const num = Number(v);
                    if (Number.isFinite(num) && num >= 0 && num <= 100) {
                      setAdminPctInput(String(Math.round((100 - num) * 100) / 100));
                    }
                    setCommissionErr(null);
                    setCommissionMsg(null);
                  }}
                  className="mt-1 h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-black text-slate-900 tabular-nums"
                />
              </div>

              <div>
                <label
                  htmlFor="admin-commission-admin-pct"
                  className="block text-xs font-bold text-slate-700"
                >
                  Admin %
                </label>
                <input
                  id="admin-commission-admin-pct"
                  data-testid="admin-commission-admin-input"
                  type="number"
                  min={0}
                  max={100}
                  step="1"
                  value={adminPctInput}
                  onChange={(e) => {
                    const v = e.target.value;
                    setAdminPctInput(v);
                    const num = Number(v);
                    if (Number.isFinite(num) && num >= 0 && num <= 100) {
                      setListenerPctInput(String(Math.round((100 - num) * 100) / 100));
                    }
                    setCommissionErr(null);
                    setCommissionMsg(null);
                  }}
                  className="mt-1 h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-black text-slate-900 tabular-nums"
                />
              </div>
            </div>

            {commissionErr && (
              <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-600">
                {commissionErr}
              </p>
            )}
            {commissionMsg && (
              <p
                data-testid="admin-commission-success"
                className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-700"
              >
                {commissionMsg}
              </p>
            )}

            <button
              type="submit"
              data-testid="admin-commission-save-btn"
              disabled={savingCommission}
              className="min-h-[44px] w-full rounded-xl bg-gradient-to-r from-[#0082FB] to-[#A033FF] text-xs font-extrabold text-white cursor-pointer"
            >
              {savingCommission ? 'Saving...' : 'Save Commission'}
            </button>
          </form>

          <form
            data-testid="admin-promo-form"
            onSubmit={sendPromoNotification}
            className="rounded-3xl border border-slate-200 bg-white p-5 space-y-4 shadow-xs"
          >
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#A033FF]/10 text-[#A033FF]">
                <Megaphone className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  Promo Notification
                </h2>
                <p className="text-xs text-slate-500">
                  Send New Offer alert to users with notifications enabled
                </p>
              </div>
            </div>

            <input
              type="text"
              value={promoTitle}
              onChange={(e) => setPromoTitle(e.target.value)}
              placeholder="Offer title"
              className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm font-semibold text-slate-900"
            />
            <textarea
              rows={2}
              value={promoBody}
              onChange={(e) => setPromoBody(e.target.value)}
              placeholder="Offer details (e.g. Rs.30 = 10 Mins weekend offer!)"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-900"
            />
            {promoStatus && (
              <p className="rounded-xl bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-700">
                {promoStatus}
              </p>
            )}
            <button
              type="submit"
              className="min-h-[44px] w-full rounded-xl bg-gradient-to-r from-[#0082FB] to-[#A033FF] text-xs font-extrabold text-white cursor-pointer"
            >
              Send Promo Offer
            </button>
          </form>
        </div>
      )}

      {/* Admin Block Listener Modal (Feature 10: 1D, 3D, 7D, Permanent + Reason) */}
      {blockTarget && (
        <div
          data-testid="admin-block-listener-modal"
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-4 backdrop-blur-xs"
        >
          <form
            onSubmit={confirmListenerBlock}
            className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 text-slate-900 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <ShieldAlert className="h-5 w-5 text-rose-600" aria-hidden="true" />
                <h3 className="text-base font-black text-slate-900">
                  Block {blockTarget.fullName}
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close block modal"
                onClick={() => setBlockTarget(null)}
                className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div>
              <p className="text-xs font-bold text-slate-700">Duration</p>
              <div className="mt-2 grid grid-cols-4 gap-2">
                {(['1D', '3D', '7D', 'Permanent'] as const).map((dur) => (
                  <button
                    key={dur}
                    type="button"
                    data-testid={`admin-block-dur-${dur.toLowerCase()}`}
                    onClick={() => setBlockDuration(dur)}
                    className={`min-h-[40px] rounded-xl text-xs font-extrabold cursor-pointer ${
                      blockDuration === dur
                        ? 'bg-rose-600 text-white'
                        : 'border border-slate-200 bg-slate-50 text-slate-700'
                    }`}
                  >
                    {dur}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700">
                Reason
              </label>
              <select
                value={blockReasonPreset}
                onChange={(e) => setBlockReasonPreset(e.target.value)}
                className="mt-1 h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-900"
              >
                {BLOCK_REASONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700">
                Additional Note
              </label>
              <textarea
                rows={2}
                data-testid="admin-block-reason-input"
                value={blockReasonText}
                onChange={(e) => setBlockReasonText(e.target.value)}
                placeholder="Reason details visible to listener..."
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-900"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setBlockTarget(null)}
                className="min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 text-xs font-extrabold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                data-testid="admin-block-confirm-btn"
                disabled={actionBusy}
                className="min-h-[44px] rounded-xl bg-rose-600 text-xs font-extrabold text-white cursor-pointer"
              >
                {actionBusy ? 'Blocking...' : 'Confirm'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Admin Unblock Now Confirm Modal */}
      {unblockConfirmTarget && (
        <div
          data-testid="admin-unblock-confirm-modal"
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-4"
        >
          <div className="w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-6 text-center shadow-2xl space-y-4">
            <h3 className="text-base font-black text-slate-900">
              Unblock {unblockConfirmTarget.fullName} Now?
            </h3>
            <p className="text-xs text-slate-600">
              Listener status will be restored to Active so they can go online again.
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setUnblockConfirmTarget(null)}
                className="min-h-[42px] rounded-xl border border-slate-200 bg-slate-50 text-xs font-extrabold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                data-testid="admin-unblock-confirm-btn"
                disabled={actionBusy}
                onClick={() => void confirmListenerUnblock()}
                className="min-h-[42px] rounded-xl bg-emerald-600 text-xs font-extrabold text-white cursor-pointer"
              >
                {actionBusy ? 'Unblocking...' : 'Confirm Unblock'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
