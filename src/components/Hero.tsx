import { ArrowRight, Compass, MapPin, UtensilsCrossed } from 'lucide-react';
import { motion } from 'motion/react';
import { useState } from 'react';
import { MENU_CATEGORIES } from '../data/menuData';
import { PROPERTY } from '../data/propertyData';
import type { CartItem } from '../types/cafe';
import { PWAInstallButton } from './PWAInstallButton';
import { ReorderSuggestionsStrip } from './ReorderSuggestionsStrip';

interface HeroProps {
  cart: CartItem[];
  onOrderFromCafe: (categoryId?: string) => void;
  onExploreStays: () => void;
  onReorderItem: (item: CartItem) => void;
  onUpdateQuantity: (cartKey: string, delta: number) => void;
  onOpenBills: () => void;
}

const QUICK_CATEGORY_IDS = [
  'tea-coffee',
  'parantha',
  'maggi',
  'middle-eastern',
  'italian',
  'thali',
  'pahadi',
  'desserts',
];

export function Hero({
  cart,
  onOrderFromCafe,
  onExploreStays,
  onReorderItem,
  onUpdateQuantity,
  onOpenBills,
}: HeroProps) {
  const [imageError, setImageError] = useState(false);

  const quickCategories = MENU_CATEGORIES.filter((c) => QUICK_CATEGORY_IDS.includes(c.id));

  return (
    <section className="space-y-6">
      {/* iOS Large Navigation Header Row */}
      <div className="flex items-end justify-between gap-4 pt-2">
        <div>
          <p className="text-xs font-semibold text-[#0D7C66] flex items-center gap-1.5 mb-1">
            <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{PROPERTY.locationShort}</span>
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-[-0.03em] text-[#1D1D1F] leading-tight">
            {PROPERTY.name}
          </h1>
        </div>
        <PWAInstallButton variant="pill" />
      </div>

      {/* Apple App Store "Today"-Style Full-Bleed Glass Hero Card */}
      <motion.div
        initial={{ opacity: 0, y: 14, scale: 0.99 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 320, damping: 30 }}
        className="relative rounded-[28px] overflow-hidden shadow-[0_18px_50px_rgba(15,23,42,0.14)] border border-white/70 min-h-[420px] sm:min-h-[470px] flex flex-col justify-end bg-[#152F27]"
      >
        {!imageError ? (
          <img
            src={PROPERTY.heroImage}
            alt="Misty Himalayan mountains and cedar forest at Peaceful Cafe & Stay in Shilha Village"
            referrerPolicy="no-referrer"
            onError={() => setImageError(true)}
            className="absolute inset-0 w-full h-full object-cover object-[35%_22%] scale-[1.06]"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-[#0D7C66] to-[#134E4A]" />
        )}

        {/* Measured Glass Gradient Overlay */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent"
        />

        <div className="relative z-10 p-6 sm:p-8 lg:p-10 space-y-5">
          <div className="max-w-xl space-y-2">
            <p className="font-display text-2xl sm:text-4xl font-semibold tracking-[-0.025em] text-white leading-[1.1]">
              {PROPERTY.tagline}
            </p>
            <p className="text-sm sm:text-[15px] text-white/85 leading-relaxed">
              Order fresh mountain meals straight from your table, or unwind in our quiet homestay
              rooms surrounded by Shilha&apos;s cedar forests.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={() => onOrderFromCafe()}
              className="min-h-[48px] px-6 py-3 rounded-2xl bg-white text-[#1D1D1F] text-sm font-semibold shadow-lg hover:bg-[#F9FAFB] transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
            >
              <UtensilsCrossed className="w-4 h-4 text-[#0D7C66]" aria-hidden="true" />
              <span>Order from Cafe</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </motion.button>

            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={onExploreStays}
              className="min-h-[48px] px-6 py-3 rounded-2xl bg-white/18 backdrop-blur-xl border border-white/30 text-white text-sm font-semibold hover:bg-white/25 transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
            >
              <Compass className="w-4 h-4" aria-hidden="true" />
              <span>Explore Stays</span>
            </motion.button>
          </div>
        </div>
      </motion.div>

      {/* Personalized "Your Usual" Reorder Suggestions for Returning Guests */}
      <ReorderSuggestionsStrip
        cart={cart}
        onReorderItem={onReorderItem}
        onUpdateQuantity={onUpdateQuantity}
        onOpenBills={onOpenBills}
      />

      {/* Instant Jump-to-Category Carousel (Zero Scroll Fatigue) */}
      <div className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="font-display text-lg font-semibold tracking-[-0.015em] text-[#1D1D1F]">
            Quick Order from Kitchen
          </h2>
          <button
            type="button"
            onClick={() => onOrderFromCafe()}
            className="text-xs font-semibold text-[#0D7C66] hover:underline cursor-pointer"
          >
            All 23 Categories
          </button>
        </div>

        <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar pb-1 -mx-4 px-4 sm:mx-0 sm:px-0">
          {quickCategories.map((cat) => (
            <motion.button
              key={cat.id}
              type="button"
              whileTap={{ scale: 0.95 }}
              onClick={() => onOrderFromCafe(cat.id)}
              className="ios-glass rounded-2xl px-4 py-3 text-left shrink-0 min-w-[132px] hover:border-[#0D7C66]/35 transition-colors cursor-pointer"
            >
              <p className="font-display text-sm font-semibold text-[#1D1D1F] whitespace-nowrap">
                {cat.shortName}
              </p>
              <p className="text-[11px] text-[#6E6E73] tabular-nums mt-0.5">
                {cat.items.length} {cat.items.length === 1 ? 'dish' : 'dishes'}
              </p>
            </motion.button>
          ))}
        </div>
      </div>
    </section>
  );
}

