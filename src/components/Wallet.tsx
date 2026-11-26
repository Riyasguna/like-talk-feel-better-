import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowDownToLine,
  ArrowUpRight,
  CheckCircle2,
  CreditCard,
  Gift,
  Headphones,
  MessageSquare,
  Phone,
  Power,
  ShieldCheck,
  Video,
  Wallet as WalletIcon,
} from 'lucide-react';
import type { LikeAppCopy } from '../i18n/likeAppCopy';
import {
  RECHARGE_PACKS,
  calculateWithdrawFee,
  canListenerGoLive,
  computeTodayEarningsRs,
  computeTotalTalkMinutes,
  formatDurationMMSS,
  formatRs,
  getEstimatedRemainingMinutes,
  roundRs,
  type CallHistoryEntry,
  type ChatEarningRecord,
  type CommissionConfig,
  type LikeAppState,
  type LikeUser,
  type ListenerApplication,
  type PaymentRecord,
  type RechargePack,
  type WithdrawRecord,
} from '../utils/likeAppCore';
import { prepareOptimisticWithdraw } from '../utils/fastWithdraw';
import {
  clearPendingCashfreeOrder,
  openCashfreeCheckoutModal,
  savePendingCashfreeOrder,
} from '../utils/cashfreeClient';
import {
  formatAddedPackMinutesMessage,
  type CashfreeMode,
} from '../utils/cashfreePayment';
import {
  formatListenerGiftEarningLabel,
  isGiftChatEarning,
  resolveGiftMetadataFromEarning,
} from '../utils/chatAndSafety';

interface WalletProps {
  copy: LikeAppCopy;
  currentUser: LikeUser | null;
  myListenerApp: ListenerApplication | null;
  payments: PaymentRecord[];
  withdraws: WithdrawRecord[];
  callHistory: CallHistoryEntry[];
  chatEarnings?: ChatEarningRecord[];
  listeners?: ListenerApplication[];
  users?: LikeUser[];
  appConfig?: CommissionConfig;
  onOpenAuth: () => void;
  onOpenBecomeListener?: () => void;
  onOptimisticWithdraw?: (withdraw: WithdrawRecord) => void;
  onRollbackWithdraw?: (
    withdrawId: string,
    prevSnapshot: {
      listenerId: string;
      availableEarningsRs: number;
      withdrawnRs: number;
      savedUpiId?: string;
    },
  ) => void;
  onServerWithdrawSynced?: (state: LikeAppState) => void;
}

export function Wallet({
  copy,
  currentUser,
  myListenerApp,
  payments,
  withdraws,
  callHistory,
  chatEarnings = [],
  listeners = [],
  users = [],
  appConfig,
  onOpenAuth,
  onOpenBecomeListener,
  onOptimisticWithdraw,
  onRollbackWithdraw,
  onServerWithdrawSynced,
}: WalletProps) {
  const [packFilter, setPackFilter] = useState<'all' | 'audio' | 'video' | 'combo'>(
    'all',
  );
  const [activePayPackId, setActivePayPackId] = useState<string | null>(null);
  const [payError, setPayError] = useState<string | null>(null);
  const [paySuccess, setPaySuccess] = useState<string | null>(null);

  const [upiInput, setUpiInput] = useState(myListenerApp?.savedUpiId || '');
  const [withdrawAmount, setWithdrawAmount] = useState('50');
  const [upiSavedMsg, setUpiSavedMsg] = useState<string | null>(null);
  const [withdrawMsg, setWithdrawMsg] = useState<{
    kind: 'ok' | 'err';
    text: string;
  } | null>(null);
  const [submittingWithdraw, setSubmittingWithdraw] = useState(false);

  useEffect(() => {
    if (!upiInput && myListenerApp?.savedUpiId) {
      setUpiInput(myListenerApp.savedUpiId);
    }
  }, [myListenerApp?.savedUpiId, upiInput]);

  if (!currentUser) {
    return (
      <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-xs">
        <WalletIcon className="mx-auto h-10 w-10 text-[#0082FB]" aria-hidden="true" />
        <h2 className="mt-3 text-xl font-extrabold text-slate-900">
          {copy.wallet.title}
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          Login with Phone OTP or Google to access Wallet &amp; Transactions.
        </p>
        <button
          type="button"
          onClick={onOpenAuth}
          className="mt-5 inline-flex min-h-[46px] items-center justify-center rounded-xl bg-gradient-to-r from-[#0082FB] to-[#A033FF] px-6 text-sm font-bold text-white cursor-pointer"
        >
          {copy.nav.signIn}
        </button>
      </div>
    );
  }

  const isListener =
    currentUser.role === 'listener' || myListenerApp?.approvalStatus === 'Approved';
  const listenerPct = appConfig?.listenerPercent ?? 70;
  const adminPct = appConfig?.adminPercent ?? 30;

  // ============================================================================
  // LISTENER WALLET (Earnings, Instant Withdraw, Transaction History, Earnings History)
  // ============================================================================
  if (isListener) {
    const myWithdraws = withdraws.filter((w) => w.listenerUserId === currentUser.id);
    const myListenerCalls = myListenerApp
      ? callHistory.filter((h) => h.listenerId === myListenerApp.id)
      : [];
    const myListenerChatAndGiftEarnings = myListenerApp
      ? chatEarnings.filter((ce) => ce.listenerId === myListenerApp.id)
      : [];
    const myListenerGiftEarnings = myListenerChatAndGiftEarnings.filter((ce) =>
      isGiftChatEarning(ce),
    );
    const myListenerPaidChatEarnings = myListenerChatAndGiftEarnings.filter(
      (ce) => !isGiftChatEarning(ce),
    );
    const todayEarningsRs = myListenerApp
      ? computeTodayEarningsRs(
          callHistory,
          myListenerApp.id,
          Date.now(),
          chatEarnings,
        )
      : 0;
    const totalTalkMinutes = myListenerApp
      ? computeTotalTalkMinutes(callHistory, myListenerApp.id)
      : 0;
    const grossCallsPaidRs = roundRs(
      myListenerCalls.reduce((sum, h) => sum + (h.chargedRs || 0), 0),
    );
    const listenerCalls70Rs = roundRs(
      myListenerCalls.reduce(
        (sum, h) =>
          sum +
          (typeof h.listenerEarnedRs === 'number'
            ? h.listenerEarnedRs
            : roundRs((h.chargedRs || 0) * 0.7)),
        0,
      ),
    );
    const listenerChat50Rs = roundRs(
      myListenerPaidChatEarnings.reduce(
        (sum, ce) => sum + (ce.listenerEarnedRs || 0),
        0,
      ),
    );
    const appCommissionChatRs = roundRs(
      myListenerPaidChatEarnings.reduce(
        (sum, ce) => sum + (ce.adminCommissionRs || 0),
        0,
      ),
    );
    const listenerGifts100Rs = roundRs(
      myListenerGiftEarnings.reduce(
        (sum, ce) => sum + (ce.listenerEarnedRs || 0),
        0,
      ),
    );
    const appCommissionCallsRs = roundRs(
      myListenerCalls.reduce(
        (sum, h) =>
          sum +
          (typeof h.appCommissionRs === 'number'
            ? h.appCommissionRs
            : roundRs((h.chargedRs || 0) - (h.listenerEarnedRs || 0))),
        0,
      ),
    );
    const appCommissionTotalRs = roundRs(
      appCommissionCallsRs + appCommissionChatRs,
    );
    const listenerEarningsEntries = [
      ...myListenerCalls.map((h) => ({
        kind: 'call' as const,
        id: `earn_call_${h.id}`,
        timestampMs: h.timestampMs,
        call: h,
      })),
      ...myListenerChatAndGiftEarnings.map((ce) => ({
        kind: isGiftChatEarning(ce) ? ('gift' as const) : ('chat' as const),
        id: `earn_ce_${ce.id}`,
        timestampMs: ce.createdAtMs,
        earning: ce,
      })),
    ].sort((a, b) => b.timestampMs - a.timestampMs);

    const parsedWithdrawNum = Number(String(withdrawAmount).trim());
    const validPositivePreview =
      Number.isFinite(parsedWithdrawNum) && parsedWithdrawNum >= 50
        ? calculateWithdrawFee(parsedWithdrawNum)
        : null;

    const handleSaveUpi = async (e: FormEvent) => {
      e.preventDefault();
      if (!myListenerApp) return;
      setUpiSavedMsg(null);
      const res = await fetch('/api/wallet/save-upi', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          listenerId: myListenerApp.id,
          upiId: upiInput,
        }),
      });
      const d = (await res.json()) as { error?: string };
      if (!res.ok) {
        setUpiSavedMsg(d.error || 'Invalid UPI ID');
      } else {
        setUpiSavedMsg('Saved UPI ID for instant auto-payout.');
      }
    };

    const handleWithdraw = async (e: FormEvent) => {
      e.preventDefault();
      if (!myListenerApp || submittingWithdraw) return;

      const targetUpi = upiInput.trim() || myListenerApp.savedUpiId || '';
      const prepared = prepareOptimisticWithdraw({
        listener: myListenerApp,
        amountInput: withdrawAmount,
        upiInput: targetUpi,
      });

      if (!prepared.ok) {
        setWithdrawMsg({
          kind: 'err',
          text: prepared.error,
        });
        return;
      }

      const prevSnapshot = {
        listenerId: myListenerApp.id,
        availableEarningsRs: myListenerApp.availableEarningsRs,
        withdrawnRs: myListenerApp.withdrawnRs,
        savedUpiId: myListenerApp.savedUpiId,
      };
      const receivedRs =
        typeof prepared.withdraw.netAmountRs === 'number'
          ? prepared.withdraw.netAmountRs
          : prepared.withdraw.amountRs;

      onOptimisticWithdraw?.(prepared.withdraw);
      setWithdrawMsg({
        kind: 'ok',
        text: `Withdraw Request Submitted (Pending): ₹${formatRs(receivedRs)} to ${targetUpi}`,
      });
      setSubmittingWithdraw(true);

      try {
        const res = await fetch('/api/wallet/withdraw', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            listenerId: myListenerApp.id,
            amountInput: withdrawAmount,
            upiId: targetUpi,
            withdrawId: prepared.withdraw.id,
          }),
        });
        const d = (await res.json()) as {
          withdraw?: WithdrawRecord;
          state?: LikeAppState;
          error?: string;
        };
        if (!res.ok || !d.withdraw) {
          onRollbackWithdraw?.(prepared.withdraw.id, prevSnapshot);
          setWithdrawMsg({
            kind: 'err',
            text: d.error || 'Unable to process withdraw.',
          });
        } else if (d.state) {
          onServerWithdrawSynced?.(d.state);
        }
      } catch {
        onRollbackWithdraw?.(prepared.withdraw.id, prevSnapshot);
        setWithdrawMsg({
          kind: 'err',
          text: 'Network error while processing withdraw. Please try again.',
        });
      } finally {
        setSubmittingWithdraw(false);
      }
    };

    const toggleLiveStatus = async () => {
      if (!myListenerApp) return;
      await fetch('/api/listeners/toggle-live', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          listenerId: myListenerApp.id,
          isLive: !myListenerApp.isLive,
        }),
      });
    };

    if (!myListenerApp) {
      return (
        <section
          data-testid="listener-dashboard-incomplete"
          className="rounded-3xl border border-slate-200 bg-white p-8 text-center space-y-4 shadow-xs"
        >
          <Headphones className="mx-auto h-10 w-10 text-[#A033FF]" aria-hidden="true" />
          <h2 className="text-xl font-extrabold text-slate-900">
            {copy.wallet.listenerWalletTitle}
          </h2>
          <p className="text-sm text-slate-500">
            Submit your 18+ Listener verification (Voice Sample + ID Proof) to earn 70% on every call and withdraw directly to UPI.
          </p>
          {onOpenBecomeListener && (
            <button
              type="button"
              data-testid="listener-wallet-apply-btn"
              onClick={onOpenBecomeListener}
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-gradient-to-r from-[#0082FB] to-[#A033FF] px-6 text-sm font-bold text-white cursor-pointer"
            >
              {copy.nav.becomeListener}
            </button>
          )}
        </section>
      );
    }

    const canGoLive = canListenerGoLive(myListenerApp, currentUser);

    return (
      <div data-testid="listener-only-dashboard" className="space-y-5">
        {/* Dark Blue-Purple Hero Card */}
        <section className="rounded-3xl bg-gradient-to-br from-[#0F172A] via-[#1B124A] to-[#2B1055] p-6 text-white shadow-lg">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-blue-300">
                Listener Wallet · {listenerPct}% Calls · 50% Chats · 100% Gifts
              </p>
              <h1 className="mt-1 text-2xl font-black text-white">
                {copy.wallet.listenerWalletTitle}
              </h1>
              <p className="mt-1 text-xs font-semibold text-slate-300">
                Status: {myListenerApp.approvalStatus}
                {canGoLive
                  ? myListenerApp.isLive
                    ? ' · Currently ONLINE (Receiving Calls)'
                    : ' · Currently OFFLINE'
                  : ''}
              </p>
            </div>

            {canGoLive && (
              <button
                type="button"
                data-testid="wallet-toggle-live-btn"
                onClick={() => void toggleLiveStatus()}
                className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-5 text-xs font-extrabold cursor-pointer ${
                  myListenerApp.isLive
                    ? 'bg-gradient-to-r from-[#0082FB] to-[#A033FF] text-white'
                    : 'border border-white/25 bg-white/10 text-white hover:bg-white/20'
                }`}
              >
                <Power className="h-4 w-4" aria-hidden="true" />
                <span>
                  {myListenerApp.isLive
                    ? 'Online (Tap to Go Offline)'
                    : 'Offline (Tap to Go Online)'}
                </span>
              </button>
            )}
          </div>

          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
              <p className="text-xs text-slate-300">{copy.wallet.totalEarnings}</p>
              <p
                data-testid="listener-total-earnings"
                className="mt-1 text-2xl font-black text-white tabular-nums"
              >
                ₹{formatRs(myListenerApp.totalEarningsRs)}
              </p>
              <p className="mt-0.5 text-[11px] font-semibold text-blue-300">
                Calls {listenerPct}% · Chats 50% · Gifts 100%
              </p>
            </div>

            <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
              <p className="text-xs text-slate-300">Today Earnings</p>
              <p
                data-testid="listener-today-earnings"
                className="mt-1 text-2xl font-black text-purple-200 tabular-nums"
              >
                ₹{formatRs(todayEarningsRs)}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-400">Earned today</p>
            </div>

            <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
              <p className="text-xs text-slate-300">Total Mins Talked</p>
              <p
                data-testid="listener-total-mins"
                className="mt-1 text-2xl font-black text-white tabular-nums"
              >
                {totalTalkMinutes} Mins
              </p>
              <p className="mt-0.5 text-[11px] text-slate-400">
                {myListenerCalls.length} Calls
              </p>
            </div>

            <div className="rounded-2xl border border-[#0082FB]/40 bg-[#0082FB]/15 p-4">
              <p className="text-xs text-blue-200">
                {copy.wallet.availableBalance}
              </p>
              <p
                data-testid="listener-available-earnings"
                className="mt-1 text-2xl font-black text-white tabular-nums"
              >
                ₹{formatRs(myListenerApp.availableEarningsRs)}
              </p>
              <p className="mt-0.5 text-[11px] font-semibold text-blue-200 tabular-nums">
                Withdrawn: ₹{formatRs(myListenerApp.withdrawnRs)}
              </p>
            </div>
          </div>

          <div
            data-testid="listener-commission-split-card"
            className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-xs"
          >
            <div>
              <p className="font-extrabold text-white">
                Calls: {listenerPct}%/{adminPct}% · Chats: Listener 50% / App 50% · Gifts: 100% Tip (App ₹0)
              </p>
              <p className="mt-0.5 text-slate-300">
                Calls: ₹100 → You ₹{listenerPct} · App ₹{adminPct} | Chat: ₹1.50 → You ₹0.75 · App ₹0.75 | Gifts: ₹10 → You ₹10.00
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-4 font-bold tabular-nums">
              <span className="text-slate-200">
                Call Paid: ₹{formatRs(grossCallsPaidRs)}
              </span>
              <span className="text-blue-300">
                Your Call Share: ₹{formatRs(listenerCalls70Rs)}
              </span>
              <span
                data-testid="listener-chat-commission-summary"
                className="text-cyan-200"
              >
                Chat: Listener ₹{formatRs(listenerChat50Rs)} | App ₹{formatRs(appCommissionChatRs)}
              </span>
              <span className="text-emerald-300">
                Gifts (100%): ₹{formatRs(listenerGifts100Rs)}
              </span>
              <span className="text-purple-300">
                App Share: ₹{formatRs(appCommissionTotalRs)}
              </span>
            </div>
          </div>
        </section>

        {/* Withdraw Request (Pending / Approved / Rejected) */}
        <section
          data-testid="listener-withdraw-section"
          className="rounded-3xl border border-slate-200 bg-white p-6 space-y-5 shadow-xs"
        >
          <div>
            <h2 className="text-lg font-extrabold text-slate-900 sm:text-xl">
              UPI Withdraw (Pending → Admin Approved / Rejected)
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Minimum Withdraw ₹50 · ₹50-₹499 Fee: ₹5 Flat · ₹500 and Above Fee: 2%
            </p>
          </div>

          <form onSubmit={handleSaveUpi} className="flex flex-col gap-2 sm:flex-row">
            <input
              data-testid="save-upi-input"
              type="text"
              value={upiInput}
              onChange={(e) => setUpiInput(e.target.value)}
              placeholder="name@okhdfcbank"
              className="h-11 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm font-semibold text-slate-900 focus:border-[#0082FB] focus:bg-white focus:outline-none"
            />
            <button
              type="submit"
              data-testid="save-upi-btn"
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#0082FB]/30 bg-[#0082FB]/10 px-4 text-xs font-bold text-[#0082FB] hover:bg-[#0082FB]/15 cursor-pointer"
            >
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              <span>{copy.wallet.saveUpiBtn}</span>
            </button>
          </form>
          {upiSavedMsg && (
            <p className="text-xs font-semibold text-[#0082FB]">{upiSavedMsg}</p>
          )}

          <form
            onSubmit={handleWithdraw}
            className="flex flex-col gap-2 sm:flex-row sm:items-center"
          >
            <input
              data-testid="withdraw-amount-input"
              type="number"
              min={1}
              step="any"
              value={withdrawAmount}
              onChange={(e) => setWithdrawAmount(e.target.value)}
              placeholder="50"
              className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm font-bold text-slate-900 sm:w-44 focus:border-[#0082FB] focus:bg-white focus:outline-none tabular-nums"
            />
            <button
              type="submit"
              data-testid="withdraw-submit-btn"
              disabled={submittingWithdraw}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0082FB] to-[#A033FF] px-5 text-xs font-extrabold text-white shadow-sm hover:opacity-95 disabled:opacity-50 cursor-pointer"
            >
              <ArrowDownToLine className="h-4 w-4" aria-hidden="true" />
              <span>{copy.wallet.withdrawBtn}</span>
            </button>
          </form>

          <div
            data-testid="withdraw-fee-preview"
            className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs"
          >
            {validPositivePreview ? (
              <div className="flex flex-wrap items-center justify-between gap-3 font-bold tabular-nums">
                <span className="text-slate-600">
                  Withdraw: ₹{formatRs(validPositivePreview.grossAmountRs)}
                </span>
                <span className="text-amber-700">
                  Withdraw Fee ({validPositivePreview.grossAmountRs < 500 ? '₹5 Flat' : '2%'}): -₹
                  {formatRs(validPositivePreview.feeRs)}
                </span>
                <span className="text-[#0082FB]">
                  You Receive: ₹{formatRs(validPositivePreview.netAmountRs)}
                </span>
              </div>
            ) : (
              <p className="font-semibold text-amber-700">
                Minimum ₹50 needed to withdraw (₹50-₹499: ₹5 Flat Fee · ₹500 and Above: 2% Fee)
              </p>
            )}
          </div>

          {myListenerApp.availableEarningsRs < 50 && (
            <p
              data-testid="min-withdraw-notice"
              className="text-xs font-bold text-amber-700"
            >
              Minimum Rs.50 needed to withdraw
            </p>
          )}

          {withdrawMsg && (
            <div
              data-testid="withdraw-feedback"
              className={`rounded-xl border px-3.5 py-2.5 text-xs font-bold ${
                withdrawMsg.kind === 'ok'
                  ? 'border-[#0082FB]/30 bg-[#0082FB]/10 text-[#0082FB]'
                  : 'border-rose-200 bg-rose-50 text-rose-700'
              }`}
            >
              {withdrawMsg.text}
            </div>
          )}

          {/* Transaction History (Withdraws) */}
          <div className="space-y-2 border-t border-slate-100 pt-3">
            <h3 className="text-sm font-extrabold text-slate-900">
              Transaction History
            </h3>
            {myWithdraws.length === 0 ? (
              <p
                data-testid="listener-empty-transactions"
                className="rounded-2xl border border-slate-100 bg-slate-50 p-5 text-center text-xs font-semibold text-slate-500"
              >
                {copy.wallet.noTransactionsYet}
              </p>
            ) : (
              <div className="space-y-2">
                {myWithdraws.map((w) => {
                  const netRs =
                    typeof w.netAmountRs === 'number' ? w.netAmountRs : w.amountRs;
                  const feeRs = typeof w.feeRs === 'number' ? w.feeRs : 0;
                  const statusTone =
                    w.status === 'Rejected'
                      ? 'bg-rose-50 text-rose-700'
                      : w.status === 'Pending'
                        ? 'bg-amber-50 text-amber-800'
                        : 'bg-emerald-50 text-emerald-700';
                  return (
                    <div
                      key={w.id}
                      data-testid={`withdraw-row-${w.id}`}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs"
                    >
                      <div>
                        <p className="font-bold text-slate-900 tabular-nums">
                          ₹{formatRs(netRs)} · UPI: {w.upiId}
                          <span className="ml-2 text-slate-500">
                            (Gross ₹{formatRs(w.amountRs)} · Fee ₹{formatRs(feeRs)})
                          </span>
                        </p>
                        <p className="text-slate-500">
                          {new Date(w.createdAtMs).toLocaleString()} · Ref: {w.payoutRef}
                        </p>
                      </div>
                      <span
                        data-testid={`withdraw-status-${w.id}`}
                        className={`rounded-lg px-2.5 py-1 font-extrabold ${statusTone}`}
                      >
                        {w.status}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* Listener Earnings History (Calls + 100% Gifts + Paid Chats) */}
        <section
          data-testid="listener-call-history"
          className="rounded-3xl border border-slate-200 bg-white p-6 space-y-3 shadow-xs"
        >
          <h3 className="text-base font-extrabold text-slate-900">
            Earnings History
          </h3>
          {listenerEarningsEntries.length === 0 ? (
            <p
              data-testid="listener-empty-earnings-history"
              className="rounded-2xl border border-slate-100 bg-slate-50 p-5 text-center text-xs font-semibold text-slate-500"
            >
              {copy.wallet.noTransactionsYet}
            </p>
          ) : (
            <div className="space-y-2">
              {listenerEarningsEntries.map((entry) => {
                if (entry.kind === 'call') {
                  const h = entry.call;
                  const pct =
                    h.chargedRs > 0
                      ? Math.round((h.listenerEarnedRs / h.chargedRs) * 100)
                      : listenerPct;
                  return (
                    <div
                      key={entry.id}
                      data-testid={`listener-history-row-${h.callId}`}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs"
                    >
                      <div className="flex items-center gap-2.5">
                        {h.callType === 'video' ? (
                          <Video className="h-4 w-4 text-[#A033FF]" aria-hidden="true" />
                        ) : (
                          <Phone className="h-4 w-4 text-[#0082FB]" aria-hidden="true" />
                        )}
                        <div>
                          <p className="font-bold text-slate-900">
                            {h.callerName} · {h.callType.toUpperCase()} Call
                          </p>
                          <p className="text-slate-500 tabular-nums">
                            Duration: {formatDurationMMSS(h.durationSeconds)} · Paid ₹
                            {formatRs(h.chargedRs)}
                          </p>
                        </div>
                      </div>
                      <span className="font-extrabold text-[#0082FB] tabular-nums">
                        +₹{formatRs(h.listenerEarnedRs)} ({pct}%)
                      </span>
                    </div>
                  );
                }

                const ce = entry.earning;
                const senderUser = users.find((u) => u.id === ce.userId);
                const senderLabel = senderUser?.name || 'User';

                if (entry.kind === 'gift') {
                  const giftMeta = resolveGiftMetadataFromEarning(ce);
                  const giftSummary = formatListenerGiftEarningLabel(
                    giftMeta.name,
                    ce.amountRs,
                    ce.listenerEarnedRs,
                  );
                  return (
                    <div
                      key={entry.id}
                      data-testid={`listener-gift-row-${ce.id}`}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200/80 bg-emerald-50/40 px-4 py-3 text-xs"
                    >
                      <div className="flex items-center gap-2.5">
                        <Gift className="h-4 w-4 text-[#A033FF]" aria-hidden="true" />
                        <div>
                          <p className="font-bold text-slate-900 tabular-nums">
                            <span className="mr-1.5" aria-hidden="true">
                              {giftMeta.emoji}
                            </span>
                            {giftSummary}
                          </p>
                          <p className="text-slate-500 tabular-nums">
                            From {senderLabel} · 0% Commission ·{' '}
                            {new Date(ce.createdAtMs).toLocaleString()}
                          </p>
                        </div>
                      </div>
                      <span className="font-extrabold text-emerald-700 tabular-nums">
                        +₹{roundRs(ce.listenerEarnedRs).toFixed(2)} (100%)
                      </span>
                    </div>
                  );
                }

                return (
                  <div
                    key={entry.id}
                    data-testid={`listener-chat-earning-row-${ce.id}`}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs"
                  >
                    <div className="flex items-center gap-2.5">
                      <MessageSquare className="h-4 w-4 text-[#0082FB]" aria-hidden="true" />
                      <div>
                        <p className="font-bold text-slate-900 tabular-nums">
                          {senderLabel} · Paid Chat ₹{formatRs(ce.amountRs)}
                        </p>
                        <p className="text-slate-500 tabular-nums">
                          {new Date(ce.createdAtMs).toLocaleString()}
                        </p>
                      </div>
                    </div>
                    <span className="font-extrabold text-[#0082FB] tabular-nums">
                      +₹{formatRs(ce.listenerEarnedRs)} ({ce.listenerPercent}%)
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    );
  }

  // ============================================================================
  // USER / CALLER WALLET (Balance, Add Money via Cashfree, Transaction History)
  // ============================================================================
  const estAudioMins = getEstimatedRemainingMinutes(currentUser.balanceRs, 'audio');
  const estVideoMins = getEstimatedRemainingMinutes(currentUser.balanceRs, 'video');
  const filteredPacks =
    packFilter === 'all'
      ? RECHARGE_PACKS
      : RECHARGE_PACKS.filter((p) => p.category === packFilter);

  const myPayments = payments.filter((p) => p.userId === currentUser.id);
  const myCalls = callHistory.filter((h) => h.callerUserId === currentUser.id);
  const myChatDebits = chatEarnings.filter((ce) => ce.userId === currentUser.id);

  const transactions = [
    ...myPayments.map((p) => {
      const refId =
        p.cashfreePaymentId ||
        p.cashfreeOrderId ||
        (p as { razorpayPaymentId?: string }).razorpayPaymentId ||
        p.id;
      return {
        id: `tx_pay_${p.id}`,
        kind: 'credit' as const,
        title: `Added Money · ${p.packTitle}`,
        subtitle: `${p.method} · ${refId}`,
        amountRs: p.amountRs,
        timestampMs: p.timestampMs,
      };
    }),
    ...myCalls
      .filter((c) => c.chargedRs > 0)
      .map((c) => ({
        id: `tx_call_${c.id}`,
        kind: 'debit' as const,
        title: `${c.callType === 'video' ? 'Video' : 'Audio'} Call · ${c.listenerName}`,
        subtitle: `Duration ${formatDurationMMSS(c.durationSeconds)}`,
        amountRs: c.chargedRs,
        timestampMs: c.timestampMs,
      })),
    ...myChatDebits.map((ce) => {
      if (isGiftChatEarning(ce)) {
        const giftMeta = resolveGiftMetadataFromEarning(ce);
        const hostName =
          listeners.find((l) => l.id === ce.listenerId)?.fullName || '';
        return {
          id: `tx_gift_${ce.id}`,
          kind: 'debit' as const,
          title: `Gift Sent · ${giftMeta.emoji} ${giftMeta.name} Gift`,
          subtitle: hostName
            ? `To ${hostName} (100% Tip)`
            : '1-to-1 Chat Gift (100% Tip)',
          amountRs: ce.amountRs,
          timestampMs: ce.createdAtMs,
        };
      }
      return {
        id: `tx_chat_${ce.id}`,
        kind: 'debit' as const,
        title: 'Paid Chat Message',
        subtitle: '1-to-1 Safe Chat',
        amountRs: ce.amountRs,
        timestampMs: ce.createdAtMs,
      };
    }),
  ].sort((a, b) => b.timestampMs - a.timestampMs);

  const handleAddMoneyWithCashfree = async (pack: RechargePack) => {
    if (activePayPackId) return;
    setActivePayPackId(pack.id);
    setPayError(null);
    setPaySuccess(null);

    try {
      const orderRes = await fetch('/api/cashfree/create-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: currentUser.id,
          packId: pack.id,
          returnOrigin:
            typeof window !== 'undefined' ? window.location.origin : undefined,
        }),
      });
      const orderData = (await orderRes.json()) as {
        orderId?: string;
        paymentSessionId?: string;
        mode?: CashfreeMode;
        error?: string;
      };
      if (!orderRes.ok || !orderData.orderId || !orderData.paymentSessionId) {
        setPayError(orderData.error || 'Unable to create Cashfree order.');
        return;
      }

      savePendingCashfreeOrder({
        orderId: orderData.orderId,
        packId: pack.id,
        userId: currentUser.id,
        createdAtMs: Date.now(),
      });

      const checkoutResult = await openCashfreeCheckoutModal({
        paymentSessionId: orderData.paymentSessionId,
        mode: orderData.mode ?? 'sandbox',
      });

      if (checkoutResult.redirect) {
        return;
      }

      if (checkoutResult.error) {
        clearPendingCashfreeOrder();
        setPayError(
          checkoutResult.error.message ||
            'Cashfree payment cancelled or incomplete.',
        );
        return;
      }

      const verifyRes = await fetch('/api/cashfree/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: currentUser.id,
          packId: pack.id,
          orderId: orderData.orderId,
        }),
      });
      const verifyData = (await verifyRes.json()) as {
        ok?: boolean;
        verified?: boolean;
        state?: LikeAppState;
        error?: string;
      };

      clearPendingCashfreeOrder();

      if (!verifyRes.ok || !verifyData.ok) {
        setPayError(
          verifyData.error || 'Payment was not completed in Cashfree Checkout.',
        );
        return;
      }

      if (verifyData.state) {
        onServerWithdrawSynced?.(verifyData.state);
      }
      setPaySuccess(formatAddedPackMinutesMessage(pack));
    } catch (err) {
      setPayError(
        err instanceof Error
          ? err.message
          : 'Unable to complete Cashfree payment.',
      );
    } finally {
      setActivePayPackId(null);
    }
  };

  return (
    <div data-testid="caller-only-wallet" className="space-y-6">
      {payError && (
        <div
          role="alert"
          data-testid="wallet-payment-error"
          className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-700"
        >
          {payError}
        </div>
      )}
      {paySuccess && (
        <div
          role="status"
          data-testid="wallet-payment-success"
          className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-700"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{paySuccess}</span>
        </div>
      )}

      {/* Dark Blue-Purple User Wallet Balance Card */}
      <section className="rounded-3xl bg-gradient-to-br from-[#0F172A] via-[#1B124A] to-[#2B1055] p-6 text-white shadow-lg sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-blue-300">
              {copy.wallet.balanceRs}
            </p>
            <p
              data-testid="wallet-balance-rs"
              className="mt-1 text-3xl font-black text-white tabular-nums sm:text-4xl"
            >
              ₹{formatRs(currentUser.balanceRs)}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:gap-4">
            <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3">
              <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-blue-200">
                <Phone className="h-3.5 w-3.5 text-[#0082FB]" aria-hidden="true" />
                {copy.wallet.audioMinutesLeft}
              </p>
              <p
                data-testid="wallet-audio-mins"
                className="mt-1 text-lg font-extrabold text-white tabular-nums"
              >
                {estAudioMins} Mins{' '}
                <span className="text-xs font-medium text-slate-300">
                  (from ₹3/m)
                </span>
              </p>
              {(currentUser.audioPackMinutes ?? 0) > 0 && (
                <p
                  data-testid="wallet-audio-pack-mins"
                  className="mt-0.5 text-[11px] font-bold text-emerald-300 tabular-nums"
                >
                  Pack Credited: +{currentUser.audioPackMinutes} Mins
                </p>
              )}
            </div>

            <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3">
              <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-purple-200">
                <Video className="h-3.5 w-3.5 text-[#A033FF]" aria-hidden="true" />
                {copy.wallet.videoMinutesLeft}
              </p>
              <p
                data-testid="wallet-video-mins"
                className="mt-1 text-lg font-extrabold text-white tabular-nums"
              >
                {estVideoMins} Mins{' '}
                <span className="text-xs font-medium text-slate-300">
                  (from ₹8/m)
                </span>
              </p>
              {(currentUser.videoPackMinutes ?? 0) > 0 && (
                <p
                  data-testid="wallet-video-pack-mins"
                  className="mt-0.5 text-[11px] font-bold text-emerald-300 tabular-nums"
                >
                  Pack Credited: +{currentUser.videoPackMinutes} Mins
                </p>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Add Money / Recharge Packs */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-extrabold text-slate-900 sm:text-xl">
              {copy.wallet.packsTitle}
            </h2>
            <p className="mt-0.5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#0082FB]">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Cashfree Checkout · Test Mode (Sandbox)</span>
            </p>
          </div>
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
            {(
              [
                ['all', copy.wallet.tabAll],
                ['audio', copy.wallet.tabAudio],
                ['video', copy.wallet.tabVideo],
                ['combo', copy.wallet.tabCombo],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                data-testid={`pack-filter-${key}`}
                onClick={() => setPackFilter(key)}
                className={`min-h-[34px] rounded-lg px-3 text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
                  packFilter === key
                    ? 'bg-gradient-to-r from-[#0082FB] to-[#A033FF] text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {filteredPacks.map((pack) => (
            <div
              key={pack.id}
              data-testid={`recharge-pack-${pack.id}`}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs hover:border-[#0082FB]/40"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#0082FB]">
                    {pack.category} Pack
                  </span>
                  {pack.badgeEn && (
                    <span className="text-[11px] font-bold text-[#A033FF]">
                      {pack.badgeEn}
                    </span>
                  )}
                </div>
                <p className="mt-2 text-2xl font-black text-slate-900 tabular-nums">
                  ₹{pack.priceRs}
                </p>
                <p className="mt-1 text-xs font-semibold text-slate-600">
                  {pack.titleEn}
                </p>
              </div>

              <button
                type="button"
                data-testid={`buy-pack-${pack.id}`}
                disabled={activePayPackId !== null}
                onClick={() => void handleAddMoneyWithCashfree(pack)}
                className="mt-4 inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#0082FB] to-[#A033FF] px-3 py-2 text-xs font-bold text-white hover:opacity-95 disabled:opacity-60 cursor-pointer"
              >
                <CreditCard className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {activePayPackId === pack.id
                    ? 'Opening Cashfree...'
                    : copy.wallet.addMoneyBtn}
                </span>
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Transaction History */}
      <section className="rounded-3xl border border-slate-200 bg-white p-6 space-y-3 shadow-xs">
        <h3 className="text-base font-extrabold text-slate-900">
          {copy.wallet.paymentHistory}
        </h3>
        {transactions.length === 0 ? (
          <p
            data-testid="caller-empty-transactions"
            className="rounded-2xl border border-slate-100 bg-slate-50 p-6 text-center text-xs font-semibold text-slate-500"
          >
            {copy.wallet.noTransactionsYet}
          </p>
        ) : (
          <div className="space-y-2">
            {transactions.map((tx) => (
              <div
                key={tx.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <ArrowUpRight
                    className={`h-4 w-4 shrink-0 ${
                      tx.kind === 'credit' ? 'text-[#0082FB]' : 'text-[#A033FF]'
                    }`}
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p className="truncate font-bold text-slate-900">{tx.title}</p>
                    <p className="truncate text-slate-500">
                      {tx.subtitle} · {new Date(tx.timestampMs).toLocaleString()}
                    </p>
                  </div>
                </div>
                <span
                  className={`font-extrabold tabular-nums ${
                    tx.kind === 'credit' ? 'text-[#0082FB]' : 'text-slate-700'
                  }`}
                >
                  {tx.kind === 'credit' ? '+' : '-'}₹{formatRs(tx.amountRs)}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
