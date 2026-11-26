import type { CashfreeMode } from './cashfreePayment';

export interface CashfreeCheckoutResult {
  error?: { message?: string; code?: string };
  redirect?: boolean;
  paymentDetails?: { paymentMessage?: string };
}

interface CashfreeSdkInstance {
  checkout: (options: {
    paymentSessionId: string;
    redirectTarget?: '_modal' | '_self' | '_blank';
  }) => Promise<CashfreeCheckoutResult>;
}

declare global {
  interface Window {
    Cashfree?: (options: { mode: CashfreeMode }) => CashfreeSdkInstance;
  }
}

const CASHFREE_SDK_URL = 'https://sdk.cashfree.com/js/v3/cashfree.js';
const PENDING_ORDER_KEY = 'like_pending_cashfree_order_v1';

let sdkLoadPromise: Promise<
  (options: { mode: CashfreeMode }) => CashfreeSdkInstance
> | null = null;

export function loadCashfreeSdk(): Promise<
  (options: { mode: CashfreeMode }) => CashfreeSdkInstance
> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Cashfree SDK requires a browser window.'));
  }
  if (typeof window.Cashfree === 'function') {
    return Promise.resolve(window.Cashfree);
  }
  if (sdkLoadPromise) {
    return sdkLoadPromise;
  }

  sdkLoadPromise = new Promise((resolve, reject) => {
    const startMs = Date.now();
    const checkLoaded = () => {
      if (typeof window.Cashfree === 'function') {
        resolve(window.Cashfree);
        return true;
      }
      if (Date.now() - startMs > 10_000) {
        sdkLoadPromise = null;
        reject(new Error('Cashfree Checkout SDK failed to load. Please retry.'));
        return true;
      }
      return false;
    };

    const existingScript = document.querySelector<HTMLScriptElement>(
      `script[src="${CASHFREE_SDK_URL}"]`,
    );
    if (!existingScript) {
      const script = document.createElement('script');
      script.src = CASHFREE_SDK_URL;
      script.async = true;
      script.onload = () => {
        if (!checkLoaded()) {
          window.setTimeout(() => checkLoaded(), 50);
        }
      };
      script.onerror = () => {
        sdkLoadPromise = null;
        reject(
          new Error('Unable to load Cashfree Checkout SDK from sdk.cashfree.com.'),
        );
      };
      document.head.appendChild(script);
    }

    const pollId = window.setInterval(() => {
      if (checkLoaded()) {
        window.clearInterval(pollId);
      }
    }, 80);
  });

  return sdkLoadPromise;
}

export async function openCashfreeCheckoutModal(params: {
  paymentSessionId: string;
  mode?: CashfreeMode;
}): Promise<CashfreeCheckoutResult> {
  const CashfreeFactory = await loadCashfreeSdk();
  const cf = CashfreeFactory({ mode: params.mode ?? 'sandbox' });
  return cf.checkout({
    paymentSessionId: params.paymentSessionId,
    redirectTarget: '_modal',
  });
}

export interface PendingCashfreeOrder {
  orderId: string;
  packId: string;
  userId: string;
  createdAtMs: number;
}

export function savePendingCashfreeOrder(order: PendingCashfreeOrder): void {
  try {
    localStorage.setItem(PENDING_ORDER_KEY, JSON.stringify(order));
  } catch {
    // Ignore storage errors
  }
}

export function readPendingCashfreeOrder(): PendingCashfreeOrder | null {
  try {
    const raw = localStorage.getItem(PENDING_ORDER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PendingCashfreeOrder>;
    if (
      typeof parsed.orderId === 'string' &&
      typeof parsed.packId === 'string' &&
      typeof parsed.userId === 'string'
    ) {
      return {
        orderId: parsed.orderId,
        packId: parsed.packId,
        userId: parsed.userId,
        createdAtMs: Number(parsed.createdAtMs) || Date.now(),
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function clearPendingCashfreeOrder(): void {
  try {
    localStorage.removeItem(PENDING_ORDER_KEY);
  } catch {
    // Ignore storage errors
  }
}
