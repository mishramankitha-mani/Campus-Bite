import React, { useState } from 'react';
import { ArrowRight, Sparkles } from 'lucide-react';
import { apiFetch, ApiError, formatINR } from '../lib/api';
import {
  AIRecommendResponse,
  CartEntry,
  MenuItem,
  Restaurant,
  User,
} from '../types/campus';

const QUICK_CRAVINGS = [
  'Crispy South Indian breakfast under ₹150',
  'Cheesy stone-baked pizza for study night',
  'Spicy Hyderabadi chicken biryani dinner',
  'Street-style momos & hakka noodles',
  'Warm waffle or cold coffee dessert',
  'Homestyle thali or stuffed paratha meal',
];

interface AIConciergeViewProps {
  user: User | null;
  cart: CartEntry[];
  onAddToCart: (item: MenuItem, restaurant: Restaurant) => void;
  onOpenRestaurant: (restaurant: Restaurant) => void;
  onRequireLogin: () => void;
}

export function AIConciergeView({
  user,
  cart,
  onAddToCart,
  onOpenRestaurant,
  onRequireLogin,
}: AIConciergeViewProps) {
  const [craving, setCraving] = useState('');
  const [dietary, setDietary] = useState<'all' | 'veg' | 'non_veg'>('all');
  const [budget, setBudget] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AIRecommendResponse | null>(null);

  const canOrder = user?.role === 'customer';

  async function runRecommendation(cravingOverride?: string) {
    const query = (cravingOverride ?? craving).trim();
    if (query.length < 3) {
      setError('Tell us what you feel like eating (at least 3 characters).');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<AIRecommendResponse>('/ai/recommend', {
        method: 'POST',
        body: JSON.stringify({
          craving: query,
          dietary,
          max_budget_inr: budget,
        }),
      });
      setResult(res);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Could not reach the AI food concierge right now.'
      );
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    runRecommendation();
  }

  return (
    <div className="mx-auto max-w-[1200px] px-4 py-8 sm:px-6 lg:px-8">
      <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
        <div className="flex flex-col justify-between gap-4 border-b border-slate-100 pb-5 sm:flex-row sm:items-end">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#C81E1E]">
              <Sparkles className="h-3.5 w-3.5" />
              <span>AI Restaurant &amp; Food Concierge</span>
            </p>
            <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-900">
              Smart Campus Food Suggestions
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-slate-600">
              Describe what you are craving across all 8 Campus Byte food points—Dosa Point, Pizza
              Point, Non Veg Point, Burger Point, Chai &amp; Snacks Point, Noodle &amp; Momos Point,
              Thali &amp; Paratha Point, and Dessert &amp; Shake Point.
            </p>
          </div>
          {result?.remaining_quota !== undefined && (
            <p className="font-mono text-xs text-slate-500 tabular-nums shrink-0">
              {result.remaining_quota} AI suggestions left this hour
            </p>
          )}
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row">
            <input
              type="text"
              value={craving}
              onChange={(e) => setCraving(e.target.value)}
              placeholder="e.g., Crispy veg snack under ₹150, spicy biryani for dinner, or chocolate waffle..."
              aria-label="Describe your food craving"
              className="flex-1 rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition-colors focus:border-[#C81E1E]"
            />
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#C81E1E] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#A61B1B] disabled:opacity-60 whitespace-nowrap"
            >
              <Sparkles className="h-4 w-4" />
              <span>{loading ? 'Finding matches...' : 'Get AI Suggestions'}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'veg', label: 'Veg Only' },
                  { id: 'non_veg', label: 'Non-Veg' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setDietary(opt.id)}
                  className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                    dietary === opt.id
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              {(
                [
                  { val: null, label: 'Any budget' },
                  { val: 150, label: 'Under ₹150' },
                  { val: 260, label: 'Under ₹260' },
                ] as const
              ).map((b) => (
                <button
                  key={String(b.val)}
                  type="button"
                  onClick={() => setBudget(b.val)}
                  className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                    budget === b.val
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {b.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-xs font-medium text-slate-500">Quick ideas:</span>
            {QUICK_CRAVINGS.map((preset) => (
              <button
                key={preset}
                type="button"
                disabled={loading}
                onClick={() => {
                  setCraving(preset);
                  runRecommendation(preset);
                }}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-100 disabled:opacity-60"
              >
                {preset}
              </button>
            ))}
          </div>
        </form>

        {error && (
          <div
            role="alert"
            className="mt-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
          >
            {error}
          </div>
        )}

        {loading && (
          <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-36 animate-pulse rounded-xl border border-slate-200 bg-slate-50"
              />
            ))}
          </div>
        )}

        {!loading && result && (
          <div className="mt-6 space-y-5 border-t border-slate-100 pt-6">
            <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-5 sm:flex-row sm:items-center">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#C81E1E]">
                  Top Restaurant Match · {result.recommended_restaurant.name}
                </p>
                <p className="mt-1 text-base font-semibold text-slate-900">{result.summary}</p>
                <p className="mt-1 text-xs text-slate-600">
                  {result.recommended_restaurant_reason}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpenRestaurant(result.recommended_restaurant)}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap"
              >
                <span>Open {result.recommended_restaurant.name}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {result.recommendations.length > 0 && (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                {result.recommendations.map((rec) => {
                  const inCartQty =
                    cart.find((c) => c.menuItem.id === rec.menu_item.id)?.quantity || 0;
                  return (
                    <article
                      key={rec.menu_item.id}
                      className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4"
                    >
                      <div>
                        <div className="flex items-start gap-3">
                          <div className="h-16 w-16 shrink-0 overflow-hidden rounded-lg border border-slate-100 bg-slate-100">
                            <img
                              src={rec.menu_item.image_url}
                              alt={rec.menu_item.name}
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover"
                            />
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-slate-500">
                              {rec.restaurant.name}
                            </p>
                            <h2 className="text-sm font-bold leading-snug text-slate-900">
                              {rec.menu_item.name}
                            </h2>
                            <p className="mt-0.5 font-mono text-sm font-bold text-slate-900 tabular-nums">
                              {formatINR(rec.menu_item.price)}
                            </p>
                          </div>
                        </div>
                        <p className="mt-3 text-xs leading-relaxed text-slate-600">{rec.reason}</p>
                      </div>

                      <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                        <button
                          type="button"
                          onClick={() => onOpenRestaurant(rec.restaurant)}
                          className="text-xs font-semibold text-slate-600 hover:text-slate-900"
                        >
                          View menu
                        </button>
                        {canOrder ? (
                          <button
                            type="button"
                            onClick={() => onAddToCart(rec.menu_item, rec.restaurant)}
                            className="rounded-lg bg-[#C81E1E] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#A61B1B] whitespace-nowrap"
                          >
                            {inCartQty > 0 ? `Add more (${inCartQty})` : 'Add to cart'}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={onRequireLogin}
                            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 transition-colors hover:border-[#C81E1E] hover:text-[#C81E1E] whitespace-nowrap"
                          >
                            Login to order
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
