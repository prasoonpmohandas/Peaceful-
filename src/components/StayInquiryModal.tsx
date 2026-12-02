import { CheckCircle2, Loader2, MessageCircle, X } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '../context/AuthContext';
import {
  buildWhatsAppUrl,
  formatStayInquiryMessage,
  sendToTelegram,
} from '../services/telegram';
import type { RoomPreference, TelegramSendResult } from '../types/cafe';

interface StayInquiryModalProps {
  initialRoom: RoomPreference;
  onClose: () => void;
}

const ROOM_OPTIONS: RoomPreference[] = ['Attached Room', 'Non-Attached Room'];

export function StayInquiryModal({ initialRoom, onClose }: StayInquiryModalProps) {
  const { user, profile } = useAuth();
  const [name, setName] = useState(() => profile?.displayName || user?.displayName || '');
  const [phone, setPhone] = useState('');
  const [roomPreference, setRoomPreference] = useState<RoomPreference>(initialRoom);
  const [checkIn, setCheckIn] = useState('');
  const [checkOut, setCheckOut] = useState('');
  const [guests, setGuests] = useState(2);
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<TelegramSendResult | null>(null);

  useEffect(() => {
    setRoomPreference(initialRoom);
  }, [initialRoom]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const todayIso = new Date().toISOString().split('T')[0];

  const currentPayload = {
    name: name.trim(),
    phone: phone.trim(),
    roomPreference,
    checkIn,
    checkOut,
    guests,
    message: message.trim(),
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!currentPayload.name || !currentPayload.phone) {
      setErrorMsg('Please share your name and phone or WhatsApp number so we can reach you.');
      return;
    }

    if (checkIn && checkOut && checkOut < checkIn) {
      setErrorMsg('Check-out date should be after your check-in date.');
      return;
    }

    setErrorMsg(null);
    setSubmitting(true);

    const formattedMessage = formatStayInquiryMessage(currentPayload);
    const result = await sendToTelegram(formattedMessage);
    setSubmitting(false);

    if (!result.ok) {
      setErrorMsg(result.error ?? 'Could not send inquiry right now. Please try WhatsApp below.');
      return;
    }

    setConfirmation(result);
  };

  const whatsappPreviewText =
    confirmation?.formattedMessage ??
    formatStayInquiryMessage({
      ...currentPayload,
      name: currentPayload.name || 'Guest',
      phone: currentPayload.phone || 'Not provided',
    });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="stay-inquiry-title"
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
        className="relative z-10 w-full sm:max-w-lg max-h-[92vh] ios-sheet rounded-t-[28px] sm:rounded-[28px] flex flex-col overflow-hidden text-[#1D1D1F]"
      >
        <div className="sm:hidden flex justify-center pt-3 pb-1 shrink-0" aria-hidden="true">
          <div className="w-9 h-1 rounded-full bg-black/15" />
        </div>

        <div className="px-6 py-4 border-b border-black/[0.06] flex items-center justify-between gap-4 shrink-0">
          <div>
            <p className="text-xs font-semibold text-[#0D7C66]">Homestay Inquiry</p>
            <h2
              id="stay-inquiry-title"
              className="font-display text-2xl font-bold tracking-[-0.02em] text-[#1D1D1F]"
            >
              {confirmation ? 'Inquiry Received' : 'Inquire for Dates'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close stay inquiry form"
            className="w-8 h-8 rounded-full bg-black/[0.06] flex items-center justify-center text-[#6E6E73] hover:text-[#1D1D1F] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {confirmation ? (
          <div className="p-6 overflow-y-auto space-y-5">
            <div className="rounded-2xl bg-[#0D7C66]/8 border border-[#0D7C66]/20 p-6 text-center space-y-2">
              <CheckCircle2 className="w-10 h-10 text-[#0D7C66] mx-auto" />
              <h3 className="font-display text-xl font-bold text-[#1D1D1F]">
                Thank you for reaching out
              </h3>
              <p className="text-sm text-[#4B5563] leading-relaxed">
                Your stay inquiry has been shared with our mountain hosts. We will confirm
                availability directly with you.
              </p>
              {confirmation.mode === 'preview' && (
                <p className="text-xs text-[#6E6E73] pt-1">
                  Preview summary shown below. You can also send it directly via WhatsApp.
                </p>
              )}
            </div>

            <div className="rounded-2xl bg-white border border-black/[0.06] p-4">
              <p className="text-xs font-semibold text-[#0D7C66] mb-2">Inquiry Summary</p>
              <pre className="whitespace-pre-wrap font-sans text-xs sm:text-sm text-[#1D1D1F] leading-relaxed">
                {confirmation.formattedMessage}
              </pre>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5 pb-safe">
              <a
                href={buildWhatsAppUrl(confirmation.formattedMessage)}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 min-h-[48px] px-5 py-3 rounded-2xl bg-[#0D7C66] text-white text-sm font-semibold hover:bg-[#0A6352] transition-colors inline-flex items-center justify-center gap-2"
              >
                <MessageCircle className="w-4 h-4" aria-hidden="true" />
                <span>Send on WhatsApp</span>
              </a>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[48px] px-6 py-3 rounded-2xl bg-white border border-black/[0.08] text-[#1D1D1F] text-sm font-semibold hover:bg-black/[0.02] transition-colors cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0">
            <div className="p-6 overflow-y-auto space-y-4">
              {/* iOS Segmented Room Selector (Strictly Attached / Non-Attached) */}
              <fieldset className="space-y-1.5">
                <legend className="text-xs font-semibold text-[#6E6E73] px-1">
                  Room Preference
                </legend>
                <div className="grid grid-cols-2 p-1 rounded-2xl bg-black/[0.055]">
                  {ROOM_OPTIONS.map((roomOption) => {
                    const isSelected = roomPreference === roomOption;
                    return (
                      <button
                        key={roomOption}
                        type="button"
                        onClick={() => setRoomPreference(roomOption)}
                        className={`relative min-h-[42px] px-3 py-2 rounded-[12px] text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                          isSelected ? 'text-[#1D1D1F]' : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                        }`}
                      >
                        {isSelected && (
                          <motion.span
                            layoutId="ios-room-preference"
                            transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                            className="absolute inset-0 rounded-[12px] bg-white shadow-xs"
                          />
                        )}
                        <span className="relative z-10">{roomOption}</span>
                      </button>
                    );
                  })}
                </div>
              </fieldset>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label htmlFor="stay-name" className="block text-xs font-semibold text-[#6E6E73] px-1">
                    Your Name <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="stay-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Full name"
                    className="w-full min-h-[44px] px-4 py-2.5 rounded-2xl bg-white border border-black/[0.08] text-sm text-[#1D1D1F] placeholder:text-[#6E6E73]/70 focus:outline-none focus:border-[#0D7C66]"
                  />
                </div>

                <div className="space-y-1">
                  <label htmlFor="stay-phone" className="block text-xs font-semibold text-[#6E6E73] px-1">
                    Phone / WhatsApp <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="stay-phone"
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 ..."
                    className="w-full min-h-[44px] px-4 py-2.5 rounded-2xl bg-white border border-black/[0.08] text-sm text-[#1D1D1F] placeholder:text-[#6E6E73]/70 focus:outline-none focus:border-[#0D7C66]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label htmlFor="stay-checkin" className="block text-xs font-semibold text-[#6E6E73] px-1">
                    Check-in
                  </label>
                  <input
                    id="stay-checkin"
                    type="date"
                    min={todayIso}
                    value={checkIn}
                    onChange={(e) => setCheckIn(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-2xl bg-white border border-black/[0.08] text-xs sm:text-sm text-[#1D1D1F] focus:outline-none focus:border-[#0D7C66]"
                  />
                </div>

                <div className="space-y-1">
                  <label htmlFor="stay-checkout" className="block text-xs font-semibold text-[#6E6E73] px-1">
                    Check-out
                  </label>
                  <input
                    id="stay-checkout"
                    type="date"
                    min={checkIn || todayIso}
                    value={checkOut}
                    onChange={(e) => setCheckOut(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-2xl bg-white border border-black/[0.08] text-xs sm:text-sm text-[#1D1D1F] focus:outline-none focus:border-[#0D7C66]"
                  />
                </div>

                <div className="col-span-2 sm:col-span-1 space-y-1">
                  <label htmlFor="stay-guests" className="block text-xs font-semibold text-[#6E6E73] px-1">
                    Guests
                  </label>
                  <select
                    id="stay-guests"
                    value={guests}
                    onChange={(e) => setGuests(Number(e.target.value))}
                    className="w-full min-h-[44px] px-3 py-2 rounded-2xl bg-white border border-black/[0.08] text-sm text-[#1D1D1F] focus:outline-none focus:border-[#0D7C66]"
                  >
                    {[1, 2, 3, 4, 5, 6].map((count) => (
                      <option key={count} value={count}>
                        {count} {count === 1 ? 'Guest' : 'Guests'}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label htmlFor="stay-message" className="block text-xs font-semibold text-[#6E6E73] px-1">
                  Message (optional)
                </label>
                <textarea
                  id="stay-message"
                  rows={3}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Share arrival timing, workation needs, or questions..."
                  className="w-full px-4 py-2.5 rounded-2xl bg-white border border-black/[0.08] text-sm text-[#1D1D1F] placeholder:text-[#6E6E73]/70 focus:outline-none focus:border-[#0D7C66] resize-none"
                />
              </div>

              <p className="text-xs text-[#6E6E73] px-1 leading-relaxed">
                This sends an availability inquiry directly to our hosts—not an automatic booking or
                online payment.
              </p>

              {errorMsg && (
                <div className="rounded-2xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-800">
                  {errorMsg}
                </div>
              )}
            </div>

            <div className="p-6 pt-4 border-t border-black/[0.06] bg-white/80 flex flex-col sm:flex-row gap-2.5 shrink-0 pb-safe">
              <motion.button
                type="submit"
                whileTap={{ scale: 0.98 }}
                disabled={submitting}
                className="flex-1 min-h-[48px] px-5 py-3 rounded-2xl bg-[#0D7C66] text-white text-sm font-semibold hover:bg-[#0A6352] disabled:opacity-60 transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>Sending Inquiry...</span>
                  </>
                ) : (
                  <span>Send Stay Inquiry</span>
                )}
              </motion.button>

              <a
                href={buildWhatsAppUrl(whatsappPreviewText)}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[48px] px-4 py-3 rounded-2xl bg-white border border-black/[0.08] text-[#1D1D1F] text-sm font-semibold hover:bg-black/[0.02] transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <MessageCircle className="w-4 h-4 text-[#0D7C66]" aria-hidden="true" />
                <span>WhatsApp</span>
              </a>
            </div>
          </form>
        )}
      </motion.div>
    </div>
  );
}
