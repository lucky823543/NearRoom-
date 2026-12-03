export type AccountType = 'tenant' | 'owner';
export type RoomType = 'Single Private' | 'Twin Sharing' | '1RK Studio' | '1BHK Flat';
export type GenderPreference = 'Any' | 'Male' | 'Female';
export type RoomStatus = 'available' | 'booked' | 'maintenance';
export type BookingStatus = 'pending' | 'active' | 'renewal_due' | 'completed' | 'cancelled';
export type RentStatus = 'paid' | 'due' | 'overdue';
export type PaymentMethod = 'UPI' | 'Card' | 'NetBanking';
export type MaintenanceCategory =
  | 'Plumbing'
  | 'Electrical'
  | 'WiFi/Internet'
  | 'Appliance'
  | 'Housekeeping'
  | 'Security';
export type DocType =
  | 'Lease Agreement'
  | 'Rent Receipt'
  | 'Police Verification'
  | 'ID Proof'
  | 'Society NOC';

// Synchronized validation boundaries matching firebase-blueprint.json
export const FIELD_LIMITS = {
  DISPLAY_NAME_MAX: 100,
  WORKPLACE_MAX: 120,
  ROOM_TITLE_MAX: 140,
  AREA_MAX: 80,
  ADDRESS_MAX: 240,
  DESCRIPTION_MAX: 1500,
  CHAT_MESSAGE_MAX: 2000,
  REVIEW_COMMENT_MAX: 1000,
  MAINTENANCE_DESC_MAX: 1000,
  DOC_CONTENT_MAX: 8000,
  MAX_AMENITIES: 15,
  MAX_PHOTOS: 4,
};

export interface UserProfile {
  uid: string;
  displayName: string;
  photoURL?: string;
  accountType: AccountType;
  workplaceOrArea?: string;
  verifiedBadge: boolean;
  ratingAvg: number;
  ratingCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserPrivateInfo {
  userId: string;
  email: string;
  phone?: string;
  kycReference?: string;
  updatedAt?: unknown;
}

export interface RoomListing {
  id: string;
  ownerId: string;
  ownerName: string;
  ownerPhone?: string;
  title: string;
  area: string;
  nearbyTechPark: string;
  address: string;
  lat: number;
  lng: number;
  roomType: RoomType;
  monthlyRent: number;
  deposit: number;
  availableFrom: string;
  genderPreference: GenderPreference;
  amenities: string[];
  photoUrls: string[];
  videoUrl?: string;
  description: string;
  verified: boolean;
  verificationDocRef?: string;
  status: RoomStatus;
  ratingAvg: number;
  ratingCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ChatThread {
  id: string;
  roomId: string;
  roomTitle: string;
  tenantId: string;
  tenantName: string;
  ownerId: string;
  ownerName: string;
  lastMessage: string;
  lastMessageAt?: unknown;
  createdAt?: unknown;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  createdAt?: unknown;
}

export interface Booking {
  id: string;
  roomId: string;
  roomTitle: string;
  area: string;
  tenantId: string;
  tenantName: string;
  ownerId: string;
  ownerName: string;
  monthlyRent: number;
  deposit: number;
  moveInDate: string;
  leaseEndDate: string;
  nextRentDueDate: string;
  status: BookingStatus;
  rentStatus: RentStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RentPayment {
  id: string;
  bookingId: string;
  roomId: string;
  roomTitle: string;
  tenantId: string;
  ownerId: string;
  amount: number;
  paymentType: 'booking_deposit' | 'monthly_rent';
  paymentMethod: PaymentMethod;
  transactionRef: string;
  monthLabel: string;
  status: 'verified';
  paidAt?: unknown;
}

export interface Review {
  id: string;
  roomId: string;
  targetUserId: string;
  reviewerId: string;
  reviewerName: string;
  reviewerRole: AccountType;
  rating: number;
  comment: string;
  verifiedStay: boolean;
  createdAt?: unknown;
}

export interface MaintenanceRequest {
  id: string;
  bookingId: string;
  roomId: string;
  roomTitle: string;
  tenantId: string;
  tenantName: string;
  ownerId: string;
  category: MaintenanceCategory;
  priority: 'Normal' | 'Urgent';
  description: string;
  status: 'open' | 'in_progress' | 'resolved';
  ownerNote: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LeaseDocument {
  id: string;
  bookingId: string;
  roomId: string;
  roomTitle: string;
  tenantId: string;
  ownerId: string;
  uploaderId: string;
  title: string;
  docType: DocType;
  fileName: string;
  fileSizeLabel: string;
  contentSummary: string;
  expiryDate: string;
  createdAt?: unknown;
}

export interface SavedRoom {
  id: string;
  userId: string;
  roomId: string;
  createdAt?: unknown;
}

export interface SavedSearchAlert {
  id: string;
  userId: string;
  label: string;
  area: string;
  maxRent: number;
  roomType: string;
  amenities: string[];
  alertsEnabled: boolean;
  createdAt?: unknown;
}

export interface AppNotification {
  id: string;
  type: 'rent_due' | 'lease_renewal' | 'search_match' | 'new_listing' | 'maintenance';
  title: string;
  body: string;
  urgent: boolean;
  timestamp: string;
}
