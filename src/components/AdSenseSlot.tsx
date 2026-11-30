import React, { useEffect, useRef } from 'react';

interface AdSenseSlotProps {
  className?: string;
}

declare global {
  interface Window {
    adsbygoogle?: unknown[];
  }
}

/**
 * Renders the exact Google AdSense Display Ad unit (ca-pub-6031530174090864 / slot 9148511405)
 * and triggers adsbygoogle.push({}) once per mount.
 */
export const AdSenseSlot: React.FC<AdSenseSlotProps> = ({ className = '' }) => {
  const insRef = useRef<HTMLModElement | null>(null);
  const pushedRef = useRef(false);

  useEffect(() => {
    if (pushedRef.current) return;
    pushedRef.current = true;
    try {
      window.adsbygoogle = window.adsbygoogle || [];
      window.adsbygoogle.push({});
    } catch {
      // Ignore AdSense script errors if blocked or offline
    }
  }, []);

  return (
    <div className={className}>
      {/* DeeNex Display Ad */}
      <ins
        ref={insRef}
        className="adsbygoogle"
        style={{ display: 'block' }}
        data-ad-client="ca-pub-6031530174090864"
        data-ad-slot="9148511405"
        data-ad-format="auto"
        data-full-width-responsive="true"
      />
    </div>
  );
};
