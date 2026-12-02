import { ChefHat, Compass, Home, Phone, ReceiptText, UtensilsCrossed } from 'lucide-react';
import { motion } from 'motion/react';
import { useAuth } from '../context/AuthContext';
import type { AppTab } from './Header';

interface BottomAppDockProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
}

const BASE_DOCK_ITEMS: { id: AppTab; label: string; icon: typeof Home }[] = [
  { id: 'explore', label: 'Explore', icon: Home },
  { id: 'menu', label: 'Menu', icon: UtensilsCrossed },
  { id: 'orders', label: 'Bills', icon: ReceiptText },
  { id: 'stay', label: 'Stay', icon: Compass },
  { id: 'info', label: 'Info', icon: Phone },
];

export function BottomAppDock({ activeTab, onSelectTab }: BottomAppDockProps) {
  const { user, isAdmin, orders, newKitchenOrderCount } = useAuth();
  const openBillCount = user ? orders.filter((o) => o.status === 'submitted').length : 0;

  const dockItems = isAdmin
    ? [
        BASE_DOCK_ITEMS[0],
        BASE_DOCK_ITEMS[1],
        { id: 'admin' as AppTab, label: 'Kitchen', icon: ChefHat },
        BASE_DOCK_ITEMS[2],
        BASE_DOCK_ITEMS[3],
        BASE_DOCK_ITEMS[4],
      ]
    : BASE_DOCK_ITEMS;

  return (
    <div className="md:hidden fixed bottom-3 left-0 right-0 z-40 px-2.5 pb-safe pointer-events-none">
      <nav
        aria-label="App tabs"
        className={`max-w-md mx-auto rounded-[24px] ios-glass-dock p-1.5 grid gap-0.5 pointer-events-auto ${
          isAdmin ? 'grid-cols-6' : 'grid-cols-5'
        }`}
      >
        {dockItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          const showBillDot = item.id === 'orders' && openBillCount > 0;
          const showKitchenDot = item.id === 'admin' && newKitchenOrderCount > 0;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={`relative min-h-[48px] rounded-[18px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors cursor-pointer ${
                isActive ? 'text-[#0D7C66]' : 'text-[#6E6E73] hover:text-[#1D1D1F]'
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId="ios-bottom-dock-active"
                  transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                  className="absolute inset-0 rounded-[18px] bg-[#0D7C66]/10"
                />
              )}
              <span className="relative z-10">
                <Icon className="w-[18px] h-[18px]" aria-hidden="true" />
                {showKitchenDot && (
                  <span className="absolute -top-1 -right-2 min-w-[14px] h-3.5 px-1 rounded-full bg-amber-500 text-white text-[9px] font-bold flex items-center justify-center tabular-nums ring-2 ring-white">
                    {newKitchenOrderCount}
                  </span>
                )}
                {showBillDot && (
                  <span className="absolute -top-0.5 -right-1 w-2 h-2 rounded-full bg-[#0D7C66] ring-2 ring-white" />
                )}
              </span>
              <span className="relative z-10 leading-none">{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}

