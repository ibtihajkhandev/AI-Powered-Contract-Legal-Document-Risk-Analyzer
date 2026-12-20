/**
 * Firestore Security Rules Test Specification (Dirty Dozen)
 *
 * Run against the Firebase Local Emulator Suite when configured:
 *   firebase emulators:exec --only firestore "node --test firestore.rules.test.ts"
 */
export interface DirtyPayloadCase {
  id: number;
  name: string;
  operation: 'create' | 'update' | 'list';
  path: string;
  auth: { uid: string; email: string; email_verified: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: DirtyPayloadCase[] = [
  {
    id: 1,
    name: 'Self-assigned admin role on profile create',
    operation: 'create',
    path: 'users/alice',
    auth: { uid: 'alice', email: 'alice@example.com', email_verified: true },
    payload: { uid: 'alice', displayName: 'Alice', role: 'admin' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Profile role escalation on update',
    operation: 'update',
    path: 'users/alice',
    auth: { uid: 'alice', email: 'alice@example.com', email_verified: true },
    payload: { role: 'admin' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Shadow field injection on contract create',
    operation: 'create',
    path: 'contracts/c1',
    auth: { uid: 'alice', email: 'alice@example.com', email_verified: true },
    payload: { id: 'c1', ownerId: 'alice', isVerified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Cross-tenant contract creation',
    operation: 'create',
    path: 'contracts/c2',
    auth: { uid: 'alice', email: 'alice@example.com', email_verified: true },
    payload: { id: 'c2', ownerId: 'bob' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Unverified email write',
    operation: 'create',
    path: 'contracts/c3',
    auth: { uid: 'alice', email: 'alice@example.com', email_verified: false },
    payload: { id: 'c3', ownerId: 'alice' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Blanket list query without ownerId filter',
    operation: 'list',
    path: 'contracts',
    auth: { uid: 'alice', email: 'alice@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Oversized contract rawText (> 15000 chars)',
    operation: 'create',
    path: 'contracts/c4',
    auth: { uid: 'alice', email: 'alice@example.com', email_verified: true },
    payload: { id: 'c4', ownerId: 'alice', rawText: 'x'.repeat(16000) },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Out-of-range riskScore (> 100)',
    operation: 'create',
    path: 'contracts/c5',
    auth: { uid: 'alice', email: 'alice@example.com', email_verified: true },
    payload: { id: 'c5', ownerId: 'alice', riskScore: 150 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Immutable ownerId swap on contract update',
    operation: 'update',
    path: 'contracts/c1',
    auth: { uid: 'alice', email: 'alice@example.com', email_verified: true },
    payload: { ownerId: 'bob' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Client-spoofed createdAt timestamp on contract create',
    operation: 'create',
    path: 'contracts/c6',
    auth: { uid: 'alice', email: 'alice@example.com', email_verified: true },
    payload: { id: 'c6', ownerId: 'alice', createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Unauthorized riskScore tampering on contract update',
    operation: 'update',
    path: 'contracts/c1',
    auth: { uid: 'alice', email: 'alice@example.com', email_verified: true },
    payload: { riskScore: 0 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Poisoned document ID with invalid characters',
    operation: 'create',
    path: 'contracts/bad id!!$$',
    auth: { uid: 'alice', email: 'alice@example.com', email_verified: true },
    payload: { id: 'bad id!!$$', ownerId: 'alice' },
    expected: 'PERMISSION_DENIED',
  },
];
