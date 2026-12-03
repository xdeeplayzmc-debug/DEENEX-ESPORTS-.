import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Coins,
  Copy,
  Gift,
  Link2,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  UserPlus,
  Users,
  Wallet,
  XCircle,
} from 'lucide-react';
import { useArena } from '../context/ArenaContext';
import {
  buildReferralShareLink,
  detectReferralAttributionSource,
  summarizePlayerReferrals,
} from '../utils/referralEngine';

interface ReferralCenterViewProps {
  onBackToProfile?: () => void;
  onGoToWallet?: () => void;
}

function formatDateTime(ts: unknown): string {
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
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toLocaleDateString();
  }
}

function getAttributionLabel(source: string): string {
  switch (source) {
    case 'play_install_referrer':
      return 'Play Install Referrer';
    case 'pwa_link':
      return 'Installed PWA Link';
    default:
      return 'Web Referral Link';
  }
}

export const ReferralCenterView: React.FC<ReferralCenterViewProps> = ({
  onBackToProfile,
  onGoToWallet,
}) => {
  const {
    user,
    referralConfig,
    myReferralCode,
    myReferrals,
    myReferredBy,
    referralTransactions,
    signInWithGoogle,
    authBusy,
    showToast,
  } = useArena();

  const [copiedKey, setCopiedKey] = useState<'code' | 'link' | null>(null);
  const [sharing, setSharing] = useState(false);

  const shareLink = useMemo(
    () => buildReferralShareLink(myReferralCode),
    [myReferralCode],
  );
  const summary = useMemo(
    () => summarizePlayerReferrals(myReferrals),
    [myReferrals],
  );
  const localAttr = useMemo(() => detectReferralAttributionSource(), []);

  const copyToClipboard = async (text: string, key: 'code' | 'link', label: string) => {
    if (!text) return;
    let ok = false;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text);
        ok = true;
      }
    } catch {
      ok = false;
    }
    if (!ok) {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.top = '-9999px';
        document.body.appendChild(ta);
        ta.select();
        ok = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        ok = false;
      }
    }
    if (ok) {
      setCopiedKey(key);
      showToast(`${label} copied to clipboard.`, 'success');
      setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1800);
    } else {
      showToast('Clipboard access blocked. Please copy manually.', 'error');
    }
  };

  const handleNativeShare = async () => {
    if (!shareLink) return;
    setSharing(true);
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({
          title: 'Join DeeNex Esports',
          text: `Use my referral code ${myReferralCode} on DeeNex Esports and compete in Free Fire tournaments!`,
          url: shareLink,
        });
        showToast('Referral link shared.', 'success');
        return;
      }
      await copyToClipboard(shareLink, 'link', 'Referral link');
    } catch (err) {
      const name = (err as { name?: string })?.name;
      if (name !== 'AbortError') {
        await copyToClipboard(shareLink, 'link', 'Referral link');
      }
    } finally {
      setSharing(false);
    }
  };

  if (!user) {
    return (
      <div className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-8 text-center space-y-4 max-w-lg mx-auto">
        <UserPlus className="w-10 h-10 text-blue-400 mx-auto" />
        <h1 className="font-display text-3xl font-bold text-white">DeeNex Referral Center</h1>
        <p className="text-sm text-slate-400">
          Sign in with Google to generate your unique referral code, invite friends, and earn verified DNex Coins + XP rewards.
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
    <div className="space-y-6">
      {/* Top Bar */}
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
              Referral Center
            </h1>
            <p className="text-xs text-slate-400">
              Invite new players and earn{' '}
              <span className="text-amber-300 font-semibold tabular-nums">
                +{referralConfig.rewardCoins} DNex Coins
              </span>{' '}
              &amp;{' '}
              <span className="text-blue-300 font-semibold tabular-nums">
                +{referralConfig.rewardXp} XP
              </span>{' '}
              per verified signup.
            </p>
          </div>
        </div>

        {onGoToWallet && (
          <button
            type="button"
            onClick={onGoToWallet}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white inline-flex items-center gap-2 cursor-pointer"
          >
            <Wallet className="w-4 h-4 text-amber-300" />
            DNex Wallet
          </button>
        )}
      </div>

      {/* Share Hero Card */}
      <section className="bg-gradient-to-br from-[#0E1326] via-[#0D101B] to-[#150E26] border border-blue-500/35 rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-blue-300">
              <Gift className="w-4 h-4 text-violet-400" />
              <span>Your Unique Invite Handle</span>
              {!referralConfig.isActive && (
                <span className="px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/40 text-amber-300 text-[10px]">
                  Paused by Admin
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400 max-w-xl">
              Share your link with new players. Once their account passes verification, your DNex Coins wallet is credited automatically.
            </p>
          </div>

          <div className="flex items-center gap-2 bg-[#070910] border border-slate-800 rounded-xl px-4 py-2.5 shrink-0">
            <div>
              <p className="text-[10px] uppercase tracking-wider text-slate-500">Referral Code</p>
              <p className="font-mono text-lg font-extrabold tracking-widest text-white select-all">
                {myReferralCode || 'LOADING'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void copyToClipboard(myReferralCode, 'code', 'Referral code')}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg bg-slate-800 hover:bg-slate-700 text-blue-300 cursor-pointer"
              aria-label="Copy referral code"
            >
              {copiedKey === 'code' ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Shareable Link Box */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <div className="flex-1 min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#070910] border border-slate-800 flex items-center gap-2 overflow-hidden">
            <Link2 className="w-4 h-4 text-slate-500 shrink-0" />
            <span className="text-xs font-mono text-slate-200 truncate select-all">
              {shareLink}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void copyToClipboard(shareLink, 'link', 'Referral link')}
              className="flex-1 sm:flex-none min-h-[44px] px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
            >
              {copiedKey === 'link' ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
              {copiedKey === 'link' ? 'Copied' : 'Copy Link'}
            </button>
            <button
              type="button"
              onClick={() => void handleNativeShare()}
              disabled={sharing}
              className="flex-1 sm:flex-none min-h-[44px] px-5 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 hover:brightness-110 text-xs font-semibold text-white inline-flex items-center justify-center gap-2 esports-glow-blue cursor-pointer whitespace-nowrap"
            >
              <Share2 className="w-4 h-4" />
              {sharing ? 'Sharing...' : 'Share'}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/80 text-[11px] text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            Active Channel: <strong className="text-slate-200">{localAttr.label}</strong>
          </span>
          <span>
            Web/PWA opens capture <code className="text-blue-300">?ref=CODE</code> automatically; Play Store APK wrapper uses Play Install Referrer when installed.
          </span>
        </div>
      </section>

      {/* Referral KPIs */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-4 sm:p-5">
          <p className="text-xs text-slate-400">Total Invited</p>
          <p className="font-mono text-2xl sm:text-3xl font-bold text-white tabular-nums mt-1">
            {summary.totalInvited}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">New accounts attributed</p>
        </div>
        <div className="bg-[#0D101B] border border-emerald-500/30 rounded-2xl p-4 sm:p-5">
          <p className="text-xs text-emerald-300">Successful Referrals</p>
          <p className="font-mono text-2xl sm:text-3xl font-bold text-emerald-300 tabular-nums mt-1">
            {summary.successful}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">Verified &amp; rewarded</p>
        </div>
        <div className="bg-[#0D101B] border border-amber-500/30 rounded-2xl p-4 sm:p-5">
          <p className="text-xs text-amber-300">Pending Referrals</p>
          <p className="font-mono text-2xl sm:text-3xl font-bold text-amber-300 tabular-nums mt-1">
            {summary.pending}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            {summary.rejectedOrExpired > 0
              ? `${summary.rejectedOrExpired} rejected/expired`
              : 'Awaiting eligibility check'}
          </p>
        </div>
        <div className="bg-[#0D101B] border border-violet-500/35 rounded-2xl p-4 sm:p-5">
          <p className="text-xs text-violet-300">Coins Earned</p>
          <p className="font-mono text-2xl sm:text-3xl font-bold text-white tabular-nums mt-1">
            {summary.coinsEarned.toLocaleString()}
          </p>
          <p className="text-[11px] text-amber-300/90 mt-1 inline-flex items-center gap-1">
            <Coins className="w-3 h-3" />
            DNex Demo Credits
          </p>
        </div>
      </section>

      {/* If User Was Referred Banner */}
      {myReferredBy && (
        <section className="bg-[#0D101B] border border-blue-500/35 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-blue-300">
                Referred by {myReferredBy.referrerName} ({myReferredBy.referrerCode})
              </span>
              <span
                className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                  myReferredBy.status === 'Successful'
                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/35'
                    : myReferredBy.status === 'Pending'
                      ? 'bg-amber-500/15 text-amber-300 border border-amber-500/35'
                      : 'bg-red-500/15 text-red-300 border border-red-500/35'
                }`}
              >
                {myReferredBy.status}
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Complete your eligibility checklist below so {myReferredBy.referrerName} receives their verified referral bonus.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <span
              className={`px-2.5 py-1 rounded-lg border ${
                myReferredBy.eligibilityChecks.emailVerified
                  ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-300'
                  : 'bg-slate-900 border-slate-800 text-slate-400'
              }`}
            >
              Email {myReferredBy.eligibilityChecks.emailVerified ? '✓' : 'Pending'}
            </span>
            <span
              className={`px-2.5 py-1 rounded-lg border ${
                myReferredBy.eligibilityChecks.profileCompleted
                  ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-300'
                  : 'bg-slate-900 border-slate-800 text-slate-400'
              }`}
            >
              IGN + UID {myReferredBy.eligibilityChecks.profileCompleted ? '✓' : 'Pending'}
            </span>
            {referralConfig.requireTournamentJoin && (
              <span
                className={`px-2.5 py-1 rounded-lg border ${
                  myReferredBy.eligibilityChecks.tournamentJoined
                    ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-300'
                    : 'bg-slate-900 border-slate-800 text-slate-400'
                }`}
              >
                Match Join {myReferredBy.eligibilityChecks.tournamentJoined ? '✓' : 'Pending'}
              </span>
            )}
          </div>
        </section>
      )}

      {/* Eligibility & Anti-Abuse Policy */}
      <section className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-violet-400" />
          <h2 className="font-display text-lg font-bold text-white">
            Verification Requirements &amp; Fair Play Rules
          </h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-[#070910] border border-slate-800/80 space-y-1">
            <p className="font-semibold text-white">New Accounts Only</p>
            <p className="text-slate-400">
              Existing accounts and self-referrals cannot be attributed. One owner per new account.
            </p>
          </div>
          <div className="p-3 rounded-xl bg-[#070910] border border-slate-800/80 space-y-1">
            <p className="font-semibold text-white">Required Checks</p>
            <p className="text-slate-400">
              {[
                referralConfig.requireEmailVerified && 'Verified Email',
                referralConfig.requireProfileComplete && 'Free Fire IGN + UID',
                referralConfig.requireTournamentJoin && '1 Tournament Join',
              ]
                .filter(Boolean)
                .join(' · ') || 'New Account Verification'}
            </p>
          </div>
          <div className="p-3 rounded-xl bg-[#070910] border border-slate-800/80 space-y-1">
            <p className="font-semibold text-white">Verification Window</p>
            <p className="text-slate-400 tabular-nums">
              Invited player must qualify within {referralConfig.expiryWindowDays} days of signup.
            </p>
          </div>
          <div className="p-3 rounded-xl bg-[#070910] border border-slate-800/80 space-y-1">
            <p className="font-semibold text-white">Daily Safeguard</p>
            <p className="text-slate-400 tabular-nums">
              Up to {referralConfig.maxDailyReferralsPerUser} verified rewards credited per day.
            </p>
          </div>
        </div>
      </section>

      {/* Referral History */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-blue-400" />
            <h2 className="font-display text-xl font-bold text-white">Referral History</h2>
          </div>
          <span className="text-xs font-mono text-slate-400 tabular-nums">
            {myReferrals.length} Invites
          </span>
        </div>

        {myReferrals.length === 0 ? (
          <div className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-8 text-center space-y-2">
            <UserPlus className="w-8 h-8 text-slate-600 mx-auto" />
            <p className="text-sm font-semibold text-slate-200">No referrals yet</p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Copy or share your referral link above. Every new player who joins through your link will appear here with live verification progress.
            </p>
          </div>
        ) : (
          <div className="bg-[#0D101B] border border-slate-800/90 rounded-2xl divide-y divide-slate-800/80 overflow-hidden">
            {myReferrals.map((ref) => {
              const tx = referralTransactions.find((item) => item.referredUid === ref.referredUid);
              return (
                <div
                  key={ref.id}
                  className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-white truncate">
                        {ref.referredName || 'New Player'}
                      </span>
                      {ref.referredIgn && (
                        <span className="text-xs font-mono text-blue-300">
                          IGN: {ref.referredIgn}
                        </span>
                      )}
                      {ref.status === 'Successful' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/35 text-[11px] font-semibold text-emerald-300">
                          <CheckCircle2 className="w-3 h-3" />
                          Successful
                        </span>
                      ) : ref.status === 'Pending' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/35 text-[11px] font-semibold text-amber-300">
                          <Clock className="w-3 h-3" />
                          Pending
                        </span>
                      ) : ref.status === 'Rejected' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-red-500/15 border border-red-500/35 text-[11px] font-semibold text-red-300">
                          <ShieldAlert className="w-3 h-3" />
                          Rejected
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-800 border border-slate-700 text-[11px] font-semibold text-slate-300">
                          <XCircle className="w-3 h-3" />
                          Expired
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-400">
                      <span>{getAttributionLabel(ref.attributionSource)}</span>
                      <span aria-hidden="true">·</span>
                      <span>Joined {formatDateTime(ref.createdAt)}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        Checks:{' '}
                        {ref.eligibilityChecks.emailVerified ? 'Email ✓' : 'Email ○'} ·{' '}
                        {ref.eligibilityChecks.profileCompleted ? 'IGN/UID ✓' : 'IGN/UID ○'}
                        {referralConfig.requireTournamentJoin
                          ? ` · ${ref.eligibilityChecks.tournamentJoined ? 'Match ✓' : 'Match ○'}`
                          : ''}
                      </span>
                    </div>

                    {ref.fraudReason && (
                      <p className="text-[11px] text-red-300/90">{ref.fraudReason}</p>
                    )}
                  </div>

                  <div className="flex sm:flex-col items-center sm:items-end justify-between gap-1 shrink-0">
                    {ref.status === 'Successful' ? (
                      <>
                        <span className="font-mono text-sm font-bold text-emerald-300 tabular-nums">
                          +{(tx?.coinsCredited ?? ref.rewardCoins).toLocaleString()} DNex
                        </span>
                        <span className="text-[11px] font-mono text-blue-300 tabular-nums">
                          +{(tx?.xpCredited ?? ref.rewardXp).toLocaleString()} XP
                        </span>
                      </>
                    ) : (
                      <span className="text-xs font-mono text-slate-400 tabular-nums">
                        {ref.status === 'Pending'
                          ? `Reward: +${ref.rewardCoins} DNex`
                          : 'No payout'}
                      </span>
                    )}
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
