import React from 'react';
import { ASSETS } from '../firebase';

export const BrandLogo: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
      <img
        src={ASSETS.brandLogo}
        alt="DEENEX ESPORTS Logo"
        className={`${
          compact ? 'w-8 h-8' : 'w-10 h-10'
        } rounded-lg object-cover border border-blue-400/40 shadow-[0_0_12px_rgba(59,130,246,0.35)] shrink-0`}
      />
      <span className="font-display text-xl sm:text-2xl font-extrabold tracking-wider text-white">
        DEENEX <span className="bg-gradient-to-r from-blue-400 to-violet-400 bg-clip-text text-transparent">ESPORTS</span>
      </span>
    </span>
  );
};
