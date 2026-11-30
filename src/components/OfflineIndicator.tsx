import React, { useCallback, useEffect, useState } from 'react';
import { RotateCw, WifiOff } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';

export const OfflineIndicator: React.FC = () => {
  const prefersReduced = useReducedMotion();
  const [isOffline, setIsOffline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false,
  );
  const [checking, setChecking] = useState(false);

  const checkConnectivityAndUpdate = useCallback(async (isManualRetry = false) => {
    const startMs = Date.now();
    if (isManualRetry) setChecking(true);

    try {
      const onlineNow = typeof navigator !== 'undefined' ? navigator.onLine : true;
      if (onlineNow) {
        setIsOffline(false);
        return;
      }

      if (isManualRetry) {
        try {
          const controller = new AbortController();
          const timer = window.setTimeout(() => controller.abort(), 2500);
          const res = await fetch(`/?_netcheck=${Date.now()}`, {
            method: 'HEAD',
            cache: 'no-store',
            signal: controller.signal,
          });
          window.clearTimeout(timer);
          if (res.ok || navigator.onLine) {
            setIsOffline(false);
            return;
          }
        } catch {
          if (typeof navigator !== 'undefined' && navigator.onLine) {
            setIsOffline(false);
            return;
          }
        }
      }

      setIsOffline(true);
    } finally {
      if (isManualRetry) {
        const elapsed = Date.now() - startMs;
        if (elapsed < 300) {
          await new Promise((resolve) => window.setTimeout(resolve, 300 - elapsed));
        }
        setChecking(false);
      }
    }
  }, []);

  useEffect(() => {
    const handleOffline = () => {
      setIsOffline(true);
    };

    const handleOnline = () => {
      setIsOffline(false);
    };

    const syncFromNavigator = () => {
      if (typeof navigator === 'undefined') return;
      setIsOffline(!navigator.onLine);
    };

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    window.addEventListener('focus', syncFromNavigator);
    document.addEventListener('visibilitychange', syncFromNavigator);

    // Sync initial state cleanly
    syncFromNavigator();

    // While offline dialog is open, watch navigator.onLine so turning data back on closes it immediately
    const poll = window.setInterval(() => {
      if (typeof navigator !== 'undefined' && navigator.onLine) {
        setIsOffline(false);
      }
    }, 1000);

    return () => {
      window.clearInterval(poll);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('focus', syncFromNavigator);
      document.removeEventListener('visibilitychange', syncFromNavigator);
    };
  }, []);

  return (
    <AnimatePresence>
      {isOffline && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: prefersReduced ? 0.1 : 0.2 }}
          className="fixed inset-0 z-[120] flex items-center justify-center p-5 bg-black/80 backdrop-blur-sm"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="network-dialog-title"
          aria-describedby="network-dialog-desc"
        >
          <motion.div
            initial={prefersReduced ? false : { scale: 0.94, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={prefersReduced ? undefined : { scale: 0.95, opacity: 0 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            className="w-full max-w-[340px] rounded-[24px] bg-[#161618] border border-white/10 px-6 pt-7 pb-6 text-center shadow-[0_24px_60px_rgba(0,0,0,0.85)]"
          >
            {/* Red Circular Wifi-Off Badge */}
            <div className="w-16 h-16 rounded-full bg-[#3A1113] border border-[#7F1D1D] flex items-center justify-center mx-auto">
              <WifiOff className="w-8 h-8 text-[#E11D1D]" strokeWidth={2.4} />
            </div>

            {/* Title */}
            <h2
              id="network-dialog-title"
              className="mt-5 text-[21px] font-bold tracking-tight text-white"
            >
              No Internet Connection
            </h2>

            {/* Description */}
            <p
              id="network-dialog-desc"
              className="mt-2.5 text-[13.5px] leading-relaxed text-[#9CA3AF]"
            >
              Please check your network settings and turn on Wi-Fi or Mobile Data to continue.
            </p>

            {/* Full-Width Bold Red Retry Button */}
            <button
              type="button"
              disabled={checking}
              onClick={() => void checkConnectivityAndUpdate(true)}
              className="mt-6 w-full min-h-[48px] rounded-xl bg-[#CC0A0A] hover:bg-[#DF1111] active:bg-[#B00808] disabled:opacity-75 text-white font-bold text-sm tracking-wider uppercase flex items-center justify-center gap-2 transition-colors shadow-[0_6px_20px_rgba(204,10,10,0.35)] cursor-pointer"
            >
              <RotateCw
                className={`w-4 h-4 ${checking ? 'animate-spin' : ''}`}
                strokeWidth={2.5}
              />
              <span>{checking ? 'Checking...' : 'RETRY'}</span>
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
