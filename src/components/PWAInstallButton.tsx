import { Download, Share, Smartphone, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'pill' | 'row';
}

export function PWAInstallButton({ variant = 'pill' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      {variant === 'row' ? (
        <button
          type="button"
          onClick={handleClick}
          className="w-full min-h-[54px] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-black/[0.03] active:bg-black/[0.06] transition-colors cursor-pointer"
        >
          <span className="flex items-center gap-3">
            <span className="w-8 h-8 rounded-lg bg-[#0D7C66]/12 text-[#0D7C66] flex items-center justify-center shrink-0">
              <Download className="w-4 h-4" aria-hidden="true" />
            </span>
            <span>
              <span className="block text-[15px] font-medium text-[#1D1D1F]">
                {isIOS ? 'Add to Home Screen' : 'Install App'}
              </span>
              <span className="block text-xs text-[#6E6E73]">
                Use offline like a native iOS app
              </span>
            </span>
          </span>
          <span className="text-xs font-semibold text-[#0D7C66]">Install</span>
        </button>
      ) : (
        <motion.button
          type="button"
          whileTap={{ scale: 0.96 }}
          onClick={handleClick}
          className="min-h-[36px] px-3.5 py-1.5 rounded-full bg-[#0D7C66]/10 text-[#0D7C66] hover:bg-[#0D7C66]/16 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{isIOS ? 'Add App' : 'Install'}</span>
        </motion.button>
      )}

      <AnimatePresence>
        {showGuide && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="pwa-install-guide-title"
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowGuide(false)}
              className="fixed inset-0 bg-black/35 backdrop-blur-sm"
            />

            <motion.div
              initial={{ opacity: 0, y: 40, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 30, scale: 0.98 }}
              transition={{ type: 'spring', stiffness: 380, damping: 32 }}
              className="relative z-10 w-full sm:max-w-sm rounded-t-[28px] sm:rounded-[28px] ios-sheet p-6 pb-8 sm:pb-6 text-[#1D1D1F]"
            >
              <div className="sm:hidden flex justify-center -mt-2 mb-4" aria-hidden="true">
                <div className="w-9 h-1 rounded-full bg-black/15" />
              </div>

              <div className="flex items-start justify-between gap-3 mb-4">
                <div className="w-12 h-12 rounded-2xl bg-[#0D7C66]/12 text-[#0D7C66] flex items-center justify-center shrink-0">
                  <Smartphone className="w-6 h-6" aria-hidden="true" />
                </div>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  aria-label="Close install guide"
                  className="w-8 h-8 rounded-full bg-black/[0.06] flex items-center justify-center text-[#6E6E73] hover:text-[#1D1D1F] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <h3
                id="pwa-install-guide-title"
                className="font-display text-xl font-semibold tracking-[-0.02em] text-[#1D1D1F] mb-1.5"
              >
                Add to Home Screen
              </h3>
              <p className="text-sm text-[#6E6E73] leading-relaxed mb-5">
                Install Peaceful Cafe &amp; Stay for instant full-screen ordering and offline menu
                browsing in Shilha Village.
              </p>

              <div className="rounded-2xl bg-white border border-black/[0.06] divide-y divide-black/[0.06] text-sm text-[#1D1D1F] mb-5">
                {isIOS ? (
                  <>
                    <div className="p-3.5 flex items-center gap-3">
                      <span className="w-6 h-6 rounded-full bg-[#0D7C66] text-white text-xs font-semibold flex items-center justify-center shrink-0">
                        1
                      </span>
                      <p>
                        Tap the <Share className="inline w-4 h-4 mx-0.5 text-[#0D7C66]" />{' '}
                        <strong>Share</strong> button in Safari.
                      </p>
                    </div>
                    <div className="p-3.5 flex items-center gap-3">
                      <span className="w-6 h-6 rounded-full bg-[#0D7C66] text-white text-xs font-semibold flex items-center justify-center shrink-0">
                        2
                      </span>
                      <p>
                        Scroll down and tap <strong>Add to Home Screen</strong>.
                      </p>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="p-3.5 flex items-center gap-3">
                      <span className="w-6 h-6 rounded-full bg-[#0D7C66] text-white text-xs font-semibold flex items-center justify-center shrink-0">
                        1
                      </span>
                      <p>
                        Tap your browser menu or the <strong>Install</strong> icon in the address
                        bar.
                      </p>
                    </div>
                    <div className="p-3.5 flex items-center gap-3">
                      <span className="w-6 h-6 rounded-full bg-[#0D7C66] text-white text-xs font-semibold flex items-center justify-center shrink-0">
                        2
                      </span>
                      <p>
                        Select <strong>Install App</strong> to launch in standalone full-screen.
                      </p>
                    </div>
                  </>
                )}
              </div>

              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="w-full min-h-[48px] rounded-2xl bg-[#0D7C66] text-white text-[15px] font-semibold hover:bg-[#0A6352] transition-colors cursor-pointer"
              >
                Done
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
