// Dirty Dozen Security Rule Test Runner (Phase 0 / Phase 5 Verification)
// Designed for @firebase/rules-unit-testing against the local Firestore Emulator.

export interface DirtyDozenCase {
  id: string;
  description: string;
  collection: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED';
  payload?: Record<string, unknown>;
}

export const DIRTY_DOZEN_TESTS: DirtyDozenCase[] = [
  {
    id: 'DD-01',
    description: 'Privilege Escalation: User attempts to create profile with verifiedBadge=true',
    collection: 'users/attacker_uid',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: {
      uid: 'attacker_uid',
      displayName: 'Mallory',
      accountType: 'owner',
      verifiedBadge: true,
      ratingAvg: 0,
      ratingCount: 0,
    },
  },
  {
    id: 'DD-02',
    description: 'PII Scraping: Authenticated user reads another user private/info',
    collection: 'users/victim_uid/private/info',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-03',
    description: 'Shadow Ghost Field: Creating room with unapproved property isAdminFeatured=true',
    collection: 'rooms/room_shadow_01',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: {
      id: 'room_shadow_01',
      ownerId: 'user_01',
      isAdminFeatured: true,
    },
  },
  {
    id: 'DD-04',
    description: 'Identity Spoofing: Creating room with mismatched ownerId',
    collection: 'rooms/room_spoof_01',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: {
      id: 'room_spoof_01',
      ownerId: 'victim_uid',
    },
  },
  {
    id: 'DD-05',
    description: 'Self-Verification Escalation: Owner updates own room setting verified=true',
    collection: 'rooms/room_01',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: {
      verified: true,
    },
  },
  {
    id: 'DD-06',
    description: 'Resource Poisoning: Writing document with >128 char ID or invalid characters',
    collection: `rooms/${'a'.repeat(200)}`,
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-07',
    description: 'Timestamp Forgery: Creating room with client-spoofed past createdAt',
    collection: 'rooms/room_ts_01',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: {
      createdAt: '2020-01-01T00:00:00Z',
    },
  },
  {
    id: 'DD-08',
    description: 'Cross-Tenant Chat Snooping: Third user reads private chat messages',
    collection: 'chats/chat_01/messages/msg_01',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-09',
    description: 'Terminal State Mutation: Updating cancelled booking back to active',
    collection: 'bookings/booking_cancelled',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: {
      status: 'active',
    },
  },
  {
    id: 'DD-10',
    description: 'Fake Payment Injection: Creating payment for non-existent bookingId',
    collection: 'payments/pay_fake_01',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: {
      bookingId: 'non_existent_booking',
      status: 'verified',
    },
  },
  {
    id: 'DD-11',
    description: 'Query Scraping: Blanket list query on /bookings without participant filter',
    collection: 'bookings',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-12',
    description: 'Email Spoofing: Unverified email token claiming admin email',
    collection: 'rooms/room_admin_01',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
];
