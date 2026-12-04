import React, {useEffect, useRef, useState} from 'react';
import {
  ArrowLeft,
  Bookmark,
  CheckCircle2,
  LocateFixed,
  MapPin,
  MessageSquare,
  Navigation,
  Phone,
  ShieldCheck,
  Star,
  Video,
  X,
} from 'lucide-react';
import {getDistanceKm, PUNE_CENTER} from '../data/puneRooms';
import {fetchGatewayConfig, processRazorpayPayment} from '../lib/paymentGateway';
import {useLanguage} from '../i18n/LanguageContext';
import {FIELD_LIMITS, PaymentMethod, Review, RoomListing, UserProfile} from '../types';
import {buildGoogleMapsDirectionsUrl, PropertyLocationMap} from './PropertyGoogleMap';

interface RoomDetailModalProps {
  room: RoomListing | null;
  allRooms?: RoomListing[];
  reviews: Review[];
  userCoords?: {lat: number; lng: number} | null;
  mapsQuotaExceeded?: boolean;
  distanceKm?: number | null;
  savedRoomIds?: string[];
  isSaved: boolean;
  userProfile: UserProfile | null;
  onClose: () => void;
  onSelectRoom?: (room: RoomListing) => void;
  onToggleSave: (roomId: string) => void;
  onStartChat: (room: RoomListing) => void;
  onBookRoom: (params: {
    room: RoomListing;
    moveInDate: string;
    leaseMonths: number;
    paymentMethod: PaymentMethod;
    transactionRef?: string;
  }) => Promise<void>;
  onSubmitReview: (params: {
    room: RoomListing;
    rating: number;
    comment: string;
  }) => Promise<void>;
  onRequireAuth: () => void;
}

export const RoomDetailModal: React.FC<RoomDetailModalProps> = ({
  room,
  allRooms = [],
  reviews,
  userCoords,
  mapsQuotaExceeded = false,
  distanceKm,
  isSaved,
  userProfile,
  onClose,
  onSelectRoom,
  onToggleSave,
  onStartChat,
  onBookRoom,
  onSubmitReview,
  onRequireAuth,
}) => {
  const {t} = useLanguage();
  const [activePhotoIdx, setActivePhotoIdx] = useState(0);
  const [mediaMode, setMediaMode] = useState<'photos' | 'video'>('photos');
  const [bookingStep, setBookingStep] = useState<'details' | 'checkout' | 'confirmed'>('details');
  const [moveInDate, setMoveInDate] = useState('2026-12-05');
  const [leaseMonths, setLeaseMonths] = useState(11);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('UPI');
  const [manualPaymentRef, setManualPaymentRef] = useState('');
  const [gatewayConfigured, setGatewayConfigured] = useState(false);
  const [submittingBooking, setSubmittingBooking] = useState(false);

  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState('');
  const [liveLocationOpen, setLiveLocationOpen] = useState(false);
  const [liveUserCoords, setLiveUserCoords] = useState<{lat: number; lng: number} | null>(
    userCoords || null
  );
  const [locatingLive, setLocatingLive] = useState(false);
  const [liveLocNotice, setLiveLocNotice] = useState('');
  const liveSectionRef = useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    setActivePhotoIdx(0);
    setMediaMode('photos');
    setBookingStep('details');
    setManualPaymentRef('');
    setFeedbackMsg('');
    setLiveLocationOpen(false);
    setLiveLocNotice('');
    if (room && typeof window !== 'undefined') {
      window.scrollTo({top: 0, behavior: 'smooth'});
    }
  }, [room?.id]);

  useEffect(() => {
    if (!liveLocationOpen) return;
    if (!('geolocation' in navigator)) {
      setLiveLocNotice('Live browser GPS unavailable — showing property location on Google Maps.');
      return;
    }
    setLocatingLive(true);
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        setLiveUserCoords({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        });
        setLocatingLive(false);
        setLiveLocNotice('');
      },
      () => {
        setLocatingLive(false);
        setLiveLocNotice('Enable location access to see your live distance alongside the property.');
      },
      {enableHighAccuracy: true, timeout: 10000, maximumAge: 5000}
    );
    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, [liveLocationOpen]);

  React.useEffect(() => {
    if (bookingStep !== 'checkout' || !userProfile) return;
    let active = true;
    void fetchGatewayConfig().then((cfg) => {
      if (active) setGatewayConfigured(cfg.configured);
    });
    return () => {
      active = false;
    };
  }, [bookingStep, userProfile]);

  if (!room) return null;

  const roomReviews = reviews.filter((r) => r.roomId === room.id);
  const origin = userCoords || PUNE_CENTER;
  const computedDistanceKm =
    typeof distanceKm === 'number'
      ? distanceKm
      : getDistanceKm(origin.lat, origin.lng, room.lat, room.lng);

  const otherRooms = allRooms
    .filter((r) => r.id !== room.id)
    .map((r) => ({
      ...r,
      distanceKm: getDistanceKm(origin.lat, origin.lng, r.lat, r.lng),
    }))
    .sort((a, b) => a.distanceKm - b.distanceKm);

  const cleanTelHref = room.ownerPhone ? `tel:${room.ownerPhone.replace(/\s+/g, '')}` : null;

  const handleConfirmBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userProfile) {
      onRequireAuth();
      return;
    }
    setSubmittingBooking(true);
    setFeedbackMsg('');
    try {
      let transactionRef = manualPaymentRef.trim();
      if (gatewayConfigured) {
        const verified = await processRazorpayPayment({
          amountInr: room.deposit + room.monthlyRent,
          paymentType: 'booking_deposit',
          paymentMethod,
          roomId: room.id,
          description: `Deposit & 1st Month Rent — ${room.title}`,
          customerName: userProfile.displayName,
        });
        transactionRef = verified.transactionRef;
      }
      await onBookRoom({
        room,
        moveInDate,
        leaseMonths,
        paymentMethod,
        transactionRef: transactionRef || undefined,
      });
      setBookingStep('confirmed');
    } catch (err) {
      setFeedbackMsg(err instanceof Error ? err.message : 'Unable to complete booking.');
    } finally {
      setSubmittingBooking(false);
    }
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userProfile) {
      onRequireAuth();
      return;
    }
    if (reviewComment.trim().length < 3) return;
    setSubmittingReview(true);
    setFeedbackMsg('');
    try {
      await onSubmitReview({
        room,
        rating: reviewRating,
        comment: reviewComment.trim().slice(0, FIELD_LIMITS.REVIEW_COMMENT_MAX),
      });
      setReviewComment('');
      setFeedbackMsg('Review published with verified profile.');
    } catch (err) {
      setFeedbackMsg(err instanceof Error ? err.message : 'Could not submit review.');
    } finally {
      setSubmittingReview(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Top Back & Save Bar */}
      <div className="flex items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:text-teal-700 dark:hover:text-teal-400 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Rooms
        </button>

        <button
          type="button"
          onClick={() => onToggleSave(room.id)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <Bookmark className={`w-3.5 h-3.5 ${isSaved ? 'fill-teal-600 text-teal-600' : ''}`} />
          {isSaved ? 'Saved Offline' : 'Save Room'}
        </button>
      </div>

      {/* Main Full Room Details Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left column: photos/video, full details, amenities, reviews */}
        <div className="lg:col-span-7 space-y-6">
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>{room.area}</span>
              <span>·</span>
              <span>{room.roomType}</span>
              {room.verified && (
                <>
                  <span>·</span>
                  <span className="inline-flex items-center gap-1 font-medium text-teal-700 dark:text-teal-400">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Verified Owner &amp; KYC
                  </span>
                </>
              )}
            </div>
            <h1 className="mt-1 text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100">
              {room.title}
            </h1>
          </div>

          <div>
            {room.videoUrl && (
              <div className="mb-3 inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setMediaMode('photos')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                    mediaMode === 'photos'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Photos ({room.photoUrls.length})
                </button>
                <button
                  type="button"
                  onClick={() => setMediaMode('video')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                    mediaMode === 'video'
                      ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-400 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <Video className="w-3.5 h-3.5" />
                  Video Tour
                </button>
              </div>
            )}

            <div className="aspect-[16/10] w-full rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-800">
              {mediaMode === 'video' && room.videoUrl ? (
                <video
                  controls
                  playsInline
                  src={room.videoUrl}
                  className="w-full h-full object-contain bg-black"
                />
              ) : (
                <img
                  src={room.photoUrls[activePhotoIdx] || room.photoUrls[0]}
                  alt={room.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              )}
            </div>

            {mediaMode === 'photos' && room.photoUrls.length > 1 && (
              <div className="mt-3 flex gap-2 overflow-x-auto">
                {room.photoUrls.map((url, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setActivePhotoIdx(idx)}
                    className={`w-20 h-14 rounded-lg overflow-hidden border-2 shrink-0 ${
                      idx === activePhotoIdx
                        ? 'border-teal-600'
                        : 'border-transparent opacity-70 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={url}
                      alt={`${room.title} view ${idx + 1}`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-teal-900/10 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 shadow-sm shadow-teal-950/5 p-5 space-y-4">
            <div className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-slate-300">
              <MapPin className="w-4 h-4 text-teal-600 dark:text-teal-400 mt-0.5 shrink-0" />
              <div>
                <p className="font-semibold text-slate-900 dark:text-slate-100">{room.address}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Near {room.nearbyTechPark} ·{' '}
                  <span className="font-mono tabular-nums text-teal-700 dark:text-teal-400 font-medium">
                    {computedDistanceKm} km away
                  </span>
                </p>
              </div>
            </div>

            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {room.description}
            </p>

            <div className="border-t border-slate-200 dark:border-slate-800 pt-4">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Included Amenities &amp; Rules
              </h2>
              <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {room.amenities.map((item) => (
                  <div
                    key={item}
                    className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                    <span>{item}</span>
                  </div>
                ))}
              </div>
              <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                Preference: {room.genderPreference} · Available from {room.availableFrom}
              </p>
            </div>
          </div>

          {/* Property Live Location (Google Map) Section */}
          <div
            ref={liveSectionRef}
            className="rounded-xl border border-teal-200 dark:border-teal-800/70 bg-white/95 dark:bg-slate-900/95 shadow-sm shadow-teal-950/5 p-5 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-[#00897B] dark:text-teal-400 shrink-0" />
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Property Google Map &amp; Live Location
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {room.address}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLiveLocationOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#00897B] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#00796B] transition-colors"
              >
                <LocateFixed className="w-3.5 h-3.5" />
                Live Location
              </button>
            </div>

            <PropertyLocationMap
              lat={room.lat}
              lng={room.lng}
              title={room.title}
              address={room.address}
              userLiveCoords={liveUserCoords || userCoords || null}
              mapsQuotaExceeded={mapsQuotaExceeded}
              heightClassName="h-56 sm:h-64"
            />
          </div>

          {/* Verified Landlord & Tenant Reviews */}
          <div className="rounded-xl border border-teal-900/10 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 shadow-sm shadow-teal-950/5 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Verified Reviews &amp; Feedback
              </h2>
              <div className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-200">
                <Star className="w-4 h-4 fill-amber-500 text-amber-500" />
                <span className="font-mono tabular-nums">{room.ratingAvg.toFixed(1)}</span>
                <span className="text-slate-400">({roomReviews.length + room.ratingCount} total)</span>
              </div>
            </div>

            <div className="space-y-3">
              {roomReviews.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No user-submitted reviews yet for this listing. Be the first verified resident to review!
                </p>
              ) : (
                roomReviews.map((rev) => (
                  <div
                    key={rev.id}
                    className="rounded-lg border border-slate-200 dark:border-slate-800 p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {rev.reviewerName} · {rev.reviewerRole === 'owner' ? 'Landlord' : 'Renter'}
                      </span>
                      <span className="font-mono tabular-nums text-amber-600 dark:text-amber-400 font-semibold">
                        {rev.rating}.0 / 5
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {rev.comment}
                    </p>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={(e) => void handleReviewSubmit(e)} className="pt-2 space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Rate Owner &amp; Property
                </label>
                <select
                  value={reviewRating}
                  onChange={(e) => setReviewRating(Number(e.target.value))}
                  className="rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs text-slate-900 dark:text-slate-100"
                >
                  <option value={5}>5 Stars — Excellent</option>
                  <option value={4}>4 Stars — Good</option>
                  <option value={3}>3 Stars — Fair</option>
                  <option value={2}>2 Stars — Needs Work</option>
                  <option value={1}>1 Star — Poor</option>
                </select>
              </div>
              <textarea
                rows={2}
                maxLength={FIELD_LIMITS.REVIEW_COMMENT_MAX}
                placeholder="Share honest feedback on water supply, WiFi speed, deposit transparency..."
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-2 focus:outline-teal-600"
              />
              <button
                type="submit"
                disabled={submittingReview || reviewComment.trim().length < 3}
                className="px-3.5 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
              >
                {submittingReview ? 'Submitting...' : 'Post Verified Review'}
              </button>
            </form>
          </div>
        </div>

        {/* Right column: Owner Phone Number, Direct Chat & Booking Module */}
        <div className="lg:col-span-5">
          <div className="lg:sticky lg:top-24 rounded-xl border border-teal-900/10 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 shadow-sm shadow-teal-950/5 p-5 space-y-5">
            <div className="flex items-baseline justify-between border-b border-slate-200 dark:border-slate-800 pb-4">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">{t('monthlyRent')}</p>
                <p className="font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-slate-100">
                  ₹{room.monthlyRent.toLocaleString('en-IN')}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs text-slate-500 dark:text-slate-400">{t('securityDeposit')}</p>
                <p className="font-mono tabular-nums text-base font-semibold text-slate-800 dark:text-slate-200">
                  ₹{room.deposit.toLocaleString('en-IN')}
                </p>
              </div>
            </div>

            {/* Room Owner Contact Box (Phone + Chat) */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-4 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-500 dark:text-slate-400">{t('roomOwner')}</span>
                <span className="font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-1">
                  {room.ownerName}
                  {room.verified && <ShieldCheck className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-slate-500 dark:text-slate-400">{t('ownerPhone')}</span>
                {cleanTelHref ? (
                  <a
                    href={cleanTelHref}
                    className="inline-flex items-center gap-1.5 font-mono tabular-nums font-semibold text-teal-700 dark:text-teal-400 hover:underline"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    {room.ownerPhone}
                  </a>
                ) : (
                  <span className="text-slate-600 dark:text-slate-300 font-medium">
                    {t('availableViaDirectChat')}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                {cleanTelHref && (
                  <a
                    href={cleanTelHref}
                    className="inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg border border-teal-600 text-teal-700 dark:text-teal-300 bg-white dark:bg-slate-900 text-xs font-semibold hover:bg-teal-50 dark:hover:bg-teal-950/40 transition-colors"
                  >
                    <Phone className="w-4 h-4" />
                    Call Owner
                  </a>
                )}

                <button
                  type="button"
                  onClick={() => onStartChat(room)}
                  className={`${
                    cleanTelHref ? '' : 'sm:col-span-2'
                  } inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors`}
                >
                  <MessageSquare className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                  {t('chatWithOwner')}
                </button>
              </div>
            </div>

            {bookingStep === 'confirmed' ? (
              <div className="rounded-lg border border-teal-200 dark:border-teal-800 bg-teal-50 dark:bg-teal-950/50 p-4 space-y-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-teal-800 dark:text-teal-300">
                  <CheckCircle2 className="w-5 h-5" />
                  Booking &amp; Deposit Verified
                </div>
                <p className="text-xs text-teal-700 dark:text-teal-300 leading-relaxed">
                  Your booking is active, deposit receipt is recorded, and your digital Leave &amp; License Agreement is now saved in your Bookings &amp; Offline Document Vault.
                </p>
              </div>
            ) : bookingStep === 'checkout' ? (
              <form onSubmit={(e) => void handleConfirmBooking(e)} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Move-In Date
                  </label>
                  <input
                    type="date"
                    required
                    value={moveInDate}
                    onChange={(e) => setMoveInDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Lease Term
                  </label>
                  <select
                    value={leaseMonths}
                    onChange={(e) => setLeaseMonths(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                  >
                    <option value={6}>6 Months (Standard Probation)</option>
                    <option value={11}>11 Months (Leave &amp; License)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Verified Payment Method
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {(['UPI', 'Card', 'NetBanking'] as PaymentMethod[]).map((method) => (
                      <button
                        key={method}
                        type="button"
                        onClick={() => setPaymentMethod(method)}
                        className={`py-2 text-xs font-medium rounded-lg border ${
                          paymentMethod === method
                            ? 'border-teal-600 bg-teal-600 text-white'
                            : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {method}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 text-xs space-y-1">
                  <div className="flex justify-between">
                    <span className="text-slate-500">{t('securityDeposit')}</span>
                    <span className="font-mono tabular-nums font-medium">
                      ₹{room.deposit.toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">{t('monthlyRent')}</span>
                    <span className="font-mono tabular-nums font-medium">
                      ₹{room.monthlyRent.toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-slate-200 dark:border-slate-800 pt-1.5 font-semibold text-slate-900 dark:text-slate-100">
                    <span>Total Due Now</span>
                    <span className="font-mono tabular-nums">
                      ₹{(room.deposit + room.monthlyRent).toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>

                {gatewayConfigured ? (
                  <p className="text-[11px] text-teal-700 dark:text-teal-400 bg-teal-50/70 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800 rounded-lg px-3 py-2">
                    Razorpay Secure Checkout enabled for UPI, Cards &amp; NetBanking.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      UPI / Bank Reference ID (Optional)
                    </label>
                    <input
                      type="text"
                      maxLength={64}
                      placeholder="e.g. UPI Ref / Bank Txn ID"
                      value={manualPaymentRef}
                      onChange={(e) => setManualPaymentRef(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono text-slate-900 dark:text-slate-100"
                    />
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Online gateway checkout opens automatically once Razorpay server keys are configured.
                    </p>
                  </div>
                )}

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setBookingStep('details')}
                    className="px-3 py-2.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                  >
                    {t('back')}
                  </button>
                  <button
                    type="submit"
                    disabled={submittingBooking}
                    className="flex-1 py-2.5 text-xs font-semibold rounded-lg bg-teal-600 text-white hover:bg-teal-700 disabled:opacity-50"
                  >
                    {submittingBooking
                      ? 'Processing Payment...'
                      : gatewayConfigured
                      ? `Pay ₹${(room.deposit + room.monthlyRent).toLocaleString('en-IN')} via Razorpay`
                      : 'Confirm & Pay Deposit'}
                  </button>
                </div>
              </form>
            ) : (
              <div className="space-y-2.5">
                <button
                  type="button"
                  disabled={room.status !== 'available'}
                  onClick={() => {
                    if (!userProfile) {
                      onRequireAuth();
                      return;
                    }
                    setBookingStep('checkout');
                  }}
                  className="w-full py-2.5 px-4 rounded-lg bg-teal-600 text-white text-sm font-semibold hover:bg-teal-700 disabled:opacity-50 transition-colors"
                >
                  {room.status === 'available' ? t('bookRoomGenerateLease') : t('currentlyUnavailable')}
                </button>

                <button
                  type="button"
                  onClick={() => setLiveLocationOpen(true)}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg border border-[#00897B] bg-teal-50/70 dark:bg-teal-950/40 text-[#00897B] dark:text-teal-300 text-sm font-semibold hover:bg-teal-100/80 dark:hover:bg-teal-950/60 transition-colors"
                >
                  <LocateFixed className="w-4 h-4" />
                  {t('liveLocationGoogleMap')}
                </button>
              </div>
            )}

            {feedbackMsg && (
              <p className="text-xs text-teal-700 dark:text-teal-400 font-medium">{feedbackMsg}</p>
            )}
          </div>
        </div>
      </div>

      {/* Other Available Rooms Details Section Below */}
      {otherRooms.length > 0 && (
        <section className="border-t border-slate-200 dark:border-slate-800 pt-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
                {t('otherAvailableRooms')}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t('compareNearbyRooms')}
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {otherRooms.length} {t('roomsCountSuffix')}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {otherRooms.map((other) => (
              <div
                key={other.id}
                className="rounded-xl border border-teal-900/10 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 shadow-sm shadow-teal-950/5 overflow-hidden flex flex-col justify-between"
              >
                <div>
                  <button
                    type="button"
                    onClick={() => onSelectRoom?.(other)}
                    className="block w-full text-left"
                  >
                    <div className="aspect-[16/10] w-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <img
                        src={other.photoUrls[0]}
                        alt={other.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover hover:scale-[1.02] transition-transform duration-200"
                      />
                    </div>
                  </button>

                  <div className="p-4 space-y-2">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-mono tabular-nums text-base font-bold text-slate-900 dark:text-slate-100">
                        ₹{other.monthlyRent.toLocaleString('en-IN')}
                        <span className="text-xs font-sans font-normal text-slate-500">{t('perMonth')}</span>
                      </span>
                      <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        Dep: ₹{other.deposit.toLocaleString('en-IN')}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => onSelectRoom?.(other)}
                      className="text-left text-sm font-semibold text-slate-900 dark:text-slate-100 hover:text-teal-700 dark:hover:text-teal-400 line-clamp-2"
                    >
                      {other.title}
                    </button>

                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {other.area} · {other.distanceKm} km · {other.roomType}
                    </p>

                    <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                      {other.amenities.slice(0, 4).join(' · ')}
                    </p>

                    <div className="pt-1 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                      <span className="text-slate-600 dark:text-slate-300 font-medium truncate">
                        {other.ownerName}
                      </span>
                      {other.ownerPhone && (
                        <a
                          href={`tel:${other.ownerPhone.replace(/\s+/g, '')}`}
                          className="font-mono tabular-nums text-teal-700 dark:text-teal-400 font-medium hover:underline shrink-0"
                        >
                          {other.ownerPhone}
                        </a>
                      )}
                    </div>
                  </div>
                </div>

                <div className="px-4 pb-4 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectRoom?.(other)}
                    className="flex-1 py-2 px-3 rounded-lg bg-slate-900 dark:bg-teal-600 text-white text-xs font-semibold hover:opacity-90"
                  >
                    View Details
                  </button>
                  <button
                    type="button"
                    onClick={() => onStartChat(other)}
                    className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <MessageSquare className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                    Chat
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
      {/* Bottom Sticky-Style Quick Live Location Bar when Renter Opens a Room */}
      <div className="rounded-xl border border-teal-200 dark:border-teal-800 bg-white/95 dark:bg-slate-900/95 shadow-sm px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
          <div className="min-w-0">
            <p className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
              See Live Property Location — {room.area}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {room.address}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setLiveLocationOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#00897B] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#00796B] shrink-0 transition-colors"
        >
          <Navigation className="w-3.5 h-3.5" />
          Live Location
        </button>
      </div>

      {/* Live Location Interactive Google Map Modal */}
      {liveLocationOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
          onClick={() => setLiveLocationOpen(false)}
        >
          <div
            className="w-full max-w-2xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                    Live Location — {room.title}
                  </h3>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {room.address}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLiveLocationOpen(false)}
                aria-label="Close live location map"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 sm:p-5 space-y-3">
              {locatingLive && (
                <p className="text-xs font-medium text-[#00897B] dark:text-teal-400">
                  Fetching your live GPS coordinates for real-time distance...
                </p>
              )}
              {liveLocNotice && (
                <p className="text-xs text-amber-700 dark:text-amber-300">{liveLocNotice}</p>
              )}

              <PropertyLocationMap
                lat={room.lat}
                lng={room.lng}
                title={room.title}
                address={room.address}
                userLiveCoords={liveUserCoords}
                mapsQuotaExceeded={mapsQuotaExceeded}
                heightClassName="h-72 sm:h-80"
                zoom={16}
              />

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Green Pin: Property · Blue Dot: Your Live GPS
                </p>
                <a
                  href={buildGoogleMapsDirectionsUrl(room.lat, room.lng, liveUserCoords)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#00897B] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#00796B] transition-colors"
                >
                  <Navigation className="w-3.5 h-3.5" />
                  Start Live Google Maps Navigation
                </a>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
