# PuneNest Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **PII Isolation**: User email, phone, and KYC references live exclusively in `/users/{userId}/private/info` and are readable/writable only by `request.auth.uid == userId` or `isAdmin()`. Public `/users/{userId}` never stores PII.
2. **Owner-Only Room Control & Verification Integrity**: A room listing must have `ownerId == request.auth.uid`. Non-admins cannot self-assign `verified: true` on creation or update. Only `isAdmin()` can toggle `verified`.
3. **Chat Participation Gate**: Messages in `/chats/{chatId}/messages/{messageId}` require reading the parent `/chats/{chatId}` document and verifying `request.auth.uid` is either `tenantId` or `ownerId`.
4. **Booking Lifecycle Integrity**: A booking cannot be created without an existing room (`exists(/databases/$(database)/documents/rooms/$(incoming().roomId))`), must start with `status == 'pending'` or `'active'`, and once `status` reaches `'completed'` or `'cancelled'`, non-admins cannot mutate it.
5. **Payment Immutability**: Rent payments in `/payments/{paymentId}` require an existing booking where the payer is `tenantId`, and are immutable after creation (`allow update, delete: if isAdmin()`).
6. **Maintenance Master Gate**: Maintenance tickets require an existing booking belonging to `tenantId` and `ownerId`. Tenants can create and read; owners can update `status` and `ownerNote`.
7. **Document Access Isolation**: Lease agreements and legal documents in `/documents/{docId}` are readable only by `tenantId`, `ownerId`, or `isAdmin()`.
8. **Saved Items Isolation**: `/savedRooms/{savedId}` and `/savedSearches/{searchId}` strictly enforce `resource.data.userId == request.auth.uid` on `get`, `list`, `create`, `update`, and `delete`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Privilege Escalation on User Profile**: `{ "uid": "u1", "displayName": "A", "accountType": "owner", "verifiedBadge": true }` -> **REJECT** (`verifiedBadge` cannot be `true` on non-admin create).
2. **PII Scraping**: `GET /users/otherUid/private/info` as `u1` -> **REJECT**.
3. **Shadow Ghost Field on Room**: Creating a room with extra field `{ ..., "isAdminFeatured": true }` -> **REJECT** (`hasOnly` check).
4. **Identity Spoofing on Room**: Creating a room with `ownerId: "victimUid"` while signed in as `attackerUid` -> **REJECT**.
5. **Self-Verifying Room Listing**: Updating own room with `{ "verified": true }` -> **REJECT** (only `isAdmin()` can alter `verified`).
6. **Resource Poisoning ID**: Writing `/rooms/<1500-char-id>` -> **REJECT** (`isValidId()` rejects >128 chars or invalid characters).
7. **Timestamp Forgery**: Creating a room with backdated `createdAt: "2020-01-01"` -> **REJECT** (`createdAt == request.time`).
8. **Cross-Tenant Chat Snooping**: Reading `/chats/c1/messages/m1` where `u3` is neither `tenantId` nor `ownerId` -> **REJECT**.
9. **Terminal Booking Mutation**: Updating a booking after `status == "cancelled"` -> **REJECT**.
10. **Fake Payment Injection**: Creating `/payments/p1` for a non-existent `bookingId` or as a different `tenantId` -> **REJECT**.
11. **Query Scraping Private Bookings**: Listing `/bookings` without filtering to `tenantId == uid` or `ownerId == uid` -> **REJECT**.
12. **Unverified Email Spoofing**: Signed-in token with `email == "larya6910@gmail.com"` and `email_verified == false` -> **REJECT** (`isAdmin()` requires `email_verified == true`).
