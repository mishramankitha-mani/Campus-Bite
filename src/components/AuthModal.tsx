import React, { useEffect, useState } from 'react';
import { X, LogIn, UserPlus, ShieldCheck } from 'lucide-react';
import { apiFetch, ApiError, saveSession } from '../lib/api';
import { AuthSession } from '../types/campus';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (session: AuthSession) => void;
}

const DEMO_ACCOUNTS = [
  {
    label: 'Customer',
    name: 'Aarav Sharma',
    email: 'customer@campus.demo',
    password: 'password123',
    note: 'Browse, checkout, track orders & run Gemini AI insights',
  },
  {
    label: 'Restaurant Owner',
    name: 'Priya Nair',
    email: 'owner@campus.demo',
    password: 'password123',
    note: 'Manage menus, kitchen queue, stats, reminders & refunds',
  },
  {
    label: 'Delivery Partner',
    name: 'Rohan Verma',
    email: 'delivery@campus.demo',
    password: 'password123',
    note: 'Pick up assigned orders & complete hostel deliveries',
  },
];

export function AuthModal({ isOpen, onClose, onSuccess }: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('customer@campus.demo');
  const [password, setPassword] = useState('password123');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const endpoint = mode === 'login' ? '/auth/login' : '/auth/register';
      const body =
        mode === 'login'
          ? { email, password }
          : { full_name: fullName, email, password };
      const session = await apiFetch<AuthSession>(endpoint, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      saveSession(session);
      onSuccess(session);
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  }

  async function handleQuickLogin(demoEmail: string, demoPassword: string) {
    setError(null);
    setLoading(true);
    try {
      const session = await apiFetch<AuthSession>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: demoEmail, password: demoPassword }),
      });
      saveSession(session);
      onSuccess(session);
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Demo login failed.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <h2 id="auth-modal-title" className="text-lg font-bold tracking-tight text-slate-900">
            {mode === 'login' ? 'Sign in to Campus Byte' : 'Create Student Account'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in dialog"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6">
          <div className="mb-5 flex rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`flex-1 rounded-md px-3 py-2 text-sm font-semibold transition-colors whitespace-nowrap ${
                mode === 'login'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setEmail('');
                setPassword('');
                setError(null);
              }}
              className={`flex-1 rounded-md px-3 py-2 text-sm font-semibold transition-colors whitespace-nowrap ${
                mode === 'register'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Register (Customer)
            </button>
          </div>

          {error && (
            <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div>
                <label htmlFor="auth-fullname" className="mb-1.5 block text-sm font-medium text-slate-700">
                  Full Name
                </label>
                <input
                  id="auth-fullname"
                  type="text"
                  required
                  minLength={2}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Mani Mishra"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition-colors focus:border-[#C81E1E]"
                />
              </div>
            )}

            <div>
              <label htmlFor="auth-email" className="mb-1.5 block text-sm font-medium text-slate-700">
                Campus Email
              </label>
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="student@campus.demo"
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition-colors focus:border-[#C81E1E]"
              />
            </div>

            <div>
              <label htmlFor="auth-password" className="mb-1.5 block text-sm font-medium text-slate-700">
                Password
              </label>
              <input
                id="auth-password"
                type="password"
                required
                minLength={mode === 'register' ? 8 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition-colors focus:border-[#C81E1E]"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#C81E1E] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#A61B1B] disabled:opacity-60"
            >
              {mode === 'login' ? <LogIn className="h-4 w-4" /> : <UserPlus className="h-4 w-4" />}
              <span>{loading ? 'Authenticating...' : mode === 'login' ? 'Sign In with JWT' : 'Create Customer Account'}</span>
            </button>
          </form>

          {mode === 'register' && (
            <p className="mt-3 flex items-center gap-1.5 text-xs text-slate-500">
              <ShieldCheck className="h-3.5 w-3.5 text-slate-400" />
              <span>Public registration enforces customer role strictly on the backend.</span>
            </p>
          )}

          <div className="mt-6 border-t border-slate-200 pt-5">
            <p className="mb-3 text-xs font-semibold text-slate-500">
              One-Click Capstone Demo Accounts (Password: password123)
            </p>
            <div className="space-y-2">
              {DEMO_ACCOUNTS.map((acct) => (
                <button
                  key={acct.email}
                  type="button"
                  disabled={loading}
                  onClick={() => handleQuickLogin(acct.email, acct.password)}
                  className="flex w-full items-center justify-between rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-left transition-colors hover:border-slate-300 hover:bg-slate-100"
                >
                  <div className="min-w-0 pr-3">
                    <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                      <span>{acct.label}</span>
                      <span className="text-slate-300">·</span>
                      <span className="font-mono text-xs font-normal text-slate-600">{acct.email}</span>
                    </div>
                    <p className="truncate text-xs text-slate-500">{acct.note}</p>
                  </div>
                  <span className="shrink-0 text-xs font-semibold text-[#C81E1E] whitespace-nowrap">
                    Sign In
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
