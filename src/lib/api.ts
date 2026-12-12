import { AuthSession, User } from '../types/campus';

const SESSION_STORAGE_KEY = 'campus_byte_session_v1';

// Configurable API base URL:
// - Reads VITE_API_BASE_URL (e.g., http://localhost:8000 locally or Render HTTPS URL in production).
// - Defaults to http://localhost:8000 so the Vite frontend always targets FastAPI.
const rawBaseUrl = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim();
export const API_BASE_URL = rawBaseUrl ? rawBaseUrl.replace(/\/+$/, '') : 'http://localhost:8000';

// Classroom MVP session persistence in localStorage (note: production apps should prefer HttpOnly cookies).
function readStoredSession(): AuthSession | null {
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthSession;
    if (!parsed?.access_token || !parsed?.user) return null;
    return parsed;
  } catch {
    return null;
  }
}

let currentSession: AuthSession | null = typeof window !== 'undefined' ? readStoredSession() : null;
let refreshPromise: Promise<AuthSession | null> | null = null;
let sessionListener: ((session: AuthSession | null) => void) | null = null;

export function setSessionListener(fn: (session: AuthSession | null) => void) {
  sessionListener = fn;
}

export function getSession(): AuthSession | null {
  return currentSession;
}

export function getToken(): string | null {
  return currentSession?.access_token ?? null;
}

export function getRefreshToken(): string | null {
  return currentSession?.refresh_token ?? null;
}

export function saveSession(session: AuthSession) {
  currentSession = session;
  try {
    window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage quota errors
  }
  sessionListener?.(session);
}

export function clearSession() {
  currentSession = null;
  try {
    window.localStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
  sessionListener?.(null);
}

export class ApiError extends Error {
  status: number;
  retryAfter?: string | null;

  constructor(message: string, status: number, retryAfter?: string | null) {
    super(message);
    this.status = status;
    this.retryAfter = retryAfter;
  }
}

function buildApiUrl(endpoint: string): string {
  if (/^https?:\/\//i.test(endpoint)) return endpoint;
  const cleanPath = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  return `${API_BASE_URL}${cleanPath}`;
}

export async function refreshAccessToken(): Promise<AuthSession | null> {
  const currentRefresh = getRefreshToken();
  if (!currentRefresh) return null;
  if (refreshPromise) return refreshPromise;

  refreshPromise = (async () => {
    try {
      const res = await fetch(buildApiUrl('/auth/refresh'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: currentRefresh }),
      });
      if (!res.ok) {
        clearSession();
        return null;
      }
      const nextSession = (await res.json()) as AuthSession;
      saveSession(nextSession);
      return nextSession;
    } catch {
      clearSession();
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

export async function apiFetch<T>(
  endpoint: string,
  options: RequestInit = {},
  allowRetry = true
): Promise<T> {
  const url = buildApiUrl(endpoint);
  const headers = new Headers(options.headers || {});
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const token = getToken();
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  let res: Response;
  try {
    res = await fetch(url, { ...options, headers });
  } catch {
    throw new ApiError('Network connection failed. Please check that the backend server is running.', 0);
  }

  if (
    res.status === 401 &&
    allowRetry &&
    getRefreshToken() &&
    !url.includes('/auth/login') &&
    !url.includes('/auth/register') &&
    !url.includes('/auth/refresh')
  ) {
    const refreshed = await refreshAccessToken();
    if (refreshed) {
      headers.set('Authorization', `Bearer ${refreshed.access_token}`);
      return apiFetch<T>(endpoint, { ...options, headers }, false);
    }
  }

  let data: unknown = null;
  const text = await res.text();
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { detail: text };
    }
  }

  if (!res.ok) {
    const detail =
      typeof data === 'object' && data !== null && 'detail' in data
        ? String((data as { detail: unknown }).detail)
        : `Request failed with status ${res.status}`;
    throw new ApiError(detail, res.status, res.headers.get('Retry-After'));
  }

  return data as T;
}

export const fetchData = apiFetch;

export async function getCurrentUser(): Promise<User | null> {
  if (!getToken()) return null;
  try {
    const user = await apiFetch<User>('/auth/me');
    if (currentSession) {
      saveSession({ ...currentSession, user });
    }
    return user;
  } catch {
    clearSession();
    return null;
  }
}

export function formatINR(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

export function formatRelativeTime(iso: string): string {
  const diffSec = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  return `${diffDays}d ago`;
}

export function formatOrderStatus(status: string): string {
  const map: Record<string, string> = {
    placed: 'Placed',
    accepted: 'Accepted',
    preparing: 'Preparing',
    ready: 'Ready for Pickup',
    assigned: 'Rider Assigned',
    out_for_delivery: 'Out for Delivery',
    delivered: 'Delivered',
    cancelled: 'Cancelled',
  };
  return map[status] || status;
}

export function getStatusTone(status: string): string {
  switch (status) {
    case 'delivered':
      return 'text-[#15803D] bg-[#F0FDF4] border-[#BBF7D0]';
    case 'cancelled':
      return 'text-[#B91C1C] bg-[#FEF2F2] border-[#FECACA]';
    case 'out_for_delivery':
    case 'assigned':
      return 'text-[#1D4ED8] bg-[#EFF6FF] border-[#BFDBFE]';
    case 'preparing':
    case 'ready':
    case 'accepted':
      return 'text-[#B45309] bg-[#FFFBEB] border-[#FDE68A]';
    default:
      return 'text-[#334155] bg-[#F1F5F9] border-[#CBD5E1]';
  }
}
