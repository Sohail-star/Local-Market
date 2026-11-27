import type { UserAccount } from '../types/marketplace';

export type AdvertisementType =
  | 'GENERAL_ADVERTISEMENT'
  | 'PRODUCT_PROMOTION'
  | 'SERVICE_PROMOTION'
  | 'BUSINESS_PROMOTION'
  | 'SPONSORED_CATEGORY'
  | 'SPECIAL_CAMPAIGN'
  | 'HOMEPAGE_MAIN_BANNER'
  | 'PROMOTIONAL_BANNER'
  | 'CATEGORY_BANNER'
  | 'SPONSORED_SECTION'
  | 'FEATURED_CAMPAIGN';

export const PRIMARY_ADVERTISEMENT_TYPES: AdvertisementType[] = [
  'GENERAL_ADVERTISEMENT',
  'PRODUCT_PROMOTION',
  'SERVICE_PROMOTION',
  'BUSINESS_PROMOTION',
  'SPONSORED_CATEGORY',
  'SPECIAL_CAMPAIGN',
];

export type AdvertisementPlacement =
  | 'HOMEPAGE_TOP_CAROUSEL'
  | 'HOMEPAGE_PROMO_SECTION'
  | 'HOMEPAGE_BETWEEN_PRODUCTS'
  | 'MARKETPLACE_LISTING_SECTION'
  | 'SERVICES_SECTION'
  | 'CATEGORY_PAGE'
  | 'SEARCH_RESULTS_PAGE'
  | 'PRODUCT_DETAILS_PAGE'
  | 'SERVICE_DETAILS_PAGE';

export const ALL_ADVERTISEMENT_PLACEMENTS: AdvertisementPlacement[] = [
  'HOMEPAGE_TOP_CAROUSEL',
  'HOMEPAGE_PROMO_SECTION',
  'HOMEPAGE_BETWEEN_PRODUCTS',
  'MARKETPLACE_LISTING_SECTION',
  'SERVICES_SECTION',
  'CATEGORY_PAGE',
  'SEARCH_RESULTS_PAGE',
  'PRODUCT_DETAILS_PAGE',
  'SERVICE_DETAILS_PAGE',
];

export type AdvertisementStatus =
  | 'DRAFT'
  | 'PENDING'
  | 'APPROVED'
  | 'SCHEDULED'
  | 'ACTIVE'
  | 'PAUSED'
  | 'REJECTED'
  | 'EXPIRED'
  | 'ARCHIVED';

export type TargetAudience =
  | 'ALL_VISITORS'
  | 'BUYERS'
  | 'SELLERS'
  | 'SERVICE_PROVIDERS';

export const TARGET_AUDIENCE_OPTIONS: Array<{ value: TargetAudience; label: string }> = [
  { value: 'ALL_VISITORS', label: 'All Visitors' },
  { value: 'BUYERS', label: 'Buyers' },
  { value: 'SELLERS', label: 'Sellers' },
  { value: 'SERVICE_PROVIDERS', label: 'Service Providers' },
];

export interface PublicAdvertisement {
  id: string;
  title: string;
  description: string | null;
  fullDescription: string | null;
  advertiserName: string | null;
  imageUrl: string;
  mobileImageUrl: string | null;
  type: AdvertisementType;
  placement: AdvertisementPlacement;
  placements: AdvertisementPlacement[];
  targetCategory: string | null;
  destinationUrl: string;
  ctaText: string;
  startDate: string;
  endDate: string;
  priority: number;
  sortOrder: number;
  status: AdvertisementStatus;
}

export interface AdminAdvertisement extends PublicAdvertisement {
  advertiserContact: string | null;
  imageStorageKey: string | null;
  imageMimeType: string | null;
  imageSizeBytes: number | null;
  mobileImageStorageKey: string | null;
  targetAudiences: TargetAudience[];
  targetCities: string[];
  targetProvinces: string[];
  targetProductCategories: string[];
  targetServiceCategories: string[];
  rejectionReason: string | null;
  archivedAt: string | null;
  createdById: string;
  approvedById: string | null;
  approvedAt: string | null;
  createdAt: string;
  updatedAt: string;
  createdBy?: { id: string; fullName: string; email: string } | null;
  approvedBy?: { id: string; fullName: string; email: string } | null;
  impressions: number;
  clicks: number;
  ctr: number;
}

export interface AdvertisementAuditEntry {
  id: string;
  action: string;
  actorRoleCode: string;
  reason: string | null;
  createdAt: string;
  actor?: { id: string; fullName: string; email: string } | null;
}

export interface AdvertisementSummary {
  total: number;
  active: number;
  pending: number;
  scheduled: number;
  paused: number;
  draft: number;
  expired: number;
  rejected: number;
  archived: number;
  totalImpressions: number;
  totalClicks: number;
  overallCtr: number;
}

export interface AdminAdvertisementListResponse {
  advertisements: AdminAdvertisement[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
  summary: AdvertisementSummary;
}

export interface AdminAdvertisementDetailResponse {
  advertisement: AdminAdvertisement;
  auditLogs: AdvertisementAuditEntry[];
}

export interface AdminAdvertisementAnalyticsResponse {
  days: number;
  range: {
    from: string;
    to: string;
  };
  totals: {
    impressions: number;
    clicks: number;
    ctr: number;
  };
  daily: Array<{
    date: string;
    impressions: number;
    clicks: number;
    ctr: number;
  }>;
  weekly: Array<{
    weekStart: string;
    weekEnd: string;
    label: string;
    impressions: number;
    clicks: number;
    ctr: number;
  }>;
  monthly: Array<{
    month: string;
    impressions: number;
    clicks: number;
    ctr: number;
  }>;
  byPlacement: Array<{
    placement: AdvertisementPlacement;
    adCount: number;
    impressions: number;
    clicks: number;
    ctr: number;
  }>;
  byType: Array<{
    type: AdvertisementType;
    adCount: number;
    impressions: number;
    clicks: number;
    ctr: number;
  }>;
  byAdvertisement: Array<{
    id: string;
    title: string;
    advertiserName: string | null;
    placement: AdvertisementPlacement;
    placements: AdvertisementPlacement[];
    type: AdvertisementType;
    status: AdvertisementStatus;
    startDate: string;
    endDate: string;
    impressions: number;
    clicks: number;
    ctr: number;
  }>;
}

export interface UploadedAdImageResponse {
  imageUrl: string;
  imageStorageKey: string;
  imageMimeType: string;
  imageSizeBytes: number;
}

export interface AdvertisementFormPayload {
  title: string;
  description?: string | null;
  fullDescription?: string | null;
  advertiserName?: string | null;
  advertiserContact?: string | null;
  imageUrl: string;
  imageStorageKey?: string | null;
  imageMimeType?: string | null;
  imageSizeBytes?: number | null;
  mobileImageUrl?: string | null;
  mobileImageStorageKey?: string | null;
  type: AdvertisementType;
  placement?: AdvertisementPlacement;
  placements: AdvertisementPlacement[];
  targetCategory?: string | null;
  targetAudiences: TargetAudience[];
  targetCities: string[];
  targetProvinces: string[];
  targetProductCategories: string[];
  targetServiceCategories: string[];
  destinationUrl: string;
  ctaText: string;
  startDate: string;
  endDate: string;
  priority: number;
  sortOrder: number;
  status?: AdvertisementStatus;
}

export const ADVERTISEMENT_TYPE_LABELS: Record<AdvertisementType, string> = {
  GENERAL_ADVERTISEMENT: 'General Advertisement',
  PRODUCT_PROMOTION: 'Product Promotion',
  SERVICE_PROMOTION: 'Service Promotion',
  BUSINESS_PROMOTION: 'Business Promotion',
  SPONSORED_CATEGORY: 'Sponsored Category',
  SPECIAL_CAMPAIGN: 'Special Campaign',
  HOMEPAGE_MAIN_BANNER: 'Homepage Main Banner',
  PROMOTIONAL_BANNER: 'Promotional Banner',
  CATEGORY_BANNER: 'Category Banner',
  SPONSORED_SECTION: 'Sponsored Section',
  FEATURED_CAMPAIGN: 'Featured Campaign',
};

export const ADVERTISEMENT_PLACEMENT_LABELS: Record<AdvertisementPlacement, string> = {
  HOMEPAGE_TOP_CAROUSEL: 'Homepage Main Hero Banner',
  HOMEPAGE_PROMO_SECTION: 'Homepage Promotional Section',
  HOMEPAGE_BETWEEN_PRODUCTS: 'Homepage Between Product Sections',
  MARKETPLACE_LISTING_SECTION: 'Buy & Sell Page',
  SERVICES_SECTION: 'Services Page',
  CATEGORY_PAGE: 'Categories Page',
  SEARCH_RESULTS_PAGE: 'Search Results Page',
  PRODUCT_DETAILS_PAGE: 'Product Details Page',
  SERVICE_DETAILS_PAGE: 'Service Details Page',
};

export const ADVERTISEMENT_STATUS_LABELS: Record<AdvertisementStatus, string> = {
  DRAFT: 'Draft',
  PENDING: 'Pending',
  APPROVED: 'Approved',
  SCHEDULED: 'Scheduled',
  ACTIVE: 'Active',
  PAUSED: 'Paused',
  REJECTED: 'Rejected',
  EXPIRED: 'Expired',
  ARCHIVED: 'Archived',
};

export function deriveVisitorAudiences(user?: UserAccount | null): string | undefined {
  if (!user) return undefined;
  const list: TargetAudience[] = [];
  if (user.capabilities?.buy || user.capabilities?.hireProviders) list.push('BUYERS');
  if (user.capabilities?.sell) list.push('SELLERS');
  if (user.capabilities?.offerServices) list.push('SERVICE_PROVIDERS');
  return list.length > 0 ? list.join(',') : undefined;
}

function getAdVisitorSessionKey(): string {
  const storageKey = 'lm_ad_visitor_session';
  try {
    const existing = window.sessionStorage.getItem(storageKey);
    if (existing) return existing;
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
    window.sessionStorage.setItem(storageKey, generated);
    return generated;
  } catch {
    return 'anonymous-session';
  }
}

export function isInternalSafeRoute(url: string): boolean {
  const trimmed = url.trim();
  return trimmed.startsWith('/') && !trimmed.startsWith('//') && !/[\r\n\t]/.test(trimmed);
}

export function isExternalSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isSafeAdDestination(url: string): boolean {
  return isInternalSafeRoute(url) || isExternalSafeHttpUrl(url);
}

// =============================================================================
// Public Marketplace Advertisement API
// =============================================================================

export async function fetchPublicAdvertisements(
  params?: {
    placement?: AdvertisementPlacement;
    targetCategory?: string;
    productCategory?: string;
    serviceCategory?: string;
    city?: string;
    province?: string;
    audience?: string;
    limit?: number;
  },
  signal?: AbortSignal
): Promise<PublicAdvertisement[]> {
  const qs = new URLSearchParams();
  if (params?.placement) qs.set('placement', params.placement);
  if (params?.targetCategory) qs.set('targetCategory', params.targetCategory);
  if (params?.productCategory) qs.set('productCategory', params.productCategory);
  if (params?.serviceCategory) qs.set('serviceCategory', params.serviceCategory);
  if (params?.city && params.city !== 'All Cities') qs.set('city', params.city);
  if (params?.province && params.province !== 'All Provinces') qs.set('province', params.province);
  if (params?.audience) qs.set('audience', params.audience);
  if (params?.limit) qs.set('limit', String(params.limit));
  const query = qs.toString();
  const url = `/api/advertisements${query ? `?${query}` : ''}`;

  const runRequest = async (): Promise<PublicAdvertisement[] | null> => {
    const res = await fetch(url, {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
      headers: { Accept: 'application/json' },
      signal,
    });
    if (!res.ok) return null;
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.toLowerCase().includes('application/json')) {
      return null;
    }
    const json = await res.json().catch(() => null);
    if (!json || !Array.isArray(json?.data?.advertisements)) {
      return null;
    }
    return json.data.advertisements as PublicAdvertisement[];
  };

  try {
    const first = await runRequest();
    if (first !== null) return first;
    if (signal?.aborted) return [];
    // Single lightweight retry in case of a transient proxy or startup hiccup
    await new Promise((resolve) => window.setTimeout(resolve, 400));
    if (signal?.aborted) return [];
    const second = await runRequest();
    return second ?? [];
  } catch {
    return [];
  }
}

export async function trackAdvertisementImpression(
  adId: string,
  placement?: AdvertisementPlacement
): Promise<void> {
  try {
    await fetch(`/api/advertisements/${encodeURIComponent(adId)}/impression`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionKey: getAdVisitorSessionKey(),
        ...(placement ? { placement } : {}),
      }),
    });
  } catch {
    // Non-blocking telemetry failure
  }
}

export async function trackAdvertisementClick(
  adId: string,
  placement?: AdvertisementPlacement
): Promise<void> {
  try {
    await fetch(`/api/advertisements/${encodeURIComponent(adId)}/click`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionKey: getAdVisitorSessionKey(),
        ...(placement ? { placement } : {}),
      }),
      keepalive: true,
    });
  } catch {
    // Non-blocking telemetry failure
  }
}

// =============================================================================
// Admin Advertisement API (HTTP-only admin cookies + single-flight refresh)
// =============================================================================

let inFlightRefresh: Promise<boolean> | null = null;

async function refreshAdminSessionCookie(): Promise<boolean> {
  if (!inFlightRefresh) {
    inFlightRefresh = fetch('/api/admin/auth/refresh', {
      method: 'POST',
      credentials: 'include',
      cache: 'no-store',
      headers: { 'X-Requested-With': 'LocalMarket-Web' },
    })
      .then((res) => res.ok)
      .catch(() => false)
      .finally(() => {
        inFlightRefresh = null;
      });
  }
  return inFlightRefresh;
}

async function adminAdFetch<T>(
  url: string,
  options?: RequestInit,
  allowRetry = true
): Promise<T> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'LocalMarket-Web',
    ...(options?.body ? { 'Content-Type': 'application/json' } : {}),
    ...(options?.headers as Record<string, string> | undefined),
  };

  const response = await fetch(url, {
    credentials: 'include',
    cache: 'no-store',
    ...options,
    headers,
  });

  if (response.status === 401 && allowRetry) {
    const refreshed = await refreshAdminSessionCookie();
    if (refreshed) {
      return adminAdFetch<T>(url, options, false);
    }
  }

  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.success) {
    throw new Error(payload?.message || `Request failed (${response.status}).`);
  }
  return payload.data as T;
}

export async function fetchAdminAdvertisements(params?: {
  search?: string;
  status?: string;
  type?: string;
  placement?: string;
  dateFrom?: string;
  dateTo?: string;
  sortBy?: string;
  sortDir?: 'asc' | 'desc';
  page?: number;
  pageSize?: number;
}): Promise<AdminAdvertisementListResponse> {
  const qs = new URLSearchParams();
  if (params?.search) qs.set('search', params.search);
  if (params?.status) qs.set('status', params.status);
  if (params?.type) qs.set('type', params.type);
  if (params?.placement) qs.set('placement', params.placement);
  if (params?.dateFrom) qs.set('dateFrom', params.dateFrom);
  if (params?.dateTo) qs.set('dateTo', params.dateTo);
  if (params?.sortBy) qs.set('sortBy', params.sortBy);
  if (params?.sortDir) qs.set('sortDir', params.sortDir);
  if (params?.page) qs.set('page', String(params.page));
  if (params?.pageSize) qs.set('pageSize', String(params.pageSize));
  const query = qs.toString();
  return adminAdFetch<AdminAdvertisementListResponse>(
    `/api/admin/advertisements${query ? `?${query}` : ''}`
  );
}

export async function fetchAdminAdvertisementDetail(
  id: string
): Promise<AdminAdvertisementDetailResponse> {
  return adminAdFetch<AdminAdvertisementDetailResponse>(
    `/api/admin/advertisements/${encodeURIComponent(id)}`
  );
}

export async function fetchAdminAdvertisementAnalytics(params?: {
  days?: 7 | 14 | 30 | 90 | 365;
  from?: string;
  to?: string;
  placement?: string;
  type?: string;
  advertisementId?: string;
}): Promise<AdminAdvertisementAnalyticsResponse> {
  const qs = new URLSearchParams();
  if (params?.days) qs.set('days', String(params.days));
  if (params?.from) qs.set('from', params.from);
  if (params?.to) qs.set('to', params.to);
  if (params?.placement) qs.set('placement', params.placement);
  if (params?.type) qs.set('type', params.type);
  if (params?.advertisementId) qs.set('advertisementId', params.advertisementId);
  const query = qs.toString();
  return adminAdFetch<AdminAdvertisementAnalyticsResponse>(
    `/api/admin/advertisements/analytics${query ? `?${query}` : ''}`
  );
}

export async function downloadAdvertisementAnalyticsCsv(params?: {
  days?: 7 | 14 | 30 | 90 | 365;
  from?: string;
  to?: string;
  placement?: string;
  type?: string;
}): Promise<void> {
  const qs = new URLSearchParams();
  if (params?.days) qs.set('days', String(params.days));
  if (params?.from) qs.set('from', params.from);
  if (params?.to) qs.set('to', params.to);
  if (params?.placement) qs.set('placement', params.placement);
  if (params?.type) qs.set('type', params.type);
  const query = qs.toString();
  const url = `/api/admin/advertisements/analytics/export${query ? `?${query}` : ''}`;

  let response = await fetch(url, {
    credentials: 'include',
    cache: 'no-store',
    headers: { 'X-Requested-With': 'LocalMarket-Web' },
  });

  if (response.status === 401) {
    const refreshed = await refreshAdminSessionCookie();
    if (refreshed) {
      response = await fetch(url, {
        credentials: 'include',
        cache: 'no-store',
        headers: { 'X-Requested-With': 'LocalMarket-Web' },
      });
    }
  }

  if (!response.ok) {
    throw new Error('Failed to export advertisement analytics CSV.');
  }

  const blob = await response.blob();
  const disposition = response.headers.get('content-disposition') || '';
  const match = /filename="([^"]+)"/i.exec(disposition);
  const filename = match?.[1] || `localmarket-ad-analytics-${new Date().toISOString().slice(0, 10)}.csv`;

  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(objectUrl);
}

export async function uploadAdminAdvertisementImage(
  file: File
): Promise<UploadedAdImageResponse> {
  const allowed = ['image/jpeg', 'image/png', 'image/webp'];
  if (!allowed.includes(file.type)) {
    throw new Error('Only JPG, PNG, and WEBP banner images are allowed.');
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Banner image must be 5 MB or smaller.');
  }

  const fileData = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read selected image file.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });

  return adminAdFetch<UploadedAdImageResponse>('/api/admin/advertisements/upload', {
    method: 'POST',
    body: JSON.stringify({
      fileData,
      mimeType: file.type,
      fileName: file.name,
    }),
  });
}

export async function createAdminAdvertisement(
  payload: AdvertisementFormPayload
): Promise<{ advertisement: AdminAdvertisement }> {
  return adminAdFetch<{ advertisement: AdminAdvertisement }>('/api/admin/advertisements', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateAdminAdvertisement(
  id: string,
  payload: Partial<AdvertisementFormPayload>
): Promise<{ advertisement: AdminAdvertisement }> {
  return adminAdFetch<{ advertisement: AdminAdvertisement }>(
    `/api/admin/advertisements/${encodeURIComponent(id)}`,
    {
      method: 'PUT',
      body: JSON.stringify(payload),
    }
  );
}

export async function updateAdminAdvertisementStatus(
  id: string,
  status: AdvertisementStatus,
  reason?: string
): Promise<{ advertisement: AdminAdvertisement }> {
  return adminAdFetch<{ advertisement: AdminAdvertisement }>(
    `/api/admin/advertisements/${encodeURIComponent(id)}/status`,
    {
      method: 'PATCH',
      body: JSON.stringify({ status, ...(reason ? { reason } : {}) }),
    }
  );
}

export async function approveAdminAdvertisement(
  id: string
): Promise<{ advertisement: AdminAdvertisement }> {
  return adminAdFetch<{ advertisement: AdminAdvertisement }>(
    `/api/admin/advertisements/${encodeURIComponent(id)}/approve`,
    { method: 'POST' }
  );
}

export async function publishAdminAdvertisement(
  id: string
): Promise<{ advertisement: AdminAdvertisement }> {
  return adminAdFetch<{ advertisement: AdminAdvertisement }>(
    `/api/admin/advertisements/${encodeURIComponent(id)}/publish`,
    { method: 'POST' }
  );
}

export async function pauseAdminAdvertisement(
  id: string
): Promise<{ advertisement: AdminAdvertisement }> {
  return adminAdFetch<{ advertisement: AdminAdvertisement }>(
    `/api/admin/advertisements/${encodeURIComponent(id)}/pause`,
    { method: 'POST' }
  );
}

export async function resumeAdminAdvertisement(
  id: string
): Promise<{ advertisement: AdminAdvertisement }> {
  return adminAdFetch<{ advertisement: AdminAdvertisement }>(
    `/api/admin/advertisements/${encodeURIComponent(id)}/resume`,
    { method: 'POST' }
  );
}

export async function scheduleAdminAdvertisement(
  id: string,
  startDate: string,
  endDate: string
): Promise<{ advertisement: AdminAdvertisement }> {
  return adminAdFetch<{ advertisement: AdminAdvertisement }>(
    `/api/admin/advertisements/${encodeURIComponent(id)}/schedule`,
    {
      method: 'POST',
      body: JSON.stringify({ startDate, endDate }),
    }
  );
}

export async function duplicateAdminAdvertisement(
  id: string
): Promise<{ advertisement: AdminAdvertisement }> {
  return adminAdFetch<{ advertisement: AdminAdvertisement }>(
    `/api/admin/advertisements/${encodeURIComponent(id)}/duplicate`,
    { method: 'POST' }
  );
}

export async function archiveAdminAdvertisement(
  id: string
): Promise<{ advertisement: AdminAdvertisement }> {
  return adminAdFetch<{ advertisement: AdminAdvertisement }>(
    `/api/admin/advertisements/${encodeURIComponent(id)}/archive`,
    { method: 'POST' }
  );
}

export async function rejectAdminAdvertisement(
  id: string,
  reason: string
): Promise<{ advertisement: AdminAdvertisement }> {
  return adminAdFetch<{ advertisement: AdminAdvertisement }>(
    `/api/admin/advertisements/${encodeURIComponent(id)}/reject`,
    {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }
  );
}

export async function deleteAdminAdvertisement(id: string): Promise<{ deletedId: string }> {
  return adminAdFetch<{ deletedId: string }>(
    `/api/admin/advertisements/${encodeURIComponent(id)}`,
    { method: 'DELETE' }
  );
}
