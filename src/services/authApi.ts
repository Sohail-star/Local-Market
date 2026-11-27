import type { UserAccount, UserCapabilities } from '../types/marketplace';

interface ApiEnvelope<T> {
  success: boolean;
  message: string;
  data?: T;
  errors?: { field?: string; message: string }[];
}

async function parseJsonSafe<T>(res: Response): Promise<ApiEnvelope<T>> {
  try {
    return (await res.json()) as ApiEnvelope<T>;
  } catch {
    return {
      success: false,
      message: `Unexpected server response (${res.status}).`,
    };
  }
}

export const USER_SESSION_EXPIRED_EVENT = 'localmarket:user-session-expired';

export function notifyUserSessionExpired(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(USER_SESSION_EXPIRED_EVENT));
  }
}

let inFlightUserRefresh: Promise<UserAccount | null> | null = null;

export async function refreshUserSessionOnce(): Promise<UserAccount | null> {
  if (inFlightUserRefresh) {
    return inFlightUserRefresh;
  }

  inFlightUserRefresh = (async () => {
    try {
      const refreshRes = await fetch('/api/auth/refresh', {
        method: 'POST',
        credentials: 'include',
        cache: 'no-store',
        headers: { 'X-Requested-With': 'LocalMarket-Web' },
      });
      if (!refreshRes.ok) {
        return null;
      }
      const refreshBody = await parseJsonSafe<{ user: UserAccount }>(refreshRes);
      return refreshBody.data?.user ?? null;
    } catch {
      return null;
    } finally {
      inFlightUserRefresh = null;
    }
  })();

  return inFlightUserRefresh;
}

export async function apiRegisterUser(payload: {
  fullName: string;
  email: string;
  phone?: string;
  password: string;
  province?: string;
  city?: string;
  area?: string;
  avatarUrl?: string;
  capabilities?: UserCapabilities;
}): Promise<UserAccount> {
  const res = await fetch('/api/auth/register', {
    method: 'POST',
    credentials: 'include',
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'LocalMarket-Web',
    },
    body: JSON.stringify(payload),
  });
  const body = await parseJsonSafe<{ user: UserAccount }>(res);
  if (!res.ok || !body.success || !body.data?.user) {
    throw new Error(body.message || 'Registration failed.');
  }
  return body.data.user;
}

export async function apiLoginUser(identifier: string, password: string): Promise<UserAccount> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    credentials: 'include',
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'LocalMarket-Web',
    },
    body: JSON.stringify({ identifier, password }),
  });
  const body = await parseJsonSafe<{ user: UserAccount }>(res);
  if (!res.ok || !body.success || !body.data?.user) {
    throw new Error(body.message || 'Login failed.');
  }
  return body.data.user;
}

export async function apiFetchCurrentUser(): Promise<UserAccount | null> {
  const res = await fetch('/api/auth/me', {
    method: 'GET',
    credentials: 'include',
    cache: 'no-store',
    headers: { 'X-Requested-With': 'LocalMarket-Web' },
  });
  if (res.status === 401) {
    return refreshUserSessionOnce();
  }
  const body = await parseJsonSafe<{ user: UserAccount }>(res);
  if (!res.ok || !body.success || !body.data?.user) {
    return null;
  }
  return body.data.user;
}

export async function apiLogoutUser(): Promise<void> {
  await fetch('/api/auth/logout', {
    method: 'POST',
    credentials: 'include',
    cache: 'no-store',
    headers: { 'X-Requested-With': 'LocalMarket-Web' },
  }).catch(() => undefined);
}

export async function apiUpdateUserCapabilities(
  capabilities: Partial<UserCapabilities>
): Promise<UserAccount> {
  const exec = () =>
    fetch('/api/auth/capabilities', {
      method: 'PATCH',
      credentials: 'include',
      cache: 'no-store',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'LocalMarket-Web',
      },
      body: JSON.stringify(capabilities),
    });

  let res = await exec();
  if (res.status === 401) {
    const refreshedUser = await refreshUserSessionOnce();
    if (refreshedUser) {
      res = await exec();
    } else {
      notifyUserSessionExpired();
    }
  }

  const body = await parseJsonSafe<{ user: UserAccount }>(res);
  if (!res.ok || !body.success || !body.data?.user) {
    throw new Error(body.message || 'Failed to update account capabilities.');
  }
  return body.data.user;
}
