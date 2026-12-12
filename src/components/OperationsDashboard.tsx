import React, { useCallback, useEffect, useState } from 'react';
import {
  RefreshCw,
  Plus,
  Pencil,
  Trash2,
  Truck,
  CheckCircle2,
  AlertCircle,
  Store,
  UserCircle2,
  ArrowRight,
  Check,
} from 'lucide-react';
import {
  apiFetch,
  ApiError,
  formatINR,
  formatOrderStatus,
  formatRelativeTime,
  getStatusTone,
} from '../lib/api';
import {
  AdminReminder,
  MenuItem,
  Order,
  OwnerStats,
  PaginatedResponse,
  Restaurant,
  User,
} from '../types/campus';

export type OwnerSubTab = 'orders' | 'menu' | 'reminders';
export type DeliverySubTab = 'active' | 'history';

interface OperationsDashboardProps {
  user: User | null;
  ownerSubTab?: OwnerSubTab;
  onOwnerSubTabChange?: (tab: OwnerSubTab) => void;
  deliverySubTab?: DeliverySubTab;
  onDeliverySubTabChange?: (tab: DeliverySubTab) => void;
  onSwitchDemoRole: (role: 'customer' | 'owner' | 'delivery') => Promise<void>;
}

export function OperationsDashboard({
  user,
  ownerSubTab: controlledOwnerTab,
  onOwnerSubTabChange,
  deliverySubTab: controlledDeliveryTab,
  onDeliverySubTabChange,
  onSwitchDemoRole,
}: OperationsDashboardProps) {
  const [internalOwnerTab, setInternalOwnerTab] = useState<OwnerSubTab>('orders');
  const [internalDeliveryTab, setInternalDeliveryTab] = useState<DeliverySubTab>('active');

  const ownerSubTab = controlledOwnerTab ?? internalOwnerTab;
  const setOwnerSubTab = (tab: OwnerSubTab) => {
    setInternalOwnerTab(tab);
    onOwnerSubTabChange?.(tab);
  };

  const deliverySubTab = controlledDeliveryTab ?? internalDeliveryTab;
  const setDeliverySubTab = (tab: DeliverySubTab) => {
    setInternalDeliveryTab(tab);
    onDeliverySubTabChange?.(tab);
  };

  const [stats, setStats] = useState<OwnerStats | null>(null);
  const [ownerOrders, setOwnerOrders] = useState<Order[]>([]);
  const [reminders, setReminders] = useState<AdminReminder[]>([]);
  const [partners, setPartners] = useState<User[]>([]);
  const [selectedPartnerByOrder, setSelectedPartnerByOrder] = useState<Record<number, number>>({});

  // Owner Menu Management state
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [activeRestaurantId, setActiveRestaurantId] = useState<number>(1);
  const [ownerOrderFilter, setOwnerOrderFilter] = useState<string>('all');
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [newDishName, setNewDishName] = useState('');
  const [newDishDesc, setNewDishDesc] = useState('');
  const [newDishPrice, setNewDishPrice] = useState('');

  // Inline Edit Menu Item state
  const [editingItemId, setEditingItemId] = useState<number | null>(null);
  const [editDishName, setEditDishName] = useState('');
  const [editDishDesc, setEditDishDesc] = useState('');
  const [editDishPrice, setEditDishPrice] = useState('');

  // Edit Restaurant Info state
  const [editingRestInfo, setEditingRestInfo] = useState(false);
  const [restName, setRestName] = useState('');
  const [restDesc, setRestDesc] = useState('');
  const [restAddress, setRestAddress] = useState('');
  const [restPhone, setRestPhone] = useState('');

  // Delivery Partner state
  const [deliveryOrders, setDeliveryOrders] = useState<Order[]>([]);

  const [loading, setLoading] = useState(false);
  const [roleSwitching, setRoleSwitching] = useState<'customer' | 'owner' | 'delivery' | null>(null);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadOwnerData = useCallback(async () => {
    if (!user || user.role !== 'owner') return;
    setLoading(true);
    try {
      const [statsRes, ordersRes, remRes, partnersRes, restRes] = await Promise.all([
        apiFetch<OwnerStats>('/owner/stats'),
        apiFetch<PaginatedResponse<Order>>('/owner/orders?limit=50'),
        apiFetch<AdminReminder[]>('/owner/reminders?status=all'),
        apiFetch<User[]>('/delivery/partners'),
        apiFetch<PaginatedResponse<Restaurant>>('/restaurants?limit=20'),
      ]);
      setStats(statsRes);
      setOwnerOrders(ordersRes.items);
      setReminders(remRes);
      setPartners(partnersRes);
      const owned = restRes.items.filter((r) => r.owner_id === user.id);
      setRestaurants(owned);
      if (owned.length > 0 && !owned.some((r) => r.id === activeRestaurantId)) {
        setActiveRestaurantId(owned[0].id);
      }
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Failed to load owner dashboard.',
      });
    } finally {
      setLoading(false);
    }
  }, [user, activeRestaurantId]);

  const loadOwnerMenu = useCallback(async () => {
    if (!user || user.role !== 'owner' || !activeRestaurantId) return;
    try {
      const res = await apiFetch<PaginatedResponse<MenuItem>>(
        `/restaurants/${activeRestaurantId}/menu?limit=50`
      );
      setMenuItems(res.items);
    } catch {
      setMenuItems([]);
    }
  }, [user, activeRestaurantId]);

  const loadDeliveryData = useCallback(async () => {
    if (!user || user.role !== 'delivery') return;
    setLoading(true);
    try {
      const res = await apiFetch<PaginatedResponse<Order>>('/delivery/orders?limit=50');
      setDeliveryOrders(res.items);
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Failed to load assigned deliveries.',
      });
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (user?.role === 'owner') {
      loadOwnerData();
    } else if (user?.role === 'delivery') {
      loadDeliveryData();
    }
  }, [user, loadOwnerData, loadDeliveryData]);

  useEffect(() => {
    if (user?.role === 'owner') {
      loadOwnerMenu();
    }
  }, [user, activeRestaurantId, loadOwnerMenu]);

  async function handleRoleLogin(role: 'customer' | 'owner' | 'delivery') {
    setRoleSwitching(role);
    try {
      await onSwitchDemoRole(role);
    } finally {
      setRoleSwitching(null);
    }
  }

  if (!user || (user.role !== 'owner' && user.role !== 'delivery')) {
    return (
      <div className="mx-auto max-w-[1200px] px-4 py-12 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold text-[#C81E1E]">Campus Byte Partner Portal</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-900">
            Dedicated Workspace for Every Role
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            Campus Byte adapts strictly to your account role after sign-in—following dedicated
            guidelines and permissions for Customers, Restaurant Owners, and Delivery Partners.
          </p>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Customer Role Card */}
          <article className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6">
            <div>
              <div className="flex items-center justify-between">
                <UserCircle2 className="h-6 w-6 text-[#C81E1E]" />
                <span className="font-mono text-xs text-slate-500">customer@campus.demo</span>
              </div>
              <h2 className="mt-4 text-lg font-bold text-slate-900">Student / Customer</h2>
              <p className="mt-1 text-xs text-slate-500">
                Personal ordering, AI suggestions &amp; order tracking
              </p>
              <ul className="mt-5 space-y-2.5 text-sm text-slate-600">
                <li className="flex items-start gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#15803D]" />
                  <span>Order from Dosa Point, Pizza Point, and Non Veg Point</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#15803D]" />
                  <span>Use AI Food Concierge &amp; AI Order Insights</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#15803D]" />
                  <span>Edit or cancel placed orders, submit reviews &amp; refunds</span>
                </li>
              </ul>
            </div>

            <button
              type="button"
              disabled={roleSwitching !== null}
              onClick={() => handleRoleLogin('customer')}
              className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-900 transition-colors hover:border-[#C81E1E] hover:bg-[#C81E1E] hover:text-white disabled:opacity-60"
            >
              <span>
                {roleSwitching === 'customer' ? 'Signing in...' : 'Sign In as Customer'}
              </span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </article>

          {/* Restaurant Owner Role Card */}
          <article className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6">
            <div>
              <div className="flex items-center justify-between">
                <Store className="h-6 w-6 text-[#C81E1E]" />
                <span className="font-mono text-xs text-slate-500">owner@campus.demo</span>
              </div>
              <h2 className="mt-4 text-lg font-bold text-slate-900">Restaurant Owner</h2>
              <p className="mt-1 text-xs text-slate-500">
                Kitchen operations, menu control &amp; revenue console
              </p>
              <ul className="mt-5 space-y-2.5 text-sm text-slate-600">
                <li className="flex items-start gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#15803D]" />
                  <span>Accept, prepare, mark ready &amp; assign delivery riders</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#15803D]" />
                  <span>Manage dishes, pricing, stock &amp; open/closed status</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#15803D]" />
                  <span>Review operational reminders &amp; approve/reject refunds</span>
                </li>
              </ul>
            </div>

            <button
              type="button"
              disabled={roleSwitching !== null}
              onClick={() => handleRoleLogin('owner')}
              className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#C81E1E] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#A61B1B] disabled:opacity-60"
            >
              <span>
                {roleSwitching === 'owner' ? 'Signing in...' : 'Sign In as Restaurant Owner'}
              </span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </article>

          {/* Delivery Partner Role Card */}
          <article className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6">
            <div>
              <div className="flex items-center justify-between">
                <Truck className="h-6 w-6 text-[#C81E1E]" />
                <span className="font-mono text-xs text-slate-500">delivery@campus.demo</span>
              </div>
              <h2 className="mt-4 text-lg font-bold text-slate-900">Delivery Partner</h2>
              <p className="mt-1 text-xs text-slate-500">
                Strictly assigned pickups &amp; hostel drop-offs
              </p>
              <ul className="mt-5 space-y-2.5 text-sm text-slate-600">
                <li className="flex items-start gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#15803D]" />
                  <span>See only orders assigned directly to your account</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#15803D]" />
                  <span>View restaurant pickup and student drop-off details</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#15803D]" />
                  <span>Advance orders to Out for Delivery &amp; Delivered</span>
                </li>
              </ul>
            </div>

            <button
              type="button"
              disabled={roleSwitching !== null}
              onClick={() => handleRoleLogin('delivery')}
              className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-60"
            >
              <span>
                {roleSwitching === 'delivery'
                  ? 'Signing in...'
                  : 'Sign In as Delivery Partner'}
              </span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </article>
        </div>
      </div>
    );
  }

  // --- OWNER HANDLERS ---
  async function handleOwnerTransition(orderId: number, status: string) {
    setBanner(null);
    try {
      await apiFetch(`/orders/${orderId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setBanner({ type: 'success', text: `Order #${orderId} updated to ${formatOrderStatus(status)}.` });
      loadOwnerData();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Status transition failed.',
      });
    }
  }

  async function handleAssignPartner(orderId: number) {
    setBanner(null);
    const partnerId = selectedPartnerByOrder[orderId] || partners[0]?.id;
    if (!partnerId) return;
    try {
      await apiFetch(`/orders/${orderId}/assign`, {
        method: 'POST',
        body: JSON.stringify({ delivery_partner_id: partnerId }),
      });
      setBanner({ type: 'success', text: `Delivery partner assigned to Order #${orderId}.` });
      loadOwnerData();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Partner assignment failed.',
      });
    }
  }

  async function handleRefundDecision(orderId: number, decision: 'approved' | 'rejected') {
    setBanner(null);
    try {
      await apiFetch(`/orders/${orderId}/return`, {
        method: 'PATCH',
        body: JSON.stringify({ decision }),
      });
      setBanner({ type: 'success', text: `Refund request for Order #${orderId} ${decision}.` });
      loadOwnerData();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Refund update failed.',
      });
    }
  }

  async function handleAddMenuItem(e: React.FormEvent) {
    e.preventDefault();
    setBanner(null);
    try {
      await apiFetch('/menu-items', {
        method: 'POST',
        body: JSON.stringify({
          restaurant_id: activeRestaurantId,
          name: newDishName.trim(),
          description: newDishDesc.trim(),
          price: Number(newDishPrice),
          is_available: true,
        }),
      });
      setNewDishName('');
      setNewDishDesc('');
      setNewDishPrice('');
      setBanner({ type: 'success', text: 'New menu dish added.' });
      loadOwnerMenu();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Failed to create dish.',
      });
    }
  }

  async function handleToggleAvailability(item: MenuItem) {
    try {
      await apiFetch(`/menu-items/${item.id}/availability`, {
        method: 'PATCH',
        body: JSON.stringify({ is_available: !item.is_available }),
      });
      loadOwnerMenu();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Failed to toggle availability.',
      });
    }
  }

  async function handleSoftDeleteDish(item: MenuItem) {
    try {
      await apiFetch(`/menu-items/${item.id}`, { method: 'DELETE' });
      setBanner({ type: 'success', text: `Archived '${item.name}' (past order snapshots preserved).` });
      loadOwnerMenu();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Failed to archive dish.',
      });
    }
  }

  async function handleToggleRestaurantOpen(rest: Restaurant) {
    try {
      await apiFetch(`/restaurants/${rest.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ is_open: !rest.is_open }),
      });
      loadOwnerData();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Failed to update restaurant status.',
      });
    }
  }

  function startEditMenuItem(item: MenuItem) {
    setEditingItemId(item.id);
    setEditDishName(item.name);
    setEditDishDesc(item.description);
    setEditDishPrice(String(item.price));
  }

  async function handleSaveMenuItemEdit(e: React.FormEvent, itemId: number) {
    e.preventDefault();
    setBanner(null);
    const parsedPrice = Number(editDishPrice);
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      setBanner({ type: 'error', text: 'Dish price must be greater than ₹0.' });
      return;
    }
    try {
      await apiFetch(`/menu-items/${itemId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editDishName.trim(),
          description: editDishDesc.trim(),
          price: parsedPrice,
        }),
      });
      setEditingItemId(null);
      setBanner({ type: 'success', text: `Updated dish '${editDishName.trim()}'.` });
      loadOwnerMenu();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Failed to update dish.',
      });
    }
  }

  function startEditRestaurant(rest: Restaurant) {
    setRestName(rest.name);
    setRestDesc(rest.description);
    setRestAddress(rest.address);
    setRestPhone(rest.contact_number);
    setEditingRestInfo(true);
  }

  async function handleSaveRestaurantInfo(e: React.FormEvent, restaurantId: number) {
    e.preventDefault();
    setBanner(null);
    try {
      await apiFetch(`/restaurants/${restaurantId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: restName.trim(),
          description: restDesc.trim(),
          address: restAddress.trim(),
          contact_number: restPhone.trim(),
        }),
      });
      setEditingRestInfo(false);
      setBanner({ type: 'success', text: 'Restaurant information updated.' });
      loadOwnerData();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Failed to update restaurant details.',
      });
    }
  }

  // --- DELIVERY HANDLERS ---
  async function handleDeliveryTransition(orderId: number, status: 'out_for_delivery' | 'delivered') {
    setBanner(null);
    try {
      await apiFetch(`/delivery/orders/${orderId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setBanner({ type: 'success', text: `Order #${orderId} marked as ${formatOrderStatus(status)}.` });
      loadDeliveryData();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Delivery status update failed.',
      });
    }
  }

  // --- RENDER DELIVERY PARTNER VIEW ---
  if (user.role === 'delivery') {
    const activeDeliveries = deliveryOrders.filter(
      (o) => o.status !== 'delivered' && o.status !== 'cancelled'
    );
    const outForDeliveryCount = activeDeliveries.filter(
      (o) => o.status === 'out_for_delivery'
    ).length;
    const completedDeliveries = deliveryOrders.filter((o) => o.status === 'delivered');

    return (
      <div className="mx-auto max-w-[1200px] px-4 py-8 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-semibold text-[#C81E1E]">Delivery Partner Workspace</p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
              Assigned Campus Deliveries
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Guideline: Pick up strictly your assigned orders from your assigned campus
              restaurants, mark Out for Delivery when departing, and complete upon student handoff.
            </p>
          </div>
          <button
            type="button"
            onClick={loadDeliveryData}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Refresh</span>
          </button>
        </div>

        {/* Delivery Partner KPI Strip */}
        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs font-medium text-slate-500">Assigned Queue</p>
            <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
              {activeDeliveries.length}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs font-medium text-slate-500">Out for Delivery</p>
            <p className="mt-1 font-mono text-2xl font-bold text-amber-700 tabular-nums">
              {outForDeliveryCount}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs font-medium text-slate-500">Completed Deliveries</p>
            <p className="mt-1 font-mono text-2xl font-bold text-[#15803D] tabular-nums">
              {completedDeliveries.length}
            </p>
          </div>
        </div>

        {/* Delivery Sub-Tabs */}
        <div className="mt-6 flex items-center gap-1 rounded-lg bg-slate-100 p-1 sm:w-fit">
          <button
            type="button"
            onClick={() => setDeliverySubTab('active')}
            className={`rounded-md px-4 py-2 text-sm font-semibold whitespace-nowrap ${
              deliverySubTab === 'active'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Active Deliveries ({activeDeliveries.length})
          </button>
          <button
            type="button"
            onClick={() => setDeliverySubTab('history')}
            className={`rounded-md px-4 py-2 text-sm font-semibold whitespace-nowrap ${
              deliverySubTab === 'history'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Completed History ({completedDeliveries.length})
          </button>
        </div>

        {banner && (
          <div
            className={`mt-6 rounded-lg border px-4 py-3 text-sm ${
              banner.type === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-red-200 bg-red-50 text-red-900'
            }`}
          >
            {banner.text}
          </div>
        )}

        {deliverySubTab === 'active' ? (
          <div className="mt-6">
            {loading ? (
              <div className="h-40 animate-pulse rounded-xl border border-slate-200 bg-white" />
            ) : activeDeliveries.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
                No active deliveries assigned right now. When a restaurant owner assigns a ready
                order to you, it will appear here immediately.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                {activeDeliveries.map((order) => (
                  <article key={order.id} className="rounded-xl border border-slate-200 bg-white p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-mono text-xs text-slate-500 tabular-nums">
                          Order #{order.id} · {formatRelativeTime(order.created_at)}
                        </p>
                        <h3 className="mt-1 text-base font-bold text-slate-900">
                          Pickup: {order.restaurant_name}
                        </h3>
                        <p className="text-xs text-slate-500">{order.restaurant_address}</p>
                      </div>
                      <span
                        className={`rounded-md border px-2.5 py-1 text-xs font-semibold ${getStatusTone(
                          order.status
                        )}`}
                      >
                        {formatOrderStatus(order.status)}
                      </span>
                    </div>

                    <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-sm">
                      <p className="text-xs font-semibold text-slate-500">Drop-off Location</p>
                      <p className="mt-0.5 font-semibold text-slate-900">{order.delivery_address}</p>
                      <p className="mt-1 text-xs text-slate-600">
                        Customer: {order.customer_name} ·{' '}
                        {order.items.map((i) => `${i.quantity}x ${i.item_name}`).join(', ')}
                      </p>
                    </div>

                    <div className="mt-4 flex justify-end gap-2">
                      {order.status === 'assigned' && (
                        <button
                          type="button"
                          onClick={() => handleDeliveryTransition(order.id, 'out_for_delivery')}
                          className="rounded-lg bg-[#C81E1E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#A61B1B]"
                        >
                          Mark Out for Delivery
                        </button>
                      )}
                      {order.status === 'out_for_delivery' && (
                        <button
                          type="button"
                          onClick={() => handleDeliveryTransition(order.id, 'delivered')}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#15803D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#166534]"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          <span>Complete Delivery</span>
                        </button>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="mt-6 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
            {completedDeliveries.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500">
                No completed deliveries yet.
              </p>
            ) : (
              completedDeliveries.map((order) => (
                <div
                  key={order.id}
                  className="flex flex-wrap items-center justify-between gap-4 p-5 text-sm"
                >
                  <div>
                    <p className="font-semibold text-slate-900">
                      Order #{order.id} · {order.restaurant_name}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-600">
                      Dropped at {order.delivery_address} · Customer: {order.customer_name}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {order.items.map((i) => `${i.quantity}x ${i.item_name}`).join(', ')}
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="font-mono text-xs font-semibold text-[#15803D] tabular-nums">
                      Delivered
                    </span>
                    <p className="mt-0.5 text-xs text-slate-400">
                      {formatRelativeTime(order.updated_at)}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    );
  }

  // --- RENDER RESTAURANT OWNER VIEW ---
  return (
    <div className="mx-auto max-w-[1200px] px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold text-[#C81E1E]">Restaurant Owner Workspace</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            Kitchen Operations &amp; Revenue
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Guideline: Accept incoming orders, transition dishes through Preparing &amp; Ready,
            assign delivery partners, keep live menus accurate, and resolve refunds across{' '}
            {restaurants.map((r) => r.name).join(', ') || 'your campus kitchens'}.
          </p>
        </div>

        <button
          type="button"
          onClick={loadOwnerData}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Refresh</span>
        </button>
      </div>

      {banner && (
        <div
          className={`mt-6 rounded-lg border px-4 py-3 text-sm ${
            banner.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-red-200 bg-red-50 text-red-900'
          }`}
        >
          {banner.text}
        </div>
      )}

      {/* Owner KPI Strip */}
      {stats && (
        <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs font-medium text-slate-500">Total Orders</p>
            <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
              {stats.total_orders}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs font-medium text-slate-500">Pending Queue</p>
            <p className="mt-1 font-mono text-2xl font-bold text-amber-700 tabular-nums">
              {stats.pending_orders}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs font-medium text-slate-500">Completed</p>
            <p className="mt-1 font-mono text-2xl font-bold text-[#15803D] tabular-nums">
              {stats.completed_orders}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs font-medium text-slate-500">Cancelled</p>
            <p className="mt-1 font-mono text-2xl font-bold text-[#B91C1C] tabular-nums">
              {stats.cancelled_orders}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs font-medium text-slate-500">Gross Revenue</p>
            <p className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
              {formatINR(stats.gross_revenue)}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs font-medium text-slate-500">Net Revenue</p>
            <p className="mt-1 font-mono text-xl font-bold text-[#15803D] tabular-nums">
              {formatINR(stats.net_revenue)}
            </p>
          </div>
        </div>
      )}

      {/* Owner Workspace Tabs */}
      <div className="mt-8 flex items-center gap-1 rounded-lg bg-slate-100 p-1 sm:w-fit">
        <button
          type="button"
          onClick={() => setOwnerSubTab('orders')}
          className={`rounded-md px-4 py-2 text-sm font-semibold whitespace-nowrap ${
            ownerSubTab === 'orders'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Order Queue ({ownerOrders.length})
        </button>
        <button
          type="button"
          onClick={() => setOwnerSubTab('menu')}
          className={`rounded-md px-4 py-2 text-sm font-semibold whitespace-nowrap ${
            ownerSubTab === 'menu'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Menu Management
        </button>
        <button
          type="button"
          onClick={() => setOwnerSubTab('reminders')}
          className={`rounded-md px-4 py-2 text-sm font-semibold whitespace-nowrap ${
            ownerSubTab === 'reminders'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Reminders ({reminders.filter((r) => r.status === 'open').length} Open)
        </button>
      </div>

      {/* Tab 1: Order Queue */}
      {ownerSubTab === 'orders' && (() => {
        const filteredOwnerOrders = ownerOrders.filter((o) => {
          if (ownerOrderFilter === 'all') return true;
          if (ownerOrderFilter === 'refund_requested') return o.return_status === 'requested';
          return o.status === ownerOrderFilter;
        });
        const ownerFilters = [
          { id: 'all', label: 'All' },
          { id: 'placed', label: 'Placed' },
          { id: 'accepted', label: 'Accepted' },
          { id: 'preparing', label: 'Preparing' },
          { id: 'ready', label: 'Ready' },
          { id: 'assigned', label: 'Assigned' },
          { id: 'out_for_delivery', label: 'Out for Delivery' },
          { id: 'delivered', label: 'Delivered' },
          { id: 'cancelled', label: 'Cancelled' },
          { id: 'refund_requested', label: 'Refund Requests' },
        ];
        return (
        <div className="mt-6 space-y-4">
          <div className="flex flex-wrap items-center gap-1.5 rounded-lg bg-slate-100 p-1">
            {ownerFilters.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setOwnerOrderFilter(f.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  ownerOrderFilter === f.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {loading ? (
            <div className="h-40 animate-pulse rounded-xl border border-slate-200 bg-white" />
          ) : filteredOwnerOrders.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
              No orders matching this filter.
            </div>
          ) : (
            filteredOwnerOrders.map((order) => (
              <article key={order.id} className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3.5">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono font-semibold text-slate-900 tabular-nums">
                        Order #{order.id}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{order.restaurant_name}</span>
                      <span aria-hidden="true">·</span>
                      <span>Customer: {order.customer_name}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatRelativeTime(order.created_at)}</span>
                    </div>
                    <p className="mt-1 text-sm text-slate-700">
                      {order.items.map((i) => `${i.quantity}x ${i.item_name}`).join(', ')}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Deliver to: {order.delivery_address}
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <span
                      className={`rounded-md border px-2.5 py-1 text-xs font-semibold ${getStatusTone(
                        order.status
                      )}`}
                    >
                      {formatOrderStatus(order.status)}
                    </span>
                    <span className="font-mono text-base font-bold text-slate-900 tabular-nums">
                      {formatINR(order.subtotal)}
                    </span>
                  </div>
                </div>

                {/* Refund Review Callout */}
                {order.return_status === 'requested' && (
                  <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm">
                    <div>
                      <p className="font-semibold text-amber-900">
                        Refund Request Pending Review
                      </p>
                      <p className="text-xs text-amber-800">Reason: {order.return_reason}</p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => handleRefundDecision(order.id, 'approved')}
                        className="rounded-md bg-[#15803D] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#166534]"
                      >
                        Approve Refund
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRefundDecision(order.id, 'rejected')}
                        className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                )}

                {/* State Machine Action Controls */}
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  {order.status === 'placed' && (
                    <button
                      type="button"
                      onClick={() => handleOwnerTransition(order.id, 'accepted')}
                      className="rounded-lg bg-[#C81E1E] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#A61B1B]"
                    >
                      Accept Order
                    </button>
                  )}
                  {order.status === 'accepted' && (
                    <button
                      type="button"
                      onClick={() => handleOwnerTransition(order.id, 'preparing')}
                      className="rounded-lg bg-[#C81E1E] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#A61B1B]"
                    >
                      Mark Preparing
                    </button>
                  )}
                  {order.status === 'preparing' && (
                    <button
                      type="button"
                      onClick={() => handleOwnerTransition(order.id, 'ready')}
                      className="rounded-lg bg-[#C81E1E] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#A61B1B]"
                    >
                      Mark Ready for Pickup
                    </button>
                  )}
                  {order.status === 'ready' && (
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={selectedPartnerByOrder[order.id] || partners[0]?.id || ''}
                        onChange={(e) =>
                          setSelectedPartnerByOrder((prev) => ({
                            ...prev,
                            [order.id]: Number(e.target.value),
                          }))
                        }
                        aria-label="Select delivery partner"
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                      >
                        {partners.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.full_name} ({p.email})
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => handleAssignPartner(order.id)}
                        className="rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                      >
                        Assign Delivery Partner
                      </button>
                    </div>
                  )}

                  {['placed', 'accepted', 'preparing', 'ready', 'assigned'].includes(
                    order.status
                  ) && (
                    <button
                      type="button"
                      onClick={() => handleOwnerTransition(order.id, 'cancelled')}
                      className="ml-auto rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
                    >
                      Cancel &amp; Refund
                    </button>
                  )}
                </div>
              </article>
            ))
          )}
        </div>
        );
      })()}

      {/* Tab 2: Menu Management */}
      {ownerSubTab === 'menu' && (() => {
        const activeRest = restaurants.find((r) => r.id === activeRestaurantId);
        return (
        <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="lg:col-span-8">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                {restaurants.map((rest) => (
                  <button
                    key={rest.id}
                    type="button"
                    onClick={() => {
                      setActiveRestaurantId(rest.id);
                      setEditingRestInfo(false);
                      setEditingItemId(null);
                    }}
                    className={`rounded-lg border px-3.5 py-2 text-xs font-semibold whitespace-nowrap ${
                      activeRestaurantId === rest.id
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {rest.name}
                  </button>
                ))}
              </div>
              {activeRest && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      editingRestInfo ? setEditingRestInfo(false) : startEditRestaurant(activeRest)
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    <span>{editingRestInfo ? 'Close Info Editor' : 'Edit Restaurant Info'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleRestaurantOpen(activeRest)}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Kitchen Status: {activeRest.is_open ? 'Open' : 'Closed'}
                  </button>
                </div>
              )}
            </div>

            {activeRest && editingRestInfo && (
              <form
                onSubmit={(e) => handleSaveRestaurantInfo(e, activeRest.id)}
                className="mb-5 space-y-3 rounded-xl border border-slate-200 bg-white p-5"
              >
                <h3 className="text-sm font-bold text-slate-900">
                  Update {activeRest.name} Details
                </h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="edit-rest-name"
                      className="mb-1 block text-xs font-medium text-slate-700"
                    >
                      Restaurant Name
                    </label>
                    <input
                      id="edit-rest-name"
                      type="text"
                      required
                      minLength={2}
                      value={restName}
                      onChange={(e) => setRestName(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#C81E1E]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="edit-rest-phone"
                      className="mb-1 block text-xs font-medium text-slate-700"
                    >
                      Contact Number
                    </label>
                    <input
                      id="edit-rest-phone"
                      type="text"
                      required
                      minLength={6}
                      value={restPhone}
                      onChange={(e) => setRestPhone(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#C81E1E]"
                    />
                  </div>
                </div>
                <div>
                  <label
                    htmlFor="edit-rest-address"
                    className="mb-1 block text-xs font-medium text-slate-700"
                  >
                    Campus Address
                  </label>
                  <input
                    id="edit-rest-address"
                    type="text"
                    required
                    minLength={4}
                    value={restAddress}
                    onChange={(e) => setRestAddress(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#C81E1E]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="edit-rest-desc"
                    className="mb-1 block text-xs font-medium text-slate-700"
                  >
                    Description
                  </label>
                  <textarea
                    id="edit-rest-desc"
                    rows={2}
                    value={restDesc}
                    onChange={(e) => setRestDesc(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#C81E1E]"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingRestInfo(false)}
                    className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    Save Restaurant Info
                  </button>
                </div>
              </form>
            )}

            <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
              {menuItems.map((item) => (
                <div key={item.id} className="p-4">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-slate-900">{item.name}</p>
                      <p className="text-xs text-slate-500">{item.description}</p>
                      <p className="mt-1 font-mono text-xs font-bold text-slate-900 tabular-nums">
                        {formatINR(item.price)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          editingItemId === item.id
                            ? setEditingItemId(null)
                            : startEditMenuItem(item)
                        }
                        aria-label={`Edit ${item.name}`}
                        className="flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 text-slate-600 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleAvailability(item)}
                        className={`rounded-md border px-3 py-1.5 text-xs font-semibold ${
                          item.is_available
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                            : 'border-slate-300 bg-slate-100 text-slate-600'
                        }`}
                      >
                        {item.is_available ? 'Available' : 'Sold Out'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSoftDeleteDish(item)}
                        aria-label={`Archive ${item.name}`}
                        className="flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-700"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {editingItemId === item.id && (
                    <form
                      onSubmit={(e) => handleSaveMenuItemEdit(e, item.id)}
                      className="mt-3 space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5"
                    >
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <div className="sm:col-span-2">
                          <label
                            htmlFor={`edit-dish-name-${item.id}`}
                            className="mb-1 block text-xs font-medium text-slate-700"
                          >
                            Dish Name
                          </label>
                          <input
                            id={`edit-dish-name-${item.id}`}
                            type="text"
                            required
                            minLength={2}
                            value={editDishName}
                            onChange={(e) => setEditDishName(e.target.value)}
                            className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm outline-none focus:border-[#C81E1E]"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor={`edit-dish-price-${item.id}`}
                            className="mb-1 block text-xs font-medium text-slate-700"
                          >
                            Price (INR)
                          </label>
                          <input
                            id={`edit-dish-price-${item.id}`}
                            type="number"
                            required
                            min="1"
                            step="0.5"
                            value={editDishPrice}
                            onChange={(e) => setEditDishPrice(e.target.value)}
                            className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 font-mono text-sm outline-none focus:border-[#C81E1E]"
                          />
                        </div>
                      </div>
                      <div>
                        <label
                          htmlFor={`edit-dish-desc-${item.id}`}
                          className="mb-1 block text-xs font-medium text-slate-700"
                        >
                          Description
                        </label>
                        <textarea
                          id={`edit-dish-desc-${item.id}`}
                          rows={2}
                          value={editDishDesc}
                          onChange={(e) => setEditDishDesc(e.target.value)}
                          className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm outline-none focus:border-[#C81E1E]"
                        />
                      </div>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingItemId(null)}
                          className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="rounded-md bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                        >
                          Save Changes
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-4">
            <form
              onSubmit={handleAddMenuItem}
              className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
            >
              <h3 className="text-base font-bold text-slate-900">Add New Dish</h3>
              <div>
                <label
                  htmlFor="new-dish-name"
                  className="mb-1 block text-xs font-medium text-slate-700"
                >
                  Dish Name
                </label>
                <input
                  id="new-dish-name"
                  type="text"
                  required
                  minLength={2}
                  value={newDishName}
                  onChange={(e) => setNewDishName(e.target.value)}
                  placeholder="Chole Bhature Combo"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#C81E1E]"
                />
              </div>
              <div>
                <label
                  htmlFor="new-dish-desc"
                  className="mb-1 block text-xs font-medium text-slate-700"
                >
                  Description
                </label>
                <textarea
                  id="new-dish-desc"
                  rows={2}
                  value={newDishDesc}
                  onChange={(e) => setNewDishDesc(e.target.value)}
                  placeholder="Spiced Amritsari chickpeas with two fluffy bhature and pickled onions."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#C81E1E]"
                />
              </div>
              <div>
                <label
                  htmlFor="new-dish-price"
                  className="mb-1 block text-xs font-medium text-slate-700"
                >
                  Price (INR)
                </label>
                <input
                  id="new-dish-price"
                  type="number"
                  required
                  min="1"
                  step="0.5"
                  value={newDishPrice}
                  onChange={(e) => setNewDishPrice(e.target.value)}
                  placeholder="140"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm outline-none focus:border-[#C81E1E]"
                />
              </div>
              <button
                type="submit"
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#C81E1E] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#A61B1B]"
              >
                <Plus className="h-4 w-4" />
                <span>Add to Menu</span>
              </button>
            </form>
          </div>
        </div>
        );
      })()}

      {/* Tab 3: Operational Reminders */}
      {ownerSubTab === 'reminders' && (
        <div className="mt-6 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
          {reminders.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">No operational reminders.</p>
          ) : (
            reminders.map((rem) => (
              <div key={rem.id} className="flex items-start justify-between gap-4 p-4">
                <div className="flex items-start gap-3">
                  <AlertCircle
                    className={`mt-0.5 h-4 w-4 shrink-0 ${
                      rem.status === 'open' ? 'text-amber-600' : 'text-emerald-600'
                    }`}
                  />
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{rem.message}</p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Type: {rem.reminder_type} · Order #{rem.order_id} ·{' '}
                      {formatRelativeTime(rem.created_at)}
                    </p>
                  </div>
                </div>
                <span
                  className={`rounded-md border px-2.5 py-0.5 text-xs font-semibold capitalize ${
                    rem.status === 'open'
                      ? 'border-amber-200 bg-amber-50 text-amber-800'
                      : 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  }`}
                >
                  {rem.status}
                </span>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
