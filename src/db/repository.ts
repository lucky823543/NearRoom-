import {and, desc, eq, inArray, or} from 'drizzle-orm';
import {db} from './index.ts';
import {bookings, rentPayments, rooms} from './schema.ts';

export async function listRoomsFromSql() {
  try {
    return await db.select().from(rooms).orderBy(desc(rooms.createdAt));
  } catch (error) {
    console.error('Failed to list rooms from PostgreSQL:', error);
    throw new Error('Failed to load room listings.', {cause: error});
  }
}

export async function upsertRoomInSql(input: {
  id: string;
  ownerUid: string;
  ownerName: string;
  ownerPhone?: string;
  title: string;
  area: string;
  nearbyTechPark?: string;
  address: string;
  lat: number;
  lng: number;
  roomType: string;
  monthlyRent: number;
  deposit: number;
  availableFrom: string;
  genderPreference: string;
  amenities: string[];
  photoUrls: string[];
  videoUrl?: string;
  description: string;
  verified: boolean;
  status: string;
  ratingAvg?: number;
  ratingCount?: number;
}) {
  try {
    const result = await db
      .insert(rooms)
      .values({
        id: input.id,
        ownerUid: input.ownerUid,
        ownerName: input.ownerName,
        ownerPhone: input.ownerPhone || '',
        title: input.title,
        area: input.area,
        nearbyTechPark: input.nearbyTechPark || '',
        address: input.address,
        lat: input.lat,
        lng: input.lng,
        roomType: input.roomType,
        monthlyRent: input.monthlyRent,
        deposit: input.deposit,
        availableFrom: input.availableFrom,
        genderPreference: input.genderPreference,
        amenities: input.amenities,
        photoUrls: input.photoUrls,
        videoUrl: input.videoUrl || '',
        description: input.description,
        verified: input.verified,
        status: input.status,
        ratingAvg: input.ratingAvg ?? 5,
        ratingCount: input.ratingCount ?? 0,
      })
      .onConflictDoUpdate({
        target: rooms.id,
        set: {
          title: input.title,
          area: input.area,
          nearbyTechPark: input.nearbyTechPark || '',
          address: input.address,
          lat: input.lat,
          lng: input.lng,
          roomType: input.roomType,
          monthlyRent: input.monthlyRent,
          deposit: input.deposit,
          availableFrom: input.availableFrom,
          genderPreference: input.genderPreference,
          amenities: input.amenities,
          photoUrls: input.photoUrls,
          videoUrl: input.videoUrl || '',
          description: input.description,
          verified: input.verified,
          status: input.status,
          updatedAt: new Date(),
        },
      })
      .returning();
    return result[0];
  } catch (error) {
    console.error('Failed to upsert room in PostgreSQL:', error);
    throw new Error('Failed to save property listing.', {cause: error});
  }
}

export async function getRoomByIdFromSql(roomId: string) {
  try {
    const rows = await db.select().from(rooms).where(eq(rooms.id, roomId)).limit(1);
    return rows[0] || null;
  } catch (error) {
    console.error('Failed to fetch room from PostgreSQL:', error);
    throw new Error('Failed to fetch property listing.', {cause: error});
  }
}

export async function updateRoomFieldsInSql(
  roomId: string,
  updates: {
    title?: string;
    area?: string;
    nearbyTechPark?: string;
    address?: string;
    lat?: number;
    lng?: number;
    roomType?: string;
    monthlyRent?: number;
    deposit?: number;
    availableFrom?: string;
    genderPreference?: string;
    amenities?: string[];
    photoUrls?: string[];
    videoUrl?: string;
    description?: string;
    ownerPhone?: string;
    status?: string;
    verified?: boolean;
    ratingAvg?: number;
    ratingCount?: number;
  }
) {
  try {
    const result = await db
      .update(rooms)
      .set({
        ...(updates.title !== undefined ? {title: updates.title} : {}),
        ...(updates.area !== undefined ? {area: updates.area} : {}),
        ...(updates.nearbyTechPark !== undefined ? {nearbyTechPark: updates.nearbyTechPark} : {}),
        ...(updates.address !== undefined ? {address: updates.address} : {}),
        ...(updates.lat !== undefined ? {lat: updates.lat} : {}),
        ...(updates.lng !== undefined ? {lng: updates.lng} : {}),
        ...(updates.roomType !== undefined ? {roomType: updates.roomType} : {}),
        ...(updates.monthlyRent !== undefined ? {monthlyRent: updates.monthlyRent} : {}),
        ...(updates.deposit !== undefined ? {deposit: updates.deposit} : {}),
        ...(updates.availableFrom !== undefined ? {availableFrom: updates.availableFrom} : {}),
        ...(updates.genderPreference !== undefined
          ? {genderPreference: updates.genderPreference}
          : {}),
        ...(updates.amenities !== undefined ? {amenities: updates.amenities} : {}),
        ...(updates.photoUrls !== undefined ? {photoUrls: updates.photoUrls} : {}),
        ...(updates.videoUrl !== undefined ? {videoUrl: updates.videoUrl} : {}),
        ...(updates.description !== undefined ? {description: updates.description} : {}),
        ...(updates.ownerPhone !== undefined ? {ownerPhone: updates.ownerPhone} : {}),
        ...(updates.status !== undefined ? {status: updates.status} : {}),
        ...(updates.verified !== undefined ? {verified: updates.verified} : {}),
        ...(updates.ratingAvg !== undefined ? {ratingAvg: updates.ratingAvg} : {}),
        ...(updates.ratingCount !== undefined ? {ratingCount: updates.ratingCount} : {}),
        updatedAt: new Date(),
      })
      .where(eq(rooms.id, roomId))
      .returning();
    return result[0] || null;
  } catch (error) {
    console.error('Failed to update room in PostgreSQL:', error);
    throw new Error('Failed to update property listing.', {cause: error});
  }
}

export async function deleteRoomsInSql(roomIds: string[]) {
  if (roomIds.length === 0) return;
  try {
    await db.delete(rooms).where(inArray(rooms.id, roomIds));
  } catch (error) {
    console.error('Failed to delete rooms from PostgreSQL:', error);
    throw new Error('Failed to remove property listings.', {cause: error});
  }
}

export async function upsertBookingInSql(input: {
  id: string;
  roomId: string;
  roomTitle: string;
  area: string;
  tenantUid: string;
  tenantName: string;
  ownerUid: string;
  ownerName: string;
  monthlyRent: number;
  deposit: number;
  moveInDate: string;
  leaseEndDate: string;
  nextRentDueDate: string;
  status: string;
  rentStatus: string;
}) {
  try {
    const result = await db
      .insert(bookings)
      .values(input)
      .onConflictDoUpdate({
        target: bookings.id,
        set: {
          leaseEndDate: input.leaseEndDate,
          nextRentDueDate: input.nextRentDueDate,
          status: input.status,
          rentStatus: input.rentStatus,
          updatedAt: new Date(),
        },
      })
      .returning();
    return result[0];
  } catch (error) {
    console.error('Failed to save booking in PostgreSQL:', error);
    throw new Error('Failed to save booking record.', {cause: error});
  }
}

export async function listUserBookingsFromSql(uid: string) {
  try {
    return await db
      .select()
      .from(bookings)
      .where(or(eq(bookings.tenantUid, uid), eq(bookings.ownerUid, uid)))
      .orderBy(desc(bookings.createdAt));
  } catch (error) {
    console.error('Failed to list user bookings from PostgreSQL:', error);
    throw new Error('Failed to load bookings.', {cause: error});
  }
}

export async function recordRentPaymentInSql(input: {
  id: string;
  bookingId: string;
  roomId: string;
  roomTitle: string;
  tenantUid: string;
  ownerUid: string;
  amount: number;
  paymentType: string;
  paymentMethod: string;
  transactionRef: string;
  monthLabel: string;
  status: string;
}) {
  try {
    const result = await db
      .insert(rentPayments)
      .values(input)
      .onConflictDoNothing({target: rentPayments.id})
      .returning();
    return result[0] || null;
  } catch (error) {
    console.error('Failed to record payment in PostgreSQL:', error);
    throw new Error('Failed to record payment.', {cause: error});
  }
}

export async function listUserPaymentsFromSql(uid: string) {
  try {
    return await db
      .select()
      .from(rentPayments)
      .where(or(eq(rentPayments.tenantUid, uid), eq(rentPayments.ownerUid, uid)))
      .orderBy(desc(rentPayments.paidAt));
  } catch (error) {
    console.error('Failed to list user payments from PostgreSQL:', error);
    throw new Error('Failed to load payments.', {cause: error});
  }
}

export async function getPaymentByIdFromSql(paymentId: string) {
  try {
    const result = await db
      .select()
      .from(rentPayments)
      .where(eq(rentPayments.id, paymentId))
      .limit(1);
    return result[0] || null;
  } catch (error) {
    console.error('Failed to fetch payment by ID from PostgreSQL:', error);
    throw new Error('Failed to load payment receipt.', {cause: error});
  }
}

export async function deletePaymentInSql(paymentId: string) {
  try {
    await db.delete(rentPayments).where(eq(rentPayments.id, paymentId));
  } catch (error) {
    console.error('Failed to delete payment from PostgreSQL:', error);
    throw new Error('Failed to delete payment receipt.', {cause: error});
  }
}
