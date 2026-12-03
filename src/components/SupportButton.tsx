import React from 'react';
import { ExternalLink, Headphones } from 'lucide-react';
import { SupportButtonLabel, getSupportAnchorProps } from '../utils/supportLink';

interface SupportButtonProps {
  label?: SupportButtonLabel;
  variant?: 'default' | 'compact' | 'primary' | 'link';
  className?: string;
  showExternalIcon?: boolean;
}

export const SupportButton: React.FC<SupportButtonProps> = ({
  label = 'Support',
  variant = 'default',
  className = '',
  showExternalIcon = false,
}) => {
  const anchorProps = getSupportAnchorProps(label);

  if (variant === 'link') {
    return (
      <a
        {...anchorProps}
        className={`inline-flex items-center gap-1.5 hover:text-slate-200 transition-colors cursor-pointer whitespace-nowrap ${className}`}
      >
        <Headphones className="w-3.5 h-3.5 text-blue-400 shrink-0" />
        <span>{label}</span>
      </a>
    );
  }

  if (variant === 'compact') {
    return (
      <a
        {...anchorProps}
        className={`min-h-[40px] px-3 py-1.5 rounded-xl bg-[#0D101B] hover:bg-[#13182A] border border-slate-800 hover:border-blue-500/45 text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${className}`}
      >
        <Headphones className="w-3.5 h-3.5 text-blue-400 shrink-0" />
        <span>{label}</span>
      </a>
    );
  }

  if (variant === 'primary') {
    return (
      <a
        {...anchorProps}
        className={`min-h-[44px] px-4 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-all cursor-pointer ${className}`}
      >
        <Headphones className="w-4 h-4 shrink-0" />
        <span>{label}</span>
        {showExternalIcon && <ExternalLink className="w-3.5 h-3.5 opacity-85 shrink-0" />}
      </a>
    );
  }

  return (
    <a
      {...anchorProps}
      className={`min-h-[44px] px-4 py-2 rounded-xl bg-[#0D101B] hover:bg-[#13182A] border border-slate-800 hover:border-blue-500/45 text-slate-100 text-xs font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${className}`}
    >
      <Headphones className="w-4 h-4 text-blue-400 shrink-0" />
      <span>{label}</span>
      {showExternalIcon && <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0" />}
    </a>
  );
};
