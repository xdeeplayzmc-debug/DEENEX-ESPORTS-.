import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ASSETS } from '../firebase';
import {
  isIntroVoiceSpeaking,
  playIntroVoiceFromGesture,
  stopIntroSoundOnSplashComplete,
  subscribeIntroAudioBlocked,
  subscribeIntroVoiceFinished,
  triggerIntroVoiceOnLoad,
} from '../utils/introVoice';

interface SplashScreenProps {
  ready: boolean;
}

const AMBIENT_PARTICLES = [
  { top: '14%', left: '46%', size: 3, opacity: 0.45, duration: 4.2 },
  { top: '23%', left: '16%', size: 2, opacity: 0.3, duration: 5.1 },
  { top: '26%', left: '50%', size: 2.5, opacity: 0.35, duration: 4.8 },
  { top: '34%', left: '12%', size: 3.5, opacity: 0.4, duration: 3.9 },
  { top: '39%', left: '84%', size: 2.5, opacity: 0.3, duration: 5.4 },
  { top: '57%', left: '8%', size: 5, opacity: 0.75, duration: 3.6 },
  { top: '65%', left: '86%', size: 3.5, opacity: 0.35, duration: 4.5 },
  { top: '76%', left: '24%', size: 2.5, opacity: 0.4, duration: 4.9 },
  { top: '79%', left: '28%', size: 2, opacity: 0.3, duration: 5.3 },
];

export const SplashScreen: React.FC<SplashScreenProps> = ({ ready }) => {
  const prefersReduced = useReducedMotion();
  const [minElapsed, setMinElapsed] = useState(false);
  const [voiceFinishedOrIdle, setVoiceFinishedOrIdle] = useState(true);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const unsubBlock = subscribeIntroAudioBlocked((blocked) => {
      setAudioBlocked(blocked);
    });
    const unsubFinish = subscribeIntroVoiceFinished(() => {
      setVoiceFinishedOrIdle(true);
    });
    triggerIntroVoiceOnLoad();
    return () => {
      unsubBlock();
      unsubFinish();
      stopIntroSoundOnSplashComplete();
    };
  }, []);

  useEffect(() => {
    if (dismissed) return;
    const t = setTimeout(() => setMinElapsed(true), prefersReduced ? 600 : 2700);
    return () => clearTimeout(t);
  }, [prefersReduced, dismissed]);

  useEffect(() => {
    if (dismissed || !ready || !minElapsed) return;
    if (isIntroVoiceSpeaking() && !voiceFinishedOrIdle) {
      const safetyTimeout = setTimeout(() => {
        stopIntroSoundOnSplashComplete();
        setDismissed(true);
      }, 2200);
      return () => clearTimeout(safetyTimeout);
    }
    const autoClose = setTimeout(() => {
      stopIntroSoundOnSplashComplete();
      setDismissed(true);
    }, prefersReduced ? 150 : 450);
    return () => clearTimeout(autoClose);
  }, [ready, minElapsed, voiceFinishedOrIdle, prefersReduced, dismissed]);

  const handleSplashTap = () => {
    if (isIntroVoiceSpeaking()) return;
    if (playIntroVoiceFromGesture()) {
      setVoiceFinishedOrIdle(false);
    }
  };

  const show = !dismissed;

  return (
    <AnimatePresence>
      {show && (
        <motion.div
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: prefersReduced ? 0.15 : 0.35 }}
          onClick={handleSplashTap}
          className="fixed inset-0 z-[100] bg-[#0A0B0E] flex flex-col items-center justify-between px-6 py-12 sm:py-16 overflow-hidden select-none"
          role="dialog"
          aria-label="DEENEX ESPORTS Loading Screen"
        >
          {/* Ambient drifting red ember particles */}
          <div className="pointer-events-none absolute inset-0" aria-hidden="true">
            {AMBIENT_PARTICLES.map((p, idx) => (
              <motion.span
                key={idx}
                initial={{ opacity: p.opacity * 0.6, y: 0 }}
                animate={
                  prefersReduced
                    ? { opacity: p.opacity }
                    : { opacity: [p.opacity * 0.4, p.opacity, p.opacity * 0.4], y: [0, -10, 0] }
                }
                transition={{
                  duration: p.duration,
                  repeat: Infinity,
                  ease: 'easeInOut',
                }}
                style={{
                  top: p.top,
                  left: p.left,
                  width: p.size,
                  height: p.size,
                }}
                className="absolute rounded-full bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.85)]"
              />
            ))}
          </div>

          {/* Top spacer for vertical balance */}
          <div className="h-6 sm:h-10 shrink-0" />

          {/* Center Target Frame + App Logo + Wordmark */}
          <div className="relative z-10 flex flex-col items-center justify-center my-auto">
            {/* Reticle Corner Brackets + Glowing Rounded Square */}
            <motion.div
              initial={prefersReduced ? false : { scale: 0.92, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.45, ease: 'easeOut' }}
              className="relative p-4"
            >
              {/* Soft crimson radial glow behind square */}
              <div
                aria-hidden="true"
                className="absolute inset-0 rounded-full bg-red-600/30 blur-2xl scale-110 pointer-events-none"
              />

              {/* 4 Corner Target Brackets */}
              <span
                aria-hidden="true"
                className="absolute top-0 left-0 w-4 h-4 border-t-2 border-l-2 border-red-600"
              />
              <span
                aria-hidden="true"
                className="absolute top-0 right-0 w-4 h-4 border-t-2 border-r-2 border-red-600"
              />
              <span
                aria-hidden="true"
                className="absolute bottom-0 left-0 w-4 h-4 border-b-2 border-l-2 border-red-600"
              />
              <span
                aria-hidden="true"
                className="absolute bottom-0 right-0 w-4 h-4 border-b-2 border-r-2 border-red-600"
              />

              {/* Glowing Rounded Square Container */}
              <div className="relative w-36 h-36 sm:w-44 sm:h-44 rounded-[26px] border border-red-600/75 bg-gradient-to-b from-[#2A090C] via-[#1B0709] to-[#120507] shadow-[0_0_40px_rgba(220,38,38,0.45),inset_0_0_24px_rgba(220,38,38,0.28)] flex items-center justify-center p-3">
                <img
                  src={ASSETS.brandLogo}
                  alt="DEENEX ESPORTS Logo"
                  referrerPolicy="no-referrer"
                  className="w-full h-full rounded-[18px] object-cover block shadow-[0_0_20px_rgba(0,0,0,0.65)]"
                />
              </div>
            </motion.div>

            {/* Brand Title */}
            <motion.div
              initial={prefersReduced ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.12 }}
              className="mt-7 flex flex-col items-center text-center"
            >
              <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-[0.26em] text-white drop-shadow-[0_0_16px_rgba(255,255,255,0.25)] uppercase pl-[0.26em]">
                DEENEX
              </h1>
              <div className="mt-2 flex items-center gap-3">
                <span className="w-7 h-[1.5px] bg-red-600/90" />
                <span className="text-[11px] sm:text-xs font-bold tracking-[0.38em] text-red-500 uppercase pl-[0.38em]">
                  ESPORTS
                </span>
                <span className="w-7 h-[1.5px] bg-red-600/90" />
              </div>
            </motion.div>
          </div>

          {/* Bottom Loading Line Section */}
          <div className="relative z-10 w-full max-w-sm flex flex-col items-center gap-3.5 pb-4 sm:pb-6">
            <p className="text-[11px] sm:text-xs font-semibold tracking-[0.32em] text-slate-300 uppercase pl-[0.32em]">
              READY TO DOMINATE
            </p>

            <div className="w-full h-[3px] rounded-full bg-red-950/60 overflow-hidden shadow-[0_0_12px_rgba(220,38,38,0.25)]">
              <motion.div
                initial={{ width: '4%' }}
                animate={{ width: ready ? '100%' : '82%' }}
                transition={{
                  duration: prefersReduced ? 0.35 : 2.3,
                  ease: [0.22, 1, 0.36, 1],
                }}
                className="h-full rounded-full bg-gradient-to-r from-red-700 via-red-500 to-rose-400 shadow-[0_0_16px_rgba(239,68,68,0.9)]"
              />
            </div>

            <p className="text-[10px] font-medium tracking-[0.3em] text-slate-500 uppercase pl-[0.3em]">
              COMPETE &nbsp;&bull;&nbsp; CONQUER &nbsp;&bull;&nbsp; WIN
            </p>

            {audioBlocked && (
              <p className="text-[10px] font-semibold tracking-[0.22em] text-red-400/90 uppercase animate-pulse">
                TAP SCREEN FOR SOUND
              </p>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
