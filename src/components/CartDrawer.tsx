import {
  CheckCircle2,
  Clock,
  Loader2,
  MessageCircle,
  Minus,
  Plus,
  ReceiptText,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '../context/AuthContext';
import {
  buildWhatsAppUrl,
  formatCafeOrderMessage,
  sendToTelegram,
} from '../services/telegram';
import type { CartItem, TelegramSendResult } from '../types/cafe';

interface CartDrawerProps {
  cart: CartItem[];
  totalAmount: number;
  onClose: () => void;
  onUpdateQuantity: (cartKey: string, delta: number) => void;
  onRemoveItem: (cartKey: string) => void;
  onClearCart: () => void;
  onOpenBills: () => void;
}

export function CartDrawer({
  cart,
  totalAmount,
  onClose,
  onUpdateQuantity,
  onRemoveItem,
  onClearCart,
  onOpenBills,
}: CartDrawerProps) {
  const {
    user,
    profile,
    authBusy,
    signInWithGoogle,
    dispatchOrderToKitchen,
    saveOrderToHistory,
  } = useAuth();
  const [customerName, setCustomerName] = useState(
    () => profile?.displayName || user?.displayName || '',
  );
  const [tableOrRoom, setTableOrRoom] = useState(() => profile?.defaultTableOrRoom || '');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<TelegramSendResult | null>(null);
  const [savedBillNumber, setSavedBillNumber] = useState<string | null>(null);

  useEffect(() => {
    const resolvedName = profile?.displayName || user?.displayName || '';
    if (resolvedName) {
      setCustomerName((prev) => (prev.trim() ? prev : resolvedName));
    }
    if (profile?.defaultTableOrRoom) {
      setTableOrRoom((prev) => (prev.trim() ? prev : profile.defaultTableOrRoom || ''));
    }
  }, [profile?.defaultTableOrRoom, profile?.displayName, user?.displayName]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const hasPahadiItem = cart.some((item) => item.isPahadiSpecial);

  const handleSubmitOrder = async (event: FormEvent) => {
    event.preventDefault();
    if (cart.length === 0) return;

    const trimmedName = customerName.trim();
    if (!trimmedName) {
      setErrorMsg('Please enter your name so our kitchen knows who to serve.');
      return;
    }

    setErrorMsg(null);
    setSubmitting(true);

    const formattedMessage = formatCafeOrderMessage({
      customerName: trimmedName,
      tableOrRoom: tableOrRoom.trim(),
      notes: notes.trim(),
      items: cart,
      totalAmount,
    });

    const result = await sendToTelegram(formattedMessage);

    if (!result.ok) {
      setSubmitting(false);
      setErrorMsg(result.error ?? 'Unable to send order right now.');
      return;
    }

    let billNumber: string | null = null;
    if (user) {
      try {
        billNumber = await saveOrderToHistory({
          customerName: trimmedName,
          tableOrRoom: tableOrRoom.trim(),
          notes: notes.trim(),
          items: cart,
          totalAmount,
          deliveryMode: result.mode,
        });
      } catch (err) {
        console.error('Order sent to kitchen, but bill save failed:', err);
      }
    } else {
      // Guest walk-in order (no login): still dispatch immediately to live Admin Kitchen Dashboard & AI Voice
      try {
        await dispatchOrderToKitchen({
          customerName: trimmedName,
          tableOrRoom: tableOrRoom.trim(),
          notes: notes.trim(),
          items: cart,
          totalAmount,
          deliveryMode: result.mode,
        });
      } catch (err) {
        console.warn('Could not relay guest order to kitchen stream:', err);
      }
    }

    setSubmitting(false);
    setSavedBillNumber(billNumber);
    setConfirmation(result);
    onClearCart();
  };

  const handleOrderMore = () => {
    setConfirmation(null);
    setSavedBillNumber(null);
    setErrorMsg(null);
    setNotes('');
    onClose();
  };

  const fallbackWhatsAppMessage =
    confirmation?.formattedMessage ??
    formatCafeOrderMessage({
      customerName: customerName.trim() || 'Guest',
      tableOrRoom: tableOrRoom.trim(),
      notes: notes.trim(),
      items: cart,
      totalAmount,
    });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="cart-drawer-title"
      className="fixed inset-0 z-50 flex items-end sm:items-stretch sm:justify-end"
    >
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.16 }}
        onClick={onClose}
        className="fixed inset-0 bg-black/35 backdrop-blur-sm"
      />

      <motion.div
        initial={{ opacity: 0, y: 40 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 30 }}
        transition={{ type: 'spring', stiffness: 380, damping: 34 }}
        className="relative z-10 w-full sm:max-w-md max-h-[92vh] sm:max-h-full ios-sheet rounded-t-[28px] sm:rounded-none sm:border-l sm:border-black/[0.08] flex flex-col overflow-hidden text-[#1D1D1F]"
      >
        <div className="sm:hidden flex justify-center pt-3 pb-1 shrink-0" aria-hidden="true">
          <div className="w-9 h-1 rounded-full bg-black/15" />
        </div>

        {/* Header */}
        <div className="px-6 py-4 border-b border-black/[0.06] flex items-center justify-between gap-4 shrink-0">
          <div>
            <h2
              id="cart-drawer-title"
              className="font-display text-2xl font-bold tracking-[-0.02em] text-[#1D1D1F]"
            >
              {confirmation ? 'Order Sent' : 'Your Order'}
            </h2>
            {!confirmation && cart.length > 0 && (
              <p className="text-xs text-[#6E6E73] tabular-nums mt-0.5">
                {cart.reduce((sum, i) => sum + i.quantity, 0)} items · Estimated ₹{totalAmount}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close order sheet"
            className="w-8 h-8 rounded-full bg-black/[0.06] flex items-center justify-center text-[#6E6E73] hover:text-[#1D1D1F] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        {confirmation ? (
          <div className="flex-1 overflow-y-auto p-6 space-y-5">
            <div className="rounded-2xl bg-[#0D7C66]/8 border border-[#0D7C66]/20 p-6 text-center space-y-2">
              <CheckCircle2 className="w-10 h-10 text-[#0D7C66] mx-auto" />
              <h3 className="font-display text-xl font-bold text-[#1D1D1F]">
                Sent to our kitchen
              </h3>
              <p className="text-sm text-[#4B5563] leading-relaxed">
                Everything is cooked fresh to order. Sit back and enjoy the mountain air—settle
                comfortably at the cafe when you finish.
              </p>
              {savedBillNumber && (
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0D7C66] bg-white/80 border border-[#0D7C66]/20 px-3 py-1 rounded-full tabular-nums">
                  <ReceiptText className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Saved as Bill {savedBillNumber}</span>
                </p>
              )}
              {confirmation.mode === 'preview' && (
                <p className="text-xs text-[#6E6E73] pt-1">
                  Preview summary shown below. You can also send a copy directly via WhatsApp.
                </p>
              )}
            </div>

            <div className="rounded-2xl bg-white border border-black/[0.06] p-4">
              <p className="text-xs font-semibold text-[#0D7C66] mb-2">Order Summary</p>
              <pre className="whitespace-pre-wrap font-sans text-xs sm:text-sm text-[#1D1D1F] leading-relaxed">
                {confirmation.formattedMessage}
              </pre>
            </div>

            <div className="flex flex-col gap-2.5 pb-safe">
              <motion.button
                type="button"
                whileTap={{ scale: 0.98 }}
                onClick={handleOrderMore}
                className="w-full min-h-[48px] px-5 py-3 rounded-2xl bg-[#0D7C66] text-white text-sm font-semibold hover:bg-[#0A6352] transition-colors cursor-pointer"
              >
                Order More
              </motion.button>

              {savedBillNumber && (
                <button
                  type="button"
                  onClick={() => {
                    handleOrderMore();
                    onOpenBills();
                  }}
                  className="w-full min-h-[46px] px-5 py-2.5 rounded-2xl bg-[#0D7C66]/10 text-[#0D7C66] text-sm font-semibold hover:bg-[#0D7C66]/15 transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <ReceiptText className="w-4 h-4" aria-hidden="true" />
                  <span>View My Bills</span>
                </button>
              )}

              <a
                href={buildWhatsAppUrl(confirmation.formattedMessage)}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full min-h-[48px] px-5 py-3 rounded-2xl bg-white border border-black/[0.08] text-[#1D1D1F] text-sm font-semibold hover:bg-black/[0.02] transition-colors inline-flex items-center justify-center gap-2"
              >
                <MessageCircle className="w-4 h-4 text-[#0D7C66]" aria-hidden="true" />
                <span>Send Copy on WhatsApp</span>
              </a>
            </div>
          </div>
        ) : cart.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
            <ShoppingBag className="w-9 h-9 text-[#0D7C66] mb-3" />
            <h3 className="font-display text-xl font-bold text-[#1D1D1F] mb-1">
              Your bag is empty
            </h3>
            <p className="text-sm text-[#6E6E73] max-w-xs mb-6">
              Tap Add on any dish in our cafe menu to start your table order.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-6 py-2.5 rounded-full bg-[#0D7C66] text-white text-sm font-semibold hover:bg-[#0A6352] transition-colors cursor-pointer"
            >
              Browse Cafe Menu
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmitOrder} className="flex-1 flex flex-col min-h-0">
            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {/* iOS Inset Grouped Itemized Cart */}
              <div className="rounded-2xl bg-white border border-black/[0.06] divide-y divide-black/[0.06] overflow-hidden">
                {cart.map((item) => {
                  const lineTotal = item.unitPrice * item.quantity;
                  const metaParts: string[] = [];
                  if (item.portion) {
                    metaParts.push(item.portion === 'half' ? 'Half' : 'Full');
                  }
                  if (item.requiredChoiceLabel) {
                    metaParts.push(item.requiredChoiceLabel);
                  }
                  if (item.addOns.length > 0) {
                    metaParts.push(
                      item.addOns.map((a) => `+ ${a.label} (₹${a.price})`).join(', '),
                    );
                  }

                  return (
                    <div key={item.cartKey} className="p-4 flex items-start gap-3">
                      <div className="flex-1 min-w-0">
                        <p className="font-display text-[15px] font-semibold text-[#1D1D1F] leading-snug">
                          {item.name}
                        </p>
                        {metaParts.length > 0 && (
                          <p className="text-xs text-[#6E6E73] mt-0.5">{metaParts.join(' · ')}</p>
                        )}
                        <p className="text-xs font-semibold text-[#0D7C66] tabular-nums mt-1">
                          ₹{lineTotal}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <div className="inline-flex items-center rounded-full bg-black/[0.055] p-0.5">
                          <button
                            type="button"
                            onClick={() => onUpdateQuantity(item.cartKey, -1)}
                            aria-label={`Decrease quantity of ${item.name}`}
                            className="w-7 h-7 rounded-full bg-white shadow-xs flex items-center justify-center text-[#1D1D1F] cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="px-2.5 text-xs font-bold text-[#1D1D1F] tabular-nums">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => onUpdateQuantity(item.cartKey, 1)}
                            aria-label={`Increase quantity of ${item.name}`}
                            className="w-7 h-7 rounded-full bg-white shadow-xs flex items-center justify-center text-[#1D1D1F] cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => onRemoveItem(item.cartKey)}
                          aria-label={`Remove ${item.name} from order`}
                          className="w-8 h-8 rounded-full flex items-center justify-center text-[#6E6E73] hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {hasPahadiItem && (
                <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3.5 flex items-start gap-2.5 text-xs text-amber-950 leading-relaxed">
                  <Clock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    Includes a slow-cooked Pahadi specialty (may require 3–4 hours for
                    preparation).
                  </span>
                </div>
              )}

              {/* Guest Details Inset Fields */}
              <div className="space-y-3">
                <div className="space-y-1">
                  <label
                    htmlFor="order-customer-name"
                    className="block text-xs font-semibold text-[#6E6E73] px-1"
                  >
                    Your Name <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="order-customer-name"
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="e.g. Aarav"
                    className="w-full min-h-[44px] px-4 py-2.5 rounded-2xl bg-white border border-black/[0.08] text-sm text-[#1D1D1F] placeholder:text-[#6E6E73]/70 focus:outline-none focus:border-[#0D7C66]"
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="order-table-room"
                    className="block text-xs font-semibold text-[#6E6E73] px-1"
                  >
                    Table / Room (optional)
                  </label>
                  <input
                    id="order-table-room"
                    type="text"
                    value={tableOrRoom}
                    onChange={(e) => setTableOrRoom(e.target.value)}
                    placeholder="e.g. Veranda Table 3 or Attached Room"
                    className="w-full min-h-[44px] px-4 py-2.5 rounded-2xl bg-white border border-black/[0.08] text-sm text-[#1D1D1F] placeholder:text-[#6E6E73]/70 focus:outline-none focus:border-[#0D7C66]"
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="order-notes"
                    className="block text-xs font-semibold text-[#6E6E73] px-1"
                  >
                    Notes for Kitchen (optional)
                  </label>
                  <textarea
                    id="order-notes"
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Less spicy, serve chai first..."
                    className="w-full px-4 py-2.5 rounded-2xl bg-white border border-black/[0.08] text-sm text-[#1D1D1F] placeholder:text-[#6E6E73]/70 focus:outline-none focus:border-[#0D7C66] resize-none"
                  />
                </div>

                <p className="text-xs text-[#6E6E73] px-1 leading-relaxed">
                  Orders are sent directly to our kitchen—no online payment required. Pay at the
                  cafe.
                </p>

                {!user && (
                  <div className="rounded-2xl bg-[#0D7C66]/8 border border-[#0D7C66]/18 px-3.5 py-2.5 flex items-center justify-between gap-2.5">
                    <p className="text-xs text-[#1D1D1F] leading-snug">
                      Sign in to automatically save this bill &amp; get quick reorder suggestions.
                    </p>
                    <button
                      type="button"
                      disabled={authBusy}
                      onClick={() => void signInWithGoogle()}
                      className="min-h-[32px] px-3 py-1 rounded-full bg-[#1D1D1F] text-white text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {authBusy ? '...' : 'Sign in'}
                    </button>
                  </div>
                )}

                {errorMsg && (
                  <div className="rounded-2xl border border-red-200 bg-red-50 p-3.5 space-y-2 text-xs text-red-800">
                    <p>{errorMsg}</p>
                    <a
                      href={buildWhatsAppUrl(fallbackWhatsAppMessage)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 font-semibold underline text-[#0D7C66]"
                    >
                      <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Send order via WhatsApp instead</span>
                    </a>
                  </div>
                )}
              </div>
            </div>

            <div className="p-5 pt-4 border-t border-black/[0.06] bg-white/80 space-y-3 shrink-0 pb-safe">
              <div className="flex items-baseline justify-between">
                <span className="text-sm font-medium text-[#6E6E73]">Estimated Total</span>
                <span className="font-display text-2xl font-bold text-[#1D1D1F] tabular-nums">
                  ₹{totalAmount}
                </span>
              </div>

              <motion.button
                type="submit"
                whileTap={{ scale: 0.98 }}
                disabled={submitting}
                className="w-full min-h-[50px] px-5 py-3 rounded-2xl bg-[#0D7C66] text-white text-[15px] font-semibold hover:bg-[#0A6352] disabled:opacity-60 transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>Sending to Kitchen...</span>
                  </>
                ) : (
                  <span>Send Order to Kitchen</span>
                )}
              </motion.button>
            </div>
          </form>
        )}
      </motion.div>
    </div>
  );
}
