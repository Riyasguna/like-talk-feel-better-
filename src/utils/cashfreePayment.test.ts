import test from 'node:test';
import assert from 'node:assert/strict';
import { RECHARGE_PACKS } from './likeAppCore.ts';
import {
  buildSafeCashfreeReturnUrl,
  evaluateCashfreeOrderVerification,
  formatAddedPackMinutesMessage,
  getCashfreeApiBase,
  normalizeCashfreeMode,
  normalizeCashfreePaymentMethod,
  sanitizeCashfreeCustomerId,
  sanitizeCashfreePhone,
} from './cashfreePayment.ts';

test('getCashfreeApiBase resolves sandbox for Test Mode and production otherwise', () => {
  assert.equal(normalizeCashfreeMode(undefined), 'sandbox');
  assert.equal(normalizeCashfreeMode('sandbox'), 'sandbox');
  assert.equal(normalizeCashfreeMode('production'), 'production');
  assert.equal(
    getCashfreeApiBase('sandbox'),
    'https://sandbox.cashfree.com/pg',
  );
  assert.equal(
    getCashfreeApiBase('production'),
    'https://api.cashfree.com/pg',
  );
});

test('all existing Audio, Video, and Combo packs remain intact for Cashfree', () => {
  assert.equal(RECHARGE_PACKS.length, 8);
  assert.equal(
    RECHARGE_PACKS.filter((p) => p.category === 'audio').length,
    3,
  );
  assert.equal(
    RECHARGE_PACKS.filter((p) => p.category === 'video').length,
    3,
  );
  assert.equal(
    RECHARGE_PACKS.filter((p) => p.category === 'combo').length,
    2,
  );
});

test('buildSafeCashfreeReturnUrl blocks non-http schemes and appends Cashfree order placeholder', () => {
  assert.equal(
    buildSafeCashfreeReturnUrl(
      'https://example.run.app/wallet',
      'http://localhost:3000',
      'combo-150',
    ),
    'https://example.run.app/?cf_order_id={order_id}&cf_pack_id=combo-150',
  );
  assert.equal(
    buildSafeCashfreeReturnUrl(
      'javascript:alert(1)',
      'http://localhost:3000',
      'audio-30',
    ),
    'http://localhost:3000/?cf_order_id={order_id}&cf_pack_id=audio-30',
  );
});

test('sanitizeCashfreeCustomerId and sanitizeCashfreePhone normalize inputs cleanly', () => {
  assert.equal(sanitizeCashfreeCustomerId('usr:123@abc'), 'usr_123_abc');
  assert.equal(sanitizeCashfreePhone('+91 98765 43210'), '9876543210');
  assert.equal(sanitizeCashfreePhone('invalid'), '9999999999');
});

test('evaluateCashfreeOrderVerification verifies PAID status, currency, and exact pack amount', () => {
  const combo = RECHARGE_PACKS.find((p) => p.id === 'combo-75')!;
  assert.deepEqual(
    evaluateCashfreeOrderVerification({
      orderStatus: 'PAID',
      orderAmount: 75,
      orderCurrency: 'INR',
      pack: combo,
    }),
    { ok: true, orderStatus: 'PAID' },
  );

  const unpaid = evaluateCashfreeOrderVerification({
    orderStatus: 'ACTIVE',
    orderAmount: 75,
    orderCurrency: 'INR',
    pack: combo,
  });
  assert.equal(unpaid.ok, false);

  const tampered = evaluateCashfreeOrderVerification({
    orderStatus: 'PAID',
    orderAmount: 1,
    orderCurrency: 'INR',
    pack: combo,
  });
  assert.equal(tampered.ok, false);
});

test('normalizeCashfreePaymentMethod and formatAddedPackMinutesMessage handle all pack types', () => {
  assert.equal(normalizeCashfreePaymentMethod('upi'), 'UPI');
  assert.equal(normalizeCashfreePaymentMethod('credit_card'), 'Card');
  assert.equal(normalizeCashfreePaymentMethod('net_banking'), 'NetBanking');
  assert.equal(normalizeCashfreePaymentMethod('wallet'), 'Wallet');
  assert.equal(normalizeCashfreePaymentMethod(undefined), 'Cashfree');

  const combo150 = RECHARGE_PACKS.find((p) => p.id === 'combo-150')!;
  assert.equal(
    formatAddedPackMinutesMessage(combo150),
    '₹150 added · +30 Audio Mins & +10 Video Mins credited to your wallet!',
  );
});
