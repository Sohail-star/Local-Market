import type { Product, ServiceItem } from '../types/marketplace';
import { notifyUserSessionExpired, refreshUserSessionOnce } from './authApi';

interface ApiEnvelope<T> {
  success: boolean;
  message: string;
  data?: T;
  errors?: { field?: string; message: string }[];
}

async function parseEnvelope<T>(res: Response): Promise<ApiEnvelope<T>> {
  try {
    return (await res.json()) as ApiEnvelope<T>;
  } catch {
    return {
      success: false,
      message:
        res.status === 413
          ? 'Uploaded images are too large. Please use smaller images (under 2 MB each).'
          : `Unexpected server response (${res.status}).`,
    };
  }
}

async function fetchWithAuthRetry(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const headers: HeadersInit = {
    'X-Requested-With': 'LocalMarket-Web',
    ...(init?.headers ?? {}),
  };

  const exec = () =>
    fetch(input, {
      ...init,
      headers,
      credentials: 'include',
      cache: 'no-store',
    });

  let res = await exec();

  if (res.status === 401) {
    const refreshedUser = await refreshUserSessionOnce();
    if (refreshedUser) {
      res = await exec();
    }
    if (res.status === 401) {
      notifyUserSessionExpired();
    }
  }

  return res;
}

function formatApiError(body: ApiEnvelope<unknown>, fallback: string): string {
  if (body.errors && body.errors.length > 0) {
    const first = body.errors[0];
    if (first?.message) return first.message;
  }
  return body.message || fallback;
}

/* ------------------------------------------------------------------ */
/* Products API (PostgreSQL-backed)                                   */
/* ------------------------------------------------------------------ */

export interface SaveProductPayload {
  title: string;
  description: string;
  category: string;
  condition: 'New' | 'Used';
  price: number;
  stock: number;
  status?: 'Active' | 'Paused' | 'Sold';
  province: string;
  city: string;
  area: string;
  latitude?: number | null;
  longitude?: number | null;
  mapAddress?: string | null;
  specs?: string[];
  deliveryEstimate?: string;
  sellerPhone?: string;
  images: string[];
}

export async function apiFetchPublicProducts(): Promise<Product[]> {
  const res = await fetch('/api/products', {
    method: 'GET',
    credentials: 'include',
    cache: 'no-store',
  });
  const body = await parseEnvelope<{ products: Product[] }>(res);
  if (!res.ok || !body.success || !body.data?.products) {
    throw new Error(formatApiError(body, 'Failed to load products from database.'));
  }
  return body.data.products;
}

export async function apiFetchProductById(productId: string): Promise<Product | null> {
  const res = await fetch(`/api/products/${encodeURIComponent(productId)}`, {
    method: 'GET',
    credentials: 'include',
    cache: 'no-store',
  });
  if (res.status === 404) {
    return null;
  }
  const body = await parseEnvelope<{ product: Product }>(res);
  if (!res.ok || !body.success || !body.data?.product) {
    throw new Error(formatApiError(body, 'Failed to load product from database.'));
  }
  return body.data.product;
}

export async function apiFetchSellerProducts(): Promise<Product[]> {
  const res = await fetchWithAuthRetry('/api/dashboard/seller/products', {
    method: 'GET',
  });
  const body = await parseEnvelope<{ products: Product[] }>(res);
  if (!res.ok || !body.success || !body.data?.products) {
    throw new Error(formatApiError(body, 'Failed to load your seller listings.'));
  }
  return body.data.products;
}

export async function apiCreateProduct(payload: SaveProductPayload): Promise<Product> {
  const res = await fetchWithAuthRetry('/api/products', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const body = await parseEnvelope<{ product: Product }>(res);
  if (!res.ok || !body.success || !body.data?.product) {
    throw new Error(formatApiError(body, 'Failed to publish product to database.'));
  }
  return body.data.product;
}

export async function apiUpdateProduct(
  productId: string,
  payload: Partial<SaveProductPayload>
): Promise<Product> {
  const res = await fetchWithAuthRetry(`/api/products/${encodeURIComponent(productId)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const body = await parseEnvelope<{ product: Product }>(res);
  if (!res.ok || !body.success || !body.data?.product) {
    throw new Error(formatApiError(body, 'Failed to update product in database.'));
  }
  return body.data.product;
}

export async function apiDeleteProduct(productId: string): Promise<void> {
  const res = await fetchWithAuthRetry(`/api/products/${encodeURIComponent(productId)}`, {
    method: 'DELETE',
  });
  const body = await parseEnvelope<{ id: string }>(res);
  if (!res.ok || !body.success) {
    throw new Error(formatApiError(body, 'Failed to delete product from database.'));
  }
}

/* ------------------------------------------------------------------ */
/* Services API (PostgreSQL-backed)                                   */
/* ------------------------------------------------------------------ */

export interface SaveServicePayload {
  title: string;
  description: string;
  categoryName: string;
  serviceGroup?: string;
  startingPrice: number;
  workingHours?: string;
  availability: string;
  experienceYears?: number;
  phone?: string;
  responseTime?: string;
  includedTasks?: string[];
  province: string;
  city: string;
  area: string;
  serviceAreas: string[];
  latitude?: number | null;
  longitude?: number | null;
  mapAddress?: string | null;
  status?: 'Active' | 'Paused';
  images: string[];
}

export async function apiFetchPublicServices(): Promise<ServiceItem[]> {
  const res = await fetch('/api/services', {
    method: 'GET',
    credentials: 'include',
    cache: 'no-store',
  });
  const body = await parseEnvelope<{ services: ServiceItem[] }>(res);
  if (!res.ok || !body.success || !body.data?.services) {
    throw new Error(formatApiError(body, 'Failed to load services from database.'));
  }
  return body.data.services;
}

export async function apiFetchServiceById(serviceId: string): Promise<ServiceItem | null> {
  const res = await fetch(`/api/services/${encodeURIComponent(serviceId)}`, {
    method: 'GET',
    credentials: 'include',
    cache: 'no-store',
  });
  if (res.status === 404) {
    return null;
  }
  const body = await parseEnvelope<{ service: ServiceItem }>(res);
  if (!res.ok || !body.success || !body.data?.service) {
    throw new Error(formatApiError(body, 'Failed to load service from database.'));
  }
  return body.data.service;
}

export async function apiFetchProviderServices(): Promise<ServiceItem[]> {
  const res = await fetchWithAuthRetry('/api/dashboard/provider/services', {
    method: 'GET',
  });
  const body = await parseEnvelope<{ services: ServiceItem[] }>(res);
  if (!res.ok || !body.success || !body.data?.services) {
    throw new Error(formatApiError(body, 'Failed to load your service listings.'));
  }
  return body.data.services;
}

export async function apiCreateService(payload: SaveServicePayload): Promise<ServiceItem> {
  const res = await fetchWithAuthRetry('/api/services', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const body = await parseEnvelope<{ service: ServiceItem }>(res);
  if (!res.ok || !body.success || !body.data?.service) {
    throw new Error(formatApiError(body, 'Failed to publish service to database.'));
  }
  return body.data.service;
}

export async function apiUpdateService(
  serviceId: string,
  payload: Partial<SaveServicePayload>
): Promise<ServiceItem> {
  const res = await fetchWithAuthRetry(`/api/services/${encodeURIComponent(serviceId)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const body = await parseEnvelope<{ service: ServiceItem }>(res);
  if (!res.ok || !body.success || !body.data?.service) {
    throw new Error(formatApiError(body, 'Failed to update service in database.'));
  }
  return body.data.service;
}

export async function apiDeleteService(serviceId: string): Promise<void> {
  const res = await fetchWithAuthRetry(`/api/services/${encodeURIComponent(serviceId)}`, {
    method: 'DELETE',
  });
  const body = await parseEnvelope<{ id: string }>(res);
  if (!res.ok || !body.success) {
    throw new Error(formatApiError(body, 'Failed to delete service from database.'));
  }
}
