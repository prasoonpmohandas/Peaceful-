import { ArrowUpRight, Home } from 'lucide-react';
import { motion } from 'motion/react';
import { useState } from 'react';
import { STAY_ROOMS } from '../data/propertyData';
import type { RoomPreference, StayRoom } from '../types/cafe';

interface StaySectionProps {
  onInquireRoom: (roomName: RoomPreference) => void;
}

function IOSRoomCard({
  room,
  index,
  onInquire,
}: {
  room: StayRoom;
  index: number;
  onInquire: (roomName: RoomPreference) => void;
}) {
  const [imageError, setImageError] = useState(false);

  return (
    <motion.article
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 320, damping: 28, delay: index * 0.08 }}
      className="ios-glass rounded-[28px] overflow-hidden flex flex-col justify-between"
    >
      <div>
        <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#E5E7EB]">
          {!imageError ? (
            <img
              src={room.image}
              alt={room.imageAlt}
              referrerPolicy="no-referrer"
              loading="lazy"
              onError={() => setImageError(true)}
              className="w-full h-full object-cover transition-transform duration-500 hover:scale-[1.03]"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center">
              <Home className="w-8 h-8 text-[#0D7C66] mb-2" />
              <p className="font-display text-lg font-semibold text-[#1D1D1F]">{room.name}</p>
            </div>
          )}
        </div>

        {/* Room Details (STRICT: Zero Prices, Only 2 Rooms) */}
        <div className="p-6 space-y-3.5">
          <div>
            <p className="text-xs font-semibold text-[#0D7C66] mb-0.5">{room.subtitle}</p>
            <h2 className="font-display text-2xl font-bold tracking-[-0.02em] text-[#1D1D1F]">
              {room.name}
            </h2>
          </div>

          <p className="text-sm text-[#4B5563] leading-relaxed">{room.description}</p>

          <div className="pt-3 border-t border-black/[0.06]">
            <p className="text-xs sm:text-[13px] text-[#6E6E73] leading-relaxed">
              {room.amenities.map((amenity, idx) => (
                <span key={amenity}>
                  <span className="text-[#1D1D1F] font-medium">{amenity}</span>
                  {idx < room.amenities.length - 1 && (
                    <span className="mx-2 text-[#0D7C66]" aria-hidden="true">
                      ·
                    </span>
                  )}
                </span>
              ))}
            </p>
          </div>
        </div>
      </div>

      <div className="px-6 pb-6 pt-1">
        <motion.button
          type="button"
          whileTap={{ scale: 0.97 }}
          onClick={() => onInquire(room.name)}
          className="w-full min-h-[48px] px-5 py-3 rounded-2xl bg-[#0D7C66] text-white text-sm font-semibold hover:bg-[#0A6352] shadow-sm shadow-[#0D7C66]/20 transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          <span>Inquire for Dates</span>
          <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
        </motion.button>
      </div>
    </motion.article>
  );
}

export function StaySection({ onInquireRoom }: StaySectionProps) {
  return (
    <section className="space-y-6">
      <div className="pt-2 max-w-2xl">
        <p className="text-xs font-semibold text-[#0D7C66] mb-1">Shilha Village Homestay</p>
        <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-[-0.03em] text-[#1D1D1F] leading-tight">
          Stay With Us
        </h1>
        <p className="text-sm sm:text-[15px] text-[#6E6E73] mt-2 leading-relaxed">
          Two calm, wood-warmed private rooms crafted for quiet rest and mountain workations. Send
          us your preferred dates and our hosts will confirm availability directly.
        </p>
      </div>

      {/* Strictly Two Rooms */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6">
        {STAY_ROOMS.map((room, index) => (
          <IOSRoomCard key={room.id} room={room} index={index} onInquire={onInquireRoom} />
        ))}
      </div>
    </section>
  );
}
