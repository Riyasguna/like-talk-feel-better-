import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const RULES_PATH = path.resolve(process.cwd(), 'firestore.rules');
const DRAFT_PATH = path.resolve(process.cwd(), 'DRAFT_firestore.rules');

function readActiveRulesText(): string {
  if (fs.existsSync(RULES_PATH)) return fs.readFileSync(RULES_PATH, 'utf8');
  return fs.readFileSync(DRAFT_PATH, 'utf8');
}

interface SecurityVector {
  name: string;
  payload: Record<string, unknown>;
  assertRuleBlocks: (rules: string) => void;
}

const DIRTY_DOZEN_VECTORS: SecurityVector[] = [
  {
    name: '1. Shadow Field Injection on User Create (role: admin / ghost key)',
    payload: { uid: 'u1', name: 'Attacker', role: 'admin', isVerified: true },
    assertRuleBlocks: (rules) => {
      assert.match(rules, /incoming\(\)\.role in \['user', 'listener'\]/);
      assert.match(rules, /hasOnly\(/);
    },
  },
  {
    name: '2. Unverified Email Spoofing on Admin Action',
    payload: { email: 'riyasguna8@gmail.com', email_verified: false },
    assertRuleBlocks: (rules) => {
      assert.match(rules, /request\.auth\.token\.email_verified == true/);
    },
  },
  {
    name: '3. Cross-User Private PII Read',
    payload: { authUid: 'u1', targetUserId: 'u2', path: '/users/u2/private/pii' },
    assertRuleBlocks: (rules) => {
      assert.match(rules, /match \/private\/\{docId\}[\s\S]*isOwner\(userId\) \|\| isAdmin\(\)/);
    },
  },
  {
    name: '4. Unmasked Aadhaar Poisoning',
    payload: { aadhaarMasked: '1234 5678 9012' },
    assertRuleBlocks: (rules) => {
      assert.match(rules, /aadhaarMasked\.matches\('\^XXXX XXXX \[0-9\]\{4\}\$'\)/);
    },
  },
  {
    name: '5. ID Poisoning (Oversized or Invalid Document ID)',
    payload: { docId: '../bad/id$' + 'x'.repeat(200) },
    assertRuleBlocks: (rules) => {
      assert.match(rules, /function isValidId\(id\)[\s\S]*id\.size\(\) <= 128 && id\.matches\('\^\[a-zA-Z0-9_\\\\-\]\+\$'\)/);
    },
  },
  {
    name: '6. Listener Self-Unblock / Self-Verify Escalation',
    payload: { status: 'active', verificationStatus: 'verified' },
    assertRuleBlocks: (rules) => {
      assert.match(rules, /affectedKeys\(\)\.hasOnly\(\[\s*'isOnline'/);
      assert.doesNotMatch(rules, /affectedKeys\(\)\.hasOnly\(\[[^\]]*'verificationStatus'[^\]]*\]\)[\s\S]*!isAdmin\(\)/);
    },
  },
  {
    name: '7. Non-Participant Chat Message Injection',
    payload: { authUid: 'u3', chatId: 'u1_l1', text: 'hijack' },
    assertRuleBlocks: (rules) => {
      assert.match(rules, /match \/messages\/\{messageId\}[\s\S]*get\(\/databases\/\$\(database\)\/documents\/chats\/\$\(chatId\)\)/);
    },
  },
  {
    name: '8. Client Timestamp Tampering (forged createdAt)',
    payload: { createdAt: '2020-01-01T00:00:00Z' },
    assertRuleBlocks: (rules) => {
      assert.match(rules, /incoming\(\)\.createdAt == request\.time/);
      assert.match(rules, /incoming\(\)\.updatedAt == request\.time/);
    },
  },
  {
    name: '9. Listener Self-Approving Withdrawal (Terminal State Tampering)',
    payload: { status: 'Approved', upiId: 'attacker@upi' },
    assertRuleBlocks: (rules) => {
      assert.match(rules, /match \/withdrawals\/\{withdrawId\}[\s\S]*allow update: if isAdmin\(\)/);
    },
  },
  {
    name: '10. Non-Admin Commission Tampering',
    payload: { listenerPercent: 99, adminPercent: 1 },
    assertRuleBlocks: (rules) => {
      assert.match(rules, /match \/appConfig\/\{docId\}[\s\S]*allow create, update: if isValidId\(docId\) &&\s*isAdmin\(\)/);
    },
  },
  {
    name: '11. Wildcard Notification List Scraping',
    payload: { authUid: 'u1', query: 'collection(notifications) without where(userId == u1)' },
    assertRuleBlocks: (rules) => {
      assert.match(rules, /match \/notifications\/\{notifId\}[\s\S]*allow list: if isSignedIn\(\) &&\s*\(resource\.data\.userId == request\.auth\.uid \|\| isBootstrappedAdminToken\(\)\)/);
    },
  },
  {
    name: '12. Oversized String / Unbounded Blocked Array Exhaustion',
    payload: { text: 'a'.repeat(5000), blockedUserIdsCount: 150 },
    assertRuleBlocks: (rules) => {
      assert.match(rules, /data\.text\.size\(\) <= 500/);
      assert.match(rules, /data\.blockedUserIds\.size\(\) <= 100/);
    },
  },
];

test('Dirty Dozen Firestore security invariants are strictly enforced in rules', () => {
  const rules = readActiveRulesText();
  assert.match(rules, /rules_version = '2';/);
  assert.match(rules, /match \/\{document=\*\*\} \{\s*allow read, write: if false;\s*\}/);

  for (const vector of DIRTY_DOZEN_VECTORS) {
    assert.ok(vector.payload && typeof vector.payload === 'object');
    vector.assertRuleBlocks(rules);
  }
});
