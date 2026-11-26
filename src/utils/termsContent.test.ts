import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TERMS_APP_NAME,
  TERMS_CONTACT_EMAIL,
  getTermsDocument,
  readAcceptedTermsState,
  saveAcceptedTermsState,
  type TermsSectionId,
} from './termsContent';

const REQUIRED_TERMS_SECTIONS: TermsSectionId[] = [
  'about-like',
  'adults-18-plus',
  'host-verification',
  'not-medical-service',
  'otp-login',
  'chat-privacy',
  'wallet-cashfree-payments',
  'no-refund',
  'user-rules',
  'data-deletion',
  'no-data-selling',
];

test('Terms & Conditions English & Tamil docs include all 11 required points, app name, and agree/accept copy', () => {
  for (const lang of ['en', 'ta'] as const) {
    const doc = getTermsDocument(lang);
    assert.equal(doc.lang, lang);
    assert.equal(doc.appName, 'LIKE - Talk & Feel Better');
    assert.equal(doc.contactEmail, 'support@likeapp.com');
    assert.equal(TERMS_APP_NAME, 'LIKE - Talk & Feel Better');
    assert.equal(TERMS_CONTACT_EMAIL, 'support@likeapp.com');

    assert.deepEqual(
      doc.sections.map((s) => s.id),
      REQUIRED_TERMS_SECTIONS,
    );
    assert.ok(doc.agreeCheckboxLabel.includes('I agree to Terms & Conditions'));
    assert.ok(doc.acceptButtonLabel.includes('Accept'));

    const body = doc.sections
      .flatMap((s) => [s.title, ...s.paragraphs])
      .join(' ')
      .toLowerCase();

    assert.ok(body.includes('18+'));
    assert.ok(body.includes('dob') || body.includes('voice sample'));
    assert.ok(body.includes('cashfree'));
    assert.ok(body.includes('otp'));
    assert.ok(body.includes('support@likeapp.com'));
  }
});

test('saveAcceptedTermsState and readAcceptedTermsState persist user acceptance cleanly', () => {
  const map = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
  };

  assert.deepEqual(readAcceptedTermsState(mockStorage), {
    accepted: false,
    acceptedAtMs: null,
  });

  saveAcceptedTermsState(1795600000000, mockStorage);
  assert.deepEqual(readAcceptedTermsState(mockStorage), {
    accepted: true,
    acceptedAtMs: 1795600000000,
  });
});
