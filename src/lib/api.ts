import { AuthSession } from '../types/campus';

// Keep auth tokens strictly in JS memory (never localStorage/sessionStorage)
let memorySession: AuthSession | null = null;
let refreshPromise: Promise<AuthSession | null> | null = null;
let sessionListener: ((session: AuthSession | null) => void) | null = null;

export function setSessionListener(fn: (session: AuthSession | null) => void) {
  sessionListener = fn;
}

export function getSession(): AuthSession | null {
  return memorySession;
}

export function getToken(): string | null {
  return memorySession?.access_token ?? null;
}

export function saveSession(session: AuthSession) {
  memorySession = session;
  sessionListener?.(session);
}

export function clearSession() {
  memorySession = null;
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

async function refreshAccessToken(): Promise<AuthSession | null> {
  if (!memorySession?.refresh_token) return null;
  if (refreshPromise) return refreshPromise;

  const currentRefresh = memorySession.refresh_token;
  refreshPromise = (async () => {
    try {
      const res = await fetch('/api/auth/refresh', {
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
  const url = endpoint.startsWith('/api') ? endpoint : `/api${endpoint}`;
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
    throw new ApiError('Network connection failed. Please check that the server is running.', 0);
  }

  if (
    res.status === 401 &&
    allowRetry &&
    memorySession?.refresh_token &&
    !url.includes('/auth/login') &&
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

export function formatINR(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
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
