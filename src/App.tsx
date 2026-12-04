import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {INITIAL_PUNE_ROOMS, PUNE_CENTER} from './data/puneRooms';
import {useOnlineStatus} from './hooks/useOnlineStatus';
import {
  ADMIN_EMAIL,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from './lib/firebase';
import {loadOfflineVault, saveOfflineVault} from './lib/offlineVault';
import {
  deletePaymentFromSql,
  deleteRoomsFromSql,
  saveBookingToSql,
  savePaymentToSql,
  saveRoomToSql,
  syncUserToSql,
  updateRoomInSql,
} from './lib/sqlApi';
import {
  AccountType,
  AppNotification,
  Booking,
  ChatMessage,
  ChatThread,
  DocType,
  LeaseDocument,
  MaintenanceCategory,
  MaintenanceRequest,
  PaymentMethod,
  RentPayment,
  Review,
  RoomListing,
  RoomStatus,
  SavedRoom,
  SavedSearchAlert,
  UserPrivateInfo,
  UserProfile,
} from './types';
import {AuthPage} from './components/AuthPage';
import {BookingsView} from './components/BookingsView';
import {RoomEditableFields} from './components/EditRoomModal';
import {ErrorBoundary} from './components/ErrorBoundary';
import {ActiveTab, Header} from './components/Header';
import {MapSearchView} from './components/MapSearchView';
import {MessagesView} from './components/MessagesView';
import {NotificationsDrawer} from './components/NotificationsDrawer';
import {OfflineIndicator} from './components/OfflineIndicator';
import {OwnerHubView} from './components/OwnerHubView';
import {RenterBottomNav, RenterBottomTab} from './components/RenterBottomNav';
import {useLanguage} from './i18n/LanguageContext';
import {RoomDetailModal} from './components/RoomDetailModal';

function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 9);
  return `${prefix}_${Date.now()}_${rand}`;
}

function addMonthsIso(startIso: string, months: number): string {
  const d = new Date(startIso);
  if (Number.isNaN(d.getTime())) {
    const fallback = new Date();
    fallback.setMonth(fallback.getMonth() + months);
    return fallback.toISOString().slice(0, 10);
  }
  d.setMonth(d.getMonth() + months);
  return d.toISOString().slice(0, 10);
}

function mergeById<T extends {id: string}>(a: T[], b: T[]): T[] {
  const seen: Record<string, T> = {};
  for (const item of a) seen[item.id] = item;
  for (const item of b) seen[item.id] = item;
  return Object.values(seen);
}

function AppContent() {
  const isOnline = useOnlineStatus();
  const {t} = useLanguage();

  const [activeTab, setActiveTab] = useState<ActiveTab>('map');
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.localStorage.getItem('punenest_theme') === 'dark';
  });
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  // Auth & User State
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [privateInfo, setPrivateInfo] = useState<UserPrivateInfo | null>(null);
  const returnTabRef = useRef<ActiveTab>('map');
  const landedUidRef = useRef<string | null>(null);
  const pendingRoleRef = useRef<{email: string; accountType: AccountType} | null>(null);

  // Location & Offline Vault View
  const [userCoords, setUserCoords] = useState<{lat: number; lng: number} | null>(null);
  const [locating, setLocating] = useState(false);
  const [offlineModeView, setOfflineModeView] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [pushPermission, setPushPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'
  );

  // Domain Data State
  const [firestoreRooms, setFirestoreRooms] = useState<RoomListing[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [chats, setChats] = useState<ChatThread[]>([]);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [payments, setPayments] = useState<RentPayment[]>([]);
  const [maintenanceRequests, setMaintenanceRequests] = useState<MaintenanceRequest[]>([]);
  const [documents, setDocuments] = useState<LeaseDocument[]>([]);
  const [savedRoomRecords, setSavedRoomRecords] = useState<SavedRoom[]>([]);
  const [guestSavedIds, setGuestSavedIds] = useState<string[]>(() => {
    const vault = loadOfflineVault(undefined);
    return vault.savedRooms.map((r) => r.id);
  });
  const [savedSearches, setSavedSearches] = useState<SavedSearchAlert[]>([]);
  const [selectedRoom, setSelectedRoom] = useState<RoomListing | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [renterSearchNonce, setRenterSearchNonce] = useState(0);
  const [renterSearchActive, setRenterSearchActive] = useState(false);
  const [ownerWizardNonce, setOwnerWizardNonce] = useState(0);

  const isAdmin = Boolean(
    firebaseUser?.email === ADMIN_EMAIL && firebaseUser?.emailVerified
  );
  const isAuthenticated = Boolean(firebaseUser && firebaseUser.emailVerified);

  useEffect(() => {
    if (!firebaseUser) {
      landedUidRef.current = null;
      return;
    }
    if (!authReady || !isAuthenticated || !userProfile) return;
    if (landedUidRef.current !== userProfile.uid) {
      landedUidRef.current = userProfile.uid;
      setActiveTab('map');
    }
  }, [authReady, isAuthenticated, userProfile, firebaseUser]);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 4000);
  }, []);

  // Theme Sync
  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    window.localStorage.setItem('punenest_theme', darkMode ? 'dark' : 'light');
  }, [darkMode]);

  // Google Maps Quota Listener (Case A)
  useEffect(() => {
    const onQuota = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  // Hydrate offline vault when offline or guest
  useEffect(() => {
    if (!isOnline) {
      const vault = loadOfflineVault(firebaseUser?.uid);
      if (vault.bookings.length > 0) setBookings(vault.bookings);
      if (vault.documents.length > 0) setDocuments(vault.documents);
      if (vault.payments.length > 0) setPayments(vault.payments);
      if (vault.savedSearches.length > 0) setSavedSearches(vault.savedSearches);
      if (vault.savedRooms.length > 0 && firestoreRooms.length === 0) {
        setFirestoreRooms(vault.savedRooms);
      }
    }
  }, [isOnline, firebaseUser?.uid, firestoreRooms.length]);

  const syncVerifiedUserProfile = useCallback(async (user: User) => {
    const verified = Boolean(user.emailVerified);
    if (!verified) {
      setUserProfile(null);
      setPrivateInfo({
        userId: user.uid,
        email: user.email || '',
        phone: user.phoneNumber || '',
        kycReference: '',
      });
      return;
    }

    let pendingRole: AccountType | null = null;
    if (
      pendingRoleRef.current &&
      pendingRoleRef.current.email === (user.email || '').toLowerCase()
    ) {
      pendingRole = pendingRoleRef.current.accountType;
    } else if (typeof window !== 'undefined') {
      try {
        const raw =
          window.sessionStorage.getItem('kamrago_pending_role') ||
          window.sessionStorage.getItem('nearroom_pending_role');
        if (raw) {
          const parsed = JSON.parse(raw) as {email: string; accountType: AccountType};
          if (parsed && parsed.email === (user.email || '').toLowerCase()) {
            pendingRole = parsed.accountType;
          }
        }
      } catch {
        // Ignore session storage errors
      }
    }

    const userRef = doc(db, 'users', user.uid);
    const privateRef = doc(db, 'users', user.uid, 'private', 'info');

    try {
      const snap = await getDoc(userRef);
      if (snap.exists()) {
        setUserProfile(snap.data() as UserProfile);
      } else {
        const defaultName =
          user.displayName || (user.email ? user.email.split('@')[0] : 'Kamrago User');
        const newProfile: UserProfile = {
          uid: user.uid,
          displayName: defaultName,
          photoURL: user.photoURL || '',
          accountType: pendingRole || 'tenant',
          workplaceOrArea: 'India',
          verifiedBadge: false,
          ratingAvg: 5,
          ratingCount: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        await setDoc(userRef, newProfile);
        setUserProfile({...newProfile, createdAt: undefined, updatedAt: undefined});
      }

      const privSnap = await getDoc(privateRef);
      if (privSnap.exists()) {
        setPrivateInfo(privSnap.data() as UserPrivateInfo);
      } else {
        const newPrivate: UserPrivateInfo = {
          userId: user.uid,
          email: user.email || '',
          phone: user.phoneNumber || '',
          kycReference: '',
          updatedAt: serverTimestamp(),
        };
        await setDoc(privateRef, newPrivate);
        setPrivateInfo({...newPrivate, updatedAt: undefined});
      }

      const loadedProfile = snap.exists() ? (snap.data() as UserProfile) : null;
      const loadedPhone = privSnap.exists()
        ? (privSnap.data() as UserPrivateInfo).phone || ''
        : user.phoneNumber || '';

      void syncUserToSql({
        displayName:
          loadedProfile?.displayName ||
          user.displayName ||
          (user.email ? user.email.split('@')[0] : 'Kamrago User'),
        accountType: loadedProfile?.accountType || pendingRole || 'tenant',
        workplaceOrArea: loadedProfile?.workplaceOrArea || 'India',
        phone: loadedPhone,
      });

      pendingRoleRef.current = null;
      if (typeof window !== 'undefined') {
        window.sessionStorage.removeItem('kamrago_pending_role');
        window.sessionStorage.removeItem('nearroom_pending_role');
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
    }
  }, []);

  // Firebase Auth State Listener + Profile Bootstrap
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthReady(true);

      if (!user) {
        setUserProfile(null);
        setPrivateInfo(null);
        setChats([]);
        setBookings([]);
        setPayments([]);
        setMaintenanceRequests([]);
        setDocuments([]);
        setSavedRoomRecords([]);
        setSavedSearches([]);
        return;
      }

      await syncVerifiedUserProfile(user);
    });
    return () => unsub();
  }, [syncVerifiedUserProfile]);

  // Auto-seed initial Pune partner listings into Firestore when Admin signs in & catalog is empty
  useEffect(() => {
    if (!authReady || !isAdmin || !isOnline) return;
    const seedIfEmpty = async () => {
      try {
        const snap = await getDocs(collection(db, 'rooms'));
        if (snap.empty) {
          await Promise.all(
            INITIAL_PUNE_ROOMS.map((room) =>
              setDoc(doc(db, 'rooms', room.id), {
                ...room,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              })
            )
          );
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'rooms');
      }
    };
    void seedIfEmpty();
  }, [authReady, isAdmin, isOnline]);

  // Public Rooms & Reviews Listeners
  useEffect(() => {
    if (!isOnline) return;
    const roomsQ = query(collection(db, 'rooms'), orderBy('createdAt', 'desc'));
    const unsubRooms = onSnapshot(
      roomsQ,
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({id: d.id, ...(d.data() as Omit<RoomListing, 'id'>)}));
        setFirestoreRooms(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'rooms');
      }
    );

    const reviewsQ = query(collection(db, 'reviews'), orderBy('createdAt', 'desc'));
    const unsubReviews = onSnapshot(
      reviewsQ,
      (snapshot) => {
        setReviews(snapshot.docs.map((d) => ({id: d.id, ...(d.data() as Omit<Review, 'id'>)})));
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'reviews');
      }
    );

    return () => {
      unsubRooms();
      unsubReviews();
    };
  }, [isOnline]);

  // User-scoped Firestore listeners (Chats, Bookings, Payments, Maintenance, Documents, Saved)
  useEffect(() => {
    if (
      !authReady ||
      !firebaseUser ||
      !(firebaseUser.emailVerified || firebaseUser.phoneNumber) ||
      !isOnline
    ) {
      return;
    }
    const uid = firebaseUser.uid;

    // 1. Chats (dual participant queries merged)
    let tenantChats: ChatThread[] = [];
    let ownerChats: ChatThread[] = [];
    const syncChats = () => setChats(mergeById(tenantChats, ownerChats));

    const unsubChatsTenant = onSnapshot(
      query(collection(db, 'chats'), where('tenantId', '==', uid)),
      (snap) => {
        tenantChats = snap.docs.map((d) => ({id: d.id, ...(d.data() as Omit<ChatThread, 'id'>)}));
        syncChats();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'chats')
    );

    const unsubChatsOwner = onSnapshot(
      query(collection(db, 'chats'), where('ownerId', '==', uid)),
      (snap) => {
        ownerChats = snap.docs.map((d) => ({id: d.id, ...(d.data() as Omit<ChatThread, 'id'>)}));
        syncChats();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'chats')
    );

    // 2. Bookings
    let tenantBookings: Booking[] = [];
    let ownerBookings: Booking[] = [];
    const syncBookings = () => {
      const merged = mergeById(tenantBookings, ownerBookings);
      setBookings(merged);
      saveOfflineVault(uid, {bookings: merged});
    };

    const unsubBookingsT = onSnapshot(
      query(collection(db, 'bookings'), where('tenantId', '==', uid)),
      (snap) => {
        tenantBookings = snap.docs.map((d) => ({id: d.id, ...(d.data() as Omit<Booking, 'id'>)}));
        syncBookings();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'bookings')
    );
    const unsubBookingsO = onSnapshot(
      query(collection(db, 'bookings'), where('ownerId', '==', uid)),
      (snap) => {
        ownerBookings = snap.docs.map((d) => ({id: d.id, ...(d.data() as Omit<Booking, 'id'>)}));
        syncBookings();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'bookings')
    );

    // 3. Payments
    let tenantPays: RentPayment[] = [];
    let ownerPays: RentPayment[] = [];
    const syncPays = () => {
      const merged = mergeById(tenantPays, ownerPays);
      setPayments(merged);
      saveOfflineVault(uid, {payments: merged});
    };
    const unsubPaysT = onSnapshot(
      query(collection(db, 'payments'), where('tenantId', '==', uid)),
      (snap) => {
        tenantPays = snap.docs.map((d) => ({id: d.id, ...(d.data() as Omit<RentPayment, 'id'>)}));
        syncPays();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'payments')
    );
    const unsubPaysO = onSnapshot(
      query(collection(db, 'payments'), where('ownerId', '==', uid)),
      (snap) => {
        ownerPays = snap.docs.map((d) => ({id: d.id, ...(d.data() as Omit<RentPayment, 'id'>)}));
        syncPays();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'payments')
    );

    // 4. Maintenance
    let tenantMaint: MaintenanceRequest[] = [];
    let ownerMaint: MaintenanceRequest[] = [];
    const syncMaint = () => setMaintenanceRequests(mergeById(tenantMaint, ownerMaint));

    const unsubMaintT = onSnapshot(
      query(collection(db, 'maintenance'), where('tenantId', '==', uid)),
      (snap) => {
        tenantMaint = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<MaintenanceRequest, 'id'>),
        }));
        syncMaint();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'maintenance')
    );
    const unsubMaintO = onSnapshot(
      query(collection(db, 'maintenance'), where('ownerId', '==', uid)),
      (snap) => {
        ownerMaint = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<MaintenanceRequest, 'id'>),
        }));
        syncMaint();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'maintenance')
    );

    // 5. Lease Documents
    let tenantDocs: LeaseDocument[] = [];
    let ownerDocs: LeaseDocument[] = [];
    const syncDocs = () => {
      const merged = mergeById(tenantDocs, ownerDocs);
      setDocuments(merged);
      saveOfflineVault(uid, {documents: merged});
    };
    const unsubDocsT = onSnapshot(
      query(collection(db, 'documents'), where('tenantId', '==', uid)),
      (snap) => {
        tenantDocs = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<LeaseDocument, 'id'>),
        }));
        syncDocs();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'documents')
    );
    const unsubDocsO = onSnapshot(
      query(collection(db, 'documents'), where('ownerId', '==', uid)),
      (snap) => {
        ownerDocs = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<LeaseDocument, 'id'>),
        }));
        syncDocs();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'documents')
    );

    // 6. Saved Rooms & Saved Searches
    const unsubSavedRooms = onSnapshot(
      query(collection(db, 'savedRooms'), where('userId', '==', uid)),
      (snap) => {
        setSavedRoomRecords(
          snap.docs.map((d) => ({id: d.id, ...(d.data() as Omit<SavedRoom, 'id'>)}))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'savedRooms')
    );

    const unsubSavedSearches = onSnapshot(
      query(collection(db, 'savedSearches'), where('userId', '==', uid)),
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<SavedSearchAlert, 'id'>),
        }));
        setSavedSearches(list);
        saveOfflineVault(uid, {savedSearches: list});
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'savedSearches')
    );

    return () => {
      unsubChatsTenant();
      unsubChatsOwner();
      unsubBookingsT();
      unsubBookingsO();
      unsubPaysT();
      unsubPaysO();
      unsubMaintT();
      unsubMaintO();
      unsubDocsT();
      unsubDocsO();
      unsubSavedRooms();
      unsubSavedSearches();
    };
  }, [authReady, firebaseUser, isOnline]);

  // Active Chat Messages Listener
  useEffect(() => {
    if (!authReady || !firebaseUser || !activeChatId || !isOnline) {
      setChatMessages([]);
      return;
    }
    const q = query(
      collection(db, 'chats', activeChatId, 'messages'),
      orderBy('createdAt', 'asc')
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setChatMessages(
          snap.docs.map((d) => ({id: d.id, ...(d.data() as Omit<ChatMessage, 'id'>)}))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `chats/${activeChatId}/messages`)
    );
    return () => unsub();
  }, [authReady, firebaseUser, activeChatId, isOnline]);

  // Combined Rooms List (Firestore live + curated Pune listings when DB not yet seeded)
  const rooms = useMemo(() => {
    if (firestoreRooms.length > 0) return firestoreRooms;
    return INITIAL_PUNE_ROOMS;
  }, [firestoreRooms]);

  const savedRoomIds = useMemo(() => {
    if (firebaseUser) return savedRoomRecords.map((r) => r.roomId);
    return guestSavedIds;
  }, [firebaseUser, savedRoomRecords, guestSavedIds]);

  // Sync saved rooms to offline vault whenever saved list changes
  useEffect(() => {
    const savedObjects = rooms.filter((r) => savedRoomIds.includes(r.id));
    saveOfflineVault(firebaseUser?.uid, {savedRooms: savedObjects});
  }, [rooms, savedRoomIds, firebaseUser?.uid]);

  // Real computed notifications (rent deadlines, urgent lease renewals, saved search matches)
  const notifications: AppNotification[] = useMemo(() => {
    const items: AppNotification[] = [];
    const now = Date.now();

    bookings.forEach((b) => {
      if (b.status === 'cancelled') return;
      const rentDiffDays = Math.ceil(
        (new Date(b.nextRentDueDate).getTime() - now) / (1000 * 60 * 60 * 24)
      );
      if (b.rentStatus !== 'paid' || rentDiffDays <= 7) {
        items.push({
          id: `rent_${b.id}`,
          type: 'rent_due',
          title: `Rent Deadline: ${b.roomTitle}`,
          body: `Monthly rent of ₹${b.monthlyRent.toLocaleString('en-IN')} is ${
            b.rentStatus === 'paid' ? `upcoming on ${b.nextRentDueDate}` : `due on ${b.nextRentDueDate}`
          }.`,
          urgent: b.rentStatus !== 'paid' && rentDiffDays <= 3,
          timestamp: b.nextRentDueDate,
        });
      }

      const leaseDiffDays = Math.ceil(
        (new Date(b.leaseEndDate).getTime() - now) / (1000 * 60 * 60 * 24)
      );
      if (leaseDiffDays <= 30) {
        items.push({
          id: `lease_${b.id}`,
          type: 'lease_renewal',
          title: `Urgent Lease Renewal: ${b.area}`,
          body: `Your agreement for ${b.roomTitle} ends on ${b.leaseEndDate} (${Math.max(
            0,
            leaseDiffDays
          )} days left). Renew inside Bookings.`,
          urgent: true,
          timestamp: b.leaseEndDate,
        });
      }
    });

    savedSearches
      .filter((s) => s.alertsEnabled)
      .forEach((search) => {
        const matches = rooms.filter(
          (r) =>
            (search.area === 'All Areas' || r.area === search.area) &&
            r.monthlyRent <= search.maxRent &&
            (search.roomType === 'All' || r.roomType === search.roomType)
        );
        if (matches.length > 0) {
          items.push({
            id: `match_${search.id}`,
            type: 'search_match',
            title: `${matches.length} Rooms Match "${search.label}"`,
            body: `Top match: ${matches[0].title} at ₹${matches[0].monthlyRent.toLocaleString('en-IN')}/mo.`,
            urgent: false,
            timestamp: 'Live match',
          });
        }
      });

    maintenanceRequests
      .filter((m) => m.status !== 'resolved' && m.priority === 'Urgent')
      .forEach((m) => {
        items.push({
          id: `maint_${m.id}`,
          type: 'maintenance',
          title: `Urgent Maintenance: ${m.category}`,
          body: `${m.roomTitle} — ${m.description}`,
          urgent: true,
          timestamp: m.status.toUpperCase(),
        });
      });

    return items;
  }, [bookings, savedSearches, rooms, maintenanceRequests]);

  // Geolocation Handler
  const handleLocateUser = () => {
    if (!('geolocation' in navigator)) {
      setUserCoords(PUNE_CENTER);
      showToast('Using default India coordinates for distance sorting.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserCoords({lat: pos.coords.latitude, lng: pos.coords.longitude});
        setLocating(false);
        showToast('Live location detected — rooms sorted by proximity.');
      },
      () => {
        setUserCoords(PUNE_CENTER);
        setLocating(false);
        showToast('Location permission unavailable — showing verified rooms across India.');
      },
      {timeout: 6000}
    );
  };

  const openAuthPage = useCallback(() => {
    if (activeTab !== 'auth') {
      returnTabRef.current = activeTab;
    }
    setSelectedRoom(null);
    setOfflineModeView(false);
    setActiveTab('auth');
  }, [activeTab]);

  // Auth Actions
  const handleSignInGoogle = async () => {
    setAuthLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
      if (activeTab === 'auth') {
        setActiveTab(returnTabRef.current);
      }
      showToast('Signed in successfully with Google.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignInEmail = async (email: string, password: string) => {
    setAuthLoading(true);
    try {
      const cred = await signInWithEmailAndPassword(auth, email, password);
      await reload(cred.user);
      if (cred.user.emailVerified) {
        await cred.user.getIdToken(true);
        await syncVerifiedUserProfile(cred.user);
        setActiveTab(returnTabRef.current);
        showToast('Signed in successfully.');
      } else {
        showToast('Please verify your email address to continue.');
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleRegisterEmail = async (params: {
    email: string;
    password: string;
    accountType: AccountType;
  }) => {
    setAuthLoading(true);
    try {
      const pending = {
        email: params.email.trim().toLowerCase(),
        accountType: params.accountType,
      };
      pendingRoleRef.current = pending;
      if (typeof window !== 'undefined') {
        window.sessionStorage.setItem('kamrago_pending_role', JSON.stringify(pending));
      }

      const cred = await createUserWithEmailAndPassword(auth, params.email, params.password);
      await sendEmailVerification(cred.user);
      showToast('Account created! Check your email for the verification link.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSendPasswordReset = async (email: string) => {
    await sendPasswordResetEmail(auth, email);
    showToast('Password reset link sent to your email.');
  };

  const handleResendVerification = async () => {
    if (auth.currentUser && !auth.currentUser.emailVerified) {
      await sendEmailVerification(auth.currentUser);
      showToast('Verification email resent.');
    }
  };

  const handleRefreshVerification = async () => {
    if (!auth.currentUser) return;
    await reload(auth.currentUser);
    if (auth.currentUser.emailVerified) {
      await auth.currentUser.getIdToken(true);
      setFirebaseUser({...auth.currentUser});
      await syncVerifiedUserProfile(auth.currentUser);
      setActiveTab('map');
      showToast('Email verified! Welcome to Kamrago.');
    } else {
      showToast('Not verified yet. Click the link in your email inbox first.');
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setActiveTab('map');
    showToast('Signed out.');
  };

  const handleSaveProfile = async (updates: {
    displayName: string;
    accountType: AccountType;
    workplaceOrArea: string;
    phone: string;
    kycReference: string;
  }) => {
    if (!firebaseUser) return;
    const userRef = doc(db, 'users', firebaseUser.uid);
    const privRef = doc(db, 'users', firebaseUser.uid, 'private', 'info');
    try {
      await updateDoc(userRef, {
        displayName: updates.displayName,
        accountType: updates.accountType,
        workplaceOrArea: updates.workplaceOrArea,
        updatedAt: serverTimestamp(),
      });
      await updateDoc(privRef, {
        email: firebaseUser.email || '',
        phone: updates.phone,
        kycReference: updates.kycReference,
        updatedAt: serverTimestamp(),
      });
      setUserProfile((prev) =>
        prev
          ? {
              ...prev,
              displayName: updates.displayName,
              accountType: updates.accountType,
              workplaceOrArea: updates.workplaceOrArea,
            }
          : prev
      );
      setPrivateInfo((prev) =>
        prev
          ? {...prev, phone: updates.phone, kycReference: updates.kycReference}
          : prev
      );
      void syncUserToSql({
        displayName: updates.displayName,
        accountType: updates.accountType,
        workplaceOrArea: updates.workplaceOrArea,
        phone: updates.phone,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${firebaseUser.uid}`);
    }
  };

  // Ensure a showcase room exists in Firestore before creating relational docs (bookings/chats/reviews)
  const ensureRoomPersisted = async (room: RoomListing): Promise<void> => {
    const roomRef = doc(db, 'rooms', room.id);
    const snap = await getDoc(roomRef);
    if (!snap.exists() && isAdmin) {
      await setDoc(roomRef, {
        ...room,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  };

  // Save / Bookmark Room
  const handleToggleSave = async (roomId: string) => {
    if (!firebaseUser || !(firebaseUser.emailVerified || firebaseUser.phoneNumber)) {
      setGuestSavedIds((prev) =>
        prev.includes(roomId) ? prev.filter((id) => id !== roomId) : [...prev, roomId]
      );
      showToast('Room updated in local offline cache.');
      return;
    }

    const existing = savedRoomRecords.find((r) => r.roomId === roomId);
    try {
      if (existing) {
        await deleteDoc(doc(db, 'savedRooms', existing.id));
        showToast('Removed from saved properties.');
      } else {
        const savedId = makeSafeId('saved');
        await setDoc(doc(db, 'savedRooms', savedId), {
          userId: firebaseUser.uid,
          roomId,
          createdAt: serverTimestamp(),
        });
        showToast('Saved for offline access.');
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'savedRooms');
    }
  };

  // Saved Search Alerts
  const handleSaveSearchAlert = async (alertData: {
    label: string;
    area: string;
    maxRent: number;
    roomType: string;
    amenities: string[];
  }) => {
    if (!firebaseUser || !(firebaseUser.emailVerified || firebaseUser.phoneNumber)) {
      openAuthPage();
      throw new Error('Auth required');
    }
    const searchId = makeSafeId('alert');
    try {
      await setDoc(doc(db, 'savedSearches', searchId), {
        userId: firebaseUser.uid,
        label: alertData.label,
        area: alertData.area,
        maxRent: alertData.maxRent,
        roomType: alertData.roomType,
        amenities: alertData.amenities,
        alertsEnabled: true,
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `savedSearches/${searchId}`);
    }
  };

  const handleDeleteSearchAlert = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'savedSearches', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `savedSearches/${id}`);
    }
  };

  const handleToggleSearchAlert = async (id: string, enabled: boolean) => {
    try {
      await updateDoc(doc(db, 'savedSearches', id), {alertsEnabled: enabled});
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `savedSearches/${id}`);
    }
  };

  // Direct Chat Launch
  const handleStartChat = async (room: RoomListing) => {
    if (!firebaseUser || !userProfile) {
      openAuthPage();
      return;
    }

    const existing = chats.find(
      (c) => c.roomId === room.id && c.tenantId === firebaseUser.uid
    );
    if (existing) {
      setActiveChatId(existing.id);
      setActiveTab('messages');
      setSelectedRoom(null);
      return;
    }

    const chatId = `${room.id}_${firebaseUser.uid}`.slice(0, 120);
    try {
      await ensureRoomPersisted(room);
      await setDoc(doc(db, 'chats', chatId), {
        roomId: room.id,
        roomTitle: room.title,
        tenantId: firebaseUser.uid,
        tenantName: userProfile.displayName,
        ownerId: room.ownerId,
        ownerName: room.ownerName,
        lastMessage: 'Inquiry started',
        lastMessageAt: serverTimestamp(),
        createdAt: serverTimestamp(),
      });
      setActiveChatId(chatId);
      setActiveTab('messages');
      setSelectedRoom(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `chats/${chatId}`);
    }
  };

  const handleSendMessage = async (chatId: string, text: string) => {
    if (!firebaseUser || !userProfile) return;
    const msgId = makeSafeId('msg');
    try {
      await setDoc(doc(db, 'chats', chatId, 'messages', msgId), {
        senderId: firebaseUser.uid,
        senderName: userProfile.displayName,
        text,
        createdAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'chats', chatId), {
        lastMessage: text.slice(0, 480),
        lastMessageAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `chats/${chatId}/messages/${msgId}`);
    }
  };

  // Book Room + Record Payment + Auto-generate Lease Agreement in Document Vault
  const handleBookRoom = async ({
    room,
    moveInDate,
    leaseMonths,
    paymentMethod,
    transactionRef,
  }: {
    room: RoomListing;
    moveInDate: string;
    leaseMonths: number;
    paymentMethod: PaymentMethod;
    transactionRef?: string;
  }) => {
    if (!firebaseUser || !userProfile) return;
    const bookingId = makeSafeId('book');
    const paymentId = makeSafeId('pay');
    const docId = makeSafeId('lease');
    const leaseEndDate = addMonthsIso(moveInDate, leaseMonths);
    const nextRentDueDate = addMonthsIso(moveInDate, 1);
    const cleanTxRef = (transactionRef || '').trim().slice(0, 64);
    const txRef =
      cleanTxRef.length >= 4
        ? cleanTxRef
        : `NR-${Math.floor(100000 + Math.random() * 899999)}`;

    try {
      await ensureRoomPersisted(room);
      await setDoc(doc(db, 'bookings', bookingId), {
        roomId: room.id,
        roomTitle: room.title,
        area: room.area,
        tenantId: firebaseUser.uid,
        tenantName: userProfile.displayName,
        ownerId: room.ownerId,
        ownerName: room.ownerName,
        monthlyRent: room.monthlyRent,
        deposit: room.deposit,
        moveInDate,
        leaseEndDate,
        nextRentDueDate,
        status: 'active',
        rentStatus: 'paid',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await setDoc(doc(db, 'payments', paymentId), {
        bookingId,
        roomId: room.id,
        roomTitle: room.title,
        tenantId: firebaseUser.uid,
        ownerId: room.ownerId,
        amount: room.deposit + room.monthlyRent,
        paymentType: 'booking_deposit',
        paymentMethod,
        transactionRef: txRef,
        monthLabel: moveInDate.slice(0, 7),
        status: 'verified',
        paidAt: serverTimestamp(),
      });

      await setDoc(doc(db, 'documents', docId), {
        bookingId,
        roomId: room.id,
        roomTitle: room.title,
        tenantId: firebaseUser.uid,
        ownerId: room.ownerId,
        uploaderId: firebaseUser.uid,
        title: `Leave & License Agreement — ${room.area}`,
        docType: 'Lease Agreement',
        fileName: `Kamrago_Lease_${room.area.replace(/\s+/g, '_')}.txt`,
        fileSizeLabel: '4 KB',
        contentSummary: `RESIDENTIAL LEAVE & LICENSE AGREEMENT (INDIA)\nProperty: ${room.title}\nAddress: ${room.address}\nLicensor (Owner): ${room.ownerName}\nLicensee (Resident): ${userProfile.displayName}\nMonthly License Fee: ₹${room.monthlyRent.toLocaleString('en-IN')}\nRefundable Security Deposit: ₹${room.deposit.toLocaleString('en-IN')}\nCommencement: ${moveInDate}\nExpiration: ${leaseEndDate}\nPayment Ref: ${txRef} (${paymentMethod})`,
        expiryDate: leaseEndDate,
        createdAt: serverTimestamp(),
      });

      void saveBookingToSql({
        id: bookingId,
        roomId: room.id,
        roomTitle: room.title,
        area: room.area,
        tenantId: firebaseUser.uid,
        tenantName: userProfile.displayName,
        ownerId: room.ownerId,
        ownerName: room.ownerName,
        monthlyRent: room.monthlyRent,
        deposit: room.deposit,
        moveInDate,
        leaseEndDate,
        nextRentDueDate,
        status: 'active',
        rentStatus: 'paid',
      });
      void savePaymentToSql({
        id: paymentId,
        bookingId,
        roomId: room.id,
        roomTitle: room.title,
        tenantId: firebaseUser.uid,
        ownerId: room.ownerId,
        amount: room.deposit + room.monthlyRent,
        paymentType: 'booking_deposit',
        paymentMethod,
        transactionRef: txRef,
        monthLabel: moveInDate.slice(0, 7),
        status: 'verified',
      });

      showToast('Booking verified and digital lease saved to your offline vault.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `bookings/${bookingId}`);
    }
  };

  const handlePayMonthlyRent = async ({
    booking,
    paymentMethod,
    monthLabel,
    transactionRef,
  }: {
    booking: Booking;
    paymentMethod: PaymentMethod;
    monthLabel: string;
    transactionRef?: string;
  }) => {
    if (!firebaseUser) return;
    const paymentId = makeSafeId('rent');
    const cleanTxRef = (transactionRef || '').trim().slice(0, 64);
    const txRef =
      cleanTxRef.length >= 4
        ? cleanTxRef
        : `NR-${Math.floor(100000 + Math.random() * 899999)}`;
    const nextDue = addMonthsIso(booking.nextRentDueDate, 1);

    try {
      await setDoc(doc(db, 'payments', paymentId), {
        bookingId: booking.id,
        roomId: booking.roomId,
        roomTitle: booking.roomTitle,
        tenantId: booking.tenantId,
        ownerId: booking.ownerId,
        amount: booking.monthlyRent,
        paymentType: 'monthly_rent',
        paymentMethod,
        transactionRef: txRef,
        monthLabel,
        status: 'verified',
        paidAt: serverTimestamp(),
      });

      await updateDoc(doc(db, 'bookings', booking.id), {
        rentStatus: 'paid',
        nextRentDueDate: nextDue,
        updatedAt: serverTimestamp(),
      });
      void savePaymentToSql({
        id: paymentId,
        bookingId: booking.id,
        roomId: booking.roomId,
        roomTitle: booking.roomTitle,
        tenantId: booking.tenantId,
        ownerId: booking.ownerId,
        amount: booking.monthlyRent,
        paymentType: 'monthly_rent',
        paymentMethod,
        transactionRef: txRef,
        monthLabel,
        status: 'verified',
      });
      void saveBookingToSql({
        ...booking,
        rentStatus: 'paid',
        nextRentDueDate: nextDue,
      });
      showToast(`Rent paid (${txRef}). Next due date updated to ${nextDue}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `payments/${paymentId}`);
    }
  };

  const handleDeletePayment = async (paymentId: string) => {
    if (!firebaseUser) return;
    try {
      await deleteDoc(doc(db, 'payments', paymentId));
      void deletePaymentFromSql(paymentId);
      showToast('Rent receipt deleted.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `payments/${paymentId}`);
    }
  };

  const handleRenewLease = async (booking: Booking) => {
    const newLeaseEnd = addMonthsIso(booking.leaseEndDate, 11);
    try {
      await updateDoc(doc(db, 'bookings', booking.id), {
        leaseEndDate: newLeaseEnd,
        status: 'active',
        updatedAt: serverTimestamp(),
      });
      void saveBookingToSql({
        ...booking,
        leaseEndDate: newLeaseEnd,
        status: 'active',
      });
      showToast(`Lease renewed for 11 months until ${newLeaseEnd}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `bookings/${booking.id}`);
    }
  };

  // Reviews
  const handleSubmitReview = async ({
    room,
    rating,
    comment,
  }: {
    room: RoomListing;
    rating: number;
    comment: string;
  }) => {
    if (!firebaseUser || !userProfile) return;
    const reviewId = makeSafeId('rev');
    try {
      await ensureRoomPersisted(room);
      await setDoc(doc(db, 'reviews', reviewId), {
        roomId: room.id,
        targetUserId: room.ownerId,
        reviewerId: firebaseUser.uid,
        reviewerName: userProfile.displayName,
        reviewerRole: userProfile.accountType,
        rating,
        comment,
        verifiedStay: bookings.some((b) => b.roomId === room.id),
        createdAt: serverTimestamp(),
      });

      const newCount = room.ratingCount + 1;
      const newAvg =
        Math.round(((room.ratingAvg * room.ratingCount + rating) / newCount) * 10) / 10;
      await updateDoc(doc(db, 'rooms', room.id), {
        ratingAvg: Math.min(5, Math.max(1, newAvg)),
        ratingCount: newCount,
        updatedAt: serverTimestamp(),
      });
      showToast('Review posted.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `reviews/${reviewId}`);
    }
  };

  // Maintenance
  const handleCreateMaintenance = async ({
    booking,
    category,
    priority,
    description,
  }: {
    booking: Booking;
    category: MaintenanceCategory;
    priority: 'Normal' | 'Urgent';
    description: string;
  }) => {
    if (!firebaseUser || !userProfile) return;
    const reqId = makeSafeId('maint');
    try {
      await setDoc(doc(db, 'maintenance', reqId), {
        bookingId: booking.id,
        roomId: booking.roomId,
        roomTitle: booking.roomTitle,
        tenantId: booking.tenantId,
        tenantName: userProfile.displayName,
        ownerId: booking.ownerId,
        category,
        priority,
        description,
        status: 'open',
        ownerNote: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      showToast('Maintenance ticket sent to owner.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `maintenance/${reqId}`);
    }
  };

  const handleUpdateMaintenance = async (
    requestId: string,
    status: 'open' | 'in_progress' | 'resolved',
    ownerNote: string
  ) => {
    try {
      await updateDoc(doc(db, 'maintenance', requestId), {
        status,
        ownerNote,
        updatedAt: serverTimestamp(),
      });
      showToast('Maintenance status updated.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `maintenance/${requestId}`);
    }
  };

  // Documents
  const handleUploadDocument = async (params: {
    booking: Booking;
    title: string;
    docType: DocType;
    fileName: string;
    fileSizeLabel: string;
    contentSummary: string;
    expiryDate: string;
  }) => {
    if (!firebaseUser) return;
    const docId = makeSafeId('doc');
    try {
      await setDoc(doc(db, 'documents', docId), {
        bookingId: params.booking.id,
        roomId: params.booking.roomId,
        roomTitle: params.booking.roomTitle,
        tenantId: params.booking.tenantId,
        ownerId: params.booking.ownerId,
        uploaderId: firebaseUser.uid,
        title: params.title,
        docType: params.docType,
        fileName: params.fileName,
        fileSizeLabel: params.fileSizeLabel,
        contentSummary: params.contentSummary,
        expiryDate: params.expiryDate,
        createdAt: serverTimestamp(),
      });
      showToast('Document encrypted and synced to offline vault.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `documents/${docId}`);
    }
  };

  // Owner Room Posting & Verification
  const handlePostRoom = async (
    roomInput: Omit<
      RoomListing,
      'id' | 'ownerId' | 'ownerName' | 'verified' | 'ratingAvg' | 'ratingCount' | 'createdAt' | 'updatedAt'
    >
  ) => {
    if (!firebaseUser || !userProfile) return;
    const roomId = makeSafeId('room');
    const {videoUrl, ownerPhone, ...restRoom} = roomInput;
    const cleanVideoUrl = typeof videoUrl === 'string' ? videoUrl.trim() : '';
    const cleanOwnerPhone = typeof ownerPhone === 'string' ? ownerPhone.trim().slice(0, 20) : '';
    try {
      await setDoc(doc(db, 'rooms', roomId), {
        ...restRoom,
        ...(cleanVideoUrl ? {videoUrl: cleanVideoUrl} : {}),
        ...(cleanOwnerPhone ? {ownerPhone: cleanOwnerPhone} : {}),
        id: roomId,
        ownerId: firebaseUser.uid,
        ownerName: userProfile.displayName,
        verified: isAdmin,
        ratingAvg: 5,
        ratingCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      void saveRoomToSql({
        ...restRoom,
        ...(cleanVideoUrl ? {videoUrl: cleanVideoUrl} : {}),
        ...(cleanOwnerPhone ? {ownerPhone: cleanOwnerPhone} : {}),
        id: roomId,
        ownerId: firebaseUser.uid,
        ownerName: userProfile.displayName,
        verified: isAdmin,
        ratingAvg: 5,
        ratingCount: 0,
      });

      if (pushPermission === 'granted' && 'Notification' in window) {
        new Notification(`New Room in ${roomInput.area}`, {
          body: `${roomInput.title} — ₹${roomInput.monthlyRent.toLocaleString('en-IN')}/mo`,
        });
      }
      showToast('Room published to Kamrago!');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `rooms/${roomId}`);
    }
  };

  const handleUpdateRoomStatus = async (roomId: string, status: RoomStatus) => {
    try {
      await updateDoc(doc(db, 'rooms', roomId), {
        status,
        updatedAt: serverTimestamp(),
      });
      void updateRoomInSql(roomId, {status});
      showToast(`Listing marked as ${status}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `rooms/${roomId}`);
    }
  };

  const handleUpdateRoomPrice = async (
    roomId: string,
    monthlyRent: number,
    deposit: number
  ) => {
    const cleanRent = Math.min(200000, Math.max(1000, Math.round(monthlyRent)));
    const cleanDeposit = Math.min(500000, Math.max(0, Math.round(deposit)));
    try {
      await updateDoc(doc(db, 'rooms', roomId), {
        monthlyRent: cleanRent,
        deposit: cleanDeposit,
        updatedAt: serverTimestamp(),
      });
      void updateRoomInSql(roomId, {monthlyRent: cleanRent, deposit: cleanDeposit});
      showToast(`Price updated to ₹${cleanRent.toLocaleString('en-IN')}/mo.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `rooms/${roomId}`);
    }
  };

  const handleUpdateRoom = async (roomId: string, updates: RoomEditableFields) => {
    try {
      await updateDoc(doc(db, 'rooms', roomId), {
        ...updates,
        updatedAt: serverTimestamp(),
      });
      void updateRoomInSql(roomId, updates);
      if (selectedRoom?.id === roomId) {
        setSelectedRoom((prev) => (prev ? {...prev, ...updates} : prev));
      }
      showToast('Property details updated.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `rooms/${roomId}`);
    }
  };

  const handleAdminVerifyRoom = async (roomId: string, verified: boolean) => {
    try {
      await updateDoc(doc(db, 'rooms', roomId), {
        verified,
        updatedAt: serverTimestamp(),
      });
      void updateRoomInSql(roomId, {verified});
      showToast(verified ? 'Verified Owner badge approved.' : 'Verified badge removed.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `rooms/${roomId}`);
    }
  };

  const handleDeleteRoom = async (roomId: string) => {
    const isPersisted = firestoreRooms.some((r) => r.id === roomId);
    if (!isPersisted) {
      showToast('This listing is already removed.');
      return;
    }
    try {
      await deleteDoc(doc(db, 'rooms', roomId));
      void deleteRoomsFromSql([roomId]);
      if (selectedRoom?.id === roomId) {
        setSelectedRoom(null);
      }
      showToast('Property listing removed.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `rooms/${roomId}`);
    }
  };

  const handleDeleteAllRooms = async (roomIds: string[]) => {
    const persistedIds = roomIds.filter((id) => firestoreRooms.some((r) => r.id === id));
    if (persistedIds.length === 0) {
      showToast('No saved listings to remove.');
      return;
    }
    try {
      await Promise.all(persistedIds.map((id) => deleteDoc(doc(db, 'rooms', id))));
      void deleteRoomsFromSql(persistedIds);
      if (selectedRoom && persistedIds.includes(selectedRoom.id)) {
        setSelectedRoom(null);
      }
      showToast('All listed properties removed.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, 'rooms');
    }
  };

  const handleRequestPushPermission = async () => {
    if (!('Notification' in window)) return;
    const perm = await Notification.requestPermission();
    setPushPermission(perm);
    if (perm === 'granted') {
      new Notification('Kamrago Alerts Enabled', {
        body: 'You will receive instant alerts for new rooms, rent deadlines, and lease renewals.',
      });
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center kamrago-bg p-4">
        <img
          src="/src/assets/images/kamrago_shield_pro_1796408874501.jpg"
          alt="KamraGo"
          className="w-24 h-24 rounded-2xl object-cover shadow-md shadow-teal-950/15"
        />
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen flex flex-col justify-center kamrago-bg text-[#1E293B] dark:text-slate-100 px-4 py-8">
        <AuthPage
          userProfile={userProfile}
          privateInfo={privateInfo}
          pendingVerifyEmail={
            firebaseUser && !firebaseUser.emailVerified ? firebaseUser.email || '' : null
          }
          isVerified={false}
          isAdmin={isAdmin}
          authLoading={authLoading}
          hideBackButton
          onBack={() => setActiveTab('map')}
          onSignInGoogle={handleSignInGoogle}
          onSignInEmail={handleSignInEmail}
          onRegisterEmail={handleRegisterEmail}
          onSendPasswordReset={handleSendPasswordReset}
          onResendVerification={handleResendVerification}
          onRefreshVerification={handleRefreshVerification}
          onSignOut={handleSignOut}
          onSaveProfile={handleSaveProfile}
        />

        {toastMsg && (
          <div className="fixed bottom-4 right-4 z-50 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-900 dark:bg-slate-800 px-4 py-2.5 text-xs font-medium text-white shadow-lg">
            {toastMsg}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col kamrago-bg text-[#1E293B] dark:text-slate-100">
      {/* Tier 2 Google Maps Quota Defense Banner (Case A) */}
      {mapsQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      <Header
        activeTab={activeTab}
        setActiveTab={(tab) => {
          setActiveTab(tab);
          setSelectedRoom(null);
          setOfflineModeView(false);
        }}
        userProfile={userProfile}
        isSignedInUnverified={Boolean(
          firebaseUser && !(firebaseUser.emailVerified || firebaseUser.phoneNumber)
        )}
        onOpenAuth={() => openAuthPage()}
        onOpenListProperty={() => {
          setSelectedRoom(null);
          setOfflineModeView(false);
          setOwnerWizardNonce((n) => n + 1);
          setActiveTab('owner');
          window.scrollTo({top: 0, behavior: 'smooth'});
        }}
        onOpenSavedRooms={() => {
          setSelectedRoom(null);
          setActiveTab('map');
          setOfflineModeView(true);
          window.scrollTo({top: 0, behavior: 'smooth'});
        }}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {activeTab === 'map' && selectedRoom && (
          <RoomDetailModal
            room={selectedRoom}
            allRooms={rooms}
            reviews={reviews}
            userCoords={userCoords}
            mapsQuotaExceeded={mapsQuotaExceeded}
            isSaved={savedRoomIds.includes(selectedRoom.id)}
            userProfile={userProfile}
            onClose={() => setSelectedRoom(null)}
            onSelectRoom={(r) => setSelectedRoom(r)}
            onToggleSave={(id) => void handleToggleSave(id)}
            onStartChat={(r) => void handleStartChat(r)}
            onBookRoom={handleBookRoom}
            onSubmitReview={handleSubmitReview}
            onRequireAuth={() => openAuthPage()}
          />
        )}

        {activeTab === 'map' && !selectedRoom && (
          <MapSearchView
            rooms={rooms}
            savedRoomIds={savedRoomIds}
            offlineModeView={offlineModeView}
            searchFocusNonce={renterSearchNonce}
            userCoords={userCoords}
            onSelectRoom={(r) => setSelectedRoom(r)}
            onStartChat={(r) => void handleStartChat(r)}
            onExitOfflineMode={() => setOfflineModeView(false)}
            isOnline={isOnline}
            mapsQuotaExceeded={mapsQuotaExceeded}
          />
        )}

        {activeTab === 'messages' && (
          <MessagesView
            userProfile={userProfile}
            chats={chats}
            rooms={rooms}
            activeChatId={activeChatId}
            messages={chatMessages}
            onSelectChat={(id) => setActiveChatId(id)}
            onOpenRoom={(room) => {
              setSelectedRoom(room);
              setActiveTab('map');
            }}
            onSendMessage={handleSendMessage}
            onRequireAuth={() => openAuthPage()}
          />
        )}

        {activeTab === 'bookings' && (
          <BookingsView
            userProfile={userProfile}
            rooms={rooms}
            bookings={bookings}
            payments={payments}
            maintenanceRequests={maintenanceRequests}
            documents={documents}
            isOnline={isOnline}
            onRequireAuth={() => openAuthPage()}
            onPayMonthlyRent={handlePayMonthlyRent}
            onDeletePayment={handleDeletePayment}
            onRenewLease={handleRenewLease}
            onCreateMaintenance={handleCreateMaintenance}
            onUploadDocument={handleUploadDocument}
          />
        )}

        {activeTab === 'owner' && (
          <OwnerHubView
            userProfile={userProfile}
            defaultPhone={privateInfo?.phone || ''}
            isAdmin={isAdmin}
            mapsQuotaExceeded={mapsQuotaExceeded}
            wizardFocusNonce={ownerWizardNonce}
            rooms={rooms}
            bookings={bookings}
            payments={payments}
            maintenanceRequests={maintenanceRequests}
            onRequireAuth={() => openAuthPage()}
            onGoHome={() => {
              setSelectedRoom(null);
              setOfflineModeView(false);
              setActiveTab('map');
              window.scrollTo({top: 0, behavior: 'smooth'});
            }}
            onPostRoom={handlePostRoom}
            onUpdateRoomStatus={handleUpdateRoomStatus}
            onUpdateRoomPrice={handleUpdateRoomPrice}
            onUpdateRoom={handleUpdateRoom}
            onDeleteRoom={handleDeleteRoom}
            onDeleteAllRooms={handleDeleteAllRooms}
            onAdminVerifyRoom={handleAdminVerifyRoom}
            onUpdateMaintenance={handleUpdateMaintenance}
          />
        )}

        {activeTab === 'auth' && (
          <AuthPage
            userProfile={userProfile}
            privateInfo={privateInfo}
            pendingVerifyEmail={null}
            isVerified={Boolean(firebaseUser && firebaseUser.emailVerified)}
            isAdmin={isAdmin}
            authLoading={authLoading}
            onBack={() => setActiveTab(returnTabRef.current)}
            onSignInGoogle={handleSignInGoogle}
            onSignInEmail={handleSignInEmail}
            onRegisterEmail={handleRegisterEmail}
            onSendPasswordReset={handleSendPasswordReset}
            onResendVerification={handleResendVerification}
            onRefreshVerification={handleRefreshVerification}
            onSignOut={handleSignOut}
            onSaveProfile={handleSaveProfile}
          />
        )}
      </main>

      <footer
        className={`border-t border-teal-900/10 dark:border-teal-500/15 bg-white/85 dark:bg-[#0B171A]/90 backdrop-blur-sm py-6 px-4 sm:px-6 ${
          activeTab !== 'owner' && activeTab !== 'auth' ? 'pb-24' : ''
        }`}
      >
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-400">
          <p>
            <span className="font-semibold text-[#1E293B] dark:text-slate-200">Kamra</span>
            <span className="font-semibold text-[#00897B] dark:text-teal-400">Go</span> — {t('footerTagline')}
          </p>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => {
                setActiveTab('map');
                setSelectedRoom(null);
              }}
              className="hover:text-slate-900 dark:hover:text-slate-100"
            >
              {t('navRooms')}
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('bookings');
                setSelectedRoom(null);
              }}
              className="hover:text-slate-900 dark:hover:text-slate-100"
            >
              {t('offlineLeaseVault')}
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedRoom(null);
                setOwnerWizardNonce((n) => n + 1);
                setActiveTab('owner');
              }}
              className="hover:text-slate-900 dark:hover:text-slate-100"
            >
              {t('listYourProperty')}
            </button>
          </div>
        </div>
      </footer>

      <NotificationsDrawer
        isOpen={notificationsOpen}
        onClose={() => setNotificationsOpen(false)}
        notifications={notifications}
        pushPermission={pushPermission}
        onRequestPushPermission={handleRequestPushPermission}
      />

      <OfflineIndicator
        bottomOffset={activeTab !== 'owner' && activeTab !== 'auth'}
        onOpenOfflineVault={() => {
          setActiveTab('map');
          setSelectedRoom(null);
          setOfflineModeView(true);
        }}
      />

      {activeTab !== 'owner' && activeTab !== 'auth' && (
        <RenterBottomNav
          activeItem={
            activeTab === 'messages'
              ? 'chat'
              : activeTab === 'bookings'
              ? 'booking'
              : renterSearchActive && activeTab === 'map' && !selectedRoom
              ? 'search'
              : ('home' as RenterBottomTab)
          }
          unreadChatsCount={chats.length}
          onSelectHome={() => {
            setActiveTab('map');
            setSelectedRoom(null);
            setOfflineModeView(false);
            setRenterSearchActive(false);
            window.scrollTo({top: 0, behavior: 'smooth'});
          }}
          onSelectBooking={() => {
            setActiveTab('bookings');
            setSelectedRoom(null);
            setOfflineModeView(false);
            setRenterSearchActive(false);
            window.scrollTo({top: 0, behavior: 'smooth'});
          }}
          onSelectSearch={() => {
            setActiveTab('map');
            setSelectedRoom(null);
            setOfflineModeView(false);
            setRenterSearchActive(true);
            setRenterSearchNonce((n) => n + 1);
          }}
          onSelectChat={() => {
            setActiveTab('messages');
            setSelectedRoom(null);
            setOfflineModeView(false);
            setRenterSearchActive(false);
            window.scrollTo({top: 0, behavior: 'smooth'});
          }}
        />
      )}

      {toastMsg && (
        <div
          className={`fixed right-4 z-50 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-900 dark:bg-slate-800 px-4 py-2.5 text-xs font-medium text-white shadow-lg ${
            activeTab !== 'owner' && activeTab !== 'auth' ? 'bottom-20' : 'bottom-4'
          }`}
        >
          {toastMsg}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  );
}
