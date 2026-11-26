import type { RechargePack } from './likeAppCore.ts';

export const CASHFREE_API_VERSION = '2023-08-01';

export type CashfreeMode = 'sandbox' | 'production';
export type CashfreePaymentMethod =
  | 'UPI'
  | 'Card'
  | 'NetBanking'
  | 'Wallet'
  | 'Cashfree';

export interface CashfreeVerifyResult {
  ok: boolean;
  reason?: string;
  orderStatus: string;
}

export function normalizeCashfreeMode(raw: string | undefined): CashfreeMode {
  return String(raw ?? '').trim().toLowerCase() === 'production'
    ? 'production'
    : 'sandbox';
}

export function getCashfreeApiBase(mode: CashfreeMode): string {
  return mode === 'production'
    ? 'https://api.cashfree.com/pg'
    : 'https://sandbox.cashfree.com/pg';
}

export function sanitizeCashfreeCustomerId(userId: string): string {
  const cleaned = String(userId ?? '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 50);
  return cleaned || 'like_user';
}

export function sanitizeCashfreePhone(phone: string | undefined): string {
  const digits = String(phone ?? '').replace(/\D/g, '');
  if (digits.length === 10) return digits;
  if (digits.length > 10 && digits.startsWith('91')) {
    const tail = digits.slice(-10);
    if (tail.length === 10) return tail;
  }
  return '9999999999';
}

export function buildSafeCashfreeReturnUrl(
  candidateOrigin: string | undefined,
  fallbackOrigin: string,
  packId: string,
): string {
  const pickOrigin = (raw: string | undefined): string | null => {
    if (!raw || typeof raw !== 'string') return null;
    try {
      const parsed = new URL(raw.trim());
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        return null;
      }
      return parsed.origin;
    } catch {
      return null;
    }
  };

  const origin =
    pickOrigin(candidateOrigin) ||
    pickOrigin(fallbackOrigin) ||
    'http://localhost:3000';
  const safePack = encodeURIComponent(packId);
  return `${origin}/?cf_order_id={order_id}&cf_pack_id=${safePack}`;
}

export function normalizeCashfreePaymentMethod(
  rawGroup: string | undefined,
): CashfreePaymentMethod {
  const val = String(rawGroup ?? '').trim().toLowerCase();
  if (!val) return 'Cashfree';
  if (val.includes('upi')) return 'UPI';
  if (val.includes('card')) return 'Card';
  if (val.includes('net_banking') || val.includes('netbanking')) {
    return 'NetBanking';
  }
  if (val.includes('wallet')) return 'Wallet';
  return 'Cashfree';
}

export function evaluateCashfreeOrderVerification(params: {
  orderStatus: string | undefined;
  orderAmount: number | string | undefined;
  orderCurrency: string | undefined;
  pack: RechargePack;
}): CashfreeVerifyResult {
  const status = String(params.orderStatus ?? '').trim().toUpperCase();
  if (status !== 'PAID') {
    return {
      ok: false,
      orderStatus: status || 'UNKNOWN',
      reason:
        status === 'ACTIVE'
          ? 'Payment was not completed in Cashfree Checkout.'
          : `Cashfree order status is ${status || 'UNKNOWN'}.`,
    };
  }

  const currency = String(params.orderCurrency ?? 'INR').trim().toUpperCase();
  if (currency !== 'INR') {
    return {
      ok: false,
      orderStatus: status,
      reason: `Unexpected currency (${currency}). Expected INR.`,
    };
  }

  const amount = Number(params.orderAmount);
  if (
    !Number.isFinite(amount) ||
    Math.abs(amount - params.pack.priceRs) >= 0.01
  ) {
    return {
      ok: false,
      orderStatus: status,
      reason: 'Paid amount does not match selected pack price.',
    };
  }

  return { ok: true, orderStatus: status };
}

export function formatAddedPackMinutesMessage(pack: RechargePack): string {
  const parts: string[] = [];
  if (pack.audioMinutes > 0) parts.push(`+${pack.audioMinutes} Audio Mins`);
  if (pack.videoMinutes > 0) parts.push(`+${pack.videoMinutes} Video Mins`);
  return parts.length > 0
    ? `₹${pack.priceRs} added · ${parts.join(' & ')} credited to your wallet!`
    : `₹${pack.priceRs} added to your LIKE Wallet!`;
}
