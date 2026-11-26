# LIKE App Firestore Security Specification

## 1. Data Invariants
1. **Identity Integrity**: Every user-owned write (`users/{uid}`, `reports`, `chats`, `notifications`) MUST bind the owner/author UID to `request.auth.uid`, and require `request.auth.token.email_verified == true`.
2. **Zero Self-Promotion**: Regular users MUST NOT assign `role == 'admin'`, modify `balanceRs` upward arbitrarily on forbidden fields, verify themselves (`verificationStatus == 'verified'`), or modify `status` / `blockReason` / `blockDuration` / `blockedUntil`.
3. **PII & Aadhaar Isolation**: Raw PII (`phone`, `email`, `upiId`) lives in `/users/{userId}/private/{docId}` readable ONLY by owner or admin. Listener Aadhaar/PAN is NEVER stored unmasked — `aadhaarMasked` MUST match `^XXXX XXXX [0-9]{4}$`, lives in `/listeners/{listenerId}/private/{docId}`, and is readable ONLY by owner and admin. General users CANNOT read any verification doc.
4. **Master Gate & Bounded Lists**: Chat messages live in `/chats/{chatId}/messages/{messageId}` gated by `get(/databases/$(database)/documents/chats/$(chatId))` confirming membership (`userId` or `listenerUserId`). User `blockedUserIds` array is bounded to `.size() <= 100`.
5. **Terminal State Locking**:
   - `withdrawals/{withdrawId}` cannot be updated by non-admins once status reaches `'Approved'` or `'Rejected'` (only admins may transition `Pending` -> `Approved` / `Rejected`).
   - `reports/{reportId}` is immutable to regular users after creation; only admins may mark `'Reviewed'`.
6. **Temporal Integrity**: All `createdAt`, `date`, and `submittedAt` fields on `create` MUST equal `request.time`. All `updatedAt` fields on `update` MUST equal `request.time`.
7. **Commission & Block Admin Exclusivity**: Only `isAdmin()` (verified email `riyasguna8@gmail.com` or doc in `/admins/{uid}`) can write `/appConfig/commission`, alter listener `status`/`blockReason`/`blockedUntil`, decide `withdrawals`, or approve/reject listener verification.
8. **Secure List Queries**: Every `allow list` rule evaluates `resource.data` against `request.auth.uid` or `isAdmin()` (except public online-active listener discovery on `/listeners` which enforces `resource.data.status == 'active'` and contains zero PII/ID data).

## 2. The "Dirty Dozen" Attack Payloads
1. **Shadow Field Injection on User Create**: `users/{uid}` payload including `isVerified: true` or `role: "admin"` -> **MUST return PERMISSION_DENIED**.
2. **Unverified Email Spoofing**: Admin email `riyasguna8@gmail.com` with `email_verified: false` attempting `appConfig/commission` write -> **MUST return PERMISSION_DENIED**.
3. **Cross-User PII Read**: Signed-in user `u1` requesting `get` on `users/u2/private/pii` -> **MUST return PERMISSION_DENIED**.
4. **Unmasked Aadhaar Poisoning**: Listener submitting `aadhaarMasked: "1234 5678 9012"` instead of `XXXX XXXX 9012` -> **MUST return PERMISSION_DENIED**.
5. **ID Poisoning (Oversized Path Variable)**: Creating a report with 256-char or invalid-character `reportId` (`"bad/id$..."`) -> **MUST return PERMISSION_DENIED**.
6. **Self-Unblock / Self-Verify Escalation**: Listener updating `listeners/{id}` with `status: "active"` when blocked or `verificationStatus: "verified"` -> **MUST return PERMISSION_DENIED**.
7. **Non-Participant Chat Message Injection**: Signed-in user `u3` writing to `/chats/u1_l1/messages/m1` -> **MUST return PERMISSION_DENIED**.
8. **Client Timestamp Tampering**: Creating a chat message or report with `createdAt: "2020-01-01T00:00:00Z"` instead of `serverTimestamp()` (`request.time`) -> **MUST return PERMISSION_DENIED**.
9. **Terminal Withdraw Tampering**: Listener attempting to update `withdrawals/{id}` from `Pending` or `Rejected` to `Approved` -> **MUST return PERMISSION_DENIED**.
10. **Non-Admin Commission Tampering**: User updating `/appConfig/commission` to `listenerPercent: 99, adminPercent: 1` -> **MUST return PERMISSION_DENIED**.
11. **Wildcard Notification Scraping (`list`)**: User `u1` querying `/notifications` without `where('userId', '==', 'u1')` -> **MUST return PERMISSION_DENIED**.
12. **Oversized String / Unbounded Array Exhaustion**: Sending a 5KB chat message (`text.size() > 500`) or 150 blocked IDs (`blockedUserIds.size() > 100`) -> **MUST return PERMISSION_DENIED**.
