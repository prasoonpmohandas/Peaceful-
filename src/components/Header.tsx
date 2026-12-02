import { ShoppingBag } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useAuth } from '../context/AuthContext';
import { PROPERTY } from '../data/propertyData';

export type AppTab = 'explore' | 'menu' | 'orders' | 'admin' | 'stay' | 'info';

interface HeaderProps {
  activeTab: AppTab;
  totalItems: number;
  totalAmount: number;
  onSelectTab: (tab: AppTab) => void;
  onOpenCart: () => void;
}

const BASE_TABS: { id: AppTab; label: string }[] = [
  { id: 'explore', label: 'Explore' },
  { id: 'menu', label: 'Menu' },
  { id: 'orders', label: 'Bills' },
  { id: 'stay', label: 'Stay' },
  { id: 'info', label: 'Contact' },
];

export function Header({
  activeTab,
  totalItems,
  totalAmount,
  onSelectTab,
  onOpenCart,
}: HeaderProps) {
  const { user, isAdmin, orders, newKitchenOrderCount } = useAuth();
  const openBillCount = user ? orders.filter((o) => o.status === 'submitted').length : 0;

  const tabs = isAdmin
    ? [
        BASE_TABS[0],
        BASE_TABS[1],
        { id: 'admin' as AppTab, label: 'Kitchen' },
        BASE_TABS[2],
        BASE_TABS[3],
        BASE_TABS[4],
      ]
    : BASE_TABS;

  return (
    <header className="sticky top-0 z-40 ios-glass-bar border-b pt-safe">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4 md:gap-8">
        {/* Zone 1: Single text element crisp iOS wordmark */}
        <button
          type="button"
          onClick={() => onSelectTab('explore')}
          className="font-display text-[17px] sm:text-lg font-semibold tracking-[-0.02em] text-[#1D1D1F] whitespace-nowrap shrink-0 cursor-pointer"
        >
          {PROPERTY.name}
        </button>

        {/* Zone 2: Desktop iOS Segmented Navigation */}
        <nav
          aria-label="Primary"
          className="hidden md:flex items-center gap-1 p-1 rounded-full bg-black/[0.05]"
        >
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            const showBillDot = tab.id === 'orders' && openBillCount > 0;
            const showKitchenDot = tab.id === 'admin' && newKitchenOrderCount > 0;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectTab(tab.id)}
                className={`relative px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive ? 'text-[#1D1D1F]' : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="desktop-ios-nav-pill"
                    transition={{ type: 'spring', stiffness: 450, damping: 34 }}
                    className="absolute inset-0 rounded-full bg-white shadow-xs"
                  />
                )}
                <span className="relative z-10 inline-flex items-center gap-1.5">
                  <span>{tab.label}</span>
                  {showKitchenDot && (
                    <span
                      aria-label={`${newKitchenOrderCount} new kitchen orders`}
                      className="min-w-[16px] h-4 px-1 rounded-full bg-amber-500 text-white text-[10px] font-bold inline-flex items-center justify-center tabular-nums"
                    >
                      {newKitchenOrderCount}
                    </span>
                  )}
                  {showBillDot && (
                    <span
                      aria-label={`${openBillCount} open bills`}
                      className="w-1.5 h-1.5 rounded-full bg-[#0D7C66]"
                    />
                  )}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single Primary Action — Live Order Bag / Menu Shortcut */}
        <div className="flex items-center shrink-0">
          {totalItems > 0 ? (
            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              onClick={onOpenCart}
              className="min-h-[38px] px-3.5 py-1.5 rounded-full bg-[#0D7C66] text-white text-xs font-semibold shadow-sm shadow-[#0D7C66]/25 inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />
              <AnimatePresence mode="popLayout">
                <motion.span
                  key={`${totalItems}-${totalAmount}`}
                  initial={{ y: -6, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={{ y: 6, opacity: 0 }}
                  transition={{ duration: 0.15 }}
                  className="tabular-nums"
                >
                  {totalItems} · ₹{totalAmount}
                </motion.span>
              </AnimatePresence>
            </motion.button>
          ) : (
            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              onClick={() => onSelectTab('menu')}
              className="min-h-[38px] px-4 py-1.5 rounded-full bg-[#0D7C66] text-white text-xs font-semibold shadow-sm shadow-[#0D7C66]/20 hover:bg-[#0A6352] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Order from Cafe
            </motion.button>
          )}
        </div>
      </div>
    </header>
  );
}
