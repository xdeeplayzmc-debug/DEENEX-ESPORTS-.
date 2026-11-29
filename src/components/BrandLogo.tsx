import React from 'react';

export const BrandLogo: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
      <svg
        width={compact ? 28 : 32}
        height={compact ? 28 : 32}
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <defs>
          <linearGradient id="dnxShieldGrad" x1="2" y1="2" x2="34" y2="34" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#3B82F6" />
            <stop offset="100%" stopColor="#8B5CF6" />
          </linearGradient>
        </defs>
        <path
          d="M18 2L32 8V18C32 26.2 26.1 32.3 18 34C9.9 32.3 4 26.2 4 18V8L18 2Z"
          fill="#0B1020"
          stroke="url(#dnxShieldGrad)"
          strokeWidth="2.2"
        />
        <path
          d="M12 12H18.5C22.2 12 24.5 14.3 24.5 18C24.5 21.7 22.2 24 18.5 24H12V12Z"
          stroke="url(#dnxShieldGrad)"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        <path
          d="M15.5 15.5V20.5H18.2C20 20.5 21 19.6 21 18C21 16.4 20 15.5 18.2 15.5H15.5Z"
          fill="#60A5FA"
        />
      </svg>
      <span className="font-display text-xl sm:text-2xl font-extrabold tracking-wider text-white">
        DEENEX <span className="bg-gradient-to-r from-blue-400 to-violet-400 bg-clip-text text-transparent">ESPORTS</span>
      </span>
    </span>
  );
};
