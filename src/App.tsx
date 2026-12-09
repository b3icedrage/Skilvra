import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  auth,
  addDoc,
  collection,
  db,
  deleteDoc,
  doc,
  getDoc,
  googleProvider,
  handleFirestoreError,
  onAuthStateChanged,
  onSnapshot,
  orderBy,
  OperationType,
  or,
  query,
  serverTimestamp,
  Timestamp,
  setDoc,
  signInWithPopup,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  updateProfile,
  sendEmailVerification,
  signOut,
  updateDoc,
  where,
  type User,
} from './firebase';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Header, type ActiveTab } from './components/Header';
import { FixedBottomNav, type MobileNavTab } from './components/FixedBottomNav';
import { SignInModal } from './components/SignInModal';
import { type ReviewFeedItem } from './components/ReviewsHomeView';
import { DiscoveryFeed } from './components/DiscoveryFeed';
import { ProviderDashboard } from './components/ProviderDashboard';
import { AccountDrawer } from './components/AccountDrawer';
import { LegalPolicyView } from './components/LegalPolicyView';
import { ProfileOnboardingView } from './components/ProfileOnboardingView';
import { ProviderDetailModal } from './components/ProviderDetailModal';
import { BookingsView } from './components/BookingsView';
import { SubscriptionsView } from './components/SubscriptionsView';
import { NotificationsView, type AppNotification } from './components/NotificationsView';
import { RequestsView, type BuyerRequest, type BuyerRequestOffer } from './components/RequestsView';
import { MarketplaceOperations } from './components/MarketplaceOperations';
import { applyPageSeo } from './utils/seo';
import { INITIAL_DEMO_BOOKINGS, SEED_PROVIDERS } from './data/seedProviders';
import {
  filterAndSortProviders,
  SUBSCRIPTION_PLANS,
  type BookingStatus,
  type DirectoryFilters,
  type ProviderProfile,
  type ServiceBooking,
  type ServiceCategory,
  type ServiceMode,
  type SubscriptionStatus,
  type WhopPlanId,
  type WhopSubscription,
} from './utils/marketplace';

interface PreviewUser {
  uid: string;
  displayName: string;
  email: string;
  isPreview: true;
}

const DEFAULT_SUBSCRIPTION: WhopSubscription = {
  userId: 'guest',
  planId: 'starter',
  whopMembershipId: 'mem_whop_starter',
  status: 'active',
  monthlyPriceCents: 0,
  currentPeriodEnd: '2027-01-03',
};

function MarketplaceApp() {
  const getInitialTab = (): ActiveTab => window.location.pathname === '/online-services' ? 'onlineServices' : window.location.pathname === '/local-services' ? 'localServices' : window.location.pathname === '/explore' ? 'directory' : window.location.pathname === '/terms' || window.location.pathname === '/refund-policy' ? 'legal' : window.location.pathname === '/admin' ? 'admin' : window.location.pathname === '/requests' ? 'requests' : 'home';
  const [activeTab, setActiveTab] = useState<ActiveTab>(getInitialTab);
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [previewUser, setPreviewUser] = useState<PreviewUser | null>(null);
  const [signInModalOpen, setSignInModalOpen] = useState(false);
  const [accountDrawerOpen, setAccountDrawerOpen] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [userRole, setUserRole] = useState<'buyer' | 'seller'>('seller');

  const [firestoreProviders, setFirestoreProviders] = useState<ProviderProfile[]>([]);
  const [previewProviders, setPreviewProviders] = useState<ProviderProfile[]>([]);
  const [selectedProvider, setSelectedProvider] = useState<ProviderProfile | null>(null);

  const [bookings, setBookings] = useState<ServiceBooking[]>(INITIAL_DEMO_BOOKINGS);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [buyerRequests, setBuyerRequests] = useState<BuyerRequest[]>([]);
  const [requestOffers, setRequestOffers] = useState<BuyerRequestOffer[]>([]);
  const [reviews, setReviews] = useState<ReviewFeedItem[]>([]);
  const [subscription, setSubscription] = useState<WhopSubscription>(DEFAULT_SUBSCRIPTION);
  const [whopLiveConfigured, setWhopLiveConfigured] = useState(false);
  const [firstTimeOnboarding, setFirstTimeOnboarding] = useState(false);
  const pendingSignupRole = useRef<'buyer' | 'seller'>('buyer');
  const pendingSignupName = useRef('');

  const [filters, setFilters] = useState<DirectoryFilters>({
    query: '',
    serviceMode: 'all',
    category: 'All',
    maxRate: 500,
    sortBy: 'recommended',
  });

  useEffect(() => {
    if (selectedProvider) {
      applyPageSeo({
        title: `${selectedProvider.headline} | ${selectedProvider.fullName} | Skilvra`,
        description: selectedProvider.bio.slice(0, 160),
      });
      return;
    }
    if (activeTab === 'home' || activeTab === 'directory' || activeTab === 'onlineServices' || activeTab === 'localServices') {
      applyPageSeo({
        title: activeTab === 'home' ? 'Reviews | Skilvra' : activeTab === 'onlineServices' ? 'Find Online Services | Skilvra' : activeTab === 'localServices' ? 'Find Local Services | Skilvra' : 'Explore Services | Skilvra',
        description: activeTab === 'home' ? 'Read customer reviews and discover trusted professionals on Skilvra.' : activeTab === 'onlineServices' ? 'Hire skilled professionals for online services worldwide on Skilvra.' : activeTab === 'localServices' ? 'Find trusted local and in-person professionals on Skilvra.' : 'Explore trusted professionals for online and local services on Skilvra.',
      });
    } else {
      applyPageSeo({
        title: `${activeTab[0].toUpperCase()}${activeTab.slice(1)} | Skilvra`,
        description: 'Manage your Skilvra marketplace account and services.',
      });
    }
  }, [activeTab, selectedProvider]);

  useEffect(() => {
    const syncRoute = () => {
      const path = window.location.pathname;
      setActiveTab(path === '/online-services' ? 'onlineServices' : path === '/local-services' ? 'localServices' : path === '/explore' ? 'directory' : path === '/terms' || path === '/refund-policy' ? 'legal' : path === '/admin' ? 'admin' : path === '/requests' ? 'requests' : 'home');
    };
    window.addEventListener('popstate', syncRoute);
    return () => window.removeEventListener('popstate', syncRoute);
  }, []);

  // Public listing metadata is updated here; server-rendered route metadata is a separate migration.
  // Check server Whop health/config
  useEffect(() => {
    fetch('/api/whop/config')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { mode?: string } | null) => {
        if (data?.mode === 'live') {
          setWhopLiveConfigured(true);
        }
      })
      .catch(() => {
        // ignore startup check network issue
      });
  }, []);

  // Listen to Firebase Auth state
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (!user) {
        setIsAdmin(false);
        setUserRole('seller');
        setFirstTimeOnboarding(false);
        if (activeTab === 'profile' || activeTab === 'payouts') setActiveTab('home');
      }

      if (user) {
        setPreviewUser(null);
        // Ensure private /users/{uid} record exists and check onboardingCompleted
        const userRef = doc(db, 'users', user.uid);
        try {
          const snap = await getDoc(userRef);
          if (!snap.exists()) {
            await setDoc(userRef, {
              uid: user.uid,
              email: user.email ?? '',
              displayName: pendingSignupName.current || user.displayName || 'Member',
              photoURL: user.photoURL ?? '',
              onboardingCompleted: false,
              role: pendingSignupRole.current,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            setIsAdmin(false);
            setUserRole(pendingSignupRole.current);
            setFirstTimeOnboarding(false);
            setActiveTab('home');
          } else {
            const data = snap.data() as { onboardingCompleted?: boolean; role?: string; isAdmin?: boolean };
            // Keep the account type chosen at registration.
            setUserRole(data.role === 'seller' ? 'seller' : 'buyer');
            setIsAdmin(data.isAdmin === true);
            setFirstTimeOnboarding(false);
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.GET, `users/${user.uid}`);
        }
      }
    });
    return () => unsubscribe();
  }, []);

  // Subscribe to public active Firestore providers
  useEffect(() => {
    const providers = collection(db, 'providers');
    // Apply structured filters in Firestore so the client does not download the
    // entire public provider catalogue for category / service-mode browsing.
    const providersQuery = isAdmin
      ? providers
      : filters.category !== 'All' && filters.serviceMode !== 'all'
        ? query(providers, where('isActive', '==', true), where('category', '==', filters.category), where('serviceMode', '==', filters.serviceMode))
        : filters.category !== 'All'
          ? query(providers, where('isActive', '==', true), where('category', '==', filters.category))
          : filters.serviceMode !== 'all'
            ? query(providers, where('isActive', '==', true), where('serviceMode', '==', filters.serviceMode))
            : query(providers, where('isActive', '==', true));
    const unsub = onSnapshot(
      providersQuery,
      (snapshot) => {
        const loaded: ProviderProfile[] = [];
        snapshot.forEach((docSnap) => {
          const d = docSnap.data();
          loaded.push({
            id: docSnap.id,
            ownerId: String(d.ownerId ?? docSnap.id),
            fullName: String(d.fullName ?? ''),
            headline: String(d.headline ?? ''),
            bio: String(d.bio ?? ''),
            category: d.category as ServiceCategory,
            serviceMode: d.serviceMode as ServiceMode,
            location: String(d.location ?? ''),
            locationLat: typeof d.locationLat === 'number' ? d.locationLat : undefined,
            locationLng: typeof d.locationLng === 'number' ? d.locationLng : undefined,
            hourlyRate: Number(d.hourlyRate ?? 0),
            skills: Array.isArray(d.skills) ? d.skills.map(String) : [],
            availability: String(d.availability ?? ''),
            avatarUrl: typeof d.avatarUrl === 'string' ? d.avatarUrl : undefined,
            whopPlanTier: (d.whopPlanTier as WhopPlanId) ?? 'starter',
            completedBookings: Number(d.completedBookings ?? 0),
            rating: typeof d.rating === 'number' && Number.isFinite(d.rating) ? d.rating : 0,
            ratingCount: typeof d.ratingCount === 'number' && Number.isFinite(d.ratingCount) ? d.ratingCount : 0,
            isVerified: d.isVerified === true,
            averageResponseHours: typeof d.averageResponseHours === 'number' ? d.averageResponseHours : undefined,
            isActive: Boolean(d.isActive),
          });
        });
        setFirestoreProviders(loaded);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'providers');
      }
    );
    return () => unsub();
  }, [isAdmin, filters.category, filters.serviceMode]);

  // Public customer reviews power the home feed. Only real Firestore review records are shown.
  useEffect(() => {
    const reviewsQuery = query(collection(db, 'reviews'), orderBy('createdAt', 'desc'));
    const unsubscribe = onSnapshot(reviewsQuery, (snapshot) => {
      const items: ReviewFeedItem[] = [];
      snapshot.forEach((reviewDoc) => {
        const d = reviewDoc.data();
        const rating = Number(d.rating ?? 0);
        const comment = String(d.comment ?? d.review ?? d.text ?? '').trim();
        if (!comment || rating < 1 || rating > 5) return;
        items.push({
          id: reviewDoc.id,
          reviewerName: String(d.reviewerName ?? d.clientName ?? 'Skilvra customer'),
          providerName: String(d.providerName ?? d.sellerName ?? 'Service provider'),
          providerHeadline: String(d.providerHeadline ?? d.serviceName ?? ''),
          rating,
          comment,
          createdAt: d.createdAt?.toDate?.()?.toISOString?.() ?? '',
          reviewerAvatar: typeof d.reviewerAvatar === 'string' ? d.reviewerAvatar : undefined,
          providerAvatar: typeof d.providerAvatar === 'string' ? d.providerAvatar : undefined,
        });
      });
      items.sort((a, b) => String(b.createdAt ?? '').localeCompare(String(a.createdAt ?? '')));
      setReviews(items);
    }, (error) => {
      console.warn('Customer reviews could not be loaded.', error);
    });
    return () => unsubscribe();
  }, []);

  // Subscribe to signed-in user's bookings and subscription
  useEffect(() => {
    if (!authReady || !firebaseUser) return;

    const bookingsQuery = isAdmin
      ? query(collection(db, 'bookings'), orderBy('createdAt', 'desc'))
      : query(collection(db, 'bookings'), or(
          where('clientId', '==', firebaseUser.uid),
          where('providerOwnerId', '==', firebaseUser.uid)
        ), orderBy('createdAt', 'desc'));
    const unsubBookings = onSnapshot(
      bookingsQuery,
      (snapshot) => {
        const list: ServiceBooking[] = [];
        snapshot.forEach((docSnap) => {
          const d = docSnap.data();
          list.push({
            id: docSnap.id,
            clientId: String(d.clientId ?? ''),
            clientName: String(d.clientName ?? ''),
            clientEmail: String(d.clientEmail ?? ''),
            providerId: String(d.providerId ?? ''),
            providerOwnerId: String(d.providerOwnerId ?? ''),
            providerName: String(d.providerName ?? ''),
            serviceMode: d.serviceMode === 'physical' ? 'physical' : 'online',
            scheduledDate: String(d.scheduledDate ?? ''),
            timeSlot: String(d.timeSlot ?? ''),
            durationHours: Number(d.durationHours ?? 1),
            taskSummary: String(d.taskSummary ?? ''),
            locationDetail: String(d.locationDetail ?? ''),
            subtotalCents: Number(d.subtotalCents ?? 0),
            platformFeeCents: Number(d.platformFeeCents ?? 0),
            totalCents: Number(d.totalCents ?? 0),
            whopCheckoutId: String(d.whopCheckoutId ?? ''),
            paymentStatus: (d.paymentStatus as ServiceBooking['paymentStatus']) ?? 'paid',
            status: (d.status as BookingStatus) ?? 'confirmed',
            createdAtIso: d.createdAt?.toDate?.()?.toISOString?.() ?? new Date().toISOString(),
            deliverablesExpireAtIso: d.deliverablesExpireAt?.toDate?.()?.toISOString?.(),
            payoutStatus: d.payoutStatus as ServiceBooking['payoutStatus'],
            whopPaymentId: typeof d.whopPaymentId === 'string' ? d.whopPaymentId : undefined,
          });
        });
        setBookings((prev) => {
          const seedOrLocal = prev.filter((b) => b.providerId.startsWith('seed_'));
          return [...list, ...seedOrLocal];
        });
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'bookings');
      }
    );

    const notificationsQuery = query(
      collection(db, 'notifications'),
      where('recipientId', '==', firebaseUser.uid),
      orderBy('createdAt', 'desc')
    );
    const requestsQuery = query(
      collection(db, 'buyerRequests'),
      where('status', '==', 'open'),
      orderBy('createdAt', 'desc')
    );
    const unsubRequests = onSnapshot(requestsQuery, (snapshot) => {
      const items: BuyerRequest[] = [];
      snapshot.forEach((requestDoc) => { const d = requestDoc.data(); items.push({ id: requestDoc.id, buyerId: String(d.buyerId ?? ''), buyerName: String(d.buyerName ?? 'Buyer'), title: String(d.title ?? ''), description: String(d.description ?? ''), category: String(d.category ?? 'Other'), serviceMode: d.serviceMode === 'online' || d.serviceMode === 'physical' ? d.serviceMode : 'both', budgetCents: typeof d.budgetCents === 'number' ? d.budgetCents : undefined, status: 'open', createdAt: d.createdAt?.toDate?.()?.toISOString?.() ?? new Date().toISOString() }); });
      items.sort((a, b) => b.createdAt.localeCompare(a.createdAt)); setBuyerRequests(items);
    }, (err) => handleFirestoreError(err, OperationType.LIST, 'buyerRequests'));
    const offersQuery = query(
      collection(db, 'buyerRequestOffers'),
      or(where('buyerId', '==', firebaseUser.uid), where('sellerId', '==', firebaseUser.uid)),
      orderBy('createdAt', 'desc')
    );
    const unsubOffers = onSnapshot(offersQuery, (snapshot) => {
      const items: BuyerRequestOffer[] = [];
      snapshot.forEach((offerDoc) => { const d = offerDoc.data(); items.push({ id: offerDoc.id, requestId: String(d.requestId ?? ''), buyerId: String(d.buyerId ?? ''), sellerId: String(d.sellerId ?? ''), sellerName: String(d.sellerName ?? 'Professional'), message: String(d.message ?? ''), priceCents: typeof d.priceCents === 'number' ? d.priceCents : undefined, createdAt: d.createdAt?.toDate?.()?.toISOString?.() ?? new Date().toISOString() }); }); setRequestOffers(items);
    }, (err) => handleFirestoreError(err, OperationType.LIST, 'buyerRequestOffers'));

    const unsubNotifications = onSnapshot(
      notificationsQuery,
      (snapshot) => {
        const items: AppNotification[] = [];
        snapshot.forEach((notificationDoc) => {
          const d = notificationDoc.data();
          items.push({
            id: notificationDoc.id,
            bookingId: String(d.bookingId ?? ''),
            type: String(d.type ?? 'booking_request'),
            title: String(d.title ?? 'Update'),
            message: String(d.message ?? ''),
            read: Boolean(d.read),
            createdAt: d.createdAt?.toDate?.()?.toISOString?.() ?? new Date().toISOString(),
          });
        });
        items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        setNotifications(items);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'notifications')
    );

    const subRef = doc(db, 'subscriptions', firebaseUser.uid);
    const unsubSubscription = onSnapshot(
      subRef,
      (docSnap) => {
        if (docSnap.exists()) {
          const d = docSnap.data();
          setSubscription({
            userId: firebaseUser.uid,
            planId: (d.planId as WhopPlanId) ?? 'starter',
            whopMembershipId: String(d.whopMembershipId ?? 'mem_whop_starter'),
            whopCheckoutId: typeof d.whopCheckoutId === 'string' ? d.whopCheckoutId : undefined,
            status: (d.status as SubscriptionStatus) ?? 'active',
            monthlyPriceCents: Number(d.monthlyPriceCents ?? 0),
            currentPeriodEnd: String(d.currentPeriodEnd ?? '2027-01-03'),
          });
        } else {
          setSubscription({
            ...DEFAULT_SUBSCRIPTION,
            userId: firebaseUser.uid,
          });
        }
      },
      (err) => {
        handleFirestoreError(err, OperationType.GET, `subscriptions/${firebaseUser.uid}`);
      }
    );

    return () => {
      unsubBookings();
      unsubNotifications();
      unsubRequests();
      unsubOffers();
      unsubSubscription();
    };
  }, [authReady, firebaseUser, isAdmin]);

  const activeUserId = firebaseUser?.uid ?? previewUser?.uid ?? 'demo_user';
  const activeUserName =
    firebaseUser?.displayName ?? previewUser?.displayName ?? 'Preview Member';
  const isSignedIn = Boolean(firebaseUser || previewUser);

  const allProviders = useMemo(() => {
    const mergedMap = new Map<string, ProviderProfile>();
    for (const seed of SEED_PROVIDERS) {
      mergedMap.set(seed.id, seed);
    }
    for (const preview of previewProviders) {
      mergedMap.set(preview.id, preview);
    }
    for (const live of firestoreProviders) {
      mergedMap.set(live.id, live);
    }
    return Array.from(mergedMap.values());
  }, [firestoreProviders, previewProviders]);

  // Open a provider modal when a visitor follows a server-rendered public service page.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    const providerId = url.searchParams.get('provider');
    if (!providerId) return;
    const provider = allProviders.find((item) => item.id === providerId);
    if (!provider) return;
    setSelectedProvider(provider);
    url.searchParams.delete('provider');
    window.history.replaceState(null, '', url.pathname + url.search + url.hash);
  }, [allProviders]);

  const filteredProviders = useMemo(
    () => filterAndSortProviders(allProviders, filters),
    [allProviders, filters]
  );

  const currentUserProfile = useMemo(
    () => allProviders.find((p) => p.ownerId === activeUserId) ?? null,
    [allProviders, activeUserId]
  );

  const handleGoogleSignIn = async (role: 'buyer' | 'seller') => {
    pendingSignupRole.current = role;
    pendingSignupName.current = '';
    await signInWithPopup(auth, googleProvider);
  };

  const handleEmailSignIn = async (details: { email: string; password: string }) => {
    pendingSignupName.current = '';
    await signInWithEmailAndPassword(auth, details.email, details.password);
  };

  const handleEmailSignUp = async (details: { fullName: string; email: string; password: string; role: 'buyer' | 'seller' }) => {
    pendingSignupRole.current = details.role;
    pendingSignupName.current = details.fullName;
    const credential = await createUserWithEmailAndPassword(auth, details.email, details.password);
    await updateProfile(credential.user, { displayName: details.fullName });
    await sendEmailVerification(credential.user);
    window.alert('We sent a verification link to your email. Verify it, then sign back in to publish service posts and book services.');
    setFirstTimeOnboarding(false);
    setActiveTab('home');
  };

  const handleDemoSignIn = (fullName: string, role: 'buyer' | 'seller') => {
    const uid = `preview_${fullName.toLowerCase().replace(/[^a-z0-9]/g, '_').slice(0, 24)}`;
    setPreviewUser({
      uid,
      displayName: fullName,
      email: `${uid}@preview.local`,
      isPreview: true,
    });
    setSubscription((prev) => ({ ...prev, userId: uid }));
    setFirstTimeOnboarding(false);
    setActiveTab('directory');
  };

  const handleSignOut = async () => {
    if (firebaseUser) {
      await signOut(auth);
    }
    setPreviewUser(null);
    setIsAdmin(false);
    setAccountDrawerOpen(false);
    setFirstTimeOnboarding(false);
    setSubscription(DEFAULT_SUBSCRIPTION);
    setActiveTab('home');
  };

  const handleNavigate = (tab: ActiveTab) => {
    if ((tab === 'profile' || tab === 'payouts' || tab === 'requests') && !isSignedIn) {
      setSignInModalOpen(true);
      return;
    }
    
    const route = tab === 'onlineServices' ? '/online-services' : tab === 'localServices' ? '/local-services' : tab === 'directory' ? '/explore' : tab === 'requests' ? '/requests' : tab === 'legal' ? '/terms' : tab === 'admin' ? '/admin' : '/';
    if (window.location.pathname !== route) window.history.pushState({}, '', route);
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  const handleCreateBuyerRequest = async (request: Omit<BuyerRequest, 'id' | 'createdAt' | 'status'>) => {
    if (!firebaseUser || userRole !== 'buyer') throw new Error('Sign in with a buyer account to post a request.');
    await addDoc(collection(db, 'buyerRequests'), { ...request, status: 'open', createdAt: serverTimestamp() });
  };

  const handleSendRequestOffer = async (request: BuyerRequest, message: string, priceCents?: number) => {
    if (!firebaseUser || userRole !== 'seller') throw new Error('Sign in with a seller account to send an offer.');
    await addDoc(collection(db, 'buyerRequestOffers'), { requestId: request.id, buyerId: request.buyerId, sellerId: firebaseUser.uid, sellerName: activeUserName, message, ...(priceCents ? { priceCents } : {}), createdAt: serverTimestamp() });
  };

  const handleOpenServices = (mode: 'online' | 'physical') => {
    setFilters((prev) => ({ ...prev, serviceMode: mode, category: 'All', ...(mode === 'online' ? { location: '', userLat: undefined, userLng: undefined } : {}) }));
    handleNavigate(mode === 'online' ? 'onlineServices' : 'localServices');
  };

  const handleSendVerificationEmail = async () => {
    if (!firebaseUser) throw new Error('Please sign in before verifying your email.');
    if (firebaseUser.emailVerified) return;
    await sendEmailVerification(firebaseUser);
  };

  const handleRefreshEmailVerification = async () => {
    if (!firebaseUser) throw new Error('Please sign in before checking verification.');
    await firebaseUser.reload();
    await firebaseUser.getIdToken(true);
    setFirebaseUser(auth.currentUser);
    if (!auth.currentUser?.emailVerified) {
      throw new Error('Your email is not verified yet. Open the verification email and tap its link, then try again.');
    }
  };

  const handleSaveProfile = async (profileData: {
    fullName: string;
    headline: string;
    bio: string;
    category: ServiceCategory;
    serviceMode: ServiceMode;
    location: string;
    locationLat?: number;
    locationLng?: number;
    hourlyRate: number;
    skills: string[];
    availability: string;
  }) => {
    if (!firebaseUser) {
      throw new Error('Sign in to publish or edit a service post.');
    }
    // Optional geolocation values are undefined until the user grants location access.
    // Firestore rejects undefined fields, so persist coordinates only when they are finite numbers.
    const { locationLat, locationLng, ...profileFields } = profileData;
    const locationFields = {
      ...(typeof locationLat === 'number' && Number.isFinite(locationLat) ? { locationLat } : {}),
      ...(typeof locationLng === 'number' && Number.isFinite(locationLng) ? { locationLng } : {}),
    };

    if (firebaseUser) {
      const providerRef = doc(db, 'providers', firebaseUser.uid);
      const existingSnap = await getDoc(providerRef);
      if (!existingSnap.exists()) {
        try {
          await setDoc(providerRef, {
            id: firebaseUser.uid,
            ownerId: firebaseUser.uid,
            ...profileFields,
            ...locationFields,
            avatarUrl: firebaseUser.photoURL ?? '',
            whopPlanTier: 'starter',
            completedBookings: 0,
            rating: 0,
            ratingCount: 0,
            isActive: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          // All Skilvra accounts are seller-enabled; keep the role synchronized.
          await updateDoc(doc(db, 'users', firebaseUser.uid), {
            role: 'seller',
            updatedAt: serverTimestamp(),
          });
          await updateDoc(doc(db, 'users', firebaseUser.uid), {
            displayName: profileData.fullName,
            onboardingCompleted: true,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `providers/${firebaseUser.uid}`);
        }
      } else {
        try {
          await updateDoc(providerRef, {
            ...profileFields,
            ...locationFields,
            isActive: true,
            updatedAt: serverTimestamp(),
          });
          // All Skilvra accounts are seller-enabled; keep the role synchronized.
          await updateDoc(doc(db, 'users', firebaseUser.uid), {
            role: 'seller',
            updatedAt: serverTimestamp(),
          });
          await updateDoc(doc(db, 'users', firebaseUser.uid), {
            displayName: profileData.fullName,
            onboardingCompleted: true,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `providers/${firebaseUser.uid}`);
        }
      }
      try {
        const token = await firebaseUser.getIdToken();
        await fetch('/api/whop/subscriptions/sync-provider', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
      } catch (syncError) {
        console.warn('Seller subscription tier will sync on the next profile refresh:', syncError);
      }
      setFirstTimeOnboarding(false);
      return;
    }

    // Preview user profile creation
    const newProfile: ProviderProfile = {
      id: activeUserId,
      ownerId: activeUserId,
      ...profileData,
      whopPlanTier: subscription.planId,
      completedBookings: currentUserProfile?.completedBookings ?? 0,
      rating: currentUserProfile?.rating ?? 0,
      ratingCount: currentUserProfile?.ratingCount ?? 0,
      isActive: true,
    };
    setPreviewProviders((prev) => {
      const others = prev.filter((p) => p.id !== newProfile.id);
      return [newProfile, ...others];
    });
    setFirstTimeOnboarding(false);
  };

  const handleConfirmBooking = async (booking: ServiceBooking) => {
    if (firebaseUser && !booking.providerId.startsWith('seed_')) {
      try {
        await setDoc(doc(db, 'bookings', booking.id), {
          id: booking.id,
          clientId: firebaseUser.uid,
          clientName: booking.clientName,
          clientEmail: booking.clientEmail ?? firebaseUser.email ?? '',
          providerId: booking.providerId,
          providerOwnerId: booking.providerOwnerId,
          providerName: booking.providerName,
          serviceMode: booking.serviceMode,
          scheduledDate: booking.scheduledDate,
          timeSlot: booking.timeSlot,
          durationHours: booking.durationHours,
          taskSummary: booking.taskSummary,
          locationDetail: booking.locationDetail,
          subtotalCents: booking.subtotalCents,
          platformFeeCents: booking.platformFeeCents,
          totalCents: booking.totalCents,
          whopCheckoutId: 'pending_payment',
          paymentStatus: 'pending',
          status: 'pending',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        try {
          await setDoc(doc(db, 'notifications', `${booking.id}_new_request`), {
            id: `${booking.id}_new_request`,
            recipientId: booking.providerOwnerId,
            bookingId: booking.id,
            type: 'booking_request',
            title: 'New service request',
            message: `${booking.clientName} (${booking.clientEmail ?? firebaseUser.email ?? 'email not provided'}) requested: ${booking.taskSummary.slice(0, 100)}`.slice(0, 300),
            read: false,
            createdAt: serverTimestamp(),
          });
        } catch (notificationError) {
          console.warn('Booking saved; notification write will retry after Firestore rules are published.', notificationError);
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `bookings/${booking.id}`);
      }
    } else {
      setBookings((prev) => [booking, ...prev]);
    }
    setActiveTab('bookings');
  };

  // Verify buyer-approved delivery payments on the server after Whop redirects back.
  useEffect(() => {
    if (!authReady) return;
    const params = new URLSearchParams(window.location.search);
    const paymentId = params.get('payment_id') || params.get('payment');
    const bookingId = params.get('booking_id');
    if (!paymentId || !bookingId || !/^pay_[A-Za-z0-9]+$/.test(paymentId) || !/^bk_[A-Za-z0-9_-]+$/.test(bookingId)) return;
    if (!firebaseUser) { setSignInModalOpen(true); return; }

    const processingKey = `getrich1:whop-processing:${paymentId}`;
    if (sessionStorage.getItem(processingKey) === '1') return;
    sessionStorage.setItem(processingKey, '1');
    void (async () => {
      try {
        const token = await firebaseUser.getIdToken();
        const verifyRes = await fetch('/api/whop/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ paymentId, bookingId }),
        });
        const result = await verifyRes.json().catch(() => ({})) as {
          verified?: boolean; error?: string; pending?: boolean;
          payout?: { status?: string; reason?: string };
        };
        if (verifyRes.status === 202 || result.pending) {
          window.alert('Whop is still processing the payment. Refresh this page in a moment.');
          return;
        }
        if (!verifyRes.ok || result.verified !== true) throw new Error(result.error || 'Whop could not verify this payment.');
        params.delete('payment_id');
        params.delete('payment');
        params.delete('status');
        params.delete('booking_id');
        const cleanQuery = params.toString();
        window.history.replaceState({}, '', window.location.pathname + (cleanQuery ? `?${cleanQuery}` : '') + window.location.hash);
        if (result.payout?.status === 'paid') {
          window.alert('Payment verified. Whop has credited the seller account.');
        } else if (result.payout?.status === 'not_ready') {
          window.alert('Payment verified. Your files are unlocked. The seller needs to finish Whop payout verification before their transfer can be sent.');
        } else {
          window.alert('Payment verified. Seller transfer status: ' + (result.payout?.status || 'processing') + '.');
        }
      } catch (error) {
        window.alert(error instanceof Error ? error.message : 'Payment verification failed. Contact support if your Whop receipt shows a completed payment.');
      } finally {
        sessionStorage.removeItem(processingKey);
      }
    })();
  }, [authReady, firebaseUser]);

  const handleSellerDelivered = async (bookingId: string, expiresAt: Date) => {
    if (!firebaseUser) throw new Error('Sign in as the seller to submit work.');
    const target = bookings.find((b) => b.id === bookingId);
    if (!target || target.providerOwnerId !== firebaseUser.uid || target.status !== 'confirmed') {
      throw new Error('Only the assigned seller can submit work for a confirmed booking.');
    }
    const previousExpiry = target.deliverablesExpireAtIso;
    setBookings((prev) => prev.map((booking) => booking.id === bookingId
      ? { ...booking, status: 'delivered', deliverablesExpireAtIso: expiresAt.toISOString() }
      : booking));
    try {
      await updateDoc(doc(db, 'bookings', bookingId), {
        status: 'delivered',
        deliverablesExpireAt: Timestamp.fromDate(expiresAt),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      setBookings((prev) => prev.map((booking) => booking.id === bookingId
        ? { ...booking, status: 'confirmed', deliverablesExpireAtIso: previousExpiry }
        : booking));
      throw error;
    }
    const notificationId = `${bookingId}_delivered_${Date.now()}`;
    try {
      await setDoc(doc(db, 'notifications', notificationId), {
        id: notificationId,
        recipientId: target.clientId,
        bookingId,
        type: 'work_delivered',
        title: 'Your work is ready',
        message: `${target.providerName} submitted the work. Review it and approve payment to unlock your files.`,
        read: false,
        createdAt: serverTimestamp(),
      });
    } catch (notificationError) {
      // Delivery is already recorded; a notification failure must not report
      // the completed upload as failed or encourage a duplicate upload.
      console.warn('Work was delivered, but the buyer notification could not be saved.', notificationError);
    }
  };

  const handleRetryPayout = async (bookingId: string) => {
    if (!firebaseUser) throw new Error('Sign in as the seller to retry payout.');
    const token = await firebaseUser.getIdToken();
    const response = await fetch('/api/whop/payout/retry', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify({ bookingId }),
    });
    const result = await response.json().catch(() => ({})) as { status?: string; error?: string; reason?: string };
    if (!response.ok) throw new Error(result.error || result.reason || 'Payout retry failed.');
    if (result.status === 'paid') window.alert('Whop confirmed the seller transfer.');
    else window.alert(result.reason || 'Payout status: ' + (result.status || 'processing'));
  };

  const handleApproveAndPay = async (bookingId: string) => {
    if (!firebaseUser) {
      setSignInModalOpen(true);
      return;
    }
    const token = await firebaseUser.getIdToken();
    const response = await fetch('/api/whop/booking-checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ bookingId }),
    });
    const data = await response.json().catch(() => ({})) as { checkoutUrl?: string; error?: string };
    if (!response.ok || !data.checkoutUrl) throw new Error(data.error || 'Could not start Whop checkout.');
    window.location.assign(data.checkoutUrl);
  };

  const handleUpdateBookingStatus = async (
    bookingId: string,
    nextStatus: BookingStatus
  ) => {
    const target = bookings.find((b) => b.id === bookingId);
    if (firebaseUser && target && !target.providerId.startsWith('seed_')) {
      const previousStatus = target.status;
      setBookings((prev) => prev.map((booking) => booking.id === bookingId
        ? { ...booking, status: nextStatus }
        : booking));
      try {
        await updateDoc(doc(db, 'bookings', bookingId), {
          status: nextStatus,
          updatedAt: serverTimestamp(),
        });
        if (target.providerOwnerId === firebaseUser.uid && nextStatus === 'confirmed') {
          try {
            const notificationId = `${bookingId}_accepted_${Date.now()}`;
            await setDoc(doc(db, 'notifications', notificationId), {
              id: notificationId,
              recipientId: target.clientId,
              bookingId,
              type: 'booking_accepted',
              title: 'Your booking was accepted',
              message: `${target.providerName} accepted your service request.`,
              read: false,
              createdAt: serverTimestamp(),
            });
          } catch (notificationError) {
            console.warn('Booking accepted; notification write is pending Firestore rules publication.', notificationError);
          }
        }
      } catch (err) {
        setBookings((prev) => prev.map((booking) => booking.id === bookingId
          ? { ...booking, status: previousStatus }
          : booking));
        handleFirestoreError(err, OperationType.UPDATE, `bookings/${bookingId}`);
      }
    } else {
      setBookings((prev) =>
        prev.map((b) => (b.id === bookingId ? { ...b, status: nextStatus } : b))
      );
    }
  };

  const handleMarkNotificationRead = async (notificationId: string) => {
    if (!firebaseUser) return;
    const previous = notifications.find((item) => item.id === notificationId);
    if (!previous || previous.read) return;
    setNotifications((items) => items.map((item) => item.id === notificationId ? { ...item, read: true } : item));
    try {
      await updateDoc(doc(db, 'notifications', notificationId), { read: true });
    } catch (err) {
      setNotifications((items) => items.map((item) => item.id === notificationId ? { ...item, read: false } : item));
      handleFirestoreError(err, OperationType.UPDATE, `notifications/${notificationId}`);
    }
  };

  const handleActivatePlan = async (params: {
    planId: WhopPlanId;
    whopMembershipId: string;
    whopCheckoutId: string;
  }) => {
    if (!firebaseUser) throw new Error('Sign in to manage your subscription.');
    if (params.planId !== 'starter') {
      throw new Error('Paid plans are activated automatically after Whop verifies your payment. Please wait for the confirmation.');
    }
    const token = await firebaseUser.getIdToken();
    const response = await fetch('/api/whop/subscriptions/starter', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!response.ok) {
      const body = await response.json().catch(() => ({})) as { error?: string };
      throw new Error(body.error ?? 'Could not activate Starter plan.');
    }
    setSubscription({
      userId: firebaseUser.uid,
      planId: 'starter',
      whopMembershipId: `starter_${firebaseUser.uid}`,
      whopCheckoutId: '',
      status: 'active',
      monthlyPriceCents: 0,
      currentPeriodEnd: '2099-12-31T23:59:59.000Z',
    });
  };

  const handleDeleteOwnService = async (providerId: string) => {
    if (!firebaseUser || providerId !== firebaseUser.uid) throw new Error('You can only delete your own service.');
    const confirmed = window.confirm('Delete your service listing? This cannot be undone.');
    if (!confirmed) return;
    await deleteDoc(doc(db, 'providers', providerId));
    setSelectedProvider((current) => current?.id === providerId ? null : current);
    setActiveTab('directory');
  };

  const handleSetProviderActive = async (providerId: string, active: boolean) => {
    if (!firebaseUser || !isAdmin) throw new Error('Administrator access is required.');
    const previous = firestoreProviders.find((provider) => provider.id === providerId)?.isActive;
    setFirestoreProviders((items) => items.map((provider) => provider.id === providerId ? { ...provider, isActive: active } : provider));
    setSelectedProvider((provider) => provider?.id === providerId ? { ...provider, isActive: active } : provider);
    try {
      await updateDoc(doc(db, 'providers', providerId), { isActive: active, updatedAt: serverTimestamp() });
    } catch (error) {
      if (previous !== undefined) {
        setFirestoreProviders((items) => items.map((provider) => provider.id === providerId ? { ...provider, isActive: previous } : provider));
        setSelectedProvider((provider) => provider?.id === providerId ? { ...provider, isActive: previous } : provider);
      }
      throw error;
    }
  };

  const handleSetProviderVerified = async (providerId: string, verified: boolean) => {
    if (!firebaseUser || !isAdmin) throw new Error('Administrator access is required.');
    const previous = firestoreProviders.find((provider) => provider.id === providerId)?.isVerified;
    setFirestoreProviders((items) => items.map((provider) => provider.id === providerId ? { ...provider, isVerified: verified } : provider));
    setSelectedProvider((provider) => provider?.id === providerId ? { ...provider, isVerified: verified } : provider);
    try {
      await updateDoc(doc(db, 'providers', providerId), { isVerified: verified, updatedAt: serverTimestamp() });
    } catch (error) {
      if (previous !== undefined) {
        setFirestoreProviders((items) => items.map((provider) => provider.id === providerId ? { ...provider, isVerified: previous } : provider));
        setSelectedProvider((provider) => provider?.id === providerId ? { ...provider, isVerified: previous } : provider);
      }
      throw error;
    }
  };

  const handleUpdateMembershipStatus = async (nextStatus: SubscriptionStatus) => {
    // The server route has already synced the verified Whop membership status.
    setSubscription((prev) => ({ ...prev, status: nextStatus }));
  };

  if (!authReady) {
    return <div className="min-h-screen flex items-center justify-center bg-guild-950 text-guild-100">Loading Skilvra…</div>;
  }

  if (!firebaseUser) {
    return (
      <SignInModal
        isOpen
        onClose={() => {}}
        onGoogleSignIn={handleGoogleSignIn}
        onEmailSignUp={handleEmailSignUp}
        onEmailSignIn={handleEmailSignIn}
      />
    );
  }

  return (
    <div className="min-h-[100dvh] w-full min-w-0 flex flex-col overflow-x-clip bg-guild-950 text-guild-100">
      <Header
        activeTab={activeTab}
        onNavigate={handleNavigate}
        isSignedIn={isSignedIn}
        hasProfile={Boolean(currentUserProfile)}
        isSeller={userRole === 'seller'}
        isAdmin={isAdmin}
        unreadNotifications={notifications.filter((item) => !item.read).length}
        userName={isSignedIn ? activeUserName : null}
        searchQuery={filters.query}
        onSearchChange={(query) => setFilters((prev) => ({ ...prev, query }))}
        onOpenSignIn={() => setSignInModalOpen(true)}
        onOpenAccount={() => setAccountDrawerOpen(true)}
      />

      <main className="w-full min-w-0 flex-1 pb-16 md:pb-0">
        {(activeTab === 'home' || activeTab === 'directory' || activeTab === 'onlineServices' || activeTab === 'localServices') && (
          <DiscoveryFeed
            providers={allProviders}
            filteredProviders={filteredProviders}
            currentUserId={activeUserId}
            onEditOwnService={() => handleNavigate('profile')}
            onDeleteOwnService={handleDeleteOwnService}
            reviews={reviews}
            filters={filters}
            onFiltersChange={setFilters}
            onSelectProvider={(provider) => setSelectedProvider(provider)}
          />
        )}

        {activeTab === 'profile' && (
          <ProfileOnboardingView
            existingProfile={currentUserProfile}
            defaultFullName={activeUserName === 'Preview Member' ? '' : activeUserName}
            activePlanId={subscription.planId}
            isFirstTimePrompt={firstTimeOnboarding && !currentUserProfile}
            emailVerified={firebaseUser?.emailVerified ?? false}
            onSendVerificationEmail={handleSendVerificationEmail}
            onRefreshEmailVerification={handleRefreshEmailVerification}
            onSaveProfile={handleSaveProfile}
            onSkipToDirectory={() => setActiveTab('directory')}
          />
        )}

        {activeTab === 'bookings' && (
          <BookingsView
            bookings={bookings}
            currentUserId={activeUserId}
            onUpdateBookingStatus={handleUpdateBookingStatus}
            onSellerDelivered={handleSellerDelivered}
            onApproveAndPay={handleApproveAndPay}
            onRetryPayout={handleRetryPayout}
            getAuthToken={async () => {
              if (!firebaseUser) throw new Error('Sign in before making a crypto payment.');
              return firebaseUser.getIdToken();
            }}
            isSeller={userRole === 'seller'}
            onExploreDirectory={() => setActiveTab('directory')}
          />
        )}

        {activeTab === 'requests' && <RequestsView requests={buyerRequests} offers={requestOffers} currentUserId={activeUserId} currentUserName={activeUserName} role={userRole} onCreateRequest={handleCreateBuyerRequest} onSendOffer={handleSendRequestOffer} />}

        {activeTab === 'notifications' && (
          <NotificationsView
            notifications={notifications}
            onOpenBooking={() => setActiveTab('bookings')}
            onMarkRead={handleMarkNotificationRead}
          />
        )}

        {activeTab === 'legal' && <LegalPolicyView policy={window.location.pathname === '/refund-policy' ? 'refund' : 'terms'} onBack={() => handleNavigate('home')} />}

        {activeTab === 'payouts' && (
          <ProviderDashboard
            user={firebaseUser}
            bookings={bookings}
            currentUserId={activeUserId}
            planId={subscription.planId}
            onMarkDelivered={handleSellerDelivered}
            onRetryPayout={handleRetryPayout}
            onUpgrade={() => handleNavigate('subscriptions')}
          />
        )}

        {activeTab === 'admin' && (
          <MarketplaceOperations
            providers={firestoreProviders}
            bookings={bookings}
            isAdmin={isAdmin}
            onSetProviderActive={handleSetProviderActive}
            onSetProviderVerified={handleSetProviderVerified}
          />
        )}

        {activeTab === 'subscriptions' && (
          <SubscriptionsView
            subscription={subscription}
            whopLiveConfigured={whopLiveConfigured}
            getAuthToken={async () => {
              if (!firebaseUser) throw new Error('Sign in before making a payment.');
              return firebaseUser.getIdToken();
            }}
            onActivatePlan={handleActivatePlan}
            onUpdateMembershipStatus={handleUpdateMembershipStatus}
          />
        )}
      </main>

      <footer className="w-full min-w-0 border-t border-guild-800 bg-guild-950">
        <div className="mx-auto flex max-w-[1240px] flex-col items-center justify-between gap-4 px-6 py-6 text-xs text-guild-500 sm:flex-row">
          <span>Skilvra · Online &amp; Physical Service Marketplace</span>
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => handleNavigate('directory')}
              className="cursor-pointer transition-colors hover:text-emerald-300"
            >
              Directory
            </button>
            {isSignedIn && <button
              type="button"
              onClick={() => handleNavigate('profile')}
              className="cursor-pointer transition-colors hover:text-emerald-300"
            >
              Professional Profile
            </button>}
            <button
              type="button"
              onClick={() => handleNavigate('subscriptions')}
              className="cursor-pointer transition-colors hover:text-emerald-300"
            >
              Whop Billing
            </button>
          </div>
        </div>
      </footer>

      <AccountDrawer
        open={accountDrawerOpen}
        user={firebaseUser}
        displayName={activeUserName}
        planId={subscription.planId}
        isAdmin={isAdmin}
        isSeller={userRole === 'seller'}
        onClose={() => setAccountDrawerOpen(false)}
        onNavigate={(route) => {
          if (route === 'legal') { handleNavigate('legal'); return; }
          if (route === 'admin') { handleNavigate('admin'); return; }
          handleNavigate(route);
        }}
        onSendVerification={handleSendVerificationEmail}
        onSignOut={handleSignOut}
      />

      <SignInModal
        isOpen={signInModalOpen}
        onClose={() => setSignInModalOpen(false)}
        onGoogleSignIn={handleGoogleSignIn}
        onEmailSignUp={handleEmailSignUp}
        onEmailSignIn={handleEmailSignIn}
      />

      <ProviderDetailModal
        key={selectedProvider?.id ?? 'none'}
        provider={selectedProvider}
        clientId={activeUserId}
        clientName={activeUserName}
        clientEmail={firebaseUser?.email ?? ''}
        onClose={() => setSelectedProvider(null)}
        onConfirmBooking={handleConfirmBooking}
        onEditOwnService={() => { setSelectedProvider(null); handleNavigate('profile'); }}
        onDeleteOwnService={handleDeleteOwnService}
      />

      <FixedBottomNav
        active={accountDrawerOpen ? 'account' : activeTab === 'bookings' ? 'orders' : activeTab === 'notifications' ? 'messages' : activeTab === 'requests' ? 'requests' : 'explore'}
        orderCount={bookings.filter((booking) => booking.status === 'pending' && (booking.clientId === activeUserId || booking.providerOwnerId === activeUserId)).length}
        onNavigate={(tab: Exclude<MobileNavTab, 'account'>) => {
          if (tab === 'explore') handleNavigate('directory');
          else if (tab === 'orders') handleNavigate('bookings');
          else if (tab === 'requests') handleNavigate('requests');
          else handleNavigate('notifications');
        }}
        onAccount={() => setAccountDrawerOpen(true)}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MarketplaceApp />
    </ErrorBoundary>
  );
}
