import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PRIVACY_APP_NAME,
  PRIVACY_CONTACT_EMAIL,
  getPrivacyPolicyDocument,
  type PrivacyPolicySectionId,
} from './privacyPolicyContent';

const REQUIRED_SECTIONS: PrivacyPolicySectionId[] = [
  'data-we-collect',
  'how-we-use-data',
  'chat-call-privacy',
  'payment-wallet-data',
  'data-sharing',
  'data-safety',
  'user-rights',
  'delete-account',
  'contact-us',
];

test('Privacy Policy English & Tamil docs contain all 9 required sections, app name, and support email', () => {
  for (const lang of ['en', 'ta'] as const) {
    const doc = getPrivacyPolicyDocument(lang);
    assert.equal(doc.lang, lang);
    assert.equal(doc.appName, 'LIKE - Talk & Feel Better');
    assert.equal(doc.contactEmail, 'support@likeapp.com');
    assert.equal(PRIVACY_APP_NAME, 'LIKE - Talk & Feel Better');
    assert.equal(PRIVACY_CONTACT_EMAIL, 'support@likeapp.com');

    assert.deepEqual(
      doc.sections.map((s) => s.id),
      REQUIRED_SECTIONS,
    );

    const combinedText = [
      doc.pageTitle,
      doc.subtitle,
      ...doc.highlights.flatMap((h) => [h.title, h.detail]),
      ...doc.sections.flatMap((s) => [s.title, ...s.paragraphs, ...(s.bullets ?? [])]),
    ].join('\n');

    assert.ok(combinedText.includes('LIKE - Talk & Feel Better'));
    assert.ok(combinedText.includes('support@likeapp.com'));
  }
});

test('Privacy Policy explicitly covers private chats/calls, no data selling, secure UPI, and delete account anytime', () => {
  const enDoc = getPrivacyPolicyDocument('en');
  const enCombined = enDoc.sections
    .flatMap((s) => [s.title, ...s.paragraphs, ...(s.bullets ?? [])])
    .join(' ')
    .toLowerCase();

  assert.ok(enCombined.includes('private'));
  assert.ok(enCombined.includes("don't sell user data"));
  assert.ok(enCombined.includes('upi') && enCombined.includes('secure'));
  assert.ok(enCombined.includes('delete your account anytime'));

  const taDoc = getPrivacyPolicyDocument('ta');
  const taCombined = taDoc.sections
    .flatMap((s) => [s.title, ...s.paragraphs, ...(s.bullets ?? [])])
    .join(' ');

  assert.ok(taCombined.includes('தனிப்பட்டவை'));
  assert.ok(taCombined.includes('விற்பனை செய்வதில்லை'));
  assert.ok(taCombined.includes('UPI') && taCombined.includes('பாதுகாப்பானவை'));
  assert.ok(taCombined.includes('எப்போது வேண்டுமானாலும்') && taCombined.includes('நீக்கலாம்'));
});
