import React, { useEffect, useMemo, useState } from 'react';
import {
  BellRing,
  BookOpen,
  CheckCircle2,
  Clock,
  Coins,
  Crown,
  Edit3,
  Headphones,
  LogOut,
  Shield,
  Trophy,
  User as UserIcon,
  XCircle,
} from 'lucide-react';
import { ASSETS } from '../firebase';
import { useArena } from '../context/ArenaContext';
import { formatRankName } from '../utils/rankEngine';
import { BannerImage } from './BannerImage';
import { PWAInstallButton } from './PWAInstallButton';
import { RankedAvatar, RankEmblem, RankNameplate } from './RankEmblem';
import { SupportButton } from './SupportButton';

interface ProfileViewProps {
  onOpenAdmin: () => void;
  onEnterLobby: (tournamentId: string) => void;
  onGoToWallet: () => void;
  onGoToRanks?: () => void;
  onGoToGuidelines?: () => void;
}

const UID_REGEX = /^(|[0-9]{8,12})$/;

export const ProfileView: React.FC<ProfileViewProps> = ({
  onOpenAdmin,
  onEnterLobby,
  onGoToWallet,
  onGoToRanks,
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

  const [editing, setEditing] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [ign, setIgn] = useState('');
  const [ffUid, setFfUid] = useState('');
  const [phone, setPhone] = useState('');
  const [photoURL, setPhotoURL] = useState(ASSETS.defaultAvatar);
  const [saving, setSaving] = useState(false);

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
      setEditing(false);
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
          Sign in with your Google account to manage your Free Fire UID, Virtual Coins won, match history, and tournament tickets.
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
      {/* Top Profile Header Card */}
      <section className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="flex items-center gap-4 min-w-0">
          <RankedAvatar
            photoURL={userProfile?.photoURL || user.photoURL || ASSETS.defaultAvatar}
            alt={userProfile?.displayName || 'Player'}
            frameId={myRankProfile?.equippedFrame}
            sizeClass="w-20 h-20"
          />
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <RankNameplate
                name={userProfile?.displayName || user.displayName || 'Arena Player'}
                nameplateId={myRankProfile?.equippedNameplate}
                tier={myRankProfile?.tier}
              />
              {myRankProfile && (
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#080B14] border border-violet-500/35">
                  <RankEmblem
                    tier={myRankProfile.tier}
                    division={myRankProfile.division}
                    size="xs"
                  />
                  <span className="text-xs font-semibold text-white">
                    {formatRankName(
                      myRankProfile.tier,
                      myRankProfile.division,
                      myRankProfile.legendRankPosition,
                    )}
                  </span>
                  <span className="text-[11px] font-mono text-blue-300 tabular-nums">
                    {myRankProfile.dr.toLocaleString()} DR
                  </span>
                </div>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400">
              {userProfile?.username && (
                <>
                  <span className="font-mono text-blue-300">@{userProfile.username}</span>
                  <span aria-hidden="true">·</span>
                </>
              )}
              <span>
                IGN:{' '}
                <strong className="text-slate-200">{userProfile?.ign || 'Not set'}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                UID: <strong className="text-blue-300">{userProfile?.ffUid || 'Not linked'}</strong>
              </span>
              {userContact?.email && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="truncate">{userContact.email}</span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {onGoToRanks && (
            <button
              type="button"
              onClick={onGoToRanks}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-violet-500/15 hover:bg-violet-500/25 border border-violet-500/40 text-violet-200 text-xs font-semibold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <Crown className="w-4 h-4 text-amber-300" />
              Competitive Rank
            </button>
          )}
          {isAdmin && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 text-white text-xs font-semibold inline-flex items-center gap-2 esports-glow-blue cursor-pointer whitespace-nowrap"
            >
              <Shield className="w-4 h-4" />
              Admin Dashboard
            </button>
          )}
          <button
            type="button"
            onClick={() => setEditing((v) => !v)}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <Edit3 className="w-4 h-4" />
            {editing ? 'Cancel Edit' : 'Edit Profile'}
          </button>
          {onGoToGuidelines && (
            <button
              type="button"
              onClick={onGoToGuidelines}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <BookOpen className="w-4 h-4 text-blue-400" />
              Guidelines
            </button>
          )}
          <SupportButton label="Support" showExternalIcon />
          <button
            type="button"
            onClick={() => void logout()}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-red-300 text-xs font-semibold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-4 h-4" />
            Logout
          </button>
        </div>
      </section>

      {/* Edit Profile Form */}
      {editing && (
        <form
          onSubmit={(e) => void handleSaveProfile(e)}
          className="bg-[#0D101B] border border-blue-500/40 rounded-2xl p-6 space-y-5"
        >
          <h2 className="font-display text-xl font-bold text-white">Edit Player Profile</h2>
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
                DeeNex Handle (for DNex Coins Transfers)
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
            <div className="space-y-1.5">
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
              onClick={() => setEditing(false)}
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

      {/* Career Stats & Virtual Coin Wallet */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#0D101B] border border-amber-500/35 rounded-2xl p-5 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs text-amber-300">DNex Coins Wallet (Demo)</p>
            <p className="font-mono text-2xl font-bold text-white tabular-nums mt-1">
              {walletBalance.toLocaleString()} DNex
            </p>
          </div>
          <button
            type="button"
            onClick={onGoToWallet}
            className="min-h-[40px] px-3.5 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Coins className="w-3.5 h-3.5 text-amber-300" />
            DNex Wallet
          </button>
        </div>
        <div className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-5">
          <p className="text-xs text-slate-400">Total Tournaments Joined</p>
          <p className="font-mono text-3xl font-bold text-white tabular-nums mt-1">
            {userProfile?.totalJoined ?? myRegistrations.length}
          </p>
        </div>
        <div className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-5">
          <p className="text-xs text-slate-400">Total Wins</p>
          <p className="font-mono text-3xl font-bold text-blue-300 tabular-nums mt-1">
            {userProfile?.totalWins ?? 0}
          </p>
        </div>
        <div className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-5">
          <p className="text-xs text-slate-400">Total DNex Coins Won</p>
          <p className="font-mono text-2xl font-bold text-violet-300 tabular-nums mt-1">
            {(userProfile?.totalEarnings ?? 0).toLocaleString()} DNex
          </p>
        </div>
      </section>

      {/* 5-Minute Match Reminder Settings */}
      <section className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <BellRing className="w-5 h-5 text-blue-400 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <h2 className="text-sm font-semibold text-white">
              5-Minute Pre-Match Push Notifications
            </h2>
            <p className="text-xs text-slate-400">
              {pushPermission === 'denied'
                ? 'Browser notifications are blocked in site settings. In-app match alerts remain active.'
                : isPushEnabled
                  ? 'Active — you will receive a push alert 5 minutes before every registered match starts.'
                  : 'Enable browser push notifications to be alerted 5 minutes before kickoff.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isPushEnabled ? (
            <button
              type="button"
              onClick={() => void disablePushReminders()}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 cursor-pointer whitespace-nowrap"
            >
              Pause Push Alerts
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void enablePushReminders()}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
            >
              Enable Push Alerts
            </button>
          )}
          <button
            type="button"
            onClick={() => void sendTestPushReminder()}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-blue-500/15 hover:bg-blue-500/25 border border-blue-500/30 text-xs font-semibold text-blue-200 cursor-pointer whitespace-nowrap"
          >
            Send Test Alert
          </button>
          <PWAInstallButton variant="card" />
        </div>
      </section>

      {/* Account Settings: Help & Customer Support */}
      <section className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <Headphones className="w-5 h-5 text-blue-400 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <h2 className="text-sm font-semibold text-white">Help &amp; Customer Support</h2>
            <p className="text-xs text-slate-400">
              Need assistance with tournaments, Free Fire UID updates, or DNex Coins? Reach our official @deenex.esports support team on Instagram.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <SupportButton label="Customer Support" showExternalIcon />
          <SupportButton label="Contact Us" variant="primary" showExternalIcon />
        </div>
      </section>

      {/* Match History & Registered Tournaments */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-2xl font-bold tracking-wide text-white">
            Registered Tournaments & Match History
          </h2>
          <span className="text-xs font-mono text-slate-400 tabular-nums">
            {matchHistory.length} Entries
          </span>
        </div>

        {matchHistory.length === 0 ? (
          <div className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-8 text-center space-y-2">
            <Trophy className="w-8 h-8 text-slate-600 mx-auto" />
            <p className="text-sm font-medium text-slate-300">No match history yet</p>
            <p className="text-xs text-slate-500">
              Your registered and completed tournaments will appear here.
            </p>
          </div>
        ) : (
          <div className="bg-[#0D101B] border border-slate-800/90 rounded-2xl divide-y divide-slate-800/80 overflow-hidden">
            {matchHistory.map(({ reg, tournamentStatus, matchDate, mapName }) => (
              <div
                key={reg.id || reg.registrationCode}
                className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                    <span className="font-mono text-blue-300">{reg.registrationCode}</span>
                    <span aria-hidden="true">·</span>
                    <span>{reg.mode}</span>
                    <span aria-hidden="true">·</span>
                    <span>{mapName}</span>
                    <span aria-hidden="true">·</span>
                    <span>{matchDate}</span>
                  </div>
                  <h3 className="text-base font-semibold text-white">{reg.tournamentTitle}</h3>
                </div>

                <div className="flex items-center gap-4">
                  <div className="text-right">
                    {reg.status === 'Approved' ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Approved
                      </span>
                    ) : reg.status === 'Rejected' ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-400">
                        <XCircle className="w-3.5 h-3.5" />
                        Rejected
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-400">
                        <Clock className="w-3.5 h-3.5" />
                        Pending
                      </span>
                    )}
                    <p className="text-[11px] text-slate-500 mt-0.5">{tournamentStatus}</p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onEnterLobby(reg.tournamentId)}
                    className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white whitespace-nowrap cursor-pointer"
                  >
                    Match Lobby
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Admin Portal Access Info */}
      {!isAdmin && (
        <section className="bg-[#0A0D16] border border-slate-800/80 rounded-2xl p-4 flex items-center justify-between gap-3 text-xs text-slate-400">
          <span className="flex items-center gap-2">
            <UserIcon className="w-4 h-4 text-slate-500 shrink-0" />
            Standard Player Account — Administrative controls are restricted to authorized DEENEX ESPORTS staff.
          </span>
        </section>
      )}
    </div>
  );
};
