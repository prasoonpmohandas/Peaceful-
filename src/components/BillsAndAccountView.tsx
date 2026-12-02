import {
  ArrowRight,
  CheckCircle2,
  ChefHat,
  Clock,
  Loader2,
  LogOut,
  MessageCircle,
  Minus,
  Plus,
  ReceiptText,
  RotateCcw,
  Sparkles,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { PROPERTY } from '../data/propertyData';
import { buildWhatsAppUrl } from '../services/telegram';
import type { CartItem, SavedCafeOrder } from '../types/cafe';

interface BillsAndAccountViewProps {
  cart: CartItem[];
  onReorderItem: (item: CartItem) => void;
  onReorderFullOrder: (items: CartItem[]) => void;
  onUpdateQuantity: (cartKey: string, delta: number) => void;
  onBrowseMenu: () => void;
  onOpenAdmin: () => void;
}

type BillFilter = 'all' | 'submitted' | 'settled';

function formatBillDateTime(ms: number): string {
  try {
    return new Intl.DateTimeFormat('en-IN', {
      day: 'numeric',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date(ms));
  } catch {
    return '';
  }
}

function formatReceiptForWhatsApp(order: SavedCafeOrder): string {
  const lines: string[] = [
    `Bill Copy — ${PROPERTY.name}`,
    `Bill #: ${order.billNumber}`,
    `Date: ${formatBillDateTime(order.createdAtMs)}`,
    `Guest: ${order.customerName}`,
  ];
  if (order.tableOrRoom) {
    lines.push(`Table / Room: ${order.tableOrRoom}`);
  }
  lines.push('');
  for (const item of order.items) {
    const details: string[] = [];
    if (item.portion) details.push(item.portion === 'half' ? 'Half' : 'Full');
    if (item.requiredChoiceLabel) details.push(item.requiredChoiceLabel);
    if (item.addOns.length > 0) {
      details.push(item.addOns.map((a) => `+ ${a.label}`).join(', '));
    }
    const suffix = details.length > 0 ? ` (${details.join(' · ')})` : '';
    lines.push(`• ${item.quantity} × ${item.name}${suffix} — ₹${item.unitPrice * item.quantity}`);
  }
  lines.push('');
  lines.push(`Total: ₹${order.totalAmount}`);
  lines.push(`Status: ${order.status === 'settled' ? 'Settled at Cafe' : 'Open Tab (Pay at Cafe)'}`);
  return lines.join('\n');
}

function GoogleMark() {
  return (
    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.82-.07-1.61-.21-2.36H12v4.47h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.73Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.93-2.9l-3.87-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.1A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.3a7.2 7.2 0 0 1 0-4.6V6.6H1.28a12 12 0 0 0 0 10.8l4-3.1Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.6l4 3.1c.95-2.84 3.6-4.95 6.72-4.95Z"
      />
    </svg>
  );
}

export function BillsAndAccountView({
  cart,
  onReorderItem,
  onReorderFullOrder,
  onUpdateQuantity,
  onBrowseMenu,
  onOpenAdmin,
}: BillsAndAccountViewProps) {
  const {
    user,
    profile,
    isAdmin,
    newKitchenOrderCount,
    authReady,
    authBusy,
    authError,
    orders,
    ordersLoading,
    suggestions,
    signInWithGoogle,
    signOutUser,
    markOrderSettled,
    clearAuthError,
  } = useAuth();

  const [billFilter, setBillFilter] = useState<BillFilter>('all');
  const [selectedBill, setSelectedBill] = useState<SavedCafeOrder | null>(null);
  const [settlingId, setSettlingId] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedBill) return;
    const updated = orders.find((o) => o.id === selectedBill.id);
    if (updated) {
      setSelectedBill(updated);
    }
  }, [orders, selectedBill]);

  useEffect(() => {
    if (!selectedBill) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSelectedBill(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedBill]);

  const openOrders = useMemo(() => orders.filter((o) => o.status === 'submitted'), [orders]);
  const openTabTotal = useMemo(
    () => openOrders.reduce((sum, o) => sum + o.totalAmount, 0),
    [openOrders],
  );
  const lifetimeSpend = useMemo(
    () => orders.reduce((sum, o) => sum + o.totalAmount, 0),
    [orders],
  );

  const visibleOrders = useMemo(() => {
    if (billFilter === 'all') return orders;
    return orders.filter((o) => o.status === billFilter);
  }, [billFilter, orders]);

  const handleMarkSettled = async (orderId: string) => {
    setSettlingId(orderId);
    try {
      await markOrderSettled(orderId);
    } finally {
      setSettlingId(null);
    }
  };

  if (!authReady) {
    return (
      <section className="py-16 flex flex-col items-center justify-center gap-3 text-[#6E6E73]">
        <Loader2 className="w-6 h-6 animate-spin text-[#0D7C66]" />
        <p className="text-sm font-medium">Loading your cafe account...</p>
      </section>
    );
  }

  // Signed-Out Experience
  if (!user) {
    return (
      <section className="space-y-6">
        <div className="pt-2">
          <p className="text-xs font-semibold text-[#0D7C66] mb-1">Guest Account &amp; Bills</p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-[-0.03em] text-[#1D1D1F]">
            Orders &amp; Bills
          </h1>
          <p className="text-sm sm:text-[15px] text-[#6E6E73] mt-1.5 max-w-xl">
            Keep your Peaceful Cafe bills handy, check your running table tab, and reorder your
            favourite mountain dishes in one tap.
          </p>
        </div>

        {/* Sign-in Glass Hero Card */}
        <div className="ios-glass rounded-[28px] p-6 sm:p-8 space-y-5 max-w-2xl">
          <div className="w-12 h-12 rounded-2xl bg-[#0D7C66]/12 text-[#0D7C66] flex items-center justify-center">
            <ReceiptText className="w-6 h-6" aria-hidden="true" />
          </div>

          <div className="space-y-1.5">
            <h2 className="font-display text-2xl font-bold tracking-[-0.02em] text-[#1D1D1F]">
              Sign in for effortless reorders
            </h2>
            <p className="text-sm text-[#4B5563] leading-relaxed">
              Every cafe order you send while signed in is automatically saved as an itemized bill
              so you can track your stay spend and repeat past orders without scrolling.
            </p>
          </div>

          {authError && (
            <div className="rounded-2xl border border-red-200 bg-red-50 p-3.5 flex items-center justify-between gap-3 text-xs text-red-800">
              <span>{authError}</span>
              <button
                type="button"
                onClick={clearAuthError}
                className="font-semibold underline shrink-0 cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
            <motion.button
              type="button"
              whileTap={{ scale: 0.98 }}
              disabled={authBusy}
              onClick={() => void signInWithGoogle()}
              className="min-h-[48px] px-6 py-3 rounded-2xl bg-[#1D1D1F] text-white text-sm font-semibold hover:bg-black/85 disabled:opacity-60 transition-colors inline-flex items-center justify-center gap-2.5 shadow-sm cursor-pointer"
            >
              {authBusy ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Connecting Google...</span>
                </>
              ) : (
                <>
                  <span className="w-6 h-6 rounded-full bg-white flex items-center justify-center">
                    <GoogleMark />
                  </span>
                  <span>Continue with Google</span>
                </>
              )}
            </motion.button>

            <button
              type="button"
              onClick={onBrowseMenu}
              className="min-h-[48px] px-5 py-3 rounded-2xl bg-white border border-black/[0.08] text-[#1D1D1F] text-sm font-semibold hover:bg-black/[0.02] transition-colors cursor-pointer"
            >
              Continue as Guest
            </button>
          </div>

          <p className="text-xs text-[#6E6E73]">
            Ordering as a guest always works too—signing in simply remembers your bills and
            favourites across visits.
          </p>
        </div>

        {/* Clean iOS Inset Benefits List */}
        <div className="ios-glass rounded-[24px] divide-y divide-black/[0.06] overflow-hidden max-w-2xl">
          <div className="px-5 py-4 flex items-start gap-3.5">
            <span className="w-9 h-9 rounded-xl bg-[#0D7C66]/10 text-[#0D7C66] flex items-center justify-center shrink-0">
              <ReceiptText className="w-4 h-4" aria-hidden="true" />
            </span>
            <div>
              <h3 className="font-display text-[15px] font-semibold text-[#1D1D1F]">
                Itemized Cafe Bills
              </h3>
              <p className="text-xs sm:text-[13px] text-[#6E6E73] mt-0.5 leading-relaxed">
                Track open table orders across your stay and mark bills settled once you pay at the
                counter.
              </p>
            </div>
          </div>

          <div className="px-5 py-4 flex items-start gap-3.5">
            <span className="w-9 h-9 rounded-xl bg-[#0D7C66]/10 text-[#0D7C66] flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" aria-hidden="true" />
            </span>
            <div>
              <h3 className="font-display text-[15px] font-semibold text-[#1D1D1F]">
                Smart “Your Usual” Suggestions
              </h3>
              <p className="text-xs sm:text-[13px] text-[#6E6E73] mt-0.5 leading-relaxed">
                Remembers your favourite chai, parantha add-ons, Half/Full portions, and pasta
                sauces for 1-tap ordering.
              </p>
            </div>
          </div>

          <div className="px-5 py-4 flex items-start gap-3.5">
            <span className="w-9 h-9 rounded-xl bg-[#0D7C66]/10 text-[#0D7C66] flex items-center justify-center shrink-0">
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
            </span>
            <div>
              <h3 className="font-display text-[15px] font-semibold text-[#1D1D1F]">
                1-Tap Repeat Full Order
              </h3>
              <p className="text-xs sm:text-[13px] text-[#6E6E73] mt-0.5 leading-relaxed">
                Bring back an entire breakfast or dinner order straight into your bag with a single
                tap.
              </p>
            </div>
          </div>
        </div>
      </section>
    );
  }

  // Signed-In Experience
  const displayName = profile?.displayName || user.displayName || 'Cafe Guest';
  const avatarUrl = profile?.photoURL || user.photoURL || undefined;
  const initial = displayName.charAt(0).toUpperCase();

  return (
    <section className="space-y-6">
      {/* Header + Guest Profile Strip */}
      <div className="pt-2 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#0D7C66] mb-1">Welcome back</p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-[-0.03em] text-[#1D1D1F]">
            Your Orders &amp; Bills
          </h1>
        </div>

        <div className="ios-glass rounded-full pl-2 pr-3 py-1.5 inline-flex items-center gap-2.5 self-start sm:self-auto">
          {avatarUrl ? (
            <img
              src={avatarUrl}
              alt={displayName}
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-full object-cover border border-black/[0.08]"
            />
          ) : (
            <span className="w-8 h-8 rounded-full bg-[#0D7C66] text-white text-xs font-bold flex items-center justify-center">
              {initial}
            </span>
          )}
          <div className="pr-1">
            <p className="text-xs font-semibold text-[#1D1D1F] leading-tight">{displayName}</p>
            {profile?.defaultTableOrRoom && (
              <p className="text-[11px] text-[#6E6E73] leading-tight">
                {profile.defaultTableOrRoom}
              </p>
            )}
          </div>
          <button
            type="button"
            disabled={authBusy}
            onClick={() => void signOutUser()}
            aria-label="Sign out"
            className="min-h-[32px] px-2.5 rounded-full bg-black/[0.055] hover:bg-black/[0.1] text-[#3A3A3C] text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
          >
            <LogOut className="w-3 h-3" aria-hidden="true" />
            <span>Sign out</span>
          </button>
        </div>
      </div>

      {/* Admin Quick-Entry Card (visible only to authorized cafe hosts) */}
      {isAdmin && (
        <motion.button
          type="button"
          whileTap={{ scale: 0.99 }}
          onClick={onOpenAdmin}
          className="w-full rounded-[22px] bg-[#1D1D1F] text-white px-5 py-4 flex items-center justify-between gap-4 text-left shadow-md hover:bg-black/90 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <span className="w-10 h-10 rounded-xl bg-white/14 flex items-center justify-center shrink-0">
              <ChefHat className="w-5 h-5 text-emerald-300" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="font-display text-sm sm:text-base font-bold leading-snug">
                Admin Kitchen Dashboard &amp; AI Voice Alerts
              </p>
              <p className="text-xs text-white/75 truncate mt-0.5">
                {newKitchenOrderCount > 0
                  ? `${newKitchenOrderCount} new ${newKitchenOrderCount === 1 ? 'order' : 'orders'} waiting in kitchen`
                  : 'Open live order queue and enable spoken AI reminders'}
              </p>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-white/80 shrink-0" aria-hidden="true" />
        </motion.button>
      )}

      {/* Wallet-Style Running Tab & Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div className="rounded-[24px] bg-gradient-to-br from-[#0D7C66] to-[#0A5C4C] text-white p-5 sm:p-6 shadow-[0_14px_34px_rgba(13,124,102,0.22)] flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-[0.06em] text-white/80">
              Open Cafe Tab
            </span>
            <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-white/15 tabular-nums">
              {openOrders.length} {openOrders.length === 1 ? 'bill' : 'bills'}
            </span>
          </div>
          <div>
            <p className="font-display text-3xl sm:text-4xl font-bold tracking-[-0.03em] tabular-nums">
              ₹{openTabTotal}
            </p>
            <p className="text-xs text-white/80 mt-1">
              {openTabTotal > 0
                ? 'Pay comfortably at the cafe counter whenever you are ready.'
                : 'All settled up. Ready for your next chai or mountain meal.'}
            </p>
          </div>
        </div>

        <div className="ios-glass rounded-[24px] p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-[0.06em] text-[#6E6E73]">
              Saved History
            </span>
            <span className="text-xs font-semibold text-[#0D7C66] tabular-nums">
              {orders.length} {orders.length === 1 ? 'order' : 'orders'}
            </span>
          </div>
          <div className="flex items-end justify-between gap-3">
            <div>
              <p className="font-display text-3xl font-bold tracking-[-0.03em] text-[#1D1D1F] tabular-nums">
                ₹{lifetimeSpend}
              </p>
              <p className="text-xs text-[#6E6E73] mt-1">
                Total recorded across your Peaceful Cafe visits
              </p>
            </div>
            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              onClick={onBrowseMenu}
              className="min-h-[38px] px-4 py-1.5 rounded-full bg-[#0D7C66]/10 text-[#0D7C66] hover:bg-[#0D7C66] hover:text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Order Now
            </motion.button>
          </div>
        </div>
      </div>

      {/* Personalized Dish Suggestions */}
      {suggestions.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center gap-1.5 px-1">
            <Sparkles className="w-4 h-4 text-[#0D7C66]" aria-hidden="true" />
            <h2 className="font-display text-lg font-bold tracking-[-0.015em] text-[#1D1D1F]">
              Suggested from Your Past Orders
            </h2>
          </div>

          <div className="flex items-stretch gap-2.5 overflow-x-auto no-scrollbar pb-1 -mx-4 px-4 sm:mx-0 sm:px-0">
            {suggestions.map((s) => {
              const inCart = cart.find((c) => c.cartKey === s.item.cartKey);
              const meta: string[] = [];
              if (s.item.portion) meta.push(s.item.portion === 'half' ? 'Half' : 'Full');
              if (s.item.requiredChoiceLabel) meta.push(s.item.requiredChoiceLabel);
              if (s.item.addOns.length > 0) {
                meta.push(s.item.addOns.map((a) => `+ ${a.label}`).join(', '));
              }

              return (
                <div
                  key={s.cartKey}
                  className="ios-glass rounded-[20px] p-3.5 shrink-0 w-[216px] flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1">
                    <span className="text-[11px] font-semibold text-[#0D7C66] tabular-nums">
                      Ordered {s.orderCount}×
                    </span>
                    <p className="font-display text-sm font-semibold text-[#1D1D1F] leading-snug line-clamp-2">
                      {s.item.name}
                    </p>
                    {meta.length > 0 && (
                      <p className="text-[11px] text-[#6E6E73] line-clamp-1">{meta.join(' · ')}</p>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-1.5 border-t border-black/[0.05]">
                    <span className="font-display text-sm font-semibold text-[#1D1D1F] tabular-nums">
                      ₹{s.item.unitPrice}
                    </span>
                    {inCart ? (
                      <div className="inline-flex items-center rounded-full bg-[#0D7C66] text-white overflow-hidden">
                        <button
                          type="button"
                          onClick={() => onUpdateQuantity(inCart.cartKey, -1)}
                          aria-label={`Remove one ${s.item.name}`}
                          className="min-h-[30px] min-w-[28px] flex items-center justify-center hover:bg-black/10 cursor-pointer"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="px-2 text-xs font-bold tabular-nums">
                          {inCart.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => onUpdateQuantity(inCart.cartKey, 1)}
                          aria-label={`Add one more ${s.item.name}`}
                          className="min-h-[30px] min-w-[28px] flex items-center justify-center hover:bg-black/10 cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                    ) : (
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.94 }}
                        onClick={() => onReorderItem(s.item)}
                        className="min-h-[30px] px-3 py-1 rounded-full bg-[#0D7C66]/10 text-[#0D7C66] hover:bg-[#0D7C66] hover:text-white text-xs font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
                      >
                        <Plus className="w-3 h-3" aria-hidden="true" />
                        <span>Add</span>
                      </motion.button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Past Bills List */}
      <div className="space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-1">
          <h2 className="font-display text-xl font-bold tracking-[-0.02em] text-[#1D1D1F]">
            Past Orders &amp; Bills
          </h2>

          {orders.length > 0 && (
            <div
              role="group"
              aria-label="Filter bills"
              className="grid grid-cols-3 p-1 rounded-2xl bg-black/[0.055] w-full sm:w-64"
            >
              {(
                [
                  { value: 'all', label: 'All' },
                  { value: 'submitted', label: 'Open' },
                  { value: 'settled', label: 'Settled' },
                ] as const
              ).map((tab) => {
                const isSelected = billFilter === tab.value;
                return (
                  <button
                    key={tab.value}
                    type="button"
                    onClick={() => setBillFilter(tab.value)}
                    className={`relative min-h-[32px] rounded-[11px] text-xs font-semibold transition-colors cursor-pointer ${
                      isSelected ? 'text-[#1D1D1F]' : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                    }`}
                  >
                    {isSelected && (
                      <motion.span
                        layoutId="ios-bill-filter-thumb"
                        transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                        className="absolute inset-0 rounded-[11px] bg-white shadow-xs"
                      />
                    )}
                    <span className="relative z-10">{tab.label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {ordersLoading ? (
          <div className="ios-glass rounded-[24px] p-10 flex flex-col items-center justify-center gap-2.5 text-[#6E6E73]">
            <Loader2 className="w-5 h-5 animate-spin text-[#0D7C66]" />
            <p className="text-sm">Fetching your saved bills...</p>
          </div>
        ) : visibleOrders.length === 0 ? (
          <div className="ios-glass rounded-[24px] p-8 sm:p-10 text-center space-y-3">
            <UtensilsCrossed className="w-8 h-8 text-[#0D7C66] mx-auto" />
            <h3 className="font-display text-lg font-bold text-[#1D1D1F]">
              {orders.length === 0 ? 'No saved bills yet' : 'No bills in this filter'}
            </h3>
            <p className="text-sm text-[#6E6E73] max-w-sm mx-auto">
              {orders.length === 0
                ? 'Your first cafe order will appear right here as an itemized bill, along with personalized quick-reorder suggestions.'
                : 'Switch to All to see your complete cafe order history.'}
            </p>
            <button
              type="button"
              onClick={orders.length === 0 ? onBrowseMenu : () => setBillFilter('all')}
              className="min-h-[42px] px-5 py-2 rounded-full bg-[#0D7C66] text-white text-sm font-semibold hover:bg-[#0A6352] transition-colors cursor-pointer"
            >
              {orders.length === 0 ? 'Explore Cafe Menu' : 'Show All Bills'}
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {visibleOrders.map((order) => {
              const isSettled = order.status === 'settled';
              const summaryPreview = order.items
                .slice(0, 3)
                .map((i) => `${i.quantity}× ${i.name}`)
                .join(', ');
              const extraCount = order.items.length > 3 ? ` +${order.items.length - 3} more` : '';

              return (
                <div
                  key={order.id}
                  className="ios-glass rounded-[22px] p-4 sm:p-5 space-y-3.5 transition-all"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center flex-wrap gap-2">
                        <span className="font-display text-[15px] font-bold text-[#1D1D1F] tabular-nums">
                          {order.billNumber}
                        </span>
                        <span
                          className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                            isSettled
                              ? 'bg-black/[0.06] text-[#6E6E73]'
                              : 'bg-[#0D7C66]/12 text-[#0D7C66]'
                          }`}
                        >
                          {isSettled ? 'Settled' : 'Open Tab'}
                        </span>
                      </div>
                      <p className="text-xs text-[#6E6E73] mt-0.5">
                        {formatBillDateTime(order.createdAtMs)}
                        {order.tableOrRoom ? ` · ${order.tableOrRoom}` : ''}
                      </p>
                    </div>

                    <div className="text-right shrink-0">
                      <p className="font-display text-lg font-bold text-[#1D1D1F] tabular-nums">
                        ₹{order.totalAmount}
                      </p>
                      <p className="text-[11px] text-[#6E6E73] tabular-nums">
                        {order.itemCount} {order.itemCount === 1 ? 'item' : 'items'}
                      </p>
                    </div>
                  </div>

                  <p className="text-xs sm:text-[13px] text-[#4B5563] leading-relaxed">
                    {summaryPreview}
                    {extraCount && <span className="text-[#6E6E73]">{extraCount}</span>}
                  </p>

                  <div className="flex items-center flex-wrap gap-2 pt-1 border-t border-black/[0.05]">
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.96 }}
                      onClick={() => onReorderFullOrder(order.items)}
                      className="min-h-[36px] px-3.5 py-1.5 rounded-full bg-[#0D7C66] text-white text-xs font-semibold hover:bg-[#0A6352] transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Reorder Bill</span>
                    </motion.button>

                    <button
                      type="button"
                      onClick={() => setSelectedBill(order)}
                      className="min-h-[36px] px-3.5 py-1.5 rounded-full bg-white border border-black/[0.08] text-[#1D1D1F] text-xs font-semibold hover:bg-black/[0.02] transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <ReceiptText className="w-3.5 h-3.5 text-[#0D7C66]" aria-hidden="true" />
                      <span>View Receipt</span>
                    </button>

                    {!isSettled && (
                      <button
                        type="button"
                        disabled={settlingId === order.id}
                        onClick={() => void handleMarkSettled(order.id)}
                        className="min-h-[36px] px-3 py-1.5 rounded-full text-xs font-semibold text-[#6E6E73] hover:text-[#0D7C66] hover:bg-[#0D7C66]/8 transition-colors inline-flex items-center gap-1 ml-auto cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{settlingId === order.id ? 'Updating...' : 'Mark Paid'}</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Detailed iOS Bill Receipt Sheet */}
      <AnimatePresence>
        {selectedBill && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="bill-receipt-title"
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSelectedBill(null)}
              className="fixed inset-0 bg-black/35 backdrop-blur-sm"
            />

            <motion.div
              initial={{ opacity: 0, y: 40, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 30, scale: 0.98 }}
              transition={{ type: 'spring', stiffness: 380, damping: 32 }}
              className="relative z-10 w-full sm:max-w-md max-h-[88vh] ios-sheet rounded-t-[28px] sm:rounded-[28px] flex flex-col overflow-hidden text-[#1D1D1F]"
            >
              <div className="sm:hidden flex justify-center pt-3 pb-1 shrink-0" aria-hidden="true">
                <div className="w-9 h-1 rounded-full bg-black/15" />
              </div>

              <div className="px-6 py-4 border-b border-black/[0.06] flex items-center justify-between gap-4 shrink-0">
                <div>
                  <p className="text-xs font-semibold text-[#0D7C66]">{PROPERTY.name}</p>
                  <h3
                    id="bill-receipt-title"
                    className="font-display text-xl font-bold text-[#1D1D1F] tabular-nums"
                  >
                    Bill {selectedBill.billNumber}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedBill(null)}
                  aria-label="Close bill receipt"
                  className="w-8 h-8 rounded-full bg-black/[0.06] flex items-center justify-center text-[#6E6E73] hover:text-[#1D1D1F] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-6 space-y-5">
                <div className="rounded-2xl bg-white border border-black/[0.06] p-4 grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <p className="text-[#6E6E73]">Guest</p>
                    <p className="font-semibold text-[#1D1D1F] mt-0.5">
                      {selectedBill.customerName}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#6E6E73]">Placed On</p>
                    <p className="font-semibold text-[#1D1D1F] mt-0.5">
                      {formatBillDateTime(selectedBill.createdAtMs)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#6E6E73]">Table / Room</p>
                    <p className="font-semibold text-[#1D1D1F] mt-0.5">
                      {selectedBill.tableOrRoom || 'Cafe Table'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#6E6E73]">Bill Status</p>
                    <p
                      className={`font-semibold mt-0.5 ${
                        selectedBill.status === 'settled' ? 'text-[#6E6E73]' : 'text-[#0D7C66]'
                      }`}
                    >
                      {selectedBill.status === 'settled' ? 'Settled at Cafe' : 'Open Tab'}
                    </p>
                  </div>
                </div>

                <div className="rounded-2xl bg-white border border-black/[0.06] divide-y divide-black/[0.06] overflow-hidden">
                  {selectedBill.items.map((item) => {
                    const details: string[] = [];
                    if (item.portion) details.push(item.portion === 'half' ? 'Half' : 'Full');
                    if (item.requiredChoiceLabel) details.push(item.requiredChoiceLabel);
                    if (item.addOns.length > 0) {
                      details.push(item.addOns.map((a) => `+ ${a.label}`).join(', '));
                    }

                    return (
                      <div key={item.cartKey} className="px-4 py-3 flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#1D1D1F]">
                            {item.quantity} × {item.name}
                          </p>
                          {details.length > 0 && (
                            <p className="text-xs text-[#6E6E73] mt-0.5">{details.join(' · ')}</p>
                          )}
                        </div>
                        <span className="text-sm font-semibold text-[#1D1D1F] tabular-nums shrink-0">
                          ₹{item.unitPrice * item.quantity}
                        </span>
                      </div>
                    );
                  })}

                  <div className="px-4 py-3.5 bg-black/[0.02] flex items-baseline justify-between">
                    <span className="text-sm font-semibold text-[#6E6E73]">Total Bill</span>
                    <span className="font-display text-2xl font-bold text-[#1D1D1F] tabular-nums">
                      ₹{selectedBill.totalAmount}
                    </span>
                  </div>
                </div>

                {selectedBill.hasPahadiSpecial && (
                  <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3 flex items-start gap-2 text-xs text-amber-950">
                    <Clock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>Includes a slow-cooked Pahadi specialty (3–4 hours notice).</span>
                  </div>
                )}

                {selectedBill.notes && (
                  <div className="rounded-2xl bg-white border border-black/[0.06] p-3.5 text-xs">
                    <p className="font-semibold text-[#6E6E73] mb-1">Kitchen Notes</p>
                    <p className="text-[#1D1D1F]">{selectedBill.notes}</p>
                  </div>
                )}
              </div>

              <div className="p-5 pt-4 border-t border-black/[0.06] bg-white/80 space-y-2.5 shrink-0 pb-safe">
                <div className="flex items-center gap-2.5">
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.98 }}
                    onClick={() => {
                      const items = selectedBill.items;
                      setSelectedBill(null);
                      onReorderFullOrder(items);
                    }}
                    className="flex-1 min-h-[46px] px-4 py-2.5 rounded-2xl bg-[#0D7C66] text-white text-sm font-semibold hover:bg-[#0A6352] transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" aria-hidden="true" />
                    <span>Reorder Full Bill</span>
                  </motion.button>

                  {selectedBill.status !== 'settled' && (
                    <button
                      type="button"
                      disabled={settlingId === selectedBill.id}
                      onClick={() => void handleMarkSettled(selectedBill.id)}
                      className="min-h-[46px] px-4 py-2.5 rounded-2xl bg-white border border-black/[0.08] text-[#1D1D1F] text-sm font-semibold hover:bg-black/[0.02] transition-colors whitespace-nowrap cursor-pointer"
                    >
                      {settlingId === selectedBill.id ? 'Saving...' : 'Mark Paid'}
                    </button>
                  )}
                </div>

                <a
                  href={buildWhatsAppUrl(formatReceiptForWhatsApp(selectedBill))}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full min-h-[44px] px-4 py-2 rounded-2xl bg-white border border-black/[0.08] text-[#1D1D1F] text-xs font-semibold hover:bg-black/[0.02] transition-colors inline-flex items-center justify-center gap-2"
                >
                  <MessageCircle className="w-4 h-4 text-[#0D7C66]" aria-hidden="true" />
                  <span>Share Bill Copy on WhatsApp</span>
                </a>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </section>
  );
}
