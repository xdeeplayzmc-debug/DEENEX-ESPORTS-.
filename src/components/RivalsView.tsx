import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  BellRing,
  Check,
  CheckCircle2,
  Copy,
  Crown,
  Eye,
  Flag,
  Search,
  Shield,
  ShieldCheck,
  Sparkles,
  Swords,
  Trash2,
  Trophy,
  UserCheck,
  UserPlus,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useArena } from '../context/ArenaContext';
import {
  PlayerDirectoryEntry,
  RankProfile,
  RivalRelationship,
  WalletNotificationCategory,
} from '../types';
import { formatRankName, getTierDefinition } from '../utils/rankEngine';
import {
  MAX_ACTIVE_RIVALS,
  buildRivalComparison,
  buildRivalLeaderboard,
  getDeeNexPlayerCode,
} from '../utils/rivalEngine';
import { RankEmblem, RankNameplate, RankedAvatar } from './RankEmblem';

type RivalsSubTab = 'rivals' | 'find' | 'leaderboard' | 'alerts';

type SearchCandidate = {
  uid: string;
  playerCode: string;
  displayName: string;
  ign: string;
  username: string;
  photoURL: string;
  isBanned: boolean;
  rankProfile: RankProfile | null;
  activeRivalCount: number;
  blockedBySelf: boolean;
  blockedByTarget: boolean;
};

type InspectedTarget = {
  uid: string;
  directory: PlayerDirectoryEntry | null;
  rankProfile: RankProfile | null;
  activeRivalCount: number;
  blockedBySelf: boolean;
  blockedByTarget: boolean;
};

const REPORT_REASONS = [
  'Cheating / Teaming Suspicion',
  'Harassment / Toxic Behavior',
  'Win Trading / Stat Manipulation',
  'Impersonation / Fake Profile',
  'Other',
] as const;

const RIVAL_NOTIF_CATEGORIES: ReadonlySet<WalletNotificationCategory> = new Set([
  'rival_request',
  'rival_accepted',
  'rival_overtake',
  'rival_rank_up',
  'rival_h2h_result',
]);

function formatRivalDate(ts: unknown): string {
  if (!ts) return 'Unavailable';
  let ms = 0;
  if (typeof ts === 'number' && Number.isFinite(ts)) ms = ts;
  else if (typeof ts === 'object') {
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
  if (!ms) return 'Unavailable';
  try {
    return new Intl.DateTimeFormat('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toLocaleDateString();
  }
}

export const RivalsView: React.FC = () => {
  const {
    user,
    userProfile,
    myRankProfile,
    rankProfiles,
    notificationPref,
    walletNotifications,
    myRivalRoster,
    myRivalRequests,
    myRivalries,
    allActiveRivalries,
    myRivalMatchRecords,
    allVerifiedRivalMatchRecords,
    myRivalBlocks,
    rivalPlayerDirCache,
    signInWithGoogle,
    authBusy,
    searchPlayersForRival,
    fetchPublicRivalTarget,
    sendRivalRequest,
    acceptRivalRequest,
    rejectRivalRequest,
    cancelRivalRequest,
    removeRivalry,
    blockPlayerForRival,
    unblockPlayerForRival,
    reportRival,
    updateRivalNotificationPrefs,
    markWalletNotificationRead,
    showToast,
  } = useArena();

  const prefersReduced = useReducedMotion();
  const [subTab, setSubTab] = useState<RivalsSubTab>('rivals');
  const [selectedPairId, setSelectedPairId] = useState<string>('');
  const [copiedCode, setCopiedCode] = useState(false);

  // Search & inspect state
  const [searchInput, setSearchInput] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<SearchCandidate[]>([]);
  const [searchAttempted, setSearchAttempted] = useState(false);
  const [inspectedTarget, setInspectedTarget] = useState<InspectedTarget | null>(null);
  const [inspectLoading, setInspectLoading] = useState(false);

  // Action busy / inline confirmation states
  const [busyActionId, setBusyActionId] = useState<string | null>(null);
  const [confirmRemovePairId, setConfirmRemovePairId] = useState<string | null>(null);
  const [confirmBlockUid, setConfirmBlockUid] = useState<string | null>(null);
  const [reportTarget, setReportTarget] = useState<{
    uid: string;
    name: string;
    pairId: string;
  } | null>(null);
  const [reportReason, setReportReason] = useState<string>(REPORT_REASONS[0]);
  const [reportDetails, setReportDetails] = useState('');

  // Leaderboard filter & rival profile lookup map
  const [leaderboardSearch, setLeaderboardSearch] = useState('');
  const [fetchedProfiles, setFetchedProfiles] = useState<Record<string, RankProfile | null>>({});

  const rankProfileMap = useMemo(() => {
    const map = new Map<string, RankProfile>();
    for (const rp of rankProfiles) {
      map.set(rp.uid, rp);
    }
    return map;
  }, [rankProfiles]);

  const incomingPending = useMemo(
    () =>
      myRivalRequests.filter(
        (r) => user && r.status === 'Pending' && r.receiverUid === user.uid,
      ),
    [myRivalRequests, user],
  );

  const outgoingPending = useMemo(
    () =>
      myRivalRequests.filter(
        (r) => user && r.status === 'Pending' && r.senderUid === user.uid,
      ),
    [myRivalRequests, user],
  );

  const blockedSet = useMemo(() => {
    const s = new Set<string>();
    for (const b of myRivalBlocks) s.add(b.blockedUid);
    return s;
  }, [myRivalBlocks]);

  useEffect(() => {
    if (myRivalries.length === 0) {
      if (selectedPairId) setSelectedPairId('');
      return;
    }
    if (!selectedPairId || !myRivalries.some((r) => r.id === selectedPairId)) {
      setSelectedPairId(myRivalries[0].id);
    }
  }, [myRivalries, selectedPairId]);

  const selectedRivalry: RivalRelationship | null = useMemo(
    () => myRivalries.find((r) => r.id === selectedPairId) || myRivalries[0] || null,
    [myRivalries, selectedPairId],
  );

  const selectedRivalUid = useMemo(() => {
    if (!selectedRivalry || !user) return '';
    return selectedRivalry.userA === user.uid ? selectedRivalry.userB : selectedRivalry.userA;
  }, [selectedRivalry, user]);

  // Hydrate selected rival's public rank profile directly if missing from top leaderboard snapshot
  useEffect(() => {
    if (!selectedRivalUid) return;
    if (rankProfileMap.has(selectedRivalUid) || selectedRivalUid in fetchedProfiles) return;
    let cancelled = false;
    void fetchPublicRivalTarget(selectedRivalUid)
      .then((res) => {
        if (!cancelled) {
          setFetchedProfiles((prev) => ({ ...prev, [selectedRivalUid]: res.rankProfile }));
        }
      })
      .catch(() => {
        if (!cancelled) {
          setFetchedProfiles((prev) => ({ ...prev, [selectedRivalUid]: null }));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [selectedRivalUid, rankProfileMap, fetchedProfiles, fetchPublicRivalTarget]);

  const rivalRankProfile: RankProfile | null = useMemo(() => {
    if (!selectedRivalUid) return null;
    return rankProfileMap.get(selectedRivalUid) ?? fetchedProfiles[selectedRivalUid] ?? null;
  }, [selectedRivalUid, rankProfileMap, fetchedProfiles]);

  const selectedRivalDir = selectedRivalUid ? rivalPlayerDirCache[selectedRivalUid] : undefined;

  const comparisonRows = useMemo(
    () => buildRivalComparison(myRankProfile, rivalRankProfile),
    [myRankProfile, rivalRankProfile],
  );

  const selectedRivalryMatches = useMemo(() => {
    if (!selectedRivalry) return [];
    return myRivalMatchRecords
      .filter((m) => m.pairId === selectedRivalry.id && m.status === 'Verified')
      .sort((a, b) => (b.processedAtMs || 0) - (a.processedAtMs || 0));
  }, [myRivalMatchRecords, selectedRivalry]);

  const rivalLeaderboard = useMemo(() => {
    const entries = buildRivalLeaderboard({
      rankProfiles,
      rivalries: allActiveRivalries,
      matchRecords: allVerifiedRivalMatchRecords,
      blockedUids: blockedSet,
    });
    const q = leaderboardSearch.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter(
      (e) =>
        e.displayName.toLowerCase().includes(q) ||
        e.ign.toLowerCase().includes(q) ||
        e.username.toLowerCase().includes(q) ||
        e.playerCode.toLowerCase().includes(q),
    );
  }, [rankProfiles, allActiveRivalries, allVerifiedRivalMatchRecords, blockedSet, leaderboardSearch]);

  const rivalNotifications = useMemo(
    () => walletNotifications.filter((n) => RIVAL_NOTIF_CATEGORIES.has(n.category)),
    [walletNotifications],
  );

  const myPlayerCode = user ? getDeeNexPlayerCode(user.uid) : '';
  const activeRivalCount = myRivalRoster?.activeCount ?? myRivalries.length;

  const handleCopyCode = async () => {
    if (!myPlayerCode) return;
    try {
      await navigator.clipboard.writeText(myPlayerCode);
      setCopiedCode(true);
      showToast('DeeNex Player ID copied.', 'success');
      setTimeout(() => setCopiedCode(false), 1600);
    } catch {
      showToast('Copy failed.', 'error');
    }
  };

  const handleSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchInput.trim()) {
      showToast('Enter a @username, IGN, or DeeNex Player ID.', 'error');
      return;
    }
    setSearching(true);
    setSearchAttempted(true);
    setInspectedTarget(null);
    try {
      const results = await searchPlayersForRival(searchInput);
      setSearchResults(results);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Search failed.', 'error');
    } finally {
      setSearching(false);
    }
  };

  const handleInspectPlayer = async (uid: string) => {
    if (!uid) return;
    setInspectLoading(true);
    try {
      const res = await fetchPublicRivalTarget(uid);
      setInspectedTarget({ uid, ...res });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not load player profile.', 'error');
    } finally {
      setInspectLoading(false);
    }
  };

  const handleAction = async (key: string, fn: () => Promise<void>) => {
    setBusyActionId(key);
    try {
      await fn();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Action failed.', 'error');
    } finally {
      setBusyActionId(null);
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportTarget) return;
    await handleAction(`report_${reportTarget.uid}`, async () => {
      await reportRival({
        targetUid: reportTarget.uid,
        targetName: reportTarget.name,
        pairId: reportTarget.pairId,
        reason: reportReason,
        details: reportDetails.trim(),
      });
      setReportTarget(null);
      setReportDetails('');
    });
  };

  if (!user) {
    return (
      <div className="max-w-lg mx-auto bg-[#0D101B] border border-slate-800/90 rounded-2xl p-8 text-center space-y-4">
        <div className="w-14 h-14 rounded-2xl bg-violet-500/15 border border-violet-500/40 flex items-center justify-center mx-auto">
          <Swords className="w-7 h-7 text-violet-300" />
        </div>
        <h1 className="font-display text-3xl font-bold text-white">DeeNex Rival System</h1>
        <p className="text-sm text-slate-400">
          Sign in with Google to challenge up to 3 active competitive rivals, compare verified DeeNex Rating (DR), and track head-to-head tournament results.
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
      {/* Header Banner */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold text-violet-300">
            <Swords className="w-4 h-4 text-blue-400" />
            <span>Competitive Head-to-Head Ladder</span>
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-wide text-white text-balance">
            DeeNex Rivals
          </h1>
          <p className="text-sm text-slate-400 max-w-2xl">
            Lock in up to 3 active rivals, compare verified DR &amp; seasonal peaks, and build an official head-to-head match record.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="bg-[#0D101B] border border-slate-800/90 rounded-2xl px-4 py-2.5 flex items-center gap-3">
            <div>
              <p className="text-[11px] text-slate-400">Your Player ID</p>
              <p className="font-mono text-sm font-bold text-blue-300 tabular-nums">{myPlayerCode}</p>
            </div>
            <button
              type="button"
              onClick={() => void handleCopyCode()}
              className="min-h-[36px] min-w-[36px] rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center cursor-pointer"
              aria-label="Copy DeeNex Player ID"
            >
              {copiedCode ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
            </button>
          </div>

          <div className="bg-[#0D101B] border border-violet-500/35 rounded-2xl px-4 py-2.5">
            <p className="text-[11px] text-violet-300">Active Rival Slots</p>
            <p className="font-mono text-lg font-bold text-white tabular-nums">
              {activeRivalCount} / {MAX_ACTIVE_RIVALS}
            </p>
          </div>
        </div>
      </div>

      {/* Sub-Tabs Navigation */}
      <div className="flex items-center gap-1.5 p-1 bg-[#0D101B] border border-slate-800/90 rounded-xl overflow-x-auto">
        {(
          [
            { id: 'rivals', label: `My Rivals (${myRivalries.length}/${MAX_ACTIVE_RIVALS})`, icon: Swords },
            {
              id: 'find',
              label: incomingPending.length > 0 ? `Find & Requests (${incomingPending.length})` : 'Find & Requests',
              icon: UserPlus,
            },
            { id: 'leaderboard', label: 'Rival Leaderboard', icon: Trophy },
            {
              id: 'alerts',
              label:
                rivalNotifications.filter((n) => !n.read).length > 0
                  ? `Alerts & Prefs (${rivalNotifications.filter((n) => !n.read).length})`
                  : 'Alerts & Prefs',
              icon: BellRing,
            },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`min-h-[44px] px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                active
                  ? 'bg-gradient-to-r from-blue-600 to-violet-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: MY RIVALS & VS SCREEN */}
      {subTab === 'rivals' && (
        <div className="space-y-6">
          {incomingPending.length > 0 && (
            <div className="bg-[#0D101B] border border-blue-500/40 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <UserPlus className="w-5 h-5 text-blue-400 shrink-0" />
                <div>
                  <p className="text-sm font-semibold text-white">
                    {incomingPending.length} Pending Rival {incomingPending.length === 1 ? 'Challenge' : 'Challenges'}
                  </p>
                  <p className="text-xs text-slate-400">
                    Review incoming rival requests in Find &amp; Requests.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSubTab('find')}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                Review Requests
              </button>
            </div>
          )}

          {myRivalries.length === 0 ? (
            <div className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-8 sm:p-10 text-center space-y-4">
              <Swords className="w-10 h-10 text-violet-400 mx-auto" />
              <div className="space-y-1">
                <h2 className="font-display text-2xl font-bold text-white">No Active Rivals Yet</h2>
                <p className="text-sm text-slate-400 max-w-md mx-auto">
                  Challenge up to {MAX_ACTIVE_RIVALS} competitors by @username, Free Fire IGN, or DeeNex Player ID to unlock animated VS comparisons and verified H2H stats.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSubTab('find')}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
              >
                <UserPlus className="w-4 h-4" />
                Find Players &amp; Send Request
              </button>
            </div>
          ) : (
            <div className="space-y-6">
              {/* Up to 3 Active Rival Selector Cards */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                {myRivalries.map((rivalry) => {
                  const isUserA = rivalry.userA === user.uid;
                  const otherUid = isUserA ? rivalry.userB : rivalry.userA;
                  const otherName = isUserA ? rivalry.userBName : rivalry.userAName;
                  const myWins = isUserA ? rivalry.winsA : rivalry.winsB;
                  const otherWins = isUserA ? rivalry.winsB : rivalry.winsA;
                  const otherDir = rivalPlayerDirCache[otherUid];
                  const otherRank = rankProfileMap.get(otherUid) ?? fetchedProfiles[otherUid] ?? null;
                  const isSelected = selectedRivalry?.id === rivalry.id;

                  return (
                    <button
                      key={rivalry.id}
                      type="button"
                      onClick={() => {
                        setSelectedPairId(rivalry.id);
                        setConfirmRemovePairId(null);
                        setConfirmBlockUid(null);
                        setReportTarget(null);
                      }}
                      className={`text-left p-4 rounded-2xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${
                        isSelected
                          ? 'bg-gradient-to-br from-[#121831] to-[#0D101B] border-blue-500/60 shadow-lg shadow-blue-950/30'
                          : 'bg-[#0D101B] border-slate-800/90 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <RankedAvatar
                          photoURL={otherDir?.photoURL || otherRank?.photoURL}
                          alt={otherName}
                          frameId={otherRank?.equippedFrame}
                          sizeClass="w-11 h-11"
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-white truncate">{otherName}</p>
                          <p className="text-[11px] text-slate-400 truncate">
                            {otherRank
                              ? `${formatRankName(otherRank.tier, otherRank.division)} · ${otherRank.dr} DR`
                              : `ID: ${getDeeNexPlayerCode(otherUid)}`}
                          </p>
                          <p className="font-mono text-xs font-bold text-blue-300 tabular-nums mt-0.5">
                            H2H {myWins}W – {otherWins}L – {rivalry.draws}D
                          </p>
                        </div>
                      </div>
                      {otherRank && (
                        <RankEmblem tier={otherRank.tier} division={otherRank.division} size="sm" showDivisionBadge />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Selected Rivalry Details */}
              {selectedRivalry && selectedRivalUid && (() => {
                const isUserA = selectedRivalry.userA === user.uid;
                const rivalName = isUserA ? selectedRivalry.userBName : selectedRivalry.userAName;
                const myWins = isUserA ? selectedRivalry.winsA : selectedRivalry.winsB;
                const rivalWins = isUserA ? selectedRivalry.winsB : selectedRivalry.winsA;
                const selfTierDef = myRankProfile ? getTierDefinition(myRankProfile.tier) : null;
                const rivalTierDef = rivalRankProfile ? getTierDefinition(rivalRankProfile.tier) : null;
                const selfName = userProfile?.ign || userProfile?.displayName || user.displayName || 'You';
                const rivalCode = getDeeNexPlayerCode(selectedRivalUid);

                return (
                  <div className="space-y-6">
                    {/* FEATURE 2 & 3: Animated VS Comparison Screen */}
                    <motion.section
                      key={selectedRivalry.id}
                      initial={prefersReduced ? false : { opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.22, ease: 'easeOut' }}
                      className="bg-[#0D101B] border border-slate-800/90 rounded-2xl overflow-hidden"
                    >
                      {/* Hero VS Banner */}
                      <div className="relative p-5 sm:p-6 bg-gradient-to-r from-blue-950/55 via-[#0A0D18] to-violet-950/55 border-b border-slate-800/80">
                        <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] items-center gap-5">
                          {/* Self Card */}
                          <div className="flex items-center gap-3.5 bg-[#070910]/85 border border-blue-500/35 rounded-2xl p-4">
                            <RankedAvatar
                              photoURL={myRankProfile?.photoURL || userProfile?.photoURL || user.photoURL || undefined}
                              alt={selfName}
                              frameId={myRankProfile?.equippedFrame}
                              sizeClass="w-14 h-14"
                            />
                            <div className="min-w-0 flex-1 space-y-1">
                              <RankNameplate
                                name={selfName}
                                subText={`ID: ${myPlayerCode}`}
                                nameplateId={myRankProfile?.equippedNameplate}
                              />
                              <p className="text-xs font-semibold text-blue-300">
                                {myRankProfile
                                  ? `${formatRankName(myRankProfile.tier, myRankProfile.division, myRankProfile.legendRankPosition)} · ${myRankProfile.dr.toLocaleString()} DR`
                                  : 'Rank Unavailable'}
                              </p>
                            </div>
                            {myRankProfile && (
                              <RankEmblem
                                tier={myRankProfile.tier}
                                division={myRankProfile.division}
                                size="md"
                                showDivisionBadge
                              />
                            )}
                          </div>

                          {/* Center VS Emblem */}
                          <div className="flex flex-col items-center justify-center gap-1 px-2">
                            <motion.div
                              animate={
                                prefersReduced
                                  ? undefined
                                  : { scale: [1, 1.07, 1], rotate: [0, 2, -2, 0] }
                              }
                              transition={{ repeat: Infinity, duration: 3.4, ease: 'easeInOut' }}
                              className="w-14 h-14 rounded-2xl bg-gradient-to-br from-blue-600 via-violet-600 to-amber-500 p-[1px]"
                            >
                              <div className="w-full h-full rounded-2xl bg-[#070910] flex items-center justify-center">
                                <span className="font-display text-xl font-black tracking-wider text-white">
                                  VS
                                </span>
                              </div>
                            </motion.div>
                            <span className="text-[10px] font-mono font-semibold text-amber-300 uppercase">
                              Verified Duel
                            </span>
                          </div>

                          {/* Rival Profile Card */}
                          <div className="flex items-center gap-3.5 bg-[#070910]/85 border border-violet-500/35 rounded-2xl p-4">
                            {rivalRankProfile && (
                              <RankEmblem
                                tier={rivalRankProfile.tier}
                                division={rivalRankProfile.division}
                                size="md"
                                showDivisionBadge
                              />
                            )}
                            <div className="min-w-0 flex-1 space-y-1 text-left md:text-right">
                              <RankNameplate
                                name={rivalName}
                                subText={`ID: ${rivalCode}${selectedRivalDir?.username ? ` · @${selectedRivalDir.username}` : ''}`}
                                nameplateId={rivalRankProfile?.equippedNameplate}
                              />
                              <p
                                className="text-xs font-semibold"
                                style={{ color: rivalTierDef?.secondaryHex || '#CBD5E1' }}
                              >
                                {rivalRankProfile
                                  ? `${formatRankName(rivalRankProfile.tier, rivalRankProfile.division, rivalRankProfile.legendRankPosition)} · ${rivalRankProfile.dr.toLocaleString()} DR`
                                  : 'Rank Unavailable'}
                              </p>
                            </div>
                            <RankedAvatar
                              photoURL={selectedRivalDir?.photoURL || rivalRankProfile?.photoURL}
                              alt={rivalName}
                              frameId={rivalRankProfile?.equippedFrame}
                              sizeClass="w-14 h-14"
                            />
                          </div>
                        </div>

                        {/* Rival Public Profile Quick Summary Bar */}
                        <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                          <div className="bg-[#070910]/85 border border-slate-800 rounded-xl p-3">
                            <p className="text-[11px] text-slate-400">Rival Peak Rank</p>
                            <p className="font-semibold text-amber-300 mt-0.5 truncate">
                              {rivalRankProfile
                                ? formatRankName(rivalRankProfile.highestTier, rivalRankProfile.highestDivision)
                                : 'Unavailable'}
                            </p>
                          </div>
                          <div className="bg-[#070910]/85 border border-slate-800 rounded-xl p-3">
                            <p className="text-[11px] text-slate-400">Rival Verified Wins</p>
                            <p className="font-mono font-bold text-white tabular-nums mt-0.5">
                              {rivalRankProfile ? rivalRankProfile.verifiedWins : 'Unavailable'}
                            </p>
                          </div>
                          <div className="bg-[#070910]/85 border border-slate-800 rounded-xl p-3">
                            <p className="text-[11px] text-slate-400">Rival Season DR</p>
                            <p className="font-mono font-bold text-violet-300 tabular-nums mt-0.5">
                              {rivalRankProfile ? `${rivalRankProfile.seasonDr.toLocaleString()} DR` : 'Unavailable'}
                            </p>
                          </div>
                          <div className="bg-[#070910]/85 border border-slate-800 rounded-xl p-3">
                            <p className="text-[11px] text-slate-400">Rivalry Started</p>
                            <p className="font-mono font-semibold text-slate-200 mt-0.5">
                              {formatRivalDate(selectedRivalry.createdAt)}
                            </p>
                          </div>
                        </div>
                      </div>

                      {/* 7-Row Stat Comparison Grid */}
                      <div className="p-5 sm:p-6 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <h2 className="font-display text-lg font-bold text-white">
                            Competitive Profile Comparison
                          </h2>
                          <span className="text-[11px] text-slate-400">
                            Verified stats · Zero vs Unavailable separated
                          </span>
                        </div>

                        <div className="divide-y divide-slate-800/75 border border-slate-800/80 rounded-xl overflow-hidden bg-[#070910]">
                          {comparisonRows.map((row) => (
                            <div
                              key={row.key}
                              className="grid grid-cols-3 items-center gap-2 px-3.5 py-3 text-xs sm:text-sm"
                            >
                              <div
                                className={`font-mono font-semibold tabular-nums truncate ${
                                  row.selfUnavailable
                                    ? 'text-slate-500 italic'
                                    : row.advantage === 'self'
                                      ? 'text-blue-300 font-bold'
                                      : 'text-slate-200'
                                }`}
                              >
                                {row.selfDisplay}
                                {row.advantage === 'self' && (
                                  <span className="ml-1.5 text-[10px] font-sans text-blue-400">▲</span>
                                )}
                              </div>

                              <div className="text-center text-[11px] sm:text-xs font-medium text-slate-400">
                                {row.label}
                              </div>

                              <div
                                className={`text-right font-mono font-semibold tabular-nums truncate ${
                                  row.rivalUnavailable
                                    ? 'text-slate-500 italic'
                                    : row.advantage === 'rival'
                                      ? 'text-violet-300 font-bold'
                                      : 'text-slate-200'
                                }`}
                              >
                                {row.advantage === 'rival' && (
                                  <span className="mr-1.5 text-[10px] font-sans text-violet-400">▲</span>
                                )}
                                {row.rivalDisplay}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </motion.section>

                    {/* FEATURE 4: Strictly Verified Rivalry Record & H2H Log */}
                    <section className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-5 sm:p-6 space-y-5">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <h2 className="font-display text-xl font-bold text-white flex items-center gap-2">
                            <ShieldCheck className="w-5 h-5 text-emerald-400" />
                            Verified Head-to-Head Record
                          </h2>
                          <p className="text-xs text-slate-400 mt-0.5">
                            Updated strictly from admin-verified tournament results where both rivals competed.
                          </p>
                        </div>
                        <span className="text-[11px] font-mono text-slate-400">
                          Created: {formatRivalDate(selectedRivalry.createdAt)}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <div className="bg-[#070910] border border-blue-500/30 rounded-xl p-3.5">
                          <p className="text-[11px] text-slate-400">Your H2H Wins</p>
                          <p className="font-mono text-2xl font-bold text-blue-300 tabular-nums mt-0.5">
                            {myWins}
                          </p>
                        </div>
                        <div className="bg-[#070910] border border-violet-500/30 rounded-xl p-3.5">
                          <p className="text-[11px] text-slate-400">Rival Wins</p>
                          <p className="font-mono text-2xl font-bold text-violet-300 tabular-nums mt-0.5">
                            {rivalWins}
                          </p>
                        </div>
                        <div className="bg-[#070910] border border-slate-800 rounded-xl p-3.5">
                          <p className="text-[11px] text-slate-400">Draws</p>
                          <p className="font-mono text-2xl font-bold text-slate-200 tabular-nums mt-0.5">
                            {selectedRivalry.draws}
                          </p>
                        </div>
                        <div className="bg-[#070910] border border-slate-800 rounded-xl p-3.5">
                          <p className="text-[11px] text-slate-400">Verified H2H Matches</p>
                          <p className="font-mono text-2xl font-bold text-amber-300 tabular-nums mt-0.5">
                            {selectedRivalry.totalMatches}
                          </p>
                        </div>
                      </div>

                      {/* Historical Match Comparison Log */}
                      <div className="space-y-2.5">
                        <h3 className="text-xs font-semibold text-slate-300">
                          Historical Shared Match Comparison
                        </h3>
                        {selectedRivalryMatches.length === 0 ? (
                          <div className="p-5 rounded-xl bg-[#070910] border border-slate-800 text-xs text-slate-400">
                            No verified head-to-head tournaments recorded yet. Compete in the same DeeNex tournament and wait for admin result verification to log official H2H outcomes.
                          </div>
                        ) : (
                          <div className="space-y-2">
                            {selectedRivalryMatches.map((m) => {
                              const myPlacement = isUserA ? m.placementA : m.placementB;
                              const rivalPlacement = isUserA ? m.placementB : m.placementA;
                              const myKills = isUserA ? m.killsA : m.killsB;
                              const rivalKills = isUserA ? m.killsB : m.killsA;
                              const outcomeLabel =
                                m.winnerUid === 'DRAW'
                                  ? 'Draw'
                                  : m.winnerUid === user.uid
                                    ? 'You Won'
                                    : 'Rival Won';

                              return (
                                <div
                                  key={m.id}
                                  className="p-3.5 rounded-xl bg-[#070910] border border-slate-800/90 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs"
                                >
                                  <div className="space-y-0.5 min-w-0">
                                    <div className="flex items-center gap-2">
                                      <span className="font-semibold text-white truncate">
                                        {m.tournamentTitle}
                                      </span>
                                      <span className="text-[10px] font-semibold text-emerald-400 shrink-0">
                                        Verified
                                      </span>
                                    </div>
                                    <p className="text-[11px] text-slate-400">
                                      {formatRivalDate(m.processedAtMs)} · Season {m.seasonId}
                                    </p>
                                  </div>

                                  <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums">
                                    <span className="text-blue-300">
                                      You: {myPlacement > 0 ? `#${myPlacement}` : 'Played'} ({myKills}K)
                                    </span>
                                    <span className="text-slate-600">vs</span>
                                    <span className="text-violet-300">
                                      Rival: {rivalPlacement > 0 ? `#${rivalPlacement}` : 'Played'} ({rivalKills}K)
                                    </span>
                                    <span
                                      className={`px-2 py-0.5 rounded font-sans text-[11px] font-bold ${
                                        m.winnerUid === user.uid
                                          ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/35'
                                          : m.winnerUid === 'DRAW'
                                            ? 'bg-slate-800 text-slate-300'
                                            : 'bg-red-500/15 text-red-300 border border-red-500/35'
                                      }`}
                                    >
                                      {outcomeLabel}
                                    </span>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {/* Safety & Rivalry Controls */}
                      <div className="pt-4 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setReportTarget({
                                uid: selectedRivalUid,
                                name: rivalName,
                                pairId: selectedRivalry.id,
                              });
                              setConfirmBlockUid(null);
                              setConfirmRemovePairId(null);
                            }}
                            className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Flag className="w-4 h-4" />
                            Report Rival
                          </button>

                          {confirmBlockUid === selectedRivalUid ? (
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                disabled={busyActionId === `block_${selectedRivalUid}`}
                                onClick={() =>
                                  void handleAction(`block_${selectedRivalUid}`, async () => {
                                    await blockPlayerForRival(
                                      selectedRivalUid,
                                      rivalName,
                                      'Blocked from active rivalry view',
                                    );
                                    setConfirmBlockUid(null);
                                  })
                                }
                                className="min-h-[44px] px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-semibold cursor-pointer"
                              >
                                {busyActionId === `block_${selectedRivalUid}` ? 'Blocking...' : 'Confirm Block & End Rivalry'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmBlockUid(null)}
                                className="min-h-[44px] px-3 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmBlockUid(selectedRivalUid);
                                setConfirmRemovePairId(null);
                              }}
                              className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-red-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <Ban className="w-4 h-4" />
                              Block Player
                            </button>
                          )}
                        </div>

                        {confirmRemovePairId === selectedRivalry.id ? (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={busyActionId === `remove_${selectedRivalry.id}`}
                              onClick={() =>
                                void handleAction(`remove_${selectedRivalry.id}`, async () => {
                                  await removeRivalry(selectedRivalry.id);
                                  setConfirmRemovePairId(null);
                                })
                              }
                              className="min-h-[44px] px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-semibold cursor-pointer"
                            >
                              {busyActionId === `remove_${selectedRivalry.id}` ? 'Removing...' : 'Confirm Remove Rival'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmRemovePairId(null)}
                              className="min-h-[44px] px-3 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmRemovePairId(selectedRivalry.id);
                              setConfirmBlockUid(null);
                            }}
                            className="min-h-[44px] px-4 py-2 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/35 text-red-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                            Remove Rival
                          </button>
                        )}
                      </div>

                      {/* Report Form Drawer */}
                      {reportTarget && reportTarget.pairId === selectedRivalry.id && (
                        <form
                          onSubmit={handleSubmitReport}
                          className="p-4 rounded-xl bg-[#070910] border border-amber-500/35 space-y-3"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <h4 className="text-xs font-bold text-amber-300">
                              Report Rivalry Concern: {reportTarget.name}
                            </h4>
                            <button
                              type="button"
                              onClick={() => setReportTarget(null)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-white cursor-pointer"
                              aria-label="Close report form"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                          <select
                            value={reportReason}
                            onChange={(e) => setReportReason(e.target.value)}
                            className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#0D101B] border border-slate-800 text-xs text-white"
                          >
                            {REPORT_REASONS.map((reason) => (
                              <option key={reason} value={reason}>
                                {reason}
                              </option>
                            ))}
                          </select>
                          <textarea
                            value={reportDetails}
                            onChange={(e) => setReportDetails(e.target.value)}
                            rows={2}
                            maxLength={400}
                            placeholder="Optional context (tournament name, incident notes)..."
                            className="w-full px-3 py-2 rounded-xl bg-[#0D101B] border border-slate-800 text-xs text-white"
                          />
                          <button
                            type="submit"
                            disabled={busyActionId === `report_${reportTarget.uid}`}
                            className="min-h-[44px] px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold cursor-pointer"
                          >
                            {busyActionId === `report_${reportTarget.uid}` ? 'Submitting...' : 'Submit Report to Admin'}
                          </button>
                        </form>
                      )}
                    </section>
                  </div>
                );
              })()}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: FIND PLAYERS & REQUESTS */}
      {subTab === 'find' && (
        <div className="space-y-6">
          {/* Player Search */}
          <section className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-5 space-y-4">
            <div>
              <h2 className="font-display text-xl font-bold text-white">Find Rival by Username or DeeNex ID</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Search by @username, Free Fire IGN, or 10-character DeeNex Player ID.
              </p>
            </div>

            <form onSubmit={handleSearchSubmit} className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Enter @username, IGN, or DeeNex Player ID..."
                  className="w-full min-h-[44px] pl-10 pr-4 py-2 rounded-xl bg-[#070910] border border-slate-800 text-sm text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={searching}
                className="min-h-[44px] px-5 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
              >
                {searching ? 'Searching...' : 'Search Players'}
              </button>
            </form>

            {searchAttempted && searchResults.length === 0 && !searching && (
              <p className="text-xs text-slate-400 py-2">
                No matching active player found. Verify their exact @username, IGN, or DeeNex Player ID.
              </p>
            )}

            {searchResults.length > 0 && (
              <div className="space-y-3 pt-2">
                {searchResults.map((candidate) => {
                  const alreadyRival = myRivalries.some(
                    (r) => r.userA === candidate.uid || r.userB === candidate.uid,
                  );
                  const pendingReq = myRivalRequests.find(
                    (r) =>
                      r.status === 'Pending' &&
                      ((r.senderUid === user.uid && r.receiverUid === candidate.uid) ||
                        (r.receiverUid === user.uid && r.senderUid === candidate.uid)),
                  );
                  const disabledSend =
                    alreadyRival ||
                    Boolean(pendingReq) ||
                    candidate.isBanned ||
                    candidate.blockedBySelf ||
                    candidate.blockedByTarget ||
                    activeRivalCount >= MAX_ACTIVE_RIVALS ||
                    candidate.activeRivalCount >= MAX_ACTIVE_RIVALS;

                  const sendLabel = alreadyRival
                    ? 'Active Rival'
                    : pendingReq
                      ? 'Pending Request'
                      : candidate.isBanned
                        ? 'Suspended'
                        : candidate.blockedBySelf || candidate.blockedByTarget
                          ? 'Blocked'
                          : activeRivalCount >= MAX_ACTIVE_RIVALS
                            ? 'Your Slots Full (3/3)'
                            : candidate.activeRivalCount >= MAX_ACTIVE_RIVALS
                              ? 'Rival Slots Full (3/3)'
                              : 'Send Rival Request';

                  return (
                    <div
                      key={candidate.uid}
                      className="p-4 rounded-xl bg-[#070910] border border-slate-800/90 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <RankedAvatar
                          photoURL={candidate.photoURL}
                          alt={candidate.displayName}
                          frameId={candidate.rankProfile?.equippedFrame}
                          sizeClass="w-12 h-12"
                        />
                        <div className="min-w-0 space-y-0.5">
                          <p className="text-sm font-bold text-white truncate">
                            {candidate.ign || candidate.displayName}
                          </p>
                          <p className="text-xs text-slate-400 truncate">
                            {candidate.username ? `@${candidate.username} · ` : ''}
                            ID: <span className="font-mono text-blue-300">{candidate.playerCode}</span> · Slots{' '}
                            <span className="font-mono tabular-nums">
                              {candidate.activeRivalCount}/{MAX_ACTIVE_RIVALS}
                            </span>
                          </p>
                          <p className="text-xs font-semibold text-violet-300">
                            {candidate.rankProfile
                              ? `${formatRankName(candidate.rankProfile.tier, candidate.rankProfile.division)} · ${candidate.rankProfile.dr.toLocaleString()} DR`
                              : 'Competitive Rank: Unavailable'}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleInspectPlayer(candidate.uid)}
                          disabled={inspectLoading}
                          className="min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Eye className="w-4 h-4" />
                          Profile
                        </button>
                        <button
                          type="button"
                          disabled={disabledSend || busyActionId === `send_${candidate.uid}`}
                          onClick={() =>
                            void handleAction(`send_${candidate.uid}`, () =>
                              sendRivalRequest(candidate.uid),
                            )
                          }
                          className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 ${
                            disabledSend
                              ? 'bg-slate-900 border border-slate-800 text-slate-500 cursor-not-allowed'
                              : 'bg-gradient-to-r from-blue-600 to-violet-600 text-white cursor-pointer'
                          }`}
                        >
                          <Swords className="w-4 h-4" />
                          {busyActionId === `send_${candidate.uid}` ? 'Sending...' : sendLabel}
                        </button>
                        {!candidate.blockedBySelf && (
                          <button
                            type="button"
                            disabled={busyActionId === `block_${candidate.uid}`}
                            onClick={() =>
                              void handleAction(`block_${candidate.uid}`, () =>
                                blockPlayerForRival(
                                  candidate.uid,
                                  candidate.ign || candidate.displayName,
                                ),
                              )
                            }
                            className="min-h-[44px] px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-400 hover:text-red-300 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                            aria-label="Block player"
                          >
                            <Ban className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Inspected Public Rival Profile Drawer Card */}
            {inspectedTarget && (
              <div className="p-4 sm:p-5 rounded-2xl bg-[#070910] border border-blue-500/40 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <RankedAvatar
                      photoURL={inspectedTarget.directory?.photoURL || inspectedTarget.rankProfile?.photoURL}
                      alt={inspectedTarget.directory?.displayName || 'Player'}
                      frameId={inspectedTarget.rankProfile?.equippedFrame}
                      sizeClass="w-14 h-14"
                    />
                    <div className="min-w-0 space-y-1">
                      <RankNameplate
                        name={
                          inspectedTarget.directory?.ign ||
                          inspectedTarget.directory?.displayName ||
                          inspectedTarget.rankProfile?.displayName ||
                          'Arena Player'
                        }
                        subText={`ID: ${getDeeNexPlayerCode(inspectedTarget.uid)}${inspectedTarget.directory?.username ? ` · @${inspectedTarget.directory.username}` : ''}`}
                        nameplateId={inspectedTarget.rankProfile?.equippedNameplate}
                      />
                      <p className="text-xs text-slate-400">
                        Active Rivals: <span className="font-mono text-white">{inspectedTarget.activeRivalCount}/{MAX_ACTIVE_RIVALS}</span>
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {inspectedTarget.rankProfile && (
                      <RankEmblem
                        tier={inspectedTarget.rankProfile.tier}
                        division={inspectedTarget.rankProfile.division}
                        size="md"
                        showDivisionBadge
                      />
                    )}
                    <button
                      type="button"
                      onClick={() => setInspectedTarget(null)}
                      className="min-h-[36px] min-w-[36px] rounded-lg bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center cursor-pointer"
                      aria-label="Close profile inspection"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
                  <div className="p-3 rounded-xl bg-[#0D101B] border border-slate-800">
                    <p className="text-[11px] text-slate-400">Current Rank</p>
                    <p className="font-semibold text-white mt-0.5 truncate">
                      {inspectedTarget.rankProfile
                        ? formatRankName(inspectedTarget.rankProfile.tier, inspectedTarget.rankProfile.division)
                        : 'Unavailable'}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-[#0D101B] border border-slate-800">
                    <p className="text-[11px] text-slate-400">DeeNex Rating</p>
                    <p className="font-mono font-bold text-blue-300 tabular-nums mt-0.5">
                      {inspectedTarget.rankProfile ? `${inspectedTarget.rankProfile.dr.toLocaleString()} DR` : 'Unavailable'}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-[#0D101B] border border-slate-800">
                    <p className="text-[11px] text-slate-400">Verified Wins</p>
                    <p className="font-mono font-bold text-emerald-300 tabular-nums mt-0.5">
                      {inspectedTarget.rankProfile ? inspectedTarget.rankProfile.verifiedWins : 'Unavailable'}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-[#0D101B] border border-slate-800">
                    <p className="text-[11px] text-slate-400">Verified Tourneys</p>
                    <p className="font-mono font-bold text-white tabular-nums mt-0.5">
                      {inspectedTarget.rankProfile ? inspectedTarget.rankProfile.verifiedTournaments : 'Unavailable'}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-[#0D101B] border border-slate-800">
                    <p className="text-[11px] text-slate-400">Season DR</p>
                    <p className="font-mono font-bold text-violet-300 tabular-nums mt-0.5">
                      {inspectedTarget.rankProfile ? `${inspectedTarget.rankProfile.seasonDr.toLocaleString()} DR` : 'Unavailable'}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-[#0D101B] border border-slate-800">
                    <p className="text-[11px] text-slate-400">Highest Rank</p>
                    <p className="font-semibold text-amber-300 mt-0.5 truncate">
                      {inspectedTarget.rankProfile
                        ? formatRankName(inspectedTarget.rankProfile.highestTier, inspectedTarget.rankProfile.highestDivision)
                        : 'Unavailable'}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* Incoming & Outgoing Requests */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <section className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-5 space-y-3">
              <h3 className="font-display text-lg font-bold text-white">
                Incoming Rival Requests ({incomingPending.length})
              </h3>
              {incomingPending.length === 0 ? (
                <p className="text-xs text-slate-400">No incoming rival requests waiting.</p>
              ) : (
                <div className="space-y-2.5">
                  {incomingPending.map((req) => (
                    <div
                      key={req.id}
                      className="p-3.5 rounded-xl bg-[#070910] border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <RankedAvatar photoURL={req.senderPhoto} alt={req.senderName} sizeClass="w-10 h-10" />
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-white truncate">{req.senderName}</p>
                          <p className="text-[11px] text-slate-400 truncate">
                            {req.senderUsername ? `@${req.senderUsername} · ` : ''}
                            ID: {getDeeNexPlayerCode(req.senderUid)}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleInspectPlayer(req.senderUid)}
                          className="min-h-[40px] px-3 py-1.5 rounded-xl bg-slate-800 text-slate-200 text-xs font-semibold cursor-pointer"
                        >
                          Inspect
                        </button>
                        <button
                          type="button"
                          disabled={
                            busyActionId === `accept_${req.id}` ||
                            activeRivalCount >= MAX_ACTIVE_RIVALS
                          }
                          onClick={() =>
                            void handleAction(`accept_${req.id}`, () => acceptRivalRequest(req.id))
                          }
                          className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {busyActionId === `accept_${req.id}` ? 'Accepting...' : 'Accept'}
                        </button>
                        <button
                          type="button"
                          disabled={busyActionId === `reject_${req.id}`}
                          onClick={() =>
                            void handleAction(`reject_${req.id}`, () => rejectRivalRequest(req.id))
                          }
                          className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/35 text-red-300 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Reject
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-5 space-y-3">
              <h3 className="font-display text-lg font-bold text-white">
                Sent Pending Requests ({outgoingPending.length})
              </h3>
              {outgoingPending.length === 0 ? (
                <p className="text-xs text-slate-400">You have no outgoing pending rival requests.</p>
              ) : (
                <div className="space-y-2.5">
                  {outgoingPending.map((req) => (
                    <div
                      key={req.id}
                      className="p-3.5 rounded-xl bg-[#070910] border border-slate-800 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <RankedAvatar photoURL={req.receiverPhoto} alt={req.receiverName} sizeClass="w-10 h-10" />
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-white truncate">{req.receiverName}</p>
                          <p className="text-[11px] text-slate-400 truncate">
                            {req.receiverUsername ? `@${req.receiverUsername} · ` : ''}
                            ID: {getDeeNexPlayerCode(req.receiverUid)}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={busyActionId === `cancel_${req.id}`}
                        onClick={() =>
                          void handleAction(`cancel_${req.id}`, () => cancelRivalRequest(req.id))
                        }
                        className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold cursor-pointer shrink-0"
                      >
                        {busyActionId === `cancel_${req.id}` ? 'Cancelling...' : 'Cancel'}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Blocked Players Management */}
          <section className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-5 space-y-3">
            <h3 className="font-display text-lg font-bold text-white flex items-center gap-2">
              <Ban className="w-4 h-4 text-red-400" />
              Blocked Players ({myRivalBlocks.length})
            </h3>
            {myRivalBlocks.length === 0 ? (
              <p className="text-xs text-slate-400">
                Blocked players cannot send you rival requests or view active pairing eligibility.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {myRivalBlocks.map((b) => (
                  <div
                    key={b.id}
                    className="p-3.5 rounded-xl bg-[#070910] border border-slate-800 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-white truncate">{b.blockedName}</p>
                      <p className="text-[11px] font-mono text-slate-400">
                        ID: {getDeeNexPlayerCode(b.blockedUid)}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busyActionId === `unblock_${b.blockedUid}`}
                      onClick={() =>
                        void handleAction(`unblock_${b.blockedUid}`, () =>
                          unblockPlayerForRival(b.blockedUid),
                        )
                      }
                      className="min-h-[38px] px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-blue-300 cursor-pointer shrink-0"
                    >
                      Unblock
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 3: RIVAL LEADERBOARD */}
      {subTab === 'leaderboard' && (
        <section className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-bold text-white flex items-center gap-2">
                <Trophy className="w-5 h-5 text-amber-300" />
                DeeNex Rival Leaderboard
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Ranked by Rivalry Score, Verified H2H Wins, Current Rank, and Active Rivalry Status.
              </p>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={leaderboardSearch}
                onChange={(e) => setLeaderboardSearch(e.target.value)}
                placeholder="Filter player or ID..."
                className="w-full min-h-[40px] pl-9 pr-3 py-1.5 rounded-xl bg-[#070910] border border-slate-800 text-xs text-white"
              />
            </div>
          </div>

          {rivalLeaderboard.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400 border border-slate-800/80 rounded-xl bg-[#070910]">
              No active or verified rival competitors found yet. Accept a rival request to enter the leaderboard!
            </div>
          ) : (
            <div className="space-y-2">
              {rivalLeaderboard.map((entry, idx) => (
                <div
                  key={entry.uid}
                  className="p-3.5 rounded-xl bg-[#070910] border border-slate-800/90 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-8 h-8 rounded-lg flex items-center justify-center font-mono text-xs font-extrabold shrink-0 ${
                        idx === 0
                          ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                          : idx === 1
                            ? 'bg-slate-400/20 text-slate-200 border border-slate-400/40'
                            : idx === 2
                              ? 'bg-orange-500/20 text-orange-300 border border-orange-500/40'
                              : 'bg-slate-900 text-slate-400 border border-slate-800'
                      }`}
                    >
                      #{idx + 1}
                    </span>
                    {entry.tier && (
                      <RankEmblem tier={entry.tier} division={entry.division} size="sm" showDivisionBadge />
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-white truncate">
                        {entry.ign || entry.displayName}
                        {entry.uid === user.uid && (
                          <span className="ml-2 text-[10px] font-semibold text-blue-300">(You)</span>
                        )}
                      </p>
                      <p className="text-[11px] text-slate-400 truncate">
                        {entry.tier
                          ? `${formatRankName(entry.tier, entry.division)} · ${entry.dr?.toLocaleString()} DR`
                          : 'Rank Unavailable'}{' '}
                        · ID: {entry.playerCode}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-xs font-mono tabular-nums">
                    <div>
                      <p className="text-[10px] font-sans text-slate-400">H2H Wins</p>
                      <p className="font-bold text-emerald-300">
                        {entry.verifiedH2hWins} / {entry.verifiedH2hMatches}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-sans text-slate-400">Rivalry Score</p>
                      <p className="font-bold text-amber-300">{entry.rivalryScore.toLocaleString()}</p>
                    </div>
                    <div>
                      <p className="text-[10px] font-sans text-slate-400">Status</p>
                      <p
                        className={`font-sans font-semibold ${
                          entry.activeRivalryStatus === 'Active' ? 'text-blue-300' : 'text-slate-400'
                        }`}
                      >
                        {entry.activeRivalryStatus} ({entry.activeRivalCount}/{MAX_ACTIVE_RIVALS})
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* TAB 4: RIVAL NOTIFICATIONS & PREFERENCES */}
      {subTab === 'alerts' && (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
          <section className="lg:col-span-2 bg-[#0D101B] border border-slate-800/90 rounded-2xl p-5 space-y-4">
            <div>
              <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
                <Shield className="w-4 h-4 text-blue-400" />
                Rival Alert Preferences
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Control which rivalry events trigger alerts in your DeeNex notification feed.
              </p>
            </div>

            <div className="space-y-2.5">
              {(
                [
                  {
                    key: 'rivalRequests',
                    label: 'Incoming Rival Requests',
                    desc: 'Alert when a player sends you a rival challenge.',
                  },
                  {
                    key: 'rivalAccepted',
                    label: 'Rival Request Accepted',
                    desc: 'Alert when a competitor accepts your challenge.',
                  },
                  {
                    key: 'rivalOvertakes',
                    label: 'DR Overtake Alerts',
                    desc: 'Alert when you overtake a rival or they overtake your DR.',
                  },
                  {
                    key: 'rivalRankUps',
                    label: 'Rival Tier Rank-Ups',
                    desc: 'Alert when one of your active rivals promotes to a higher tier.',
                  },
                  {
                    key: 'rivalH2h',
                    label: 'Verified H2H Results',
                    desc: 'Alert when an admin verifies a shared match between rivals.',
                  },
                ] as const
              ).map((pref) => {
                const current = notificationPref?.[pref.key] ?? true;
                return (
                  <button
                    key={pref.key}
                    type="button"
                    onClick={() =>
                      void handleAction(`pref_${pref.key}`, () =>
                        updateRivalNotificationPrefs({ [pref.key]: !current }),
                      )
                    }
                    className="w-full min-h-[56px] p-3.5 rounded-xl bg-[#070910] border border-slate-800 hover:border-slate-700 flex items-center justify-between gap-3 text-left cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-white">{pref.label}</p>
                      <p className="text-[11px] text-slate-400 mt-0.5">{pref.desc}</p>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold shrink-0 ${
                        current
                          ? 'bg-blue-600/25 border border-blue-500/45 text-blue-200'
                          : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {current ? 'ON' : 'OFF'}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="lg:col-span-3 bg-[#0D101B] border border-slate-800/90 rounded-2xl p-5 space-y-4">
            <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
              <BellRing className="w-4 h-4 text-violet-300" />
              Recent Rival Activity ({rivalNotifications.length})
            </h2>

            {rivalNotifications.length === 0 ? (
              <div className="p-8 rounded-xl bg-[#070910] border border-slate-800 text-center text-xs text-slate-400">
                No rival alerts yet. Requests, acceptances, DR overtakes, rank-ups, and verified head-to-head results appear here automatically.
              </div>
            ) : (
              <div className="space-y-2.5">
                {rivalNotifications.slice(0, 20).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      if (!item.read) void markWalletNotificationRead(item.id);
                    }}
                    className={`w-full text-left p-3.5 rounded-xl border transition-colors cursor-pointer flex items-start justify-between gap-3 ${
                      item.read
                        ? 'bg-[#070910]/60 border-slate-800/70 opacity-75'
                        : 'bg-[#070910] border-blue-500/40'
                    }`}
                  >
                    <div className="space-y-0.5 min-w-0">
                      <p className="text-xs font-bold text-white">{item.title}</p>
                      <p className="text-xs text-slate-300">{item.message}</p>
                      <p className="text-[10px] font-mono text-slate-500">
                        {formatRivalDate(item.createdAt)} · Ref: {item.referenceId}
                      </p>
                    </div>
                    {!item.read && (
                      <span className="text-[10px] font-semibold text-blue-300 shrink-0">New</span>
                    )}
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
