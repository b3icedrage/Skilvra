# Security Specification & Threat Model

## 1. Data Invariants
1. **PII Isolation**: User email addresses and account metadata in `/users/{userId}` are strictly readable and writable only by the authenticated owner (`request.auth.uid == userId`) or an administrator. List queries on `/users` are denied.
2. **Self-Assigned Role Prevention**: `/users/{userId}` creation requires `role == 'member'` and updates cannot alter `role`, `uid`, or `createdAt`.
3. **Provider Ownership & Immutability**: `/providers/{providerId}` requires `ownerId == request.auth.uid` on creation, `providerId == request.auth.uid`, and `ownerId` and `createdAt` remain immutable on update.
4. **Bounded Arrays & Strings**: Every string field enforces strict `.size()` bounds and `skills` is bounded to `1 <= skills.size() <= 12` with `skills[0] is string`.
5. **Booking Integrity & Terminal State Locking**: `/bookings/{bookingId}` requires `clientId == request.auth.uid` and `exists(/databases/$(database)/documents/providers/$(incoming().providerId))` on create. Once a booking reaches `'completed'` or `'cancelled'`, non-admin updates are blocked.
6. **Subscription Isolation**: `/subscriptions/{userId}` is accessible only to `request.auth.uid == userId` or an admin; list queries are denied.
7. **Verified Email Mandate**: All client write operations require `request.auth != null && request.auth.token.email_verified == true`.
8. **Temporal Integrity**: `createdAt` and `updatedAt` must equal `request.time`.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **User Role Escalation**: Create `/users/u1` with `{ role: 'admin', ... }`.
2. **User PII Cross-Read**: `get(/users/u2)` signed in as `u1`.
3. **User PII Collection Scrape**: `list(/users)` signed in as `u1`.
4. **Shadow Ghost Field on Provider**: Create `/providers/u1` with extra key `isVerifiedAdmin: true`.
5. **Provider Identity Spoofing**: Create `/providers/u1` with `ownerId: 'u2'` while signed in as `u1`.
6. **Unbounded ID Poisoning**: Create `/providers/<150-char-invalid-id!>` with non-alphanumeric chars.
7. **Unverified Email Write**: Create `/providers/u1` with `request.auth.token.email_verified == false`.
8. **Orphaned Booking**: Create `/bookings/b1` referencing non-existent `providerId: 'missing_provider'`.
9. **Booking Client Impersonation**: Create `/bookings/b1` with `clientId: 'victim_uid'` while signed in as `attacker_uid`.
10. **Booking Terminal State Bypass**: Update `/bookings/b1` from `status: 'completed'` back to `'pending'`.
11. **Booking Price Tampering**: Update `/bookings/b1` as provider attempting to change `totalCents` or `whopCheckoutId`.
12. **Subscription Cross-Tenant Write**: Write `/subscriptions/u2` while signed in as `u1`.
