import React from 'react';
import { ASSETS } from '../firebase';
import { RankDivision, RankTier } from '../types';
import { COSMETIC_CATALOG, getTierDefinition } from '../utils/rankEngine';
import { BannerImage } from './BannerImage';

interface RankEmblemProps {
  tier: RankTier;
  division?: RankDivision;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  showDivisionBadge?: boolean;
  className?: string;
}

const SIZE_MAP: Record<NonNullable<RankEmblemProps['size']>, number> = {
  xs: 24,
  sm: 34,
  md: 48,
  lg: 72,
  xl: 108,
};

export const RankEmblem: React.FC<RankEmblemProps> = ({
  tier,
  division = '',
  size = 'md',
  showDivisionBadge = false,
  className = '',
}) => {
  const px = SIZE_MAP[size];
  const def = getTierDefinition(tier);
  const gradId = `dnx_grad_${tier}_${size}`;

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${className}`}
      style={{ width: px, height: px }}
      title={`${def.label}${division ? ` ${division}` : ''}`}
    >
      <svg
        viewBox="0 0 64 64"
        width={px}
        height={px}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradId} x1="8" y1="6" x2="56" y2="58" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={def.secondaryHex} />
            <stop offset="100%" stopColor={def.primaryHex} />
          </linearGradient>
        </defs>

        {/* Outer Heraldic Shield / Wing Frame */}
        {tier === 'DEENEX_LEGEND' ? (
          <>
            <path
              d="M6 22L16 14L23 20L32 8L41 20L48 14L58 22L50 48L32 58L14 48L6 22Z"
              fill="#141008"
              stroke={`url(#${gradId})`}
              strokeWidth="2.8"
              strokeLinejoin="round"
            />
            <path
              d="M15 25L24 31L32 16L40 31L49 25L44 45L32 52L20 45L15 25Z"
              fill={`url(#${gradId})`}
              fillOpacity="0.25"
              stroke="#FDE68A"
              strokeWidth="1.5"
            />
            <circle cx="32" cy="34" r="7" fill={`url(#${gradId})`} />
            <path d="M27 11L32 5L37 11L32 15L27 11Z" fill="#FDE68A" />
          </>
        ) : tier === 'CHALLENGER' ? (
          <>
            <path
              d="M8 18L20 12L32 6L44 12L56 18L50 44L32 58L14 44L8 18Z"
              fill="#0A1024"
              stroke={`url(#${gradId})`}
              strokeWidth="2.6"
            />
            <path
              d="M32 14L38 26L50 28L40 36L43 48L32 42L21 48L24 36L14 28L26 26L32 14Z"
              fill={`url(#${gradId})`}
              fillOpacity="0.88"
            />
          </>
        ) : tier === 'GRANDMASTER' || tier === 'MASTER' ? (
          <>
            <path
              d="M10 16L32 7L54 16L48 45L32 57L16 45L10 16Z"
              fill="#120B20"
              stroke={`url(#${gradId})`}
              strokeWidth="2.5"
            />
            <path
              d="M32 16L44 30L32 48L20 30L32 16Z"
              fill={`url(#${gradId})`}
              fillOpacity="0.85"
            />
            {tier === 'GRANDMASTER' && (
              <path
                d="M14 24L22 28M50 24L42 28M16 37L24 37M48 37L40 37"
                stroke="#F9A8D4"
                strokeWidth="2"
                strokeLinecap="round"
              />
            )}
          </>
        ) : tier === 'DIAMOND' || tier === 'PLATINUM' ? (
          <>
            <path
              d="M12 14H52L56 32L32 56L8 32L12 14Z"
              fill="#091322"
              stroke={`url(#${gradId})`}
              strokeWidth="2.4"
            />
            <polygon points="32,16 46,31 32,48 18,31" fill={`url(#${gradId})`} fillOpacity="0.82" />
            <polygon points="32,16 39,31 32,48 25,31" fill="#FFFFFF" fillOpacity="0.22" />
          </>
        ) : tier === 'GOLD' || tier === 'SILVER' ? (
          <>
            <path
              d="M13 13H51V34C51 44 32 55 32 55C32 55 13 44 13 34V13Z"
              fill="#0C111E"
              stroke={`url(#${gradId})`}
              strokeWidth="2.4"
            />
            <path
              d="M21 24L32 17L43 24V34L32 44L21 34V24Z"
              fill={`url(#${gradId})`}
              fillOpacity="0.78"
            />
          </>
        ) : (
          <>
            <path
              d="M15 15H49V33L32 52L15 33V15Z"
              fill="#0B0F1A"
              stroke={`url(#${gradId})`}
              strokeWidth="2.2"
            />
            <path
              d="M22 25L32 34L42 25M22 33L32 42L42 33"
              stroke={`url(#${gradId})`}
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </>
        )}
      </svg>

      {showDivisionBadge && division && (
        <span
          className="absolute -bottom-1 px-1.5 py-0.2 rounded bg-[#070910] border border-slate-700 font-mono text-[10px] font-bold leading-tight text-white shadow"
          style={{ borderColor: def.primaryHex }}
        >
          {division}
        </span>
      )}
    </div>
  );
};

interface RankedAvatarProps {
  photoURL?: string;
  alt: string;
  frameId?: string;
  sizeClass?: string;
}

export const RankedAvatar: React.FC<RankedAvatarProps> = ({
  photoURL,
  alt,
  frameId = 'frame_default',
  sizeClass = 'w-11 h-11',
}) => {
  const frame = COSMETIC_CATALOG.find((c) => c.id === frameId && c.kind === 'frame');
  const ring = frame?.ringClass || 'ring-2 ring-slate-700/80';
  return (
    <div className={`${sizeClass} rounded-xl overflow-hidden shrink-0 ${ring}`}>
      <BannerImage
        src={photoURL || ASSETS.defaultAvatar}
        alt={alt}
        className="w-full h-full object-cover"
      />
    </div>
  );
};

interface RankNameplateProps {
  name: string;
  subText?: string;
  nameplateId?: string;
  tier?: RankTier;
}

export const RankNameplate: React.FC<RankNameplateProps> = ({
  name,
  subText,
  nameplateId = 'plate_standard',
}) => {
  const plate = COSMETIC_CATALOG.find((c) => c.id === nameplateId && c.kind === 'nameplate');
  const plateStyle = plate?.nameplateClass || 'bg-[#090D18] border-slate-700/80 text-white';
  return (
    <div className={`inline-flex flex-col px-2.5 py-1 rounded-lg border min-w-0 max-w-full ${plateStyle}`}>
      <span className="text-xs sm:text-sm font-bold truncate leading-tight">{name}</span>
      {subText && (
        <span className="text-[10px] font-mono opacity-80 truncate leading-tight">{subText}</span>
      )}
    </div>
  );
};
