import React, {useEffect, useMemo, useState} from 'react';
import {
  AirVent,
  ArrowLeft,
  ArrowUpDown,
  BarChart3,
  Building2,
  Cctv,
  CheckCircle2,
  Coffee,
  CookingPot,
  Droplets,
  Flame,
  Gauge,
  Home,
  Lightbulb,
  LocateFixed,
  MapPin,
  MessageSquare,
  Minus,
  MoreVertical,
  Pencil,
  Plus,
  ShieldCheck,
  Sparkles,
  Thermometer,
  Trash2,
  TrendingUp,
  Video,
  Wifi,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import {ALL_AMENITIES, INDIA_CENTER, INDIA_LOCATIONS, PUNE_AREAS} from '../data/puneRooms';
import {EditRoomModal, RoomEditableFields} from './EditRoomModal';
import {PropertyLocationMap} from './PropertyGoogleMap';
import {
  Booking,
  FIELD_LIMITS,
  GenderPreference,
  MaintenanceRequest,
  RentPayment,
  RoomListing,
  RoomStatus,
  RoomType,
  UserProfile,
} from '../types';

interface OwnerHubViewProps {
  userProfile: UserProfile | null;
  defaultPhone?: string;
  isAdmin: boolean;
  mapsQuotaExceeded?: boolean;
  wizardFocusNonce?: number;
  rooms: RoomListing[];
  bookings: Booking[];
  payments: RentPayment[];
  maintenanceRequests: MaintenanceRequest[];
  onRequireAuth: () => void;
  onGoHome: () => void;
  onPostRoom: (
    room: Omit<
      RoomListing,
      'id' | 'ownerId' | 'ownerName' | 'verified' | 'ratingAvg' | 'ratingCount' | 'createdAt' | 'updatedAt'
    >
  ) => Promise<void>;
  onUpdateRoomStatus: (roomId: string, status: RoomStatus) => Promise<void>;
  onUpdateRoomPrice: (roomId: string, monthlyRent: number, deposit: number) => Promise<void>;
  onUpdateRoom: (roomId: string, updates: RoomEditableFields) => Promise<void>;
  onDeleteRoom: (roomId: string) => Promise<void>;
  onDeleteAllRooms: (roomIds: string[]) => Promise<void>;
  onAdminVerifyRoom: (roomId: string, verified: boolean) => Promise<void>;
  onUpdateMaintenance: (
    requestId: string,
    status: 'open' | 'in_progress' | 'resolved',
    ownerNote: string
  ) => Promise<void>;
}

type WizardStep =
  | 'type'
  | 'atLocation'
  | 'addressSearch'
  | 'addressForm'
  | 'propertyInfo'
  | 'facilities'
  | 'images'
  | 'mediaPricing';
type PropertyCategory = 'Hotel' | 'Home';

function sanitizeNumericInput(raw: string, maxLen = 7): string {
  const digits = raw.replace(/\D/g, '').slice(0, maxLen);
  return digits.replace(/^0+(?=\d)/, '');
}

const GUEST_FAVOURITE_FACILITIES = [
  {label: 'Breakfast', Icon: Coffee},
  {label: 'AC', Icon: AirVent},
  {label: 'Elevator', Icon: ArrowUpDown},
  {label: 'Sanitized Stays', Icon: Sparkles},
] as const;

const MUST_HAVE_FACILITIES = [
  {label: 'Free Wifi', Icon: Wifi},
  {label: '24*7 Water', Icon: Droplets},
  {label: 'Geyser', Icon: Thermometer},
  {label: 'Power backup', Icon: Zap},
  {label: 'Kitchen', Icon: CookingPot},
  {label: 'CCTV Cameras', Icon: Cctv},
  {label: 'Fire-Extinguisher', Icon: Flame},
] as const;

const SAMPLE_GALLERY_PHOTOS = [
  '/src/assets/images/room_hinjewadi_studio_1795965794846.jpg',
  '/src/assets/images/room_kharadi_1rk_1795965795311.jpg',
  '/src/assets/images/room_viman_shared_1795965796728.jpg',
  '/src/assets/images/room_kothrud_1bhk_1795965796396.jpg',
  '/src/assets/images/hero_pune_apartment_1795965794189.jpg',
  '/src/assets/images/room_hinjewadi_studio_1795965794846.jpg',
];

const SAMPLE_PHOTO_LABELS = [
  'Building Facade',
  'Reception / Entrance',
  'Bedroom View 1',
  'Bedroom View 2',
  'Washroom / Attached Bath',
  'Living & Workspace',
];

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

export const OwnerHubView: React.FC<OwnerHubViewProps> = ({
  userProfile,
  defaultPhone = '',
  isAdmin,
  mapsQuotaExceeded = false,
  wizardFocusNonce = 0,
  rooms,
  bookings,
  payments,
  maintenanceRequests,
  onRequireAuth,
  onGoHome,
  onPostRoom,
  onUpdateRoomStatus,
  onUpdateRoomPrice,
  onUpdateRoom,
  onDeleteRoom,
  onDeleteAllRooms,
  onAdminVerifyRoom,
  onUpdateMaintenance,
}) => {
  const [subTab, setSubTab] = useState<'post' | 'listings' | 'maintenance' | 'analytics'>('post');

  useEffect(() => {
    if (wizardFocusNonce > 0) {
      setSubTab('post');
    }
  }, [wizardFocusNonce]);

  // NearRoom Multi-Step Onboarding Wizard State
  const [step, setStep] = useState<WizardStep>('type');
  const [propertyCategory, setPropertyCategory] = useState<PropertyCategory | null>(null);
  const [atPropertyNow, setAtPropertyNow] = useState<'yes' | 'no' | null>(null);
  const [detectingLoc, setDetectingLoc] = useState(false);
  const [customCoords, setCustomCoords] = useState<{lat: number; lng: number} | null>(null);
  const [addressSearchQuery, setAddressSearchQuery] = useState('');

  // Address Form Fields (All India)
  const [title, setTitle] = useState('');
  const [city, setCity] = useState('');
  const [flatSuite, setFlatSuite] = useState('');
  const [streetArea, setStreetArea] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [stateName, setStateName] = useState('');
  const [countryName, setCountryName] = useState('India');
  const [addressTouched, setAddressTouched] = useState(false);

  // Property Info Fields
  const [floorCount, setFloorCount] = useState(1);
  const [roomCount, setRoomCount] = useState<string>('1');
  const [useLandline, setUseLandline] = useState(false);
  const [ownerPhone, setOwnerPhone] = useState(defaultPhone.replace(/^\+91\s*/, ''));

  // Media & Pricing Fields
  const [listingStatus, setListingStatus] = useState<'available' | 'maintenance'>('available');
  const [roomType, setRoomType] = useState<RoomType>('Single Private');
  const [monthlyRentInput, setMonthlyRentInput] = useState('9500');
  const [depositInput, setDepositInput] = useState('18000');
  const monthlyRent = monthlyRentInput === '' ? 0 : Number(monthlyRentInput);
  const deposit = depositInput === '' ? 0 : Number(depositInput);
  const [availableFrom, setAvailableFrom] = useState('2026-12-01');
  const [genderPreference, setGenderPreference] = useState<GenderPreference>('Any');
  const [amenities, setAmenities] = useState<string[]>([]);
  const [description, setDescription] = useState('');
  const [photoUrls, setPhotoUrls] = useState<string[]>([]);
  const [videoUrl, setVideoUrl] = useState<string>('');
  const [samplesOpen, setSamplesOpen] = useState(false);
  const [photoTipsOpen, setPhotoTipsOpen] = useState(false);
  const [posting, setPosting] = useState(false);
  const [postFeedback, setPostFeedback] = useState('');
  const [helpOpen, setHelpOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  // Maintenance owner note edits
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [editingPriceRoomId, setEditingPriceRoomId] = useState<string | null>(null);
  const [editingFullRoom, setEditingFullRoom] = useState<RoomListing | null>(null);
  const [draftRent, setDraftRent] = useState<string>('');
  const [draftDeposit, setDraftDeposit] = useState<string>('');
  const [savingPrice, setSavingPrice] = useState(false);
  const [confirmDeleteRoomId, setConfirmDeleteRoomId] = useState<string | null>(null);
  const [confirmDeleteAll, setConfirmDeleteAll] = useState(false);
  const [deletingRoomId, setDeletingRoomId] = useState<string | null>(null);
  const [deletingAll, setDeletingAll] = useState(false);
  const [showAddressMap, setShowAddressMap] = useState(false);
  const [gpsStatusMsg, setGpsStatusMsg] = useState('');

  const myListings = useMemo(() => {
    if (!userProfile) return [];
    if (isAdmin) return rooms;
    return rooms.filter((r) => r.ownerId === userProfile.uid);
  }, [rooms, userProfile, isAdmin]);

  const ownerMaintenance = useMemo(() => {
    if (!userProfile) return [];
    if (isAdmin) return maintenanceRequests;
    return maintenanceRequests.filter((m) => m.ownerId === userProfile.uid);
  }, [maintenanceRequests, userProfile, isAdmin]);

  const analytics = useMemo(() => {
    const relevantListings = myListings.length > 0 ? myListings : rooms;
    const totalUnits = relevantListings.length;
    const occupiedUnits = relevantListings.filter((r) => r.status === 'booked').length;
    const occupancyRate = totalUnits > 0 ? Math.round((occupiedUnits / totalUnits) * 100) : 0;
    const totalCollected = payments.reduce((sum, p) => sum + p.amount, 0);
    const avgRent =
      totalUnits > 0
        ? Math.round(relevantListings.reduce((sum, r) => sum + r.monthlyRent, 0) / totalUnits)
        : 0;
    const openTickets = ownerMaintenance.filter((m) => m.status !== 'resolved').length;

    const areaMap: Record<string, {area: string; revenue: number; count: number}> = {};
    relevantListings.forEach((r) => {
      if (!areaMap[r.area]) {
        areaMap[r.area] = {area: r.area, revenue: 0, count: 0};
      }
      areaMap[r.area].revenue += r.monthlyRent;
      areaMap[r.area].count += 1;
    });
    const areaBreakdown = Object.values(areaMap).sort((a, b) => b.revenue - a.revenue);
    const maxAreaRev = Math.max(1, ...areaBreakdown.map((a) => a.revenue));

    return {
      totalUnits,
      occupancyRate,
      totalCollected,
      avgRent,
      openTickets,
      areaBreakdown,
      maxAreaRev,
    };
  }, [myListings, rooms, payments, ownerMaintenance]);

  if (!userProfile) {
    return (
      <div className="space-y-4">
        <div>
          <button
            type="button"
            onClick={onGoHome}
            className="inline-flex items-center gap-2 rounded-xl border border-teal-900/15 dark:border-slate-700 bg-white/95 dark:bg-slate-900 px-3.5 py-2 text-xs sm:text-sm font-semibold text-[#1E293B] dark:text-slate-100 shadow-sm hover:bg-teal-50 dark:hover:bg-slate-800 transition-colors"
          >
            <ArrowLeft className="w-4 h-4 text-[#00897B] dark:text-teal-400" />
            <span>Back to Home</span>
          </button>
        </div>
        <div className="rounded-xl border border-teal-900/10 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 p-10 text-center space-y-3 shadow-sm">
          <Building2 className="w-8 h-8 text-[#00897B] dark:text-teal-400 mx-auto" />
          <h2 className="text-lg font-semibold text-[#1E293B] dark:text-slate-100">
            NearRoom Owner &amp; Property Hub
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Sign in to list your property on NearRoom with photos, videos, room count, and direct renter enquiries.
          </p>
          <button
            type="button"
            onClick={onRequireAuth}
            className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#00897B] text-white hover:bg-[#00796B]"
          >
            Sign In to List Property
          </button>
        </div>
      </div>
    );
  }

  const progressPct =
    step === 'type'
      ? 15
      : step === 'atLocation'
      ? 30
      : step === 'addressSearch'
      ? 42
      : step === 'addressForm'
      ? 54
      : step === 'propertyInfo'
      ? 68
      : step === 'facilities'
      ? 80
      : step === 'images'
      ? 92
      : 100;

  const resetWizard = () => {
    setStep('type');
    setPropertyCategory(null);
    setAtPropertyNow(null);
    setCustomCoords(null);
    setAddressSearchQuery('');
    setTitle('');
    setCity('');
    setFlatSuite('');
    setStreetArea('');
    setPostalCode('');
    setStateName('');
    setCountryName('India');
    setAddressTouched(false);
    setFloorCount(1);
    setRoomCount('1');
    setListingStatus('available');
    setMonthlyRentInput('9500');
    setDepositInput('18000');
    setAmenities([]);
    setPhotoUrls([]);
    setSamplesOpen(false);
    setPhotoTipsOpen(false);
    setDescription('');
    setVideoUrl('');
    setPostFeedback('');
    setMenuOpen(false);
  };

  const toggleFacility = (label: string) => {
    setPostFeedback('');
    setAmenities((prev) => {
      if (prev.includes(label)) {
        return prev.filter((item) => item !== label);
      }
      if (prev.length >= FIELD_LIMITS.MAX_AMENITIES) {
        setPostFeedback(`You can select up to ${FIELD_LIMITS.MAX_AMENITIES} facilities.`);
        return prev;
      }
      return [...prev, label];
    });
  };

  const handleSelectAtLocationOption = (choice: 'yes' | 'no') => {
    setAtPropertyNow(choice);
    setPostFeedback('');
    setGpsStatusMsg('');
    if (choice === 'yes' && 'geolocation' in navigator) {
      setDetectingLoc(true);
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const {latitude, longitude} = pos.coords;
          if (
            latitude >= -90 &&
            latitude <= 90 &&
            longitude >= -180 &&
            longitude <= 180
          ) {
            setCustomCoords({
              lat: Number(latitude.toFixed(6)),
              lng: Number(longitude.toFixed(6)),
            });
            setShowAddressMap(true);
          } else {
            setCustomCoords(null);
          }
          setDetectingLoc(false);
        },
        () => {
          setDetectingLoc(false);
        },
        {enableHighAccuracy: true, timeout: 8000, maximumAge: 0}
      );
    }
  };

  const handleCaptureLiveAddressPin = () => {
    setGpsStatusMsg('');
    if (!('geolocation' in navigator)) {
      setGpsStatusMsg('GPS location is not supported in this browser. Pin directly on Google Map below.');
      setShowAddressMap(true);
      return;
    }
    setDetectingLoc(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const {latitude, longitude} = pos.coords;
        if (latitude >= -90 && latitude <= 90 && longitude >= -180 && longitude <= 180) {
          setCustomCoords({
            lat: Number(latitude.toFixed(6)),
            lng: Number(longitude.toFixed(6)),
          });
          setShowAddressMap(true);
          setGpsStatusMsg('Live GPS location pinned! Renters can now view exact live location.');
        } else {
          setGpsStatusMsg('Could not verify coordinates. Please pin on Google Map below.');
          setShowAddressMap(true);
        }
        setDetectingLoc(false);
      },
      () => {
        setDetectingLoc(false);
        setShowAddressMap(true);
        setGpsStatusMsg('Location permission denied or timed out. Tap on Google Map below to drop pin.');
      },
      {enableHighAccuracy: true, timeout: 8000, maximumAge: 0}
    );
  };

  const handleStepNext = () => {
    setPostFeedback('');
    if (step === 'type') {
      if (!propertyCategory) return;
      if (propertyCategory === 'Hotel' && roomType === 'Single Private') {
        setRoomType('Single Private');
      }
      setStep('atLocation');
      return;
    }
    if (step === 'atLocation') {
      if (!atPropertyNow) return;
      if (atPropertyNow === 'yes') {
        setStep('addressForm');
      } else {
        setStep('addressSearch');
      }
      return;
    }
    if (step === 'addressForm') {
      setAddressTouched(true);
      if (title.trim().length < 3 || streetArea.trim().length < 2) {
        return;
      }
      setStep('propertyInfo');
      return;
    }
    if (step === 'propertyInfo') {
      const parsedRooms = Number(roomCount);
      if (!roomCount.trim() || Number.isNaN(parsedRooms) || parsedRooms < 1) {
        setPostFeedback('Please enter the number of rooms (minimum 1).');
        return;
      }
      if (ownerPhone.trim().length < 7) {
        setPostFeedback('Please enter a valid phone number so renters can reach you.');
        return;
      }
      setStep('facilities');
      return;
    }
    if (step === 'facilities') {
      setStep('images');
      return;
    }
    if (step === 'images') {
      if (photoUrls.length < 3) {
        setPostFeedback('Please upload 3 to 4 property images to continue.');
        return;
      }
      if (!monthlyRentInput.trim() || !Number.isFinite(monthlyRent) || monthlyRent < 1000 || monthlyRent > 200000) {
        setPostFeedback('Please enter a valid monthly rent between ₹1,000 and ₹2,00,000.');
        return;
      }
      if (depositInput.trim() === '' || !Number.isFinite(deposit) || deposit < 0 || deposit > 500000) {
        setPostFeedback('Please enter a valid deposit amount between ₹0 and ₹5,00,000.');
        return;
      }
      setStep('mediaPricing');
    }
  };

  const handleStepBack = () => {
    setPostFeedback('');
    if (step === 'atLocation') setStep('type');
    else if (step === 'addressSearch') setStep('atLocation');
    else if (step === 'addressForm') setStep(atPropertyNow === 'no' ? 'addressSearch' : 'atLocation');
    else if (step === 'propertyInfo') setStep('addressForm');
    else if (step === 'facilities') setStep('propertyInfo');
    else if (step === 'images') setStep('facilities');
    else if (step === 'mediaPricing') setStep('images');
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const remainingSlots = Math.max(0, FIELD_LIMITS.MAX_PHOTOS - photoUrls.length);
    const files = Array.from(e.target.files || []).slice(0, remainingSlots || FIELD_LIMITS.MAX_PHOTOS);
    e.target.value = '';
    if (files.length === 0) return;
    if (photoUrls.length >= FIELD_LIMITS.MAX_PHOTOS) {
      setPostFeedback(`Maximum ${FIELD_LIMITS.MAX_PHOTOS} images can be uploaded per property.`);
      return;
    }
    try {
      const compressed = await Promise.all(files.map(compressImageFileToDataUrl));
      const valid = compressed.filter((url) => url.length <= 140000);
      if (valid.length < compressed.length) {
        setPostFeedback('One or more photos were too large even after compression and were skipped.');
      } else {
        setPostFeedback('');
      }
      if (valid.length > 0) {
        setPhotoUrls((prev) => [...prev, ...valid].slice(0, FIELD_LIMITS.MAX_PHOTOS));
      }
    } catch {
      setPostFeedback('Could not process selected photo. Try a standard JPG or PNG image.');
    }
  };

  const handleVideoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('video/')) {
      setPostFeedback('Please select a valid video file (MP4 or WebM).');
      return;
    }

    if (file.size > 520 * 1024) {
      setPostFeedback('Please choose a short video clip under 520 KB or paste a video link.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (result.length > 750000) {
        setPostFeedback('Encoded video exceeds 750 KB limit. Please paste a shorter clip or video link.');
        return;
      }
      setVideoUrl(result);
      setPostFeedback('');
    };
    reader.onerror = () => {
      setPostFeedback('Could not read the selected video file.');
    };
    reader.readAsDataURL(file);
  };

  const handlePublishProperty = async (e: React.FormEvent) => {
    e.preventDefault();
    setPosting(true);
    setPostFeedback('');

    const cleanTitle = title.trim().slice(0, FIELD_LIMITS.ROOM_TITLE_MAX);
    const cleanArea = (streetArea.trim() || city.trim()).slice(0, FIELD_LIMITS.AREA_MAX);
    if (cleanTitle.length < 3 || cleanArea.length < 2) {
      setPostFeedback('Property title and street/area locality are required.');
      setPosting(false);
      return;
    }
    if (!monthlyRentInput.trim() || !Number.isFinite(monthlyRent) || monthlyRent < 1000 || monthlyRent > 200000) {
      setPostFeedback('Monthly rent must be between ₹1,000 and ₹2,00,000.');
      setPosting(false);
      return;
    }
    if (depositInput.trim() === '' || !Number.isFinite(deposit) || deposit < 0 || deposit > 500000) {
      setPostFeedback('Security deposit must be between ₹0 and ₹5,00,000.');
      setPosting(false);
      return;
    }

    const composedAddress = [
      flatSuite.trim(),
      streetArea.trim(),
      city.trim(),
      postalCode.trim(),
      stateName.trim(),
      countryName.trim(),
    ]
      .filter(Boolean)
      .join(', ')
      .slice(0, FIELD_LIMITS.ADDRESS_MAX);

    const matchedIndiaLoc = INDIA_LOCATIONS.find(
      (loc) =>
        cleanArea.toLowerCase().includes(loc.area.toLowerCase()) ||
        loc.area.toLowerCase().includes(cleanArea.toLowerCase()) ||
        city.trim().toLowerCase().includes(loc.city.toLowerCase())
    );
    const matchedPuneArea = PUNE_AREAS.find(
      (a) =>
        cleanArea.toLowerCase().includes(a.name.toLowerCase()) ||
        a.name.toLowerCase().includes(cleanArea.toLowerCase()) ||
        city.trim().toLowerCase().includes(a.name.toLowerCase())
    );
    const baseLat =
      customCoords?.lat ?? matchedIndiaLoc?.lat ?? matchedPuneArea?.lat ?? INDIA_CENTER.lat;
    const baseLng =
      customCoords?.lng ?? matchedIndiaLoc?.lng ?? matchedPuneArea?.lng ?? INDIA_CENTER.lng;
    const clampedLat = customCoords
      ? Math.min(89.9, Math.max(-89.9, baseLat))
      : Math.min(89.9, Math.max(-89.9, baseLat + (Math.random() - 0.5) * 0.008));
    const clampedLng = customCoords
      ? Math.min(179.9, Math.max(-179.9, baseLng))
      : Math.min(179.9, Math.max(-179.9, baseLng + (Math.random() - 0.5) * 0.008));

    const cleanVideoUrl = videoUrl.trim();
    if (cleanVideoUrl.length > 750000) {
      setPostFeedback('Video data is too large. Please use a shorter clip or a video URL.');
      setPosting(false);
      return;
    }

    const formattedPhone = ownerPhone.trim()
      ? (useLandline ? ownerPhone.trim() : `+91 ${ownerPhone.trim().replace(/^\+91\s*/, '')}`).slice(0, 20)
      : '';

    const propertyMetaPrefix = `${propertyCategory || 'Home'} · ${floorCount} ${
      floorCount === 1 ? 'Floor' : 'Floors'
    } · ${roomCount || 1} ${Number(roomCount) === 1 ? 'Room' : 'Rooms'}`;
    const finalDescription = `${propertyMetaPrefix}${
      description.trim() ? ` — ${description.trim()}` : ''
    }`.slice(0, FIELD_LIMITS.DESCRIPTION_MAX);

    const landmarkText =
      matchedIndiaLoc?.landmark ||
      matchedPuneArea?.techPark ||
      (city.trim() ? `${cleanArea}, ${city.trim()}` : cleanArea);

    try {
      await onPostRoom({
        ...(formattedPhone ? {ownerPhone: formattedPhone} : {}),
        title: cleanTitle,
        area: city.trim() && !cleanArea.toLowerCase().includes(city.trim().toLowerCase())
          ? `${cleanArea}, ${city.trim()}`.slice(0, FIELD_LIMITS.AREA_MAX)
          : cleanArea,
        nearbyTechPark: landmarkText.slice(0, 100),
        address: composedAddress.length >= 4 ? composedAddress : `${cleanArea}, ${stateName || 'India'}`,
        lat: clampedLat,
        lng: clampedLng,
        roomType,
        monthlyRent: Number(monthlyRent),
        deposit: Number(deposit),
        availableFrom,
        genderPreference,
        amenities: amenities.map((a) => a.slice(0, 40)).slice(0, FIELD_LIMITS.MAX_AMENITIES),
        photoUrls: (photoUrls.length > 0 ? photoUrls : [SAMPLE_GALLERY_PHOTOS[0]]).slice(
          0,
          FIELD_LIMITS.MAX_PHOTOS
        ),
        ...(cleanVideoUrl ? {videoUrl: cleanVideoUrl} : {}),
        description: finalDescription.length >= 5 ? finalDescription : `${propertyMetaPrefix} available for rent.`,
        status: listingStatus,
      });
      const publishedForRent = listingStatus === 'available';
      resetWizard();
      setPostFeedback(
        publishedForRent
          ? isAdmin
            ? 'Room put on rent across India with Verified Badge!'
            : 'Room put on rent on NearRoom! Renters across India can book & contact you now.'
          : 'Property saved in My Listings. You can put it on rent anytime.'
      );
      setSubTab('listings');
    } catch (err) {
      setPostFeedback(err instanceof Error ? err.message : 'Failed to publish property listing.');
    } finally {
      setPosting(false);
    }
  };

  const canProceedAddress = title.trim().length >= 3 && streetArea.trim().length >= 2;
  const canProceedPropertyInfo =
    Number(roomCount) >= 1 && ownerPhone.trim().length >= 7;

  return (
    <div className="space-y-4">
      <div className={subTab === 'post' ? 'max-w-xl mx-auto flex items-center justify-between' : 'flex items-center justify-between'}>
        <button
          type="button"
          onClick={onGoHome}
          aria-label="Back to Home"
          className="inline-flex items-center gap-2 rounded-xl border border-teal-900/15 dark:border-slate-700 bg-white/95 dark:bg-slate-900 px-3.5 py-2 text-xs sm:text-sm font-semibold text-[#1E293B] dark:text-slate-100 shadow-sm hover:bg-teal-50 dark:hover:bg-slate-800 transition-colors"
        >
          <ArrowLeft className="w-4 h-4 text-[#00897B] dark:text-teal-400" />
          <span>Back to Home</span>
        </button>
      </div>

      {/* TAB 1: NearRoom Multi-Step Property Listing Flow */}
      {subTab === 'post' && (
        <div className="max-w-xl mx-auto rounded-2xl border border-teal-900/15 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-lg shadow-teal-950/5 overflow-hidden flex flex-col">
          {/* Top Branded Header Bar (Close, NearRoom Logo, Help, Menu) */}
          <div className="relative px-4 sm:px-5 h-14 flex items-center justify-between border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onGoHome}
                aria-label="Close and go to Home"
                className="p-1.5 -ml-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="inline-flex items-center gap-2">
                <img
                  src="/assets/aistudio/1795967660568_6349e5a6.png"
                  alt="NearRoom"
                  referrerPolicy="no-referrer"
                  className="w-7 h-7 rounded-md object-contain"
                />
                <span className="font-display text-lg font-extrabold tracking-tight">
                  <span className="text-[#00897B] dark:text-teal-400">Near</span>
                  <span className="text-[#1E293B] dark:text-slate-100">Room</span>
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 relative">
              <button
                type="button"
                onClick={() => {
                  setHelpOpen((h) => !h);
                  setMenuOpen(false);
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-[#1E293B] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                <MessageSquare className="w-3.5 h-3.5 text-[#00897B] dark:text-teal-400" />
                <span>Help</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMenuOpen((m) => !m);
                  setHelpOpen(false);
                }}
                aria-label="More options"
                className="w-8 h-8 inline-flex items-center justify-center rounded-full border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <MoreVertical className="w-4 h-4" />
              </button>

              {menuOpen && (
                <div className="absolute right-0 top-11 z-30 w-52 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl py-1.5 text-xs">
                  <button
                    type="button"
                    onClick={resetWizard}
                    className="w-full text-left px-3.5 py-2 text-[#1E293B] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    Start Over
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setSubTab('listings');
                    }}
                    className="w-full text-left px-3.5 py-2 text-[#1E293B] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    My Listings ({myListings.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setSubTab('maintenance');
                    }}
                    className="w-full text-left px-3.5 py-2 text-[#1E293B] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    Maintenance ({ownerMaintenance.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setSubTab('analytics');
                    }}
                    className="w-full text-left px-3.5 py-2 text-[#1E293B] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    Analytics &amp; Ledger
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Step Progress Bar */}
          <div className="h-1 w-full bg-slate-100 dark:bg-slate-800">
            <div
              className="h-full bg-[#00897B] transition-all duration-300"
              style={{width: `${progressPct}%`}}
            />
          </div>

          {/* Help Banner when toggled */}
          {helpOpen && (
            <div className="mx-5 mt-4 rounded-xl border border-teal-200 dark:border-teal-800 bg-teal-50/80 dark:bg-teal-950/40 p-3.5 text-xs text-[#1E293B] dark:text-slate-200 flex items-start justify-between gap-3">
              <div className="space-y-1">
                <p className="font-semibold text-[#00897B] dark:text-teal-300">
                  NearRoom Owner Listing Guide
                </p>
                <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                  Complete the quick NearRoom steps: Property Type, Location, Address, Floors/Rooms &amp; Contact, Facilities, 3–4 Property Images, then Rent Pricing &amp; Video Tour.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHelpOpen(false)}
                className="text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Step Content Body */}
          <div className="p-5 sm:p-6 space-y-5 flex-1">
            {/* STEP 1: Property Type */}
            {step === 'type' && (
              <div className="space-y-5">
                <h2 className="font-display text-xl sm:text-2xl font-bold text-[#1E293B] dark:text-slate-100 leading-snug">
                  What type of property do you want to list?
                </h2>

                <div className="space-y-3.5">
                  <button
                    type="button"
                    onClick={() => setPropertyCategory('Hotel')}
                    className={`w-full text-left rounded-xl border p-4 sm:p-5 flex items-start gap-4 transition-all ${
                      propertyCategory === 'Hotel'
                        ? 'border-[#00897B] bg-teal-50/60 dark:bg-teal-950/30 ring-1 ring-[#00897B]'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-slate-300'
                    }`}
                  >
                    <Building2
                      className={`w-6 h-6 mt-0.5 shrink-0 ${
                        propertyCategory === 'Hotel'
                          ? 'text-[#00897B] dark:text-teal-400'
                          : 'text-[#1E293B] dark:text-slate-300'
                      }`}
                    />
                    <div className="space-y-1">
                      <p className="text-base font-bold text-[#1E293B] dark:text-slate-100">
                        Hotel
                      </p>
                      <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
                        A business that allows guests to book private rooms, suites etc
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPropertyCategory('Home')}
                    className={`w-full text-left rounded-xl border p-4 sm:p-5 flex items-start gap-4 transition-all ${
                      propertyCategory === 'Home'
                        ? 'border-[#00897B] bg-teal-50/60 dark:bg-teal-950/30 ring-1 ring-[#00897B]'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-slate-300'
                    }`}
                  >
                    <Home
                      className={`w-6 h-6 mt-0.5 shrink-0 ${
                        propertyCategory === 'Home'
                          ? 'text-[#00897B] dark:text-teal-400'
                          : 'text-[#1E293B] dark:text-slate-300'
                      }`}
                    />
                    <div className="space-y-1">
                      <p className="text-base font-bold text-[#1E293B] dark:text-slate-100">
                        Home
                      </p>
                      <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
                        A residential home where guests may book one or more rooms, or the entire property
                      </p>
                    </div>
                  </button>
                </div>
              </div>
            )}

            {/* STEP 2: Are you at your property's location right now? */}
            {step === 'atLocation' && (
              <div className="space-y-5">
                <div className="space-y-1.5">
                  <h2 className="font-display text-xl sm:text-2xl font-bold text-[#1E293B] dark:text-slate-100 leading-snug">
                    Are you at your property&apos;s location right now?
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                    Help us identify the address of your property. Please select one of the options below
                  </p>
                </div>

                <div className="space-y-3.5">
                  <button
                    type="button"
                    onClick={() => handleSelectAtLocationOption('yes')}
                    className={`w-full text-left rounded-xl border p-4 sm:p-5 space-y-1.5 transition-all ${
                      atPropertyNow === 'yes'
                        ? 'border-[#00897B] bg-teal-50/60 dark:bg-teal-950/30 ring-1 ring-[#00897B]'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-slate-300'
                    }`}
                  >
                    <p className="text-sm sm:text-base font-bold text-[#1E293B] dark:text-slate-100">
                      Yes! I am at my property right now.
                    </p>
                    <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
                      Please allow NearRoom to access your current location on the popup
                    </p>
                    {atPropertyNow === 'yes' && (
                      <p className="text-xs font-medium text-[#00897B] dark:text-teal-400 pt-1">
                        {detectingLoc
                          ? 'Detecting your current location...'
                          : customCoords
                          ? 'Location detected and attached!'
                          : 'Ready to confirm your property address'}
                      </p>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSelectAtLocationOption('no')}
                    className={`w-full text-left rounded-xl border p-4 sm:p-5 space-y-1.5 transition-all ${
                      atPropertyNow === 'no'
                        ? 'border-[#00897B] bg-teal-50/60 dark:bg-teal-950/30 ring-1 ring-[#00897B]'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-slate-300'
                    }`}
                  >
                    <p className="text-sm sm:text-base font-bold text-[#1E293B] dark:text-slate-100">
                      No! I&apos;m not at my property right now
                    </p>
                    <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
                      You can search for your property&apos;s location in the next step
                    </p>
                  </button>
                </div>
              </div>
            )}

            {/* STEP 3A: Search for your property's address */}
            {step === 'addressSearch' && (
              <div className="space-y-5">
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleStepBack}
                    aria-label="Back"
                    className="p-1.5 -ml-1.5 rounded-lg text-[#1E293B] dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <ArrowLeft className="w-5 h-5" />
                  </button>
                  <h2 className="font-display text-lg sm:text-xl font-bold text-[#1E293B] dark:text-slate-100">
                    Search for your property&apos;s address
                  </h2>
                </div>

                <div className="space-y-1.5">
                  <div className="relative pt-2">
                    <label
                      htmlFor="nearroom-address-search"
                      className="absolute left-3 top-0 z-10 bg-white dark:bg-slate-900 px-1.5 text-xs font-medium text-[#1E293B] dark:text-slate-300"
                    >
                      Search city, locality, or street across India
                    </label>
                    <div className="relative">
                      <input
                        id="nearroom-address-search"
                        type="text"
                        value={addressSearchQuery}
                        onChange={(e) => setAddressSearchQuery(e.target.value)}
                        placeholder="e.g. Mumbai, Delhi, Bengaluru, Patna, Pune..."
                        className="w-full rounded-xl border border-slate-400 dark:border-slate-600 bg-white dark:bg-slate-950 pl-3.5 pr-10 py-3 text-sm text-[#1E293B] dark:text-slate-100 focus:border-[#00897B] focus:outline-none"
                      />
                      {addressSearchQuery && (
                        <button
                          type="button"
                          onClick={() => setAddressSearchQuery('')}
                          aria-label="Clear search"
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 pl-1">
                    Search any city, town, locality, or road anywhere in India
                  </p>
                </div>

                <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                  {INDIA_LOCATIONS.filter((loc) => {
                    const q = addressSearchQuery.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      loc.area.toLowerCase().includes(q) ||
                      loc.city.toLowerCase().includes(q) ||
                      loc.state.toLowerCase().includes(q) ||
                      loc.landmark.toLowerCase().includes(q)
                    );
                  })
                    .slice(0, 8)
                    .map((loc) => (
                      <button
                        key={`${loc.city}-${loc.area}`}
                        type="button"
                        onClick={() => {
                          setStreetArea(loc.area);
                          setCity(loc.city);
                          setStateName(loc.state);
                          setCountryName('India');
                          setCustomCoords({lat: loc.lat, lng: loc.lng});
                          setStep('addressForm');
                        }}
                        className="w-full text-left rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/60 hover:border-[#00897B] hover:bg-teal-50/50 dark:hover:bg-teal-950/30 px-3.5 py-2.5 transition-colors"
                      >
                        <p className="text-xs font-semibold text-[#1E293B] dark:text-slate-100">
                          {loc.area}, {loc.city} ({loc.state})
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {loc.landmark}
                        </p>
                      </button>
                    ))}
                </div>

                {addressSearchQuery.trim().length >= 2 && (
                  <button
                    type="button"
                    onClick={() => {
                      const parts = addressSearchQuery.split(',').map((s) => s.trim()).filter(Boolean);
                      setStreetArea(parts[0] || addressSearchQuery.trim());
                      if (parts[1]) setCity(parts[1]);
                      if (parts[2]) setStateName(parts[2]);
                      setCountryName('India');
                      setStep('addressForm');
                    }}
                    className="w-full text-left rounded-xl border border-teal-200 dark:border-teal-800 bg-teal-50/60 dark:bg-teal-950/30 px-4 py-3 text-xs font-semibold text-[#00897B] dark:text-teal-300 hover:bg-teal-100/70 transition-colors"
                  >
                    Use &ldquo;{addressSearchQuery.trim()}&rdquo; (India) →
                  </button>
                )}

                <div className="pt-2 space-y-1.5">
                  <p className="text-sm text-[#1E293B] dark:text-slate-200">
                    Couldn&apos;t find your Property&apos;s address?
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      if (addressSearchQuery.trim() && !streetArea) {
                        setStreetArea(addressSearchQuery.split(',')[0].trim());
                      }
                      setStep('addressForm');
                    }}
                    className="text-sm font-semibold text-[#00897B] dark:text-teal-400 hover:underline"
                  >
                    Enter the address manually
                  </button>
                </div>
              </div>
            )}

            {/* STEP 3B: Confirm Detailed Address */}
            {step === 'addressForm' && (
              <div className="space-y-4">
                <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2.5 flex items-center gap-2.5 text-xs font-medium text-emerald-800 dark:text-emerald-300">
                  <TrendingUp className="w-4 h-4 shrink-0" />
                  <span>A detailed address can increase bookings by 70%</span>
                </div>

                <div className="space-y-3.5">
                  <div>
                    <div className="relative pt-2">
                      <label className="absolute left-3 top-0 z-10 bg-white dark:bg-slate-900 px-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-400">
                        Title of your {propertyCategory === 'Hotel' ? 'property' : 'home'}
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={FIELD_LIMITS.ROOM_TITLE_MAX}
                        placeholder={`Title of your ${propertyCategory === 'Hotel' ? 'property' : 'home'}`}
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        className={`w-full rounded-xl border bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-[#1E293B] dark:text-slate-100 focus:outline-none ${
                          addressTouched && title.trim().length < 3
                            ? 'border-[#C2410C] dark:border-orange-500'
                            : 'border-slate-300 dark:border-slate-700 focus:border-[#00897B]'
                        }`}
                      />
                    </div>
                    {addressTouched && title.trim().length < 3 && (
                      <p className="text-[11px] text-[#C2410C] dark:text-orange-400 mt-1 pl-1">
                        Please fill this field
                      </p>
                    )}
                  </div>

                  <div className="relative pt-2">
                    <label className="absolute left-3 top-0 z-10 bg-white dark:bg-slate-900 px-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-400">
                      City
                    </label>
                    <input
                      type="text"
                      placeholder="Enter city (e.g. Mumbai, Delhi, Bengaluru, Patna, Pune)"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-[#1E293B] dark:text-slate-100 focus:border-[#00897B] focus:outline-none"
                    />
                  </div>

                  <div className="relative pt-2">
                    <label className="absolute left-3 top-0 z-10 bg-white dark:bg-slate-900 px-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-400">
                      Flat, Suite / Room number (Optional)
                    </label>
                    <input
                      type="text"
                      placeholder="Flat, Suite number (Optional)"
                      value={flatSuite}
                      onChange={(e) => setFlatSuite(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-[#1E293B] dark:text-slate-100 focus:border-[#00897B] focus:outline-none"
                    />
                  </div>

                  <div>
                    <div className="relative pt-2">
                      <label className="absolute left-3 top-0 z-10 bg-white dark:bg-slate-900 px-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-400">
                        Street/Area/Locality
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={FIELD_LIMITS.AREA_MAX}
                        placeholder="Street/Area/Locality"
                        value={streetArea}
                        onChange={(e) => setStreetArea(e.target.value)}
                        className={`w-full rounded-xl border bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-[#1E293B] dark:text-slate-100 focus:outline-none ${
                          addressTouched && streetArea.trim().length < 2
                            ? 'border-[#C2410C] dark:border-orange-500'
                            : 'border-slate-300 dark:border-slate-700 focus:border-[#00897B]'
                        }`}
                      />
                    </div>
                    {addressTouched && streetArea.trim().length < 2 && (
                      <p className="text-[11px] text-[#C2410C] dark:text-orange-400 mt-1 pl-1">
                        Please fill this field
                      </p>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="relative pt-2">
                      <label className="absolute left-3 top-0 z-10 bg-white dark:bg-slate-900 px-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-400">
                        Postal Code (Optional)
                      </label>
                      <input
                        type="text"
                        maxLength={10}
                        placeholder="e.g. 400001"
                        value={postalCode}
                        onChange={(e) => setPostalCode(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm font-mono text-[#1E293B] dark:text-slate-100 focus:border-[#00897B] focus:outline-none"
                      />
                    </div>

                    <div className="relative pt-2">
                      <label className="absolute left-3 top-0 z-10 bg-white dark:bg-slate-900 px-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-400">
                        State
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. Maharashtra, Delhi"
                        value={stateName}
                        onChange={(e) => setStateName(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-[#1E293B] dark:text-slate-100 focus:border-[#00897B] focus:outline-none"
                      />
                    </div>

                    <div className="relative pt-2">
                      <label className="absolute left-3 top-0 z-10 bg-white dark:bg-slate-900 px-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-400">
                        Country
                      </label>
                      <input
                        type="text"
                        value={countryName}
                        onChange={(e) => setCountryName(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-[#1E293B] dark:text-slate-100 focus:border-[#00897B] focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Live Google Map Location Option inside Detailed Address */}
                  <div className="rounded-xl border border-teal-200 dark:border-teal-800/70 bg-teal-50/50 dark:bg-teal-950/30 p-3.5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <MapPin className="w-4 h-4 text-[#00897B] dark:text-teal-400 shrink-0" />
                        <div>
                          <p className="text-xs font-bold text-[#1E293B] dark:text-slate-100">
                            Live Location on Google Map
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {customCoords
                              ? `Exact pin attached (${customCoords.lat.toFixed(4)}, ${customCoords.lng.toFixed(4)})`
                              : 'Pin exact property location so renters can navigate live'}
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={handleCaptureLiveAddressPin}
                          disabled={detectingLoc}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#00897B] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#00796B] disabled:opacity-60 transition-colors"
                        >
                          <LocateFixed className="w-3.5 h-3.5" />
                          {detectingLoc ? 'Detecting GPS...' : 'Use Live GPS'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowAddressMap((prev) => !prev)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-[11px] font-semibold text-[#1E293B] dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                        >
                          <MapPin className="w-3.5 h-3.5 text-[#00897B]" />
                          {showAddressMap ? 'Hide Map' : 'Pin on Google Map'}
                        </button>
                      </div>
                    </div>

                    {gpsStatusMsg && (
                      <p className="text-[11px] font-medium text-[#00897B] dark:text-teal-300">
                        {gpsStatusMsg}
                      </p>
                    )}

                    {(showAddressMap || Boolean(customCoords)) && (() => {
                      const areaNeedle = (streetArea.trim() || city.trim()).toLowerCase();
                      const matchedLoc = INDIA_LOCATIONS.find(
                        (loc) =>
                          (areaNeedle &&
                            (loc.area.toLowerCase().includes(areaNeedle) ||
                              areaNeedle.includes(loc.area.toLowerCase()))) ||
                          (city.trim() && loc.city.toLowerCase().includes(city.trim().toLowerCase()))
                      );
                      const matchedPune = PUNE_AREAS.find(
                        (a) => areaNeedle && a.name.toLowerCase().includes(areaNeedle)
                      );
                      const mapLat =
                        customCoords?.lat ?? matchedLoc?.lat ?? matchedPune?.lat ?? INDIA_CENTER.lat;
                      const mapLng =
                        customCoords?.lng ?? matchedLoc?.lng ?? matchedPune?.lng ?? INDIA_CENTER.lng;
                      return (
                        <PropertyLocationMap
                          lat={mapLat}
                          lng={mapLng}
                          title={title.trim() || 'Your Property'}
                          address={[streetArea, city, stateName].filter(Boolean).join(', ')}
                          interactivePin
                          onPinChange={(coords) => {
                            setCustomCoords(coords);
                            setGpsStatusMsg(
                              `Exact Google Map pin saved (${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)})`
                            );
                          }}
                          mapsQuotaExceeded={mapsQuotaExceeded}
                          heightClassName="h-56 sm:h-64"
                          zoom={customCoords || matchedLoc || matchedPune ? 15 : 5}
                        />
                      );
                    })()}
                  </div>
                </div>
              </div>
            )}

            {/* STEP 4: Property Information (Floors, Rooms, Front Desk Phone) */}
            {step === 'propertyInfo' && (
              <div className="space-y-5">
                <div className="space-y-1.5">
                  <h2 className="font-display text-xl sm:text-2xl font-bold text-[#1E293B] dark:text-slate-100">
                    Property Information
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
                    Please add all rooms so that we can send the appropriate number of guests to your property
                  </p>
                </div>

                <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2.5 flex items-center gap-2.5 text-xs sm:text-sm font-medium text-emerald-800 dark:text-emerald-300">
                  <Sparkles className="w-4 h-4 shrink-0" />
                  <span>More Rooms = More Bookings!</span>
                </div>

                <div className="space-y-4">
                  <h3 className="text-sm sm:text-base font-bold text-[#1E293B] dark:text-slate-100">
                    How many Floors &amp; Rooms do you have?
                  </h3>

                  <div className="flex items-center justify-between gap-4">
                    <span className="text-sm font-medium text-[#1E293B] dark:text-slate-200">
                      Number of floors
                    </span>
                    <div className="inline-flex items-center rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                      <button
                        type="button"
                        onClick={() => setFloorCount((f) => Math.max(1, f - 1))}
                        aria-label="Decrease floors"
                        className="px-3 py-2 text-slate-600 dark:text-slate-300 hover:text-[#00897B]"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <span className="w-9 text-center font-mono tabular-nums text-sm font-semibold text-[#1E293B] dark:text-slate-100">
                        {floorCount}
                      </span>
                      <button
                        type="button"
                        onClick={() => setFloorCount((f) => Math.min(50, f + 1))}
                        aria-label="Increase floors"
                        className="px-3 py-2 text-slate-600 dark:text-slate-300 hover:text-[#00897B]"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-medium text-[#1E293B] dark:text-slate-200">
                        Number of rooms
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        This cannot be changed later
                      </p>
                    </div>
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      value={roomCount}
                      onChange={(e) => setRoomCount(sanitizeNumericInput(e.target.value, 3))}
                      placeholder="1"
                      className="w-28 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-center font-mono tabular-nums text-sm font-semibold text-[#1E293B] dark:text-slate-100 focus:border-[#00897B] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-2.5 pt-1">
                  <h3 className="text-sm sm:text-base font-bold text-[#1E293B] dark:text-slate-100">
                    Enter front desk phone number
                  </h3>
                  <button
                    type="button"
                    onClick={() => setUseLandline((v) => !v)}
                    className="text-xs font-semibold text-[#00897B] dark:text-teal-400 hover:underline"
                  >
                    {useLandline ? 'Add mobile number instead' : 'Add landline number instead'}
                  </button>

                  <div className="relative pt-2">
                    <label className="absolute left-3 top-0 z-10 bg-white dark:bg-slate-900 px-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-400">
                      Front Desk Phone Number
                    </label>
                    <div className="flex items-center rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 overflow-hidden focus-within:border-[#00897B]">
                      <span className="px-3.5 py-2.5 text-sm font-medium text-[#1E293B] dark:text-slate-200 border-r border-slate-200 dark:border-slate-800 shrink-0">
                        {useLandline ? 'STD' : '+91'}
                      </span>
                      <input
                        type="tel"
                        required
                        maxLength={15}
                        placeholder={useLandline ? 'Enter landline number' : 'Enter mobile number'}
                        value={ownerPhone}
                        onChange={(e) => setOwnerPhone(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-sm font-mono text-[#1E293B] dark:text-slate-100 bg-transparent focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* STEP 5: Facilities in your property */}
            {step === 'facilities' && (
              <div className="space-y-5">
                <div className="space-y-1">
                  <h2 className="font-display text-xl sm:text-2xl font-bold text-[#1E293B] dark:text-slate-100">
                    Facilities in your property
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                    Let guests know what your property has to offer!
                  </p>
                </div>

                <div className="rounded-xl border border-emerald-200/80 dark:border-emerald-800/60 bg-emerald-50/90 dark:bg-emerald-950/40 px-4 py-3 flex items-center gap-3 text-xs sm:text-sm font-medium text-emerald-900 dark:text-emerald-200">
                  <Gauge className="w-5 h-5 text-[#00897B] dark:text-teal-400 shrink-0" />
                  <span>Select some guest favourites to boost your property listing!</span>
                </div>

                <div className="space-y-3">
                  <h3 className="text-sm sm:text-base font-bold text-[#1E293B] dark:text-slate-100">
                    Tap to choose facilities you have
                  </h3>
                  <div className="grid grid-cols-4 gap-2.5 sm:gap-4">
                    {GUEST_FAVOURITE_FACILITIES.map(({label, Icon}) => {
                      const active = amenities.includes(label);
                      return (
                        <button
                          key={label}
                          type="button"
                          onClick={() => toggleFacility(label)}
                          className="flex flex-col items-center gap-2 text-center group"
                        >
                          <div
                            className={`w-14 h-14 sm:w-16 sm:h-16 rounded-full flex items-center justify-center transition-all ${
                              active
                                ? 'bg-teal-50 dark:bg-teal-950/60 border-2 border-[#00897B] text-[#00897B] dark:text-teal-300 shadow-sm'
                                : 'bg-slate-100 dark:bg-slate-800 border border-transparent text-[#1E293B] dark:text-slate-200 group-hover:bg-slate-200/70 dark:group-hover:bg-slate-700'
                            }`}
                          >
                            <Icon className="w-6 h-6" />
                          </div>
                          <span
                            className={`text-xs leading-tight ${
                              active
                                ? 'font-semibold text-[#00897B] dark:text-teal-300'
                                : 'font-medium text-[#1E293B] dark:text-slate-300'
                            }`}
                          >
                            {label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-3">
                  <h3 className="text-sm sm:text-base font-bold text-[#1E293B] dark:text-slate-100">
                    Must have facilities
                  </h3>
                  <div className="flex flex-wrap gap-2.5">
                    {MUST_HAVE_FACILITIES.map(({label, Icon}) => {
                      const active = amenities.includes(label);
                      return (
                        <button
                          key={label}
                          type="button"
                          onClick={() => toggleFacility(label)}
                          className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-2 text-xs sm:text-sm font-medium transition-all ${
                            active
                              ? 'border-[#00897B] bg-[#00897B] text-white shadow-sm'
                              : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[#1E293B] dark:text-slate-200 hover:border-slate-400'
                          }`}
                        >
                          <Icon className="w-4 h-4 shrink-0" />
                          <span>{label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* STEP 6: Add Property Images */}
            {step === 'images' && (
              <div className="space-y-4">
                <div className="space-y-1">
                  <h2 className="font-display text-xl sm:text-2xl font-bold text-[#1E293B] dark:text-slate-100">
                    Add Property Images
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                    Upload 3 to 4 property images
                  </p>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center gap-3">
                    <div className="h-2 flex-1 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#00897B] transition-all duration-300"
                        style={{width: `${Math.min(100, Math.round((photoUrls.length / 3) * 100))}%`}}
                      />
                    </div>
                    <span className="text-xs font-semibold font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {Math.min(100, Math.round((photoUrls.length / 3) * 100))}%
                    </span>
                  </div>
                  <p className="text-sm font-medium text-[#1E293B] dark:text-slate-200">
                    {photoUrls.length} of 3–4 images uploaded (minimum 3 required)
                  </p>
                </div>

                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
                  We recommend uploading 1 facade/exterior, 1–2 room images, and 1 clean washroom image
                </p>

                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm sm:text-base font-bold text-[#1E293B] dark:text-slate-100">
                      {photoUrls.length} {photoUrls.length === 1 ? 'image' : 'images'} uploaded
                    </span>
                    <button
                      type="button"
                      onClick={() => setSamplesOpen(true)}
                      className="text-xs sm:text-sm font-semibold text-[#00897B] dark:text-teal-400 hover:underline"
                    >
                      View Samples
                    </button>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                    Uploaded images can be deleted later through NearRoom app
                  </p>
                </div>

                {/* Upload Grid & Thumbnails */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-1">
                  {photoUrls.map((url, idx) => (
                    <div
                      key={`${idx}-${url.slice(0, 24)}`}
                      className="relative aspect-square rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 group"
                    >
                      <img
                        src={url}
                        alt={`Property upload ${idx + 1}`}
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setPhotoUrls((prev) => prev.filter((_, itemIdx) => itemIdx !== idx))
                        }
                        aria-label={`Remove image ${idx + 1}`}
                        className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-slate-950/75 text-white flex items-center justify-center hover:bg-red-600 transition-colors"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                      <span className="absolute bottom-1.5 left-1.5 px-2 py-0.5 rounded bg-slate-950/65 text-[10px] font-medium text-white">
                        Photo {idx + 1}
                      </span>
                    </div>
                  ))}

                  {photoUrls.length < FIELD_LIMITS.MAX_PHOTOS && (
                    <label className="aspect-square rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-950/40 flex flex-col items-center justify-center gap-2.5 cursor-pointer hover:border-[#00897B] hover:bg-teal-50/30 dark:hover:bg-teal-950/20 transition-colors p-4 text-center">
                      <span className="w-7 h-7 rounded-md border border-slate-400 dark:border-slate-500 flex items-center justify-center text-slate-700 dark:text-slate-300">
                        <Plus className="w-4 h-4" />
                      </span>
                      <span className="text-xs sm:text-sm font-medium text-[#1E293B] dark:text-slate-200">
                        Upload Photos
                      </span>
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

                {/* Rent & Deposit Pricing during Final Photo Upload */}
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 p-4 space-y-3">
                  <div>
                    <h3 className="text-sm font-bold text-[#1E293B] dark:text-slate-100">
                      Set Rent &amp; Deposit Amount
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Enter the monthly room rent and refundable security deposit for this property
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Monthly Rent (₹)
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        required
                        value={monthlyRentInput}
                        onChange={(e) => setMonthlyRentInput(sanitizeNumericInput(e.target.value, 6))}
                        placeholder="e.g. 8500"
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono tabular-nums text-[#1E293B] dark:text-slate-100 focus:outline-2 focus:outline-[#00897B]"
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
                        value={depositInput}
                        onChange={(e) => setDepositInput(sanitizeNumericInput(e.target.value, 6))}
                        placeholder="e.g. 15000"
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono tabular-nums text-[#1E293B] dark:text-slate-100 focus:outline-2 focus:outline-[#00897B]"
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mr-1">
                      Quick Rent:
                    </span>
                    {[3500, 5000, 7000, 10000, 15000].map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => setMonthlyRentInput(String(amt))}
                        className={`px-2.5 py-1 rounded-lg border text-[11px] font-mono font-semibold transition-colors ${
                          monthlyRent === amt
                            ? 'border-[#00897B] bg-[#00897B] text-white'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[#1E293B] dark:text-slate-300 hover:border-[#00897B]'
                        }`}
                      >
                        ₹{amt.toLocaleString('en-IN')}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Tip Popover & Floating Tip Button */}
                {photoTipsOpen && (
                  <div className="rounded-xl border border-teal-200 dark:border-teal-800 bg-teal-50/80 dark:bg-teal-950/40 p-3.5 text-xs text-[#1E293B] dark:text-slate-200 flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <p className="font-semibold text-[#00897B] dark:text-teal-300">
                        Photo Tips for Higher Bookings
                      </p>
                      <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                        Click 3–4 bright daytime photos in landscape view: 1 exterior facade, 1–2 furnished bedrooms, and 1 clean washroom.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPhotoTipsOpen(false)}
                      className="text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 shrink-0"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}

                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    onClick={() => setPhotoTipsOpen((prev) => !prev)}
                    aria-label="Property photo tips"
                    className="w-11 h-11 rounded-full bg-[#00897B] text-white shadow-lg shadow-teal-900/20 hover:bg-[#00796B] flex items-center justify-center transition-transform active:scale-95"
                  >
                    <Lightbulb className="w-5 h-5" />
                  </button>
                </div>

                {/* View Samples Modal */}
                {samplesOpen && (
                  <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
                    <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
                      <div className="px-4 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                        <div>
                          <h3 className="text-sm font-bold text-[#1E293B] dark:text-slate-100">
                            NearRoom Sample Property Photos
                          </h3>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            Recommended shots: Facade, Reception, Room &amp; Washroom (3–4 photos)
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSamplesOpen(false)}
                          className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="p-4 grid grid-cols-2 gap-3 max-h-[60vh] overflow-y-auto">
                        {SAMPLE_GALLERY_PHOTOS.slice(0, 4).map((src, idx) => (
                          <div
                            key={`${idx}-${src}`}
                            className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                          >
                            <img
                              src={src}
                              alt={SAMPLE_PHOTO_LABELS[idx] || `Sample ${idx + 1}`}
                              className="w-full h-24 object-cover"
                            />
                            <p className="px-2.5 py-1.5 text-[11px] font-medium text-[#1E293B] dark:text-slate-200">
                              {SAMPLE_PHOTO_LABELS[idx] || `Sample ${idx + 1}`}
                            </p>
                          </div>
                        ))}
                      </div>

                      <div className="px-4 py-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setPhotoUrls(SAMPLE_GALLERY_PHOTOS.slice(0, 4));
                            setSamplesOpen(false);
                            setPostFeedback('');
                          }}
                          className="px-3 py-2 rounded-xl border border-[#00897B] text-xs font-semibold text-[#00897B] dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/30"
                        >
                          Use 4 Sample Photos
                        </button>
                        <button
                          type="button"
                          onClick={() => setSamplesOpen(false)}
                          className="px-4 py-2 rounded-xl bg-[#00897B] text-white text-xs font-semibold hover:bg-[#00796B]"
                        >
                          Close
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* STEP 7: Put Room on Rent, Pricing & Video */}
            {step === 'mediaPricing' && (
              <form
                id="nearroom-publish-form"
                onSubmit={(e) => void handlePublishProperty(e)}
                className="space-y-4"
              >
                <div className="space-y-1">
                  <h2 className="font-display text-xl font-bold text-[#1E293B] dark:text-slate-100">
                    Put Room on Rent &amp; Pricing
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Choose whether to put your room on rent right now, set monthly rent &amp; deposit, and publish across India.
                  </p>
                </div>

                {/* Put Room on Rent Option */}
                <div className="rounded-xl border border-teal-900/15 dark:border-slate-700 bg-teal-50/40 dark:bg-slate-950/60 p-3.5 space-y-2.5">
                  <p className="text-xs font-bold text-[#1E293B] dark:text-slate-100">
                    Put Room on Rent
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setListingStatus('available')}
                      className={`text-left rounded-xl border p-3 transition-all ${
                        listingStatus === 'available'
                          ? 'border-[#00897B] bg-white dark:bg-slate-900 ring-1 ring-[#00897B] shadow-sm'
                          : 'border-slate-200 dark:border-slate-700 bg-white/70 dark:bg-slate-900/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#1E293B] dark:text-slate-100">
                          Put on Rent Now
                        </span>
                        {listingStatus === 'available' && (
                          <CheckCircle2 className="w-4 h-4 text-[#00897B] shrink-0" />
                        )}
                      </div>
                      <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                        Show live to renters across India for immediate booking
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setListingStatus('maintenance')}
                      className={`text-left rounded-xl border p-3 transition-all ${
                        listingStatus === 'maintenance'
                          ? 'border-[#00897B] bg-white dark:bg-slate-900 ring-1 ring-[#00897B] shadow-sm'
                          : 'border-slate-200 dark:border-slate-700 bg-white/70 dark:bg-slate-900/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#1E293B] dark:text-slate-100">
                          Save Only (Not on Rent Yet)
                        </span>
                        {listingStatus === 'maintenance' && (
                          <CheckCircle2 className="w-4 h-4 text-[#00897B] shrink-0" />
                        )}
                      </div>
                      <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                        Save property and turn on rent booking later
                      </p>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Room Type
                    </label>
                    <select
                      value={roomType}
                      onChange={(e) => setRoomType(e.target.value as RoomType)}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs sm:text-sm text-[#1E293B] dark:text-slate-100"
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
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs sm:text-sm text-[#1E293B] dark:text-slate-100"
                    >
                      <option value="Any">Any</option>
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-2.5">
                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Monthly Rent (₹)
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        required
                        value={monthlyRentInput}
                        onChange={(e) => setMonthlyRentInput(sanitizeNumericInput(e.target.value, 6))}
                        placeholder="e.g. 8500"
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-mono tabular-nums text-[#1E293B] dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Deposit (₹)
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        required
                        value={depositInput}
                        onChange={(e) => setDepositInput(sanitizeNumericInput(e.target.value, 6))}
                        placeholder="e.g. 15000"
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-mono tabular-nums text-[#1E293B] dark:text-slate-100"
                      />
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
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs sm:text-sm text-[#1E293B] dark:text-slate-100"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mr-1">
                      Quick Rent:
                    </span>
                    {[3500, 5000, 7000, 10000, 15000].map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => setMonthlyRentInput(String(amt))}
                        className={`px-2.5 py-1 rounded-lg border text-[11px] font-mono font-semibold transition-colors ${
                          monthlyRent === amt
                            ? 'border-[#00897B] bg-[#00897B] text-white'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[#1E293B] dark:text-slate-300 hover:border-[#00897B]'
                        }`}
                      >
                        ₹{amt.toLocaleString('en-IN')}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Extra Amenities (max {FIELD_LIMITS.MAX_AMENITIES} total)
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {ALL_AMENITIES.filter((am) => am !== '24x7 Water').map((am) => {
                      const active = amenities.includes(am);
                      return (
                        <button
                          key={am}
                          type="button"
                          onClick={() => toggleFacility(am)}
                          className={`px-2.5 py-1 text-xs rounded-lg border ${
                            active
                              ? 'border-[#00897B] bg-[#00897B] text-white font-medium'
                              : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {am}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#1E293B] dark:text-slate-200">
                      Property Photos Attached ({photoUrls.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => setStep('images')}
                      className="text-xs font-semibold text-[#00897B] dark:text-teal-400 hover:underline"
                    >
                      Edit Photos
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {photoUrls.map((url, idx) => (
                      <img
                        key={idx}
                        src={url}
                        alt={`Room preview ${idx + 1}`}
                        className="w-14 h-11 rounded-lg object-cover border border-slate-200 dark:border-slate-700"
                      />
                    ))}
                  </div>
                </div>

                <div className="space-y-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3.5">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Room Video Tour (Optional)
                  </label>
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                    <label className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-[#1E293B] dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0">
                      <Video className="w-3.5 h-3.5 text-[#00897B]" />
                      Upload Video (max 520 KB)
                      <input
                        type="file"
                        accept="video/mp4,video/webm,video/*"
                        onChange={(e) => void handleVideoUpload(e)}
                        className="hidden"
                      />
                    </label>
                    <input
                      type="url"
                      maxLength={750000}
                      placeholder="Or paste MP4/WebM video link (https://...)"
                      value={videoUrl.startsWith('data:') ? '' : videoUrl}
                      onChange={(e) => setVideoUrl(e.target.value)}
                      className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-[#1E293B] dark:text-slate-100"
                    />
                    {videoUrl && (
                      <button
                        type="button"
                        onClick={() => setVideoUrl('')}
                        className="inline-flex items-center gap-1 rounded-xl border border-red-200 dark:border-red-900 px-3 py-2 text-xs font-medium text-red-600 dark:text-red-400 shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Remove
                      </button>
                    )}
                  </div>
                  {videoUrl && (
                    <video
                      controls
                      playsInline
                      src={videoUrl}
                      className="w-full max-h-48 rounded-lg bg-black border border-slate-200 dark:border-slate-700"
                    />
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Room Details &amp; House Rules
                  </label>
                  <textarea
                    rows={3}
                    maxLength={FIELD_LIMITS.DESCRIPTION_MAX}
                    placeholder="Mention tiffin availability, gate timings, WiFi speed, or nearby transport..."
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-[#1E293B] dark:text-slate-100"
                  />
                </div>
              </form>
            )}

            {postFeedback && (
              <p className="text-xs font-medium text-[#00897B] dark:text-teal-400">{postFeedback}</p>
            )}
          </div>

          {/* Sticky Bottom Navigation Bar (matches screenshots) */}
          {step !== 'addressSearch' && (
            <div className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-5 py-3.5 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={handleStepBack}
                disabled={step === 'type'}
                className="py-2.5 px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold text-[#1E293B] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors"
              >
                Back
              </button>

              {step === 'mediaPricing' ? (
                <button
                  type="submit"
                  form="nearroom-publish-form"
                  disabled={posting}
                  className="py-2.5 px-4 rounded-xl bg-[#00897B] text-white text-sm font-semibold hover:bg-[#00796B] disabled:opacity-40 transition-colors"
                >
                  {posting
                    ? 'Publishing...'
                    : listingStatus === 'available'
                    ? 'Put Room on Rent'
                    : 'Save Listing'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleStepNext}
                  disabled={
                    (step === 'type' && !propertyCategory) ||
                    (step === 'atLocation' && !atPropertyNow) ||
                    (step === 'addressForm' && !canProceedAddress) ||
                    (step === 'propertyInfo' && !canProceedPropertyInfo) ||
                    (step === 'images' && photoUrls.length < 3)
                  }
                  className="py-2.5 px-4 rounded-xl bg-[#00897B] text-white text-sm font-semibold hover:bg-[#00796B] disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-400 transition-colors"
                >
                  {step === 'addressForm'
                    ? 'Confirm Address'
                    : step === 'propertyInfo'
                    ? 'Continue'
                    : 'Next'}
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: My Listings & Admin Verification */}
      {subTab === 'listings' && (
        <div className="rounded-xl border border-teal-900/10 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 shadow-sm p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-sm font-semibold text-[#1E293B] dark:text-slate-100">
              {isAdmin ? 'All Listings & Verification Queue' : 'Your Listed Properties'}
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              {myListings.length > 0 && !confirmDeleteAll && (
                <button
                  type="button"
                  onClick={() => {
                    setConfirmDeleteAll(true);
                    setConfirmDeleteRoomId(null);
                    setEditingPriceRoomId(null);
                    setPostFeedback('');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-400 text-xs font-semibold hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Remove All
                </button>
              )}

              {myListings.length > 0 && confirmDeleteAll && (
                <div className="inline-flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={deletingAll}
                    onClick={async () => {
                      setDeletingAll(true);
                      try {
                        await onDeleteAllRooms(myListings.map((r) => r.id));
                        setConfirmDeleteAll(false);
                        setPostFeedback('All listed properties removed.');
                      } finally {
                        setDeletingAll(false);
                      }
                    }}
                    className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700 disabled:opacity-50 transition-colors"
                  >
                    {deletingAll ? 'Removing...' : `Confirm Remove All (${myListings.length})`}
                  </button>
                  <button
                    type="button"
                    disabled={deletingAll}
                    onClick={() => setConfirmDeleteAll(false)}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    Cancel
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => setSubTab('post')}
                className="px-3 py-1.5 rounded-lg bg-[#00897B] text-white text-xs font-semibold hover:bg-[#00796B]"
              >
                + List New Property
              </button>
            </div>
          </div>

          {postFeedback && (
            <p className="text-xs font-medium text-[#00897B] dark:text-teal-400">{postFeedback}</p>
          )}

          {myListings.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              You have not posted any properties yet. Tap &ldquo;List Property&rdquo; to publish your first room.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {myListings.map((room) => {
                const isEditingPrice = editingPriceRoomId === room.id;
                const isConfirmingDelete = confirmDeleteRoomId === room.id;
                const isDeletingThis = deletingRoomId === room.id;
                return (
                  <div key={room.id} className="py-4 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={room.photoUrls[0]}
                          alt={room.title}
                          className="w-16 h-12 rounded-lg object-cover shrink-0 bg-slate-100"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 text-xs">
                            <span className="font-semibold text-[#1E293B] dark:text-slate-100 truncate">
                              {room.title}
                            </span>
                            {room.verified ? (
                              <span className="inline-flex items-center gap-1 text-[#00897B] dark:text-teal-400 font-medium shrink-0">
                                <ShieldCheck className="w-3.5 h-3.5" />
                                Verified
                              </span>
                            ) : (
                              <span className="text-[#EA580C] dark:text-orange-400 font-medium shrink-0">
                                Live on NearRoom
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
                            {room.area} · ₹{room.monthlyRent.toLocaleString('en-IN')}/mo · Dep ₹
                            {room.deposit.toLocaleString('en-IN')}
                            {room.videoUrl ? ' · Video Tour' : ''}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <select
                          value={room.status}
                          onChange={(e) =>
                            void onUpdateRoomStatus(room.id, e.target.value as RoomStatus)
                          }
                          aria-label="Room availability status"
                          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-100"
                        >
                          <option value="available">Available</option>
                          <option value="booked">Booked</option>
                          <option value="maintenance">Maintenance</option>
                        </select>

                        <button
                          type="button"
                          onClick={() => {
                            if (isEditingPrice) {
                              setEditingPriceRoomId(null);
                            } else {
                              setEditingPriceRoomId(room.id);
                              setConfirmDeleteRoomId(null);
                              setDraftRent(String(room.monthlyRent));
                              setDraftDeposit(String(room.deposit));
                              setPostFeedback('');
                            }
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#00897B] px-2.5 py-1.5 text-xs font-semibold text-[#00897B] dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/30 transition-colors"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          {isEditingPrice ? 'Close' : 'Edit Price'}
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setEditingPriceRoomId(null);
                            setConfirmDeleteRoomId(null);
                            setEditingFullRoom(room);
                            setPostFeedback('');
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs font-semibold text-[#1E293B] dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                        >
                          <Pencil className="w-3.5 h-3.5 text-[#00897B]" />
                          Edit Property
                        </button>

                        {isConfirmingDelete ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isDeletingThis}
                              onClick={async () => {
                                setDeletingRoomId(room.id);
                                try {
                                  await onDeleteRoom(room.id);
                                  setConfirmDeleteRoomId(null);
                                  setPostFeedback('Property listing removed.');
                                } finally {
                                  setDeletingRoomId(null);
                                }
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700 disabled:opacity-50 transition-colors"
                            >
                              {isDeletingThis ? 'Removing...' : 'Confirm Remove'}
                            </button>
                            <button
                              type="button"
                              disabled={isDeletingThis}
                              onClick={() => setConfirmDeleteRoomId(null)}
                              className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeleteRoomId(room.id);
                              setConfirmDeleteAll(false);
                              setEditingPriceRoomId(null);
                              setPostFeedback('');
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 dark:border-red-900/60 px-2.5 py-1.5 text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Remove
                          </button>
                        )}

                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => void onAdminVerifyRoom(room.id, !room.verified)}
                            className={`px-3 py-1.5 text-xs font-medium rounded-lg border ${
                              room.verified
                                ? 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                                : 'border-[#00897B] bg-[#00897B] text-white'
                            }`}
                          >
                            {room.verified ? 'Revoke Badge' : 'Approve Verified Badge'}
                          </button>
                        )}
                      </div>
                    </div>

                    {isEditingPrice && (
                      <form
                        onSubmit={async (e) => {
                          e.preventDefault();
                          const nextRent = Number(draftRent);
                          const nextDeposit = Number(draftDeposit || 0);
                          if (Number.isNaN(nextRent) || nextRent < 1000 || nextRent > 200000) {
                            setPostFeedback('Monthly rent must be between ₹1,000 and ₹2,00,000.');
                            return;
                          }
                          if (Number.isNaN(nextDeposit) || nextDeposit < 0 || nextDeposit > 500000) {
                            setPostFeedback('Deposit must be between ₹0 and ₹5,00,000.');
                            return;
                          }
                          setSavingPrice(true);
                          try {
                            await onUpdateRoomPrice(room.id, nextRent, nextDeposit);
                            setEditingPriceRoomId(null);
                            setPostFeedback(
                              `Price updated to ₹${Math.round(nextRent).toLocaleString('en-IN')}/mo!`
                            );
                          } finally {
                            setSavingPrice(false);
                          }
                        }}
                        className="rounded-xl border border-teal-200 dark:border-teal-800/70 bg-teal-50/50 dark:bg-slate-950/70 p-3 grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end"
                      >
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                            Monthly Rent (₹)
                          </label>
                          <input
                            type="text"
                            inputMode="numeric"
                            pattern="[0-9]*"
                            required
                            value={draftRent}
                            onChange={(e) => setDraftRent(sanitizeNumericInput(e.target.value, 6))}
                            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-mono tabular-nums text-[#1E293B] dark:text-slate-100 focus:border-[#00897B] focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                            Deposit (₹)
                          </label>
                          <input
                            type="text"
                            inputMode="numeric"
                            pattern="[0-9]*"
                            required
                            value={draftDeposit}
                            onChange={(e) => setDraftDeposit(sanitizeNumericInput(e.target.value, 6))}
                            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-mono tabular-nums text-[#1E293B] dark:text-slate-100 focus:border-[#00897B] focus:outline-none"
                          />
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="submit"
                            disabled={savingPrice}
                            className="flex-1 py-1.5 px-3 rounded-lg bg-[#00897B] text-white text-xs font-semibold hover:bg-[#00796B] disabled:opacity-50"
                          >
                            {savingPrice ? 'Saving...' : 'Save Price'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingPriceRoomId(null)}
                            className="py-1.5 px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300"
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: Owner Maintenance Queue */}
      {subTab === 'maintenance' && (
        <div className="rounded-xl border border-teal-900/10 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 shadow-sm p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-sm font-semibold text-[#1E293B] dark:text-slate-100 flex items-center gap-2">
              <Wrench className="w-4 h-4 text-[#00897B] dark:text-teal-400" />
              Resident Maintenance Queue
            </h3>
            <button
              type="button"
              onClick={() => setSubTab('post')}
              className="px-3 py-1.5 rounded-lg bg-[#00897B] text-white text-xs font-semibold hover:bg-[#00796B]"
            >
              + List Property
            </button>
          </div>

          {ownerMaintenance.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              No maintenance tickets assigned to your properties.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {ownerMaintenance.map((req) => (
                <div key={req.id} className="py-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[#1E293B] dark:text-slate-100">
                      {req.roomTitle} · {req.category} ({req.priority})
                    </span>
                    <span className="text-slate-500">Resident: {req.tenantName}</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300">{req.description}</p>
                  {req.status !== 'resolved' ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        placeholder="Add technician or resolution note..."
                        value={noteDrafts[req.id] ?? req.ownerNote}
                        onChange={(e) =>
                          setNoteDrafts((prev) => ({...prev, [req.id]: e.target.value}))
                        }
                        className="flex-1 min-w-[200px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          void onUpdateMaintenance(
                            req.id,
                            'in_progress',
                            noteDrafts[req.id] ?? req.ownerNote
                          )
                        }
                        className="px-3 py-1.5 text-xs font-medium rounded-lg border border-amber-500 text-amber-700 dark:text-amber-300"
                      >
                        Mark In Progress
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void onUpdateMaintenance(
                            req.id,
                            'resolved',
                            noteDrafts[req.id] ?? (req.ownerNote || 'Resolved by property team.')
                          )
                        }
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#00897B] text-white"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Resolve
                      </button>
                    </div>
                  ) : (
                    <p className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">
                      Resolved — {req.ownerNote}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: Performance Analytics & Ledger */}
      {subTab === 'analytics' && (
        <div className="space-y-6">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-sm font-semibold text-[#1E293B] dark:text-slate-100">
              Analytics &amp; Ledger
            </h3>
            <button
              type="button"
              onClick={() => setSubTab('post')}
              className="px-3 py-1.5 rounded-lg bg-[#00897B] text-white text-xs font-semibold hover:bg-[#00796B]"
            >
              + List Property
            </button>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              {
                label: 'Verified Rent Collected',
                value: `₹${analytics.totalCollected.toLocaleString('en-IN')}`,
                sub: `${payments.length} transactions`,
              },
              {
                label: 'Portfolio Occupancy',
                value: `${analytics.occupancyRate}%`,
                sub: `${bookings.length} active/past leases`,
              },
              {
                label: 'Avg Monthly Rent',
                value: `₹${analytics.avgRent.toLocaleString('en-IN')}`,
                sub: `${analytics.totalUnits} listed units`,
              },
              {
                label: 'Open Maintenance',
                value: `${analytics.openTickets}`,
                sub: 'Active service tickets',
              },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className="rounded-xl border border-teal-900/10 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 shadow-sm p-4"
              >
                <p className="text-xs text-slate-500 dark:text-slate-400">{kpi.label}</p>
                <p className="mt-1 font-mono tabular-nums text-2xl font-bold text-[#1E293B] dark:text-slate-100">
                  {kpi.value}
                </p>
                <p className="mt-1 text-[11px] text-slate-400">{kpi.sub}</p>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-teal-900/10 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 shadow-sm p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#1E293B] dark:text-slate-100 flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-[#00897B] dark:text-teal-400" />
                Monthly Potential Yield by Area
              </h3>
              <span className="text-xs text-slate-400 font-mono tabular-nums">INR / month</span>
            </div>

            <div className="space-y-3">
              {analytics.areaBreakdown.map((item) => {
                const widthPct = Math.round((item.revenue / analytics.maxAreaRev) * 100);
                return (
                  <div key={item.area} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-800 dark:text-slate-200">
                        {item.area} ({item.count} {item.count === 1 ? 'unit' : 'units'})
                      </span>
                      <span className="font-mono tabular-nums font-semibold text-[#1E293B] dark:text-slate-100">
                        ₹{item.revenue.toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#00897B]"
                        style={{width: `${widthPct}%`}}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {editingFullRoom && (
        <EditRoomModal
          key={editingFullRoom.id}
          room={editingFullRoom}
          mapsQuotaExceeded={mapsQuotaExceeded}
          onClose={() => setEditingFullRoom(null)}
          onSave={async (roomId, updates) => {
            await onUpdateRoom(roomId, updates);
            setPostFeedback(`"${updates.title}" updated successfully!`);
          }}
        />
      )}
    </div>
  );
};
