import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AdminDashboardView } from './components/AdminDashboardView';
import { BillsAndAccountView } from './components/BillsAndAccountView';
import { BottomAppDock } from './components/BottomAppDock';
import { BrandStory } from './components/BrandStory';
import { CafeMenu } from './components/CafeMenu';
import { CartDrawer } from './components/CartDrawer';
import { CustomizationSheet } from './components/CustomizationSheet';
import { FloatingCartBar } from './components/FloatingCartBar';
import { Footer } from './components/Footer';
import { Header, type AppTab } from './components/Header';
import { Hero } from './components/Hero';
import { OfflineIndicator } from './components/OfflineIndicator';
import { StayInquiryModal } from './components/StayInquiryModal';
import { StaySection } from './components/StaySection';
import { useAuth } from './context/AuthContext';
import { MENU_CATEGORIES } from './data/menuData';
import type {
  AddOnOption,
  CartItem,
  MenuItem,
  PortionSize,
  RoomPreference,
} from './types/cafe';

const CART_STORAGE_KEY = 'peaceful_cafe_cart_v1';

function loadInitialCart(): CartItem[] {
  try {
    const raw = window.localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function App() {
  const { isAdmin } = useAuth();
  const [activeTab, setActiveTab] = useState<AppTab>('explore');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>(MENU_CATEGORIES[0].id);
  const [cart, setCart] = useState<CartItem[]>(loadInitialCart);
  const [customizingItem, setCustomizingItem] = useState<MenuItem | null>(null);
  const [cartDrawerOpen, setCartDrawerOpen] = useState(false);
  const [stayModalOpen, setStayModalOpen] = useState(false);
  const [selectedRoom, setSelectedRoom] = useState<RoomPreference>('Attached Room');

  useEffect(() => {
    if (!isAdmin && activeTab === 'admin') {
      setActiveTab('explore');
    }
  }, [activeTab, isAdmin]);

  // Open Admin Kitchen tab when user clicks a background PWA system notification
  useEffect(() => {
    if (!isAdmin) return;
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('tab') === 'admin') {
        setActiveTab('admin');
      }
    } catch {
      // Ignore URL parse issues
    }

    if (!('serviceWorker' in navigator)) return;
    const handleSwMessage = (event: MessageEvent) => {
      if (event.data && (event.data as { type?: string }).type === 'FOCUS_ADMIN_KITCHEN') {
        setActiveTab('admin');
      }
    };
    navigator.serviceWorker.addEventListener('message', handleSwMessage);
    return () => {
      navigator.serviceWorker.removeEventListener('message', handleSwMessage);
    };
  }, [isAdmin]);

  useEffect(() => {
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // Ignore storage quota errors in restricted browsing modes
    }
  }, [cart]);

  const totalItems = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart],
  );

  const totalAmount = useMemo(
    () => cart.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0),
    [cart],
  );

  const handleSelectTab = useCallback((tab: AppTab) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleOrderFromCafe = useCallback((categoryId?: string) => {
    if (categoryId) {
      setSelectedCategoryId(categoryId);
    }
    setActiveTab('menu');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const upsertCartItem = useCallback((incoming: CartItem) => {
    setCart((prev) => {
      const existingIndex = prev.findIndex((c) => c.cartKey === incoming.cartKey);
      if (existingIndex === -1) {
        return [...prev, incoming];
      }
      return prev.map((c, idx) =>
        idx === existingIndex ? { ...c, quantity: c.quantity + incoming.quantity } : c,
      );
    });
  }, []);

  const handleQuickAddStandard = useCallback(
    (item: MenuItem, isPahadiSpecial?: boolean) => {
      if (typeof item.price !== 'number') return;
      upsertCartItem({
        cartKey: `${item.id}::standard`,
        itemId: item.id,
        categoryId: item.categoryId,
        name: item.name,
        dietary: item.dietary,
        addOns: [],
        unitPrice: item.price,
        quantity: 1,
        isPahadiSpecial,
      });
    },
    [upsertCartItem],
  );

  const handleQuickAddPortion = useCallback(
    (item: MenuItem, portion: PortionSize) => {
      const unitPrice = portion === 'half' ? item.halfPrice : item.fullPrice;
      if (typeof unitPrice !== 'number') return;
      upsertCartItem({
        cartKey: `${item.id}::${portion}`,
        itemId: item.id,
        categoryId: item.categoryId,
        name: item.name,
        dietary: item.dietary,
        portion,
        addOns: [],
        unitPrice,
        quantity: 1,
      });
    },
    [upsertCartItem],
  );

  const handleConfirmCustomizedAdd = useCallback(
    ({
      item,
      requiredChoiceLabel,
      selectedAddOns,
      quantity,
    }: {
      item: MenuItem;
      requiredChoiceLabel?: string;
      selectedAddOns: AddOnOption[];
      quantity: number;
    }) => {
      const basePrice = item.price ?? 0;
      const addOnsTotal = selectedAddOns.reduce((sum, a) => sum + a.price, 0);
      const addOnKey = selectedAddOns
        .map((a) => a.id)
        .sort()
        .join(',');
      const cartKey = `${item.id}::${requiredChoiceLabel ?? 'base'}::${addOnKey || 'plain'}`;

      upsertCartItem({
        cartKey,
        itemId: item.id,
        categoryId: item.categoryId,
        name: item.name,
        dietary: item.dietary,
        requiredChoiceLabel,
        addOns: selectedAddOns,
        unitPrice: basePrice + addOnsTotal,
        quantity,
      });
    },
    [upsertCartItem],
  );

  const handleUpdateQuantity = useCallback((cartKey: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.cartKey === cartKey ? { ...item, quantity: item.quantity + delta } : item,
        )
        .filter((item) => item.quantity > 0),
    );
  }, []);

  const handleRemoveItem = useCallback((cartKey: string) => {
    setCart((prev) => prev.filter((item) => item.cartKey !== cartKey));
  }, []);

  const handleClearCart = useCallback(() => {
    setCart([]);
  }, []);

  const handleReorderItem = useCallback(
    (item: CartItem) => {
      upsertCartItem({
        ...item,
        addOns: Array.isArray(item.addOns) ? item.addOns : [],
        quantity: 1,
      });
    },
    [upsertCartItem],
  );

  const handleReorderFullOrder = useCallback(
    (items: CartItem[]) => {
      items.forEach((item) => {
        upsertCartItem({
          ...item,
          addOns: Array.isArray(item.addOns) ? item.addOns : [],
          quantity: Math.max(1, item.quantity || 1),
        });
      });
      setCartDrawerOpen(true);
    },
    [upsertCartItem],
  );

  const handleOpenBills = useCallback(() => {
    setActiveTab('orders');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleInquireRoom = useCallback((roomName: RoomPreference) => {
    setSelectedRoom(roomName);
    setStayModalOpen(true);
  }, []);

  const hasOpenModal = cartDrawerOpen || Boolean(customizingItem) || stayModalOpen;

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen ios-ambient-bg text-[#1D1D1F] flex flex-col">
        <OfflineIndicator />

        <Header
          activeTab={activeTab}
          totalItems={totalItems}
          totalAmount={totalAmount}
          onSelectTab={handleSelectTab}
          onOpenCart={() => setCartDrawerOpen(true)}
        />

        {/* Native iOS Tab-Driven Main View Container */}
        <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 pt-4 pb-36 md:pb-24">
          <AnimatePresence mode="wait">
            {activeTab === 'explore' && (
              <motion.div
                key="tab-explore"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                className="space-y-10"
              >
                <Hero
                  cart={cart}
                  onOrderFromCafe={handleOrderFromCafe}
                  onExploreStays={() => handleSelectTab('stay')}
                  onReorderItem={handleReorderItem}
                  onUpdateQuantity={handleUpdateQuantity}
                  onOpenBills={handleOpenBills}
                />
                <BrandStory />
              </motion.div>
            )}

            {activeTab === 'menu' && (
              <motion.div
                key="tab-menu"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              >
                <CafeMenu
                  cart={cart}
                  selectedCategoryId={selectedCategoryId}
                  onSelectCategory={setSelectedCategoryId}
                  onQuickAddStandard={handleQuickAddStandard}
                  onQuickAddPortion={handleQuickAddPortion}
                  onOpenCustomize={setCustomizingItem}
                  onUpdateQuantity={handleUpdateQuantity}
                  onReorderItem={handleReorderItem}
                  onOpenBills={handleOpenBills}
                />
              </motion.div>
            )}

            {activeTab === 'orders' && (
              <motion.div
                key="tab-orders"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              >
                <BillsAndAccountView
                  cart={cart}
                  onReorderItem={handleReorderItem}
                  onReorderFullOrder={handleReorderFullOrder}
                  onUpdateQuantity={handleUpdateQuantity}
                  onBrowseMenu={() => handleOrderFromCafe()}
                  onOpenAdmin={() => handleSelectTab('admin')}
                />
              </motion.div>
            )}

            {activeTab === 'admin' && isAdmin && (
              <motion.div
                key="tab-admin"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              >
                <AdminDashboardView />
              </motion.div>
            )}

            {activeTab === 'stay' && (
              <motion.div
                key="tab-stay"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              >
                <StaySection onInquireRoom={handleInquireRoom} />
              </motion.div>
            )}

            {activeTab === 'info' && (
              <motion.div
                key="tab-info"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              >
                <Footer />
              </motion.div>
            )}
          </AnimatePresence>
        </main>

        {/* Floating iOS Order Pill (visible when cart >= 1 item) */}
        <AnimatePresence>
          {!hasOpenModal && totalItems > 0 && (
            <FloatingCartBar
              totalItems={totalItems}
              totalAmount={totalAmount}
              onOpenCart={() => setCartDrawerOpen(true)}
            />
          )}
        </AnimatePresence>

        {/* Native iOS Mobile Bottom Tab Bar */}
        {!hasOpenModal && (
          <BottomAppDock activeTab={activeTab} onSelectTab={handleSelectTab} />
        )}

        {/* Smart Customization iOS Bottom Sheet */}
        <AnimatePresence>
          {customizingItem && (
            <CustomizationSheet
              item={customizingItem}
              onClose={() => setCustomizingItem(null)}
              onConfirmAdd={handleConfirmCustomizedAdd}
            />
          )}
        </AnimatePresence>

        {/* Zero-Friction iOS Checkout Sheet */}
        <AnimatePresence>
          {cartDrawerOpen && (
            <CartDrawer
              cart={cart}
              totalAmount={totalAmount}
              onClose={() => setCartDrawerOpen(false)}
              onUpdateQuantity={handleUpdateQuantity}
              onRemoveItem={handleRemoveItem}
              onClearCart={handleClearCart}
              onOpenBills={handleOpenBills}
            />
          )}
        </AnimatePresence>

        {/* Homestay Inquiry iOS Sheet */}
        <AnimatePresence>
          {stayModalOpen && (
            <StayInquiryModal
              initialRoom={selectedRoom}
              onClose={() => setStayModalOpen(false)}
            />
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}
