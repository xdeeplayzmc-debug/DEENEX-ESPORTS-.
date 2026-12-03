import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  Clock,
  Coins,
  Gift,
  History,
  Loader2,
  ShieldCheck,
  Sparkles,
  Swords,
  Timer,
  Trophy,
  UserCheck,
  Users,
  Wallet,
} from 'lucide-react';
import { useArena } from '../context/ArenaContext';
import { MissionConditionType, MissionFrequency } from '../types';
import {
  CONDITION_LABELS,
  EvaluatedMissionStatus,
  MISSION_TIMEZONE_LABEL,
  formatResetCountdown,
  getMsUntilNextReset,
} from '../utils/missionEngine';

interface MissionsViewProps {
  onBackToProfile?: () => void;
  onGoToWallet?: () => void;
  onGoToReferrals?: () => void;
  onGoToHome?: () => void;
}

function getConditionIcon(type: MissionConditionType) {
  switch (type) {
    case 'complete_profile':
      return UserCheck;
    case 'join_tournament':
      return Swords;
    case 'complete_verified_tournament':
      return ShieldCheck;
    case 'win_verified_match':
      return Trophy;
    case 'refer_new_player':
    default:
      return Users;
  }
}

function formatClaimDate(ts: unknown): string {
  let ms = 0;
  if (typeof ts === 'number' && Number.isFinite(ts)) ms = ts;
  else if (ts && typeof ts === 'object') {
    const obj = ts as { toMillis?: () => number; seconds?: number };
    if (typeof obj.toMillis === 'function') {
      try {
        ms = obj.toMillis();
      } catch {
        ms = 0;
      }
    } else if (typeof obj.seconds === 'number') {
      ms = obj.seconds * 1000;
    }
  }
  if (!ms) return 'Just now';
  try {
    return new Intl.DateTimeFormat('en-IN', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toLocaleDateString();
  }
}

export const MissionsView: React.FC<MissionsViewProps> = ({
  onBackToProfile,
  onGoToWallet,
  onGoToReferrals,
  onGoToHome,
}) => {
  const {
    user,
    walletBalance,
    evaluatedMissions,
    myMissionClaims,
    playerXp,
    playerLevelInfo,
    claimMissionReward,
    signInWithGoogle,
    authBusy,
  } = useArena();

  const [filterFreq, setFilterFreq] = useState<'all' | MissionFrequency>('all');
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const dailyResetText = useMemo(
    () => formatResetCountdown(getMsUntilNextReset('daily', nowMs)),
    [nowMs],
  );
  const weeklyResetText = useMemo(
    () => formatResetCountdown(getMsUntilNextReset('weekly', nowMs)),
    [nowMs],
  );

  const dailyMissions = useMemo(
    () => evaluatedMissions.filter((m) => m.mission.frequency === 'daily'),
    [evaluatedMissions],
  );
  const weeklyMissions = useMemo(
    () => evaluatedMissions.filter((m) => m.mission.frequency === 'weekly'),
    [evaluatedMissions],
  );

  const claimableCount = useMemo(
    () => evaluatedMissions.filter((m) => m.isCompleted && !m.isClaimed).length,
    [evaluatedMissions],
  );

  const handleClaim = async (missionId: string) => {
    setClaimingId(missionId);
    try {
      await claimMissionReward(missionId);
    } finally {
      setClaimingId((prev) => (prev === missionId ? null : prev));
    }
  };

  if (!user) {
    return (
      <div className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-8 text-center space-y-4 max-w-lg mx-auto">
        <Trophy className="w-10 h-10 text-amber-400 mx-auto" />
        <h1 className="font-display text-3xl font-bold text-white">Daily &amp; Weekly Missions</h1>
        <p className="text-sm text-slate-400">
          Sign in with Google to track verified Daily Missions &amp; Weekly Challenges and claim DNex Coins, XP, and cosmetic badges.
        </p>
        <button
          type="button"
          onClick={() => void signInWithGoogle()}
          disabled={authBusy}
          className="min-h-[44px] px-6 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 text-white text-sm font-semibold esports-glow-blue cursor-pointer"
        >
          {authBusy ? 'Connecting...' : 'Sign In With Google'}
        </button>
      </div>
    );
  }

  const renderMissionCard = (item: EvaluatedMissionStatus) => {
    const { mission, currentCount, targetCount, isCompleted, isClaimed, progressPct } = item;
    const Icon = getConditionIcon(mission.conditionType);
    const isBusy = claimingId === mission.id;

    return (
      <div
        key={mission.id}
        className={`rounded-2xl p-4 sm:p-5 border transition-colors ${
          isClaimed
            ? 'bg-[#0A0E18] border-emerald-500/30'
            : isCompleted
              ? 'bg-gradient-to-br from-[#10162E] via-[#0D101B] to-[#170F2B] border-violet-500/45 shadow-[0_0_24px_rgba(139,92,246,0.12)]'
              : 'bg-[#0D101B] border-slate-800/90'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0 flex-1">
            <div
              className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 border ${
                isClaimed
                  ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                  : isCompleted
                    ? 'bg-violet-500/20 border-violet-400/50 text-violet-200'
                    : 'bg-[#070910] border-slate-800 text-blue-400'
              }`}
            >
              <Icon className="w-5 h-5" />
            </div>

            <div className="space-y-1.5 min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider ${
                    mission.frequency === 'daily'
                      ? 'bg-blue-500/15 text-blue-300 border border-blue-500/30'
                      : 'bg-violet-500/15 text-violet-300 border border-violet-500/30'
                  }`}
                >
                  {mission.frequency}
                </span>
                <span className="text-[11px] text-slate-400">
                  {CONDITION_LABELS[mission.conditionType]}
                </span>
              </div>

              <h3 className="text-base font-bold text-white">{mission.title}</h3>
              <p className="text-xs text-slate-400 leading-relaxed">{mission.description}</p>

              {/* Progress Bar */}
              <div className="pt-1 space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-400">Progress</span>
                  <span className="font-mono font-semibold text-white tabular-nums">
                    {currentCount} / {targetCount} ({progressPct}%)
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[#070910] border border-slate-800/80 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      isClaimed
                        ? 'bg-emerald-500'
                        : isCompleted
                          ? 'bg-gradient-to-r from-blue-500 to-violet-500'
                          : 'bg-blue-600/80'
                    }`}
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>

              {/* Rewards Preview */}
              <div className="flex flex-wrap items-center gap-2 pt-1.5">
                {mission.rewardCoins > 0 && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/10 border border-amber-500/30 text-[11px] font-mono font-semibold text-amber-300 tabular-nums">
                    <Coins className="w-3.5 h-3.5" />
                    +{mission.rewardCoins} DNex
                  </span>
                )}
                {mission.rewardXp > 0 && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-500/10 border border-blue-500/30 text-[11px] font-mono font-semibold text-blue-300 tabular-nums">
                    <Sparkles className="w-3.5 h-3.5" />
                    +{mission.rewardXp} XP
                  </span>
                )}
                {mission.rewardCosmeticLabel && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-violet-500/15 border border-violet-500/35 text-[11px] font-semibold text-violet-200">
                    <Award className="w-3.5 h-3.5 text-amber-300" />
                    {mission.rewardCosmeticLabel}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Action State */}
          <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
            {isClaimed ? (
              <div className="min-h-[42px] px-4 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap">
                <CheckCircle2 className="w-4 h-4" />
                Claimed
              </div>
            ) : isCompleted ? (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handleClaim(mission.id)}
                className="min-h-[44px] px-5 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 hover:brightness-110 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 esports-glow-blue cursor-pointer whitespace-nowrap disabled:opacity-60"
              >
                {isBusy ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Gift className="w-4 h-4" />
                )}
                {isBusy ? 'Claiming...' : 'Claim Reward'}
              </button>
            ) : (
              <div className="flex flex-col sm:items-end gap-1.5">
                <span className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-slate-800/80 border border-slate-700/80 text-slate-300 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap">
                  <Clock className="w-3.5 h-3.5 text-slate-400" />
                  In Progress
                </span>
                {mission.conditionType === 'refer_new_player' && onGoToReferrals && (
                  <button
                    type="button"
                    onClick={onGoToReferrals}
                    className="text-[11px] font-semibold text-blue-300 hover:text-blue-200 cursor-pointer"
                  >
                    Open Referral Center →
                  </button>
                )}
                {mission.conditionType === 'join_tournament' && onGoToHome && (
                  <button
                    type="button"
                    onClick={onGoToHome}
                    className="text-[11px] font-semibold text-blue-300 hover:text-blue-200 cursor-pointer"
                  >
                    Browse Matches →
                  </button>
                )}
                {mission.conditionType === 'complete_profile' && onBackToProfile && (
                  <button
                    type="button"
                    onClick={onBackToProfile}
                    className="text-[11px] font-semibold text-blue-300 hover:text-blue-200 cursor-pointer"
                  >
                    Update IGN &amp; UID →
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {onBackToProfile && (
            <button
              type="button"
              onClick={onBackToProfile}
              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#0D101B] hover:bg-slate-800 border border-slate-800 text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              Profile
            </button>
          )}
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-wide text-white">
              Missions &amp; Rewards
            </h1>
            <p className="text-xs text-slate-400">
              Verified daily &amp; weekly objectives synced to {MISSION_TIMEZONE_LABEL}.
            </p>
          </div>
        </div>

        {onGoToWallet && (
          <button
            type="button"
            onClick={onGoToWallet}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0D101B] hover:bg-slate-800 border border-amber-500/35 text-xs font-semibold text-white inline-flex items-center gap-2 cursor-pointer"
          >
            <Wallet className="w-4 h-4 text-amber-300" />
            <span className="font-mono tabular-nums">{walletBalance.toLocaleString()} DNex</span>
          </button>
        )}
      </div>

      {/* Player XP Level + Countdown Summary */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-6 bg-gradient-to-br from-[#0F1429] via-[#0D101B] to-[#170F27] border border-violet-500/35 rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-xs text-violet-300 font-semibold">Esports Pass Progression</p>
              <h2 className="font-display text-2xl font-extrabold text-white mt-0.5">
                Level {playerLevelInfo.level}
              </h2>
            </div>
            <div className="text-right">
              <p className="text-xs text-slate-400">Total Player XP</p>
              <p className="font-mono text-lg font-bold text-blue-300 tabular-nums">
                {playerXp.toLocaleString()} XP
              </p>
            </div>
          </div>
          <div className="space-y-1">
            <div className="flex justify-between text-[11px] text-slate-400 font-mono tabular-nums">
              <span>Current Level Progress</span>
              <span>
                {playerLevelInfo.currentLevelXp} / {playerLevelInfo.nextLevelXp} XP
              </span>
            </div>
            <div className="h-2.5 rounded-full bg-[#070910] border border-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-blue-500 via-violet-500 to-fuchsia-500 transition-all duration-300"
                style={{ width: `${playerLevelInfo.progressPct}%` }}
              />
            </div>
          </div>
        </div>

        <div className="lg:col-span-3 bg-[#0D101B] border border-blue-500/30 rounded-2xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-blue-300">Daily Reset</span>
            <Timer className="w-4 h-4 text-blue-400" />
          </div>
          <p className="font-mono text-xl sm:text-2xl font-bold text-white tabular-nums mt-2">
            {dailyResetText}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">Resets 00:00 {MISSION_TIMEZONE_LABEL}</p>
        </div>

        <div className="lg:col-span-3 bg-[#0D101B] border border-violet-500/30 rounded-2xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-violet-300">Weekly Reset</span>
            <Timer className="w-4 h-4 text-violet-400" />
          </div>
          <p className="font-mono text-xl sm:text-2xl font-bold text-white tabular-nums mt-2">
            {weeklyResetText}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">Resets Monday 00:00 IST</p>
        </div>
      </section>

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-[#0D101B] border border-slate-800/90 rounded-xl">
          {(
            [
              { key: 'all', label: `All (${evaluatedMissions.length})` },
              { key: 'daily', label: `Daily (${dailyMissions.length})` },
              { key: 'weekly', label: `Weekly (${weeklyMissions.length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilterFreq(tab.key)}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                filterFreq === tab.key
                  ? 'bg-gradient-to-r from-blue-600 to-violet-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {claimableCount > 0 && (
          <span className="px-3 py-1.5 rounded-xl bg-violet-500/15 border border-violet-500/40 text-xs font-semibold text-violet-200">
            {claimableCount} Ready to Claim
          </span>
        )}
      </div>

      {/* Daily Missions Section */}
      {(filterFreq === 'all' || filterFreq === 'daily') && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-bold text-white">Daily Missions</h2>
            <span className="text-xs font-mono text-blue-300 tabular-nums">
              {dailyMissions.filter((m) => m.isClaimed).length}/{dailyMissions.length} Claimed Today
            </span>
          </div>
          {dailyMissions.length === 0 ? (
            <div className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-6 text-center text-xs text-slate-400">
              No active daily missions right now.
            </div>
          ) : (
            <div className="space-y-3">{dailyMissions.map(renderMissionCard)}</div>
          )}
        </section>
      )}

      {/* Weekly Challenges Section */}
      {(filterFreq === 'all' || filterFreq === 'weekly') && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-bold text-white">Weekly Challenges</h2>
            <span className="text-xs font-mono text-violet-300 tabular-nums">
              {weeklyMissions.filter((m) => m.isClaimed).length}/{weeklyMissions.length} Claimed This Week
            </span>
          </div>
          {weeklyMissions.length === 0 ? (
            <div className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-6 text-center text-xs text-slate-400">
              No active weekly challenges right now.
            </div>
          ) : (
            <div className="space-y-3">{weeklyMissions.map(renderMissionCard)}</div>
          )}
        </section>
      )}

      {/* Mission Claim History */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <History className="w-5 h-5 text-blue-400" />
            <h2 className="font-display text-xl font-bold text-white">Mission Claim History</h2>
          </div>
          <span className="text-xs font-mono text-slate-400 tabular-nums">
            {myMissionClaims.length} Claims
          </span>
        </div>

        {myMissionClaims.length === 0 ? (
          <div className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-6 text-center text-xs text-slate-400">
            No mission rewards claimed yet. Complete a mission above to receive DNex Coins &amp; XP.
          </div>
        ) : (
          <div className="bg-[#0D101B] border border-slate-800/90 rounded-2xl divide-y divide-slate-800/80 overflow-hidden">
            {myMissionClaims.slice(0, 30).map((c) => (
              <div
                key={c.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-white">{c.missionTitle}</span>
                    <span className="px-2 py-0.5 rounded-md bg-slate-800 text-[10px] font-mono uppercase text-slate-300">
                      {c.frequency} · {c.periodKey}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Claimed {formatClaimDate(c.createdAt)}
                    {c.rewardCosmeticLabel ? ` · Unlocked: ${c.rewardCosmeticLabel}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {c.rewardCoins > 0 && (
                    <span className="font-mono text-xs font-bold text-amber-300 tabular-nums">
                      +{c.rewardCoins} DNex
                    </span>
                  )}
                  {c.rewardXp > 0 && (
                    <span className="font-mono text-xs font-semibold text-blue-300 tabular-nums">
                      +{c.rewardXp} XP
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
