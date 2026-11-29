import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Calendar,
  Clock,
  Coins,
  RotateCcw,
  Shield,
  ShieldCheck,
  Sparkles,
  Trophy,
  Wallet as WalletIcon,
} from 'lucide-react';
import { useArena } from '../context/ArenaContext';
import { WalletTransaction, WalletTxType } from '../types';

interface WalletViewProps {
  onGoToRegister: () => void;
}

type TxFilter = 'all' | 'rewards' | 'entries' | 'refunds' | 'admin';

function extractTimestampMs(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'number' && Number.isFinite(ts)) return ts;
  if (typeof ts === 'object') {
    const maybe = ts as { toMillis?: () => number; seconds?: number };
    if (typeof maybe.toMillis === 'function') {
      try {
        return maybe.toMillis();
      } catch {
        return 0;
      }
    }
    if (typeof maybe.seconds === 'number') {
      return maybe.seconds * 1000;
    }
  }
  return 0;
}

function formatDateAndTime(ts: unknown): { dateStr: string; timeStr: string } {
  const ms = extractTimestampMs(ts);
  if (!ms) return { dateStr: 'Today', timeStr: 'Just now' };
  const dateObj = new Date(ms);
  try {
    const dateStr = new Intl.DateTimeFormat('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(dateObj);
    const timeStr = new Intl.DateTimeFormat('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(dateObj);
    return { dateStr, timeStr };
  } catch {
    return { dateStr: dateObj.toLocaleDateString(), timeStr: dateObj.toLocaleTimeString() };
  }
}

function getTxMeta(type: WalletTxType): {
  label: string;
  isDebit: boolean;
  badgeClass: string;
  iconBgClass: string;
  icon: 'reward' | 'entry' | 'refund' | 'admin_credit' | 'admin_deduct';
} {
  switch (type) {
    case 'MatchReward':
    case 'Prize':
      return {
        label: 'Match Reward',
        isDebit: false,
        badgeClass: 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300',
        iconBgClass: 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300',
        icon: 'reward',
      };
    case 'EntryFee':
      return {
        label: 'Entry Deduction',
        isDebit: true,
        badgeClass: 'bg-amber-500/15 border-amber-500/35 text-amber-300',
        iconBgClass: 'bg-amber-500/15 border-amber-500/35 text-amber-300',
        icon: 'entry',
      };
    case 'Refund':
      return {
        label: 'Entry Refund',
        isDebit: false,
        badgeClass: 'bg-blue-500/15 border-blue-500/35 text-blue-300',
        iconBgClass: 'bg-blue-500/15 border-blue-500/35 text-blue-300',
        icon: 'refund',
      };
    case 'AdminCorrection':
      return {
        label: 'Admin Correction',
        isDebit: true,
        badgeClass: 'bg-red-500/15 border-red-500/35 text-red-300',
        iconBgClass: 'bg-red-500/15 border-red-500/35 text-red-300',
        icon: 'admin_deduct',
      };
    case 'AdminCredit':
    case 'Adjustment':
    default:
      return {
        label: 'Admin Credit',
        isDebit: false,
        badgeClass: 'bg-violet-500/15 border-violet-500/35 text-violet-300',
        iconBgClass: 'bg-violet-500/15 border-violet-500/35 text-violet-300',
        icon: 'admin_credit',
      };
  }
}

export const WalletView: React.FC<WalletViewProps> = ({ onGoToRegister }) => {
  const {
    user,
    userProfile,
    walletBalance,
    walletTransactions,
    signInWithGoogle,
    authBusy,
  } = useArena();

  const [txFilter, setTxFilter] = useState<TxFilter>('all');

  const stats = useMemo(() => {
    let rewardsEarned = 0;
    let entryCoinsSpent = 0;
    let adminCredits = 0;
    let refundedCoins = 0;

    for (const tx of walletTransactions) {
      const amt = Number(tx.amount) || 0;
      if (tx.type === 'MatchReward' || tx.type === 'Prize') {
        rewardsEarned += amt;
      } else if (tx.type === 'EntryFee') {
        entryCoinsSpent += amt;
      } else if (tx.type === 'Refund') {
        refundedCoins += amt;
      } else if (tx.type === 'AdminCredit' || tx.type === 'Adjustment') {
        adminCredits += amt;
      }
    }

    return { rewardsEarned, entryCoinsSpent, adminCredits, refundedCoins };
  }, [walletTransactions]);

  const sortedTransactions = useMemo(() => {
    const list = [...walletTransactions];
    list.sort((a, b) => extractTimestampMs(b.createdAt) - extractTimestampMs(a.createdAt));
    return list;
  }, [walletTransactions]);

  const filteredTransactions = useMemo(() => {
    if (txFilter === 'rewards') {
      return sortedTransactions.filter((t) => t.type === 'MatchReward' || t.type === 'Prize');
    }
    if (txFilter === 'entries') {
      return sortedTransactions.filter((t) => t.type === 'EntryFee');
    }
    if (txFilter === 'refunds') {
      return sortedTransactions.filter((t) => t.type === 'Refund');
    }
    if (txFilter === 'admin') {
      return sortedTransactions.filter(
        (t) =>
          t.type === 'AdminCredit' ||
          t.type === 'AdminCorrection' ||
          t.type === 'Adjustment',
      );
    }
    return sortedTransactions;
  }, [sortedTransactions, txFilter]);

  if (!user) {
    return (
      <div className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-8 text-center space-y-4 max-w-lg mx-auto">
        <div className="w-14 h-14 rounded-2xl bg-amber-500/15 border border-amber-500/35 text-amber-300 flex items-center justify-center mx-auto">
          <Coins className="w-7 h-7" />
        </div>
        <h1 className="font-display text-3xl font-bold text-white">Virtual Coins Wallet</h1>
        <p className="text-sm text-slate-400">
          Sign in with Google to access your personal Virtual Coins wallet, track match rewards, and review your complete coin transaction history.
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

  return (
    <div className="space-y-8">
      {/* Top Hero Balance & Platform Rules */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 bg-[#0D101B] border border-amber-500/35 rounded-2xl p-6 flex flex-col justify-between gap-6 esports-glow-blue">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-amber-300">
                <Sparkles className="w-3.5 h-3.5" />
                <span>DEENEX Virtual Coins Wallet</span>
              </div>
              <div className="flex items-baseline gap-2.5 flex-wrap">
                <h1 className="font-display text-4xl sm:text-5xl font-extrabold text-white tabular-nums font-mono">
                  {walletBalance.toLocaleString()}
                </h1>
                <span className="font-display text-xl sm:text-2xl font-bold text-amber-300">
                  Coins
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Player:{' '}
                <strong className="text-slate-200">
                  {userProfile?.ign || userProfile?.displayName || user.displayName || 'Arena Player'}
                </strong>
                {userProfile?.ffUid ? (
                  <span className="font-mono text-slate-400"> · UID {userProfile.ffUid}</span>
                ) : null}
              </p>
            </div>

            <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-500/35 text-amber-300 flex items-center justify-center shrink-0">
              <Coins className="w-6 h-6" />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-slate-800/80">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs flex-1 min-w-[240px]">
              <div>
                <p className="text-slate-400">Match Rewards</p>
                <p className="font-mono text-sm font-bold text-emerald-300 tabular-nums mt-0.5">
                  +{stats.rewardsEarned.toLocaleString()} Coins
                </p>
              </div>
              <div>
                <p className="text-slate-400">Entry Deductions</p>
                <p className="font-mono text-sm font-bold text-amber-300 tabular-nums mt-0.5">
                  -{stats.entryCoinsSpent.toLocaleString()} Coins
                </p>
              </div>
              <div>
                <p className="text-slate-400">Admin Credits</p>
                <p className="font-mono text-sm font-bold text-violet-300 tabular-nums mt-0.5">
                  +{stats.adminCredits.toLocaleString()} Coins
                </p>
              </div>
              <div>
                <p className="text-slate-400">Entry Refunds</p>
                <p className="font-mono text-sm font-bold text-blue-300 tabular-nums mt-0.5">
                  +{stats.refundedCoins.toLocaleString()} Coins
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onGoToRegister}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              Join a Tournament
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 bg-[#0D101B] border border-slate-800/90 rounded-2xl p-6 flex flex-col justify-between gap-4">
          <div className="flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-blue-400 shrink-0 mt-0.5" />
            <div className="space-y-1.5">
              <h2 className="font-display text-xl font-bold text-white">
                100% Free Tournament Coins
              </h2>
              <p className="text-xs text-slate-400 leading-relaxed">
                DEENEX ESPORTS is a free competitive platform. Virtual Coins are used strictly for in-app tournament entries and leaderboard rewards — no real-money deposits, coin purchases, or bank withdrawals exist.
              </p>
              <p className="text-xs text-slate-400 leading-relaxed">
                Coins are deducted atomically only upon successful tournament registration and credited automatically when admins award match winners.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 pt-3 border-t border-slate-800/80 text-xs">
            <div className="bg-[#070910] border border-slate-800 rounded-xl px-3 py-2.5">
              <p className="text-[11px] text-slate-400">Wallet Security</p>
              <p className="font-semibold text-emerald-300 mt-0.5">Protected Ledger</p>
            </div>
            <div className="bg-[#070910] border border-slate-800 rounded-xl px-3 py-2.5">
              <p className="text-[11px] text-slate-400">Transactions</p>
              <p className="font-mono font-semibold text-white tabular-nums mt-0.5">
                {walletTransactions.length} Recorded
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Full Transaction History */}
      <section className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <WalletIcon className="w-5 h-5 text-blue-400" />
            <div>
              <h2 className="font-display text-2xl font-bold text-white">
                Coin Transaction History
              </h2>
              <p className="text-xs text-slate-400">
                Complete ledger of tournament entry deductions, winner rewards, refunds, and admin credits.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 p-1 bg-[#070910] border border-slate-800 rounded-xl overflow-x-auto">
            {(
              [
                { key: 'all', label: 'All' },
                { key: 'rewards', label: 'Rewards' },
                { key: 'entries', label: 'Entry Fees' },
                { key: 'refunds', label: 'Refunds' },
                { key: 'admin', label: 'Admin' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setTxFilter(tab.key)}
                className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  txFilter === tab.key
                    ? 'bg-gradient-to-r from-blue-600 to-violet-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {filteredTransactions.length === 0 ? (
          <div className="bg-[#070910] border border-slate-800/80 rounded-2xl p-10 text-center space-y-2.5">
            <Coins className="w-9 h-9 text-slate-600 mx-auto" />
            <p className="text-sm font-semibold text-white">No coin transactions yet</p>
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              Join free or coin-entry tournaments, or win matches to see every coin credit and deduction recorded here with exact date and time.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredTransactions.map((tx: WalletTransaction) => {
              const meta = getTxMeta(tx.type);
              const { dateStr, timeStr } = formatDateAndTime(tx.createdAt);

              return (
                <div
                  key={tx.id}
                  className="bg-[#070910] border border-slate-800/90 hover:border-slate-700/90 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors"
                >
                  <div className="flex items-start sm:items-center gap-3.5 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${meta.iconBgClass}`}
                    >
                      {meta.icon === 'reward' ? (
                        <Trophy className="w-4 h-4" />
                      ) : meta.icon === 'entry' ? (
                        <ArrowUpRight className="w-4 h-4" />
                      ) : meta.icon === 'refund' ? (
                        <RotateCcw className="w-4 h-4" />
                      ) : meta.icon === 'admin_deduct' ? (
                        <Shield className="w-4 h-4" />
                      ) : (
                        <ArrowDownLeft className="w-4 h-4" />
                      )}
                    </div>

                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold ${meta.badgeClass}`}
                        >
                          {meta.label}
                        </span>
                        <span className="text-[11px] text-slate-400 inline-flex items-center gap-1">
                          <Calendar className="w-3 h-3 text-slate-500" />
                          {dateStr}
                        </span>
                        <span className="text-[11px] text-slate-400 inline-flex items-center gap-1 font-mono">
                          <Clock className="w-3 h-3 text-slate-500" />
                          {timeStr}
                        </span>
                      </div>
                      <p className="text-sm font-semibold text-white truncate">{tx.title}</p>
                    </div>
                  </div>

                  <div className="flex sm:flex-col items-center sm:items-end justify-between gap-1 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-800/70">
                    <p
                      className={`font-mono text-base font-bold tabular-nums ${
                        meta.isDebit ? 'text-amber-300' : 'text-emerald-300'
                      }`}
                    >
                      {meta.isDebit ? '-' : '+'}
                      {Number(tx.amount || 0).toLocaleString()} Coins
                    </p>
                    <p className="text-[11px] font-mono text-slate-400 tabular-nums">
                      Balance: {Number(tx.balanceAfter || 0).toLocaleString()} Coins
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
