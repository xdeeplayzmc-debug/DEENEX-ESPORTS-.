import React, { useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Crown,
  Flame,
  History,
  Lock,
  Palette,
  Search,
  ShieldCheck,
  Sparkles,
  Swords,
  TrendingUp,
  Trophy,
} from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useArena } from '../context/ArenaContext';
import { LeaderboardPeriod, RankTier } from '../types';
import {
  COSMETIC_CATALOG,
  RANK_TIERS,
  buildInitialRankProfile,
  formatRankName,
  getDivisionProgress,
  getTierDefinition,
  sortLeaderboardProfiles,
} from '../utils/rankEngine';
import { RankEmblem, RankNameplate, RankedAvatar } from './RankEmblem';

type RanksSubView = 'profile' | 'leaderboards' | 'cosmetics' | 'ladder';

const PERIODS: LeaderboardPeriod[] = ['Global', 'Weekly', 'Monthly', 'Seasonal'];

function formatDateCompact(ts: unknown): string {
  if (!ts) return 'Recently';
  let ms = 0;
  if (typeof ts === 'number') ms = ts;
  else if (typeof ts === 'object') {
    const o = ts as { toMillis?: () => number; seconds?: number };
    if (typeof o.toMillis === 'function') {
      try {
        ms = o.toMillis();
      } catch {
        ms = 0;
      }
    } else if (typeof o.seconds === 'number') {
      ms = o.seconds * 1000;
    }
  }
  if (!ms) return 'Recently';
  try {
    return new Intl.DateTimeFormat('en-IN', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ms));
  } catch {
    return 'Recently';
  }
}

interface RanksViewProps {
  onGoToRivals?: () => void;
}

export const RanksView: React.FC<RanksViewProps> = ({ onGoToRivals }) => {
  const {
    user,
    authReady,
    userProfile,
    rankProfiles,
    myRankProfile,
    ratingHistory,
    rankHistory,
    activeSeason,
    seasonSnapshots,
    rankConfig,
    signInWithGoogle,
    authBusy,
    equipRankCosmetic,
  } = useArena();

  const prefersReduced = useReducedMotion();
  const [subView, setSubView] = useState<RanksSubView>('profile');
  const [period, setPeriod] = useState<LeaderboardPeriod>('Global');
  const [tierFilter, setTierFilter] = useState<'ALL' | RankTier>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [busyEquipId, setBusyEquipId] = useState<string | null>(null);

  // Fallback baseline profile for signed-in user before Firestore snapshot settles
  const displayProfile = useMemo(() => {
    if (myRankProfile) return myRankProfile;
    if (!user) return null;
    return buildInitialRankProfile({
      uid: user.uid,
      displayName: userProfile?.displayName || user.displayName || 'Arena Player',
      ign: userProfile?.ign || '',
      username: userProfile?.username || '',
      photoURL: userProfile?.photoURL || user.photoURL || '',
      seasonId: activeSeason?.id || 'season_1',
    });
  }, [myRankProfile, user, userProfile, activeSeason]);

  const sortedLeaderboard = useMemo(
    () => sortLeaderboardProfiles(rankProfiles, period),
    [rankProfiles, period],
  );

  const filteredLeaderboard = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sortedLeaderboard.filter((p) => {
      if (tierFilter !== 'ALL' && p.tier !== tierFilter) return false;
      if (!q) return true;
      return (
        p.displayName.toLowerCase().includes(q) ||
        p.ign.toLowerCase().includes(q) ||
        p.username.toLowerCase().includes(q)
      );
    });
  }, [sortedLeaderboard, tierFilter, searchQuery]);

  const mySeasonRankPosition = useMemo(() => {
    if (!user) return 0;
    const idx = sortedLeaderboard.findIndex((p) => p.uid === user.uid);
    return idx >= 0 ? idx + 1 : 0;
  }, [sortedLeaderboard, user]);

  const mySnapshots = useMemo(() => {
    if (!user) return [];
    return seasonSnapshots.filter((s) => s.userId === user.uid);
  }, [seasonSnapshots, user]);

  const legendCount = useMemo(
    () => rankProfiles.filter((p) => p.tier === 'DEENEX_LEGEND').length,
    [rankProfiles],
  );

  const handleEquip = async (kind: 'frame' | 'nameplate' | 'badge', itemId: string) => {
    setBusyEquipId(itemId);
    try {
      await equipRankCosmetic(kind, itemId);
    } finally {
      setBusyEquipId(null);
    }
  };

  const progress = displayProfile
    ? getDivisionProgress(displayProfile.dr, displayProfile.tier, displayProfile.division, rankConfig)
    : null;
  const tierDef = displayProfile ? getTierDefinition(displayProfile.tier) : RANK_TIERS[0];

  return (
    <div className="space-y-6">
      {/* Header & Season Banner */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold text-violet-300">
            <Crown className="w-4 h-4 text-amber-300" />
            <span>
              {activeSeason ? `${activeSeason.name} · ${activeSeason.status}` : 'Competitive Ladder'}
            </span>
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-wide text-white text-balance">
            DeeNex Competitive Ranks
          </h1>
          <p className="text-sm text-slate-400">
            Verified DeeNex Rating (DR) ladder, Top 100 DeeNex Legends, cosmetic rewards, and seasonal standings.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="bg-[#0D101B] border border-slate-800/90 rounded-2xl px-4 py-2.5">
            <p className="text-[11px] text-slate-400">Ranked Players</p>
            <p className="font-mono text-lg font-bold text-white tabular-nums">
              {rankProfiles.filter((p) => !p.isBanned).length}
            </p>
          </div>
          <div className="bg-[#0D101B] border border-amber-500/35 rounded-2xl px-4 py-2.5">
            <p className="text-[11px] text-amber-300">DeeNex Legends</p>
            <p className="font-mono text-lg font-bold text-amber-200 tabular-nums">
              {legendCount} / {rankConfig.legendMaxSlots}
            </p>
          </div>
          {onGoToRivals && (
            <button
              type="button"
              onClick={onGoToRivals}
              className="min-h-[44px] px-4 py-2.5 rounded-2xl bg-[#0D101B] hover:bg-[#14192C] border border-violet-500/40 text-violet-200 text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <Swords className="w-4 h-4 text-violet-400" />
              DeeNex Rivals
            </button>
          )}
        </div>
      </div>

      {/* Sub-Navigation */}
      <div className="flex items-center gap-1.5 p-1 bg-[#0D101B] border border-slate-800/90 rounded-xl overflow-x-auto">
        {(
          [
            { id: 'profile', label: 'My Rank Profile', icon: ShieldCheck },
            { id: 'leaderboards', label: 'Leaderboards', icon: Trophy },
            { id: 'cosmetics', label: 'Rank Rewards', icon: Palette },
            { id: 'ladder', label: 'Rank Tiers', icon: TrendingUp },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = subView === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubView(tab.id)}
              className={`min-h-[42px] px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 cursor-pointer ${
                active
                  ? 'bg-gradient-to-r from-blue-600 to-violet-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* SUBVIEW: PLAYER RANK PROFILE */}
      {subView === 'profile' && (
        <div className="space-y-6">
          {!authReady ? (
            <div className="bg-[#0D101B] border border-slate-800 rounded-2xl p-8 text-center text-sm text-slate-400">
              Loading your competitive rank profile...
            </div>
          ) : !user || !displayProfile || !progress ? (
            <div className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-8 text-center space-y-4 max-w-lg mx-auto">
              <div className="mx-auto w-fit">
                <RankEmblem tier="CHALLENGER" division="I" size="lg" />
              </div>
              <h2 className="font-display text-2xl font-bold text-white">
                Track Your DeeNex Rating (DR)
              </h2>
              <p className="text-sm text-slate-400">
                Sign in to view your rank progression from Iron V to Top 100 DeeNex Legend, unlock cosmetic frames, and climb verified leaderboards.
              </p>
              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                disabled={authBusy}
                className="min-h-[44px] px-6 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 text-white text-sm font-semibold cursor-pointer"
              >
                {authBusy ? 'Connecting...' : 'Sign In With Google'}
              </button>
            </div>
          ) : (
            <>
              {/* Hero Rank Card */}
              <section
                className="bg-[#0D101B] border rounded-2xl p-5 sm:p-6 space-y-5"
                style={{ borderColor: `${tierDef.primaryHex}66` }}
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-5">
                    <motion.div
                      initial={prefersReduced ? false : { scale: 0.94, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ duration: 0.2 }}
                      className="flex items-center gap-4"
                    >
                      <RankEmblem
                        tier={displayProfile.tier}
                        division={displayProfile.division}
                        size="xl"
                        showDivisionBadge
                      />
                      <RankedAvatar
                        photoURL={displayProfile.photoURL}
                        alt={displayProfile.displayName}
                        frameId={displayProfile.equippedFrame}
                        sizeClass="w-14 h-14 sm:w-16 sm:h-16"
                      />
                    </motion.div>

                    <div className="space-y-1.5 min-w-0">
                      <RankNameplate
                        name={displayProfile.ign || displayProfile.displayName}
                        subText={displayProfile.username ? `@${displayProfile.username}` : undefined}
                        nameplateId={displayProfile.equippedNameplate}
                      />
                      <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-wide text-white">
                        {formatRankName(
                          displayProfile.tier,
                          displayProfile.division,
                          displayProfile.legendRankPosition,
                        )}
                      </h2>
                      <p className="text-xs text-slate-400">
                        Peak Rank:{' '}
                        <strong className="text-slate-200">
                          {formatRankName(displayProfile.highestTier, displayProfile.highestDivision)}
                        </strong>{' '}
                        ({displayProfile.highestDr.toLocaleString()} DR)
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row lg:flex-col items-start sm:items-center lg:items-end gap-2 shrink-0">
                    <div className="text-left lg:text-right">
                      <p className="text-xs text-slate-400">Current DeeNex Rating</p>
                      <p className="font-mono text-3xl sm:text-4xl font-extrabold text-white tabular-nums">
                        {displayProfile.dr.toLocaleString()}{' '}
                        <span className="text-base font-bold text-blue-400">DR</span>
                      </p>
                    </div>
                    {mySeasonRankPosition > 0 && (
                      <p className="text-xs font-mono text-violet-300 tabular-nums">
                        Season Standing: #{mySeasonRankPosition}
                      </p>
                    )}
                  </div>
                </div>

                {/* Progress Bar Toward Next Division */}
                <div className="space-y-2 pt-2 border-t border-slate-800/80">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-300 font-medium">
                      Next Target: <strong className="text-white">{progress.nextLabel}</strong>
                    </span>
                    <span className="font-mono text-blue-300 tabular-nums">
                      {displayProfile.tier === 'DEENEX_LEGEND'
                        ? `Top #${displayProfile.legendRankPosition || 1} Active`
                        : `${progress.drToNext.toLocaleString()} DR needed (${progress.nextMilestoneDr.toLocaleString()} DR)`}
                    </span>
                  </div>
                  <div className="w-full h-3 rounded-full bg-[#070910] border border-slate-800 overflow-hidden">
                    <motion.div
                      initial={prefersReduced ? false : { width: 0 }}
                      animate={{ width: `${progress.progressPercent}%` }}
                      transition={{ duration: prefersReduced ? 0 : 0.45, ease: 'easeOut' }}
                      className={`h-full rounded-full bg-gradient-to-r ${tierDef.badgeGradient}`}
                    />
                  </div>
                </div>
              </section>

              {/* Verified Stats Grid */}
              <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-4">
                  <p className="text-xs text-slate-400">Verified Tournaments</p>
                  <p className="font-mono text-2xl font-bold text-white tabular-nums mt-1">
                    {displayProfile.verifiedTournaments}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                    Lifetime: {displayProfile.lifetimeTournaments}
                  </p>
                </div>
                <div className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-4">
                  <p className="text-xs text-slate-400">Verified Wins</p>
                  <p className="font-mono text-2xl font-bold text-blue-300 tabular-nums mt-1">
                    {displayProfile.verifiedWins}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                    Lifetime: {displayProfile.lifetimeWins}
                  </p>
                </div>
                <div className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-4">
                  <p className="text-xs text-slate-400">Verified MVPs</p>
                  <p className="font-mono text-2xl font-bold text-violet-300 tabular-nums mt-1">
                    {displayProfile.verifiedMvps}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                    Lifetime: {displayProfile.lifetimeMvps}
                  </p>
                </div>
                <div className="bg-[#0D101B] border border-amber-500/30 rounded-2xl p-4">
                  <p className="text-xs text-amber-300">DeeNex Legend Status</p>
                  <p className="text-sm font-bold text-white mt-1.5">
                    {displayProfile.tier === 'DEENEX_LEGEND'
                      ? `Active Top #${displayProfile.legendRankPosition}`
                      : displayProfile.isLegendEligible
                        ? 'Eligible — Top 100 Queue'
                        : 'Requirements Pending'}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                    Min {rankConfig.legendMinDr.toLocaleString()} DR · {rankConfig.legendMinTournaments}+ Matches
                  </p>
                </div>
              </section>

              {/* Rating Ledger & Rank Transition History */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <section className="lg:col-span-7 bg-[#0D101B] border border-slate-800/90 rounded-2xl p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-xl font-bold text-white flex items-center gap-2">
                      <History className="w-4 h-4 text-blue-400" />
                      Verified Rating History
                    </h3>
                    <span className="text-xs font-mono text-slate-400 tabular-nums">
                      {ratingHistory.length} Entries
                    </span>
                  </div>

                  {ratingHistory.length === 0 ? (
                    <div className="py-8 text-center text-xs text-slate-500">
                      DR adjustments appear here only after an administrator verifies official tournament results.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-800/80 max-h-96 overflow-y-auto pr-1">
                      {ratingHistory.map((item) => (
                        <div
                          key={item.id}
                          className="py-3 flex items-center justify-between gap-3 text-xs"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <p className="font-semibold text-white truncate">{item.tournamentTitle}</p>
                            <p className="text-[11px] text-slate-400">
                              {item.note} · {formatDateCompact(item.createdAt)}
                            </p>
                          </div>
                          <div className="text-right shrink-0">
                            <p
                              className={`font-mono font-bold tabular-nums ${
                                item.drDelta >= 0 ? 'text-emerald-400' : 'text-red-400'
                              }`}
                            >
                              {item.drDelta >= 0 ? `+${item.drDelta}` : item.drDelta} DR
                            </p>
                            <p className="text-[11px] font-mono text-slate-400 tabular-nums">
                              {item.drAfter.toLocaleString()} DR
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                <section className="lg:col-span-5 bg-[#0D101B] border border-slate-800/90 rounded-2xl p-5 space-y-4">
                  <h3 className="font-display text-xl font-bold text-white flex items-center gap-2">
                    <Flame className="w-4 h-4 text-violet-400" />
                    Rank &amp; Season History
                  </h3>

                  {rankHistory.length === 0 && mySnapshots.length === 0 ? (
                    <div className="py-8 text-center text-xs text-slate-500">
                      Promotions, division advances, and season snapshots are recorded here permanently.
                    </div>
                  ) : (
                    <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
                      {mySnapshots.map((snap) => (
                        <div
                          key={snap.id}
                          className="p-3 rounded-xl bg-[#070910] border border-amber-500/35 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-amber-300 truncate">{snap.seasonName}</p>
                            <p className="text-[11px] text-slate-300 truncate">{snap.badgeAwarded}</p>
                          </div>
                          <span className="font-mono font-bold text-white tabular-nums shrink-0">
                            #{snap.finalRankPosition} · {snap.finalDr} DR
                          </span>
                        </div>
                      ))}
                      {rankHistory.map((rh) => (
                        <div
                          key={rh.id}
                          className="p-3 rounded-xl bg-[#070910] border border-slate-800 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-white truncate">
                              {formatRankName(rh.previousTier, rh.previousDivision)} &rarr;{' '}
                              <span className="text-blue-300">
                                {formatRankName(rh.newTier, rh.newDivision)}
                              </span>
                            </p>
                            <p className="text-[11px] text-slate-400 truncate">{rh.reason}</p>
                          </div>
                          <span className="font-mono text-slate-300 tabular-nums shrink-0">
                            {rh.drAtTransition} DR
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            </>
          )}
        </div>
      )}

      {/* SUBVIEW: LEADERBOARDS (GLOBAL, WEEKLY, MONTHLY, SEASONAL) */}
      {subView === 'leaderboards' && (
        <div className="space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 p-1 bg-[#0D101B] border border-slate-800/90 rounded-xl overflow-x-auto">
              {PERIODS.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPeriod(p)}
                  className={`min-h-[38px] px-3.5 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    period === p
                      ? 'bg-gradient-to-r from-blue-600 to-violet-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <select
                value={tierFilter}
                onChange={(e) => setTierFilter(e.target.value as 'ALL' | RankTier)}
                aria-label="Filter leaderboard by rank tier"
                className="min-h-[42px] px-3 py-2 rounded-xl bg-[#0D101B] border border-slate-800 text-xs text-slate-200"
              >
                <option value="ALL">All Rank Tiers</option>
                {RANK_TIERS.map((t) => (
                  <option key={t.tier} value={t.tier}>
                    {t.label}
                  </option>
                ))}
              </select>

              <div className="relative sm:w-64">
                <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search player or IGN..."
                  className="w-full min-h-[42px] pl-10 pr-4 py-2 rounded-xl bg-[#0D101B] border border-slate-800 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>
          </div>

          {filteredLeaderboard.length === 0 ? (
            <div className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-10 text-center space-y-2">
              <Trophy className="w-9 h-9 text-slate-600 mx-auto" />
              <h3 className="font-display text-2xl font-bold text-white">No Ranked Players Match</h3>
              <p className="text-xs text-slate-400">
                Players appear on the competitive leaderboard automatically once signed in or verified.
              </p>
            </div>
          ) : (
            <div className="bg-[#0D101B] border border-slate-800/90 rounded-2xl divide-y divide-slate-800/80 overflow-hidden">
              {filteredLeaderboard.map((player, index) => {
                const pos = index + 1;
                const isSelf = user?.uid === player.uid;
                return (
                  <div
                    key={player.uid}
                    className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                      isSelf ? 'bg-blue-950/25' : ''
                    }`}
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <span
                        className={`w-8 text-center font-mono text-base font-extrabold tabular-nums shrink-0 ${
                          pos === 1
                            ? 'text-amber-300'
                            : pos === 2
                              ? 'text-blue-300'
                              : pos === 3
                                ? 'text-violet-300'
                                : 'text-slate-500'
                        }`}
                      >
                        #{pos}
                      </span>

                      <RankedAvatar
                        photoURL={player.photoURL}
                        alt={player.displayName}
                        frameId={player.equippedFrame}
                        sizeClass="w-11 h-11"
                      />

                      <div className="min-w-0 space-y-1">
                        <RankNameplate
                          name={player.ign || player.displayName}
                          subText={player.username ? `@${player.username}` : undefined}
                          nameplateId={player.equippedNameplate}
                        />
                        <p className="text-[11px] text-slate-400 font-mono tabular-nums">
                          {player.verifiedTournaments} Verified Matches · {player.verifiedWins} Wins · {player.verifiedMvps} MVPs
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0 pl-11 sm:pl-0">
                      <div className="flex items-center gap-2.5">
                        <RankEmblem
                          tier={player.tier}
                          division={player.division}
                          size="sm"
                          showDivisionBadge
                        />
                        <div className="text-left sm:text-right">
                          <p className="text-xs font-bold text-white">
                            {formatRankName(player.tier, player.division, player.legendRankPosition)}
                          </p>
                          <p className="font-mono text-sm font-extrabold text-blue-300 tabular-nums">
                            {period === 'Weekly'
                              ? `${player.weeklyDrDelta >= 0 ? '+' : ''}${player.weeklyDrDelta} Wk DR`
                              : period === 'Monthly'
                                ? `${player.monthlyDrDelta >= 0 ? '+' : ''}${player.monthlyDrDelta} Mo DR`
                                : `${player.dr.toLocaleString()} DR`}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SUBVIEW: COSMETIC RANK REWARDS */}
      {subView === 'cosmetics' && (
        <div className="space-y-6">
          <div className="bg-[#0D101B] border border-violet-500/35 rounded-2xl p-4 flex items-center gap-3 text-xs text-slate-300">
            <Sparkles className="w-5 h-5 text-violet-400 shrink-0" />
            <span>
              All Rank Rewards (profile frames, special nameplates, rank crests, and seasonal badges) are{' '}
              <strong className="text-white">strictly cosmetic</strong> and never grant gameplay, matchmaking, or coin advantages.
            </span>
          </div>

          {(['frame', 'nameplate', 'badge'] as const).map((kind) => {
            const heading =
              kind === 'frame'
                ? 'Profile Avatar Frames'
                : kind === 'nameplate'
                  ? 'Special Player Nameplates'
                  : 'Rank Achievement Badges';
            const items = COSMETIC_CATALOG.filter((c) => c.kind === kind);

            return (
              <section key={kind} className="space-y-3">
                <h2 className="font-display text-2xl font-bold text-white">{heading}</h2>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {items.map((item) => {
                    const unlocked =
                      kind === 'frame'
                        ? Boolean(displayProfile?.unlockedFrames.includes(item.id))
                        : kind === 'nameplate'
                          ? Boolean(displayProfile?.unlockedNameplates.includes(item.id))
                          : Boolean(displayProfile?.unlockedBadges.includes(item.id));
                    const equipped =
                      kind === 'frame'
                        ? displayProfile?.equippedFrame === item.id
                        : kind === 'nameplate'
                          ? displayProfile?.equippedNameplate === item.id
                          : displayProfile?.equippedBadge === item.id;

                    return (
                      <div
                        key={item.id}
                        className={`bg-[#0D101B] border rounded-2xl p-4 flex flex-col justify-between gap-4 ${
                          equipped
                            ? 'border-blue-500/60'
                            : unlocked
                              ? 'border-slate-700/90'
                              : 'border-slate-800/70 opacity-75'
                        }`}
                      >
                        <div className="space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className={`text-xs font-bold ${item.accentClass}`}>
                              {item.name}
                            </span>
                            {unlocked ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                            ) : (
                              <Lock className="w-4 h-4 text-slate-500 shrink-0" />
                            )}
                          </div>
                          <p className="text-xs text-slate-400 leading-relaxed">{item.description}</p>
                          <p className="text-[11px] font-mono text-slate-500">
                            Unlock: {getTierDefinition(item.requiredTier).label} Tier
                          </p>
                        </div>

                        {user ? (
                          <button
                            type="button"
                            disabled={!unlocked || equipped || busyEquipId === item.id}
                            onClick={() => void handleEquip(kind, item.id)}
                            className={`w-full min-h-[40px] px-4 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                              equipped
                                ? 'bg-blue-600/20 border border-blue-500/40 text-blue-300 cursor-default'
                                : unlocked
                                  ? 'bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-white cursor-pointer'
                                  : 'bg-slate-800/70 text-slate-500 cursor-not-allowed'
                            }`}
                          >
                            {equipped
                              ? 'Equipped'
                              : busyEquipId === item.id
                                ? 'Equipping...'
                                : unlocked
                                  ? 'Equip Cosmetic'
                                  : `Reach ${getTierDefinition(item.requiredTier).label}`}
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-500">Sign in to equip unlocked rewards</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}

          {displayProfile && displayProfile.seasonalBadges.length > 0 && (
            <section className="space-y-3">
              <h2 className="font-display text-2xl font-bold text-white">Earned Seasonal Badges</h2>
              <div className="flex flex-wrap gap-2.5">
                {displayProfile.seasonalBadges.map((b) => (
                  <div
                    key={b}
                    className="px-3.5 py-2 rounded-xl bg-[#0D101B] border border-amber-400/40 text-xs font-semibold text-amber-200 inline-flex items-center gap-2"
                  >
                    <Award className="w-4 h-4 text-amber-300" />
                    <span>{b}</span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* SUBVIEW: 10-RANK LADDER GUIDE */}
      {subView === 'ladder' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {RANK_TIERS.map((tier) => (
            <div
              key={tier.tier}
              className="bg-[#0D101B] border rounded-2xl p-5 flex items-center justify-between gap-4"
              style={{ borderColor: `${tier.primaryHex}55` }}
            >
              <div className="flex items-center gap-4 min-w-0">
                <RankEmblem tier={tier.tier} division={tier.hasDivisions ? 'I' : ''} size="lg" />
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-mono text-slate-500">TIER {tier.order}</span>
                    {tier.tier === 'DEENEX_LEGEND' && (
                      <span className="text-[11px] font-semibold text-amber-300">Top 100 Cap</span>
                    )}
                  </div>
                  <h3 className={`font-display text-2xl font-extrabold ${tier.textClass}`}>
                    {tier.label.toUpperCase()}
                  </h3>
                  <p className="text-xs text-slate-400">
                    {tier.hasDivisions
                      ? 'Divisions V, IV, III, II, I (100 DR each)'
                      : `${rankConfig.legendMinTournaments}+ verified matches · Active last ${rankConfig.legendActiveWindowDays}d`}
                  </p>
                </div>
              </div>
              <div className="text-right shrink-0">
                <p className="text-[11px] text-slate-400">Rating Band</p>
                <p className="font-mono text-sm font-bold text-white tabular-nums">
                  {tier.maxDr !== null
                    ? `${tier.minDr}–${tier.maxDr} DR`
                    : `${rankConfig.legendMinDr}+ DR`}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
