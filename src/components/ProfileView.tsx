import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  BadgeCheck,
  BellRing,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Coins,
  Copy,
  Crown,
  Edit3,
  ExternalLink,
  Gift,
  Headphones,
  History,
  LogOut,
  Settings,
  Shield,
  Sparkles,
  Swords,
  Trophy,
  UserPlus,
  Users,
  Wallet,
  XCircle,
} from 'lucide-react';
import { ASSETS } from '../firebase';
import { useArena } from '../context/ArenaContext';
import { COSMETIC_CATALOG, formatRankName } from '../utils/rankEngine';
import { summarizePlayerReferrals } from '../utils/referralEngine';
import { getSupportAnchorProps } from '../utils/supportLink';
import { BannerImage } from './BannerImage';
import { PWAInstallButton } from './PWAInstallButton';
import { RankedAvatar, RankEmblem, RankNameplate } from './RankEmblem';

export const PROFILE_ESSENTIAL_MENU_ITEMS = [
  'Edit Profile',
  'My Wallet',
  'Transaction History',
  'My Referrals',
  'My Achievements',
  'Customer Support',
  'Settings',
  'Logout',
] as const;

interface ProfileViewProps {
  onOpenAdmin: () => void;
  onEnterLobby: (tournamentId: string) => void;
  onGoToWallet: () => void;
  onGoToTransactionHistory?: () => void;
  onGoToReferrals?: () => void;
  onGoToMissions?: () => void;
  onGoToRanks?: () => void;
  onGoToRivals?: () => void;
  onGoToGuidelines?: () => void;
}

const UID_REGEX = /^(|[0-9]{8,12})$/;

export const ProfileView: React.FC<ProfileViewProps> = ({
  onOpenAdmin,
  onEnterLobby,
  onGoToWallet,
  onGoToTransactionHistory,
  onGoToReferrals,
  onGoToMissions,
  onGoToRanks,
  onGoToRivals,
  onGoToGuidelines,
}) => {
  const {
    user,
    isAdmin,
    userProfile,
    myRankProfile,
    walletBalance,
    userContact,
    notificationPref,
    pushPermission,
    tournaments,
    myRegistrations,
    myReferralCode,
    myReferrals,
    myRivalries,
    evaluatedMissions,
    playerXp,
    playerLevelInfo,
    signInWithGoogle,
    logout,
    updateUserProfile,
    enablePushReminders,
    disablePushReminders,
    sendTestPushReminder,
    showToast,
    authBusy,
  } = useArena();

  const isPushEnabled =
    pushPermission === 'granted' && (notificationPref ? notificationPref.pushEnabled : true);

  const [activePanel, setActivePanel] = useState<'none' | 'edit' | 'achievements' | 'settings'>('none');
  const panelRef = useRef<HTMLDivElement | null>(null);

  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [ign, setIgn] = useState('');
  const [ffUid, setFfUid] = useState('');
  const [phone, setPhone] = useState('');
  const [photoURL, setPhotoURL] = useState(ASSETS.defaultAvatar);
  const [saving, setSaving] = useState(false);
  const [copiedId, setCopiedId] = useState(false);

  useEffect(() => {
    if (userProfile) {
      setDisplayName(userProfile.displayName || '');
      setUsername(userProfile.username || '');
      setIgn(userProfile.ign || '');
      setFfUid(userProfile.ffUid || '');
      setPhotoURL(userProfile.photoURL || ASSETS.defaultAvatar);
    }
    if (userContact) {
      setPhone(userContact.phone || '');
    }
  }, [userProfile, userContact]);

  const referralSummary = useMemo(
    () => summarizePlayerReferrals(myReferrals),
    [myReferrals],
  );

  const dailyMissionStats = useMemo(() => {
    const daily = evaluatedMissions.filter((m) => m.mission.frequency === 'daily');
    const completedOrClaimed = daily.filter((m) => m.isCompleted || m.isClaimed).length;
    const readyToClaim = evaluatedMissions.filter((m) => m.isCompleted && !m.isClaimed);
    const availableCoins = readyToClaim.reduce((acc, m) => acc + (m.mission.rewardCoins || 0), 0);
    const availableXp = readyToClaim.reduce((acc, m) => acc + (m.mission.rewardXp || 0), 0);
    const total = daily.length;
    const progressPct = total > 0 ? Math.round((completedOrClaimed / total) * 100) : 0;
    return {
      total,
      completedOrClaimed,
      readyCount: readyToClaim.length,
      availableCoins,
      availableXp,
      progressPct,
    };
  }, [evaluatedMissions]);

  const matchHistory = useMemo(() => {
    return myRegistrations.map((reg) => {
      const t = tournaments.find((item) => item.id === reg.tournamentId);
      return {
        reg,
        tournamentStatus: t?.status || 'Upcoming',
        matchDate: t?.matchDate || 'Scheduled',
        mapName: t?.mapName || 'Bermuda',
      };
    });
  }, [myRegistrations, tournaments]);

  const unlockedBadges = useMemo(() => {
    const ids = new Set<string>([
      ...(myRankProfile?.unlockedBadges || []),
      ...(myRankProfile?.seasonalBadges || []),
    ]);
    return Array.from(ids).map((id) => {
      const found = COSMETIC_CATALOG.find((c) => c.id === id);
      return {
        id,
        name: found ? found.name : id.replace(/^badge_/, '').replace(/_/g, ' ').toUpperCase(),
      };
    });
  }, [myRankProfile]);

  const togglePanel = (panel: 'edit' | 'achievements' | 'settings') => {
    setActivePanel((prev) => {
      const next = prev === panel ? 'none' : panel;
      if (next !== 'none') {
        requestAnimationFrame(() => {
          panelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        });
      }
      return next;
    });
  };

  const handleCopyUid = async (val: string) => {
    if (!val) return;
    try {
      await navigator.clipboard.writeText(val);
      setCopiedId(true);
      showToast('Player ID copied.', 'success');
      setTimeout(() => setCopiedId(false), 1600);
    } catch {
      showToast('Copy failed.', 'error');
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) {
      showToast('Player name is required.', 'error');
      return;
    }
    if (!UID_REGEX.test(ffUid.trim())) {
      showToast('Free Fire UID must be 8 to 12 digits (or left blank).', 'error');
      return;
    }
    setSaving(true);
    try {
      await updateUserProfile({
        displayName: displayName.trim(),
        username: username.trim(),
        ign: ign.trim(),
        ffUid: ffUid.trim(),
        photoURL: photoURL.trim() || ASSETS.defaultAvatar,
        phone: phone.trim(),
      });
      setActivePanel('none');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save profile.';
      showToast(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  if (!user) {
    return (
      <div className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-8 text-center space-y-4 max-w-lg mx-auto">
        <div className="w-16 h-16 rounded-2xl overflow-hidden border border-slate-700 mx-auto">
          <BannerImage
            src={ASSETS.defaultAvatar}
            alt="Player Avatar"
            className="w-full h-full object-cover"
          />
        </div>
        <h1 className="font-display text-3xl font-bold text-white">Player Profile</h1>
        <p className="text-sm text-slate-400">
          Sign in with Google to track your competitive rank, daily missions, referrals, and DNex Coins wallet.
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

  const deenexPlayerCode = user.uid.slice(0, 10).toUpperCase();
  const verifiedWinsCount = myRankProfile?.verifiedWins ?? userProfile?.totalWins ?? 0;

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* 1. PROFILE HEADER */}
      <section className="bg-gradient-to-br from-[#0F1426] via-[#0D101B] to-[#130E22] border border-slate-800/90 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <RankedAvatar
              photoURL={userProfile?.photoURL || user.photoURL || ASSETS.defaultAvatar}
              alt={userProfile?.displayName || 'Player'}
              frameId={myRankProfile?.equippedFrame}
              sizeClass="w-16 h-16 sm:w-20 sm:h-20"
            />
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <RankNameplate
                  name={userProfile?.displayName || user.displayName || 'Arena Player'}
                  nameplateId={myRankProfile?.equippedNameplate}
                  tier={myRankProfile?.tier}
                />
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold border ${
                    user.emailVerified
                      ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                      : 'bg-amber-500/15 border-amber-500/35 text-amber-300'
                  }`}
                >
                  <BadgeCheck className="w-3 h-3" />
                  {user.emailVerified ? 'Verified' : 'Unverified'}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-400">
                {userProfile?.username && (
                  <span className="font-mono text-blue-300">@{userProfile.username}</span>
                )}
                <span>
                  IGN: <strong className="text-slate-200">{userProfile?.ign || 'Not set'}</strong>
                </span>
                <span className="text-slate-600">·</span>
                <span className="font-mono tabular-nums">
                  FF UID: <strong className="text-blue-300">{userProfile?.ffUid || 'Unlinked'}</strong>
                </span>
              </div>

              <div className="flex items-center gap-2 text-[11px] text-slate-400">
                <span className="font-mono">
                  ID: <strong className="text-slate-200">{deenexPlayerCode}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyUid(deenexPlayerCode)}
                  className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
                  aria-label="Copy DeeNex Player ID"
                >
                  {copiedId ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => togglePanel('edit')}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5 text-blue-300" />
              Edit Profile
            </button>
            {onGoToRivals && (
              <button
                type="button"
                onClick={onGoToRivals}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-[#0B1020] hover:bg-[#131932] border border-violet-500/40 text-violet-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Swords className="w-3.5 h-3.5 text-violet-400" />
                Rivals ({myRivalries.length}/3)
              </button>
            )}
            {isAdmin && (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 esports-glow-blue cursor-pointer"
              >
                <Shield className="w-3.5 h-3.5" />
                Admin Panel
              </button>
            )}
          </div>
        </div>
      </section>

      {/* 2. PLAYER SUMMARY */}
      <section className="space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <button
            type="button"
            onClick={onGoToRanks}
            className="bg-[#0D101B] hover:border-violet-500/45 border border-slate-800/90 rounded-2xl p-4 sm:p-5 text-left transition-colors cursor-pointer flex items-center justify-between gap-3"
          >
            <div>
              <p className="text-xs text-slate-400">Current Rank</p>
              <p className="font-display text-lg font-bold text-white mt-0.5">
                {myRankProfile
                  ? formatRankName(
                      myRankProfile.tier,
                      myRankProfile.division,
                      myRankProfile.legendRankPosition,
                    )
                  : 'IRON V'}
              </p>
              <p className="text-[11px] font-mono text-violet-300 tabular-nums mt-0.5">
                {(myRankProfile?.dr ?? 0).toLocaleString()} DR
              </p>
            </div>
            {myRankProfile ? (
              <RankEmblem tier={myRankProfile.tier} division={myRankProfile.division} size="sm" />
            ) : (
              <Crown className="w-7 h-7 text-amber-300 shrink-0" />
            )}
          </button>

          <div className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs text-slate-400">Total Wins</p>
              <p className="font-mono text-2xl sm:text-3xl font-bold text-blue-300 tabular-nums mt-0.5">
                {verifiedWinsCount}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {userProfile?.totalJoined ?? myRegistrations.length} matches entered
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-blue-500/10 border border-blue-500/25 flex items-center justify-center shrink-0">
              <Trophy className="w-5 h-5 text-blue-400" />
            </div>
          </div>

          <button
            type="button"
            onClick={onGoToWallet}
            className="bg-[#0D101B] hover:border-amber-500/45 border border-amber-500/30 rounded-2xl p-4 sm:p-5 text-left transition-colors cursor-pointer flex items-center justify-between gap-3"
          >
            <div>
              <p className="text-xs text-amber-300">DNex Coins Balance</p>
              <p className="font-mono text-2xl sm:text-3xl font-bold text-white tabular-nums mt-0.5">
                {walletBalance.toLocaleString()}
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">Non-monetary demo credits</p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center shrink-0">
              <Coins className="w-5 h-5 text-amber-300" />
            </div>
          </button>
        </div>

        {/* Compact XP & Level Progress Strip */}
        <div className="bg-[#0D101B] border border-slate-800/90 rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 text-xs">
            <Sparkles className="w-4 h-4 text-violet-400 shrink-0" />
            <span className="font-bold text-white">Level {playerLevelInfo.level}</span>
            <span className="text-slate-500">·</span>
            <span className="font-mono text-blue-300 tabular-nums">
              {playerXp.toLocaleString()} Total XP
            </span>
          </div>
          <div className="flex items-center gap-3 flex-1 sm:max-w-xs">
            <div className="flex-1 h-2 rounded-full bg-[#070910] border border-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-blue-500 to-violet-500 transition-all duration-300"
                style={{ width: `${playerLevelInfo.progressPct}%` }}
              />
            </div>
            <span className="text-[11px] font-mono text-slate-400 tabular-nums shrink-0">
              {playerLevelInfo.currentLevelXp}/{playerLevelInfo.nextLevelXp} XP
            </span>
          </div>
        </div>
      </section>

      {/* 3. PROMINENT DAILY MISSIONS SUMMARY CARD */}
      <section className="bg-gradient-to-r from-[#10162E] via-[#0D101B] to-[#180F2D] border border-violet-500/40 rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Gift className="w-5 h-5 text-violet-300" />
              <h2 className="font-display text-xl font-bold text-white">Daily Missions</h2>
              {dailyMissionStats.readyCount > 0 && (
                <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/35 text-[11px] font-semibold text-emerald-300">
                  {dailyMissionStats.readyCount} Ready to Claim
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400">
              <strong className="text-white font-mono tabular-nums">
                {dailyMissionStats.completedOrClaimed}/{dailyMissionStats.total}
              </strong>{' '}
              daily tasks completed ·{' '}
              {dailyMissionStats.readyCount > 0 ? (
                <span className="text-amber-300 font-semibold">
                  +{dailyMissionStats.availableCoins} DNex &amp; +{dailyMissionStats.availableXp} XP waiting!
                </span>
              ) : (
                'Complete daily & weekly challenges for DNex Coins, XP, and badges.'
              )}
            </p>
          </div>

          <button
            type="button"
            onClick={onGoToMissions}
            className="min-h-[44px] px-5 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 hover:brightness-110 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 esports-glow-blue cursor-pointer whitespace-nowrap shrink-0"
          >
            View All Missions
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-1">
          <div className="h-2.5 rounded-full bg-[#070910] border border-slate-800/80 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-blue-500 via-violet-500 to-amber-400 transition-all duration-300"
              style={{ width: `${dailyMissionStats.progressPct}%` }}
            />
          </div>
        </div>
      </section>

      {/* 4. MY REFERRALS ACCESS CARD */}
      <section className="bg-[#0D101B] border border-blue-500/30 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-blue-500/15 border border-blue-500/35 flex items-center justify-center shrink-0">
            <Users className="w-5 h-5 text-blue-300" />
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-lg font-bold text-white">Invite &amp; Earn DNex</h2>
              {myReferralCode && (
                <span className="px-2 py-0.5 rounded-md bg-[#070910] border border-slate-800 font-mono text-[11px] text-blue-300">
                  {myReferralCode}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400 font-mono tabular-nums">
              {referralSummary.totalInvited} Invited · {referralSummary.successful} Verified ·{' '}
              <span className="text-amber-300 font-semibold">
                {referralSummary.coinsEarned.toLocaleString()} DNex Earned
              </span>
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onGoToReferrals}
          className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
        >
          <UserPlus className="w-4 h-4 text-blue-300" />
          Open Referral Center
        </button>
      </section>

      {/* 5. CLEAN 8-ITEM PROFILE MENU */}
      <section className="bg-[#0D101B] border border-slate-800/90 rounded-2xl overflow-hidden divide-y divide-slate-800/70">
        <button
          type="button"
          onClick={() => togglePanel('edit')}
          className="w-full min-h-[54px] px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#12172A]/70 transition-colors cursor-pointer"
        >
          <span className="inline-flex items-center gap-3 text-sm font-semibold text-white">
            <Edit3 className="w-4 h-4 text-blue-400 shrink-0" />
            Edit Profile
          </span>
          <ChevronRight className="w-4 h-4 text-slate-500" />
        </button>

        <button
          type="button"
          onClick={onGoToWallet}
          className="w-full min-h-[54px] px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#12172A]/70 transition-colors cursor-pointer"
        >
          <span className="inline-flex items-center gap-3 text-sm font-semibold text-white">
            <Wallet className="w-4 h-4 text-amber-300 shrink-0" />
            My Wallet
          </span>
          <span className="inline-flex items-center gap-2 text-xs font-mono text-amber-300 tabular-nums">
            {walletBalance.toLocaleString()} DNex
            <ChevronRight className="w-4 h-4 text-slate-500" />
          </span>
        </button>

        <button
          type="button"
          onClick={onGoToTransactionHistory || onGoToWallet}
          className="w-full min-h-[54px] px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#12172A]/70 transition-colors cursor-pointer"
        >
          <span className="inline-flex items-center gap-3 text-sm font-semibold text-white">
            <History className="w-4 h-4 text-blue-400 shrink-0" />
            Transaction History
          </span>
          <ChevronRight className="w-4 h-4 text-slate-500" />
        </button>

        <button
          type="button"
          onClick={onGoToReferrals}
          className="w-full min-h-[54px] px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#12172A]/70 transition-colors cursor-pointer"
        >
          <span className="inline-flex items-center gap-3 text-sm font-semibold text-white">
            <UserPlus className="w-4 h-4 text-violet-400 shrink-0" />
            My Referrals
          </span>
          <span className="inline-flex items-center gap-2 text-xs font-mono text-slate-400 tabular-nums">
            {referralSummary.successful} Verified
            <ChevronRight className="w-4 h-4 text-slate-500" />
          </span>
        </button>

        <button
          type="button"
          onClick={() => togglePanel('achievements')}
          className="w-full min-h-[54px] px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#12172A]/70 transition-colors cursor-pointer"
        >
          <span className="inline-flex items-center gap-3 text-sm font-semibold text-white">
            <Award className="w-4 h-4 text-amber-300 shrink-0" />
            My Achievements
          </span>
          <span className="inline-flex items-center gap-2 text-xs font-mono text-slate-400 tabular-nums">
            {unlockedBadges.length} Badges · {matchHistory.length} Matches
            <ChevronRight className="w-4 h-4 text-slate-500" />
          </span>
        </button>

        <a
          {...getSupportAnchorProps('Customer Support')}
          className="w-full min-h-[54px] px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#12172A]/70 transition-colors cursor-pointer"
        >
          <span className="inline-flex items-center gap-3 text-sm font-semibold text-white">
            <Headphones className="w-4 h-4 text-blue-400 shrink-0" />
            Customer Support
          </span>
          <span className="inline-flex items-center gap-1.5 text-xs text-slate-400">
            Instagram
            <ExternalLink className="w-3.5 h-3.5 text-slate-500" />
          </span>
        </a>

        <button
          type="button"
          onClick={() => togglePanel('settings')}
          className="w-full min-h-[54px] px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#12172A]/70 transition-colors cursor-pointer"
        >
          <span className="inline-flex items-center gap-3 text-sm font-semibold text-white">
            <Settings className="w-4 h-4 text-slate-300 shrink-0" />
            Settings
          </span>
          <ChevronRight className="w-4 h-4 text-slate-500" />
        </button>

        <button
          type="button"
          onClick={() => void logout()}
          className="w-full min-h-[54px] px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-red-950/30 transition-colors cursor-pointer"
        >
          <span className="inline-flex items-center gap-3 text-sm font-semibold text-red-300">
            <LogOut className="w-4 h-4 text-red-400 shrink-0" />
            Logout
          </span>
          <ChevronRight className="w-4 h-4 text-red-400/70" />
        </button>
      </section>

      {/* EXPANDABLE INLINE DRAWERS FOR EDIT PROFILE / ACHIEVEMENTS / SETTINGS */}
      <div ref={panelRef}>
        {activePanel === 'edit' && (
          <form
            onSubmit={(e) => void handleSaveProfile(e)}
            className="bg-[#0D101B] border border-blue-500/40 rounded-2xl p-6 space-y-5"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold text-white">Edit Player Profile</h2>
              <button
                type="button"
                onClick={() => setActivePanel('none')}
                className="text-xs text-slate-400 hover:text-white cursor-pointer"
              >
                Close
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="prof-name" className="block text-xs font-semibold text-slate-300">
                  Player Name
                </label>
                <input
                  id="prof-name"
                  type="text"
                  required
                  maxLength={80}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#070910] border border-slate-800 text-sm text-white focus:outline-none focus:border-blue-500"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="prof-username" className="block text-xs font-semibold text-slate-300">
                  DeeNex Handle (for DNex Transfers)
                </label>
                <input
                  id="prof-username"
                  type="text"
                  maxLength={32}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="e.g. vortex_ff"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#070910] border border-slate-800 text-sm font-mono text-white focus:outline-none focus:border-blue-500"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="prof-ign" className="block text-xs font-semibold text-slate-300">
                  Free Fire IGN
                </label>
                <input
                  id="prof-ign"
                  type="text"
                  maxLength={40}
                  value={ign}
                  onChange={(e) => setIgn(e.target.value)}
                  placeholder="Your In-Game Name"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#070910] border border-slate-800 text-sm text-white focus:outline-none focus:border-blue-500"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="prof-uid" className="block text-xs font-semibold text-slate-300">
                  Free Fire UID (8–12 digits)
                </label>
                <input
                  id="prof-uid"
                  type="text"
                  inputMode="numeric"
                  value={ffUid}
                  onChange={(e) => setFfUid(e.target.value.replace(/\D/g, '').slice(0, 12))}
                  placeholder="e.g. 2148905512"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#070910] border border-slate-800 text-sm font-mono text-white focus:outline-none focus:border-blue-500"
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <label htmlFor="prof-phone" className="block text-xs font-semibold text-slate-300">
                  Mobile Number (Private)
                </label>
                <input
                  id="prof-phone"
                  type="tel"
                  maxLength={24}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 9876543210"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#070910] border border-slate-800 text-sm text-white focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => setPhotoURL(ASSETS.defaultAvatar)}
                className="text-xs text-blue-400 hover:text-blue-300 cursor-pointer"
              >
                Use DEENEX Tactical Avatar
              </button>
              {user.photoURL && (
                <button
                  type="button"
                  onClick={() => setPhotoURL(user.photoURL || ASSETS.defaultAvatar)}
                  className="text-xs text-slate-400 hover:text-slate-200 cursor-pointer"
                >
                  Use Google Photo
                </button>
              )}
            </div>

            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setActivePanel('none')}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-800 text-xs font-semibold text-slate-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[44px] px-5 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 text-xs font-semibold text-white cursor-pointer"
              >
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        )}

        {activePanel === 'achievements' && (
          <div className="bg-[#0D101B] border border-amber-500/35 rounded-2xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Award className="w-5 h-5 text-amber-300" />
                <h2 className="font-display text-xl font-bold text-white">
                  Achievements, Badges &amp; Match History
                </h2>
              </div>
              {onGoToRanks && (
                <button
                  type="button"
                  onClick={onGoToRanks}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-violet-500/15 hover:bg-violet-500/25 border border-violet-500/40 text-xs font-semibold text-violet-200 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Crown className="w-3.5 h-3.5 text-amber-300" />
                  Open Rank Ladder
                </button>
              )}
            </div>

            {/* Unlocked Badges */}
            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-300">Unlocked Badges &amp; Titles</p>
              {unlockedBadges.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Complete missions and climb competitive tiers to unlock cosmetic badges.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {unlockedBadges.map((b) => (
                    <span
                      key={b.id}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#070910] border border-amber-500/35 text-xs font-semibold text-amber-200"
                    >
                      <Award className="w-3.5 h-3.5 text-amber-300" />
                      {b.name}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Tournament Match History */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-300">Registered Tournaments</p>
                <span className="text-xs font-mono text-slate-400 tabular-nums">
                  {matchHistory.length} Entries
                </span>
              </div>
              {matchHistory.length === 0 ? (
                <p className="text-xs text-slate-500">No tournament entries yet.</p>
              ) : (
                <div className="divide-y divide-slate-800/80 rounded-xl bg-[#070910] border border-slate-800/80 overflow-hidden">
                  {matchHistory.map(({ reg, tournamentStatus, matchDate, mapName }) => (
                    <div
                      key={reg.id || reg.registrationCode}
                      className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                          <span className="font-mono text-blue-300">{reg.registrationCode}</span>
                          <span>·</span>
                          <span>{reg.mode}</span>
                          <span>·</span>
                          <span>{mapName}</span>
                          <span>·</span>
                          <span>{matchDate}</span>
                        </div>
                        <p className="text-sm font-semibold text-white">{reg.tournamentTitle}</p>
                      </div>

                      <div className="flex items-center gap-3">
                        <div className="text-right">
                          {reg.status === 'Approved' ? (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Joined
                            </span>
                          ) : reg.status === 'Rejected' ? (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-400">
                              <XCircle className="w-3.5 h-3.5" />
                              Removed
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-400">
                              <Clock className="w-3.5 h-3.5" />
                              Pending
                            </span>
                          )}
                          <p className="text-[10px] text-slate-500">{tournamentStatus}</p>
                        </div>

                        <button
                          type="button"
                          onClick={() => onEnterLobby(reg.tournamentId)}
                          className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white whitespace-nowrap cursor-pointer"
                        >
                          Match Lobby
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {activePanel === 'settings' && (
          <div className="bg-[#0D101B] border border-slate-700/90 rounded-2xl p-5 sm:p-6 space-y-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Settings className="w-5 h-5 text-blue-400" />
                <h2 className="font-display text-xl font-bold text-white">App &amp; Match Settings</h2>
              </div>
              <button
                type="button"
                onClick={() => setActivePanel('none')}
                className="text-xs text-slate-400 hover:text-white cursor-pointer"
              >
                Close
              </button>
            </div>

            <div className="p-4 rounded-xl bg-[#070910] border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <BellRing className="w-5 h-5 text-blue-400 shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-semibold text-white">
                    5-Minute Pre-Match Push Notifications
                  </p>
                  <p className="text-xs text-slate-400">
                    {pushPermission === 'denied'
                      ? 'Browser notifications are blocked in site settings.'
                      : isPushEnabled
                        ? 'Active — alerts trigger 5 minutes before joined matches.'
                        : 'Enable browser alerts before match kickoff.'}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {isPushEnabled ? (
                  <button
                    type="button"
                    onClick={() => void disablePushReminders()}
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 cursor-pointer"
                  >
                    Pause Alerts
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void enablePushReminders()}
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 text-xs font-semibold text-white cursor-pointer"
                  >
                    Enable Alerts
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void sendTestPushReminder()}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-blue-500/15 hover:bg-blue-500/25 border border-blue-500/30 text-xs font-semibold text-blue-200 cursor-pointer"
                >
                  Test Alert
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <PWAInstallButton variant="card" />
              {onGoToGuidelines && (
                <button
                  type="button"
                  onClick={onGoToGuidelines}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 inline-flex items-center gap-2 cursor-pointer"
                >
                  <BookOpen className="w-4 h-4 text-blue-400" />
                  Beginner Guidelines &amp; Rules
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
