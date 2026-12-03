import React, {useState} from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Image as ImageIcon,
  LocateFixed,
  MapPin,
  Plus,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import {ALL_AMENITIES, INDIA_LOCATIONS} from '../data/puneRooms';
import {PropertyLocationMap} from './PropertyGoogleMap';
import {
  FIELD_LIMITS,
  GenderPreference,
  RoomListing,
  RoomStatus,
  RoomType,
} from '../types';

export type RoomEditableFields = {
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
  videoUrl: string;
  description: string;
  ownerPhone: string;
  status: RoomStatus;
};

interface EditRoomModalProps {
  room: RoomListing | null;
  mapsQuotaExceeded?: boolean;
  onClose: () => void;
  onSave: (roomId: string, updates: RoomEditableFields) => Promise<void>;
}

function sanitizeNumericInput(raw: string, maxLen = 6): string {
  const digits = raw.replace(/\D/g, '').slice(0, maxLen);
  return digits.replace(/^0+(?=\d)/, '');
}

async function compressImageFileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxWidth = 640;
        const scale = Math.min(1, maxWidth / img.width);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.55));
      };
      img.onerror = () => reject(new Error('Invalid image file'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

export const EditRoomModal: React.FC<EditRoomModalProps> = ({
  room,
  mapsQuotaExceeded = false,
  onClose,
  onSave,
}) => {
  const [title, setTitle] = useState(room?.title || '');
  const [area, setArea] = useState(room?.area || '');
  const [nearbyTechPark, setNearbyTechPark] = useState(room?.nearbyTechPark || '');
  const [address, setAddress] = useState(room?.address || '');
  const [lat, setLat] = useState(room?.lat ?? 18.5204);
  const [lng, setLng] = useState(room?.lng ?? 73.8567);
  const [showMapPin, setShowMapPin] = useState(false);
  const [locatingGps, setLocatingGps] = useState(false);
  const [gpsNotice, setGpsNotice] = useState('');
  const [roomType, setRoomType] = useState<RoomType>(room?.roomType || 'Single Private');
  const [monthlyRent, setMonthlyRent] = useState(String(room?.monthlyRent ?? 9500));
  const [deposit, setDeposit] = useState(String(room?.deposit ?? 18000));
  const [availableFrom, setAvailableFrom] = useState(room?.availableFrom || '2026-12-01');
  const [genderPreference, setGenderPreference] = useState<GenderPreference>(
    room?.genderPreference || 'Any'
  );
  const [amenities, setAmenities] = useState<string[]>(room?.amenities || []);
  const [photoUrls, setPhotoUrls] = useState<string[]>(room?.photoUrls || []);
  const [videoUrl, setVideoUrl] = useState(room?.videoUrl || '');
  const [description, setDescription] = useState(room?.description || '');
  const [ownerPhone, setOwnerPhone] = useState(room?.ownerPhone || '');
  const [status, setStatus] = useState<RoomStatus>(room?.status || 'available');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  if (!room) return null;

  const handleUseCurrentGps = () => {
    setGpsNotice('');
    if (!('geolocation' in navigator)) {
      setShowMapPin(true);
      setGpsNotice('GPS unavailable in this browser. Pin directly on Google Map below.');
      return;
    }
    setLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(Number(pos.coords.latitude.toFixed(6)));
        setLng(Number(pos.coords.longitude.toFixed(6)));
        setShowMapPin(true);
        setGpsNotice('Updated pin to your live GPS coordinates.');
        setLocatingGps(false);
      },
      () => {
        setShowMapPin(true);
        setGpsNotice('GPS permission unavailable. Tap or drag pin on Google Map below.');
        setLocatingGps(false);
      },
      {enableHighAccuracy: true, timeout: 8000, maximumAge: 0}
    );
  };

  const toggleAmenity = (amenity: string) => {
    setAmenities((prev) => {
      if (prev.includes(amenity)) {
        return prev.filter((item) => item !== amenity);
      }
      if (prev.length >= FIELD_LIMITS.MAX_AMENITIES) {
        return prev;
      }
      return [...prev, amenity];
    });
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const remainingSlots = Math.max(0, FIELD_LIMITS.MAX_PHOTOS - photoUrls.length);
    const files = Array.from(e.target.files || []).slice(0, remainingSlots);
    e.target.value = '';
    if (files.length === 0) return;

    setErrorMsg('');
    try {
      const compressed = await Promise.all(files.map(compressImageFileToDataUrl));
      const valid = compressed.filter((url) => url.length <= 140000);
      if (valid.length < compressed.length) {
        setErrorMsg('Some photos were too large even after compression and were skipped.');
      }
      if (valid.length > 0) {
        setPhotoUrls((prev) => [...prev, ...valid].slice(0, FIELD_LIMITS.MAX_PHOTOS));
      }
    } catch {
      setErrorMsg('Could not process selected photo. Please use a standard JPG or PNG.');
    }
  };

  const handleVideoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('video/')) {
      setErrorMsg('Please select a valid video file (MP4 or WebM).');
      return;
    }
    if (file.size > 520 * 1024) {
      setErrorMsg('Please choose a short video clip under 520 KB or paste a video link.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (result.length > 750000) {
        setErrorMsg('Encoded video exceeds 750 KB limit. Please paste a video link.');
        return;
      }
      setVideoUrl(result);
      setErrorMsg('');
    };
    reader.onerror = () => setErrorMsg('Could not read the selected video file.');
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const cleanTitle = title.trim().slice(0, FIELD_LIMITS.ROOM_TITLE_MAX);
    const cleanArea = area.trim().slice(0, FIELD_LIMITS.AREA_MAX);
    const cleanLandmark = (nearbyTechPark.trim() || `${cleanArea} Hub`).slice(0, 100);
    const cleanAddress = address.trim().slice(0, FIELD_LIMITS.ADDRESS_MAX);
    const cleanDesc = description.trim().slice(0, FIELD_LIMITS.DESCRIPTION_MAX);
    const cleanPhone = ownerPhone.trim().slice(0, 20);
    const cleanVideo = videoUrl.trim().slice(0, 750000);
    const rentNum = Math.round(Number(monthlyRent));
    const depNum = Math.round(Number(deposit || 0));

    if (cleanTitle.length < 3) {
      setErrorMsg('Property title must be at least 3 characters.');
      return;
    }
    if (cleanArea.length < 2) {
      setErrorMsg('Area / City must be at least 2 characters.');
      return;
    }
    if (cleanAddress.length < 4) {
      setErrorMsg('Full address must be at least 4 characters.');
      return;
    }
    if (Number.isNaN(rentNum) || rentNum < 1000 || rentNum > 200000) {
      setErrorMsg('Monthly rent must be between ₹1,000 and ₹2,00,000.');
      return;
    }
    if (Number.isNaN(depNum) || depNum < 0 || depNum > 500000) {
      setErrorMsg('Security deposit must be between ₹0 and ₹5,00,000.');
      return;
    }
    if (cleanDesc.length < 5) {
      setErrorMsg('Description must be at least 5 characters.');
      return;
    }
    if (photoUrls.length === 0) {
      setErrorMsg('At least 1 property photo is required.');
      return;
    }

    setSaving(true);
    try {
      await onSave(room.id, {
        title: cleanTitle,
        area: cleanArea,
        nearbyTechPark: cleanLandmark,
        address: cleanAddress,
        lat,
        lng,
        roomType,
        monthlyRent: rentNum,
        deposit: depNum,
        availableFrom: availableFrom.trim().slice(0, 30) || '2026-12-01',
        genderPreference,
        amenities: amenities.slice(0, FIELD_LIMITS.MAX_AMENITIES),
        photoUrls: photoUrls.slice(0, FIELD_LIMITS.MAX_PHOTOS),
        videoUrl: cleanVideo,
        description: cleanDesc,
        ownerPhone: cleanPhone,
        status,
      });
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save property changes.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div>
            <h2 className="text-base font-bold text-[#1E293B] dark:text-slate-100">
              Edit Property Details
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Update photos, address, amenities, pricing, and description
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close edit property modal"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="flex-1 overflow-y-auto p-5 space-y-5">
          {errorMsg && (
            <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
              {errorMsg}
            </div>
          )}

          {/* Basic Info */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Property Title
              </label>
              <input
                type="text"
                required
                minLength={3}
                maxLength={FIELD_LIMITS.ROOM_TITLE_MAX}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs sm:text-sm text-[#1E293B] dark:text-slate-100 focus:border-[#00897B] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Owner Phone (Optional)
              </label>
              <input
                type="tel"
                maxLength={20}
                placeholder="+91 98765 43210"
                value={ownerPhone}
                onChange={(e) => setOwnerPhone(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs sm:text-sm text-[#1E293B] dark:text-slate-100 focus:border-[#00897B] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Availability Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as RoomStatus)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs sm:text-sm text-[#1E293B] dark:text-slate-100 focus:border-[#00897B] focus:outline-none"
              >
                <option value="available">Available</option>
                <option value="booked">Booked</option>
                <option value="maintenance">Maintenance</option>
              </select>
            </div>
          </div>

          {/* Location */}
          <div className="space-y-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1E293B] dark:text-slate-200">
                <MapPin className="w-3.5 h-3.5 text-[#00897B]" />
                Location &amp; Address
              </span>
              <select
                aria-label="Apply Indian city preset"
                defaultValue=""
                onChange={(e) => {
                  const found = INDIA_LOCATIONS.find(
                    (loc) => `${loc.area}|${loc.city}` === e.target.value
                  );
                  if (found) {
                    setArea(`${found.area}, ${found.city}`);
                    setNearbyTechPark(found.landmark);
                    setLat(found.lat);
                    setLng(found.lng);
                  }
                }}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] text-slate-700 dark:text-slate-200"
              >
                <option value="">Jump to Indian city preset...</option>
                {INDIA_LOCATIONS.map((loc) => (
                  <option key={`${loc.city}-${loc.area}`} value={`${loc.area}|${loc.city}`}>
                    {loc.city} — {loc.area}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Area / City
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={FIELD_LIMITS.AREA_MAX}
                  value={area}
                  onChange={(e) => setArea(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs text-[#1E293B] dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Nearby Landmark / Tech Hub
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={100}
                  value={nearbyTechPark}
                  onChange={(e) => setNearbyTechPark(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs text-[#1E293B] dark:text-slate-100"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Full Street Address
                </label>
                <input
                  type="text"
                  required
                  minLength={4}
                  maxLength={FIELD_LIMITS.ADDRESS_MAX}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs text-[#1E293B] dark:text-slate-100"
                />
              </div>
            </div>

            <div className="pt-1 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                  Pin: {lat.toFixed(5)}, {lng.toFixed(5)}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleUseCurrentGps}
                    disabled={locatingGps}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#00897B] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#00796B] disabled:opacity-60"
                  >
                    <LocateFixed className="w-3 h-3" />
                    {locatingGps ? 'Detecting...' : 'Use Live GPS'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowMapPin((p) => !p)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <MapPin className="w-3 h-3 text-[#00897B]" />
                    {showMapPin ? 'Hide Map' : 'Pin on Google Map'}
                  </button>
                </div>
              </div>

              {gpsNotice && (
                <p className="text-[11px] font-medium text-[#00897B] dark:text-teal-400">
                  {gpsNotice}
                </p>
              )}

              {showMapPin && (
                <PropertyLocationMap
                  lat={lat}
                  lng={lng}
                  title={title || room.title}
                  address={address}
                  interactivePin
                  onPinChange={(coords) => {
                    setLat(coords.lat);
                    setLng(coords.lng);
                    setGpsNotice(`Pinned to ${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}`);
                  }}
                  mapsQuotaExceeded={mapsQuotaExceeded}
                  heightClassName="h-52 sm:h-60"
                />
              )}
            </div>
          </div>

          {/* Room Type & Pricing */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Room Type
              </label>
              <select
                value={roomType}
                onChange={(e) => setRoomType(e.target.value as RoomType)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-[#1E293B] dark:text-slate-100"
              >
                <option value="Single Private">Single Private</option>
                <option value="Twin Sharing">Twin Sharing</option>
                <option value="1RK Studio">1RK Studio</option>
                <option value="1BHK Flat">1BHK Flat</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Gender Preference
              </label>
              <select
                value={genderPreference}
                onChange={(e) => setGenderPreference(e.target.value as GenderPreference)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-[#1E293B] dark:text-slate-100"
              >
                <option value="Any">Any</option>
                <option value="Male">Male</option>
                <option value="Female">Female</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Available From
              </label>
              <input
                type="date"
                required
                value={availableFrom}
                onChange={(e) => setAvailableFrom(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono tabular-nums text-[#1E293B] dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Monthly Rent (₹)
              </label>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                required
                value={monthlyRent}
                onChange={(e) => setMonthlyRent(sanitizeNumericInput(e.target.value))}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono tabular-nums text-[#1E293B] dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Security Deposit (₹)
              </label>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                required
                value={deposit}
                onChange={(e) => setDeposit(sanitizeNumericInput(e.target.value))}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono tabular-nums text-[#1E293B] dark:text-slate-100"
              />
            </div>
          </div>

          {/* Amenities */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Amenities ({amenities.length}/{FIELD_LIMITS.MAX_AMENITIES})
              </label>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {ALL_AMENITIES.map((amenity) => {
                const active = amenities.includes(amenity);
                return (
                  <button
                    key={amenity}
                    type="button"
                    onClick={() => toggleAmenity(amenity)}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors ${
                      active
                        ? 'border-[#00897B] bg-teal-50 dark:bg-teal-950/60 text-[#00897B] dark:text-teal-300 font-semibold'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {amenity}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Photos */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <ImageIcon className="w-3.5 h-3.5 text-[#00897B]" />
                Property Photos ({photoUrls.length}/{FIELD_LIMITS.MAX_PHOTOS})
              </label>
              {photoUrls.length < FIELD_LIMITS.MAX_PHOTOS && (
                <label className="inline-flex items-center gap-1 rounded-lg bg-[#00897B] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#00796B] cursor-pointer">
                  <Plus className="w-3.5 h-3.5" />
                  Add Photos
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={(e) => void handlePhotoUpload(e)}
                    className="hidden"
                  />
                </label>
              )}
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
              {photoUrls.map((url, idx) => (
                <div
                  key={`${idx}-${url.slice(0, 20)}`}
                  className="relative aspect-[4/3] rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800"
                >
                  <img
                    src={url}
                    alt={`Property ${idx + 1}`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  {idx === 0 && (
                    <span className="absolute bottom-1 left-1 rounded bg-slate-900/80 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                      Cover
                    </span>
                  )}
                  <div className="absolute top-1 right-1 flex items-center gap-1">
                    {idx > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setPhotoUrls((prev) => {
                            const copy = [...prev];
                            const [picked] = copy.splice(idx, 1);
                            copy.unshift(picked);
                            return copy;
                          })
                        }
                        title="Make cover photo"
                        className="p-1 rounded bg-slate-900/80 text-white hover:bg-[#00897B]"
                      >
                        <ArrowLeft className="w-3 h-3" />
                      </button>
                    )}
                    {photoUrls.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setPhotoUrls((prev) => prev.filter((_, i) => i !== idx))
                        }
                        title="Remove photo"
                        className="p-1 rounded bg-red-600/90 text-white hover:bg-red-700"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Video Tour */}
          <div className="space-y-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Room Video Tour (Optional)
            </label>
            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
              <label className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium text-[#1E293B] dark:text-slate-200 hover:bg-slate-100 cursor-pointer shrink-0">
                <Video className="w-3.5 h-3.5 text-[#00897B]" />
                Upload Video (max 520 KB)
                <input
                  type="file"
                  accept="video/mp4,video/webm,video/*"
                  onChange={handleVideoUpload}
                  className="hidden"
                />
              </label>
              <input
                type="url"
                maxLength={750000}
                placeholder="Or paste MP4/WebM video link (https://...)"
                value={videoUrl.startsWith('data:') ? '' : videoUrl}
                onChange={(e) => setVideoUrl(e.target.value)}
                className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs text-[#1E293B] dark:text-slate-100"
              />
              {videoUrl && (
                <button
                  type="button"
                  onClick={() => setVideoUrl('')}
                  className="px-2.5 py-1.5 rounded-lg border border-red-200 dark:border-red-900 text-xs font-medium text-red-600 dark:text-red-400 shrink-0"
                >
                  Remove
                </button>
              )}
            </div>
          </div>

          {/* Description */}
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Property Description
            </label>
            <textarea
              rows={3}
              required
              minLength={5}
              maxLength={FIELD_LIMITS.DESCRIPTION_MAX}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs sm:text-sm text-[#1E293B] dark:text-slate-100 focus:border-[#00897B] focus:outline-none"
            />
          </div>

          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#00897B] text-white text-xs font-semibold hover:bg-[#00796B] disabled:opacity-50"
            >
              <CheckCircle2 className="w-4 h-4" />
              {saving ? 'Saving Changes...' : 'Save Property Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
