import { Check, Minus, Plus, X } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useState } from 'react';
import type { AddOnOption, MenuItem } from '../types/cafe';

interface CustomizationSheetProps {
  item: MenuItem;
  onClose: () => void;
  onConfirmAdd: (payload: {
    item: MenuItem;
    requiredChoiceLabel?: string;
    selectedAddOns: AddOnOption[];
    quantity: number;
  }) => void;
}

export function CustomizationSheet({
  item,
  onClose,
  onConfirmAdd,
}: CustomizationSheetProps) {
  const [selectedChoice, setSelectedChoice] = useState<string>('');
  const [includeAddOn, setIncludeAddOn] = useState(false);
  const [quantity, setQuantity] = useState(1);

  useEffect(() => {
    setSelectedChoice('');
    setIncludeAddOn(false);
    setQuantity(1);
  }, [item]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const basePrice = item.price ?? 0;
  const addOnPrice = includeAddOn && item.addOn ? item.addOn.price : 0;
  const unitPrice = basePrice + addOnPrice;
  const totalPrice = unitPrice * quantity;
  const needsRequiredChoice = Boolean(item.requiredChoice) && !selectedChoice;

  const handleAdd = () => {
    if (needsRequiredChoice) return;
    onConfirmAdd({
      item,
      requiredChoiceLabel: selectedChoice || undefined,
      selectedAddOns: includeAddOn && item.addOn ? [item.addOn] : [],
      quantity,
    });
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="customize-sheet-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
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
        initial={{ opacity: 0, y: 40, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 30, scale: 0.98 }}
        transition={{ type: 'spring', stiffness: 380, damping: 32 }}
        className="relative z-10 w-full sm:max-w-md ios-sheet rounded-t-[28px] sm:rounded-[28px] overflow-hidden text-[#1D1D1F]"
      >
        <div className="sm:hidden flex justify-center pt-3 pb-1" aria-hidden="true">
          <div className="w-9 h-1 rounded-full bg-black/15" />
        </div>

        <div className="px-6 pt-4 pb-4 border-b border-black/[0.06] flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-[#0D7C66] mb-0.5">
              {item.dietary === 'veg' ? 'Veg' : 'Non-Veg'} · Base ₹{basePrice}
            </p>
            <h3
              id="customize-sheet-title"
              className="font-display text-2xl font-bold tracking-[-0.02em] text-[#1D1D1F] leading-tight"
            >
              {item.name}
            </h3>
            {item.description && (
              <p className="text-xs text-[#6E6E73] mt-1">{item.description}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close customization sheet"
            className="w-8 h-8 rounded-full bg-black/[0.06] flex items-center justify-center text-[#6E6E73] hover:text-[#1D1D1F] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[65vh] overflow-y-auto">
          {item.requiredChoice && (
            <fieldset className="space-y-2.5">
              <div className="flex items-baseline justify-between">
                <legend className="text-sm font-semibold text-[#1D1D1F]">
                  {item.requiredChoice.title}
                </legend>
                <span className="text-xs font-semibold text-[#0D7C66]">Required</span>
              </div>

              <div className="rounded-2xl bg-white border border-black/[0.06] divide-y divide-black/[0.06] overflow-hidden">
                {item.requiredChoice.options.map((option) => {
                  const isSelected = selectedChoice === option;
                  return (
                    <label
                      key={option}
                      className={`min-h-[52px] px-4 py-3 flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                        isSelected ? 'bg-[#0D7C66]/6' : 'hover:bg-black/[0.02]'
                      }`}
                    >
                      <span className="flex items-center gap-3">
                        <input
                          type="radio"
                          name={item.requiredChoice!.id}
                          value={option}
                          checked={isSelected}
                          onChange={() => setSelectedChoice(option)}
                          className="sr-only"
                        />
                        <span
                          aria-hidden="true"
                          className={`w-5 h-5 rounded-full border flex items-center justify-center transition-colors ${
                            isSelected ? 'border-[#0D7C66] bg-[#0D7C66]' : 'border-black/25'
                          }`}
                        >
                          {isSelected && <span className="w-2 h-2 rounded-full bg-white" />}
                        </span>
                        <span className="text-[15px] font-medium text-[#1D1D1F]">{option}</span>
                      </span>
                      <span className="text-xs text-[#6E6E73]">Included</span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
          )}

          {item.addOn && (
            <div className="space-y-2.5">
              <div className="flex items-baseline justify-between">
                <span className="text-sm font-semibold text-[#1D1D1F]">Add-ons</span>
                <span className="text-xs text-[#6E6E73]">Optional</span>
              </div>

              <label
                className={`min-h-[54px] px-4 py-3 rounded-2xl border flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                  includeAddOn
                    ? 'border-[#0D7C66] bg-[#0D7C66]/6'
                    : 'border-black/[0.08] bg-white hover:bg-black/[0.015]'
                }`}
              >
                <span className="flex items-center gap-3">
                  <input
                    type="checkbox"
                    checked={includeAddOn}
                    onChange={(e) => setIncludeAddOn(e.target.checked)}
                    className="sr-only"
                  />
                  <span
                    aria-hidden="true"
                    className={`w-5 h-5 rounded-md border flex items-center justify-center transition-colors ${
                      includeAddOn
                        ? 'border-[#0D7C66] bg-[#0D7C66] text-white'
                        : 'border-black/25 bg-white'
                    }`}
                  >
                    {includeAddOn && <Check className="w-3.5 h-3.5" />}
                  </span>
                  <span className="text-[15px] font-medium text-[#1D1D1F]">
                    {item.addOn.label}
                  </span>
                </span>
                <span className="text-sm font-semibold text-[#0D7C66] tabular-nums">
                  +₹{item.addOn.price}
                </span>
              </label>
            </div>
          )}

          <div className="flex items-center justify-between pt-2">
            <span className="text-sm font-semibold text-[#1D1D1F]">Quantity</span>
            <div className="inline-flex items-center rounded-full bg-black/[0.055] p-0.5">
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                aria-label="Decrease quantity"
                className="min-h-[38px] min-w-[38px] rounded-full bg-white shadow-xs flex items-center justify-center text-[#1D1D1F] cursor-pointer"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="px-4 text-sm font-bold text-[#1D1D1F] tabular-nums">{quantity}</span>
              <button
                type="button"
                onClick={() => setQuantity((q) => q + 1)}
                aria-label="Increase quantity"
                className="min-h-[38px] min-w-[38px] rounded-full bg-white shadow-xs flex items-center justify-center text-[#1D1D1F] cursor-pointer"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        <div className="p-6 pt-4 border-t border-black/[0.06] bg-white/70 pb-safe">
          <motion.button
            type="button"
            whileTap={{ scale: 0.98 }}
            disabled={needsRequiredChoice}
            onClick={handleAdd}
            className="w-full min-h-[50px] px-5 py-3 rounded-2xl bg-[#0D7C66] text-white text-[15px] font-semibold hover:bg-[#0A6352] disabled:opacity-40 disabled:cursor-not-allowed transition-colors flex items-center justify-between cursor-pointer"
          >
            <span>{needsRequiredChoice ? 'Please select a sauce' : 'Add to Order'}</span>
            <span className="tabular-nums">₹{totalPrice}</span>
          </motion.button>
        </div>
      </motion.div>
    </div>
  );
}
