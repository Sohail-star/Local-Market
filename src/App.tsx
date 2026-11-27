import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { SubmittedEnquiryPayload } from './components/EnquiryModals';
import { AboutSection, BlogSection } from './components/SecondaryViews';
import {
  DEMO_INITIAL_BOOKINGS,
  DEMO_INITIAL_ENQUIRIES,
  DEMO_INITIAL_ORDERS,
  PHASE3_INITIAL_NOTIFICATIONS,
} from './data/dashboardSeed';
import {
  INITIAL_NOTIFICATIONS,
} from './data/marketplaceData';
import { DashboardLayout } from './layouts/DashboardLayout';
import { MainLayout } from './layouts/MainLayout';
import { BuySellPage } from './pages/BuySellPage';
import { CategorySlugPage, PolicyPage, SearchResultsPage } from './pages/CatalogPages';
import { CategoriesPage } from './pages/CategoriesPage';
import { FavoritesPage } from './pages/FavoritesPage';
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { MessagesPage } from './pages/MessagesPage';
import { ProductDetailPage } from './pages/ProductDetailPage';
import { ServiceProfilePage } from './pages/ServiceProfilePage';
import { ServicesPage } from './pages/ServicesPage';
import { SignupPage } from './pages/SignupPage';
import {
  USER_SESSION_EXPIRED_EVENT,
  apiFetchCurrentUser,
  apiLogoutUser,
  apiUpdateUserCapabilities,
} from './services/authApi';
import { fetchConversations } from './services/chatApi';
import {
  apiCreateProduct,
  apiCreateService,
  apiDeleteProduct,
  apiDeleteService,
  apiFetchProviderServices,
  apiFetchPublicProducts,
  apiFetchPublicServices,
  apiFetchSellerProducts,
  apiUpdateProduct,
  apiUpdateService,
} from './services/marketplaceApi';
import { AccountProfilePage } from './pages/dashboard/AccountProfilePage';
import { BookingsManagementPage } from './pages/dashboard/BookingsManagementPage';
import { CustomerDashboardPage } from './pages/dashboard/CustomerDashboardPage';
import { DashboardOverviewPage } from './pages/dashboard/DashboardOverviewPage';
import { NotificationsPage } from './pages/dashboard/NotificationsPage';
import { ProviderDashboardPage } from './pages/dashboard/ProviderDashboardPage';
import { SellerDashboardPage } from './pages/dashboard/SellerDashboardPage';
import { AdminDashboardBlueprintPage } from './pages/admin/AdminDashboardBlueprintPage';
import { AdminPortalPage } from './pages/admin/AdminPortalPage';
import { GoogleMapsProvider } from './components/maps/GoogleMapsProvider';
import {
  BookingStatus,
  BuyerPreferredLocation,
  CartItem,
  CityName,
  MarketplaceEnquiry,
  NotificationItem,
  OrderRecord,
  Product,
  ServiceBooking,
  ServiceItem,
  UserAccount,
  UserCapabilities,
} from './types/marketplace';

const FAV_PRODUCTS_KEY = 'localmarket_fav_products';
const FAV_SERVICES_KEY = 'localmarket_fav_services';
const SESSION_USER_KEY = 'localmarket_session_profile';
const BUYER_LOCATION_KEY = 'localmarket_buyer_location';

function loadStoredBuyerLocation(): BuyerPreferredLocation | null {
  try {
    const raw = window.localStorage.getItem(BUYER_LOCATION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<BuyerPreferredLocation>;
    if (
      !parsed ||
      typeof parsed.latitude !== 'number' ||
      typeof parsed.longitude !== 'number' ||
      typeof parsed.label !== 'string'
    ) {
      return null;
    }
    return {
      label: parsed.label,
      city: parsed.city || 'Peshawar',
      province: parsed.province || 'Khyber Pakhtunkhwa',
      area: parsed.area,
      latitude: parsed.latitude,
      longitude: parsed.longitude,
      radiusKm: typeof parsed.radiusKm === 'number' ? parsed.radiusKm : null,
      source: parsed.source === 'gps' || parsed.source === 'city' ? parsed.source : 'map',
    };
  } catch {
    return null;
  }
}

function loadStoredIds(key: string): string[] {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

/**
 * Loads non-sensitive user profile metadata only (never stores passwords).
 */
function loadStoredSession(): UserAccount | null {
  try {
    const raw =
      window.localStorage.getItem(SESSION_USER_KEY) ??
      window.sessionStorage.getItem(SESSION_USER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<UserAccount>;
    if (!parsed || typeof parsed.name !== 'string' || typeof parsed.email !== 'string') {
      return null;
    }
    return {
      id: parsed.id || `usr-${Date.now()}`,
      name: parsed.name,
      email: parsed.email,
      phone: parsed.phone || '0300-0000000',
      province: parsed.province || 'Khyber Pakhtunkhwa',
      city: parsed.city || 'Peshawar',
      area: parsed.area || 'University Road',
      avatarUrl: parsed.avatarUrl,
      capabilities: parsed.capabilities ?? {
        buy: true,
        sell: false,
        offerServices: false,
        hireProviders: true,
      },
      role: parsed.role ?? 'Buyer',
      memberSince: parsed.memberSince || 'Nov 2026',
    };
  } catch {
    return null;
  }
}

function saveSessionProfile(account: UserAccount | null, rememberMe: boolean) {
  try {
    window.localStorage.removeItem(SESSION_USER_KEY);
    window.sessionStorage.removeItem(SESSION_USER_KEY);
    if (!account) return;
    const serialized = JSON.stringify(account);
    if (rememberMe) {
      window.localStorage.setItem(SESSION_USER_KEY, serialized);
    } else {
      window.sessionStorage.setItem(SESSION_USER_KEY, serialized);
    }
  } catch {
    // Ignore storage quota errors
  }
}

function AppRoutes() {
  const navigate = useNavigate();
  const location = useLocation();

  const [buyerLocation, setBuyerLocation] = useState<BuyerPreferredLocation | null>(() =>
    loadStoredBuyerLocation()
  );
  const [selectedCity, setSelectedCity] = useState<CityName>(() =>
    loadStoredBuyerLocation() ? 'All Cities' : 'Peshawar'
  );
  const [selectedArea, setSelectedArea] = useState<string>('All Areas');
  const [searchQuery, setSearchQuery] = useState('');
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);

  const [user, setUser] = useState<UserAccount | null>(() => loadStoredSession());
  const [authChecked, setAuthChecked] = useState<boolean>(false);
  const authRevisionRef = useRef<number>(0);
  const [rememberSession, setRememberSession] = useState<boolean>(() => {
    try {
      return Boolean(window.localStorage.getItem(SESSION_USER_KEY));
    } catch {
      return true;
    }
  });

  const [dbPublicProducts, setDbPublicProducts] = useState<Product[]>([]);
  const [dbSellerProducts, setDbSellerProducts] = useState<Product[]>([]);
  const [dbPublicServices, setDbPublicServices] = useState<ServiceItem[]>([]);
  const [dbProviderServices, setDbProviderServices] = useState<ServiceItem[]>([]);
  const [loadingPublicListings, setLoadingPublicListings] = useState(true);
  const [loadingSellerListings, setLoadingSellerListings] = useState(false);
  const [loadingProviderListings, setLoadingProviderListings] = useState(false);

  const [favoriteIds, setFavoriteIds] = useState<string[]>(() =>
    loadStoredIds(FAV_PRODUCTS_KEY)
  );
  const [favoriteServiceIds, setFavoriteServiceIds] = useState<string[]>(() =>
    loadStoredIds(FAV_SERVICES_KEY)
  );

  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [orders, setOrders] = useState<OrderRecord[]>(DEMO_INITIAL_ORDERS);
  const [bookings, setBookings] = useState<ServiceBooking[]>(DEMO_INITIAL_BOOKINGS);
  const [enquiries, setEnquiries] = useState<MarketplaceEnquiry[]>(DEMO_INITIAL_ENQUIRIES);

  const [contactService, setContactService] = useState<ServiceItem | null>(null);
  const [sellerModalOpen, setSellerModalOpen] = useState(false);
  const [providerModalOpen, setProviderModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'signup' | null>(null);
  const [supportMode, setSupportMode] = useState<'help' | 'contact' | null>(null);
  const [activityOpen, setActivityOpen] = useState(false);

  const [notifications, setNotifications] = useState<NotificationItem[]>(() => [
    ...PHASE3_INITIAL_NOTIFICATIONS,
    ...INITIAL_NOTIFICATIONS,
  ]);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [unreadMessagesCount, setUnreadMessagesCount] = useState(0);

  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onQuota = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  const handleChangeBuyerLocation = useCallback((next: BuyerPreferredLocation | null) => {
    setBuyerLocation(next);
    if (next) {
      setSelectedCity('All Cities');
      setSelectedArea('All Areas');
    }
    try {
      if (next) {
        window.localStorage.setItem(BUYER_LOCATION_KEY, JSON.stringify(next));
      } else {
        window.localStorage.removeItem(BUYER_LOCATION_KEY);
      }
    } catch {
      // Ignore storage quota errors
    }
  }, []);

  const refreshPublicMarketplace = useCallback(async () => {
    const coordsQuery = buyerLocation
      ? { lat: buyerLocation.latitude, lng: buyerLocation.longitude }
      : undefined;
    try {
      const [prodRes, srvRes] = await Promise.allSettled([
        apiFetchPublicProducts(coordsQuery),
        apiFetchPublicServices(coordsQuery),
      ]);
      if (prodRes.status === 'fulfilled') {
        setDbPublicProducts(prodRes.value);
      }
      if (srvRes.status === 'fulfilled') {
        setDbPublicServices(srvRes.value);
      }
    } finally {
      setLoadingPublicListings(false);
    }
  }, [buyerLocation?.latitude, buyerLocation?.longitude]);

  const refreshSellerProducts = useCallback(async () => {
    setLoadingSellerListings(true);
    try {
      const rows = await apiFetchSellerProducts();
      setDbSellerProducts(rows);
    } catch {
      // Keep existing state if unauthenticated or transiently offline
    } finally {
      setLoadingSellerListings(false);
    }
  }, []);

  const refreshProviderServices = useCallback(async () => {
    setLoadingProviderListings(true);
    try {
      const rows = await apiFetchProviderServices();
      setDbProviderServices(rows);
    } catch {
      // Keep existing state if unauthenticated or transiently offline
    } finally {
      setLoadingProviderListings(false);
    }
  }, []);

  useEffect(() => {
    void refreshPublicMarketplace();
  }, [refreshPublicMarketplace]);

  useEffect(() => {
    let active = true;
    const initialRevision = authRevisionRef.current;
    void apiFetchCurrentUser()
      .then((serverUser) => {
        if (!active || authRevisionRef.current !== initialRevision) return;
        if (serverUser) {
          setUser(serverUser);
          saveSessionProfile(serverUser, rememberSession);
        } else {
          setUser(null);
          saveSessionProfile(null, false);
        }
      })
      .finally(() => {
        if (active && authRevisionRef.current === initialRevision) {
          setAuthChecked(true);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const handleSessionExpired = () => {
      authRevisionRef.current += 1;
      setAuthChecked(true);
      setUser(null);
      setDbSellerProducts([]);
      setDbProviderServices([]);
      setUnreadMessagesCount(0);
      setSellerModalOpen(false);
      setProviderModalOpen(false);
      saveSessionProfile(null, false);

      const currentPath = `${location.pathname}${location.search}`;
      if (
        !location.pathname.startsWith('/login') &&
        !location.pathname.startsWith('/signup') &&
        !location.pathname.startsWith('/admin')
      ) {
        setToastMessage('Please sign in to your LocalMarket account to continue.');
        navigate(`/login?redirect=${encodeURIComponent(currentPath)}`, { replace: true });
      }
    };

    window.addEventListener(USER_SESSION_EXPIRED_EVENT, handleSessionExpired);
    return () => {
      window.removeEventListener(USER_SESSION_EXPIRED_EVENT, handleSessionExpired);
    };
  }, [location.pathname, location.search, navigate]);

  useEffect(() => {
    if (!user) {
      setUnreadMessagesCount(0);
      setDbSellerProducts([]);
      setDbProviderServices([]);
      void refreshPublicMarketplace();
      return;
    }
    let active = true;
    void refreshPublicMarketplace();
    void refreshSellerProducts();
    void refreshProviderServices();

    const refreshUnread = () => {
      void fetchConversations()
        .then((res) => {
          if (active) setUnreadMessagesCount(res.totalUnreadCount);
        })
        .catch(() => undefined);
    };
    refreshUnread();
    const timer = window.setInterval(refreshUnread, 10000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [user?.id, refreshPublicMarketplace, refreshSellerProducts, refreshProviderServices]);

  useEffect(() => {
    try {
      window.localStorage.setItem(FAV_PRODUCTS_KEY, JSON.stringify(favoriteIds));
    } catch {
      // Ignore storage quota errors
    }
  }, [favoriteIds]);

  useEffect(() => {
    try {
      window.localStorage.setItem(FAV_SERVICES_KEY, JSON.stringify(favoriteServiceIds));
    } catch {
      // Ignore storage quota errors
    }
  }, [favoriteServiceIds]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3600);
  };

  const pushNotification = (notif: Omit<NotificationItem, 'id' | 'time' | 'read'>) => {
    setNotifications((prev) => [
      {
        ...notif,
        id: `notif-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        time: 'Just now',
        read: false,
      },
      ...prev,
    ]);
  };

  const handleAuthenticate = (account: UserAccount, rememberMe = true) => {
    authRevisionRef.current += 1;
    setAuthChecked(true);
    setUser(account);
    setRememberSession(rememberMe);
    saveSessionProfile(account, rememberMe);
    setSelectedCity(account.city);
    setSelectedArea('All Areas');
    showToast(`Welcome, ${account.name}!`);
  };

  const handleLogout = () => {
    authRevisionRef.current += 1;
    setAuthChecked(true);
    void apiLogoutUser().finally(() => {
      void refreshPublicMarketplace();
    });
    setUser(null);
    setDbSellerProducts([]);
    setDbProviderServices([]);
    setUnreadMessagesCount(0);
    setSellerModalOpen(false);
    setProviderModalOpen(false);
    saveSessionProfile(null, false);
    showToast('Signed out of LocalMarket');
    navigate('/');
  };

  const handleOpenSellerModal = () => {
    if (!user) {
      if (!authChecked) {
        showToast('Checking your LocalMarket session...');
        return;
      }
      showToast('Please sign in to list a product.');
      navigate(`/login?redirect=${encodeURIComponent('/dashboard/seller?action=add')}`);
      return;
    }
    setSellerModalOpen(true);
  };

  const handleOpenProviderModal = () => {
    if (!user) {
      if (!authChecked) {
        showToast('Checking your LocalMarket session...');
        return;
      }
      showToast('Please sign in to register a service.');
      navigate(`/login?redirect=${encodeURIComponent('/dashboard/provider')}`);
      return;
    }
    setProviderModalOpen(true);
  };

  const handleUpdateProfile = (updated: UserAccount) => {
    setUser(updated);
    saveSessionProfile(updated, rememberSession);
    showToast('Account profile updated');
  };

  const handleToggleCapability = (cap: keyof UserCapabilities) => {
    if (!user) return;
    const nextEnabled = !user.capabilities[cap];
    const updated: UserAccount = {
      ...user,
      capabilities: {
        ...user.capabilities,
        [cap]: nextEnabled,
      },
    };
    setUser(updated);
    saveSessionProfile(updated, rememberSession);
    void apiUpdateUserCapabilities({ [cap]: nextEnabled })
      .then((serverUser) => {
        setUser(serverUser);
        saveSessionProfile(serverUser, rememberSession);
      })
      .catch(() => undefined);
    const labelMap: Record<keyof UserCapabilities, string> = {
      buy: 'Buy Products',
      sell: 'Sell Products',
      offerServices: 'Offer Services',
      hireProviders: 'Hire Service Providers',
    };
    showToast(`${labelMap[cap]} ${nextEnabled ? 'activated' : 'paused'}`);
  };

  const handleToggleFavorite = (productId: string) => {
    setFavoriteIds((prev) => {
      const exists = prev.includes(productId);
      showToast(exists ? 'Removed product from favorites' : 'Product saved to favorites');
      return exists ? prev.filter((id) => id !== productId) : [...prev, productId];
    });
  };

  const handleToggleFavoriteService = (serviceId: string) => {
    setFavoriteServiceIds((prev) => {
      const exists = prev.includes(serviceId);
      showToast(exists ? 'Removed provider from favorites' : 'Service provider saved to favorites');
      return exists ? prev.filter((id) => id !== serviceId) : [...prev, serviceId];
    });
  };

  const handleAddToCart = (product: Product, quantity = 1) => {
    setCart((prev) => {
      const existing = prev.find((i) => i.product.id === product.id);
      if (existing) {
        return prev.map((i) =>
          i.product.id === product.id
            ? { ...i, quantity: Math.min(product.stock, i.quantity + quantity) }
            : i
        );
      }
      return [...prev, { product, quantity }];
    });
    showToast(`${product.title} added to cart`);
  };

  const handleUpdateCartQty = (productId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.product.id === productId
            ? { ...item, quantity: item.quantity + delta }
            : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  const handleRemoveCartItem = (productId: string) => {
    setCart((prev) => prev.filter((item) => item.product.id !== productId));
  };

  const handlePlaceOrder = (order: OrderRecord) => {
    setOrders((prev) => [order, ...prev]);
    setCart([]);
    pushNotification({
      title: `Order #${order.id} Confirmed`,
      message: `${order.items.length} item(s) scheduled for ${order.city} (${order.paymentMethod}).`,
      type: 'listing_update',
      linkTo: '/dashboard/customer',
    });
    showToast(`Order #${order.id} placed (demo)`);
  };

  const handleConfirmBooking = (booking: ServiceBooking) => {
    const matchedService = services.find((s) => s.id === booking.serviceId);
    const enriched: ServiceBooking = {
      ...booking,
      customerId: user?.id,
      providerOwnerId: matchedService?.ownerId,
    };
    setBookings((prev) => [enriched, ...prev]);
    pushNotification({
      title: `New Service Request (${enriched.id})`,
      message: `${enriched.providerName} requested for ${enriched.date} (${enriched.timeSlot}).`,
      type: 'service_request',
      linkTo: '/dashboard/bookings',
    });
    showToast(`Service request ${enriched.id} submitted (demo)`);
  };

  const handleUpdateBookingStatus = (bookingId: string, status: BookingStatus) => {
    const target = bookings.find((b) => b.id === bookingId);
    setBookings((prev) =>
      prev.map((b) => (b.id === bookingId ? { ...b, status } : b))
    );
    if (target) {
      if (status === 'Accepted') {
        pushNotification({
          title: `Booking Accepted (${target.id})`,
          message: `${target.serviceTitle} with ${target.providerName} was accepted for ${target.date}.`,
          type: 'booking_accepted',
          linkTo: '/dashboard/bookings',
        });
      } else if (status === 'Rejected') {
        pushNotification({
          title: `Booking Rejected (${target.id})`,
          message: `${target.serviceTitle} request (${target.id}) was marked Rejected.`,
          type: 'booking_rejected',
          linkTo: '/dashboard/bookings',
        });
      } else {
        pushNotification({
          title: `Booking ${status} (${target.id})`,
          message: `${target.serviceTitle} status updated to ${status}.`,
          type: 'listing_update',
          linkTo: '/dashboard/bookings',
        });
      }
    }
    showToast(`Booking ${bookingId} marked ${status}`);
  };

  const handleRecordEnquiry = (payload: SubmittedEnquiryPayload) => {
    const isProduct = payload.target.kind === 'seller' || payload.target.targetId?.startsWith('prod-');
    const newEnquiry: MarketplaceEnquiry = {
      id: `ENQ-${Math.floor(100 + Math.random() * 900)}`,
      kind: isProduct ? 'product' : 'service',
      targetId: payload.target.targetId || 'listing',
      targetTitle: payload.target.subjectTitle,
      recipientName: payload.target.recipientName,
      senderName: payload.senderName,
      senderPhone: payload.senderPhone,
      channel: payload.target.kind,
      locationLabel: payload.target.locationLabel,
      message: payload.message,
      status: 'Open',
      createdAt: 'Just now',
      senderUserId: user?.id,
    };
    setEnquiries((prev) => [newEnquiry, ...prev]);
    pushNotification({
      title: isProduct ? 'New Product Enquiry' : 'New Service Request Enquiry',
      message: `${payload.senderName} sent an enquiry about ${payload.target.subjectTitle}.`,
      type: isProduct ? 'product_enquiry' : 'service_request',
      linkTo: '/dashboard/customer',
    });
  };

  const handleReplyEnquiry = (enquiryId: string, replyNote: string) => {
    setEnquiries((prev) =>
      prev.map((e) => (e.id === enquiryId ? { ...e, replyNote, status: 'Replied' } : e))
    );
    showToast('Reply sent (demo)');
  };

  const handleCreateProduct = async (newProduct: Product, redirectToPublic = true) => {
    if (!user) {
      throw new Error('Please sign in to publish a product listing.');
    }

    const images =
      newProduct.galleryImages && newProduct.galleryImages.length > 0
        ? newProduct.galleryImages
        : newProduct.image
          ? [newProduct.image]
          : [];

    const saved = await apiCreateProduct({
      title: newProduct.title,
      description: newProduct.description,
      category: newProduct.category,
      condition: newProduct.condition,
      price: newProduct.price,
      stock: newProduct.stock,
      status: newProduct.status || 'Active',
      province: newProduct.province,
      city: newProduct.city,
      area: newProduct.area,
      latitude: newProduct.latitude ?? null,
      longitude: newProduct.longitude ?? null,
      mapAddress: newProduct.formattedAddress ?? newProduct.mapAddress ?? null,
      formattedAddress: newProduct.formattedAddress ?? newProduct.mapAddress ?? null,
      placeId: newProduct.placeId ?? null,
      locationVisibility: newProduct.locationVisibility ?? 'AREA_ONLY',
      specs: newProduct.specs,
      deliveryEstimate: newProduct.deliveryEstimate,
      sellerPhone: newProduct.sellerPhone || user.phone,
      images,
    });

    await Promise.all([refreshPublicMarketplace(), refreshSellerProducts()]);

    if (!user.capabilities.sell) {
      const updatedUser: UserAccount = {
        ...user,
        capabilities: { ...user.capabilities, sell: true },
      };
      setUser(updatedUser);
      saveSessionProfile(updatedUser, rememberSession);
    }

    pushNotification({
      title: 'Listing Published',
      message: `"${saved.title}" is now published (${saved.status ?? 'Active'} in ${saved.city}).`,
      type: 'listing_update',
      linkTo: '/dashboard/seller',
    });
    if (redirectToPublic) {
      setSelectedCity(saved.city);
      setSelectedArea('All Areas');
      navigate('/buy-sell');
    }
    showToast(`Published "${saved.title}" in ${saved.city}`);
  };

  const handleUpdateProduct = async (updated: Product) => {
    if (!user) {
      throw new Error('Please sign in to update this product listing.');
    }

    const images =
      updated.galleryImages && updated.galleryImages.length > 0
        ? updated.galleryImages
        : updated.image
          ? [updated.image]
          : undefined;

    const saved = await apiUpdateProduct(updated.id, {
      title: updated.title,
      description: updated.description,
      category: updated.category,
      condition: updated.condition,
      price: updated.price,
      stock: updated.stock,
      status: updated.status ?? 'Active',
      province: updated.province,
      city: updated.city,
      area: updated.area,
      latitude: updated.latitude ?? null,
      longitude: updated.longitude ?? null,
      mapAddress: updated.formattedAddress ?? updated.mapAddress ?? null,
      formattedAddress: updated.formattedAddress ?? updated.mapAddress ?? null,
      placeId: updated.placeId ?? null,
      locationVisibility: updated.locationVisibility ?? 'AREA_ONLY',
      ...(images && images.length > 0 ? { images } : {}),
    });

    await Promise.all([refreshPublicMarketplace(), refreshSellerProducts()]);

    pushNotification({
      title: 'Listing Updated',
      message: `"${saved.title}" updated (${saved.status ?? 'Active'}).`,
      type: 'listing_update',
      linkTo: '/dashboard/seller',
    });
    showToast(`Updated "${saved.title}"`);
  };

  const handleDeleteProduct = async (productId: string) => {
    if (!user) {
      throw new Error('Please sign in to delete this product listing.');
    }
    const removed = dbSellerProducts.find((p) => p.id === productId);
    await apiDeleteProduct(productId);
    await Promise.all([refreshPublicMarketplace(), refreshSellerProducts()]);
    if (removed) {
      pushNotification({
        title: 'Listing Deleted',
        message: `"${removed.title}" was removed from your seller listings.`,
        type: 'listing_update',
        linkTo: '/dashboard/seller',
      });
    }
    showToast('Product listing deleted');
  };

  const handleCreateService = async (newService: ServiceItem, redirectToPublic = true) => {
    if (!user) {
      throw new Error('Please sign in to publish a service listing.');
    }

    const images =
      newService.galleryImages && newService.galleryImages.length > 0
        ? newService.galleryImages
        : newService.image
          ? [newService.image]
          : [];

    const saved = await apiCreateService({
      title: newService.title,
      description: newService.description,
      categoryName: newService.categoryName,
      serviceGroup: newService.serviceGroup,
      startingPrice: newService.startingPrice,
      workingHours: newService.workingHours,
      availability: newService.availability,
      experienceYears: newService.experienceYears,
      phone: newService.phone || user.phone,
      responseTime: newService.responseTime,
      includedTasks: newService.includedTasks,
      province: newService.province,
      city: newService.city,
      area: newService.area,
      serviceAreas: newService.serviceAreas,
      latitude: newService.latitude ?? null,
      longitude: newService.longitude ?? null,
      mapAddress: newService.formattedAddress ?? newService.mapAddress ?? null,
      formattedAddress: newService.formattedAddress ?? newService.mapAddress ?? null,
      placeId: newService.placeId ?? null,
      locationVisibility: newService.locationVisibility ?? 'AREA_ONLY',
      coverageMode: newService.coverageMode ?? 'CUSTOMER_LOCATION',
      serviceRadiusKm: newService.serviceRadiusKm ?? 15,
      status: newService.status || 'Active',
      images,
    });

    await Promise.all([refreshPublicMarketplace(), refreshProviderServices()]);

    if (!user.capabilities.offerServices) {
      const updatedUser: UserAccount = {
        ...user,
        capabilities: { ...user.capabilities, offerServices: true },
      };
      setUser(updatedUser);
      saveSessionProfile(updatedUser, rememberSession);
    }

    pushNotification({
      title: 'Service Listing Added',
      message: `"${saved.title}" is saved and active in ${saved.city}.`,
      type: 'listing_update',
      linkTo: '/dashboard/provider',
    });
    if (redirectToPublic) {
      setSelectedCity(saved.city);
      setSelectedArea('All Areas');
      navigate('/services');
    }
    showToast(`Registered "${saved.title}" in ${saved.city}`);
  };

  const handleUpdateService = async (updated: ServiceItem) => {
    if (!user) {
      throw new Error('Please sign in to update this service listing.');
    }

    const images =
      updated.galleryImages && updated.galleryImages.length > 0
        ? updated.galleryImages
        : updated.image
          ? [updated.image]
          : undefined;

    const saved = await apiUpdateService(updated.id, {
      title: updated.title,
      description: updated.description,
      categoryName: updated.categoryName,
      serviceGroup: updated.serviceGroup,
      startingPrice: updated.startingPrice,
      workingHours: updated.workingHours,
      availability: updated.availability,
      province: updated.province,
      city: updated.city,
      area: updated.area,
      serviceAreas: updated.serviceAreas,
      latitude: updated.latitude ?? null,
      longitude: updated.longitude ?? null,
      mapAddress: updated.formattedAddress ?? updated.mapAddress ?? null,
      formattedAddress: updated.formattedAddress ?? updated.mapAddress ?? null,
      placeId: updated.placeId ?? null,
      locationVisibility: updated.locationVisibility ?? 'AREA_ONLY',
      coverageMode: updated.coverageMode ?? 'CUSTOMER_LOCATION',
      serviceRadiusKm: updated.serviceRadiusKm ?? 15,
      status: updated.status ?? 'Active',
      ...(images && images.length > 0 ? { images } : {}),
    });

    await Promise.all([refreshPublicMarketplace(), refreshProviderServices()]);

    pushNotification({
      title: 'Service Profile Updated',
      message: `"${saved.title}" details updated.`,
      type: 'listing_update',
      linkTo: '/dashboard/provider',
    });
    showToast(`Updated "${saved.title}"`);
  };

  const handleDeleteService = async (serviceId: string) => {
    if (!user) {
      throw new Error('Please sign in to delete this service listing.');
    }
    const removed = dbProviderServices.find((s) => s.id === serviceId);
    await apiDeleteService(serviceId);
    await Promise.all([refreshPublicMarketplace(), refreshProviderServices()]);
    if (removed) {
      pushNotification({
        title: 'Service Removed',
        message: `"${removed.title}" was removed from your provider listings.`,
        type: 'listing_update',
        linkTo: '/dashboard/provider',
      });
    }
    showToast('Service listing deleted');
  };

  const handleFocusSearch = () => {
    navigate('/search');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const products = useMemo(() => {
    const map = new Map<string, Product>();
    for (const p of [...dbSellerProducts, ...dbPublicProducts]) {
      if (!map.has(p.id)) map.set(p.id, p);
    }
    return Array.from(map.values());
  }, [dbSellerProducts, dbPublicProducts]);

  const services = useMemo(() => {
    const map = new Map<string, ServiceItem>();
    for (const s of [...dbProviderServices, ...dbPublicServices]) {
      if (!map.has(s.id)) map.set(s.id, s);
    }
    return Array.from(map.values());
  }, [dbProviderServices, dbPublicServices]);

  const publicProducts = useMemo(() => {
    const map = new Map<string, Product>();
    for (const p of dbPublicProducts) {
      if ((p.status ?? 'Active') === 'Active' && !map.has(p.id)) {
        map.set(p.id, p);
      }
    }
    return Array.from(map.values());
  }, [dbPublicProducts]);

  const publicServices = useMemo(() => {
    const map = new Map<string, ServiceItem>();
    for (const s of dbPublicServices) {
      if ((s.status ?? 'Active') === 'Active' && !map.has(s.id)) {
        map.set(s.id, s);
      }
    }
    return Array.from(map.values());
  }, [dbPublicServices]);

  const totalFavoritesCount = favoriteIds.length + favoriteServiceIds.length;
  const unreadNotifsCount = notifications.filter((n) => !n.read).length;
  const pendingBookingsCount = bookings.filter((b) => b.status === 'Pending').length;

  return (
    <>
      {gmpQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm flex items-center justify-center gap-3">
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
          <button
            type="button"
            onClick={() => setGmpQuotaExceeded(false)}
            className="text-xs font-bold text-amber-900 hover:text-amber-950 underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}
      <Routes>
      <Route
        element={
          <MainLayout
            selectedCity={selectedCity}
            onSelectCity={(city) => {
              setSelectedCity(city);
              setSelectedArea('All Areas');
            }}
            notifications={notifications}
            onMarkAllRead={() =>
              setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
            }
            onOpenSupport={(mode) => setSupportMode(mode)}
            onOpenProviderModal={handleOpenProviderModal}
            onOpenSellerModal={handleOpenSellerModal}
            onFocusSearch={handleFocusSearch}
            cart={cart}
            cartOpen={cartOpen}
            favoritesCount={totalFavoritesCount}
            onOpenCart={() => setCartOpen(true)}
            onCloseCart={() => setCartOpen(false)}
            onUpdateCartQty={handleUpdateCartQty}
            onRemoveCartItem={handleRemoveCartItem}
            onPlaceOrder={handlePlaceOrder}
            user={user}
            authMode={authMode}
            onOpenAuth={(mode) => setAuthMode(mode)}
            onCloseAuth={() => setAuthMode(null)}
            onAuthenticate={(account) => handleAuthenticate(account, true)}
            onLogout={handleLogout}
            activityOpen={activityOpen}
            onOpenActivity={() => setActivityOpen(true)}
            onCloseActivity={() => setActivityOpen(false)}
            orders={orders}
            bookings={bookings}
            contactService={contactService}
            onCloseContactService={() => setContactService(null)}
            onConfirmBooking={handleConfirmBooking}
            sellerModalOpen={sellerModalOpen}
            onCloseSellerModal={() => setSellerModalOpen(false)}
            onCreateProduct={(p) => handleCreateProduct(p, true)}
            providerModalOpen={providerModalOpen}
            onCloseProviderModal={() => setProviderModalOpen(false)}
            onCreateService={(s) => handleCreateService(s, true)}
            supportMode={supportMode}
            onCloseSupport={() => setSupportMode(null)}
            toastMessage={toastMessage}
            onDismissToast={() => setToastMessage(null)}
            onSocialClick={(network) =>
              showToast(`LocalMarket ${network} community page (demo link)`)
            }
            unreadMessagesCount={unreadMessagesCount}
          />
        }
      >
        <Route
          path="/"
          element={
            <HomePage
              products={publicProducts}
              loadingProducts={loadingPublicListings}
              onRefreshProducts={refreshPublicMarketplace}
              services={publicServices}
              loadingServices={loadingPublicListings}
              selectedCity={selectedCity}
              onSelectCity={(city) => {
                setSelectedCity(city);
                setSelectedArea('All Areas');
              }}
              selectedArea={selectedArea}
              onSelectArea={setSelectedArea}
              searchQuery={searchQuery}
              onSearchQueryChange={setSearchQuery}
              favoriteIds={favoriteIds}
              favoriteServiceIds={favoriteServiceIds}
              onToggleFavorite={handleToggleFavorite}
              onToggleFavoriteService={handleToggleFavoriteService}
              onAddToCart={(p) => handleAddToCart(p, 1)}
              onContactService={(s) => setContactService(s)}
              onOpenSellerModal={handleOpenSellerModal}
              onOpenProviderModal={handleOpenProviderModal}
              onOpenContactSupport={() => setSupportMode('contact')}
              searchInputRef={searchInputRef}
              user={user}
              buyerLocation={buyerLocation}
              onChangeBuyerLocation={handleChangeBuyerLocation}
            />
          }
        />

        <Route
          path="/login"
          element={
            <LoginPage
              defaultCity={selectedCity}
              onAuthenticate={handleAuthenticate}
            />
          }
        />

        <Route
          path="/signup"
          element={
            <SignupPage
              defaultCity={selectedCity}
              onAuthenticate={handleAuthenticate}
            />
          }
        />

        {/* Phase 3 Dashboards */}
        <Route
          path="/dashboard"
          element={
            <DashboardLayout
              user={user}
              authChecked={authChecked}
              unreadNotificationsCount={unreadNotifsCount}
              pendingBookingsCount={pendingBookingsCount}
              onLogout={handleLogout}
            />
          }
        >
          <Route
            index
            element={
              user ? (
                <DashboardOverviewPage
                  user={user}
                  onToggleCapability={handleToggleCapability}
                  favoritesCount={totalFavoritesCount}
                  orders={orders}
                  bookings={bookings}
                  enquiries={enquiries}
                  myProducts={dbSellerProducts}
                  myServices={dbProviderServices}
                  notifications={notifications}
                />
              ) : null
            }
          />
          <Route
            path="customer"
            element={
              user ? (
                <CustomerDashboardPage
                  user={user}
                  products={products}
                  services={services}
                  favoriteProductIds={favoriteIds}
                  favoriteServiceIds={favoriteServiceIds}
                  onToggleFavoriteProduct={handleToggleFavorite}
                  onToggleFavoriteService={handleToggleFavoriteService}
                  onAddToCart={(p) => handleAddToCart(p, 1)}
                  onContactService={(s) => setContactService(s)}
                  orders={orders}
                  bookings={bookings}
                  onUpdateBookingStatus={handleUpdateBookingStatus}
                  enquiries={enquiries}
                  notifications={notifications}
                  onMarkAllNotificationsRead={() =>
                    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
                  }
                  onToggleCapability={handleToggleCapability}
                />
              ) : null
            }
          />
          <Route
            path="seller"
            element={
              user ? (
                <SellerDashboardPage
                  user={user}
                  onActivateSellerCapability={() => handleToggleCapability('sell')}
                  products={dbSellerProducts}
                  loadingProducts={loadingSellerListings}
                  onRefreshProducts={refreshSellerProducts}
                  onCreateProduct={(p) => handleCreateProduct(p, false)}
                  onUpdateProduct={handleUpdateProduct}
                  onDeleteProduct={handleDeleteProduct}
                  enquiries={enquiries}
                  onReplyEnquiry={handleReplyEnquiry}
                />
              ) : null
            }
          />
          <Route
            path="provider"
            element={
              user ? (
                <ProviderDashboardPage
                  user={user}
                  onActivateProviderCapability={() => handleToggleCapability('offerServices')}
                  services={dbProviderServices}
                  loadingServices={loadingProviderListings}
                  onRefreshServices={refreshProviderServices}
                  onCreateService={(s) => handleCreateService(s, false)}
                  onUpdateService={handleUpdateService}
                  onDeleteService={handleDeleteService}
                  bookings={bookings}
                  onUpdateBookingStatus={handleUpdateBookingStatus}
                  enquiries={enquiries}
                  onReplyEnquiry={handleReplyEnquiry}
                />
              ) : null
            }
          />
          <Route
            path="bookings"
            element={
              user ? (
                <BookingsManagementPage
                  user={user}
                  bookings={bookings}
                  onUpdateBookingStatus={handleUpdateBookingStatus}
                />
              ) : null
            }
          />
          <Route
            path="notifications"
            element={
              user ? (
                <NotificationsPage
                  notifications={notifications}
                  onMarkRead={(id) =>
                    setNotifications((prev) =>
                      prev.map((n) => (n.id === id ? { ...n, read: true } : n))
                    )
                  }
                  onMarkAllRead={() =>
                    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
                  }
                />
              ) : null
            }
          />
          <Route
            path="profile"
            element={
              user ? (
                <AccountProfilePage
                  user={user}
                  onUpdateProfile={handleUpdateProfile}
                  onToggleCapability={handleToggleCapability}
                  onNotifyToast={showToast}
                />
              ) : null
            }
          />
        </Route>

        <Route
          path="/buy-sell"
          element={
            <BuySellPage
              products={publicProducts}
              loadingProducts={loadingPublicListings}
              onRefreshProducts={refreshPublicMarketplace}
              selectedCity={selectedCity}
              onSelectCity={setSelectedCity}
              favoriteIds={favoriteIds}
              onToggleFavorite={handleToggleFavorite}
              onAddToCart={(p) => handleAddToCart(p, 1)}
              onOpenSellerModal={handleOpenSellerModal}
              user={user}
              buyerLocation={buyerLocation}
              onChangeBuyerLocation={handleChangeBuyerLocation}
            />
          }
        />

        <Route
          path="/services"
          element={
            <ServicesPage
              services={publicServices}
              loadingServices={loadingPublicListings}
              onRefreshServices={refreshPublicMarketplace}
              selectedCity={selectedCity}
              onSelectCity={setSelectedCity}
              favoriteServiceIds={favoriteServiceIds}
              onToggleFavoriteService={handleToggleFavoriteService}
              onContactService={(s) => setContactService(s)}
              onOpenProviderModal={handleOpenProviderModal}
              user={user}
              buyerLocation={buyerLocation}
              onChangeBuyerLocation={handleChangeBuyerLocation}
            />
          }
        />

        <Route
          path="/categories"
          element={<CategoriesPage selectedCity={selectedCity} user={user} />}
        />

        <Route
          path="/categories/:slug"
          element={
            <CategorySlugPage
              products={publicProducts}
              services={publicServices}
              favoriteIds={favoriteIds}
              favoriteServiceIds={favoriteServiceIds}
              onToggleFavorite={handleToggleFavorite}
              onToggleFavoriteService={handleToggleFavoriteService}
              onAddToCart={(p) => handleAddToCart(p, 1)}
              onContactService={(s) => setContactService(s)}
              selectedCity={selectedCity}
              user={user}
            />
          }
        />

        <Route
          path="/search"
          element={
            <SearchResultsPage
              products={publicProducts}
              services={publicServices}
              favoriteIds={favoriteIds}
              favoriteServiceIds={favoriteServiceIds}
              onToggleFavorite={handleToggleFavorite}
              onToggleFavoriteService={handleToggleFavoriteService}
              onAddToCart={(p) => handleAddToCart(p, 1)}
              onContactService={(s) => setContactService(s)}
              user={user}
              buyerLocation={buyerLocation}
              onChangeBuyerLocation={handleChangeBuyerLocation}
            />
          }
        />

        <Route
          path="/favorites"
          element={
            <FavoritesPage
              products={publicProducts}
              services={publicServices}
              favoriteProductIds={favoriteIds}
              favoriteServiceIds={favoriteServiceIds}
              onToggleFavoriteProduct={handleToggleFavorite}
              onToggleFavoriteService={handleToggleFavoriteService}
              onAddToCart={(p) => handleAddToCart(p, 1)}
              onContactService={(s) => setContactService(s)}
            />
          }
        />

        <Route
          path="/messages"
          element={
            <MessagesPage
              user={user}
              onUnreadCountChange={setUnreadMessagesCount}
            />
          }
        />

        <Route
          path="/products/:id"
          element={
            <ProductDetailPage
              products={products}
              onRefreshProducts={refreshPublicMarketplace}
              favoriteIds={favoriteIds}
              onToggleFavorite={handleToggleFavorite}
              onAddToCart={handleAddToCart}
              onOpenCart={() => setCartOpen(true)}
              onRecordEnquiry={handleRecordEnquiry}
              user={user}
              buyerLocation={buyerLocation}
            />
          }
        />
        <Route
          path="/product/:id"
          element={
            <ProductDetailPage
              products={products}
              onRefreshProducts={refreshPublicMarketplace}
              favoriteIds={favoriteIds}
              onToggleFavorite={handleToggleFavorite}
              onAddToCart={handleAddToCart}
              onOpenCart={() => setCartOpen(true)}
              onRecordEnquiry={handleRecordEnquiry}
              user={user}
              buyerLocation={buyerLocation}
            />
          }
        />

        <Route
          path="/services/:id"
          element={
            <ServiceProfilePage
              services={services}
              onRefreshServices={refreshPublicMarketplace}
              favoriteServiceIds={favoriteServiceIds}
              onToggleFavoriteService={handleToggleFavoriteService}
              onContactService={(s) => setContactService(s)}
              onRecordEnquiry={handleRecordEnquiry}
              user={user}
              buyerLocation={buyerLocation}
            />
          }
        />
        <Route
          path="/service/:id"
          element={
            <ServiceProfilePage
              services={services}
              onRefreshServices={refreshPublicMarketplace}
              favoriteServiceIds={favoriteServiceIds}
              onToggleFavoriteService={handleToggleFavoriteService}
              onContactService={(s) => setContactService(s)}
              onRecordEnquiry={handleRecordEnquiry}
              user={user}
              buyerLocation={buyerLocation}
            />
          }
        />

        <Route
          path="/about"
          element={
            <AboutSection
              onOpenSeller={() => setSellerModalOpen(true)}
              onOpenProvider={() => setProviderModalOpen(true)}
            />
          }
        />

        <Route
          path="/admin-blueprint"
          element={
            <AdminDashboardBlueprintPage
              totalProducts={publicProducts.length}
              totalServices={publicServices.length}
            />
          }
        />

        <Route path="/admin/login" element={<AdminPortalPage />} />
        <Route path="/admin" element={<AdminPortalPage />} />
        <Route path="/admin/*" element={<AdminPortalPage />} />

        <Route path="/blog" element={<BlogSection />} />
        <Route path="/privacy" element={<PolicyPage kind="privacy" />} />
        <Route path="/terms" element={<PolicyPage kind="terms" />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
    </>
  );
}

export default function App() {
  return (
    <GoogleMapsProvider>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </GoogleMapsProvider>
  );
}
