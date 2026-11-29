import React, { useCallback, useEffect, useRef, useState } from 'react';
import { RotateCw, WifiOff } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';

type NetworkState = 'online' | 'slow' | 'offline';

interface NetworkInformationLike extends EventTarget {
  effectiveType?: 'slow-2g' | '2g' | '3g' | '4g';
  downlink?: number;
  rtt?: number;
  saveData?: boolean;
}

const SLOW_RTT_THRESHOLD_MS = 2800;
const PROBE_TIMEOUT_MS = 4000;
const HEALTH_POLL_INTERVAL_MS = 5000;

function getNavigatorConnection(): NetworkInformationLike | null {
  if (typeof navigator === 'undefined') return null;
  const nav = navigator as Navigator & {
    connection?: NetworkInformationLike;
    mozConnection?: NetworkInformationLike;
    webkitConnection?: NetworkInformationLike;
  };
  return nav.connection || nav.mozConnection || nav.webkitConnection || null;
}

function isBrowserConnectionHintSlow(): boolean {
  const conn = getNavigatorConnection();
  if (!conn) return false;
  if (conn.effectiveType === 'slow-2g' || conn.effectiveType === '2g') return true;
  if (typeof conn.rtt === 'number' && conn.rtt >= 2000) return true;
  if (typeof conn.downlink === 'number' && conn.downlink > 0 && conn.downlink < 0.25) return true;
  return false;
}

export const OfflineIndicator: React.FC = () => {
  const prefersReduced = useReducedMotion();
  const [networkState, setNetworkState] = useState<NetworkState>(() =>
    typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'online',
  );
  const [checking, setChecking] = useState(false);
  const slowStreakRef = useRef(0);
  const probingRef = useRef(false);

  const probeNetwork = useCallback(async (isManualRetry = false) => {
    if (probingRef.current && !isManualRetry) return;
    probingRef.current = true;
    const minSpinStart = Date.now();
    if (isManualRetry) setChecking(true);

    try {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        slowStreakRef.current = 0;
        setNetworkState('offline');
        return;
      }

      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);
      const startMs = performance.now();

      try {
        const res = await fetch(`/api/health?_t=${Date.now()}`, {
          method: 'GET',
          cache: 'no-store',
          signal: controller.signal,
        });
        window.clearTimeout(timeoutId);
        const elapsedMs = performance.now() - startMs;

        const contentType = res.headers.get('content-type') || '';
        if (!res.ok || !contentType.includes('application/json')) {
          slowStreakRef.current = 0;
          setNetworkState('offline');
          return;
        }

        const connectionSlow = isBrowserConnectionHintSlow();
        if (elapsedMs >= SLOW_RTT_THRESHOLD_MS || (connectionSlow && elapsedMs >= 1200)) {
          slowStreakRef.current += 1;
          if (isManualRetry || elapsedMs >= 3200 || slowStreakRef.current >= 2 || connectionSlow) {
            setNetworkState('slow');
          }
        } else {
          slowStreakRef.current = 0;
          setNetworkState('online');
        }
      } catch {
        window.clearTimeout(timeoutId);
        if (typeof navigator !== 'undefined' && navigator.onLine) {
          // Timeout or aborted slow request while browser still reports online
          setNetworkState('slow');
        } else {
          setNetworkState('offline');
        }
      }
    } finally {
      if (isManualRetry) {
        const elapsed = Date.now() - minSpinStart;
        if (elapsed < 400) {
          await new Promise((resolve) => window.setTimeout(resolve, 400 - elapsed));
        }
        setChecking(false);
      }
      probingRef.current = false;
    }
  }, []);

  useEffect(() => {
    const handleOffline = () => {
      slowStreakRef.current = 0;
      setNetworkState('offline');
    };

    const handleOnline = () => {
      void probeNetwork(false);
    };

    const handleConnectionChange = () => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setNetworkState('offline');
        return;
      }
      if (isBrowserConnectionHintSlow()) {
        void probeNetwork(false);
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void probeNetwork(false);
      }
    };

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    window.addEventListener('focus', handleOnline);
    document.addEventListener('visibilitychange', handleVisibility);

    const conn = getNavigatorConnection();
    conn?.addEventListener?.('change', handleConnectionChange);

    // Run immediate check on mount + fast background check
    void probeNetwork(false);
    const interval = window.setInterval(() => {
      void probeNetwork(false);
    }, HEALTH_POLL_INTERVAL_MS);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('focus', handleOnline);
      document.removeEventListener('visibilitychange', handleVisibility);
      conn?.removeEventListener?.('change', handleConnectionChange);
    };
  }, [probeNetwork]);

  const showDialog = networkState === 'offline' || networkState === 'slow';
  const isSlow = networkState === 'slow';

  return (
    <AnimatePresence>
      {showDialog && (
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
              {isSlow ? 'Slow Internet Connection' : 'No Internet Connection'}
            </h2>

            {/* Description */}
            <p
              id="network-dialog-desc"
              className="mt-2.5 text-[13.5px] leading-relaxed text-[#9CA3AF]"
            >
              {isSlow
                ? 'Your internet connection is very slow or unstable. Please check your Wi-Fi or Mobile Data to continue.'
                : 'Please check your network settings and turn on Wi-Fi or Mobile Data to continue.'}
            </p>

            {/* Full-Width Bold Red Retry Button */}
            <button
              type="button"
              disabled={checking}
              onClick={() => void probeNetwork(true)}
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
