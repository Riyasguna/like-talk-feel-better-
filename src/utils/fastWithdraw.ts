import {
  formatRs,
  roundRs,
  validateAndComputeWithdraw,
  type LikeAppState,
  type ListenerApplication,
  type WithdrawRecord,
} from './likeAppCore.ts';

export type PrepareWithdrawResult =
  | {
      ok: true;
      withdraw: WithdrawRecord;
      nextAvailableEarningsRs: number;
      nextWithdrawnRs: number;
    }
  | {
      ok: false;
      error: string;
    };

export function createClientWithdrawId(nowMs: number = Date.now()): string {
  const rand = Math.random().toString(36).slice(2, 6);
  return `wd_${nowMs}_${rand}`;
}

export function isValidClientWithdrawId(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^wd_[a-zA-Z0-9_-]{4,64}$/.test(value.trim())
  );
}

export function prepareOptimisticWithdraw(params: {
  listener: ListenerApplication;
  amountInput: number | string;
  upiInput?: string;
  nowMs?: number;
  withdrawId?: string;
}): PrepareWithdrawResult {
  const { listener, amountInput, upiInput, nowMs = Date.now() } = params;
  const targetUpi = (upiInput?.trim() || listener.savedUpiId || '').trim();
  const check = validateAndComputeWithdraw({
    availableEarningsRs: listener.availableEarningsRs,
    amountInput,
    upiId: targetUpi,
  });

  if (!check.ok) {
    return { ok: false, error: check.error };
  }

  const withdrawId = params.withdrawId || createClientWithdrawId(nowMs);
  const withdraw: WithdrawRecord = {
    id: withdrawId,
    listenerId: listener.id,
    listenerUserId: listener.userId,
    listenerName: listener.fullName,
    amountRs: check.amountRs,
    feeRs: check.feeRs,
    netAmountRs: check.netAmountRs,
    upiId: check.cleanUpiId,
    status: 'Pending',
    payoutRef: `cf_payout_${nowMs}`,
    createdAtMs: nowMs,
  };

  const nextAvailableEarningsRs = roundRs(
    Math.max(0, listener.availableEarningsRs - check.amountRs),
  );
  const nextWithdrawnRs = roundRs(listener.withdrawnRs + check.amountRs);

  return {
    ok: true,
    withdraw,
    nextAvailableEarningsRs,
    nextWithdrawnRs,
  };
}

export function applyOptimisticWithdrawToState(
  state: LikeAppState,
  withdraw: WithdrawRecord,
): LikeAppState {
  const existing = state.withdraws.some((w) => w.id === withdraw.id);
  const listeners = state.listeners.map((l) => {
    if (l.id !== withdraw.listenerId) return l;
    if (existing) return l;
    return {
      ...l,
      savedUpiId: withdraw.upiId,
      availableEarningsRs: roundRs(
        Math.max(0, l.availableEarningsRs - withdraw.amountRs),
      ),
      withdrawnRs: roundRs(l.withdrawnRs + withdraw.amountRs),
      updatedAtMs: withdraw.createdAtMs,
    };
  });

  const users = existing
    ? state.users
    : state.users.map((u) => {
        if (u.id !== withdraw.listenerUserId) return u;
        const netRs =
          typeof withdraw.netAmountRs === 'number'
            ? withdraw.netAmountRs
            : withdraw.amountRs;
        return {
          ...u,
          notifications: [
            {
              id: `notif_${withdraw.createdAtMs}`,
              userId: u.id,
              title: 'Withdraw Request Submitted',
              message: `₹${formatRs(netRs)} payout to ${withdraw.upiId} is Pending admin review.`,
              kind: 'payout' as const,
              type: 'withdraw' as const,
              targetTab: 'wallet' as const,
              read: false,
              createdAtMs: withdraw.createdAtMs,
            },
            ...u.notifications,
          ],
        };
      });

  const withdraws = existing
    ? state.withdraws
    : [withdraw, ...state.withdraws];

  return {
    ...state,
    listeners,
    users,
    withdraws,
  };
}

export function reconcileWithdrawsList(
  serverWithdraws: WithdrawRecord[],
  pendingLocalWithdraws: WithdrawRecord[],
): WithdrawRecord[] {
  if (pendingLocalWithdraws.length === 0) return serverWithdraws;
  const seen = new Set(serverWithdraws.map((w) => w.id));
  const merged = [...serverWithdraws];
  for (const w of pendingLocalWithdraws) {
    if (!seen.has(w.id)) {
      seen.add(w.id);
      merged.unshift(w);
    }
  }
  return merged;
}
