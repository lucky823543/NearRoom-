import {auth} from './firebase';
import {Booking, RentPayment, RoomListing, RoomStatus} from '../types';

async function authHeaders(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) return {'Content-Type': 'application/json'};
  const token = await user.getIdToken();
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

export async function syncUserToSql(params: {
  displayName: string;
  accountType: string;
  workplaceOrArea?: string;
  phone?: string;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  try {
    await fetch('/api/users/sync', {
      method: 'POST',
      headers: await authHeaders(),
      body: JSON.stringify(params),
    });
  } catch (err) {
    console.warn('Background user sync skipped:', err);
  }
}

export async function saveRoomToSql(room: RoomListing): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  try {
    await fetch('/api/rooms', {
      method: 'POST',
      headers: await authHeaders(),
      body: JSON.stringify(room),
    });
  } catch (err) {
    console.warn('Background room sync skipped:', err);
  }
}

export async function updateRoomInSql(
  roomId: string,
  updates: Partial<
    Pick<
      RoomListing,
      | 'title'
      | 'area'
      | 'nearbyTechPark'
      | 'address'
      | 'lat'
      | 'lng'
      | 'roomType'
      | 'monthlyRent'
      | 'deposit'
      | 'availableFrom'
      | 'genderPreference'
      | 'amenities'
      | 'photoUrls'
      | 'videoUrl'
      | 'description'
      | 'ownerPhone'
      | 'status'
      | 'verified'
    >
  >
): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  try {
    await fetch(`/api/rooms/${encodeURIComponent(roomId)}`, {
      method: 'PATCH',
      headers: await authHeaders(),
      body: JSON.stringify(updates),
    });
  } catch (err) {
    console.warn('Background room update skipped:', err);
  }
}

export async function deleteRoomsFromSql(roomIds: string[]): Promise<void> {
  const user = auth.currentUser;
  if (!user || roomIds.length === 0) return;
  try {
    await fetch('/api/rooms/bulk-delete', {
      method: 'POST',
      headers: await authHeaders(),
      body: JSON.stringify({roomIds}),
    });
  } catch (err) {
    console.warn('Background room delete skipped:', err);
  }
}

export async function saveBookingToSql(booking: Booking): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  try {
    await fetch('/api/bookings', {
      method: 'POST',
      headers: await authHeaders(),
      body: JSON.stringify(booking),
    });
  } catch (err) {
    console.warn('Background booking sync skipped:', err);
  }
}

export async function savePaymentToSql(payment: RentPayment): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  try {
    await fetch('/api/payments', {
      method: 'POST',
      headers: await authHeaders(),
      body: JSON.stringify(payment),
    });
  } catch (err) {
    console.warn('Background payment sync skipped:', err);
  }
}

export async function deletePaymentFromSql(paymentId: string): Promise<void> {
  const user = auth.currentUser;
  if (!user || !paymentId) return;
  try {
    await fetch(`/api/payments/${encodeURIComponent(paymentId)}`, {
      method: 'DELETE',
      headers: await authHeaders(),
    });
  } catch (err) {
    console.warn('Background payment delete skipped:', err);
  }
}
