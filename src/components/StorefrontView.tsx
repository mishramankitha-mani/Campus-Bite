import React, { useEffect, useState } from 'react';
import {
  Search,
  MapPin,
  Phone,
  Plus,
  Minus,
  Trash2,
  ShoppingBag,
  ArrowLeft,
  ArrowRight,
  Star,
  CheckCircle2,
  X,
  Sparkles,
} from 'lucide-react';
import { apiFetch, ApiError, formatINR, formatRelativeTime } from '../lib/api';
import {
  CartEntry,
  MenuItem,
  Order,
  PaginatedResponse,
  Restaurant,
  Review,
  User,
} from '../types/campus';

interface StorefrontViewProps {
  user: User | null;
  selectedRestaurant: Restaurant | null;
  onSelectRestaurant: (restaurant: Restaurant | null) => void;
  onOpenAiSuggestions: () => void;
  cart: CartEntry[];
  cartSwitchNotice: string | null;
  onDismissCartNotice: () => void;
  isCartOpen: boolean;
  onCloseCart: () => void;
  onOpenCart: () => void;
  onAddToCart: (item: MenuItem, restaurant: Restaurant) => void;
  onUpdateQty: (menuItemId: number, delta: number) => void;
  onRemoveFromCart: (menuItemId: number) => void;
  onClearCart: () => void;
  onRequireLogin: () => void;
  onOrderPlaced: (order: Order) => void;
}

export function StorefrontView({
  user,
  selectedRestaurant,
  onSelectRestaurant,
  onOpenAiSuggestions,
  cart,
  cartSwitchNotice,
  onDismissCartNotice,
  isCartOpen,
  onCloseCart,
  onOpenCart,
  onAddToCart,
  onUpdateQty,
  onRemoveFromCart,
  onClearCart,
  onRequireLogin,
  onOrderPlaced,
}: StorefrontViewProps) {
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [loadingRestaurants, setLoadingRestaurants] = useState(true);
  const [search, setSearch] = useState('');
  const [onlyOpen, setOnlyOpen] = useState(false);

  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [menuSearch, setMenuSearch] = useState('');
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loadingMenu, setLoadingMenu] = useState(false);

  const [deliveryAddress, setDeliveryAddress] = useState('Hostel Block B, Room 214');
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [orderSuccess, setOrderSuccess] = useState<Order | null>(null);

  const [featuredDishes, setFeaturedDishes] = useState<
    { item: MenuItem; restaurant: Restaurant }[]
  >([]);
  const [allCatalogDishes, setAllCatalogDishes] = useState<
    { item: MenuItem; restaurant: Restaurant }[]
  >([]);
  const [unavailableCartIds, setUnavailableCartIds] = useState<number[]>([]);
  const [cartRestaurantClosed, setCartRestaurantClosed] = useState(false);

  useEffect(() => {
    if (!isCartOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onCloseCart();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isCartOpen, onCloseCart]);

  useEffect(() => {
    let active = true;
    setLoadingRestaurants(true);
    const params = new URLSearchParams({ page: '1', limit: '20' });
    if (search.trim()) params.set('search', search.trim());
    if (onlyOpen) params.set('is_open', 'true');

    apiFetch<PaginatedResponse<Restaurant>>(`/restaurants?${params.toString()}`)
      .then((res) => {
        if (active) setRestaurants(res.items);
      })
      .catch(() => {
        if (active) setRestaurants([]);
      })
      .finally(() => {
        if (active) setLoadingRestaurants(false);
      });

    return () => {
      active = false;
    };
  }, [search, onlyOpen]);

  useEffect(() => {
    if (restaurants.length === 0 || featuredDishes.length > 0) return;
    let active = true;
    Promise.all(
      restaurants.slice(0, 6).map((rest) =>
        apiFetch<PaginatedResponse<MenuItem>>(
          `/restaurants/${rest.id}/menu?limit=1&available_only=true`
        )
          .then((res) => (res.items[0] ? [{ item: res.items[0], restaurant: rest }] : []))
          .catch(() => [])
      )
    ).then((groups) => {
      if (active) {
        setFeaturedDishes(groups.flat());
      }
    });
    return () => {
      active = false;
    };
  }, [restaurants, featuredDishes.length]);

  useEffect(() => {
    if (!search.trim() || allCatalogDishes.length > 0 || restaurants.length === 0) return;
    let active = true;
    Promise.all(
      restaurants.map((rest) =>
        apiFetch<PaginatedResponse<MenuItem>>(`/restaurants/${rest.id}/menu?limit=50`)
          .then((res) => res.items.map((item) => ({ item, restaurant: rest })))
          .catch(() => [])
      )
    ).then((groups) => {
      if (active) {
        setAllCatalogDishes(groups.flat());
      }
    });
    return () => {
      active = false;
    };
  }, [search, allCatalogDishes.length, restaurants]);

  useEffect(() => {
    if (!selectedRestaurant) return;
    let active = true;
    setLoadingMenu(true);
    Promise.all([
      apiFetch<PaginatedResponse<MenuItem>>(`/restaurants/${selectedRestaurant.id}/menu?limit=50`),
      apiFetch<PaginatedResponse<Review>>(`/restaurants/${selectedRestaurant.id}/reviews?limit=10`),
    ])
      .then(([menuRes, revRes]) => {
        if (!active) return;
        setMenuItems(menuRes.items);
        setReviews(revRes.items);
      })
      .catch(() => {
        if (active) setMenuItems([]);
      })
      .finally(() => {
        if (active) setLoadingMenu(false);
      });
    return () => {
      active = false;
    };
  }, [selectedRestaurant]);

  const canOrder = user?.role === 'customer';
  const filteredMenu = menuItems.filter((item) => {
    if (!menuSearch.trim()) return true;
    const q = menuSearch.toLowerCase();
    return item.name.toLowerCase().includes(q) || item.description.toLowerCase().includes(q);
  });

  const cartItemCount = cart.reduce((sum, entry) => sum + entry.quantity, 0);
  const cartSubtotal = cart.reduce((sum, entry) => sum + entry.menuItem.price * entry.quantity, 0);
  const cartRestaurant = cart[0]?.restaurant ?? null;

  useEffect(() => {
    if (!isCartOpen || !cartRestaurant) {
      setUnavailableCartIds([]);
      setCartRestaurantClosed(false);
      return;
    }
    let active = true;
    Promise.all([
      apiFetch<Restaurant>(`/restaurants/${cartRestaurant.id}`),
      apiFetch<PaginatedResponse<MenuItem>>(`/restaurants/${cartRestaurant.id}/menu?limit=100`),
    ])
      .then(([rest, menuRes]) => {
        if (!active) return;
        setCartRestaurantClosed(!rest.is_open);
        const availMap = new Map(menuRes.items.map((m) => [m.id, m.is_available]));
        const badIds = cart
          .filter((entry) => !availMap.get(entry.menuItem.id))
          .map((entry) => entry.menuItem.id);
        setUnavailableCartIds(badIds);
      })
      .catch(() => {
        // Defer validation to checkout API if offline
      });
    return () => {
      active = false;
    };
  }, [isCartOpen, cartRestaurant, cart]);

  const dishSearchResults = search.trim()
    ? allCatalogDishes
        .filter(({ item, restaurant }) => {
          if (onlyOpen && !restaurant.is_open) return false;
          const q = search.trim().toLowerCase();
          return (
            item.name.toLowerCase().includes(q) ||
            item.description.toLowerCase().includes(q)
          );
        })
        .slice(0, 9)
    : [];

  async function handleCheckout(e: React.FormEvent) {
    e.preventDefault();
    setCheckoutError(null);
    if (!user) {
      onRequireLogin();
      return;
    }
    if (user.role !== 'customer') {
      setCheckoutError('Sign in with a Customer account to place orders.');
      return;
    }
    if (!cartRestaurant || cart.length === 0) {
      setCheckoutError('Your cart is empty.');
      return;
    }
    if (cartRestaurantClosed) {
      setCheckoutError(`${cartRestaurant.name} is currently closed and not accepting orders.`);
      return;
    }
    if (unavailableCartIds.length > 0) {
      setCheckoutError('Please remove unavailable dishes from your cart before checking out.');
      return;
    }

    setCheckoutLoading(true);
    try {
      const created = await apiFetch<Order>('/orders', {
        method: 'POST',
        body: JSON.stringify({
          restaurant_id: cartRestaurant.id,
          delivery_address: deliveryAddress.trim(),
          items: cart.map((entry) => ({
            menu_item_id: entry.menuItem.id,
            quantity: entry.quantity,
          })),
        }),
      });
      setOrderSuccess(created);
      onClearCart();
      onOrderPlaced(created);
    } catch (err) {
      setCheckoutError(err instanceof ApiError ? err.message : 'Checkout failed.');
    } finally {
      setCheckoutLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-[1200px] px-4 py-6 sm:px-6 lg:px-8">
      {!selectedRestaurant ? (
        <>
          {/* Storefront Hero */}
          <section className="grid grid-cols-1 items-center gap-8 pb-8 lg:grid-cols-12">
            <div className="flex flex-col justify-center lg:col-span-6">
              <p className="mb-2.5 text-sm font-semibold text-[#C81E1E]">
                Campus food, made easy
              </p>
              <h1
                className="max-w-xl text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl"
                style={{ textWrap: 'balance', lineHeight: 1.08 }}
              >
                Good food is just a few clicks away.
              </h1>
              <p className="mt-3.5 max-w-lg text-base leading-relaxed text-slate-600">
                Explore 8 trusted campus food points—from crisp South Indian dosas and stone-baked
                pizzas to biryanis, momos, burgers, and late-night waffles.
              </p>

              <div className="mt-6 flex flex-wrap items-center gap-3.5">
                <a
                  href="#restaurants"
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#C81E1E] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#A61B1B] whitespace-nowrap"
                >
                  <span>Explore restaurants</span>
                  <ArrowRight className="h-4 w-4" />
                </a>
                <button
                  type="button"
                  onClick={onOpenAiSuggestions}
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-900 transition-colors hover:border-slate-400 hover:bg-slate-50 whitespace-nowrap"
                >
                  <Sparkles className="h-4 w-4 text-[#C81E1E]" />
                  <span>AI Food Suggestions</span>
                </button>
              </div>
            </div>

            <div className="h-64 overflow-hidden rounded-xl border border-slate-200 bg-slate-900 sm:h-80 lg:col-span-6 lg:h-[360px]">
              <img
                src="/src/assets/images/hero_campus_feast_1797071105560.jpg"
                alt="Campus Byte dining spread featuring South Indian dosas, stone-baked pizza, and Hyderabadi biryani"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            </div>
          </section>

          {/* Choose Your Restaurant Section — 8 Campus Points in balanced 4-column desktop grid */}
          <section id="restaurants" className="border-t border-slate-200 py-8">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <p className="text-xs font-semibold text-[#C81E1E]">What&apos;s on the menu</p>
                <h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
                  Choose your restaurant
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  8 campus food points cooking fresh across hostels and academic blocks
                </p>
              </div>

              <div className="flex w-full flex-wrap items-center gap-3 sm:w-auto">
                <div className="relative flex-1 sm:flex-initial">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search restaurants or dishes..."
                    aria-label="Search restaurants or dishes"
                    className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 outline-none transition-colors focus:border-[#C81E1E] sm:w-64"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setOnlyOpen((prev) => !prev)}
                  className={`rounded-lg border px-3.5 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                    onlyOpen
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  Open now
                </button>
              </div>
            </div>

            {loadingRestaurants ? (
              <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {[1, 2, 3, 4, 5, 6, 7, 8].map((idx) => (
                  <div
                    key={idx}
                    className="h-72 animate-pulse rounded-xl border border-slate-200 bg-white"
                  />
                ))}
              </div>
            ) : restaurants.length === 0 ? (
              <div className="mt-6 rounded-xl border border-slate-200 bg-white p-10 text-center">
                <p className="text-base font-semibold text-slate-900">No restaurants found</p>
                <p className="mt-1 text-sm text-slate-500">
                  Try clearing your search filter or showing closed restaurants.
                </p>
              </div>
            ) : (
              <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {restaurants.map((rest) => (
                  <article
                    key={rest.id}
                    className="group flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white transition-transform duration-200 hover:-translate-y-0.5 hover:border-slate-300"
                  >
                    <div className="aspect-[16/10] w-full overflow-hidden bg-slate-100">
                      <img
                        src={rest.image_url}
                        alt={rest.name}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                      />
                    </div>
                    <div className="flex flex-1 flex-col p-4">
                      <div className="flex items-center gap-1.5 text-xs text-slate-500">
                        <span
                          className={
                            rest.is_open
                              ? 'font-semibold text-[#15803D]'
                              : 'font-semibold text-[#B91C1C]'
                          }
                        >
                          {rest.is_open ? 'Open' : 'Closed'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          {rest.average_rating != null && (rest.review_count ?? 0) > 0
                            ? `${rest.average_rating} ★ (${rest.review_count})`
                            : 'New'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{rest.dish_count ?? 0} dishes</span>
                      </div>

                      <h3 className="mt-1.5 text-base font-bold tracking-tight text-slate-900">
                        {rest.name}
                      </h3>
                      <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-600">
                        {rest.description}
                      </p>
                      <p className="mt-2 flex items-center gap-1 text-xs text-slate-500">
                        <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <span className="truncate">{rest.address}</span>
                      </p>

                      <div className="mt-auto pt-3.5">
                        <button
                          type="button"
                          onClick={() => onSelectRestaurant(rest)}
                          className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-900 transition-colors hover:border-[#C81E1E] hover:bg-[#C81E1E] hover:text-white"
                        >
                          <span>View full menu</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          {/* Matching Dishes Search Results */}
          {dishSearchResults.length > 0 && (
            <section className="border-t border-slate-200 py-8">
              <div>
                <p className="text-xs font-semibold text-[#C81E1E]">Dish matches</p>
                <h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
                  Dishes matching &ldquo;{search.trim()}&rdquo;
                </h2>
              </div>
              <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {dishSearchResults.map(({ item, restaurant }) => {
                  const inCartQty = cart.find((c) => c.menuItem.id === item.id)?.quantity || 0;
                  return (
                    <article
                      key={`search-${item.id}`}
                      className="flex gap-3.5 rounded-xl border border-slate-200 bg-white p-4 transition-colors hover:border-slate-300"
                    >
                      <div className="h-20 w-20 shrink-0 overflow-hidden rounded-lg border border-slate-100 bg-slate-100">
                        <img
                          src={item.image_url}
                          alt={item.name}
                          referrerPolicy="no-referrer"
                          className={`h-full w-full object-cover ${
                            !item.is_available ? 'opacity-50 grayscale' : ''
                          }`}
                        />
                      </div>
                      <div className="flex min-w-0 flex-1 flex-col justify-between">
                        <div>
                          <button
                            type="button"
                            onClick={() => onSelectRestaurant(restaurant)}
                            className="text-xs font-semibold text-[#C81E1E] hover:underline"
                          >
                            {restaurant.name}
                          </button>
                          <h3 className="truncate text-sm font-bold text-slate-900">{item.name}</h3>
                          <p className="mt-0.5 font-mono text-xs font-bold text-slate-900 tabular-nums">
                            {formatINR(item.price)}
                            {!item.is_available && (
                              <span className="ml-2 font-sans font-semibold text-[#B91C1C]">
                                · Unavailable
                              </span>
                            )}
                          </p>
                        </div>
                        <div className="mt-2.5 flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => onSelectRestaurant(restaurant)}
                            className="text-xs font-semibold text-slate-600 hover:text-slate-900"
                          >
                            View menu
                          </button>
                          {canOrder && item.is_available && restaurant.is_open && (
                            <button
                              type="button"
                              onClick={() => onAddToCart(item, restaurant)}
                              className="rounded-lg bg-[#C81E1E] px-3 py-1 text-xs font-semibold text-white hover:bg-[#A61B1B] whitespace-nowrap"
                            >
                              {inCartQty > 0 ? `In cart (${inCartQty})` : 'Add'}
                            </button>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          )}

          {/* Student Favourites / Popular Dishes Across Campus */}
          {featuredDishes.length > 0 && (
            <section className="border-t border-slate-200 pt-8 pb-4">
              <div className="flex items-end justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold text-[#C81E1E]">Student favourites</p>
                  <h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
                    Popular dishes across campus
                  </h2>
                </div>
              </div>

              <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {featuredDishes.map(({ item, restaurant }) => {
                  const inCartQty = cart.find((c) => c.menuItem.id === item.id)?.quantity || 0;
                  return (
                    <article
                      key={item.id}
                      className="flex gap-3.5 rounded-xl border border-slate-200 bg-white p-4 transition-colors hover:border-slate-300"
                    >
                      <div className="h-20 w-20 shrink-0 overflow-hidden rounded-lg border border-slate-100 bg-slate-100">
                        <img
                          src={item.image_url}
                          alt={item.name}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <div className="flex min-w-0 flex-1 flex-col justify-between">
                        <div>
                          <button
                            type="button"
                            onClick={() => onSelectRestaurant(restaurant)}
                            className="text-xs font-semibold text-[#C81E1E] hover:underline"
                          >
                            {restaurant.name}
                          </button>
                          <h3 className="truncate text-sm font-bold text-slate-900">{item.name}</h3>
                          <p className="mt-0.5 line-clamp-2 text-xs text-slate-500">
                            {item.description}
                          </p>
                        </div>
                        <div className="mt-2.5 flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-bold text-slate-900 tabular-nums">
                            {formatINR(item.price)}
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => onSelectRestaurant(restaurant)}
                              className="text-xs font-semibold text-slate-600 hover:text-slate-900"
                            >
                              Explore menu
                            </button>
                            {canOrder && (
                              <button
                                type="button"
                                onClick={() => onAddToCart(item, restaurant)}
                                className="rounded-lg bg-[#C81E1E] px-3 py-1 text-xs font-semibold text-white hover:bg-[#A61B1B] whitespace-nowrap"
                              >
                                {inCartQty > 0 ? `In cart (${inCartQty})` : 'Add'}
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          )}
        </>
      ) : (
        /* Clean Full-Width 2-Column Menu View */
        <section className="pb-20">
          <button
            type="button"
            onClick={() => {
              onSelectRestaurant(null);
              setMenuSearch('');
            }}
            className="mb-6 inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 transition-colors hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to restaurants</span>
          </button>

          {/* Menu Header */}
          <header className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-end">
            <div>
              <p className="text-xs font-semibold text-[#C81E1E]">Restaurant menu</p>
              <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-900">
                {selectedRestaurant.name}
              </h1>
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-4 w-4 text-slate-400" />
                  <span>{selectedRestaurant.address}</span>
                </span>
                <span aria-hidden="true" className="text-slate-300">·</span>
                <span className="inline-flex items-center gap-1.5 font-mono text-xs">
                  <Phone className="h-3.5 w-3.5 text-slate-400" />
                  <span>{selectedRestaurant.contact_number}</span>
                </span>
                <span aria-hidden="true" className="text-slate-300">·</span>
                <span
                  className={
                    selectedRestaurant.is_open
                      ? 'font-semibold text-[#15803D]'
                      : 'font-semibold text-[#B91C1C]'
                  }
                >
                  {selectedRestaurant.is_open ? 'Open now' : 'Closed'}
                </span>
              </div>
            </div>

            <div className="relative shrink-0">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={menuSearch}
                onChange={(e) => setMenuSearch(e.target.value)}
                placeholder="Search dishes..."
                aria-label="Search menu dishes"
                className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-[#C81E1E] sm:w-64"
              />
            </div>
          </header>

          {/* Inline Single-Restaurant Cart Switch Notice */}
          {cartSwitchNotice && (
            <div
              role="alert"
              className="mt-5 flex items-center justify-between gap-4 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900"
            >
              <span>{cartSwitchNotice}</span>
              <button
                type="button"
                onClick={onDismissCartNotice}
                aria-label="Dismiss notice"
                className="text-blue-700 hover:text-blue-950"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* 2-Column Menu Item Card Grid */}
          {loadingMenu ? (
            <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className="h-36 animate-pulse rounded-xl border border-slate-200 bg-white"
                />
              ))}
            </div>
          ) : filteredMenu.length === 0 ? (
            <div className="mt-6 rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
              No menu items are available right now.
            </div>
          ) : (
            <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2">
              {filteredMenu.map((item) => {
                const cartEntry = cart.find((c) => c.menuItem.id === item.id);
                const quantity = cartEntry?.quantity || 0;

                return (
                  <article
                    key={item.id}
                    className="flex gap-4 rounded-xl border border-slate-200 bg-white p-4 transition-colors hover:border-slate-300"
                  >
                    <div className="h-24 w-24 shrink-0 overflow-hidden rounded-lg border border-slate-100 bg-slate-100 sm:h-28 sm:w-28">
                      <img
                        src={item.image_url}
                        alt={item.name}
                        referrerPolicy="no-referrer"
                        className={`h-full w-full object-cover ${
                          !item.is_available ? 'opacity-50 grayscale' : ''
                        }`}
                      />
                    </div>

                    <div className="flex min-w-0 flex-1 flex-col justify-between">
                      <div>
                        <h2 className="text-base font-bold leading-snug text-slate-900">
                          {item.name}
                        </h2>
                        <p className="mt-1 line-clamp-2 text-sm leading-relaxed text-slate-500">
                          {item.description}
                        </p>
                      </div>

                      <div className="mt-3 flex items-center justify-between gap-3 pt-2">
                        <div className="flex items-center gap-2">
                          <strong className="font-mono text-base font-bold text-slate-900 tabular-nums">
                            {formatINR(item.price)}
                          </strong>
                          {!item.is_available && (
                            <span className="text-xs font-semibold text-[#B91C1C]">
                              Unavailable
                            </span>
                          )}
                        </div>

                        <div className="shrink-0">
                          {!selectedRestaurant.is_open ? (
                            <button
                              type="button"
                              disabled
                              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-400"
                            >
                              Kitchen Closed
                            </button>
                          ) : !item.is_available ? (
                            <button
                              type="button"
                              disabled
                              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-400"
                            >
                              Unavailable
                            </button>
                          ) : !canOrder ? (
                            <button
                              type="button"
                              onClick={onRequireLogin}
                              className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-900 transition-colors hover:border-[#C81E1E] hover:text-[#C81E1E] whitespace-nowrap"
                            >
                              Login to order
                            </button>
                          ) : quantity === 0 ? (
                            <button
                              type="button"
                              onClick={() => onAddToCart(item, selectedRestaurant)}
                              className="rounded-lg bg-[#C81E1E] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#A61B1B] whitespace-nowrap"
                            >
                              Add to cart
                            </button>
                          ) : (
                            <div className="inline-flex items-center rounded-lg border border-slate-300 bg-white">
                              <button
                                type="button"
                                onClick={() => onUpdateQty(item.id, -1)}
                                aria-label={`Decrease ${item.name} quantity`}
                                className="flex h-8 w-8 items-center justify-center text-slate-700 hover:bg-slate-100"
                              >
                                <Minus className="h-3.5 w-3.5" />
                              </button>
                              <span className="w-7 text-center font-mono text-xs font-bold tabular-nums">
                                {quantity}
                              </span>
                              <button
                                type="button"
                                onClick={() => onUpdateQty(item.id, 1)}
                                aria-label={`Increase ${item.name} quantity`}
                                className="flex h-8 w-8 items-center justify-center text-slate-700 hover:bg-slate-100"
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* Verified Reviews Section */}
          <div className="mt-12 border-t border-slate-200 pt-8">
            <div className="flex items-baseline justify-between">
              <h2 className="text-lg font-bold tracking-tight text-slate-900">
                Student Reviews ({reviews.length})
              </h2>
              <span className="font-mono text-xs text-slate-500 tabular-nums">
                {selectedRestaurant.average_rating != null &&
                (selectedRestaurant.review_count ?? 0) > 0
                  ? `${selectedRestaurant.average_rating} / 5 average`
                  : 'No ratings yet'}
              </span>
            </div>

            {reviews.length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">
                No reviews yet. Complete an order to leave the first rating.
              </p>
            ) : (
              <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
                {reviews.map((rev) => (
                  <div
                    key={rev.id}
                    className="rounded-xl border border-slate-200 bg-white p-4"
                  >
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span className="font-semibold text-slate-900">
                        {rev.customer_name ?? 'Student'}
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono font-semibold text-amber-700 tabular-nums">
                        <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />
                        {rev.rating}/5
                      </span>
                    </div>
                    <p className="mt-2 text-sm text-slate-600">{rev.comment}</p>
                    <p className="mt-2 text-xs text-slate-400">
                      {formatRelativeTime(rev.created_at)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Slim Floating Cart Bar when Customer has items */}
          {canOrder && cartItemCount > 0 && (
            <div className="fixed bottom-4 left-1/2 z-30 w-[calc(100%-2rem)] max-w-2xl -translate-x-1/2 rounded-xl border border-slate-800 bg-slate-900 px-5 py-3 text-white shadow-lg">
              <div className="flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">
                    {cartItemCount} {cartItemCount === 1 ? 'item' : 'items'} ·{' '}
                    <span className="font-mono tabular-nums">{formatINR(cartSubtotal)}</span>
                  </p>
                  <p className="truncate text-xs text-slate-400">
                    From {cartRestaurant?.name}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onOpenCart}
                  className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-[#C81E1E] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#A61B1B] whitespace-nowrap"
                >
                  <ShoppingBag className="h-3.5 w-3.5" />
                  <span>View Cart &amp; Checkout</span>
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Slide-Over Cart & Transactional Checkout Drawer */}
      {isCartOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-slate-900/45 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-label="Shopping Cart and Checkout"
          onClick={(e) => {
            if (e.target === e.currentTarget) onCloseCart();
          }}
        >
          <div className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div className="flex items-center gap-2">
                <ShoppingBag className="h-5 w-5 text-[#C81E1E]" />
                <h2 className="text-lg font-bold text-slate-900">Your Cart</h2>
              </div>
              <button
                type="button"
                onClick={onCloseCart}
                aria-label="Close cart drawer"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6">
              {orderSuccess ? (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-5">
                  <div className="flex items-center gap-2 text-emerald-800">
                    <CheckCircle2 className="h-5 w-5" />
                    <h3 className="text-base font-bold">Order #{orderSuccess.id} Confirmed</h3>
                  </div>
                  <p className="mt-2 text-sm text-emerald-900">
                    Simulated payment succeeded ({formatINR(orderSuccess.subtotal)}). Track live
                    progress in My Orders.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setOrderSuccess(null);
                      onCloseCart();
                    }}
                    className="mt-4 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
                  >
                    Done
                  </button>
                </div>
              ) : cart.length === 0 ? (
                <div className="py-16 text-center">
                  <p className="text-base font-semibold text-slate-900">Your cart is empty</p>
                  <p className="mt-1 text-sm text-slate-500">
                    Browse any open campus restaurant and add dishes to place an order.
                  </p>
                </div>
              ) : (
                <form id="checkout-form" onSubmit={handleCheckout} className="space-y-6">
                  <div>
                    <p className="text-xs font-semibold text-slate-500">Ordering from</p>
                    <p className="text-base font-bold text-slate-900">{cartRestaurant?.name}</p>
                  </div>

                  {(cartRestaurantClosed || unavailableCartIds.length > 0) && (
                    <div
                      role="alert"
                      className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900"
                    >
                      <p className="font-semibold">
                        {cartRestaurantClosed
                          ? `${cartRestaurant?.name} is currently closed.`
                          : 'Some dishes in your saved cart are no longer available.'}
                      </p>
                      {unavailableCartIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => unavailableCartIds.forEach((id) => onRemoveFromCart(id))}
                          className="mt-1.5 font-semibold text-[#C81E1E] hover:underline"
                        >
                          Remove unavailable items
                        </button>
                      )}
                    </div>
                  )}

                  <div className="divide-y divide-slate-200 rounded-xl border border-slate-200">
                    {cart.map((entry) => {
                      const isUnavailable = unavailableCartIds.includes(entry.menuItem.id);
                      return (
                      <div key={entry.menuItem.id} className="flex items-center justify-between gap-3 p-4">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-slate-900">
                            {entry.menuItem.name}
                          </p>
                          <p className="font-mono text-xs text-slate-500 tabular-nums">
                            {formatINR(entry.menuItem.price)} each
                            {isUnavailable && (
                              <span className="ml-2 font-sans font-semibold text-[#B91C1C]">
                                · Unavailable
                              </span>
                            )}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <div className="inline-flex items-center rounded-md border border-slate-300">
                            <button
                              type="button"
                              onClick={() => onUpdateQty(entry.menuItem.id, -1)}
                              className="flex h-7 w-7 items-center justify-center hover:bg-slate-100"
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <span className="w-6 text-center font-mono text-xs font-semibold tabular-nums">
                              {entry.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => onUpdateQty(entry.menuItem.id, 1)}
                              className="flex h-7 w-7 items-center justify-center hover:bg-slate-100"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => onRemoveFromCart(entry.menuItem.id)}
                            aria-label={`Remove ${entry.menuItem.name}`}
                            className="flex h-7 w-7 items-center justify-center text-slate-400 hover:text-red-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                      );
                    })}
                  </div>

                  <div>
                    <label
                      htmlFor="checkout-address"
                      className="mb-1.5 block text-sm font-medium text-slate-700"
                    >
                      Campus Delivery Address
                    </label>
                    <input
                      id="checkout-address"
                      type="text"
                      required
                      minLength={5}
                      value={deliveryAddress}
                      onChange={(e) => setDeliveryAddress(e.target.value)}
                      placeholder="Hostel Block B, Room 214"
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-[#C81E1E]"
                    />
                  </div>

                  {checkoutError && (
                    <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                      {checkoutError}
                    </div>
                  )}
                </form>
              )}
            </div>

            {cart.length > 0 && !orderSuccess && (
              <div className="border-t border-slate-200 bg-slate-50 px-6 py-4">
                <div className="mb-3 flex items-center justify-between text-sm">
                  <span className="font-medium text-slate-600">Order Total</span>
                  <span className="font-mono text-lg font-bold text-slate-900 tabular-nums">
                    {formatINR(cartSubtotal)}
                  </span>
                </div>
                <button
                  type="submit"
                  form="checkout-form"
                  disabled={checkoutLoading}
                  className="w-full rounded-lg bg-[#C81E1E] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#A61B1B] disabled:opacity-60"
                >
                  {checkoutLoading
                    ? 'Placing Order...'
                    : user
                    ? `Pay ${formatINR(cartSubtotal)} & Place Order`
                    : 'Sign In to Place Order'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
