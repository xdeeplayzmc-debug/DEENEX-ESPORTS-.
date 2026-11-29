import React, { useState } from 'react';
import { Shield } from 'lucide-react';

interface BannerImageProps {
  src: string;
  alt: string;
  className?: string;
}

export const BannerImage: React.FC<BannerImageProps> = ({ src, alt, className = '' }) => {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#0D1326] via-[#121024] to-[#080A12] text-slate-400 p-4 ${className}`}
        role="img"
        aria-label={alt}
      >
        <Shield className="w-8 h-8 text-blue-400/70 mb-1.5" />
        <span className="text-xs font-medium text-slate-400 text-center line-clamp-1">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};
