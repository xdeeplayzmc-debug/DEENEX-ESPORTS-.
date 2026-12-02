import React from 'react';
import { ArrowRight, Sparkles, X } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useArena } from '../context/ArenaContext';
import { formatRankName, getTierDefinition } from '../utils/rankEngine';
import { RankEmblem } from './RankEmblem';

export const RankUpOverlay: React.FC = () => {
  const { activeRankUpModal, dismissRankUpModal } = useArena();
  const prefersReduced = useReducedMotion();

  if (!activeRankUpModal) return null;

  const newDef = getTierDefinition(activeRankUpModal.newTier);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Competitive Rank Promotion"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
    >
      <motion.div
        initial={prefersReduced ? false : { opacity: 0, scale: 0.9, y: 14 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: prefersReduced ? 0 : 0.28, ease: [0.16, 1, 0.3, 1] }}
        className="relative w-full max-w-md rounded-2xl bg-[#0B0F1C] border border-blue-500/45 p-6 text-center space-y-5 shadow-2xl"
        style={{ boxShadow: `0 0 42px ${newDef.primaryHex}33` }}
      >
        <button
          type="button"
          onClick={dismissRankUpModal}
          className="absolute top-3 right-3 min-h-[40px] min-w-[40px] rounded-xl text-slate-400 hover:text-white hover:bg-slate-800/60 flex items-center justify-center cursor-pointer"
          aria-label="Close rank promotion dialog"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wider text-amber-300 uppercase">
          <Sparkles className="w-4 h-4" />
          <span>Verified Rank Promotion</span>
        </div>

        <div className="flex items-center justify-center gap-4 py-2">
          <div className="opacity-70 scale-90">
            <RankEmblem
              tier={activeRankUpModal.previousTier}
              division={activeRankUpModal.previousDivision}
              size="md"
              showDivisionBadge
            />
          </div>
          <ArrowRight className="w-5 h-5 text-blue-400 shrink-0" />
          <motion.div
            initial={prefersReduced ? false : { scale: 0.7, rotate: -8 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ duration: prefersReduced ? 0 : 0.38, type: 'spring', stiffness: 240 }}
          >
            <RankEmblem
              tier={activeRankUpModal.newTier}
              division={activeRankUpModal.newDivision}
              size="xl"
              showDivisionBadge
            />
          </motion.div>
        </div>

        <div className="space-y-1">
          <h2 className="font-display text-3xl font-extrabold tracking-wide text-white">
            {formatRankName(activeRankUpModal.newTier, activeRankUpModal.newDivision)}
          </h2>
          <p className="font-mono text-sm font-bold text-blue-300 tabular-nums">
            {activeRankUpModal.newDr.toLocaleString()} DR
            {activeRankUpModal.drDelta > 0 && (
              <span className="text-emerald-400 ml-2">+{activeRankUpModal.drDelta} DR</span>
            )}
          </p>
          <p className="text-xs text-slate-400 pt-1">{activeRankUpModal.reason}</p>
        </div>

        {activeRankUpModal.newlyUnlockedCosmetics.length > 0 && (
          <div className="rounded-xl bg-[#070910] border border-violet-500/35 p-3.5 text-left space-y-1.5">
            <p className="text-[11px] font-semibold text-violet-300 uppercase tracking-wide">
              Cosmetic Rewards Unlocked (Visual Only)
            </p>
            <p className="text-xs text-slate-200 leading-relaxed">
              {activeRankUpModal.newlyUnlockedCosmetics.join(' · ')}
            </p>
          </div>
        )}

        <button
          type="button"
          onClick={dismissRankUpModal}
          className="w-full min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-white text-sm font-semibold cursor-pointer"
        >
          Continue to Arena
        </button>
      </motion.div>
    </div>
  );
};
