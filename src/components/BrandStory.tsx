import { Mountain } from 'lucide-react';
import { motion } from 'motion/react';
import { useState } from 'react';
import { AUDIENCE_PROFILES, BRAND_PILLARS, PROPERTY } from '../data/propertyData';

export function BrandStory() {
  const [imageError, setImageError] = useState(false);

  return (
    <section className="space-y-8">
      {/* Sanctuary Story Glass Card */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.2 }}
        transition={{ type: 'spring', stiffness: 300, damping: 28 }}
        className="ios-glass rounded-[28px] overflow-hidden grid grid-cols-1 lg:grid-cols-12"
      >
        <div className="lg:col-span-6 p-6 sm:p-8 flex flex-col justify-center space-y-3.5">
          <p className="text-xs font-semibold text-[#0D7C66]">Our Story</p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-[-0.025em] text-[#1D1D1F] leading-tight">
            Slow mornings, pine mist, and warm Himachali hospitality.
          </h2>
          <p className="text-sm sm:text-[15px] text-[#4B5563] leading-relaxed">
            Tucked in Shilha Village, {PROPERTY.name} is a calm sanctuary built for unhurried
            mountain living—freshly prepared cafe food, steady Wi-Fi for remote workdays, morning
            yoga, and genuine local warmth away from city crowds.
          </p>
        </div>

        <div className="lg:col-span-6 relative min-h-[230px] sm:min-h-[280px] bg-[#E5E7EB]">
          {!imageError ? (
            <img
              src={PROPERTY.storyImage}
              alt="Morning masala chai and fresh breakfast on the sunlit veranda overlooking Shilha Valley"
              referrerPolicy="no-referrer"
              loading="lazy"
              onError={() => setImageError(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center">
              <Mountain className="w-8 h-8 text-[#0D7C66] mb-2" />
              <p className="font-display text-base font-semibold text-[#1D1D1F]">
                {PROPERTY.name}
              </p>
            </div>
          )}
        </div>
      </motion.div>

      {/* Six Brand Pillars — Horizontal Swipeable iOS Cards on Mobile / 3-Col Grid on Desktop */}
      <div className="space-y-3">
        <div className="px-1">
          <h2 className="font-display text-lg font-semibold tracking-[-0.015em] text-[#1D1D1F]">
            Six Pillars of Peaceful Living
          </h2>
        </div>

        <div className="flex md:grid md:grid-cols-3 gap-3 overflow-x-auto no-scrollbar pb-1 -mx-4 px-4 md:mx-0 md:px-0 snap-x snap-mandatory">
          {BRAND_PILLARS.map((pillar) => (
            <div
              key={pillar.number}
              className="ios-glass rounded-2xl p-5 min-w-[240px] md:min-w-0 snap-start flex flex-col justify-between gap-2"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-semibold text-[#1D1D1F]">
                  {pillar.title}
                </h3>
                <span className="text-xs font-semibold tabular-nums text-[#0D7C66]">
                  {pillar.number}
                </span>
              </div>
              <p className="text-xs sm:text-sm text-[#6E6E73] leading-relaxed">{pillar.summary}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Who Finds Home Here — Authentic iOS Grouped Inset List */}
      <div className="space-y-3">
        <h2 className="font-display text-lg font-semibold tracking-[-0.015em] text-[#1D1D1F] px-1">
          Who Finds Home Here
        </h2>
        <div className="ios-glass rounded-2xl divide-y divide-black/[0.06] overflow-hidden">
          {AUDIENCE_PROFILES.map((profile) => (
            <div key={profile.label} className="px-5 py-3.5 sm:py-4">
              <h3 className="text-[15px] font-semibold text-[#1D1D1F]">{profile.label}</h3>
              <p className="text-xs sm:text-sm text-[#6E6E73] mt-0.5 leading-relaxed">
                {profile.detail}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
