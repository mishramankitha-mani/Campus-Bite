import React, { useCallback, useEffect, useState } from 'react';
import {
  Sparkles,
  MapPin,
  Receipt,
  Star,
  RotateCcw,
  XCircle,
  RefreshCw,
} from 'lucide-react';
import {
  apiFetch,
  ApiError,
  formatDateTime,
  formatINR,
  formatOrderStatus,
  formatRelativeTime,
  getStatusTone,
} from '../lib/api';
import {
  AIOrderAnalysis,
  Order,
  PaginatedResponse,
  PaymentLedgerEntry,
  User,
} from '../types/campus';

interface CustomerDashboardProps {
  user: User | null;
  onRequireLogin: () => void;
  onQuickCustomerLogin: () => Promise<void>;
}

const STATUS_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'placed', label: 'Placed' },
  { id: 'accepted', label: 'Accepted' },
  { id: 'preparing', label: 'Preparing' },
  { id: 'ready', label: 'Ready' },
  { id: 'assigned', label: 'Assigned' },
  { id: 'out_for_delivery', label: 'Out for Delivery' },
  { id: 'delivered', label: 'Delivered' },
  { id: 'cancelled', label: 'Cancelled' },
];

const LIFECYCLE_STEPS = [
  'placed',
  'accepted',
  'preparing',
  'ready',
  'assigned',
  'out_for_delivery',
  'delivered',
];

export function CustomerDashboard({
  user,
  onRequireLogin,
  onQuickCustomerLogin,
}: CustomerDashboardProps) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(false);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Inline Address Edit state
  const [editingOrderId, setEditingOrderId] = useState<number | null>(null);
  const [newAddress, setNewAddress] = useState('');

  // Inline Review state
  const [reviewOrderId, setReviewOrderId] = useState<number | null>(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');

  // Inline Refund Request state
  const [refundOrderId, setRefundOrderId] = useState<number | null>(null);
  const [refundReason, setRefundReason] = useState('');

  // Payment Ledger modal state
  const [ledgerOrderId, setLedgerOrderId] = useState<number | null>(null);
  const [ledgerEntries, setLedgerEntries] = useState<PaymentLedgerEntry[]>([]);
  const [ledgerLoading, setLedgerLoading] = useState(false);

  useEffect(() => {
    if (ledgerOrderId === null) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setLedgerOrderId(null);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [ledgerOrderId]);

  // Gemini AI state
  const [aiLoading, setAiLoading] = useState<'summary' | 'insights' | null>(null);
  const [aiResult, setAiResult] = useState<AIOrderAnalysis | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  const loadOrders = useCallback(async () => {
    if (!user || user.role !== 'customer') return;
    setLoading(true);
    try {
      const params = new URLSearchParams({ limit: '50' });
      if (statusFilter !== 'all') {
        params.set('status', statusFilter);
      }
      const res = await apiFetch<PaginatedResponse<Order>>(`/orders/my?${params.toString()}`);
      setOrders(res.items);
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Failed to load orders.',
      });
    } finally {
      setLoading(false);
    }
  }, [user, statusFilter]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  if (!user || user.role !== 'customer') {
    return (
      <div className="mx-auto max-w-[1280px] px-4 py-14 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-xl rounded-xl border border-slate-200 bg-white p-8 text-center">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Customer Orders &amp; Gemini AI Insights
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Sign in as a Campus Byte customer to view your order history, update addresses,
            request simulated refunds, and run AI-powered order analysis.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={onQuickCustomerLogin}
              className="rounded-lg bg-[#C81E1E] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#A61B1B]"
            >
              Sign In as Demo Customer
            </button>
            <button
              type="button"
              onClick={onRequireLogin}
              className="rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-900 hover:bg-slate-50"
            >
              Open Login / Register
            </button>
          </div>
        </div>
      </div>
    );
  }

  async function handleSaveAddress(orderId: number) {
    setBanner(null);
    try {
      await apiFetch<Order>(`/orders/${orderId}/address`, {
        method: 'PATCH',
        body: JSON.stringify({ delivery_address: newAddress.trim() }),
      });
      setEditingOrderId(null);
      setBanner({ type: 'success', text: `Delivery address updated for Order #${orderId}.` });
      loadOrders();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Could not update address.',
      });
    }
  }

  async function handleCancelOrder(orderId: number) {
    setBanner(null);
    try {
      await apiFetch<Order>(`/orders/${orderId}/cancel`, { method: 'POST' });
      setBanner({
        type: 'success',
        text: `Order #${orderId} cancelled and a full simulated refund was logged.`,
      });
      loadOrders();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Could not cancel order.',
      });
    }
  }

  async function handleSubmitReview(orderId: number) {
    setBanner(null);
    try {
      await apiFetch(`/orders/${orderId}/review`, {
        method: 'POST',
        body: JSON.stringify({ rating, comment: comment.trim() }),
      });
      setReviewOrderId(null);
      setComment('');
      setBanner({ type: 'success', text: `Review submitted for Order #${orderId}.` });
      loadOrders();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Could not submit review.',
      });
    }
  }

  async function handleSubmitRefund(orderId: number) {
    setBanner(null);
    try {
      await apiFetch(`/orders/${orderId}/return`, {
        method: 'POST',
        body: JSON.stringify({ reason: refundReason.trim() }),
      });
      setRefundOrderId(null);
      setRefundReason('');
      setBanner({
        type: 'success',
        text: `Refund request submitted for Order #${orderId}. Awaiting owner decision.`,
      });
      loadOrders();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Could not submit refund request.',
      });
    }
  }

  async function handleOpenLedger(orderId: number) {
    setLedgerOrderId(orderId);
    setLedgerLoading(true);
    try {
      const rows = await apiFetch<PaymentLedgerEntry[]>(`/orders/${orderId}/payments`);
      setLedgerEntries(rows);
    } catch {
      setLedgerEntries([]);
    } finally {
      setLedgerLoading(false);
    }
  }

  async function runGeminiAnalysis(type: 'summary' | 'insights') {
    setAiError(null);
    setAiLoading(type);
    try {
      const res = await apiFetch<AIOrderAnalysis>('/ai/orders', {
        method: 'POST',
        body: JSON.stringify({ type }),
      });
      setAiResult(res);
    } catch (err) {
      setAiError(err instanceof ApiError ? err.message : 'Gemini AI request failed.');
    } finally {
      setAiLoading(null);
    }
  }

  return (
    <div className="mx-auto max-w-[1280px] px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold text-slate-500">Customer Dashboard</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            My Orders &amp; Dining Insights
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Signed in as {user.full_name} ({user.email})
          </p>
        </div>

        <button
          type="button"
          onClick={loadOrders}
          className="inline-flex items-center gap-2 self-start rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
        >
          <RefreshCw className="h-4 w-4" />
          <span>Refresh Orders</span>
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

      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left: Order History & Lifecycle Controls */}
        <div className="lg:col-span-8">
          <div className="mb-5 flex flex-wrap items-center gap-1.5 rounded-lg bg-slate-100 p-1">
            {STATUS_FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setStatusFilter(f.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  statusFilter === f.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {loading ? (
            <div className="space-y-4">
              {[1, 2].map((i) => (
                <div key={i} className="h-44 animate-pulse rounded-xl border border-slate-200 bg-white" />
              ))}
            </div>
          ) : orders.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
              <p className="text-base font-semibold text-slate-900">No orders in this filter</p>
              <p className="mt-1 text-sm text-slate-500">
                Place an order from the Storefront or switch to All orders.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {orders.map((order) => {
                const stepIdx = LIFECYCLE_STEPS.indexOf(order.status);
                return (
                  <article
                    key={order.id}
                    className="rounded-xl border border-slate-200 bg-white p-5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                      <div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span className="font-mono font-semibold text-slate-900 tabular-nums">
                            Order #{order.id}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span title={formatDateTime(order.created_at)}>
                            {formatRelativeTime(order.created_at)} ({formatDateTime(order.created_at)})
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>Payment: {order.payment_status}</span>
                          {order.return_status !== 'none' && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-semibold text-amber-700">
                                Refund: {order.return_status}
                              </span>
                            </>
                          )}
                        </div>
                        <h3 className="mt-1 text-lg font-bold text-slate-900">
                          {order.restaurant_name}
                        </h3>
                      </div>

                      <div className="flex items-center gap-3">
                        <span
                          className={`rounded-md border px-2.5 py-1 text-xs font-semibold whitespace-nowrap ${getStatusTone(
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

                    {/* Progress Stepper (Hidden for cancelled) */}
                    {order.status !== 'cancelled' && (
                      <div className="mt-4 grid grid-cols-7 gap-1">
                        {LIFECYCLE_STEPS.map((st, idx) => (
                          <div key={st} className="flex flex-col gap-1">
                            <div
                              className={`h-1.5 rounded-sm ${
                                idx <= stepIdx ? 'bg-[#C81E1E]' : 'bg-slate-200'
                              }`}
                            />
                            <span className="hidden truncate text-[10px] text-slate-500 sm:block">
                              {formatOrderStatus(st)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Itemized Snapshot */}
                    <div className="mt-4 space-y-1.5 text-sm">
                      {order.items.map((item) => (
                        <div key={item.id} className="flex justify-between text-slate-700">
                          <span>
                            {item.quantity}x {item.item_name}
                          </span>
                          <span className="font-mono text-slate-900 tabular-nums">
                            {formatINR(item.line_total)}
                          </span>
                        </div>
                      ))}
                    </div>

                    <div className="mt-4 flex items-center gap-1.5 text-xs text-slate-600">
                      <MapPin className="h-3.5 w-3.5 text-slate-400" />
                      <span>Delivery to: {order.delivery_address}</span>
                      {order.delivery_partner_name && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>Rider: {order.delivery_partner_name}</span>
                        </>
                      )}
                    </div>

                    {/* Inline Address Editor */}
                    {editingOrderId === order.id && (
                      <div className="mt-4 flex flex-col gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:flex-row">
                        <input
                          type="text"
                          value={newAddress}
                          onChange={(e) => setNewAddress(e.target.value)}
                          placeholder="Updated hostel/building delivery address"
                          className="flex-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm outline-none focus:border-[#C81E1E]"
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => handleSaveAddress(order.id)}
                            className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                          >
                            Save Address
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingOrderId(null)}
                            className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Inline Review Form */}
                    {reviewOrderId === order.id && (
                      <div className="mt-4 space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-slate-700">Rating:</span>
                          {[1, 2, 3, 4, 5].map((starVal) => (
                            <button
                              key={starVal}
                              type="button"
                              onClick={() => setRating(starVal)}
                              className={`rounded px-2 py-1 font-mono text-xs font-semibold ${
                                rating === starVal
                                  ? 'bg-slate-900 text-white'
                                  : 'border border-slate-300 bg-white text-slate-700'
                              }`}
                            >
                              {starVal} ★
                            </button>
                          ))}
                        </div>
                        <textarea
                          rows={2}
                          value={comment}
                          onChange={(e) => setComment(e.target.value)}
                          placeholder="How was the food quality and campus delivery speed?"
                          className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#C81E1E]"
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => handleSubmitReview(order.id)}
                            className="rounded-md bg-[#C81E1E] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#A61B1B]"
                          >
                            Submit Review
                          </button>
                          <button
                            type="button"
                            onClick={() => setReviewOrderId(null)}
                            className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Inline Refund Request Form */}
                    {refundOrderId === order.id && (
                      <div className="mt-4 space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
                        <textarea
                          rows={2}
                          value={refundReason}
                          onChange={(e) => setRefundReason(e.target.value)}
                          placeholder="Describe the issue (e.g. spilled packaging, missing dish)..."
                          className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#C81E1E]"
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => handleSubmitRefund(order.id)}
                            className="rounded-md bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                          >
                            Submit Refund Request
                          </button>
                          <button
                            type="button"
                            onClick={() => setRefundOrderId(null)}
                            className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Action Row (Strict State-Driven Visibility) */}
                    <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3.5">
                      {order.status === 'placed' && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingOrderId(order.id);
                              setNewAddress(order.delivery_address);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            <MapPin className="h-3.5 w-3.5" />
                            <span>Edit Address</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCancelOrder(order.id)}
                            className="inline-flex items-center gap-1.5 rounded-md border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            <span>Cancel &amp; Refund</span>
                          </button>
                        </>
                      )}

                      {order.status === 'delivered' && !order.has_review && (
                        <button
                          type="button"
                          onClick={() => setReviewOrderId(order.id)}
                          className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <Star className="h-3.5 w-3.5" />
                          <span>Write Review</span>
                        </button>
                      )}

                      {order.status === 'delivered' && order.return_status === 'none' && (
                        <button
                          type="button"
                          onClick={() => setRefundOrderId(order.id)}
                          className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          <span>Request Refund</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleOpenLedger(order.id)}
                        className="ml-auto inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        <Receipt className="h-3.5 w-3.5" />
                        <span>Payment Ledger</span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Gemini AI Order Summary & Personalized Insights */}
        <aside className="lg:col-span-4">
          <div className="sticky top-24 rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex items-center gap-2 text-[#C81E1E]">
              <Sparkles className="h-4 w-4" />
              <span className="text-xs font-semibold">Google Gemini Integration</span>
            </div>
            <h2 className="mt-1.5 text-lg font-bold tracking-tight text-slate-900">
              AI Order Analyst
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-slate-600">
              Analyzes your latest 5 orders with server-computed INR gross vs. net spending and
              zero PII sent to the model. Limited to 10 requests/hour per customer.
            </p>

            <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-1">
              <button
                type="button"
                disabled={aiLoading !== null}
                onClick={() => runGeminiAnalysis('summary')}
                className="rounded-lg bg-[#C81E1E] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#A61B1B] disabled:opacity-60"
              >
                {aiLoading === 'summary' ? 'Generating Summary...' : 'Generate Order Summary'}
              </button>
              <button
                type="button"
                disabled={aiLoading !== null}
                onClick={() => runGeminiAnalysis('insights')}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-900 transition-colors hover:bg-slate-50 disabled:opacity-60"
              >
                {aiLoading === 'insights'
                  ? 'Generating Insights...'
                  : 'Generate Personalized Insights'}
              </button>
            </div>

            {aiError && (
              <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3.5 text-xs leading-relaxed text-red-800">
                {aiError}
              </div>
            )}

            {aiResult && (
              <div className="mt-5 border-t border-slate-200 pt-5">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span className="font-semibold capitalize text-slate-900">
                    {aiResult.type === 'summary' ? 'AI Order Summary' : 'Personalized Insights'}
                  </span>
                  <span className="font-mono tabular-nums">
                    {aiResult.orders_analyzed} orders ·{' '}
                    {aiResult.remaining_quota !== undefined
                      ? `${aiResult.remaining_quota}/10 left`
                      : '10/hr quota'}
                  </span>
                </div>

                {aiResult.metrics && (
                  <div className="mt-3 grid grid-cols-2 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                    <div>
                      <p className="text-slate-500">Gross Value</p>
                      <p className="mt-0.5 font-mono font-bold text-slate-900 tabular-nums">
                        {formatINR(aiResult.metrics.gross_order_value_inr)}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500">Net Spending</p>
                      <p className="mt-0.5 font-mono font-bold text-[#15803D] tabular-nums">
                        {formatINR(aiResult.metrics.net_spending_inr)}
                      </p>
                    </div>
                  </div>
                )}

                <div className="mt-4 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                  {aiResult.response}
                </div>
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* Payment Ledger Modal */}
      {ledgerOrderId !== null && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ledger-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setLedgerOrderId(null);
          }}
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 id="ledger-modal-title" className="text-base font-bold text-slate-900">
                Payment Ledger — Order #{ledgerOrderId}
              </h3>
              <button
                type="button"
                onClick={() => setLedgerOrderId(null)}
                className="text-sm font-semibold text-slate-500 hover:text-slate-900"
              >
                Close
              </button>
            </div>
            <div className="mt-4 space-y-3">
              {ledgerLoading ? (
                <div className="h-20 animate-pulse rounded-lg bg-slate-100" />
              ) : ledgerEntries.length === 0 ? (
                <p className="text-sm text-slate-500">No ledger transactions found.</p>
              ) : (
                ledgerEntries.map((entry) => (
                  <div
                    key={entry.id}
                    className="flex items-center justify-between rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm"
                  >
                    <div>
                      <p className="font-semibold capitalize text-slate-900">
                        {entry.transaction_type} ({entry.transaction_status})
                      </p>
                      <p className="font-mono text-xs text-slate-500">
                        {entry.transaction_reference}
                      </p>
                    </div>
                    <span
                      className={`font-mono font-bold tabular-nums ${
                        entry.transaction_type === 'refund' ? 'text-[#B91C1C]' : 'text-[#15803D]'
                      }`}
                    >
                      {entry.transaction_type === 'refund' ? '-' : '+'}
                      {formatINR(entry.amount)}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
