export type AdvertisementType =
  | 'HOMEPAGE_MAIN_BANNER'
  | 'PROMOTIONAL_BANNER'
  | 'CATEGORY_BANNER'
  | 'SPONSORED_SECTION'
  | 'FEATURED_CAMPAIGN';

export type AdvertisementPlacement =
  | 'HOMEPAGE_TOP_CAROUSEL'
  | 'HOMEPAGE_PROMO_SECTION'
  | 'CATEGORY_PAGE'
  | 'MARKETPLACE_LISTING_SECTION'
  | 'SERVICES_SECTION';

export type AdvertisementStatus =
  | 'DRAFT'
  | 'PENDING'
  | 'APPROVED'
  | 'SCHEDULED'
  | 'ACTIVE'
  | 'PAUSED'
  | 'REJECTED'
  | 'EXPIRED';

export interface PublicAdvertisement {
  id: string;
  title: string;
  description: string | null;
  imageUrl: string;
  type: AdvertisementType;
  placement: AdvertisementPlacement;
  targetCategory: string | null;
  destinationUrl: string;
  ctaText: string;
  startDate: string;
  endDate: string;
  priority: number;
  status: AdvertisementStatus;
}

export interface AdminAdvertisement extends PublicAdvertisement {
  imageStorageKey: string | null;
  imageMimeType: string | null;
  imageSizeBytes: number | null;
  rejectionReason: string | null;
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

export interface AdvertisementSummary {
  total: number;
  active: number;
  pending: number;
  scheduled: number;
  paused: number;
  draft: number;
  expired: number;
  rejected: number;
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

export interface AdminAdvertisementAnalyticsResponse {
  days: number;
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
  byAdvertisement: Array<{
    id: string;
    title: string;
    placement: AdvertisementPlacement;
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
  imageUrl: string;
  imageStorageKey?: string | null;
  imageMimeType?: string | null;
  imageSizeBytes?: number | null;
  type: AdvertisementType;
  placement: AdvertisementPlacement;
  targetCategory?: string | null;
  destinationUrl: string;
  ctaText: string;
  startDate: string;
  endDate: string;
  priority: number;
  status?: AdvertisementStatus;
}

export const ADVERTISEMENT_TYPE_LABELS: Record<AdvertisementType, string> = {
  HOMEPAGE_MAIN_BANNER: 'Homepage Main Banner',
  PROMOTIONAL_BANNER: 'Promotional Banner',
  CATEGORY_BANNER: 'Category Banner',
  SPONSORED_SECTION: 'Sponsored Section',
  FEATURED_CAMPAIGN: 'Featured Campaign',
};

export const ADVERTISEMENT_PLACEMENT_LABELS: Record<AdvertisementPlacement, string> = {
  HOMEPAGE_TOP_CAROUSEL: 'Homepage Top Carousel',
  HOMEPAGE_PROMO_SECTION: 'Homepage Promo Section',
  CATEGORY_PAGE: 'Category Page',
  MARKETPLACE_LISTING_SECTION: 'Marketplace Listing Section',
  SERVICES_SECTION: 'Services Section',
};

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
  return trimmed.startsWith('/') && !trimmed.startsWith('//');
}

export function isExternalSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

// =============================================================================
// Public Marketplace Advertisement API
// =============================================================================

export async function fetchPublicAdvertisements(params?: {
  placement?: AdvertisementPlacement;
  targetCategory?: string;
}): Promise<PublicAdvertisement[]> {
  const qs = new URLSearchParams();
  if (params?.placement) qs.set('placement', params.placement);
  if (params?.targetCategory) qs.set('targetCategory', params.targetCategory);
  const query = qs.toString();

  const res = await fetch(`/api/advertisements${query ? `?${query}` : ''}`, {
    method: 'GET',
    cache: 'no-store',
  });
  if (!res.ok) return [];
  const json = await res.json().catch(() => null);
  return Array.isArray(json?.data?.advertisements) ? json.data.advertisements : [];
}

export async function trackAdvertisementImpression(adId: string): Promise<void> {
  try {
    await fetch(`/api/advertisements/${encodeURIComponent(adId)}/impression`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionKey: getAdVisitorSessionKey() }),
    });
  } catch {
    // Non-blocking telemetry failure
  }
}

export async function trackAdvertisementClick(adId: string): Promise<void> {
  try {
    await fetch(`/api/advertisements/${encodeURIComponent(adId)}/click`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionKey: getAdVisitorSessionKey() }),
      keepalive: true,
    });
  } catch {
    // Non-blocking telemetry failure
  }
}

// =============================================================================
// Admin Advertisement API (HTTP-only admin cookies + refresh retry)
// =============================================================================

let inFlightRefresh: Promise<boolean> | null = null;

async function refreshAdminSessionCookie(): Promise<boolean> {
  if (!inFlightRefresh) {
    inFlightRefresh = fetch('/api/admin/auth/refresh', {
      method: 'POST',
      credentials: 'include',
      cache: 'no-store',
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
  page?: number;
  pageSize?: number;
}): Promise<AdminAdvertisementListResponse> {
  const qs = new URLSearchParams();
  if (params?.search) qs.set('search', params.search);
  if (params?.status) qs.set('status', params.status);
  if (params?.type) qs.set('type', params.type);
  if (params?.placement) qs.set('placement', params.placement);
  if (params?.page) qs.set('page', String(params.page));
  if (params?.pageSize) qs.set('pageSize', String(params.pageSize));
  const query = qs.toString();
  return adminAdFetch<AdminAdvertisementListResponse>(
    `/api/admin/advertisements${query ? `?${query}` : ''}`
  );
}

export async function fetchAdminAdvertisementAnalytics(
  days: 7 | 14 | 30 | 90 = 30
): Promise<AdminAdvertisementAnalyticsResponse> {
  return adminAdFetch<AdminAdvertisementAnalyticsResponse>(
    `/api/admin/advertisements/analytics?days=${days}`
  );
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
