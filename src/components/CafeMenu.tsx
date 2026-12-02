import {
  ChevronLeft,
  ChevronRight,
  Clock,
  LayoutGrid,
  Minus,
  Plus,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { MENU_CATEGORIES, TOTAL_MENU_ITEMS } from '../data/menuData';
import type {
  CartItem,
  DietaryFilter,
  DietaryType,
  MenuItem,
  PortionSize,
} from '../types/cafe';
import { ReorderSuggestionsStrip } from './ReorderSuggestionsStrip';

interface CafeMenuProps {
  cart: CartItem[];
  selectedCategoryId: string;
  onSelectCategory: (categoryId: string) => void;
  onQuickAddStandard: (item: MenuItem, isPahadiSpecial?: boolean) => void;
  onQuickAddPortion: (item: MenuItem, portion: PortionSize) => void;
  onOpenCustomize: (item: MenuItem) => void;
  onUpdateQuantity: (cartKey: string, delta: number) => void;
  onReorderItem: (item: CartItem) => void;
  onOpenBills: () => void;
}

function DietaryMark({ type }: { type: DietaryType }) {
  const isVeg = type === 'veg';
  return (
    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#6E6E73] shrink-0">
      <span
        aria-hidden="true"
        className={`w-3.5 h-3.5 rounded-[4px] border flex items-center justify-center shrink-0 ${
          isVeg ? 'border-[#0D7C66]' : 'border-[#DC2626]'
        }`}
      >
        <span
          className={`w-1.5 h-1.5 rounded-full ${isVeg ? 'bg-[#0D7C66]' : 'bg-[#DC2626]'}`}
        />
      </span>
      <span>{isVeg ? 'Veg' : 'Non-Veg'}</span>
    </span>
  );
}

interface IOSMenuRowProps {
  item: MenuItem;
  isPahadiSpecial?: boolean;
  cart: CartItem[];
  onQuickAddStandard: (item: MenuItem, isPahadiSpecial?: boolean) => void;
  onQuickAddPortion: (item: MenuItem, portion: PortionSize) => void;
  onOpenCustomize: (item: MenuItem) => void;
  onUpdateQuantity: (cartKey: string, delta: number) => void;
}

function IOSMenuRow({
  item,
  isPahadiSpecial,
  cart,
  onQuickAddStandard,
  onQuickAddPortion,
  onOpenCustomize,
  onUpdateQuantity,
}: IOSMenuRowProps) {
  const isHalfFull = typeof item.halfPrice === 'number' && typeof item.fullPrice === 'number';
  const hasCustomization = Boolean(item.addOn || item.requiredChoice);
  const [selectedPortion, setSelectedPortion] = useState<PortionSize>('half');

  const standardKey = `${item.id}::standard`;
  const standardCartItem =
    !isHalfFull && !hasCustomization
      ? cart.find((c) => c.cartKey === standardKey)
      : undefined;

  const portionKey = `${item.id}::${selectedPortion}`;
  const portionCartItem = isHalfFull ? cart.find((c) => c.cartKey === portionKey) : undefined;

  const otherPortion: PortionSize = selectedPortion === 'half' ? 'full' : 'half';
  const otherPortionCartItem = isHalfFull
    ? cart.find((c) => c.cartKey === `${item.id}::${otherPortion}`)
    : undefined;

  const customizedCount = hasCustomization
    ? cart.filter((c) => c.itemId === item.id).reduce((sum, c) => sum + c.quantity, 0)
    : 0;

  return (
    <div className="px-4 sm:px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 hover:bg-black/[0.015] transition-colors">
      {/* Left: Dish Metadata */}
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex items-center flex-wrap gap-2">
          <DietaryMark type={item.dietary} />
          {customizedCount > 0 && (
            <span className="text-[11px] font-semibold text-[#0D7C66] tabular-nums">
              · {customizedCount} in bag
            </span>
          )}
        </div>

        <h4 className="font-display text-[16px] font-semibold text-[#1D1D1F] leading-snug">
          {item.name}
        </h4>

        {item.description && (
          <p className="text-xs sm:text-[13px] text-[#6E6E73] leading-relaxed">
            {item.description}
          </p>
        )}

        {item.addOn && (
          <p className="text-xs text-[#6E6E73]">
            Optional: {item.addOn.label} (+₹{item.addOn.price})
          </p>
        )}

        {item.requiredChoice && (
          <p className="text-xs font-medium text-[#0D7C66]">
            Select {item.requiredChoice.options.join(' or ')}
          </p>
        )}

        {otherPortionCartItem && (
          <p className="text-[11px] font-medium text-[#0D7C66] tabular-nums">
            {otherPortionCartItem.quantity} × {otherPortion === 'half' ? 'Half' : 'Full'} in bag
          </p>
        )}
      </div>

      {/* Right: Price & Action Controls */}
      <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
        {isHalfFull ? (
          <>
            {/* Authentic iOS Segmented Half/Full Control */}
            <div
              role="group"
              aria-label={`Portion size for ${item.name}`}
              className="inline-flex p-0.5 rounded-xl bg-black/[0.055]"
            >
              {(['half', 'full'] as const).map((portion) => {
                const isSelected = selectedPortion === portion;
                const priceVal = portion === 'half' ? item.halfPrice : item.fullPrice;
                return (
                  <button
                    key={portion}
                    type="button"
                    onClick={() => setSelectedPortion(portion)}
                    className={`relative min-h-[34px] px-2.5 sm:px-3 py-1 rounded-[10px] text-xs font-semibold tabular-nums transition-colors whitespace-nowrap cursor-pointer ${
                      isSelected ? 'text-[#1D1D1F]' : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                    }`}
                  >
                    {isSelected && (
                      <motion.span
                        layoutId={`ios-portion-${item.id}`}
                        transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                        className="absolute inset-0 rounded-[10px] bg-white shadow-xs"
                      />
                    )}
                    <span className="relative z-10">
                      {portion === 'half' ? 'Half' : 'Full'} ₹{priceVal}
                    </span>
                  </button>
                );
              })}
            </div>

            {portionCartItem ? (
              <div className="inline-flex items-center rounded-full bg-[#0D7C66] text-white overflow-hidden shadow-xs">
                <button
                  type="button"
                  onClick={() => onUpdateQuantity(portionCartItem.cartKey, -1)}
                  aria-label={`Remove one ${selectedPortion} ${item.name}`}
                  className="min-h-[36px] min-w-[34px] flex items-center justify-center hover:bg-black/10 transition-colors cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="px-2 text-xs font-bold tabular-nums">
                  {portionCartItem.quantity}
                </span>
                <button
                  type="button"
                  onClick={() => onUpdateQuantity(portionCartItem.cartKey, 1)}
                  aria-label={`Add one more ${selectedPortion} ${item.name}`}
                  className="min-h-[36px] min-w-[34px] flex items-center justify-center hover:bg-black/10 transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <motion.button
                type="button"
                whileTap={{ scale: 0.94 }}
                onClick={() => onQuickAddPortion(item, selectedPortion)}
                className="min-h-[36px] px-4 py-1.5 rounded-full bg-[#0D7C66]/10 text-[#0D7C66] hover:bg-[#0D7C66] hover:text-white text-xs font-semibold inline-flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Add</span>
              </motion.button>
            )}
          </>
        ) : (
          <>
            <span className="font-display text-base font-semibold text-[#1D1D1F] tabular-nums whitespace-nowrap">
              ₹{item.price}
            </span>

            {hasCustomization ? (
              <motion.button
                type="button"
                whileTap={{ scale: 0.94 }}
                onClick={() => onOpenCustomize(item)}
                className={`min-h-[36px] px-4 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer ${
                  customizedCount > 0
                    ? 'bg-[#0D7C66] text-white shadow-xs'
                    : 'bg-[#0D7C66]/10 text-[#0D7C66] hover:bg-[#0D7C66] hover:text-white'
                }`}
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{customizedCount > 0 ? 'Add more' : 'Add'}</span>
              </motion.button>
            ) : standardCartItem ? (
              <div className="inline-flex items-center rounded-full bg-[#0D7C66] text-white overflow-hidden shadow-xs">
                <button
                  type="button"
                  onClick={() => onUpdateQuantity(standardCartItem.cartKey, -1)}
                  aria-label={`Remove one ${item.name}`}
                  className="min-h-[36px] min-w-[36px] flex items-center justify-center hover:bg-black/10 transition-colors cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="px-2 text-xs font-bold tabular-nums">
                  {standardCartItem.quantity}
                </span>
                <button
                  type="button"
                  onClick={() => onUpdateQuantity(standardCartItem.cartKey, 1)}
                  aria-label={`Add one more ${item.name}`}
                  className="min-h-[36px] min-w-[36px] flex items-center justify-center hover:bg-black/10 transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <motion.button
                type="button"
                whileTap={{ scale: 0.94 }}
                onClick={() => onQuickAddStandard(item, isPahadiSpecial)}
                className="min-h-[36px] px-4 py-1.5 rounded-full bg-[#0D7C66]/10 text-[#0D7C66] hover:bg-[#0D7C66] hover:text-white text-xs font-semibold inline-flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Add</span>
              </motion.button>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export function CafeMenu({
  cart,
  selectedCategoryId,
  onSelectCategory,
  onQuickAddStandard,
  onQuickAddPortion,
  onOpenCustomize,
  onUpdateQuantity,
  onReorderItem,
  onOpenBills,
}: CafeMenuProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [dietaryFilter, setDietaryFilter] = useState<DietaryFilter>('all');
  const [showAllCategoriesSheet, setShowAllCategoriesSheet] = useState(false);

  const railRef = useRef<HTMLDivElement | null>(null);
  const pillRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const isSearching = normalizedQuery.length > 0;

  // Categories filtered by dietary preference (and search query when active)
  const filteredCategories = useMemo(() => {
    return MENU_CATEGORIES.map((category) => {
      const categoryNameMatches =
        normalizedQuery.length > 0 &&
        (category.name.toLowerCase().includes(normalizedQuery) ||
          category.shortName.toLowerCase().includes(normalizedQuery) ||
          (category.note?.toLowerCase().includes(normalizedQuery) ?? false));

      const matchingItems = category.items.filter((item) => {
        if (dietaryFilter !== 'all' && item.dietary !== dietaryFilter) {
          return false;
        }
        if (!normalizedQuery) return true;
        if (categoryNameMatches) return true;
        return (
          item.name.toLowerCase().includes(normalizedQuery) ||
          (item.description?.toLowerCase().includes(normalizedQuery) ?? false) ||
          (item.addOn?.label.toLowerCase().includes(normalizedQuery) ?? false)
        );
      });

      return { ...category, items: matchingItems };
    }).filter((category) => category.items.length > 0);
  }, [dietaryFilter, normalizedQuery]);

  // Ensure active category stays valid when dietary filter hides a category (e.g. Eggs when Veg selected)
  const activeCategoryIndex = useMemo(() => {
    const idx = filteredCategories.findIndex((c) => c.id === selectedCategoryId);
    return idx >= 0 ? idx : 0;
  }, [filteredCategories, selectedCategoryId]);

  const activeCategory = filteredCategories[activeCategoryIndex];
  const prevCategory = activeCategoryIndex > 0 ? filteredCategories[activeCategoryIndex - 1] : null;
  const nextCategory =
    activeCategoryIndex < filteredCategories.length - 1
      ? filteredCategories[activeCategoryIndex + 1]
      : null;

  // Keep active category button centered in horizontal rail
  useEffect(() => {
    if (!activeCategory) return;
    const activeBtn = pillRefs.current[activeCategory.id];
    if (activeBtn && railRef.current) {
      const container = railRef.current;
      const targetLeft =
        activeBtn.offsetLeft - container.clientWidth / 2 + activeBtn.clientWidth / 2;
      container.scrollTo({ left: Math.max(0, targetLeft), behavior: 'smooth' });
    }
  }, [activeCategory?.id]);

  const totalSearchMatches = useMemo(
    () => filteredCategories.reduce((sum, cat) => sum + cat.items.length, 0),
    [filteredCategories],
  );

  const handlePickCategory = (categoryId: string) => {
    onSelectCategory(categoryId);
    setShowAllCategoriesSheet(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <section className="space-y-5">
      {/* iOS Large Navigation Header + All 23 Categories Picker Trigger */}
      <div className="flex items-end justify-between gap-3 pt-2">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-[-0.03em] text-[#1D1D1F] leading-tight">
            Cafe Menu
          </h1>
          <p className="text-xs sm:text-sm text-[#6E6E73] tabular-nums mt-0.5">
            {MENU_CATEGORIES.length} categories · {TOTAL_MENU_ITEMS} dishes · Prices in ₹
          </p>
        </div>

        <motion.button
          type="button"
          whileTap={{ scale: 0.96 }}
          onClick={() => setShowAllCategoriesSheet(true)}
          className="min-h-[40px] px-3.5 py-2 rounded-2xl ios-glass text-xs sm:text-sm font-semibold text-[#1D1D1F] hover:border-[#0D7C66]/40 inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <LayoutGrid className="w-4 h-4 text-[#0D7C66]" aria-hidden="true" />
          <span>All Categories</span>
        </motion.button>
      </div>

      {/* iOS Search Bar + Segmented Control */}
      <div className="space-y-3">
        <div className="relative">
          <Search
            className="w-4 h-4 text-[#6E6E73] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search all 124 dishes (chai, parantha, siddu, thali...)"
            aria-label="Search menu items"
            className="w-full min-h-[44px] pl-10 pr-10 py-2 rounded-2xl bg-black/[0.055] focus:bg-white border border-transparent focus:border-[#0D7C66]/40 text-sm text-[#1D1D1F] placeholder:text-[#6E6E73] focus:outline-none transition-all"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="min-h-[40px] min-w-[40px] absolute right-1 top-1/2 -translate-y-1/2 flex items-center justify-center text-[#6E6E73] hover:text-[#1D1D1F] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Authentic iOS Segmented Control */}
        <div
          role="group"
          aria-label="Dietary preference filter"
          className="grid grid-cols-3 p-1 rounded-2xl bg-black/[0.055] max-w-sm"
        >
          {(
            [
              { value: 'all', label: 'All' },
              { value: 'veg', label: 'Veg' },
              { value: 'non-veg', label: 'Non-Veg' },
            ] as const
          ).map((option) => {
            const isSelected = dietaryFilter === option.value;
            return (
              <button
                key={option.value}
                type="button"
                onClick={() => setDietaryFilter(option.value)}
                aria-pressed={isSelected}
                className={`relative min-h-[36px] rounded-[12px] text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  isSelected ? 'text-[#1D1D1F]' : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                }`}
              >
                {isSelected && (
                  <motion.span
                    layoutId="ios-dietary-thumb"
                    transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                    className="absolute inset-0 rounded-[12px] bg-white shadow-xs"
                  />
                )}
                <span className="relative z-10">{option.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Personalized Quick Reorder Suggestions or Subtle Sign-In Prompt */}
      {!isSearching && (
        <ReorderSuggestionsStrip
          cart={cart}
          onReorderItem={onReorderItem}
          onUpdateQuantity={onUpdateQuantity}
          onOpenBills={onOpenBills}
          showSignInPrompt
        />
      )}

      {/* Horizontal Category Switcher Rail (hidden during global search) */}
      {!isSearching && filteredCategories.length > 0 && (
        <div
          ref={railRef}
          role="tablist"
          aria-label="Menu categories"
          className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1 -mx-4 px-4 sm:mx-0 sm:px-0"
        >
          {filteredCategories.map((category) => {
            const isActive = activeCategory?.id === category.id;
            return (
              <button
                key={category.id}
                ref={(el) => {
                  pillRefs.current[category.id] = el;
                }}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => onSelectCategory(category.id)}
                className={`min-h-[38px] px-4 py-1.5 rounded-full text-xs sm:text-[13px] font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer border ${
                  isActive
                    ? 'bg-[#1D1D1F] text-white border-[#1D1D1F] shadow-sm'
                    : category.isPahadiSpecial
                      ? 'bg-amber-50 text-amber-800 border-amber-200/90 hover:border-amber-300'
                      : 'bg-white/80 text-[#3A3A3C] border-black/[0.06] hover:bg-white'
                }`}
              >
                {category.shortName}
              </button>
            );
          })}
        </div>
      )}

      {/* Main Menu View: Either Live Search Results OR Focused Single Category (Zero Endless Wall!) */}
      {filteredCategories.length === 0 ? (
        <div className="ios-glass rounded-[24px] p-10 text-center max-w-md mx-auto my-6">
          <SlidersHorizontal className="w-6 h-6 text-[#0D7C66] mx-auto mb-3" />
          <h3 className="font-display text-xl font-semibold text-[#1D1D1F] mb-1">
            No matching dishes
          </h3>
          <p className="text-sm text-[#6E6E73] mb-5">
            Try a different keyword or reset the dietary filter.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setDietaryFilter('all');
            }}
            className="min-h-[42px] px-5 py-2 rounded-full bg-[#0D7C66] text-white text-sm font-semibold hover:bg-[#0A6352] transition-colors cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      ) : isSearching ? (
        <div className="space-y-6">
          <div className="flex items-center justify-between text-xs text-[#6E6E73] px-1">
            <span className="tabular-nums">
              Found {totalSearchMatches} {totalSearchMatches === 1 ? 'dish' : 'dishes'} matching “
              {searchQuery.trim()}”
            </span>
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="text-[#0D7C66] font-semibold hover:underline cursor-pointer"
            >
              Clear search
            </button>
          </div>

          {filteredCategories.map((category) => (
            <div key={category.id} className="space-y-2.5">
              <div className="flex items-baseline justify-between px-1">
                <h3 className="font-display text-lg font-bold text-[#1D1D1F]">{category.name}</h3>
                <span className="text-xs text-[#6E6E73] tabular-nums">
                  {category.items.length} {category.items.length === 1 ? 'item' : 'items'}
                </span>
              </div>

              {category.isPahadiSpecial && (
                <div className="rounded-2xl bg-amber-50/90 border border-amber-200 px-4 py-3 flex items-start gap-2.5 text-xs sm:text-sm text-amber-950">
                  <Clock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    <strong>Slow-cooked local specialty</strong> · May require min. 3–4 hours for
                    preparation.
                  </span>
                </div>
              )}

              <div className="ios-glass rounded-[22px] divide-y divide-black/[0.06] overflow-hidden">
                {category.items.map((item) => (
                  <IOSMenuRow
                    key={item.id}
                    item={item}
                    isPahadiSpecial={category.isPahadiSpecial}
                    cart={cart}
                    onQuickAddStandard={onQuickAddStandard}
                    onQuickAddPortion={onQuickAddPortion}
                    onOpenCustomize={onOpenCustomize}
                    onUpdateQuantity={onUpdateQuantity}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        activeCategory && (
          <AnimatePresence mode="wait">
            <motion.div
              key={`${activeCategory.id}-${dietaryFilter}`}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-4"
            >
              {/* Active Category Header */}
              <div className="flex items-baseline justify-between gap-3 px-1">
                <div>
                  <h2 className="font-display text-2xl font-bold tracking-[-0.02em] text-[#1D1D1F]">
                    {activeCategory.name}
                  </h2>
                  {activeCategory.note && !activeCategory.isPahadiSpecial && (
                    <p className="text-xs sm:text-sm text-[#6E6E73] mt-0.5">
                      {activeCategory.note}
                    </p>
                  )}
                </div>
                <span className="text-xs font-medium text-[#6E6E73] tabular-nums shrink-0">
                  {activeCategoryIndex + 1} of {filteredCategories.length}
                </span>
              </div>

              {/* Pahadi Pre-Order iOS Notice Banner */}
              {activeCategory.isPahadiSpecial && (
                <div className="rounded-2xl bg-amber-50/90 border border-amber-200 px-4 py-3.5 flex items-start gap-3 text-xs sm:text-sm text-amber-950">
                  <Clock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
                  <p className="leading-relaxed">
                    <strong className="font-semibold">Slow-cooked local specialty</strong> · May
                    require min. 3–4 hours for preparation. Let our kitchen know early so we can
                    prepare it fresh.
                  </p>
                </div>
              )}

              {/* Focused iOS Inset Grouped List (3–10 dishes max!) */}
              <div className="ios-glass rounded-[24px] divide-y divide-black/[0.06] overflow-hidden">
                {activeCategory.items.map((item) => (
                  <IOSMenuRow
                    key={item.id}
                    item={item}
                    isPahadiSpecial={activeCategory.isPahadiSpecial}
                    cart={cart}
                    onQuickAddStandard={onQuickAddStandard}
                    onQuickAddPortion={onQuickAddPortion}
                    onOpenCustomize={onOpenCustomize}
                    onUpdateQuantity={onUpdateQuantity}
                  />
                ))}
              </div>

              {/* Effortless Previous / Next Category Flipper */}
              <div className="flex items-center justify-between gap-3 pt-2">
                {prevCategory ? (
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.96 }}
                    onClick={() => handlePickCategory(prevCategory.id)}
                    className="min-h-[44px] px-4 py-2 rounded-2xl ios-glass text-xs sm:text-sm font-semibold text-[#1D1D1F] inline-flex items-center gap-1.5 hover:border-[#0D7C66]/40 transition-colors cursor-pointer max-w-[48%]"
                  >
                    <ChevronLeft className="w-4 h-4 text-[#0D7C66] shrink-0" aria-hidden="true" />
                    <span className="truncate">{prevCategory.shortName}</span>
                  </motion.button>
                ) : (
                  <div />
                )}

                {nextCategory && (
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.96 }}
                    onClick={() => handlePickCategory(nextCategory.id)}
                    className="min-h-[44px] px-4 py-2 rounded-2xl ios-glass text-xs sm:text-sm font-semibold text-[#1D1D1F] inline-flex items-center gap-1.5 hover:border-[#0D7C66]/40 transition-colors cursor-pointer max-w-[48%]"
                  >
                    <span className="truncate">{nextCategory.shortName}</span>
                    <ChevronRight className="w-4 h-4 text-[#0D7C66] shrink-0" aria-hidden="true" />
                  </motion.button>
                )}
              </div>
            </motion.div>
          </AnimatePresence>
        )
      )}

      {/* iOS Bottom Sheet Grid Picker for All 23 Categories */}
      <AnimatePresence>
        {showAllCategoriesSheet && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="all-categories-title"
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowAllCategoriesSheet(false)}
              className="fixed inset-0 bg-black/35 backdrop-blur-sm"
            />

            <motion.div
              initial={{ opacity: 0, y: 40, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 30, scale: 0.98 }}
              transition={{ type: 'spring', stiffness: 380, damping: 32 }}
              className="relative z-10 w-full sm:max-w-xl max-h-[82vh] ios-sheet rounded-t-[28px] sm:rounded-[28px] flex flex-col overflow-hidden"
            >
              <div className="sm:hidden flex justify-center pt-3 pb-1 shrink-0" aria-hidden="true">
                <div className="w-9 h-1 rounded-full bg-black/15" />
              </div>

              <div className="px-6 py-4 border-b border-black/[0.06] flex items-center justify-between shrink-0">
                <div>
                  <h3
                    id="all-categories-title"
                    className="font-display text-xl font-bold text-[#1D1D1F]"
                  >
                    All Menu Categories
                  </h3>
                  <p className="text-xs text-[#6E6E73] tabular-nums">
                    Jump directly to any of our {filteredCategories.length} sections
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAllCategoriesSheet(false)}
                  aria-label="Close categories"
                  className="w-8 h-8 rounded-full bg-black/[0.06] flex items-center justify-center text-[#6E6E73] hover:text-[#1D1D1F] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 sm:p-5 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 gap-2.5 pb-safe">
                {filteredCategories.map((cat) => {
                  const isActive = activeCategory?.id === cat.id;
                  return (
                    <motion.button
                      key={cat.id}
                      type="button"
                      whileTap={{ scale: 0.96 }}
                      onClick={() => handlePickCategory(cat.id)}
                      className={`p-3.5 rounded-2xl text-left border transition-all cursor-pointer ${
                        isActive
                          ? 'bg-[#0D7C66] text-white border-[#0D7C66] shadow-sm'
                          : cat.isPahadiSpecial
                            ? 'bg-amber-50 text-amber-950 border-amber-200 hover:border-amber-300'
                            : 'bg-white text-[#1D1D1F] border-black/[0.06] hover:border-[#0D7C66]/40'
                      }`}
                    >
                      <p className="font-display text-sm font-semibold leading-snug">
                        {cat.shortName}
                      </p>
                      <p
                        className={`text-[11px] tabular-nums mt-0.5 ${
                          isActive ? 'text-white/80' : 'text-[#6E6E73]'
                        }`}
                      >
                        {cat.items.length} {cat.items.length === 1 ? 'dish' : 'dishes'}
                      </p>
                    </motion.button>
                  );
                })}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </section>
  );
}
