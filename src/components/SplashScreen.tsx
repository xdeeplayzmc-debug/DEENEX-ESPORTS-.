import React, { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ASSETS } from '../firebase';

interface SplashScreenProps {
  ready: boolean;
}

const SPLASH_SEEN_KEY = 'dnx_splash_seen';

function hasSeenSplashThisSession(): boolean {
  try {
    return typeof window !== 'undefined' && window.sessionStorage.getItem(SPLASH_SEEN_KEY) === '1';
  } catch {
    return false;
  }
}

function markSplashSeen(): void {
  try {
    if (typeof window !== 'undefined') {
      window.sessionStorage.setItem(SPLASH_SEEN_KEY, '1');
    }
  } catch {
    // Ignore storage errors
  }
}

export const SplashScreen: React.FC<SplashScreenProps> = ({ ready }) => {
  const prefersReduced = useReducedMotion();
  const [minElapsed, setMinElapsed] = useState(() => hasSeenSplashThisSession());
  const [dismissed, setDismissed] = useState(() => hasSeenSplashThisSession());

  useEffect(() => {
    if (dismissed) return;
    const t = setTimeout(() => setMinElapsed(true), prefersReduced ? 350 : 1200);
    return () => clearTimeout(t);
  }, [prefersReduced, dismissed]);

  useEffect(() => {
    if (dismissed || !ready || !minElapsed) return;
    const autoClose = setTimeout(() => {
      markSplashSeen();
      setDismissed(true);
    }, prefersReduced ? 150 : 650);
    return () => clearTimeout(autoClose);
  }, [ready, minElapsed, prefersReduced, dismissed]);

  const handleDismiss = () => {
    markSplashSeen();
    setDismissed(true);
  };

  const show = !dismissed;

  return (
    <AnimatePresence>
      {show && (
        <motion.div
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: prefersReduced ? 0.1 : 0.25 }}
          className="fixed inset-0 z-[100] bg-[#06070B] flex flex-col items-center justify-center p-4 sm:p-6 select-none"
          role="dialog"
          aria-label="DEENEX ESPORTS Loading Screen"
        >
          <div className="relative max-w-md w-full flex flex-col items-center gap-4">
            <div className="relative w-full rounded-2xl overflow-hidden border border-violet-500/40 shadow-[0_0_50px_rgba(139,92,246,0.28)] bg-[#090B13]">
              <img
                src={ASSETS.splashLoading}
                alt="Welcome to DEENEX ESPORTS"
                referrerPolicy="no-referrer"
                className="w-full h-auto max-h-[72vh] object-contain block mx-auto"
              />
            </div>

            <div className="w-full space-y-2.5">
              <div className="h-1.5 w-full bg-slate-900 rounded-full overflow-hidden border border-slate-800/80">
                <motion.div
                  initial={{ width: '15%' }}
                  animate={{ width: ready ? '100%' : '72%' }}
                  transition={{ duration: prefersReduced ? 0.15 : 0.9, ease: 'easeOut' }}
                  className="h-full bg-gradient-to-r from-blue-500 via-violet-500 to-fuchsia-500 rounded-full"
                />
              </div>

              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-medium text-slate-400">
                  {ready ? 'Arena ready' : 'Loading DEENEX Arena...'}
                </span>
                <button
                  type="button"
                  onClick={handleDismiss}
                  className="min-h-[38px] px-4 py-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  Enter Arena
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
