import crypto from 'crypto';
import express from 'express';
import type {Express} from 'express';
import {isSqlConfigured} from '../db/index.ts';
import {getOrCreateUser} from '../db/users.ts';
import {
  deletePaymentInSql,
  deleteRoomsInSql,
  getPaymentByIdFromSql,
  getRoomByIdFromSql,
  listRoomsFromSql,
  listUserBookingsFromSql,
  listUserPaymentsFromSql,
  recordRentPaymentInSql,
  updateRoomFieldsInSql,
  upsertBookingInSql,
  upsertRoomInSql,
} from '../db/repository.ts';
import {requireAuth} from '../middleware/auth.ts';
import type {AuthRequest} from '../middleware/auth.ts';

const ADMIN_EMAIL = 'larya6910@gmail.com';

function isAdminUser(user?: AuthRequest['user']): boolean {
  return Boolean(user?.email === ADMIN_EMAIL && user?.email_verified);
}

export function createApiApp(): Express {
  const app = express();

  app.use(express.json({limit: '4mb'}));

  // Health endpoint (non-DB)
  app.get('/api/health', (_req, res) => {
    res.json({ok: true, databaseConfigured: isSqlConfigured()});
  });

  // Sync authenticated Firebase user into PostgreSQL users table
  app.post('/api/users/sync', requireAuth, async (req: AuthRequest, res) => {
    if (!req.user) return res.status(401).json({error: 'Unauthorized'});
    if (!isSqlConfigured()) {
      return res.json({skipped: true, user: null});
    }

    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const displayName =
      typeof body.displayName === 'string' && body.displayName.trim()
        ? body.displayName.trim().slice(0, 100)
        : req.user.name || 'NearRoom User';
    const accountType = body.accountType === 'owner' ? 'owner' : 'tenant';
    const workplaceOrArea =
      typeof body.workplaceOrArea === 'string'
        ? body.workplaceOrArea.trim().slice(0, 120)
        : 'India';
    const phone =
      typeof body.phone === 'string' ? body.phone.trim().slice(0, 20) : '';

    try {
      const user = await getOrCreateUser({
        uid: req.user.uid,
        email: req.user.email || '',
        displayName,
        accountType,
        workplaceOrArea,
        phone,
      });
      res.json({user});
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Failed to sync user';
      res.status(500).json({error: message});
    }
  });

  // Public room catalog read from PostgreSQL
  app.get('/api/rooms', async (_req, res) => {
    if (!isSqlConfigured()) {
      return res.json({rooms: []});
    }
    try {
      const items = await listRoomsFromSql();
      res.json({rooms: items});
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Failed to load rooms';
      res.status(500).json({error: message});
    }
  });

  // Create or update room listing in PostgreSQL
  app.post('/api/rooms', requireAuth, async (req: AuthRequest, res) => {
    if (!req.user) return res.status(401).json({error: 'Unauthorized'});
    if (!isSqlConfigured()) {
      return res.json({skipped: true, room: null});
    }

    const b = req.body && typeof req.body === 'object' ? req.body : {};
    const id = typeof b.id === 'string' ? b.id.trim().slice(0, 120) : '';
    const title = typeof b.title === 'string' ? b.title.trim().slice(0, 140) : '';
    const area = typeof b.area === 'string' ? b.area.trim().slice(0, 80) : '';
    const address = typeof b.address === 'string' ? b.address.trim().slice(0, 240) : '';

    if (!id || !title || !area || !address) {
      return res.status(400).json({error: 'Missing required room fields.'});
    }

    const lat = Number(b.lat);
    const lng = Number(b.lng);
    const monthlyRent = Math.round(Number(b.monthlyRent));
    const deposit = Math.round(Number(b.deposit || 0));

    if (
      !Number.isFinite(lat) ||
      lat < -90 ||
      lat > 90 ||
      !Number.isFinite(lng) ||
      lng < -180 ||
      lng > 180 ||
      !Number.isFinite(monthlyRent) ||
      monthlyRent < 1000 ||
      monthlyRent > 200000 ||
      !Number.isFinite(deposit) ||
      deposit < 0 ||
      deposit > 500000
    ) {
      return res.status(400).json({error: 'Invalid location or pricing values.'});
    }

    try {
      await getOrCreateUser({
        uid: req.user.uid,
        email: req.user.email || '',
        displayName:
          typeof b.ownerName === 'string' && b.ownerName.trim()
            ? b.ownerName.trim().slice(0, 100)
            : req.user.name || 'NearRoom User',
      });

      const existing = await getRoomByIdFromSql(id);
      if (existing && existing.ownerUid !== req.user.uid && !isAdminUser(req.user)) {
        return res.status(403).json({error: 'Forbidden'});
      }

      const saved = await upsertRoomInSql({
        id,
        ownerUid: req.user.uid,
        ownerName:
          typeof b.ownerName === 'string' && b.ownerName.trim()
            ? b.ownerName.trim().slice(0, 100)
            : req.user.name || 'NearRoom User',
        ownerPhone: typeof b.ownerPhone === 'string' ? b.ownerPhone.trim().slice(0, 20) : '',
        title,
        area,
        nearbyTechPark:
          typeof b.nearbyTechPark === 'string' ? b.nearbyTechPark.trim().slice(0, 120) : '',
        address,
        lat,
        lng,
        roomType:
          typeof b.roomType === 'string' ? b.roomType.trim().slice(0, 40) : 'Single Private',
        monthlyRent,
        deposit,
        availableFrom:
          typeof b.availableFrom === 'string' ? b.availableFrom.trim().slice(0, 20) : '2026-12-01',
        genderPreference:
          typeof b.genderPreference === 'string' ? b.genderPreference.trim().slice(0, 20) : 'Any',
        amenities: Array.isArray(b.amenities)
          ? b.amenities.filter((x: unknown): x is string => typeof x === 'string').slice(0, 15)
          : [],
        photoUrls: Array.isArray(b.photoUrls)
          ? b.photoUrls.filter((x: unknown): x is string => typeof x === 'string').slice(0, 4)
          : [],
        videoUrl: typeof b.videoUrl === 'string' ? b.videoUrl.trim().slice(0, 800000) : '',
        description:
          typeof b.description === 'string' ? b.description.trim().slice(0, 1500) : '',
        verified: isAdminUser(req.user) ? Boolean(b.verified) : existing?.verified ?? false,
        status:
          b.status === 'booked' || b.status === 'maintenance' ? b.status : 'available',
      });

      res.json({room: saved});
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Failed to save room';
      res.status(500).json({error: message});
    }
  });

  // Update room status/price/verification in PostgreSQL
  app.patch('/api/rooms/:roomId', requireAuth, async (req: AuthRequest, res) => {
    if (!req.user) return res.status(401).json({error: 'Unauthorized'});
    if (!isSqlConfigured()) {
      return res.json({skipped: true, room: null});
    }

    const roomId = req.params.roomId;
    if (!roomId || roomId.length > 120) {
      return res.status(400).json({error: 'Invalid room ID'});
    }

    try {
      const existing = await getRoomByIdFromSql(roomId);
      if (!existing) {
        return res.status(404).json({error: 'Room not found'});
      }

      const b = req.body && typeof req.body === 'object' ? req.body : {};
      const admin = isAdminUser(req.user);
      if (existing.ownerUid !== req.user.uid && !admin) {
        return res.status(403).json({error: 'Forbidden'});
      }

      const updates: Parameters<typeof updateRoomFieldsInSql>[1] = {};

      if (typeof b.title === 'string' && b.title.trim().length >= 3) {
        updates.title = b.title.trim().slice(0, 140);
      }
      if (typeof b.area === 'string' && b.area.trim().length >= 2) {
        updates.area = b.area.trim().slice(0, 80);
      }
      if (typeof b.nearbyTechPark === 'string' && b.nearbyTechPark.trim().length >= 2) {
        updates.nearbyTechPark = b.nearbyTechPark.trim().slice(0, 100);
      }
      if (typeof b.address === 'string' && b.address.trim().length >= 4) {
        updates.address = b.address.trim().slice(0, 240);
      }
      if (typeof b.lat === 'number' && Number.isFinite(b.lat) && b.lat >= -90 && b.lat <= 90) {
        updates.lat = b.lat;
      }
      if (typeof b.lng === 'number' && Number.isFinite(b.lng) && b.lng >= -180 && b.lng <= 180) {
        updates.lng = b.lng;
      }
      if (
        b.roomType === 'Single Private' ||
        b.roomType === 'Twin Sharing' ||
        b.roomType === '1RK Studio' ||
        b.roomType === '1BHK Flat'
      ) {
        updates.roomType = b.roomType;
      }
      if (
        b.genderPreference === 'Any' ||
        b.genderPreference === 'Male' ||
        b.genderPreference === 'Female'
      ) {
        updates.genderPreference = b.genderPreference;
      }
      if (typeof b.availableFrom === 'string' && b.availableFrom.trim().length >= 4) {
        updates.availableFrom = b.availableFrom.trim().slice(0, 30);
      }
      if (Array.isArray(b.amenities)) {
        updates.amenities = (b.amenities as unknown[])
          .filter((a: unknown): a is string => typeof a === 'string')
          .map((a: string) => a.trim().slice(0, 40))
          .slice(0, 15);
      }
      if (Array.isArray(b.photoUrls) && b.photoUrls.length >= 1) {
        updates.photoUrls = b.photoUrls
          .filter((p: unknown): p is string => typeof p === 'string' && p.length > 0)
          .slice(0, 4);
      }
      if (typeof b.videoUrl === 'string') {
        updates.videoUrl = b.videoUrl.trim().slice(0, 750000);
      }
      if (typeof b.description === 'string' && b.description.trim().length >= 5) {
        updates.description = b.description.trim().slice(0, 1500);
      }
      if (typeof b.ownerPhone === 'string') {
        updates.ownerPhone = b.ownerPhone.trim().slice(0, 20);
      }
      if (b.status === 'available' || b.status === 'booked' || b.status === 'maintenance') {
        updates.status = b.status;
      }
      if (b.monthlyRent !== undefined) {
        const rent = Math.round(Number(b.monthlyRent));
        if (!Number.isFinite(rent) || rent < 1000 || rent > 200000) {
          return res.status(400).json({error: 'Invalid monthly rent'});
        }
        updates.monthlyRent = rent;
      }
      if (b.deposit !== undefined) {
        const dep = Math.round(Number(b.deposit));
        if (!Number.isFinite(dep) || dep < 0 || dep > 500000) {
          return res.status(400).json({error: 'Invalid deposit'});
        }
        updates.deposit = dep;
      }
      if (b.verified !== undefined && admin) {
        updates.verified = Boolean(b.verified);
      }

      const updated = await updateRoomFieldsInSql(roomId, updates);
      res.json({room: updated});
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Failed to update room';
      res.status(500).json({error: message});
    }
  });

  // Delete single or multiple rooms owned by current user (or admin)
  app.post('/api/rooms/bulk-delete', requireAuth, async (req: AuthRequest, res) => {
    if (!req.user) return res.status(401).json({error: 'Unauthorized'});
    if (!isSqlConfigured()) {
      return res.json({deleted: []});
    }

    const b = req.body && typeof req.body === 'object' ? req.body : {};
    const ids = Array.isArray(b.roomIds)
      ? b.roomIds
          .filter((x: unknown): x is string => typeof x === 'string' && x.length > 0 && x.length <= 120)
          .slice(0, 100)
      : [];
    if (ids.length === 0) {
      return res.json({deleted: []});
    }

    try {
      const admin = isAdminUser(req.user);
      const allowedIds: string[] = [];
      for (const id of ids) {
        const existing = await getRoomByIdFromSql(id);
        if (existing && (existing.ownerUid === req.user.uid || admin)) {
          allowedIds.push(id);
        }
      }
      await deleteRoomsInSql(allowedIds);
      res.json({deleted: allowedIds});
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Failed to delete rooms';
      res.status(500).json({error: message});
    }
  });

  // User bookings & payments sync with PostgreSQL
  app.get('/api/bookings', requireAuth, async (req: AuthRequest, res) => {
    if (!req.user) return res.status(401).json({error: 'Unauthorized'});
    if (!isSqlConfigured()) {
      return res.json({bookings: [], payments: []});
    }

    try {
      const [userBookings, userPayments] = await Promise.all([
        listUserBookingsFromSql(req.user.uid),
        listUserPaymentsFromSql(req.user.uid),
      ]);
      res.json({bookings: userBookings, payments: userPayments});
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Failed to fetch bookings';
      res.status(500).json({error: message});
    }
  });

  app.post('/api/bookings', requireAuth, async (req: AuthRequest, res) => {
    if (!req.user) return res.status(401).json({error: 'Unauthorized'});
    if (!isSqlConfigured()) {
      return res.json({skipped: true, booking: null});
    }

    const b = req.body && typeof req.body === 'object' ? req.body : {};
    if (typeof b.id !== 'string' || typeof b.roomId !== 'string') {
      return res.status(400).json({error: 'Invalid booking payload'});
    }

    try {
      const saved = await upsertBookingInSql({
        id: b.id.slice(0, 120),
        roomId: b.roomId.slice(0, 120),
        roomTitle: String(b.roomTitle || '').slice(0, 140),
        area: String(b.area || '').slice(0, 80),
        tenantUid: req.user.uid,
        tenantName: String(b.tenantName || req.user.name || 'Resident').slice(0, 100),
        ownerUid: String(b.ownerUid || '').slice(0, 128),
        ownerName: String(b.ownerName || 'Owner').slice(0, 100),
        monthlyRent: Math.max(0, Math.round(Number(b.monthlyRent || 0))),
        deposit: Math.max(0, Math.round(Number(b.deposit || 0))),
        moveInDate: String(b.moveInDate || '').slice(0, 20),
        leaseEndDate: String(b.leaseEndDate || '').slice(0, 20),
        nextRentDueDate: String(b.nextRentDueDate || '').slice(0, 20),
        status: String(b.status || 'active').slice(0, 20),
        rentStatus: String(b.rentStatus || 'paid').slice(0, 20),
      });
      res.json({booking: saved});
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Failed to save booking';
      res.status(500).json({error: message});
    }
  });

  // Payment Gateway Config (Razorpay public key check; secret never leaves server)
  app.get('/api/payments/gateway-config', requireAuth, (_req: AuthRequest, res) => {
    const keyId = (process.env.RAZORPAY_KEY_ID || '').trim();
    const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
    const configured = Boolean(keyId && keySecret);
    res.json({
      provider: 'razorpay',
      configured,
      keyId: configured ? keyId : null,
    });
  });

  // Create Razorpay Payment Order on server
  app.post('/api/payments/create-order', requireAuth, async (req: AuthRequest, res) => {
    if (!req.user) return res.status(401).json({error: 'Unauthorized'});

    const keyId = (process.env.RAZORPAY_KEY_ID || '').trim();
    const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
    if (!keyId || !keySecret) {
      return res.status(503).json({
        configured: false,
        error: 'Payment gateway keys (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET) are not configured on the server.',
      });
    }

    const b = req.body && typeof req.body === 'object' ? req.body : {};
    const paymentType = b.paymentType === 'monthly_rent' ? 'monthly_rent' : 'booking_deposit';
    const roomId = typeof b.roomId === 'string' ? b.roomId.trim().slice(0, 120) : '';
    const bookingId = typeof b.bookingId === 'string' ? b.bookingId.trim().slice(0, 120) : '';
    let amountInr = Math.round(Number(b.amount || 0));

    if (!Number.isFinite(amountInr) || amountInr < 1 || amountInr > 500000) {
      return res.status(400).json({error: 'Invalid payment amount (must be between ₹1 and ₹5,00,000).'});
    }

    try {
      // Authoritative amount check against PostgreSQL when configured and already persisted
      if (isSqlConfigured()) {
        if (paymentType === 'booking_deposit' && roomId) {
          const room = await getRoomByIdFromSql(roomId);
          if (room) {
            amountInr = Math.max(1, Math.min(500000, room.deposit + room.monthlyRent));
          }
        } else if (paymentType === 'monthly_rent' && bookingId) {
          const userBookings = await listUserBookingsFromSql(req.user.uid);
          const matchedBooking = userBookings.find((bk) => bk.id === bookingId);
          if (matchedBooking && matchedBooking.monthlyRent > 0) {
            amountInr = Math.max(1, Math.min(500000, matchedBooking.monthlyRent));
          }
        }
      }

      const authHeader = `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`;
      const receipt = `nr_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`.slice(0, 40);

      const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          Authorization: authHeader,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: amountInr * 100,
          currency: 'INR',
          receipt,
          notes: {
            uid: req.user.uid,
            paymentType,
            roomId: roomId || undefined,
            bookingId: bookingId || undefined,
          },
        }),
      });

      const rzpData = (await rzpRes.json().catch(() => ({}))) as {
        id?: string;
        amount?: number;
        currency?: string;
        error?: {description?: string};
      };

      if (!rzpRes.ok || !rzpData.id) {
        return res.status(502).json({
          error: rzpData.error?.description || 'Failed to create Razorpay payment order.',
        });
      }

      res.json({
        orderId: rzpData.id,
        amount: rzpData.amount || amountInr * 100,
        currency: rzpData.currency || 'INR',
        keyId,
      });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Failed to initialize payment gateway';
      res.status(500).json({error: message});
    }
  });

  // Verify Razorpay Payment Signature (HMAC-SHA256)
  app.post('/api/payments/verify', requireAuth, (req: AuthRequest, res) => {
    if (!req.user) return res.status(401).json({error: 'Unauthorized'});

    const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
    if (!keySecret) {
      return res.status(503).json({error: 'Payment gateway secret is not configured on the server.'});
    }

    const b = req.body && typeof req.body === 'object' ? req.body : {};
    const orderId = typeof b.razorpay_order_id === 'string' ? b.razorpay_order_id.trim() : '';
    const paymentId = typeof b.razorpay_payment_id === 'string' ? b.razorpay_payment_id.trim() : '';
    const signature = typeof b.razorpay_signature === 'string' ? b.razorpay_signature.trim() : '';

    if (
      !/^[a-zA-Z0-9_]{6,64}$/.test(orderId) ||
      !/^[a-zA-Z0-9_]{6,64}$/.test(paymentId) ||
      !/^[a-fA-F0-9]{64}$/.test(signature)
    ) {
      return res.status(400).json({verified: false, error: 'Malformed payment verification payload.'});
    }

    const expectedHex = crypto
      .createHmac('sha256', keySecret)
      .update(`${orderId}|${paymentId}`)
      .digest('hex');

    const expectedBuf = Buffer.from(expectedHex, 'hex');
    const providedBuf = Buffer.from(signature, 'hex');

    if (
      expectedBuf.length !== providedBuf.length ||
      !crypto.timingSafeEqual(expectedBuf, providedBuf)
    ) {
      return res.status(400).json({verified: false, error: 'Invalid payment signature.'});
    }

    res.json({
      verified: true,
      orderId,
      transactionRef: paymentId,
    });
  });

  app.post('/api/payments', requireAuth, async (req: AuthRequest, res) => {
    if (!req.user) return res.status(401).json({error: 'Unauthorized'});
    if (!isSqlConfigured()) {
      return res.json({skipped: true, payment: null});
    }

    const b = req.body && typeof req.body === 'object' ? req.body : {};
    if (typeof b.id !== 'string' || typeof b.bookingId !== 'string') {
      return res.status(400).json({error: 'Invalid payment payload'});
    }

    const amount = Math.round(Number(b.amount || 0));
    const paymentMethod =
      b.paymentMethod === 'Card' || b.paymentMethod === 'NetBanking' ? b.paymentMethod : 'UPI';
    const paymentType = b.paymentType === 'booking_deposit' ? 'booking_deposit' : 'monthly_rent';
    const transactionRef = String(b.transactionRef || '').trim().slice(0, 64);

    if (!Number.isFinite(amount) || amount <= 0 || amount > 500000 || transactionRef.length < 4) {
      return res.status(400).json({error: 'Invalid payment amount or transaction reference.'});
    }

    try {
      const saved = await recordRentPaymentInSql({
        id: b.id.slice(0, 120),
        bookingId: b.bookingId.slice(0, 120),
        roomId: String(b.roomId || '').slice(0, 120),
        roomTitle: String(b.roomTitle || '').slice(0, 140),
        tenantUid: req.user.uid,
        ownerUid: String(b.ownerUid || '').slice(0, 128),
        amount,
        paymentType,
        paymentMethod,
        transactionRef,
        monthLabel: String(b.monthLabel || '').slice(0, 40),
        status: 'verified',
      });
      res.json({payment: saved});
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Failed to save payment';
      res.status(500).json({error: message});
    }
  });

  app.delete('/api/payments/:paymentId', requireAuth, async (req: AuthRequest, res) => {
    if (!req.user) return res.status(401).json({error: 'Unauthorized'});
    if (!isSqlConfigured()) {
      return res.json({deleted: true, skipped: true});
    }

    const paymentId = req.params.paymentId;
    if (!paymentId || paymentId.length > 120) {
      return res.status(400).json({error: 'Invalid receipt ID'});
    }

    try {
      const existing = await getPaymentByIdFromSql(paymentId);
      if (!existing) {
        return res.status(404).json({error: 'Receipt not found'});
      }

      if (
        existing.tenantUid !== req.user.uid &&
        existing.ownerUid !== req.user.uid &&
        !isAdminUser(req.user)
      ) {
        return res.status(403).json({error: 'Forbidden'});
      }

      await deletePaymentInSql(paymentId);
      res.json({deleted: true, id: paymentId});
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Failed to delete receipt';
      res.status(500).json({error: message});
    }
  });

  return app;
}
