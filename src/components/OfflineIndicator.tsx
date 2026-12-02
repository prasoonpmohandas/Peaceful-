import { WifiOff } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  return (
    <AnimatePresence>
      {!isOnline && (
        <motion.div
          initial={{ opacity: 0, y: -16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -16 }}
          transition={{ type: 'spring', stiffness: 400, damping: 30 }}
          role="status"
          aria-live="polite"
          className="fixed top-16 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full ios-glass-dock flex items-center gap-2 text-xs font-medium text-[#1D1D1F] whitespace-nowrap"
        >
          <WifiOff className="w-3.5 h-3.5 text-[#0D7C66]" aria-hidden="true" />
          <span>Offline mode — Cached menu ready</span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
