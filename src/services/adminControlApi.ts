// =============================================================================
// LocalMarket Super Admin Control API Client
// Cookie-backed admin sessions with automatic refresh retry on 401
// =============================================================================

export type AdminRoleCode =
  | 'SUPER_ADMIN'
  | 'ADMIN'
  | 'MODERATOR'
  | 'SUPPORT'
  | 'SUPPORT_ADMIN'
  | 'CATALOG_ADMIN';

export interface AdminProfile {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  province: string;
  city: string;
  area: string;
  accountStatus: string;
  activeRole: AdminRoleCode;
  roles: AdminRoleCode[];
  permissions: string[];
  ordinaryCapabilities: {
    buy: boolean;
    sell: boolean;
    offerServices: boolean;
    hireProviders: boolean;
  };
  lastLoginAt: string | null;
}

export interface AdminSetupStatus {
  superAdminExists: boolean;
  oneTimeSetupAvailable: boolean;
}

export interface AdminOverviewData {
  kpis: {
    totalUsers: number;
    totalBuyers: number;
    totalSellers: number;
    totalServiceProviders: number;
    totalProducts: number;
    pendingProductApprovals: number;
    totalServices: number;
    totalOrders: number;
    totalBookings: number;
    totalCategories: number;
    activeAdministrators: number;
    reportedListings: number;
  };
  alerts: {
    pendingProductApprovals: number;
    pendingServiceApprovals: number;
    openReports: number;
    pendingAdvertisements: number;
    activeAdvertisements: number;
  };
  recentActivity: Array<{
    id: string;
    action: string;
    targetType: string;
    targetId: string;
    actorRoleCode: AdminRoleCode;
    actorName: string;
    actorEmail: string;
    reason: string | null;
    createdAt: string;
  }>;
  generatedAt: string;
}

export interface AdminAnalyticsData {
  rangeDays: number;
  since: string;
  dailySeries: Array<{
    date: string;
    users: number;
    products: number;
    services: number;
    orders: number;
    orderValuePkr: number;
    bookings: number;
  }>;
  categoryPerformance: {
    products: Array<{ id: string; name: string; groupName: string; count: number }>;
    services: Array<{ id: string; name: string; groupName: string; count: number }>;
  };
  ordersBreakdown: Array<{ status: string; count: number; grossValuePkr: number }>;
  bookingsBreakdown: Array<{ status: string; count: number; quotedValuePkr: number }>;
  reportStats: {
    byStatus: Array<{ status: string; count: number }>;
    byTargetType: Array<{ targetType: string; count: number }>;
  };
  moderationSummary: {
    products: Array<{ moderationStatus: string; count: number }>;
    services: Array<{ moderationStatus: string; count: number }>;
  };
  marketplaceActivity: {
    totalConversations: number;
    totalMessages: number;
    nonCancelledOrdersCount: number;
    nonCancelledOrderVolumePkr: number;
    volumeNote: string;
  };
}

export interface AdminAccountRow {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  province: string;
  city: string;
  area: string;
  accountStatus: string;
  lastLoginAt: string | null;
  createdAt: string;
  roles: AdminRoleCode[];
  capabilities: Array<{ capability: string; isEnabled: boolean }>;
}

export interface AdminSessionRecord {
  id: string;
  activeRoleCode: AdminRoleCode;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
  lastUsedAt: string;
  expiresAt: string;
  revokedAt: string | null;
}

export interface MarketplaceUserRow {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  province: string;
  city: string;
  area: string;
  accountStatus: string;
  isEmailVerified: boolean;
  isPhoneVerified: boolean;
  sellerVerified: boolean;
  providerVerified: boolean;
  createdAt: string;
  capabilities: Array<{ capability: string; isEnabled: boolean }>;
  adminRoles: AdminRoleCode[];
}

export interface AdminUserDetail extends MarketplaceUserRow {
  lastLoginAt: string | null;
  updatedAt: string;
  products: Array<{
    id: string;
    title: string;
    price: number;
    status: string;
    moderationStatus: string;
    city: string;
    categoryName: string;
    createdAt: string;
  }>;
  services: Array<{
    id: string;
    title: string;
    startingPrice: number;
    status: string;
    moderationStatus: string;
    city: string;
    ratingAverage: number;
    reviewCount: number;
    categoryName: string;
    createdAt: string;
  }>;
  orders: Array<{
    id: string;
    orderNumber: string;
    status: string;
    total: number;
    paymentMethod: string;
    createdAt: string;
  }>;
  customerBookings: Array<{
    id: string;
    bookingNumber: string;
    serviceTitleSnapshot: string;
    status: string;
    quotedPrice: number;
    scheduledDate: string;
    createdAt: string;
  }>;
  providerBookings: Array<{
    id: string;
    bookingNumber: string;
    serviceTitleSnapshot: string;
    customerNameSnapshot: string;
    status: string;
    quotedPrice: number;
    scheduledDate: string;
    createdAt: string;
  }>;
  reportsAgainst: Array<{
    id: string;
    reportNumber: string;
    reason: string;
    status: string;
    createdAt: string;
  }>;
  _count: {
    products: number;
    services: number;
    orders: number;
    customerBookings: number;
    providerBookings: number;
    filedReports: number;
    reportsAgainst: number;
  };
}

export interface AdminProviderRow {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  province: string;
  city: string;
  area: string;
  accountStatus: string;
  providerVerified: boolean;
  createdAt: string;
  lastLoginAt: string | null;
  maxExperienceYears: number;
  averageRating: number;
  totalReviews: number;
  serviceAreas: string[];
  serviceGroups: string[];
  servicesCount: number;
  bookingsCount: number;
  complaintsCount: number;
  servicesPreview: Array<{
    id: string;
    title: string;
    status: string;
    moderationStatus: string;
    experienceYears: number;
  }>;
}

export interface AdminProductRow {
  id: string;
  slug: string;
  title: string;
  description?: string;
  condition: 'NEW' | 'USED';
  price: number;
  originalPrice?: number | null;
  currency: string;
  badge: string | null;
  stock: number;
  deliveryEstimate?: string;
  province: string;
  city: string;
  area: string;
  status: 'ACTIVE' | 'PAUSED' | 'SOLD' | 'REMOVED';
  moderationStatus: 'APPROVED' | 'UNDER_REVIEW' | 'FLAGGED' | 'REMOVED';
  primaryImage: string | null;
  primaryImageUrl?: string | null;
  galleryImages?: string[];
  owner: {
    id: string;
    fullName: string;
    email: string;
    phone: string | null;
    sellerVerified: boolean;
  };
  category: { id: string; name: string; slug: string };
  createdAt: string;
  updatedAt: string;
}

export interface AdminServiceRow {
  id: string;
  slug: string;
  title: string;
  description?: string;
  serviceGroup: string;
  startingPrice: number;
  currency: string;
  availability: 'AVAILABLE_TODAY' | 'SAME_DAY_VISIT' | 'WEEKEND_AVAILABLE';
  workingHours: string;
  experienceYears?: number;
  responseTime?: string;
  contactPhone: string;
  province: string;
  city: string;
  primaryArea: string;
  status: 'ACTIVE' | 'PAUSED' | 'REMOVED';
  moderationStatus: 'APPROVED' | 'UNDER_REVIEW' | 'FLAGGED' | 'REMOVED';
  isFeatured: boolean;
  provider: {
    id: string;
    fullName: string;
    email: string;
    phone: string | null;
    providerVerified: boolean;
  };
  category: { id: string; name: string; slug: string };
  createdAt: string;
  updatedAt: string;
}

export interface AdminCategoryRow {
  id: string;
  name: string;
  slug: string;
  type: 'PRODUCT' | 'SERVICE';
  groupName: string;
  description: string | null;
  sortOrder: number;
  isActive: boolean;
  _count: { products: number; services: number };
}

export interface AdminLocationRow {
  id: string;
  province: string;
  city: string;
  areaName: string;
  isEnabled: boolean;
  sortOrder: number;
}

export interface AdminOrderRow {
  id: string;
  orderNumber: string;
  status: 'CONFIRMED_PREPARING_DISPATCH' | 'DISPATCHED' | 'DELIVERED' | 'CANCELLED';
  paymentMethod: 'CASH_ON_DELIVERY' | 'EASYPAISA' | 'JAZZCASH';
  paymentReference: string | null;
  currency: string;
  subtotal: number;
  deliveryFee: number;
  total: number;
  recipientName: string;
  recipientPhone: string;
  shippingProvince: string;
  shippingCity: string;
  shippingAddress: string;
  notes: string | null;
  deliveredAt: string | null;
  cancelledAt: string | null;
  createdAt: string;
  updatedAt: string;
  buyer: { id: string; fullName: string; email: string; phone: string | null; city: string };
  items: Array<{
    id: string;
    productId: string | null;
    productTitleSnapshot: string;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
    seller: { id: string; fullName: string; email: string; phone: string | null } | null;
  }>;
}

export interface AdminBookingRow {
  id: string;
  bookingNumber: string;
  serviceId: string;
  serviceTitleSnapshot: string;
  providerNameSnapshot: string;
  customerNameSnapshot: string;
  customerPhoneSnapshot: string;
  city: string;
  neighborhood: string;
  serviceAddress: string | null;
  scheduledDate: string;
  timeSlot: string;
  notes: string | null;
  quotedPrice: number;
  currency: string;
  status: 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'COMPLETED' | 'CANCELLED';
  providerResponseNote: string | null;
  cancelledByCustomer: boolean;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  customer: { id: string; fullName: string; email: string; phone: string | null };
  provider: { id: string; fullName: string; email: string; phone: string | null };
}

export interface AdminReportRow {
  id: string;
  reportNumber: string;
  targetType: 'PRODUCT' | 'SERVICE' | 'USER';
  targetProductId: string | null;
  targetServiceId: string | null;
  targetUserId: string | null;
  reason: string;
  details: string | null;
  status: 'OPEN' | 'INVESTIGATING' | 'RESOLVED' | 'DISMISSED';
  resolutionNote: string | null;
  resolvedAt: string | null;
  createdAt: string;
  reporter: { id: string; fullName: string; email: string };
  assignedAdmin: { id: string; fullName: string; email: string } | null;
  targetProduct?: { id: string; title: string; status: string; moderationStatus: string } | null;
  targetService?: { id: string; title: string; status: string; moderationStatus: string } | null;
  targetUser?: { id: string; fullName: string; email: string; accountStatus: string } | null;
}

export interface PlatformAnnouncementRow {
  id: string;
  title: string;
  message: string;
  audience: 'ALL' | 'BUYERS' | 'SELLERS' | 'PROVIDERS' | 'SPECIFIC_USER';
  targetUserId: string | null;
  category: string;
  deliveredCount: number;
  createdAt: string;
  createdBy: { id: string; fullName: string; email: string };
}

export interface PlatformSettingsData {
  websiteName: string;
  tagline: string;
  logoUrl: string;
  supportEmail: string;
  contactPhone: string;
  productModerationRequired: boolean;
  serviceModerationRequired: boolean;
  userRegistrationEnabled: boolean;
  maintenanceMode: boolean;
  maintenanceMessage: string;
  inAppNotificationsEnabled: boolean;
  marketplacePolicySummary: string;
}

export interface AdminAuditLogRow {
  id: string;
  actorUserId: string;
  actorRoleCode: AdminRoleCode;
  action: string;
  targetType: string;
  targetId: string;
  reason: string | null;
  previousState: Record<string, unknown> | null;
  newState: Record<string, unknown> | null;
  ipAddress: string | null;
  createdAt: string;
  actor: { id: string; fullName: string; email: string };
}

interface ApiEnvelope<T> {
  success: boolean;
  message: string;
  data?: T;
  error?: { message?: string };
}

let inFlightAdminRefresh: Promise<boolean> | null = null;

async function refreshAdminSessionOnce(): Promise<boolean> {
  if (inFlightAdminRefresh) {
    return inFlightAdminRefresh;
  }

  inFlightAdminRefresh = (async () => {
    try {
      const refreshRes = await fetch('/api/admin/auth/refresh', {
        method: 'POST',
        credentials: 'include',
        cache: 'no-store',
        headers: { 'X-Requested-With': 'LocalMarket-Web' },
      });
      return refreshRes.ok;
    } catch {
      return false;
    } finally {
      inFlightAdminRefresh = null;
    }
  })();

  return inFlightAdminRefresh;
}

async function rawAdminFetch<T>(
  path: string,
  options: RequestInit = {},
  allowRefreshRetry = true
): Promise<{ data: T; message: string }> {
  const response = await fetch(path, {
    ...options,
    credentials: 'include',
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'LocalMarket-Web',
      ...(options.headers ?? {}),
    },
  });

  if (response.status === 401 && allowRefreshRetry && !path.includes('/api/admin/auth/')) {
    const refreshed = await refreshAdminSessionOnce();
    if (refreshed) {
      return rawAdminFetch<T>(path, options, false);
    }
  }

  let payload: ApiEnvelope<T> | null = null;
  try {
    payload = (await response.json()) as ApiEnvelope<T>;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload?.success) {
    const msg =
      payload?.message ||
      payload?.error?.message ||
      `Request failed with status ${response.status}.`;
    throw new Error(msg);
  }

  return { data: payload.data as T, message: payload.message };
}

// =============================================================================
// Auth Endpoints
// =============================================================================

export async function apiGetAdminSetupStatus(): Promise<AdminSetupStatus> {
  const { data } = await rawAdminFetch<AdminSetupStatus>('/api/admin/auth/setup-status', {}, false);
  return data;
}

export async function apiAdminLogin(email: string, password: string): Promise<AdminProfile> {
  const { data } = await rawAdminFetch<{ admin: AdminProfile }>(
    '/api/admin/auth/login',
    { method: 'POST', body: JSON.stringify({ email, password }) },
    false
  );
  return data.admin;
}

export async function apiAdminMe(): Promise<AdminProfile> {
  const { data } = await rawAdminFetch<{ admin: AdminProfile }>('/api/admin/auth/me');
  return data.admin;
}

export async function apiAdminLogout(): Promise<void> {
  await rawAdminFetch<unknown>('/api/admin/auth/logout', { method: 'POST' }, false);
}

// =============================================================================
// Overview & Analytics
// =============================================================================

export async function apiGetAdminOverview(): Promise<AdminOverviewData> {
  const { data } = await rawAdminFetch<AdminOverviewData>('/api/admin/overview');
  return data;
}

export async function apiGetAdminAnalytics(days: number): Promise<AdminAnalyticsData> {
  const { data } = await rawAdminFetch<AdminAnalyticsData>(`/api/admin/analytics?days=${days}`);
  return data;
}

// =============================================================================
// Users & Service Providers
// =============================================================================

export async function apiListMarketplaceUsers(): Promise<MarketplaceUserRow[]> {
  const { data } = await rawAdminFetch<{ users: MarketplaceUserRow[] }>('/api/admin/users');
  return data.users;
}

export async function apiGetAdminUserDetail(userId: string): Promise<AdminUserDetail> {
  const { data } = await rawAdminFetch<{ user: AdminUserDetail }>(`/api/admin/users/${userId}`);
  return data.user;
}

export async function apiUpdateAdminUserProfile(
  userId: string,
  payload: {
    fullName?: string;
    phone?: string | null;
    province?: string;
    city?: string;
    area?: string;
    reason?: string;
  }
): Promise<string> {
  const { message } = await rawAdminFetch(`/api/admin/users/${userId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  return message;
}

export async function apiUpdateMarketplaceUserStatus(
  userId: string,
  accountStatus: 'ACTIVE' | 'SUSPENDED' | 'DEACTIVATED' | 'PENDING_VERIFICATION',
  reason: string
): Promise<string> {
  const { message } = await rawAdminFetch(`/api/admin/users/${userId}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ accountStatus, reason }),
  });
  return message;
}

export async function apiUpdateUserVerification(
  userId: string,
  payload: {
    sellerVerified?: boolean;
    providerVerified?: boolean;
    isPhoneVerified?: boolean;
    reason?: string;
  }
): Promise<string> {
  const { message } = await rawAdminFetch(`/api/admin/users/${userId}/verification`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  return message;
}

export async function apiListAdminProviders(params?: {
  search?: string;
  verified?: string;
  status?: string;
}): Promise<AdminProviderRow[]> {
  const qs = new URLSearchParams();
  if (params?.search) qs.set('search', params.search);
  if (params?.verified) qs.set('verified', params.verified);
  if (params?.status) qs.set('status', params.status);
  const query = qs.toString() ? `?${qs.toString()}` : '';
  const { data } = await rawAdminFetch<{ providers: AdminProviderRow[] }>(
    `/api/admin/providers${query}`
  );
  return data.providers;
}

// =============================================================================
// Products, Services, Categories & Locations
// =============================================================================

export async function apiListAdminProducts(
  search = '',
  status = 'ALL',
  page = 1,
  limit = 200
): Promise<AdminProductRow[]> {
  const qs = new URLSearchParams();
  if (search) qs.set('search', search);
  if (status && status !== 'ALL') qs.set('status', status);
  if (page > 1) qs.set('page', String(page));
  if (limit !== 150) qs.set('limit', String(limit));
  const query = qs.toString() ? `?${qs.toString()}` : '';
  const { data } = await rawAdminFetch<{ products: AdminProductRow[] }>(
    `/api/admin/marketplace/products${query}`
  );
  const seen = new Set<string>();
  const normalized: AdminProductRow[] = [];
  for (const item of data.products ?? []) {
    if (!item?.id || seen.has(item.id)) continue;
    seen.add(item.id);
    normalized.push({
      ...item,
      primaryImage: item.primaryImage ?? item.primaryImageUrl ?? null,
    });
  }
  return normalized;
}

export async function apiUpdateAdminProductStatus(
  productId: string,
  payload: Record<string, unknown>
): Promise<string> {
  const { message } = await rawAdminFetch(`/api/admin/marketplace/products/${productId}/status`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  return message;
}

export async function apiUpdateAdminProductDetails(
  productId: string,
  payload: Record<string, unknown>
): Promise<string> {
  const { message } = await rawAdminFetch(`/api/admin/marketplace/products/${productId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  return message;
}

export async function apiDeleteAdminProduct(productId: string): Promise<string> {
  const { message } = await rawAdminFetch(`/api/admin/marketplace/products/${productId}`, {
    method: 'DELETE',
  });
  return message;
}

export async function apiListAdminServices(search = '', status = 'ALL'): Promise<AdminServiceRow[]> {
  const qs = new URLSearchParams();
  if (search) qs.set('search', search);
  if (status && status !== 'ALL') qs.set('status', status);
  const query = qs.toString() ? `?${qs.toString()}` : '';
  const { data } = await rawAdminFetch<{ services: AdminServiceRow[] }>(
    `/api/admin/marketplace/services${query}`
  );
  return data.services;
}

export async function apiUpdateAdminServiceStatus(
  serviceId: string,
  payload: Record<string, unknown>
): Promise<string> {
  const { message } = await rawAdminFetch(`/api/admin/marketplace/services/${serviceId}/status`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  return message;
}

export async function apiUpdateAdminServiceDetails(
  serviceId: string,
  payload: Record<string, unknown>
): Promise<string> {
  const { message } = await rawAdminFetch(`/api/admin/marketplace/services/${serviceId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  return message;
}

export async function apiDeleteAdminService(serviceId: string): Promise<string> {
  const { message } = await rawAdminFetch(`/api/admin/marketplace/services/${serviceId}`, {
    method: 'DELETE',
  });
  return message;
}

export async function apiListAdminCategories(): Promise<AdminCategoryRow[]> {
  const { data } = await rawAdminFetch<{ categories: AdminCategoryRow[] }>(
    '/api/admin/marketplace/categories'
  );
  return data.categories;
}

export async function apiCreateAdminCategory(payload: {
  name: string;
  type: 'PRODUCT' | 'SERVICE';
  groupName: string;
  description?: string;
}): Promise<string> {
  const { message } = await rawAdminFetch('/api/admin/marketplace/categories', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return message;
}

export async function apiUpdateAdminCategory(
  id: string,
  payload: {
    name?: string;
    groupName?: string;
    description?: string;
    isActive?: boolean;
    sortOrder?: number;
    reason?: string;
  }
): Promise<string> {
  const { message } = await rawAdminFetch(`/api/admin/marketplace/categories/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  return message;
}

export async function apiDeleteAdminCategory(id: string): Promise<string> {
  const { message } = await rawAdminFetch(`/api/admin/marketplace/categories/${id}`, {
    method: 'DELETE',
  });
  return message;
}

export async function apiListAdminLocations(): Promise<AdminLocationRow[]> {
  const { data } = await rawAdminFetch<{ locations: AdminLocationRow[] }>(
    '/api/admin/marketplace/locations'
  );
  return data.locations;
}

export async function apiCreateAdminLocation(payload: {
  province: string;
  city: string;
  areaName: string;
}): Promise<string> {
  const { message } = await rawAdminFetch('/api/admin/marketplace/locations', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return message;
}

export async function apiUpdateAdminLocation(
  id: string,
  payload: { isEnabled?: boolean; reason?: string }
): Promise<string> {
  const { message } = await rawAdminFetch(`/api/admin/marketplace/locations/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  return message;
}

// =============================================================================
// Orders & Service Bookings
// =============================================================================

export async function apiListAdminOrders(params?: {
  search?: string;
  status?: string;
  dateFrom?: string;
  dateTo?: string;
}): Promise<AdminOrderRow[]> {
  const qs = new URLSearchParams();
  if (params?.search) qs.set('search', params.search);
  if (params?.status) qs.set('status', params.status);
  if (params?.dateFrom) qs.set('dateFrom', params.dateFrom);
  if (params?.dateTo) qs.set('dateTo', params.dateTo);
  const query = qs.toString() ? `?${qs.toString()}` : '';
  const { data } = await rawAdminFetch<{ orders: AdminOrderRow[] }>(`/api/admin/orders${query}`);
  return data.orders;
}

export async function apiUpdateAdminOrderStatus(
  orderId: string,
  status: AdminOrderRow['status'],
  adminNote: string
): Promise<string> {
  const { message } = await rawAdminFetch(`/api/admin/orders/${orderId}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status, adminNote }),
  });
  return message;
}

export async function apiListAdminBookings(params?: {
  search?: string;
  status?: string;
  dateFrom?: string;
  dateTo?: string;
}): Promise<AdminBookingRow[]> {
  const qs = new URLSearchParams();
  if (params?.search) qs.set('search', params.search);
  if (params?.status) qs.set('status', params.status);
  if (params?.dateFrom) qs.set('dateFrom', params.dateFrom);
  if (params?.dateTo) qs.set('dateTo', params.dateTo);
  const query = qs.toString() ? `?${qs.toString()}` : '';
  const { data } = await rawAdminFetch<{ bookings: AdminBookingRow[] }>(
    `/api/admin/bookings${query}`
  );
  return data.bookings;
}

export async function apiUpdateAdminBookingStatus(
  bookingId: string,
  status: AdminBookingRow['status'],
  adminNote: string
): Promise<string> {
  const { message } = await rawAdminFetch(`/api/admin/bookings/${bookingId}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status, adminNote }),
  });
  return message;
}

// =============================================================================
// Admin Accounts, Sessions, Reports, Announcements, Settings, Audit Logs
// =============================================================================

export async function apiListAdminAccounts(): Promise<AdminAccountRow[]> {
  const { data } = await rawAdminFetch<{ accounts: AdminAccountRow[] }>('/api/admin/accounts');
  return data.accounts;
}

export async function apiCreateOrPromoteAdmin(payload: {
  mode: 'create' | 'promote';
  email: string;
  roleCode: 'SUPER_ADMIN' | 'ADMIN' | 'MODERATOR' | 'SUPPORT';
  fullName?: string;
  phone?: string;
  password?: string;
  province?: string;
  city?: string;
  area?: string;
  reason?: string;
}): Promise<string> {
  const { message } = await rawAdminFetch('/api/admin/accounts', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return message;
}

export async function apiUpdateAdminRole(
  userId: string,
  roleCode: 'SUPER_ADMIN' | 'ADMIN' | 'MODERATOR' | 'SUPPORT',
  action: 'assign' | 'revoke',
  reason?: string
): Promise<string> {
  const { message } = await rawAdminFetch(`/api/admin/accounts/${userId}/roles`, {
    method: 'PATCH',
    body: JSON.stringify({ roleCode, action, reason }),
  });
  return message;
}

export async function apiUpdateAdminAccountStatus(
  userId: string,
  accountStatus: 'ACTIVE' | 'SUSPENDED' | 'DEACTIVATED' | 'PENDING_VERIFICATION',
  reason?: string
): Promise<string> {
  const { message } = await rawAdminFetch(`/api/admin/accounts/${userId}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ accountStatus, reason }),
  });
  return message;
}

export async function apiGetAdminAccountSessions(userId: string): Promise<{
  sessions: AdminSessionRecord[];
  recentActions: Array<{
    id: string;
    action: string;
    targetType: string;
    targetId: string;
    reason: string | null;
    createdAt: string;
  }>;
}> {
  const { data } = await rawAdminFetch<{
    sessions: AdminSessionRecord[];
    recentActions: Array<{
      id: string;
      action: string;
      targetType: string;
      targetId: string;
      reason: string | null;
      createdAt: string;
    }>;
  }>(`/api/admin/accounts/${userId}/sessions`);
  return data;
}

export async function apiListAdminReports(params?: {
  status?: string;
  targetType?: string;
  search?: string;
}): Promise<AdminReportRow[]> {
  const qs = new URLSearchParams();
  if (params?.status && params.status !== 'ALL') qs.set('status', params.status);
  if (params?.targetType && params.targetType !== 'ALL') qs.set('targetType', params.targetType);
  if (params?.search) qs.set('search', params.search);
  const query = qs.toString() ? `?${qs.toString()}` : '';
  const { data } = await rawAdminFetch<{ reports: AdminReportRow[] }>(`/api/admin/reports${query}`);
  return data.reports;
}

export async function apiUpdateAdminReport(
  reportId: string,
  payload: {
    status: AdminReportRow['status'];
    resolutionNote?: string;
    assignedAdminId?: string | null;
  }
): Promise<string> {
  const { message } = await rawAdminFetch(`/api/admin/reports/${reportId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  return message;
}

export async function apiListAnnouncements(): Promise<PlatformAnnouncementRow[]> {
  const { data } = await rawAdminFetch<{ announcements: PlatformAnnouncementRow[] }>(
    '/api/admin/announcements'
  );
  return data.announcements;
}

export async function apiCreateAnnouncement(payload: {
  title: string;
  message: string;
  audience: PlatformAnnouncementRow['audience'];
  targetUserId?: string;
  category: 'GENERAL' | 'POLICY' | 'MAINTENANCE' | 'SAFETY' | 'UPDATE';
  linkTo?: string;
}): Promise<string> {
  const { message } = await rawAdminFetch('/api/admin/announcements', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return message;
}

export async function apiGetPlatformSettings(): Promise<{
  settings: PlatformSettingsData;
  lastUpdatedAt: string | null;
  lastUpdatedBy: { id: string; fullName: string; email: string } | null;
}> {
  const { data } = await rawAdminFetch<{
    settings: PlatformSettingsData;
    lastUpdatedAt: string | null;
    lastUpdatedBy: { id: string; fullName: string; email: string } | null;
  }>('/api/admin/settings');
  return data;
}

export async function apiSavePlatformSettings(settings: PlatformSettingsData): Promise<string> {
  const { message } = await rawAdminFetch('/api/admin/settings', {
    method: 'PUT',
    body: JSON.stringify(settings),
  });
  return message;
}

export async function apiListAdminAuditLogs(params?: {
  search?: string;
  targetType?: string;
  actorRole?: string;
}): Promise<AdminAuditLogRow[]> {
  const qs = new URLSearchParams();
  if (params?.search) qs.set('search', params.search);
  if (params?.targetType && params.targetType !== 'ALL') qs.set('targetType', params.targetType);
  if (params?.actorRole && params.actorRole !== 'ALL') qs.set('actorRole', params.actorRole);
  const query = qs.toString() ? `?${qs.toString()}` : '';
  const { data } = await rawAdminFetch<{ logs: AdminAuditLogRow[] }>(
    `/api/admin/audit-logs${query}`
  );
  return data.logs;
}
