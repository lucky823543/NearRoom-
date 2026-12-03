import {relations} from 'drizzle-orm';
import {
  boolean,
  doublePrecision,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

// Users linked to Firebase Auth UID
export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name').notNull().default('NearRoom User'),
  accountType: text('account_type').notNull().default('tenant'),
  workplaceOrArea: text('workplace_or_area').notNull().default('India'),
  phone: text('phone').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Property listings stored in PostgreSQL
export const rooms = pgTable('rooms', {
  id: text('id').primaryKey(),
  ownerUid: text('owner_uid').notNull(),
  ownerName: text('owner_name').notNull(),
  ownerPhone: text('owner_phone').notNull().default(''),
  title: text('title').notNull(),
  area: text('area').notNull(),
  nearbyTechPark: text('nearby_tech_park').notNull().default(''),
  address: text('address').notNull(),
  lat: doublePrecision('lat').notNull(),
  lng: doublePrecision('lng').notNull(),
  roomType: text('room_type').notNull(),
  monthlyRent: integer('monthly_rent').notNull(),
  deposit: integer('deposit').notNull(),
  availableFrom: text('available_from').notNull(),
  genderPreference: text('gender_preference').notNull(),
  amenities: jsonb('amenities').$type<string[]>().notNull().default([]),
  photoUrls: jsonb('photo_urls').$type<string[]>().notNull().default([]),
  videoUrl: text('video_url').notNull().default(''),
  description: text('description').notNull().default(''),
  verified: boolean('verified').notNull().default(false),
  status: text('status').notNull().default('available'),
  ratingAvg: doublePrecision('rating_avg').notNull().default(5),
  ratingCount: integer('rating_count').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Room bookings & active leases
export const bookings = pgTable('bookings', {
  id: text('id').primaryKey(),
  roomId: text('room_id').notNull(),
  roomTitle: text('room_title').notNull(),
  area: text('area').notNull(),
  tenantUid: text('tenant_uid').notNull(),
  tenantName: text('tenant_name').notNull(),
  ownerUid: text('owner_uid').notNull(),
  ownerName: text('owner_name').notNull(),
  monthlyRent: integer('monthly_rent').notNull(),
  deposit: integer('deposit').notNull(),
  moveInDate: text('move_in_date').notNull(),
  leaseEndDate: text('lease_end_date').notNull(),
  nextRentDueDate: text('next_rent_due_date').notNull(),
  status: text('status').notNull().default('active'),
  rentStatus: text('rent_status').notNull().default('paid'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Rent & deposit payment ledger
export const rentPayments = pgTable('rent_payments', {
  id: text('id').primaryKey(),
  bookingId: text('booking_id').notNull(),
  roomId: text('room_id').notNull(),
  roomTitle: text('room_title').notNull(),
  tenantUid: text('tenant_uid').notNull(),
  ownerUid: text('owner_uid').notNull(),
  amount: integer('amount').notNull(),
  paymentType: text('payment_type').notNull(),
  paymentMethod: text('payment_method').notNull(),
  transactionRef: text('transaction_ref').notNull(),
  monthLabel: text('month_label').notNull(),
  status: text('status').notNull().default('verified'),
  paidAt: timestamp('paid_at').defaultNow().notNull(),
});

// Google Drive stored media & legal documents index
export const driveFiles = pgTable('drive_files', {
  id: serial('id').primaryKey(),
  userUid: text('user_uid').notNull(),
  driveFileId: text('drive_file_id').notNull().unique(),
  fileName: text('file_name').notNull(),
  mimeType: text('mime_type').notNull(),
  sizeBytes: integer('size_bytes').notNull().default(0),
  category: text('category').notNull().default('property_media'),
  relatedEntityId: text('related_entity_id').notNull().default(''),
  webViewLink: text('web_view_link').notNull().default(''),
  thumbnailLink: text('thumbnail_link').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({many}) => ({
  driveFiles: many(driveFiles),
}));

export const driveFilesRelations = relations(driveFiles, ({one}) => ({
  owner: one(users, {
    fields: [driveFiles.userUid],
    references: [users.uid],
  }),
}));
