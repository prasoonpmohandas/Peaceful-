import { ChevronRight, Instagram, MapPin, MessageCircle, Phone } from 'lucide-react';
import { PROPERTY } from '../data/propertyData';
import { PWAInstallButton } from './PWAInstallButton';

/**
 * Authentic iOS Settings / Apple Maps-style Contact & Info View
 * STRICT: Zero email address anywhere.
 */
export function Footer() {
  const currentYear = new Date().getFullYear();

  return (
    <section className="space-y-6">
      <div className="pt-2">
        <p className="text-xs font-semibold text-[#0D7C66] mb-1">Shilha Village · Himachal Pradesh</p>
        <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-[-0.03em] text-[#1D1D1F]">
          Visit &amp; Contact
        </h1>
        <p className="text-sm sm:text-[15px] text-[#6E6E73] mt-1.5">
          {PROPERTY.name} — “{PROPERTY.tagline}”
        </p>
      </div>

      {/* Location iOS Inset Card */}
      <div className="ios-glass rounded-[22px] p-5 flex items-start gap-3.5">
        <span className="w-10 h-10 rounded-xl bg-[#0D7C66]/12 text-[#0D7C66] flex items-center justify-center shrink-0">
          <MapPin className="w-5 h-5" aria-hidden="true" />
        </span>
        <div>
          <h2 className="font-display text-base font-semibold text-[#1D1D1F]">Address</h2>
          <p className="text-sm text-[#4B5563] mt-0.5">{PROPERTY.address}</p>
          <p className="text-xs text-[#6E6E73] mt-1">
            {PROPERTY.alternateName} · Open for table dining and homestay inquiries
          </p>
        </div>
      </div>

      {/* Direct Contact iOS Grouped List (STRICT: NO EMAIL ADDRESS) */}
      <div className="space-y-2">
        <h2 className="text-xs font-semibold uppercase tracking-[0.06em] text-[#6E6E73] px-2">
          Direct Reach
        </h2>
        <div className="ios-glass rounded-[22px] divide-y divide-black/[0.06] overflow-hidden">
          <a
            href={PROPERTY.phoneTel}
            className="min-h-[54px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-black/[0.03] active:bg-black/[0.06] transition-colors"
          >
            <span className="flex items-center gap-3">
              <span className="w-8 h-8 rounded-lg bg-[#0D7C66]/12 text-[#0D7C66] flex items-center justify-center shrink-0">
                <Phone className="w-4 h-4" aria-hidden="true" />
              </span>
              <span>
                <span className="block text-[15px] font-medium text-[#1D1D1F]">Call Us</span>
                <span className="block text-xs text-[#6E6E73] tabular-nums">
                  {PROPERTY.phoneDisplay}
                </span>
              </span>
            </span>
            <ChevronRight className="w-4 h-4 text-[#9CA3AF]" aria-hidden="true" />
          </a>

          <a
            href={PROPERTY.whatsappBaseUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[54px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-black/[0.03] active:bg-black/[0.06] transition-colors"
          >
            <span className="flex items-center gap-3">
              <span className="w-8 h-8 rounded-lg bg-emerald-500/12 text-emerald-700 flex items-center justify-center shrink-0">
                <MessageCircle className="w-4 h-4" aria-hidden="true" />
              </span>
              <span>
                <span className="block text-[15px] font-medium text-[#1D1D1F]">WhatsApp</span>
                <span className="block text-xs text-[#6E6E73] tabular-nums">
                  {PROPERTY.phoneDisplay}
                </span>
              </span>
            </span>
            <ChevronRight className="w-4 h-4 text-[#9CA3AF]" aria-hidden="true" />
          </a>

          <a
            href={PROPERTY.instagramUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[54px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-black/[0.03] active:bg-black/[0.06] transition-colors"
          >
            <span className="flex items-center gap-3">
              <span className="w-8 h-8 rounded-lg bg-pink-500/12 text-pink-600 flex items-center justify-center shrink-0">
                <Instagram className="w-4 h-4" aria-hidden="true" />
              </span>
              <span>
                <span className="block text-[15px] font-medium text-[#1D1D1F]">Instagram</span>
                <span className="block text-xs text-[#6E6E73]">{PROPERTY.instagramHandle}</span>
              </span>
            </span>
            <ChevronRight className="w-4 h-4 text-[#9CA3AF]" aria-hidden="true" />
          </a>
        </div>
      </div>

      {/* App Installation Row */}
      <div className="space-y-2">
        <h2 className="text-xs font-semibold uppercase tracking-[0.06em] text-[#6E6E73] px-2">
          Mobile App
        </h2>
        <div className="ios-glass rounded-[22px] overflow-hidden">
          <PWAInstallButton variant="row" />
        </div>
      </div>

      {/* Quiet Footer Copyright */}
      <footer className="pt-4 text-center text-xs text-[#6E6E73] space-y-1">
        <p>
          © {currentYear} {PROPERTY.name}, Shilha Village. All rights reserved.
        </p>
        <p>Cafe orders &amp; stay inquiries are handled personally by our mountain hosts.</p>
      </footer>
    </section>
  );
}
