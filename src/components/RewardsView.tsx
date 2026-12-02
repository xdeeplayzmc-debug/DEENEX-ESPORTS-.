import React, { useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Clock,
  Crown,
  Medal,
  Search,
  Trophy,
} from 'lucide-react';
import { ASSETS } from '../firebase';
import { useArena } from '../context/ArenaContext';
import { TournamentMode, TournamentResult, WinnerPlacement } from '../types';
import { formatRankName } from '../utils/rankEngine';
import { RankedAvatar, RankEmblem } from './RankEmblem';

const MODES: Array<'ALL' | TournamentMode> = ['ALL', 'SOLO', 'DUO', 'SQUAD'];

export const RewardsView: React.FC = () => {
  const { results, tournaments, rankProfiles } = useArena();
  const [modeFilter, setModeFilter] = useState<'ALL' | TournamentMode>('ALL');
  const [searchTerm, setSearchTerm] = useState('');

  const totalPrizePoolSum = useMemo(() => {
    const activePools = tournaments.reduce((acc, t) => acc + (t.prizePool || 0), 0);
    return activePools;
  }, [tournaments]);

  const totalAwardedSum = useMemo(() => {
    return results.reduce((acc, r) => {
      const podiumTotal =
        (r.firstPlace?.prizeAmount || 0) +
        (r.firstPlace?.perKillEarnings || 0) +
        (r.secondPlace?.prizeAmount || 0) +
        (r.secondPlace?.perKillEarnings || 0) +
        (r.thirdPlace?.prizeAmount || 0) +
        (r.thirdPlace?.perKillEarnings || 0);
      const killsTotal = (r.killRewards || []).reduce(
        (kAcc, kr) => kAcc + (kr.perKillEarnings || 0),
        0,
      );
      return acc + podiumTotal + killsTotal;
    }, 0);
  }, [results]);

  const filteredResults = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return results.filter((r) => {
      if (modeFilter !== 'ALL' && r.mode !== modeFilter) return false;
      if (!q) return true;
      return (
        r.tournamentName.toLowerCase().includes(q) ||
        r.firstPlace.ign.toLowerCase().includes(q) ||
        r.firstPlace.ffUid.includes(q) ||
        r.secondPlace.ign.toLowerCase().includes(q) ||
        r.thirdPlace.ign.toLowerCase().includes(q)
      );
    });
  }, [results, modeFilter, searchTerm]);

  const renderPayoutStatus = (status: WinnerPlacement['payoutStatus']) => {
    if (status === 'Paid') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400">
          <CheckCircle2 className="w-3.5 h-3.5" />
          Paid
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-400">
        <Clock className="w-3.5 h-3.5" />
        Pending
      </span>
    );
  };

  const renderWinnerCard = (
    rank: 1 | 2 | 3,
    winner: WinnerPlacement,
    tournamentName: string,
  ) => {
    const rankMeta =
      rank === 1
        ? {
            label: '1st Place Champion',
            border: 'border-amber-400/50',
            accent: 'text-amber-300',
            bg: 'bg-gradient-to-b from-amber-500/10 to-[#0D101B]',
            icon: <Crown className="w-5 h-5 text-amber-400" />,
          }
        : rank === 2
          ? {
              label: '2nd Place Runner-Up',
              border: 'border-blue-400/40',
              accent: 'text-blue-300',
              bg: 'bg-gradient-to-b from-blue-500/10 to-[#0D101B]',
              icon: <Medal className="w-5 h-5 text-blue-400" />,
            }
          : {
              label: '3rd Place Finisher',
              border: 'border-violet-400/40',
              accent: 'text-violet-300',
              bg: 'bg-gradient-to-b from-violet-500/10 to-[#0D101B]',
              icon: <Award className="w-5 h-5 text-violet-400" />,
            };

    return (
      <div
        className={`rounded-2xl border ${rankMeta.border} ${rankMeta.bg} p-5 flex flex-col justify-between space-y-4`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {rankMeta.icon}
            <span className={`text-xs font-semibold ${rankMeta.accent}`}>{rankMeta.label}</span>
          </div>
          {renderPayoutStatus(winner.payoutStatus)}
        </div>

        <div className="flex items-center gap-3.5">
          {(() => {
            const winnerRank = rankProfiles.find((p) => p.uid === winner.userId);
            return (
              <>
                <RankedAvatar
                  photoURL={winnerRank?.photoURL || ASSETS.defaultAvatar}
                  alt={winner.ign}
                  frameId={winnerRank?.equippedFrame}
                  sizeClass="w-12 h-12"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <h3 className="font-display text-xl font-bold text-white truncate">
                      {winner.ign}
                    </h3>
                    {winnerRank && (
                      <RankEmblem
                        tier={winnerRank.tier}
                        division={winnerRank.division}
                        size="xs"
                      />
                    )}
                  </div>
                  <p className="text-xs font-mono text-slate-400 tabular-nums">
                    UID: {winner.ffUid}
                    {winnerRank
                      ? ` · ${formatRankName(winnerRank.tier, winnerRank.division, winnerRank.legendRankPosition)} (${winnerRank.dr.toLocaleString()} DR)`
                      : ''}
                  </p>
                  {winner.teamName && (
                    <p className="text-xs text-slate-400 truncate mt-0.5">{winner.teamName}</p>
                  )}
                </div>
              </>
            );
          })()}
        </div>

        <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <span className="text-xs text-slate-400 truncate block">{tournamentName}</span>
            {(winner.perKillEarnings || 0) > 0 && (
              <span className="text-[11px] font-mono text-emerald-300">
                Rank {winner.prizeAmount.toLocaleString()} Coins + Per-Kill{' '}
                {(winner.perKillEarnings || 0).toLocaleString()} Coins
                {(winner.kills || 0) > 0 ? ` (${winner.kills} kills)` : ''}
              </span>
            )}
          </div>
          <span className="font-mono text-lg font-bold text-amber-300 tabular-nums shrink-0">
            {(winner.prizeAmount + (winner.perKillEarnings || 0)).toLocaleString()} Coins
          </span>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-8">
      {/* Header & Prize Summary */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-5">
        <div className="space-y-1">
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-wide text-white">
            Rewards & Champions Leaderboard
          </h1>
          <p className="text-sm text-slate-400">
            Official DEENEX ESPORTS podium standings, verified Free Fire UIDs, and payout status.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:min-w-[340px]">
          <div className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-4">
            <p className="text-xs text-slate-400">Total Reward Pool</p>
            <p className="font-mono text-xl font-bold text-white tabular-nums mt-0.5">
              {totalPrizePoolSum.toLocaleString()} Coins
            </p>
          </div>
          <div className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-4">
            <p className="text-xs text-slate-400">Coins Awarded</p>
            <p className="font-mono text-xl font-bold text-amber-300 tabular-nums mt-0.5">
              {totalAwardedSum.toLocaleString()} Coins
            </p>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 p-1 bg-[#0D101B] border border-slate-800/90 rounded-xl overflow-x-auto">
          {MODES.map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setModeFilter(m)}
              className={`min-h-[40px] px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                modeFilter === m
                  ? 'bg-gradient-to-r from-blue-600 to-violet-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {m}
            </button>
          ))}
        </div>

        <div className="relative sm:w-72">
          <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search IGN, UID, or tournament..."
            className="w-full min-h-[42px] pl-10 pr-4 py-2 rounded-xl bg-[#0D101B] border border-slate-800 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
          />
        </div>
      </div>

      {/* Results & Podiums */}
      {filteredResults.length === 0 ? (
        <div className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-10 text-center space-y-3">
          <Trophy className="w-10 h-10 text-amber-400/70 mx-auto" />
          <h2 className="font-display text-2xl font-bold text-white">No Declared Results Found</h2>
          <p className="text-sm text-slate-400 max-w-md mx-auto">
            Official podium results appear here as soon as tournament matches conclude and administrators publish standings.
          </p>
        </div>
      ) : (
        <div className="space-y-8">
          {filteredResults.map((res: TournamentResult) => (
            <section
              key={res.id}
              className="bg-[#0A0D16] border border-slate-800/90 rounded-2xl p-5 sm:p-6 space-y-5"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-800/80">
                <div>
                  <p className="text-xs text-blue-300 font-medium">
                    {res.mode} <span aria-hidden="true">·</span> {res.matchDate}
                  </p>
                  <h2 className="font-display text-2xl font-bold text-white">
                    {res.tournamentName}
                  </h2>
                </div>
                <div className="text-left sm:text-right">
                  <p className="text-xs text-slate-400">Tournament Reward Pool</p>
                  <p className="font-mono text-lg font-bold text-amber-300 tabular-nums">
                    {res.totalPrizePool.toLocaleString()} Coins
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {renderWinnerCard(1, res.firstPlace, res.tournamentName)}
                {renderWinnerCard(2, res.secondPlace, res.tournamentName)}
                {renderWinnerCard(3, res.thirdPlace, res.tournamentName)}
              </div>

              {res.killRewards && res.killRewards.length > 0 && (
                <div className="pt-3 border-t border-slate-800/80 space-y-2">
                  <p className="text-xs font-semibold text-emerald-300">
                    Per-Kill Coin Rewards
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {res.killRewards.map((kr) => (
                      <span
                        key={kr.userId}
                        className="text-xs font-mono px-3 py-1.5 rounded-xl bg-[#0D101B] border border-slate-800 text-slate-200"
                      >
                        {kr.ign} · {kr.kills} kills ·{' '}
                        <span className="text-emerald-300 font-semibold">
                          {kr.perKillEarnings.toLocaleString()} Coins
                        </span>
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </section>
          ))}
        </div>
      )}
    </div>
  );
};
