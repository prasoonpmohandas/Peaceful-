import { ArrowRight, ShoppingBag } from 'lucide-react';
import { motion } from 'motion/react';

interface FloatingCartBarProps {
  totalItems: number;
  totalAmount: number;
  onOpenCart: () => void;
}

export function FloatingCartBar({
  totalItems,
  totalAmount,
  onOpenCart,
}: FloatingCartBarProps) {
  if (totalItems === 0) return null;

  return (
    <div className="fixed bottom-[76px] md:bottom-5 left-0 right-0 z-40 px-4 pointer-events-none">
      <motion.div
        initial={{ opacity: 0, y: 20, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 16, scale: 0.96 }}
        transition={{ type: 'spring', stiffness: 400, damping: 30 }}
        className="max-w-md mx-auto pointer-events-auto"
      >
        <motion.button
          type="button"
          whileTap={{ scale: 0.98 }}
          onClick={onOpenCart}
          className="w-full min-h-[52px] px-4 py-2 rounded-full bg-[#0D7C66] text-white shadow-[0_12px_32px_rgba(13,124,102,0.34)] flex items-center justify-between gap-3 cursor-pointer"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-full bg-white/18 flex items-center justify-center shrink-0">
              <ShoppingBag className="w-4 h-4 text-white" aria-hidden="true" />
            </span>
            <span className="text-sm font-semibold tabular-nums truncate">
              {totalItems} {totalItems === 1 ? 'item' : 'items'} · ₹{totalAmount}
            </span>
          </div>

          <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white text-[#0D7C66] text-xs font-bold whitespace-nowrap shrink-0">
            <span>View Order</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </span>
        </motion.button>
      </motion.div>
    </div>
  );
}
