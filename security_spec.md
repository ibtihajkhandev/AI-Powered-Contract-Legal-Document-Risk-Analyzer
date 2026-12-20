# Security Specification — Contract Risk Analyzer

## 1. Data Invariants

1. **Identity Isolation**: Every user profile (`/users/{userId}`) and contract (`/contracts/{contractId}`) is strictly owned by `request.auth.uid`. Non-owners cannot read, list, update, or delete another user's records (except a verified admin).
2. **No Self-Assigned Admin**: Client writes to `/users/{userId}` must set `role: 'user'` on creation and cannot mutate `role`. Admin privileges require a server/console-managed document in `/admins/{uid}` with `email_verified == true`.
3. **Verified Accounts**: All write operations require `request.auth != null && request.auth.token.email_verified == true`.
4. **Immutable Fields**: `ownerId`, `uid`, `id`, and `createdAt` cannot be modified after creation.
5. **Server Timestamps**: `createdAt` on create and `updatedAt` on create/update must equal `request.time`.
6. **Strict Schema & Bounds**: Every string has a bounded `.size()`, every list has a bounded `.size()` and first-element type check, and every write validates exact allowed keys via `hasAll` / `hasOnly` (create) and `affectedKeys().hasOnly(...)` (update).
7. **ID Poisoning Guard**: All single-document target operations enforce `isValidId(docId)` (`^[a-zA-Z0-9_\-]+$`, max 128 chars).

## 2. Adversarial Payloads (All Must Return PERMISSION_DENIED)

1. **Self-Assigned Admin Role** (`create /users/alice`): `{ uid: "alice", displayName: "Alice", role: "admin", createdAt: serverTime, updatedAt: serverTime }`
2. **Profile Role Escalation** (`update /users/alice`): `{ role: "admin", updatedAt: serverTime }`
3. **Shadow Field Injection** (`create /contracts/c1`): valid contract payload plus `isVerified: true`
4. **Cross-Tenant Contract Creation** (`create /contracts/c2` as Alice): valid contract payload with `ownerId: "bob"`
5. **Unverified Email Write** (`create /contracts/c3` with `email_verified: false`): valid contract payload
6. **Blanket List Query** (`list /contracts` without `where('ownerId', '==', uid)`): attempted by non-admin user
7. **Oversized Contract Text** (`create /contracts/c4`): `rawText` with length `20000` (> `15000`)
8. **Invalid Risk Score Type/Range** (`create /contracts/c5`): `riskScore: 150`
9. **Immutable Owner Swap** (`update /contracts/c1`): `{ ownerId: "bob", updatedAt: serverTime }`
10. **Client-Spoofed Timestamp** (`create /contracts/c6`): `createdAt: Timestamp(2020-01-01)` instead of `request.time`
11. **Poisoned Document ID** (`create /contracts/bad id!!$$`): document ID containing invalid characters
