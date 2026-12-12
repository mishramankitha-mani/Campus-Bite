import React, { useEffect, useState } from 'react';
import { LogOut, ShoppingBag, Sparkles, UserCircle2 } from 'lucide-react';
import {
  apiFetch,
  clearSession,
  getCurrentUser,
  getRefreshToken,
  getSession,
  saveSession,
  setSessionListener,
} from './lib/api';
import { AuthSession, CartEntry, MenuItem, Restaurant } from './types/campus';
import { AuthModal } from './components/AuthModal';
import { StorefrontView } from './components/StorefrontView';
import { AIConciergeView } from './components/AIConciergeView';
import { CustomerDashboard } from './components/CustomerDashboard';
import {
  DeliverySubTab,
  OperationsDashboard,
  OwnerSubTab,
} from './components/OperationsDashboard';

type ActiveView = 'storefront' | 'ai' | 'orders' | 'operations';

const CART_STORAGE_KEY = 'campus_byte_cart_v1';

function loadInitialCart(): CartEntry[] {
  try {
    const raw = window.localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [activeView, setActiveView] = useState<ActiveView>('storefront');
  const [ownerSubTab, setOwnerSubTab] = useState<OwnerSubTab>('orders');
  const [deliverySubTab, setDeliverySubTab] = useState<DeliverySubTab>('active');
  const [selectedRestaurant, setSelectedRestaurant] = useState<Restaurant | null>(null);
  const [session, setSession] = useState<AuthSession | null>(() => getSession());
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const [cart, setCart] = useState<CartEntry[]>(() => loadInitialCart());
  const [cartOpen, setCartOpen] = useState(false);
  const [cartSwitchNotice, setCartSwitchNotice] = useState<string | null>(null);

  useEffect(() => {
    setSessionListener((next) => setSession(next));
    if (getSession()) {
      void getCurrentUser();
    }
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // Ignore storage quota errors
    }
  }, [cart]);

  const user = session?.user ?? null;
  const totalCartItems = cart.reduce((sum, entry) => sum + entry.quantity, 0);

  // Enforce strict role-based workspace view whenever authenticated role changes
  useEffect(() => {
    if (!user) return;
    if (user.role === 'owner' || user.role === 'delivery') {
      setActiveView('operations');
      setCartOpen(false);
    } else if (user.role === 'customer' && activeView === 'operations') {
      setActiveView('storefront');
    }
  }, [user?.id, user?.role]);

  function handleAddToCart(item: MenuItem, restaurant: Restaurant) {
    if (!item.is_available || !restaurant.is_open) return;
    if (cart.length > 0 && cart[0].restaurant.id !== restaurant.id) {
      setCart([{ menuItem: item, restaurant, quantity: 1 }]);
      setCartSwitchNotice(
        `Your cart had dishes from ${cart[0].restaurant.name}, so it was replaced with ${restaurant.name}.`
      );
      return;
    }
    setCartSwitchNotice(null);
    setCart((prev) => {
      const existing = prev.find((c) => c.menuItem.id === item.id);
      if (existing) {
        return prev.map((c) =>
          c.menuItem.id === item.id ? { ...c, quantity: c.quantity + 1 } : c
        );
      }
      return [...prev, { menuItem: item, restaurant, quantity: 1 }];
    });
  }

  function handleUpdateQty(menuItemId: number, delta: number) {
    setCart((prev) =>
      prev
        .map((c) => (c.menuItem.id === menuItemId ? { ...c, quantity: c.quantity + delta } : c))
        .filter((c) => c.quantity > 0)
    );
  }

  function handleRemoveFromCart(menuItemId: number) {
    setCart((prev) => prev.filter((c) => c.menuItem.id !== menuItemId));
  }

  async function handleLogout() {
    try {
      await apiFetch('/auth/logout', {
        method: 'POST',
        body: JSON.stringify({ refresh_token: getRefreshToken() }),
      });
    } catch {
      // Clear local session even if token already expired
    } finally {
      clearSession();
      setCart([]);
      setCartSwitchNotice(null);
      setSelectedRestaurant(null);
      setActiveView('storefront');
    }
  }

  async function quickSwitchRole(role: 'customer' | 'owner' | 'delivery') {
    const emailMap = {
      customer: 'customer@campus.demo',
      owner: 'owner@campus.demo',
      delivery: 'delivery@campus.demo',
    };
    const next = await apiFetch<AuthSession>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: emailMap[role], password: 'password123' }),
    });
    saveSession(next);
    if (next.user.role === 'owner') {
      setOwnerSubTab('orders');
      setActiveView('operations');
    } else if (next.user.role === 'delivery') {
      setDeliverySubTab('active');
      setActiveView('operations');
    } else {
      setActiveView('storefront');
    }
  }

  const roleLabel =
    user?.role === 'owner'
      ? 'Restaurant Owner'
      : user?.role === 'delivery'
      ? 'Delivery Partner'
      : 'Customer';

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F9FA] text-[#0F172A]">
      {/* Strict 3-Zone Top Bar Ribbon */}
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-3 px-4 py-3.5 sm:gap-8 sm:px-6 lg:px-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => {
              if (user?.role === 'owner' || user?.role === 'delivery') {
                setActiveView('operations');
              } else {
                setSelectedRestaurant(null);
                setActiveView('storefront');
              }
            }}
            className="text-lg font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            Campus Byte
          </button>

          {/* Zone 2: Top Ribbon Navigation (AI Suggestions prominent on top ribbon) */}
          <nav
            aria-label="Primary navigation"
            className="flex min-w-0 items-center gap-4 overflow-x-auto sm:gap-8"
          >
            {!user && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedRestaurant(null);
                    setActiveView('storefront');
                  }}
                  className={`border-b-2 py-1 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    activeView === 'storefront'
                      ? 'border-[#C81E1E] text-slate-900'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Restaurants
                </button>
                <button
                  type="button"
                  onClick={() => setActiveView('ai')}
                  className={`inline-flex items-center gap-1.5 border-b-2 py-1 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    activeView === 'ai'
                      ? 'border-[#C81E1E] text-[#C81E1E]'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Sparkles className="h-3.5 w-3.5 text-[#C81E1E]" />
                  <span>AI Suggestions</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveView('operations')}
                  className={`border-b-2 py-1 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    activeView === 'operations'
                      ? 'border-[#C81E1E] text-slate-900'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Partner Portal
                </button>
              </>
            )}

            {user?.role === 'customer' && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedRestaurant(null);
                    setActiveView('storefront');
                  }}
                  className={`border-b-2 py-1 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    activeView === 'storefront'
                      ? 'border-[#C81E1E] text-slate-900'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Restaurants
                </button>
                <button
                  type="button"
                  onClick={() => setActiveView('ai')}
                  className={`inline-flex items-center gap-1.5 border-b-2 py-1 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    activeView === 'ai'
                      ? 'border-[#C81E1E] text-[#C81E1E]'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Sparkles className="h-3.5 w-3.5 text-[#C81E1E]" />
                  <span>AI Suggestions</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveView('orders')}
                  className={`border-b-2 py-1 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    activeView === 'orders'
                      ? 'border-[#C81E1E] text-slate-900'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  My Orders
                </button>
              </>
            )}

            {user?.role === 'owner' && (
              <>
                {(
                  [
                    { id: 'orders', label: 'Order Queue' },
                    { id: 'menu', label: 'Manage Menu' },
                    { id: 'reminders', label: 'Reminders' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveView('operations');
                      setOwnerSubTab(item.id);
                    }}
                    className={`border-b-2 py-1 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      ownerSubTab === item.id
                        ? 'border-[#C81E1E] text-slate-900'
                        : 'border-transparent text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </>
            )}

            {user?.role === 'delivery' && (
              <>
                {(
                  [
                    { id: 'active', label: 'Active Deliveries' },
                    { id: 'history', label: 'Completed History' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveView('operations');
                      setDeliverySubTab(item.id);
                    }}
                    className={`border-b-2 py-1 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      deliverySubTab === item.id
                        ? 'border-[#C81E1E] text-slate-900'
                        : 'border-transparent text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </>
            )}
          </nav>

          {/* Zone 3: 1 Primary Action Button */}
          <div className="shrink-0">
            {!user ? (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="rounded-lg bg-[#C81E1E] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#A61B1B] whitespace-nowrap shrink-0"
              >
                Sign In
              </button>
            ) : user.role === 'customer' ? (
              <button
                type="button"
                onClick={() => {
                  setActiveView('storefront');
                  setCartOpen(true);
                }}
                className="inline-flex items-center gap-2 rounded-lg bg-[#C81E1E] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#A61B1B] whitespace-nowrap shrink-0"
              >
                <ShoppingBag className="h-3.5 w-3.5" />
                <span className="tabular-nums">Cart ({totalCartItems})</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                Switch Account
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Quiet Signed-In Context Bar */}
      {user && (
        <div className="border-b border-slate-200 bg-slate-50">
          <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-2 px-4 py-2 text-xs text-slate-600 sm:px-6 lg:px-8">
            <div className="flex items-center gap-2">
              <UserCircle2 className="h-3.5 w-3.5 text-slate-400" />
              <span className="font-semibold text-slate-900">Hi, {user.full_name}</span>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-[#C81E1E]">{roleLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{user.email}</span>
            </div>
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="font-semibold text-slate-700 hover:text-slate-900"
              >
                Switch Account
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1 font-semibold text-[#C81E1E] hover:underline"
              >
                <LogOut className="h-3 w-3" />
                <span>Logout</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content — Strictly Role-Scoped */}
      <main className="flex-1">
        {user?.role === 'owner' || user?.role === 'delivery' ? (
          <OperationsDashboard
            user={user}
            ownerSubTab={ownerSubTab}
            onOwnerSubTabChange={setOwnerSubTab}
            deliverySubTab={deliverySubTab}
            onDeliverySubTabChange={setDeliverySubTab}
            onSwitchDemoRole={(role) => quickSwitchRole(role)}
          />
        ) : (
          <>
            {activeView === 'storefront' && (
              <StorefrontView
                user={user}
                selectedRestaurant={selectedRestaurant}
                onSelectRestaurant={setSelectedRestaurant}
                onOpenAiSuggestions={() => setActiveView('ai')}
                cart={cart}
                cartSwitchNotice={cartSwitchNotice}
                onDismissCartNotice={() => setCartSwitchNotice(null)}
                isCartOpen={cartOpen}
                onCloseCart={() => setCartOpen(false)}
                onOpenCart={() => setCartOpen(true)}
                onAddToCart={handleAddToCart}
                onUpdateQty={handleUpdateQty}
                onRemoveFromCart={handleRemoveFromCart}
                onClearCart={() => {
                  setCart([]);
                  setCartSwitchNotice(null);
                }}
                onRequireLogin={() => setAuthModalOpen(true)}
                onOrderPlaced={() => {
                  // Confirmation displays inside cart drawer; user can visit My Orders
                }}
              />
            )}

            {activeView === 'ai' && (
              <AIConciergeView
                user={user}
                cart={cart}
                onAddToCart={handleAddToCart}
                onOpenRestaurant={(rest) => {
                  setSelectedRestaurant(rest);
                  setActiveView('storefront');
                }}
                onRequireLogin={() => setAuthModalOpen(true)}
              />
            )}

            {activeView === 'orders' && (
              <CustomerDashboard
                user={user}
                onRequireLogin={() => setAuthModalOpen(true)}
                onQuickCustomerLogin={() => quickSwitchRole('customer')}
              />
            )}

            {activeView === 'operations' && (
              <OperationsDashboard
                user={user}
                ownerSubTab={ownerSubTab}
                onOwnerSubTabChange={setOwnerSubTab}
                deliverySubTab={deliverySubTab}
                onDeliverySubTabChange={setDeliverySubTab}
                onSwitchDemoRole={(role) => quickSwitchRole(role)}
              />
            )}
          </>
        )}
      </main>

      {/* Clean Quiet Footer */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4 px-4 py-6 text-xs text-slate-500 sm:px-6 lg:px-8">
          <p>Campus Byte · 8 Campus Food Points</p>
          <div className="flex items-center gap-5">
            {!user && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedRestaurant(null);
                    setActiveView('storefront');
                  }}
                  className="hover:text-slate-900"
                >
                  Restaurants
                </button>
                <button
                  type="button"
                  onClick={() => setActiveView('ai')}
                  className="hover:text-slate-900"
                >
                  AI Suggestions
                </button>
                <button
                  type="button"
                  onClick={() => setActiveView('operations')}
                  className="hover:text-slate-900"
                >
                  Partner Portal
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="hover:text-slate-900"
            >
              Demo Accounts
            </button>
          </div>
        </div>
      </footer>

      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={(next) => {
          setSession(next);
          if (next.user.role === 'owner') {
            setOwnerSubTab('orders');
            setActiveView('operations');
          } else if (next.user.role === 'delivery') {
            setDeliverySubTab('active');
            setActiveView('operations');
          } else {
            setActiveView('storefront');
          }
        }}
      />
    </div>
  );
}
