import {Booking, LeaseDocument, RentPayment, RoomListing, SavedSearchAlert} from '../types';

const VAULT_PREFIX = 'punenest_offline_v1_';

export interface OfflineVaultSnapshot {
  savedRooms: RoomListing[];
  bookings: Booking[];
  documents: LeaseDocument[];
  payments: RentPayment[];
  savedSearches: SavedSearchAlert[];
  lastSyncedAt: string;
}

const DEFAULT_SNAPSHOT: OfflineVaultSnapshot = {
  savedRooms: [],
  bookings: [],
  documents: [],
  payments: [],
  savedSearches: [],
  lastSyncedAt: '',
};

export function saveOfflineVault(uid: string | undefined, partial: Partial<OfflineVaultSnapshot>): void {
  if (typeof window === 'undefined') return;
  const key = `${VAULT_PREFIX}${uid || 'guest'}`;
  try {
    const existing = loadOfflineVault(uid);
    const merged: OfflineVaultSnapshot = {
      ...existing,
      ...partial,
      lastSyncedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(key, JSON.stringify(merged));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadOfflineVault(uid: string | undefined): OfflineVaultSnapshot {
  if (typeof window === 'undefined') return DEFAULT_SNAPSHOT;
  const key = `${VAULT_PREFIX}${uid || 'guest'}`;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return DEFAULT_SNAPSHOT;
    const parsed = JSON.parse(raw) as Partial<OfflineVaultSnapshot>;
    return {
      savedRooms: Array.isArray(parsed.savedRooms) ? parsed.savedRooms : [],
      bookings: Array.isArray(parsed.bookings) ? parsed.bookings : [],
      documents: Array.isArray(parsed.documents) ? parsed.documents : [],
      payments: Array.isArray(parsed.payments) ? parsed.payments : [],
      savedSearches: Array.isArray(parsed.savedSearches) ? parsed.savedSearches : [],
      lastSyncedAt: typeof parsed.lastSyncedAt === 'string' ? parsed.lastSyncedAt : '',
    };
  } catch {
    return DEFAULT_SNAPSHOT;
  }
}
