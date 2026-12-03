import React from 'react';
import {
  ArrowRight,
  BellRing,
  BookOpen,
  ClipboardCheck,
  KeyRound,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Trophy,
  UserCheck,
} from 'lucide-react';
import { SupportButton } from './SupportButton';

interface BeginnerGuidelinesViewProps {
  onGoToHome: () => void;
  onGoToRegister: () => void;
  onGoToProfile: () => void;
}

interface GuidelineSection {
  number: string;
  title: string;
  icon: React.ComponentType<{ className?: string }>;
  accentClass: string;
  points: string[];
}

const GUIDELINE_SECTIONS: GuidelineSection[] = [
  {
    number: '01',
    title: 'Account Registration',
    icon: UserCheck,
    accentClass: 'text-blue-400',
    points: [
      'Register using your correct Free Fire Player Name and UID.',
      'Make sure your UID is valid.',
      "Never submit someone else's account details.",
    ],
  },
  {
    number: '02',
    title: 'Tournament Registration',
    icon: ClipboardCheck,
    accentClass: 'text-violet-400',
    points: [
      'Select your preferred tournament.',
      'Check the entry requirements and prize details.',
      'Complete registration before the deadline.',
      'Wait for registration confirmation.',
    ],
  },
  {
    number: '03',
    title: 'Room ID & Password',
    icon: KeyRound,
    accentClass: 'text-sky-400',
    points: [
      'Room ID and Password will be shared before the match.',
      'Join the room at the announced time.',
      'Enter the correct Room ID and Password.',
      'Late entry may not be allowed.',
    ],
  },
  {
    number: '04',
    title: 'Match Rules',
    icon: ShieldAlert,
    accentClass: 'text-red-400',
    points: [
      'Follow all tournament rules.',
      'No hacking, cheating, scripts or unfair gameplay.',
      'No teaming with other players unless permitted.',
      'Respect all players and organizers.',
    ],
  },
  {
    number: '05',
    title: 'Match Results',
    icon: Scale,
    accentClass: 'text-emerald-400',
    points: [
      'Results will be verified by the tournament admin.',
      'Players may be asked to submit match screenshots.',
      'Admin decisions regarding verified results will be final.',
    ],
  },
  {
    number: '06',
    title: 'Rewards',
    icon: Trophy,
    accentClass: 'text-amber-400',
    points: [
      'Rewards will be given according to the tournament prize details.',
      'Winners must provide correct account information.',
      'Prize distribution may take some time after verification.',
    ],
  },
  {
    number: '07',
    title: 'Important Instructions',
    icon: BellRing,
    accentClass: 'text-blue-300',
    points: [
      'Keep notifications enabled.',
      'Check tournament announcements regularly.',
      'Contact the admin if you face any registration or match issue.',
      'Participation means you agree to the tournament rules.',
    ],
  },
];

export const BeginnerGuidelinesView: React.FC<BeginnerGuidelinesViewProps> = ({
  onGoToHome,
  onGoToRegister,
  onGoToProfile,
}) => {
  return (
    <div className="space-y-8">
      {/* Header Banner */}
      <section className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-blue-400">
            <BookOpen className="w-4 h-4 shrink-0" />
            <span>Official Player Handbook</span>
          </div>
          <h1 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-white text-balance">
            DEENEX ESPORTS – BEGINNER GUIDELINES
          </h1>
          <p className="text-sm sm:text-base text-slate-300">
            Welcome to DeeNex Esports! Follow these simple guidelines before joining any tournament.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onGoToHome}
            className="min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
          >
            Browse Tournaments
          </button>
          <button
            type="button"
            onClick={onGoToRegister}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 esports-glow-blue transition-all whitespace-nowrap cursor-pointer"
          >
            Join a Tournament
            <ArrowRight className="w-4 h-4" />
          </button>
          <SupportButton label="Help & Support" showExternalIcon />
        </div>
      </section>

      {/* 7 Numbered Guideline Sections */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {GUIDELINE_SECTIONS.map((section, idx) => {
          const Icon = section.icon;
          const isLastOdd = idx === GUIDELINE_SECTIONS.length - 1;
          return (
            <article
              key={section.number}
              className={`bg-[#0D101B] border border-slate-800/90 rounded-2xl p-5 sm:p-6 space-y-4 ${
                isLastOdd ? 'md:col-span-2' : ''
              }`}
            >
              <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-800/80">
                <div className="flex items-center gap-3">
                  <span className="font-mono text-xs font-bold text-slate-400 tabular-nums">
                    {section.number}.
                  </span>
                  <h2 className="font-display text-lg sm:text-xl font-bold text-white">
                    {section.title}
                  </h2>
                </div>
                <Icon className={`w-5 h-5 shrink-0 ${section.accentClass}`} />
              </div>

              <ul
                className={`text-sm text-slate-300 leading-relaxed ${
                  isLastOdd
                    ? 'grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-2.5'
                    : 'space-y-2.5'
                }`}
              >
                {section.points.map((point) => (
                  <li key={point} className="flex items-start gap-2.5">
                    <span
                      aria-hidden="true"
                      className="mt-2 w-1.5 h-1.5 rounded-full bg-blue-400/80 shrink-0"
                    />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </article>
          );
        })}
      </section>

      {/* Fair Play Pledge & Quick Links */}
      <section className="bg-[#0D101B] border border-blue-500/30 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
        <div className="flex items-start gap-3.5">
          <ShieldCheck className="w-6 h-6 text-blue-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-display text-lg font-bold text-white">
              Good luck, warriors!
            </p>
            <p className="text-xs sm:text-sm font-semibold text-blue-300">
              DEENEX ESPORTS – Play Fair. Win Big.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onGoToProfile}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
          >
            Notification Settings
          </button>
          <button
            type="button"
            onClick={onGoToRegister}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-white text-xs font-semibold transition-all whitespace-nowrap cursor-pointer"
          >
            Register Now
          </button>
          <SupportButton label="Contact Us" showExternalIcon />
        </div>
      </section>
    </div>
  );
};
