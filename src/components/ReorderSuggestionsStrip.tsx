import { Minus, Plus, ReceiptText, Sparkles } from 'lucide-react';
import { motion } from 'motion/react';
import { useAuth } from '../context/AuthContext';
import type { CartItem } from '../types/cafe';

interface ReorderSuggestionsStripProps {
  cart: CartItem[];
  onReorderItem: (item: CartItem) => void;
  onUpdateQuantity: (cartKey: string, delta: number) => void;
  onOpenBills: () => void;
  showSignInPrompt?: boolean;
}

function formatVariantSummary(item: CartItem): string | null {
  const parts: string[] = [];
  if (item.portion) {
    parts.push(item.portion === 'half' ? 'Half' : 'Full');
  }
  if (item.requiredChoiceLabel) {
    parts.push(item.requiredChoiceLabel);
  }
  if (item.addOns.length > 0) {
    parts.push(item.addOns.map((a) => `+ ${a.label}`).join(', '));
  }
  return parts.length > 0 ? parts.join(' · ') : null;
}

export function ReorderSuggestionsStrip({
  cart,
  onReorderItem,
  onUpdateQuantity,
  onOpenBills,
  showSignInPrompt = false,
}: ReorderSuggestionsStripProps) {
  const { user, authReady, authBusy, suggestions, signInWithGoogle } = useAuth();

  if (!authReady) return null;

  // Compact, unobtrusive iOS prompt for signed-out guests on the Menu view
  if (!user) {
    if (!showSignInPrompt) return null;
    return (
      <div className="ios-glass rounded-[20px] px-4 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <span className="w-9 h-9 rounded-xl bg-[#0D7C66]/10 text-[#0D7C66] flex items-center justify-center shrink-0">
            <ReceiptText className="w-4 h-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-xs sm:text-[13px] font-semibold text-[#1D1D1F] leading-snug">
              Save bills &amp; quick reorder
            </p>
            <p className="text-[11px] text-[#6E6E73] truncate">
              Sign in to remember your usual dishes &amp; past orders
            </p>
          </div>
        </div>
        <motion.button
          type="button"
          whileTap={{ scale: 0.96 }}
          disabled={authBusy}
          onClick={() => void signInWithGoogle()}
          className="min-h-[36px] px-3.5 py-1.5 rounded-full bg-[#1D1D1F] text-white text-xs font-semibold hover:bg-black/85 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {authBusy ? 'Signing in...' : 'Sign in'}
        </motion.button>
      </div>
    );
  }

  if (suggestions.length === 0) return null;

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between px-1">
        <div className="flex items-center gap-1.5">
          <Sparkles className="w-4 h-4 text-[#0D7C66]" aria-hidden="true" />
          <h2 className="font-display text-base sm:text-lg font-semibold tracking-[-0.015em] text-[#1D1D1F]">
            Your Usual · Order Again
          </h2>
        </div>
        <button
          type="button"
          onClick={onOpenBills}
          className="text-xs font-semibold text-[#0D7C66] hover:underline cursor-pointer"
        >
          All Bills
        </button>
      </div>

      <div className="flex items-stretch gap-2.5 overflow-x-auto no-scrollbar pb-1 -mx-4 px-4 sm:mx-0 sm:px-0">
        {suggestions.map((suggestion) => {
          const { item, orderCount } = suggestion;
          const variant = formatVariantSummary(item);
          const inCart = cart.find((c) => c.cartKey === item.cartKey);

          return (
            <div
              key={suggestion.cartKey}
              className="ios-glass rounded-[20px] p-3.5 shrink-0 w-[212px] flex flex-col justify-between gap-3"
            >
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`w-3 h-3 rounded-[3px] border flex items-center justify-center shrink-0 ${
                      item.dietary === 'veg' ? 'border-[#0D7C66]' : 'border-[#DC2626]'
                    }`}
                    aria-hidden="true"
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        item.dietary === 'veg' ? 'bg-[#0D7C66]' : 'bg-[#DC2626]'
                      }`}
                    />
                  </span>
                  <span className="text-[11px] font-medium text-[#6E6E73] tabular-nums">
                    {orderCount === 1 ? 'Ordered before' : `Ordered ${orderCount}×`}
                  </span>
                </div>

                <p className="font-display text-sm font-semibold text-[#1D1D1F] leading-snug line-clamp-2">
                  {item.name}
                </p>

                {variant && (
                  <p className="text-[11px] text-[#6E6E73] line-clamp-1">{variant}</p>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 pt-1 border-t border-black/[0.05]">
                <span className="font-display text-sm font-semibold text-[#1D1D1F] tabular-nums">
                  ₹{item.unitPrice}
                </span>

                {inCart ? (
                  <div className="inline-flex items-center rounded-full bg-[#0D7C66] text-white overflow-hidden">
                    <button
                      type="button"
                      onClick={() => onUpdateQuantity(inCart.cartKey, -1)}
                      aria-label={`Remove one ${item.name}`}
                      className="min-h-[30px] min-w-[28px] flex items-center justify-center hover:bg-black/10 cursor-pointer"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="px-2 text-xs font-bold tabular-nums">{inCart.quantity}</span>
                    <button
                      type="button"
                      onClick={() => onUpdateQuantity(inCart.cartKey, 1)}
                      aria-label={`Add one more ${item.name}`}
                      className="min-h-[30px] min-w-[28px] flex items-center justify-center hover:bg-black/10 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                ) : (
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.94 }}
                    onClick={() => onReorderItem(item)}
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
  );
}
