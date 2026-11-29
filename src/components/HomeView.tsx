import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  Coins,
  Flame,
  Pencil,
  ShieldCheck,
  Trophy,
  Users,
} from 'lucide-react';
import { useArena } from '../context/ArenaContext';
import { Tournament, TournamentMode, TournamentStatus } from '../types';
import { BannerImage } from './BannerImage';
import { PWAInstallButton } from './PWAInstallButton';

interface HomeViewProps {
  onJoinTournament: (tournament: Tournament) => void;
  onEnterLobby: (tournamentId: string) => void;
  onGoToRewards: () => void;
  onGoToWallet: () => void;
  onGoToGuidelines?: () => void;
  onOpenAdmin: () => void;
  onEditTournament?: (tournament: Tournament) => void;
}

const MODE_OPTIONS: Array<'ALL' | TournamentMode> = ['ALL', 'SOLO', 'DUO', 'SQUAD'];
const STATUS_OPTIONS: Array<'All' | TournamentStatus> = ['All', 'Live', 'Upcoming', 'Completed'];

export const HomeView: React.FC<HomeViewProps> = ({
  onJoinTournament,
  onEnterLobby,
  onGoToRewards,
  onGoToWallet,
  onGoToGuidelines,
  onOpenAdmin,
  onEditTournament,
}) => {
  const {
    user,
    isAdmin,
    userProfile,
    walletBalance,
    tournaments,
    myRegistrations,
    dataLoading,
    signInWithGoogle,
    authBusy,
  } = useArena();

  const [modeFilter, setModeFilter] = useState<'ALL' | TournamentMode>('ALL');
  const [statusFilter, setStatusFilter] = useState<'All' | TournamentStatus>('All');

  const regByTournament = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of myRegistrations) {
      map.set(r.tournamentId, r.status);
    }
    return map;
  }, [myRegistrations]);

  const featuredTournament = useMemo(() => {
    return (
      tournaments.find((t) => t.featured && t.status !== 'Completed') ||
      tournaments.find((t) => t.status === 'Live') ||
      tournaments.find((t) => t.status === 'Upcoming') ||
      tournaments[0] ||
      null
    );
  }, [tournaments]);

  const filteredTournaments = useMemo(() => {
    return tournaments.filter((t) => {
      if (modeFilter !== 'ALL' && t.mode !== modeFilter) return false;
      if (statusFilter !== 'All' && t.status !== statusFilter) return false;
      return true;
    });
  }, [tournaments, modeFilter, statusFilter]);

  const liveTournaments = useMemo(
    () => filteredTournaments.filter((t) => t.status === 'Live'),
    [filteredTournaments],
  );
  const upcomingTournaments = useMemo(
    () => filteredTournaments.filter((t) => t.status === 'Upcoming'),
    [filteredTournaments],
  );
  const completedTournaments = useMemo(
    () => filteredTournaments.filter((t) => t.status === 'Completed'),
    [filteredTournaments],
  );

  const playerDisplayName = userProfile?.ign || userProfile?.displayName || user?.displayName;

  const renderTournamentCard = (t: Tournament) => {
    const regStatus = regByTournament.get(t.id);
    const availableSlots = Math.max(0, t.totalSlots - t.registeredCount);
    const fillPercent = Math.min(100, Math.round((t.registeredCount / Math.max(1, t.totalSlots)) * 100));
    const perKillAmt = Math.max(0, Number(t.perKill) || 0);

    return (
      <article
        key={t.id}
        className="group bg-[#0D101B] border border-slate-800/90 hover:border-blue-500/45 rounded-xl p-3.5 flex flex-col justify-between gap-3 transition-colors"
      >
        {/* Top Compact Box Row: Small Map Diagram + Match Title */}
        <div className="flex items-start gap-3">
          <div className="relative w-14 h-14 rounded-lg overflow-hidden bg-[#090B13] border border-slate-800 shrink-0">
            <BannerImage
              src={t.bannerUrl}
              alt={t.title}
              className="w-full h-full object-cover"
            />
          </div>

          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="flex items-center justify-between gap-1.5 text-[11px] font-medium">
              <span className="text-blue-300 truncate">
                {t.mode} · {t.mapName}
              </span>
              <span
                className={`shrink-0 font-semibold ${
                  t.status === 'Live'
                    ? 'text-emerald-400'
                    : t.status === 'Upcoming'
                      ? 'text-violet-300'
                      : 'text-slate-400'
                }`}
              >
                {t.status}
              </span>
            </div>
            <h3 className="font-display text-base font-bold tracking-wide text-white truncate">
              {t.title}
            </h3>
            <p className="text-[11px] text-slate-400 flex items-center gap-1 truncate">
              <Calendar className="w-3 h-3 text-blue-400 shrink-0" />
              <span className="truncate">
                {t.matchDate} · {t.matchTime}
              </span>
            </p>
          </div>
        </div>

        {/* Compact Metrics Strip */}
        <div
          className={`grid ${perKillAmt > 0 ? 'grid-cols-4' : 'grid-cols-3'} gap-1.5 py-2 px-2.5 rounded-lg bg-[#070910] border border-slate-800/80 text-left`}
        >
          <div>
            <p className="text-[10px] text-slate-400">Reward Pool</p>
            <p className="font-mono text-xs font-bold text-amber-300 tabular-nums">
              {t.prizePool.toLocaleString()} Coins
            </p>
          </div>
          <div>
            <p className="text-[10px] text-slate-400">Entry</p>
            <p className="font-mono text-xs font-semibold text-blue-300 tabular-nums">
              {t.entryFee === 0 ? 'Free' : `${t.entryFee.toLocaleString()} Coins`}
            </p>
          </div>
          {perKillAmt > 0 && (
            <div>
              <p className="text-[10px] text-slate-400">Per Kill</p>
              <p className="font-mono text-xs font-semibold text-emerald-300 tabular-nums">
                {perKillAmt.toLocaleString()} Coins
              </p>
            </div>
          )}
          <div>
            <p className="text-[10px] text-slate-400">Left</p>
            <p className="font-mono text-xs font-semibold text-slate-200 tabular-nums">
              {availableSlots}/{t.totalSlots}
            </p>
          </div>
        </div>

        {/* Mini Slot Bar + Action */}
        <div className="space-y-2.5">
          <div className="h-1 w-full bg-slate-800/90 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-blue-500 to-violet-500 rounded-full"
              style={{ width: `${fillPercent}%` }}
            />
          </div>

          {t.status === 'Completed' ? (
            <button
              type="button"
              onClick={onGoToRewards}
              className="w-full min-h-[40px] px-3 py-2 rounded-lg bg-slate-800/80 hover:bg-slate-800 text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Trophy className="w-3.5 h-3.5 text-amber-400" />
              View Winners
            </button>
          ) : regStatus ? (
            <button
              type="button"
              onClick={() => onEnterLobby(t.id)}
              className="w-full min-h-[40px] px-3 py-2 rounded-lg bg-blue-500/15 hover:bg-blue-500/25 border border-blue-500/40 text-blue-200 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-blue-400" />
              {regStatus === 'Approved' ? 'Enter Lobby' : `Joined (${regStatus})`}
            </button>
          ) : availableSlots === 0 ? (
            <button
              type="button"
              disabled
              className="w-full min-h-[40px] px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-500 text-xs font-semibold cursor-not-allowed"
            >
              Slots Full
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onJoinTournament(t)}
              className="w-full min-h-[40px] px-3 py-2 rounded-lg bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-all active:scale-[0.99] cursor-pointer whitespace-nowrap"
            >
              JOIN {t.entryFee === 0 ? 'FREE' : `· ${t.entryFee.toLocaleString()} COINS`}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
          {isAdmin && onEditTournament && (
            <button
              type="button"
              onClick={() => onEditTournament(t)}
              className="w-full min-h-[36px] px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700/80 text-blue-300 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" />
              Edit Tournament
            </button>
          )}
        </div>
      </article>
    );
  };

  return (
    <div className="space-y-8">
      {/* Welcome & Featured Hero */}
      <section className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-medium text-blue-400 tracking-wide">
              Free Fire Competitive Platform
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-white text-balance">
              {playerDisplayName
                ? `Welcome back, ${playerDisplayName}`
                : 'Welcome to DEENEX ESPORTS'}
            </h1>
            <p className="text-sm text-slate-400 max-w-2xl">
              Join free Solo, Duo, and Squad Free Fire tournaments, track live lobby countdowns, and win Virtual Coin rewards.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <PWAInstallButton />
            {onGoToGuidelines && (
              <button
                type="button"
                onClick={onGoToGuidelines}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#0D101B] hover:bg-[#13182A] border border-slate-800 text-slate-200 text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <BookOpen className="w-4 h-4 text-blue-400" />
                Beginner Guidelines
              </button>
            )}
            {user ? (
              <button
                type="button"
                onClick={onGoToWallet}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#0D101B] hover:bg-[#13182A] border border-amber-500/40 text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Coins className="w-4 h-4 text-amber-400" />
                <span>Coin Wallet:</span>
                <span className="font-mono font-bold text-amber-300 tabular-nums">
                  {walletBalance.toLocaleString()} Coins
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                disabled={authBusy}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-white text-sm font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer"
              >
                {authBusy ? 'Connecting...' : 'Sign In to Compete'}
              </button>
            )}
          </div>
        </div>

        {featuredTournament && (
          <div className="relative rounded-2xl overflow-hidden border border-slate-800/90 bg-[#0D101B] p-4 sm:p-5 esports-glow-purple">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start sm:items-center gap-3.5 min-w-0">
                <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl overflow-hidden border border-slate-800 bg-[#090B13] shrink-0">
                  <BannerImage
                    src={featuredTournament.bannerUrl}
                    alt={featuredTournament.title}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-blue-300">
                    <Flame className="w-3.5 h-3.5 text-violet-400 shrink-0" />
                    <span className="truncate">
                      Featured · {featuredTournament.mode} · {featuredTournament.mapName} · {featuredTournament.status}
                    </span>
                  </div>
                  <h2 className="font-display text-xl sm:text-2xl font-extrabold text-white tracking-wide truncate">
                    {featuredTournament.title}
                  </h2>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-300">
                    <span>
                      Reward Pool:{' '}
                      <strong className="font-mono text-amber-300 tabular-nums">
                        {featuredTournament.prizePool.toLocaleString()} Coins
                      </strong>
                    </span>
                    <span>
                      Entry:{' '}
                      <strong className="font-mono text-blue-300 tabular-nums">
                        {featuredTournament.entryFee === 0
                          ? 'Free'
                          : `${featuredTournament.entryFee.toLocaleString()} Coins`}
                      </strong>
                    </span>
                    {(featuredTournament.perKill ?? 0) > 0 && (
                      <span>
                        Per Kill:{' '}
                        <strong className="font-mono text-emerald-300 tabular-nums">
                          {featuredTournament.perKill?.toLocaleString()} Coins
                        </strong>
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 text-slate-400">
                      <Clock className="w-3 h-3 text-violet-400" />
                      {featuredTournament.matchDate} · {featuredTournament.matchTime}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                <div className="text-left sm:text-right">
                  <p className="text-[11px] text-slate-400">Slots</p>
                  <p className="font-mono text-sm font-bold text-slate-100 tabular-nums">
                    {featuredTournament.registeredCount}/{featuredTournament.totalSlots}
                  </p>
                </div>
                {isAdmin && onEditTournament && (
                  <button
                    type="button"
                    onClick={() => onEditTournament(featuredTournament)}
                    className="min-h-[42px] px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-blue-300 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    Edit
                  </button>
                )}
                {regByTournament.has(featuredTournament.id) ? (
                  <button
                    type="button"
                    onClick={() => onEnterLobby(featuredTournament.id)}
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-blue-500/20 border border-blue-500/40 text-blue-200 text-xs font-semibold hover:bg-blue-500/30 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Open Lobby
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onJoinTournament(featuredTournament)}
                    className="min-h-[42px] px-5 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-white text-xs font-semibold esports-glow-blue transition-all cursor-pointer whitespace-nowrap"
                  >
                    JOIN NOW
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Interactive Category & Status Filters */}
      <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800/80 pb-4">
        <div className="flex items-center gap-1.5 p-1 bg-[#0D101B] border border-slate-800/90 rounded-xl overflow-x-auto">
          {MODE_OPTIONS.map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setModeFilter(mode)}
              className={`min-h-[40px] px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                modeFilter === mode
                  ? 'bg-gradient-to-r from-blue-600 to-violet-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {mode}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5 p-1 bg-[#0D101B] border border-slate-800/90 rounded-xl overflow-x-auto">
          {STATUS_OPTIONS.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                statusFilter === st
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </section>

      {/* Tournaments Content */}
      {dataLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="h-[190px] rounded-xl bg-[#0D101B] border border-slate-800/80 animate-pulse"
            />
          ))}
        </div>
      ) : tournaments.length === 0 ? (
        <div className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-8 sm:p-12 text-center space-y-4">
          <Users className="w-10 h-10 text-blue-400 mx-auto" />
          <div className="space-y-1">
            <h3 className="font-display text-2xl font-bold text-white">
              No Tournaments Scheduled Yet
            </h3>
            <p className="text-sm text-slate-400 max-w-md mx-auto">
              Tournaments created by DEENEX ESPORTS administrators will appear here in real time.
            </p>
          </div>
          {isAdmin ? (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 text-white text-sm font-semibold cursor-pointer"
            >
              Open Admin Panel to Launch Tournaments
            </button>
          ) : (
            !user && (
              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-sm font-semibold cursor-pointer"
              >
                Sign In With Google
              </button>
            )
          )}
        </div>
      ) : filteredTournaments.length === 0 ? (
        <div className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-8 text-center space-y-2">
          <p className="text-base font-semibold text-white">No matching tournaments</p>
          <p className="text-sm text-slate-400">
            Try switching the category or match status filter above.
          </p>
          <button
            type="button"
            onClick={() => {
              setModeFilter('ALL');
              setStatusFilter('All');
            }}
            className="mt-2 min-h-[40px] px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="space-y-7">
          {liveTournaments.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-xl font-bold tracking-wide text-white">
                  Live Matches
                </h2>
                <span className="text-xs font-mono text-emerald-400 tabular-nums">
                  {liveTournaments.length} Live
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
                {liveTournaments.map(renderTournamentCard)}
              </div>
            </section>
          )}

          {upcomingTournaments.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-xl font-bold tracking-wide text-white">
                  Upcoming Matches
                </h2>
                <span className="text-xs font-mono text-violet-300 tabular-nums">
                  {upcomingTournaments.length} Scheduled
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
                {upcomingTournaments.map(renderTournamentCard)}
              </div>
            </section>
          )}

          {completedTournaments.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-xl font-bold tracking-wide text-white">
                  Completed Matches
                </h2>
                <span className="text-xs font-mono text-slate-400 tabular-nums">
                  {completedTournaments.length} Finished
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
                {completedTournaments.map(renderTournamentCard)}
              </div>
            </section>
          )}
        </div>
      )}

      {/* Trust Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-slate-800/80">
        <div className="bg-[#0D101B] border border-slate-800/80 rounded-2xl p-4 flex items-start gap-3">
          <ShieldCheck className="w-5 h-5 text-blue-400 shrink-0 mt-0.5" />
          <div>
            <h3 className="text-sm font-semibold text-white">Verified Room Security</h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Custom Room IDs and passwords unlock strictly for admin-approved players.
            </p>
          </div>
        </div>
        <div className="bg-[#0D101B] border border-slate-800/80 rounded-2xl p-4 flex items-start gap-3">
          <Users className="w-5 h-5 text-violet-400 shrink-0 mt-0.5" />
          <div>
            <h3 className="text-sm font-semibold text-white">Solo, Duo & Squad Brackets</h3>
            <p className="text-xs text-slate-400 mt-0.5">
              UID-validated team registration prevents duplicate entries and slot abuse.
            </p>
          </div>
        </div>
        <div className="bg-[#0D101B] border border-slate-800/80 rounded-2xl p-4 flex items-start gap-3">
          <Trophy className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
          <div>
            <h3 className="text-sm font-semibold text-white">Transparent Prize Ledger</h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Every match podium displays verified IGNs, UIDs, and live payout status.
            </p>
          </div>
        </div>
      </section>

      {onGoToGuidelines && (
        <section className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <BookOpen className="w-5 h-5 text-blue-400 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-sm font-semibold text-white">
                New to DeeNex Esports? Read the Beginner Guidelines
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Review Free Fire UID rules, room entry timing, fair-play standards, and reward verification before joining.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onGoToGuidelines}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            View Guidelines
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </section>
      )}
    </div>
  );
};
