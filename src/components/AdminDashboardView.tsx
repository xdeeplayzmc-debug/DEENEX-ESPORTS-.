import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpDown,
  ArrowUpRight,
  Ban,
  BellRing,
  Calendar,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Coins,
  Copy,
  Crown,
  Eye,
  EyeOff,
  FileSearch,
  Flag,
  Gift,
  KeyRound,
  LayoutDashboard,
  Lock,
  Mail,
  Megaphone,
  Pencil,
  Play,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  Shield,
  ShieldAlert,
  Smartphone,
  Square,
  Swords,
  Trash2,
  Trophy,
  Unlock,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ASSETS, BANNER_PRESETS } from '../firebase';
import { useArena } from '../context/ArenaContext';
import { formatRankName } from '../utils/rankEngine';
import { getDeeNexPlayerCode } from '../utils/rivalEngine';
import {
  AdminUserFilter,
  AdminUserSortOrder,
  filterAndSortAdminUsers,
  paginateAdminUsers,
} from '../utils/adminUsers';
import { AdminRanksPanel } from './AdminRanksPanel';
import { AdminReferralsMissionsPanel } from './AdminReferralsMissionsPanel';
import { AdminRivalsPanel } from './AdminRivalsPanel';
import {
  AdminAuditLog,
  AdminWalletAction,
  AdminWalletLog,
  KillRewardEntry,
  LedgerTransaction,
  PaymentSession,
  PayoutStatus,
  RankProfile,
  SecurityEvent,
  Tournament,
  TournamentMode,
  TournamentStatus,
  WalletAccount,
  WinnerPlacement,
  WithdrawalRequest,
} from '../types';

interface AdminDashboardViewProps {
  onBackToApp: () => void;
  initialEditTournamentId?: string | null;
  onClearInitialEdit?: () => void;
}

type AdminSection =
  | 'overview'
  | 'wallets'
  | 'security'
  | 'tournaments'
  | 'rooms'
  | 'announcements'
  | 'results'
  | 'ranks'
  | 'rivals'
  | 'referrals'
  | 'missions'
  | 'users';

function formatLogDateTime(ts: unknown): { dateStr: string; timeStr: string } {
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
  if (!ms) return { dateStr: 'Today', timeStr: 'Just now' };
  const d = new Date(ms);
  try {
    return {
      dateStr: new Intl.DateTimeFormat('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }).format(d),
      timeStr: new Intl.DateTimeFormat('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      }).format(d),
    };
  } catch {
    return { dateStr: d.toLocaleDateString(), timeStr: d.toLocaleTimeString() };
  }
}

export const AdminDashboardView: React.FC<AdminDashboardViewProps> = ({
  onBackToApp,
  initialEditTournamentId,
  onClearInitialEdit,
}) => {
  const {
    user,
    isAdmin,
    tournaments,
    allRegistrations,
    adminWalletLogs,
    adminAuditLogs,
    securityEvents,
    allWallets,
    allLedgerTransactions,
    allPaymentSessions,
    allWithdrawalRequests,
    allUsers,
    userEmailsByUid,
    usersLoading,
    usersError,
    refreshAdminUsers,
    rankProfiles,
    adminUids,
    allReferrals,
    allAdminRivalReports,
    missions,
    results,
    announcements,
    signInWithGoogle,
    adminUpdatePlayerCoins,
    adminConfirmDemoSession,
    adminRejectDemoSession,
    adminProcessWithdrawal,
    adminToggleWalletFreeze,
    deletePlayerAccount,
    saveTournament,
    deleteTournament,
    deleteAllRunningTournaments,
    setTournamentStatus,
    saveRoomCredentials,
    toggleRoomVisibility,
    fetchRoomCredentials,
    updateRegistrationStatus,
    sendAnnouncement,
    deleteAnnouncement,
    declareTournamentResult,
    updateWinnerPayoutStatus,
    toggleUserBan,
    setUserAdminAccess,
    showToast,
    authBusy,
  } = useArena();

  const prefersReduced = useReducedMotion();
  const [section, setSection] = useState<AdminSection>('overview');
  const tournamentFormRef = useRef<HTMLFormElement | null>(null);

  // Tournament form & roster state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [tTitle, setTTitle] = useState('');
  const [tMode, setTMode] = useState<TournamentMode>('SQUAD');
  const [tMap, setTMap] = useState('Bermuda');
  const [tBanner, setTBanner] = useState(ASSETS.bannerSquad);
  const toLocalInput = (ms: number) => {
    const d = new Date(ms);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  const [tDate, setTDate] = useState('Nov 30, 2026');
  const [tTime, setTTime] = useState('21:00 IST');
  const [tStartLocal, setTStartLocal] = useState(() => toLocalInput(Date.now() + 24 * 3600 * 1000));
  const [tEntryFee, setTEntryFee] = useState(50);
  const [tPrizePool, setTPrizePool] = useState(10000);
  const [tPerKill, setTPerKill] = useState(0);
  const [tSlots, setTSlots] = useState(48);
  const [tStatus, setTStatus] = useState<TournamentStatus>('Upcoming');
  const [tFeatured, setTFeatured] = useState(false);
  const [tInstructions, setTInstructions] = useState(
    'Join custom room 10 minutes before match start.',
  );
  const [tRules, setTRules] = useState(
    '1. Mobile devices only.\n2. No teaming or third-party tools.',
  );
  const [tSaving, setTSaving] = useState(false);
  const [clearingRunning, setClearingRunning] = useState(false);
  const [tourneySearch, setTourneySearch] = useState('');
  const [tourneyStatusFilter, setTourneyStatusFilter] = useState<'ALL' | TournamentStatus>('ALL');
  const [expandedRosterIds, setExpandedRosterIds] = useState<Record<string, boolean>>({});
  const [confirmDeleteTourneyId, setConfirmDeleteTourneyId] = useState<string | null>(null);
  const [copiedUidKey, setCopiedUidKey] = useState<string | null>(null);
  const [busyRegIds, setBusyRegIds] = useState<Record<string, boolean>>({});

  // Room credentials & visibility state
  const [roomTourneyId, setRoomTourneyId] = useState('');
  const [roomIdInput, setRoomIdInput] = useState('');
  const [roomPassInput, setRoomPassInput] = useState('');
  const [roomVisMode, setRoomVisMode] = useState<'now' | 'before5m' | 'hidden'>('before5m');
  const [roomSaving, setRoomSaving] = useState(false);

  // Announcements state
  const [annTitle, setAnnTitle] = useState('');
  const [annMsg, setAnnMsg] = useState('');
  const [annTourneyId, setAnnTourneyId] = useState('global');
  const [annPriority, setAnnPriority] = useState<'Normal' | 'Urgent'>('Normal');

  // Results & Winners declaration state
  const [resTourneyId, setResTourneyId] = useState('');
  const [p1Ign, setP1Ign] = useState('');
  const [p1Uid, setP1Uid] = useState('');
  const [p1Team, setP1Team] = useState('');
  const [p1Prize, setP1Prize] = useState(5000);
  const [p1Kills, setP1Kills] = useState(0);
  const [p1KillPay, setP1KillPay] = useState(0);
  const [p1UserId, setP1UserId] = useState('');

  const [p2Ign, setP2Ign] = useState('');
  const [p2Uid, setP2Uid] = useState('');
  const [p2Team, setP2Team] = useState('');
  const [p2Prize, setP2Prize] = useState(3000);
  const [p2Kills, setP2Kills] = useState(0);
  const [p2KillPay, setP2KillPay] = useState(0);
  const [p2UserId, setP2UserId] = useState('');

  const [p3Ign, setP3Ign] = useState('');
  const [p3Uid, setP3Uid] = useState('');
  const [p3Team, setP3Team] = useState('');
  const [p3Prize, setP3Prize] = useState(2000);
  const [p3Kills, setP3Kills] = useState(0);
  const [p3KillPay, setP3KillPay] = useState(0);
  const [p3UserId, setP3UserId] = useState('');

  const [playerKillInputs, setPlayerKillInputs] = useState<Record<string, KillRewardEntry>>({});
  const [extraKillUserId, setExtraKillUserId] = useState('');
  const [resSubmitting, setResSubmitting] = useState(false);

  // Users search, sorting, pagination & Wallet Management state
  const [userSearch, setUserSearch] = useState('');
  const [userFilter, setUserFilter] = useState<AdminUserFilter>('ALL');
  const [userSort, setUserSort] = useState<AdminUserSortOrder>('newest');
  const [userPage, setUserPage] = useState(1);
  const [userPageSize, setUserPageSize] = useState(10);
  const [manualRefreshingUsers, setManualRefreshingUsers] = useState(false);
  const [walletSearch, setWalletSearch] = useState('');
  const [walletTargetUid, setWalletTargetUid] = useState('');
  const [walletAction, setWalletAction] = useState<AdminWalletAction>('AdminCredit');
  const [walletAmount, setWalletAmount] = useState('100');
  const [walletNote, setWalletNote] = useState('Admin Coin Credit');
  const [walletBusy, setWalletBusy] = useState(false);
  const [creditUid, setCreditUid] = useState('');
  const [inlineAction, setInlineAction] = useState<AdminWalletAction>('AdminCredit');
  const [creditAmount, setCreditAmount] = useState('100');
  const [creditNote, setCreditNote] = useState('Admin Coin Credit');
  const [confirmRemoveUid, setConfirmRemoveUid] = useState<string | null>(null);
  const [removingUid, setRemovingUid] = useState<string | null>(null);
  const [busySessionId, setBusySessionId] = useState<string | null>(null);
  const [busyWithdrawalId, setBusyWithdrawalId] = useState<string | null>(null);
  const [busyFreezeUid, setBusyFreezeUid] = useState<string | null>(null);
  const [ledgerSearch, setLedgerSearch] = useState('');
  const [sessionFilter, setSessionFilter] = useState<'pending' | 'expired' | 'all'>('pending');

  const totalJoinedEntries = useMemo(
    () => allRegistrations.filter((r) => r.status !== 'Rejected').length,
    [allRegistrations],
  );
  const totalPrizeSum = useMemo(
    () => tournaments.reduce((acc, t) => acc + (t.prizePool || 0), 0),
    [tournaments],
  );
  const walletByUserId = useMemo(() => {
    const map = new Map<string, WalletAccount>();
    for (const w of allWallets) {
      map.set(w.userId, w);
    }
    return map;
  }, [allWallets]);
  const totalCirculatingCoins = useMemo(
    () =>
      allUsers.reduce((acc, u) => {
        const w = walletByUserId.get(u.uid);
        const bal = typeof w?.balance === 'number' ? w.balance : typeof u.walletBalance === 'number' ? u.walletBalance : 0;
        return acc + bal;
      }, 0),
    [allUsers, walletByUserId],
  );
  const frozenWalletsCount = useMemo(
    () => allWallets.filter((w) => w.status === 'Frozen').length,
    [allWallets],
  );
  const pendingDemoSessions = useMemo(
    () =>
      allPaymentSessions.filter(
        (s) =>
          (s.status === 'PendingVerification' || s.status === 'Active') &&
          Date.now() <= s.expiresAtMs,
      ),
    [allPaymentSessions],
  );
  const expiredDemoSessions = useMemo(
    () =>
      allPaymentSessions.filter(
        (s) =>
          s.status === 'Expired' ||
          ((s.status === 'Active' || s.status === 'PendingVerification') && Date.now() > s.expiresAtMs),
      ),
    [allPaymentSessions],
  );
  const filteredDemoSessions = useMemo(() => {
    if (sessionFilter === 'pending') return pendingDemoSessions;
    if (sessionFilter === 'expired') return expiredDemoSessions;
    return allPaymentSessions;
  }, [sessionFilter, pendingDemoSessions, expiredDemoSessions, allPaymentSessions]);
  const pendingWithdrawalsCount = useMemo(
    () => allWithdrawalRequests.filter((w) => w.status === 'Pending').length,
    [allWithdrawalRequests],
  );
  const filteredAdminLedger = useMemo(() => {
    const q = ledgerSearch.trim().toLowerCase();
    if (!q) return allLedgerTransactions;
    return allLedgerTransactions.filter(
      (tx: LedgerTransaction) =>
        tx.id.toLowerCase().includes(q) ||
        tx.txGroupId.toLowerCase().includes(q) ||
        tx.userId.toLowerCase().includes(q) ||
        tx.userName.toLowerCase().includes(q) ||
        tx.description.toLowerCase().includes(q),
    );
  }, [allLedgerTransactions, ledgerSearch]);
  const walletDirectoryUsers = useMemo(() => {
    const q = walletSearch.trim().toLowerCase();
    const list = q
      ? allUsers.filter(
          (u) =>
            (u.displayName || '').toLowerCase().includes(q) ||
            (u.ign || '').toLowerCase().includes(q) ||
            (u.username || '').toLowerCase().includes(q) ||
            (u.ffUid || '').includes(q) ||
            (u.uid || '').toLowerCase().includes(q),
        )
      : allUsers;
    return list;
  }, [allUsers, walletSearch]);
  const selectedWalletUser = useMemo(
    () => allUsers.find((u) => u.uid === walletTargetUid) || null,
    [allUsers, walletTargetUid],
  );

  const syncStartTimestampLabels = (ms: number) => {
    if (!Number.isFinite(ms) || ms <= 0) return;
    const d = new Date(ms);
    const pad = (n: number) => String(n).padStart(2, '0');
    setTStartLocal(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`);
    setTDate(
      new Intl.DateTimeFormat('en-US', {
        month: 'short',
        day: '2-digit',
        year: 'numeric',
      }).format(d),
    );
    setTTime(`${pad(d.getHours())}:${pad(d.getMinutes())} IST`);
  };

  useEffect(() => {
    if (!initialEditTournamentId || !isAdmin) return;
    const target = tournaments.find((item) => item.id === initialEditTournamentId);
    if (!target) return;
    setEditingId(target.id);
    setTTitle(target.title);
    setTMode(target.mode);
    setTMap(target.mapName);
    setTBanner(target.bannerUrl);
    setTDate(target.matchDate);
    setTTime(target.matchTime);
    setTStartLocal(toLocalInput(target.startTimestamp));
    setTEntryFee(target.entryFee);
    setTPrizePool(target.prizePool);
    setTPerKill(target.perKill ?? 0);
    setTSlots(target.totalSlots);
    setTStatus(target.status);
    setTFeatured(target.featured);
    setTInstructions(target.instructions);
    setTRules(target.rules);
    setSection('tournaments');
    onClearInitialEdit?.();
    requestAnimationFrame(() => {
      tournamentFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }, [initialEditTournamentId, isAdmin, tournaments, onClearInitialEdit]);

  const registrationsByTournament = useMemo(() => {
    const map: Record<string, typeof allRegistrations> = {};
    for (const r of allRegistrations) {
      if (r.status === 'Rejected') continue;
      if (!map[r.tournamentId]) {
        map[r.tournamentId] = [];
      }
      map[r.tournamentId].push(r);
    }
    return map;
  }, [allRegistrations]);

  const filteredTournamentsList = useMemo(() => {
    const q = tourneySearch.trim().toLowerCase();
    return tournaments.filter((t) => {
      if (tourneyStatusFilter !== 'ALL' && t.status !== tourneyStatusFilter) return false;
      if (!q) return true;
      if (t.title.toLowerCase().includes(q) || t.mapName.toLowerCase().includes(q)) return true;
      const regs = registrationsByTournament[t.id] || [];
      return regs.some(
        (r) =>
          (r.ign || '').toLowerCase().includes(q) ||
          (r.playerName || '').toLowerCase().includes(q) ||
          (r.ffUid || '').includes(q) ||
          (r.teamName || '').toLowerCase().includes(q),
      );
    });
  }, [tournaments, tourneySearch, tourneyStatusFilter, registrationsByTournament]);

  useEffect(() => {
    if (section === 'users' && isAdmin) {
      void refreshAdminUsers();
    }
  }, [section, isAdmin, refreshAdminUsers]);

  useEffect(() => {
    setUserPage(1);
  }, [userSearch, userFilter, userSort, userPageSize]);

  const rankByUserId = useMemo(() => {
    const map = new Map<string, RankProfile>();
    for (const rp of rankProfiles) {
      if (rp.uid) map.set(rp.uid, rp);
    }
    return map;
  }, [rankProfiles]);

  const filteredUsers = useMemo(
    () =>
      filterAndSortAdminUsers({
        users: allUsers,
        adminUids,
        currentUserUid: user?.uid,
        userEmailsByUid,
        filter: userFilter,
        search: userSearch,
        sortOrder: userSort,
      }),
    [allUsers, adminUids, user?.uid, userEmailsByUid, userFilter, userSearch, userSort],
  );

  const paginatedUsers = useMemo(
    () => paginateAdminUsers(filteredUsers, userPage, userPageSize),
    [filteredUsers, userPage, userPageSize],
  );

  if (!user || !isAdmin) {
    return (
      <div className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-8 text-center space-y-4 max-w-lg mx-auto">
        <Shield className="w-10 h-10 text-blue-400 mx-auto" />
        <h1 className="font-display text-3xl font-bold text-white">Authorized Admin Login</h1>
        <p className="text-sm text-slate-400">
          {!user
            ? 'Sign in with an authorized administrator Google account to manage tournaments, room credentials, and payouts.'
            : 'Your signed-in account does not hold administrator privileges.'}
        </p>
        <div className="flex flex-wrap justify-center gap-3">
          {!user && (
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              disabled={authBusy}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 text-white text-sm font-semibold cursor-pointer"
            >
              {authBusy ? 'Connecting...' : 'Admin Google Sign-In'}
            </button>
          )}
          <button
            type="button"
            onClick={onBackToApp}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-slate-800 text-slate-200 text-sm font-semibold cursor-pointer"
          >
            Return Home
          </button>
        </div>
      </div>
    );
  }

  const resetTournamentForm = () => {
    setEditingId(null);
    setTTitle('');
    setTMode('SQUAD');
    setTMap('Bermuda');
    setTBanner(ASSETS.bannerSquad);
    setTDate('Nov 30, 2026');
    setTTime('21:00 IST');
    setTStartLocal(toLocalInput(Date.now() + 24 * 3600 * 1000));
    setTEntryFee(50);
    setTPrizePool(10000);
    setTPerKill(0);
    setTSlots(48);
    setTStatus('Upcoming');
    setTFeatured(false);
    setTInstructions('Join custom room 10 minutes before match start.');
    setTRules('1. Mobile devices only.\n2. No teaming or third-party tools.');
  };

  const handleLoadEditTournament = (t: Tournament) => {
    setEditingId(t.id);
    setTTitle(t.title);
    setTMode(t.mode);
    setTMap(t.mapName);
    setTBanner(t.bannerUrl);
    setTDate(t.matchDate);
    setTTime(t.matchTime);
    setTStartLocal(toLocalInput(t.startTimestamp));
    setTEntryFee(t.entryFee);
    setTPrizePool(t.prizePool);
    setTPerKill(t.perKill ?? 0);
    setTSlots(t.totalSlots);
    setTStatus(t.status);
    setTFeatured(t.featured);
    setTInstructions(t.instructions);
    setTRules(t.rules);
    setSection('tournaments');
    requestAnimationFrame(() => {
      tournamentFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const handleSaveTournament = async (e: React.FormEvent) => {
    e.preventDefault();
    if (tTitle.trim().length < 3) {
      showToast('Tournament title must be at least 3 characters.', 'error');
      return;
    }
    setTSaving(true);
    try {
      const existing = editingId ? tournaments.find((item) => item.id === editingId) : null;
      const id = editingId || `dnx_${Date.now()}`;
      const parsedMs = new Date(tStartLocal).getTime();
      const startTimestamp = Number.isFinite(parsedMs) && parsedMs > 0
        ? parsedMs
        : Date.now() + 24 * 3600 * 1000;

      await saveTournament(
        {
          id,
          title: tTitle.trim(),
          mode: tMode,
          mapName: tMap.trim() || 'Bermuda',
          bannerUrl: tBanner,
          matchDate: tDate.trim(),
          matchTime: tTime.trim(),
          startTimestamp,
          entryFee: Number(tEntryFee) || 0,
          prizePool: Number(tPrizePool) || 0,
          perKill: Math.max(0, Math.trunc(Number(tPerKill) || 0)),
          totalSlots: Math.max(2, Number(tSlots) || 48),
          registeredCount: existing ? existing.registeredCount : 0,
          status: tStatus,
          featured: tFeatured,
          instructions: tInstructions.trim(),
          rules: tRules.trim(),
        },
        !editingId,
      );
      resetTournamentForm();
    } finally {
      setTSaving(false);
    }
  };

  const handleLoadRoomCred = async (tid: string) => {
    setRoomTourneyId(tid);
    if (!tid) {
      setRoomIdInput('');
      setRoomPassInput('');
      setRoomVisMode('before5m');
      return;
    }
    const tourney = tournaments.find((item) => item.id === tid);
    if (tourney?.roomVisible === false) {
      setRoomVisMode('hidden');
    } else if ((tourney?.roomRevealAt ?? 0) > Date.now()) {
      setRoomVisMode('before5m');
    } else {
      setRoomVisMode('now');
    }
    try {
      const cred = await fetchRoomCredentials(tid);
      setRoomIdInput(cred?.roomId || '');
      setRoomPassInput(cred?.roomPassword || '');
      if (cred) {
        if (cred.isVisible === false) setRoomVisMode('hidden');
        else if ((cred.revealAt ?? 0) > Date.now()) setRoomVisMode('before5m');
        else setRoomVisMode('now');
      }
    } catch {
      setRoomIdInput('');
      setRoomPassInput('');
    }
  };

  const handleSaveRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomTourneyId) {
      showToast('Select a tournament first.', 'error');
      return;
    }
    const targetTourney = tournaments.find((t) => t.id === roomTourneyId);
    const fiveMinBefore = targetTourney
      ? Math.max(0, targetTourney.startTimestamp - 5 * 60 * 1000)
      : 0;
    const options =
      roomVisMode === 'hidden'
        ? { isVisible: false, revealAt: 0 }
        : roomVisMode === 'before5m'
          ? { isVisible: true, revealAt: fiveMinBefore }
          : { isVisible: true, revealAt: 0 };

    setRoomSaving(true);
    try {
      await saveRoomCredentials(roomTourneyId, roomIdInput.trim(), roomPassInput.trim(), options);
    } finally {
      setRoomSaving(false);
    }
  };

  const handleSendAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (annTitle.trim().length < 2 || annMsg.trim().length < 4) {
      showToast('Enter announcement title and message.', 'error');
      return;
    }
    const targetTourney = tournaments.find((t) => t.id === annTourneyId);
    await sendAnnouncement({
      title: annTitle.trim(),
      message: annMsg.trim(),
      tournamentId: annTourneyId,
      tournamentTitle: targetTourney ? targetTourney.title : 'All Tournaments',
      priority: annPriority,
    });
    setAnnTitle('');
    setAnnMsg('');
  };

  const selectedResTourney = useMemo(
    () => tournaments.find((t) => t.id === resTourneyId) || null,
    [tournaments, resTourneyId],
  );

  const selectedResRegs = useMemo(
    () =>
      allRegistrations.filter(
        (r) => r.tournamentId === resTourneyId && r.status !== 'Rejected',
      ),
    [allRegistrations, resTourneyId],
  );

  const handleSelectResultTournament = (tid: string) => {
    setResTourneyId(tid);
    const nextKills: Record<string, KillRewardEntry> = {};
    if (tid) {
      const regsForMatch = allRegistrations.filter(
        (r) => r.tournamentId === tid && r.status !== 'Rejected',
      );
      for (const r of regsForMatch) {
        if (!nextKills[r.userId]) {
          nextKills[r.userId] = {
            userId: r.userId,
            ign: r.ign || r.playerName,
            ffUid: r.ffUid || '',
            kills: 0,
            perKillEarnings: 0,
          };
        }
      }
      const existingResult = results.find((res) => res.tournamentId === tid);
      if (existingResult) {
        setP1Ign(existingResult.firstPlace.ign);
        setP1Uid(existingResult.firstPlace.ffUid);
        setP1Team(existingResult.firstPlace.teamName);
        setP1Prize(existingResult.firstPlace.prizeAmount);
        setP1Kills(existingResult.firstPlace.kills || 0);
        setP1KillPay(existingResult.firstPlace.perKillEarnings || 0);
        setP1UserId(existingResult.firstPlace.userId);

        setP2Ign(existingResult.secondPlace.ign);
        setP2Uid(existingResult.secondPlace.ffUid);
        setP2Team(existingResult.secondPlace.teamName);
        setP2Prize(existingResult.secondPlace.prizeAmount);
        setP2Kills(existingResult.secondPlace.kills || 0);
        setP2KillPay(existingResult.secondPlace.perKillEarnings || 0);
        setP2UserId(existingResult.secondPlace.userId);

        setP3Ign(existingResult.thirdPlace.ign);
        setP3Uid(existingResult.thirdPlace.ffUid);
        setP3Team(existingResult.thirdPlace.teamName);
        setP3Prize(existingResult.thirdPlace.prizeAmount);
        setP3Kills(existingResult.thirdPlace.kills || 0);
        setP3KillPay(existingResult.thirdPlace.perKillEarnings || 0);
        setP3UserId(existingResult.thirdPlace.userId);

        for (const kr of existingResult.killRewards || []) {
          nextKills[kr.userId] = { ...kr };
        }
      } else {
        setP1Ign('');
        setP1Uid('');
        setP1Team('');
        setP1Prize(5000);
        setP1Kills(0);
        setP1KillPay(0);
        setP1UserId('');
        setP2Ign('');
        setP2Uid('');
        setP2Team('');
        setP2Prize(3000);
        setP2Kills(0);
        setP2KillPay(0);
        setP2UserId('');
        setP3Ign('');
        setP3Uid('');
        setP3Team('');
        setP3Prize(2000);
        setP3Kills(0);
        setP3KillPay(0);
        setP3UserId('');
      }
    }
    setPlayerKillInputs(nextKills);
  };

  const handleDeclareResult = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = tournaments.find((t) => t.id === resTourneyId);
    if (!target) {
      showToast('Select a tournament.', 'error');
      return;
    }
    const uidOk = (v: string) => /^[0-9]{8,12}$/.test(v.trim());
    if (!uidOk(p1Uid) || !uidOk(p2Uid) || !uidOk(p3Uid)) {
      showToast('All 3 winner Free Fire UIDs must be 8–12 digits.', 'error');
      return;
    }
    const buildPlace = (
      ign: string,
      ffUid: string,
      teamName: string,
      prizeAmount: number,
      kills: number,
      perKillEarnings: number,
      userId: string,
    ): WinnerPlacement => ({
      ign: ign.trim(),
      ffUid: ffUid.trim(),
      teamName: teamName.trim(),
      prizeAmount: Math.max(0, Number(prizeAmount) || 0),
      kills: Math.max(0, Math.trunc(Number(kills) || 0)),
      perKillEarnings: Math.max(0, Number(perKillEarnings) || 0),
      payoutStatus: 'Pending',
      userId: userId.trim(),
    });

    const podiumUserIds = new Set(
      [p1UserId.trim(), p2UserId.trim(), p3UserId.trim()].filter(Boolean),
    );
    const killRewards: KillRewardEntry[] = (Object.values(playerKillInputs) as KillRewardEntry[])
      .filter((entry) => !podiumUserIds.has(entry.userId))
      .map((entry) => ({
        ...entry,
        kills: Math.max(0, Math.trunc(Number(entry.kills) || 0)),
        perKillEarnings: Math.max(0, Number(entry.perKillEarnings) || 0),
      }))
      .filter((entry) => entry.kills > 0 || entry.perKillEarnings > 0);

    setResSubmitting(true);
    try {
      await declareTournamentResult({
        tournament: target,
        firstPlace: buildPlace(p1Ign, p1Uid, p1Team, p1Prize, p1Kills, p1KillPay, p1UserId),
        secondPlace: buildPlace(p2Ign, p2Uid, p2Team, p2Prize, p2Kills, p2KillPay, p2UserId),
        thirdPlace: buildPlace(p3Ign, p3Uid, p3Team, p3Prize, p3Kills, p3KillPay, p3UserId),
        killRewards,
      });
    } finally {
      setResSubmitting(false);
    }
  };

  const handleAdminCoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!walletTargetUid) {
      showToast('Select a player wallet first.', 'error');
      return;
    }
    const amt = Math.trunc(Number(walletAmount));
    if (!Number.isFinite(amt) || amt < 1 || amt > 1000000) {
      showToast('Enter a coin amount between 1 and 1,000,000 Coins.', 'error');
      return;
    }
    if (!walletNote.trim()) {
      showToast('Enter a reason or note for this transaction.', 'error');
      return;
    }
    setWalletBusy(true);
    try {
      await adminUpdatePlayerCoins(walletTargetUid, walletAction, amt, walletNote.trim());
      setWalletNote(walletAction === 'AdminCredit' ? 'Admin Coin Credit' : 'Admin Balance Correction');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Coin update failed.', 'error');
    } finally {
      setWalletBusy(false);
    }
  };

  const handleCopyText = async (text: string, key: string, label = 'Copied') => {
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
      setCopiedUidKey(key);
      showToast(`${label} copied to clipboard.`, 'success');
      setTimeout(() => {
        setCopiedUidKey((prev) => (prev === key ? null : prev));
      }, 1600);
    } else {
      showToast('Clipboard access blocked.', 'error');
    }
  };

  const handleRemoveJoinedPlayer = async (docId: string) => {
    setBusyRegIds((prev) => ({ ...prev, [docId]: true }));
    try {
      await updateRegistrationStatus(docId, 'Rejected');
    } finally {
      setBusyRegIds((prev) => {
        const next = { ...prev };
        delete next[docId];
        return next;
      });
    }
  };

  const toggleRosterExpand = (tid: string) => {
    setExpandedRosterIds((prev) => ({ ...prev, [tid]: !prev[tid] }));
  };

  const NAV_ITEMS: Array<{
    key: AdminSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { key: 'overview', label: 'Overview', icon: LayoutDashboard },
    { key: 'tournaments', label: `Tournaments (${tournaments.length})`, icon: Swords },
    { key: 'rooms', label: 'Room ID & Pass', icon: KeyRound },
    { key: 'wallets', label: `DNex Wallets (${pendingDemoSessions.length + pendingWithdrawalsCount})`, icon: Wallet },
    { key: 'security', label: `Security & Audit (${securityEvents.length})`, icon: ShieldAlert },
    { key: 'announcements', label: 'Notifications', icon: BellRing },
    { key: 'results', label: 'Results & Rewards', icon: Trophy },
    { key: 'ranks', label: 'Ranks & Seasons', icon: Crown },
    {
      key: 'rivals',
      label: `Rivals (${allAdminRivalReports.filter((r) => r.status === 'Open' || r.status === 'Investigating').length})`,
      icon: Flag,
    },
    {
      key: 'referrals',
      label: `Referrals (${allReferrals.filter((r) => r.status === 'Pending').length})`,
      icon: UserPlus,
    },
    { key: 'missions', label: `Missions (${missions.length})`, icon: Gift },
    { key: 'users', label: `Users (${allUsers.length})`, icon: Users },
  ];

  return (
    <div className="space-y-6">
      {/* Admin Top Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-800/80">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold text-blue-400">
            <Shield className="w-4 h-4" />
            <span>DEENEX ESPORTS Admin Control</span>
          </div>
          <h1 className="font-display text-3xl font-extrabold tracking-wide text-white text-balance">
            Tournament Operations Dashboard
          </h1>
        </div>
        <button
          type="button"
          onClick={onBackToApp}
          className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold inline-flex items-center gap-2 self-start sm:self-auto cursor-pointer whitespace-nowrap transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Exit Admin View
        </button>
      </div>

      {/* Admin Section Tabs */}
      <div className="flex items-center gap-1.5 p-1.5 bg-[#0D101B] border border-slate-800/90 rounded-xl overflow-x-auto">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = section === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setSection(item.key)}
              className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all duration-150 whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 cursor-pointer ${
                isActive
                  ? 'bg-gradient-to-r from-blue-600 to-violet-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={section}
          initial={prefersReduced ? false : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={prefersReduced ? undefined : { opacity: 0, y: -4 }}
          transition={{ duration: prefersReduced ? 0 : 0.16, ease: [0.16, 1, 0.3, 1] }}
        >
          {/* SECTION: OVERVIEW */}
          {section === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <button
                  type="button"
                  onClick={() => setSection('tournaments')}
                  className="bg-[#0D101B] hover:border-blue-500/45 border border-slate-800/90 rounded-2xl p-5 text-left transition-colors cursor-pointer"
                >
                  <p className="text-xs text-slate-400">Total Tournaments</p>
                  <p className="font-mono text-3xl font-bold text-white tabular-nums mt-1">
                    {tournaments.length}
                  </p>
                  <p className="text-[11px] text-blue-300 mt-1">Manage &amp; view joined players</p>
                </button>
                <button
                  type="button"
                  onClick={() => setSection('tournaments')}
                  className="bg-[#0D101B] hover:border-blue-500/45 border border-slate-800/90 rounded-2xl p-5 text-left transition-colors cursor-pointer"
                >
                  <p className="text-xs text-slate-400">Total Joined Entries</p>
                  <p className="font-mono text-3xl font-bold text-blue-300 tabular-nums mt-1">
                    {totalJoinedEntries}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-1">Instant auto-join across matches</p>
                </button>
                <button
                  type="button"
                  onClick={() => setSection('users')}
                  className="bg-[#0D101B] hover:border-emerald-500/45 border border-slate-800/90 rounded-2xl p-5 text-left transition-colors cursor-pointer"
                >
                  <p className="text-xs text-slate-400">Registered Players</p>
                  <p className="font-mono text-3xl font-bold text-emerald-300 tabular-nums mt-1">
                    {allUsers.length}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-1">View player accounts</p>
                </button>
                <button
                  type="button"
                  onClick={() => setSection('results')}
                  className="bg-[#0D101B] hover:border-amber-500/45 border border-slate-800/90 rounded-2xl p-5 text-left transition-colors cursor-pointer"
                >
                  <p className="text-xs text-slate-400">Total Reward Pools</p>
                  <p className="font-mono text-2xl font-bold text-amber-300 tabular-nums mt-1">
                    {totalPrizeSum.toLocaleString()} Coins
                  </p>
                  <p className="text-[11px] text-slate-400 mt-1">Podium &amp; per-kill prizes</p>
                </button>
              </div>

              <div className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-xl font-bold text-white">
                    Create Your Own Tournaments
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Host free or coin-entry Free Fire Solo, Duo, or Squad matches with Virtual Coin rewards and per-kill bonuses.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {tournaments.some((t) => t.status === 'Live' || t.status === 'Upcoming') && (
                    <button
                      type="button"
                      disabled={clearingRunning}
                      onClick={async () => {
                        setClearingRunning(true);
                        try {
                          await deleteAllRunningTournaments();
                        } finally {
                          setClearingRunning(false);
                        }
                      }}
                      className="min-h-[44px] px-4 py-2.5 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/40 text-red-200 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      {clearingRunning ? 'Clearing...' : 'Clear Running Matches'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setSection('announcements')}
                    className="min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-blue-200 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <BellRing className="w-4 h-4 text-blue-400" />
                    Send Notification
                  </button>
                  <button
                    type="button"
                    onClick={() => setSection('tournaments')}
                    className="min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 hover:brightness-110 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    Add Tournament
                  </button>
                </div>
              </div>

              {/* Live Tournament Joined Summary Table */}
              <div className="bg-[#0D101B] border border-slate-800/90 rounded-2xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-xl font-bold text-white">
                      Tournament Join Summary
                    </h2>
                    <p className="text-xs text-slate-400">
                      See how many players joined each tournament and jump straight to their Game Name &amp; UID roster.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSection('tournaments')}
                    className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-blue-300 cursor-pointer whitespace-nowrap"
                  >
                    Open Tournaments
                  </button>
                </div>
                {tournaments.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-400">
                    No tournaments created yet.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-800/80 text-slate-400 bg-[#090C15]">
                          <th className="py-2.5 px-4 font-semibold">Tournament</th>
                          <th className="py-2.5 px-3 font-semibold">Mode / Status</th>
                          <th className="py-2.5 px-3 font-semibold text-right">Joined</th>
                          <th className="py-2.5 px-4 font-semibold text-right">Roster</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/70">
                        {tournaments.map((t) => {
                          const joinedRegs = registrationsByTournament[t.id] || [];
                          const joinedTotal = Math.max(t.registeredCount, joinedRegs.length);
                          return (
                            <tr
                              key={t.id}
                              className="hover:bg-[#111525]/70 transition-colors"
                            >
                              <td className="py-3 px-4">
                                <p className="font-semibold text-white">{t.title}</p>
                                <p className="text-[11px] text-slate-400">
                                  {t.matchDate} · {t.matchTime}
                                </p>
                              </td>
                              <td className="py-3 px-3 text-slate-300 whitespace-nowrap">
                                <span className="text-blue-300 font-semibold">{t.mode}</span>
                                <span className="mx-1.5 text-slate-600">·</span>
                                <span
                                  className={
                                    t.status === 'Live'
                                      ? 'text-emerald-400 font-semibold'
                                      : t.status === 'Upcoming'
                                        ? 'text-violet-300 font-semibold'
                                        : 'text-slate-400'
                                  }
                                >
                                  {t.status}
                                </span>
                              </td>
                              <td className="py-3 px-3 text-right font-mono tabular-nums text-white font-semibold whitespace-nowrap">
                                {joinedTotal}/{t.totalSlots}
                              </td>
                              <td className="py-3 px-4 text-right whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setExpandedRosterIds((prev) => ({ ...prev, [t.id]: true }));
                                    setSection('tournaments');
                                  }}
                                  className="min-h-[34px] px-3 py-1 rounded-lg bg-blue-500/15 hover:bg-blue-500/25 border border-blue-500/35 text-blue-200 text-xs font-semibold cursor-pointer"
                                >
                                  View Players ({joinedRegs.length})
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

      {/* SECTION: VIRTUAL COIN WALLET MANAGEMENT */}
      {section === 'wallets' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-[#0D101B] border border-amber-500/35 rounded-2xl p-5">
              <p className="text-xs text-amber-300">Total Circulating DNex</p>
              <p className="font-mono text-2xl sm:text-3xl font-bold text-white tabular-nums mt-1">
                {totalCirculatingCoins.toLocaleString()}
              </p>
            </div>
            <div className="bg-[#0D101B] border border-blue-500/35 rounded-2xl p-5">
              <p className="text-xs text-blue-300">Pending Demo QR</p>
              <p className="font-mono text-2xl sm:text-3xl font-bold text-white tabular-nums mt-1">
                {pendingDemoSessions.length}
              </p>
            </div>
            <div className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-5">
              <p className="text-xs text-slate-400">Pending Withdrawals</p>
              <p className="font-mono text-2xl sm:text-3xl font-bold text-violet-300 tabular-nums mt-1">
                {pendingWithdrawalsCount}
              </p>
            </div>
            <div className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-5">
              <p className="text-xs text-slate-400">Frozen Wallets</p>
              <p className="font-mono text-2xl sm:text-3xl font-bold text-red-300 tabular-nums mt-1">
                {frozenWalletsCount}
              </p>
            </div>
          </div>

          {/* Pending Demo QR & Simulated Withdrawal Queues */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Demo QR Verification Queue + Expired Sessions */}
            <div className="lg:col-span-6 bg-[#0D101B] border border-slate-800/90 rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <QrCode className="w-5 h-5 text-blue-400" />
                  <h2 className="font-display text-xl font-bold text-white">
                    Demo QR Credit Requests
                  </h2>
                </div>
                <div className="flex items-center gap-1 p-1 bg-[#070910] border border-slate-800 rounded-xl">
                  {(
                    [
                      { key: 'pending', label: `Queue (${pendingDemoSessions.length})` },
                      { key: 'expired', label: `Expired (${expiredDemoSessions.length})` },
                      { key: 'all', label: `All (${allPaymentSessions.length})` },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.key}
                      type="button"
                      onClick={() => setSessionFilter(f.key)}
                      className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                        sessionFilter === f.key
                          ? 'bg-slate-800 text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              {filteredDemoSessions.length === 0 ? (
                <div className="p-6 rounded-xl bg-[#070910] border border-slate-800/80 text-center text-xs text-slate-400">
                  No demo QR sessions in this view.
                </div>
              ) : (
                <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
                  {filteredDemoSessions.map((sess: PaymentSession) => {
                    const isExpiredNow =
                      sess.status === 'Expired' ||
                      ((sess.status === 'Active' || sess.status === 'PendingVerification') &&
                        Date.now() > sess.expiresAtMs);
                    const canVerify =
                      (sess.status === 'Active' || sess.status === 'PendingVerification') &&
                      !isExpiredNow;
                    const busy = busySessionId === sess.id;
                    return (
                      <div
                        key={sess.id}
                        className="p-3.5 rounded-xl bg-[#070910] border border-slate-800/90 space-y-2.5 text-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-semibold text-white truncate">
                              {sess.userName} ·{' '}
                              <span className="font-mono text-amber-300">
                                +{sess.amount.toLocaleString()} DNex
                              </span>
                            </p>
                            <p className="font-mono text-[11px] text-slate-400 truncate">
                              {sess.sessionCode} · TX {sess.transactionId}
                            </p>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-semibold shrink-0 ${
                              sess.status === 'Confirmed'
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : isExpiredNow
                                  ? 'bg-amber-500/15 text-amber-300'
                                  : sess.status === 'Rejected'
                                    ? 'bg-red-500/15 text-red-300'
                                    : 'bg-blue-500/15 text-blue-300'
                            }`}
                          >
                            {isExpiredNow && sess.status !== 'Confirmed' && sess.status !== 'Rejected'
                              ? 'Expired'
                              : sess.status}
                          </span>
                        </div>
                        {canVerify && (
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={async () => {
                                setBusySessionId(sess.id);
                                try {
                                  await adminConfirmDemoSession(sess.id);
                                } catch (err) {
                                  showToast(
                                    err instanceof Error ? err.message : 'Unable to confirm session.',
                                    'error',
                                  );
                                } finally {
                                  setBusySessionId(null);
                                }
                              }}
                              className="min-h-[34px] px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold cursor-pointer"
                            >
                              {busy ? 'Confirming...' : 'Confirm & Credit (Demo)'}
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={async () => {
                                setBusySessionId(sess.id);
                                try {
                                  await adminRejectDemoSession(sess.id);
                                } finally {
                                  setBusySessionId(null);
                                }
                              }}
                              className="min-h-[34px] px-3 py-1 rounded-lg bg-red-500/15 hover:bg-red-500/25 border border-red-500/35 text-red-300 text-[11px] font-semibold cursor-pointer"
                            >
                              Reject
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Simulated Withdrawal Requests Queue */}
            <div className="lg:col-span-6 bg-[#0D101B] border border-slate-800/90 rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Smartphone className="w-5 h-5 text-amber-400" />
                  <h2 className="font-display text-xl font-bold text-white">
                    Withdrawal Simulations ({allWithdrawalRequests.length})
                  </h2>
                </div>
                <span className="text-[11px] text-slate-400">Demo Only</span>
              </div>

              {allWithdrawalRequests.length === 0 ? (
                <div className="p-6 rounded-xl bg-[#070910] border border-slate-800/80 text-center text-xs text-slate-400">
                  No simulated withdrawal requests submitted yet.
                </div>
              ) : (
                <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
                  {allWithdrawalRequests.map((req: WithdrawalRequest) => {
                    const busy = busyWithdrawalId === req.id;
                    return (
                      <div
                        key={req.id}
                        className="p-3.5 rounded-xl bg-[#070910] border border-slate-800/90 space-y-2.5 text-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-semibold text-white truncate">
                              {req.userName} ·{' '}
                              <span className="font-mono text-amber-300">
                                {req.amount.toLocaleString()} DNex Coins
                              </span>
                            </p>
                            <p className="font-mono text-[11px] text-slate-400">
                              {req.requestCode} · TEST Mobile: {req.testMobileNumber}
                            </p>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-semibold shrink-0 ${
                              req.status === 'Approved'
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : req.status === 'Pending'
                                  ? 'bg-amber-500/15 text-amber-300'
                                  : req.status === 'Rejected'
                                    ? 'bg-red-500/15 text-red-300'
                                    : 'bg-slate-800 text-slate-300'
                            }`}
                          >
                            {req.status === 'Approved' ? 'Approved (demo only)' : req.status}
                          </span>
                        </div>
                        {req.status === 'Pending' && (
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={async () => {
                                setBusyWithdrawalId(req.id);
                                try {
                                  await adminProcessWithdrawal(req.id, 'Approved');
                                } finally {
                                  setBusyWithdrawalId(null);
                                }
                              }}
                              className="min-h-[34px] px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold cursor-pointer"
                            >
                              Approve (Demo Only)
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={async () => {
                                setBusyWithdrawalId(req.id);
                                try {
                                  await adminProcessWithdrawal(req.id, 'Rejected');
                                } finally {
                                  setBusyWithdrawalId(null);
                                }
                              }}
                              className="min-h-[34px] px-3 py-1 rounded-lg bg-red-500/15 hover:bg-red-500/25 border border-red-500/35 text-red-300 text-[11px] font-semibold cursor-pointer"
                            >
                              Reject &amp; Refund
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Credit or Correct Player Coins Form */}
            <form
              onSubmit={(e) => void handleAdminCoinSubmit(e)}
              className="lg:col-span-5 bg-[#0D101B] border border-slate-800/90 rounded-2xl p-5 space-y-4"
            >
              <div className="flex items-center gap-2">
                <Coins className="w-5 h-5 text-amber-400" />
                <h2 className="font-display text-xl font-bold text-white">
                  Credit or Correct Player DNex Coins
                </h2>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Safely credit bonus DNex Coins or apply a negative-safe balance correction. Every adjustment is permanently recorded in audit logs and the player&apos;s transaction ledger.
              </p>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Select Player Wallet
                  </label>
                  <select
                    value={walletTargetUid}
                    onChange={(e) => setWalletTargetUid(e.target.value)}
                    required
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#070910] border border-slate-800 text-xs text-white"
                  >
                    <option value="">-- Choose Registered Player --</option>
                    {allUsers.map((u) => (
                      <option key={u.uid} value={u.uid}>
                        {u.ign || u.displayName} ({(u.walletBalance ?? 0).toLocaleString()} DNex)
                        {u.ffUid ? ` · UID ${u.ffUid}` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                {selectedWalletUser && (
                  <div className="p-3 rounded-xl bg-[#070910] border border-slate-800 flex items-center justify-between text-xs">
                    <span className="text-slate-400">Current Balance</span>
                    <span className="font-mono font-bold text-amber-300 tabular-nums">
                      {(selectedWalletUser.walletBalance ?? 0).toLocaleString()} DNex Coins
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2 p-1 bg-[#070910] border border-slate-800 rounded-xl">
                  <button
                    type="button"
                    onClick={() => {
                      setWalletAction('AdminCredit');
                      if (walletNote === 'Admin Balance Correction') {
                        setWalletNote('Admin Coin Credit');
                      }
                    }}
                    className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      walletAction === 'AdminCredit'
                        ? 'bg-emerald-500/20 border border-emerald-500/40 text-emerald-300'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    + Credit Coins
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setWalletAction('AdminCorrection');
                      if (walletNote === 'Admin Coin Credit') {
                        setWalletNote('Admin Balance Correction');
                      }
                    }}
                    className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      walletAction === 'AdminCorrection'
                        ? 'bg-red-500/20 border border-red-500/40 text-red-300'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    - Deduct / Correct
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    DNex Coin Amount
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={1000000}
                    step={1}
                    required
                    value={walletAmount}
                    onChange={(e) => setWalletAmount(e.target.value)}
                    placeholder="e.g. 100"
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#070910] border border-slate-800 text-sm font-mono text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Audit Reason / Note
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={160}
                    value={walletNote}
                    onChange={(e) => setWalletNote(e.target.value)}
                    placeholder="Reason for credit or correction"
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#070910] border border-slate-800 text-xs text-white"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={walletBusy || !walletTargetUid}
                className="w-full min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 disabled:opacity-50 text-white text-sm font-semibold cursor-pointer"
              >
                {walletBusy
                  ? 'Updating Wallet...'
                  : walletAction === 'AdminCredit'
                    ? `Credit +${Math.max(0, Math.trunc(Number(walletAmount) || 0)).toLocaleString()} DNex Coins`
                    : `Deduct -${Math.max(0, Math.trunc(Number(walletAmount) || 0)).toLocaleString()} DNex Coins`}
              </button>
            </form>

            {/* Player Wallets Directory with Freeze/Unfreeze */}
            <div className="lg:col-span-7 bg-[#0D101B] border border-slate-800/90 rounded-2xl p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Wallet className="w-5 h-5 text-blue-400" />
                  <h2 className="font-display text-xl font-bold text-white">
                    Player Wallets ({walletDirectoryUsers.length})
                  </h2>
                </div>
                <input
                  type="text"
                  value={walletSearch}
                  onChange={(e) => setWalletSearch(e.target.value)}
                  placeholder="Search player IGN, @username, or UID..."
                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#070910] border border-slate-800 text-xs text-white sm:w-64"
                />
              </div>

              <div className="space-y-2.5 max-h-[440px] overflow-y-auto pr-1">
                {walletDirectoryUsers.map((u) => {
                  const isSelfUser = u.uid === user.uid;
                  const isConfirming = confirmRemoveUid === u.uid;
                  const wDoc = walletByUserId.get(u.uid);
                  const wBal = typeof wDoc?.balance === 'number' ? wDoc.balance : (u.walletBalance ?? 0);
                  const wFrozen = wDoc?.status === 'Frozen';
                  const freezeBusy = busyFreezeUid === u.uid;
                  return (
                    <div
                      key={u.uid}
                      className="p-3.5 rounded-xl bg-[#070910] border border-slate-800/90 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-sm font-semibold text-white truncate">
                          {u.ign || u.displayName}{' '}
                          {u.username ? (
                            <span className="text-xs font-mono font-normal text-blue-300">
                              @{u.username}
                            </span>
                          ) : null}{' '}
                          {wFrozen && (
                            <span className="text-xs font-semibold text-red-400">· FROZEN</span>
                          )}
                        </p>
                        <p className="text-xs font-mono text-slate-400 tabular-nums">
                          Balance:{' '}
                          <span className="text-amber-300 font-bold">
                            {wBal.toLocaleString()} DNex
                          </span>{' '}
                          {wDoc ? (
                            <>
                              · +{wDoc.totalCreditsReceived.toLocaleString()} / -{wDoc.totalCreditsSpent.toLocaleString()}
                            </>
                          ) : null}{' '}
                          · UID: {u.ffUid || 'Unlinked'}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setWalletTargetUid(u.uid);
                            setWalletAction('AdminCredit');
                            setWalletNote('Admin Coin Credit');
                          }}
                          className="min-h-[34px] px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300 text-xs font-semibold cursor-pointer"
                        >
                          + Credit
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setWalletTargetUid(u.uid);
                            setWalletAction('AdminCorrection');
                            setWalletNote('Admin Balance Correction');
                          }}
                          className="min-h-[34px] px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-amber-300 text-xs font-semibold cursor-pointer"
                        >
                          - Correct
                        </button>
                        {!isSelfUser && (
                          <button
                            type="button"
                            disabled={freezeBusy}
                            onClick={async () => {
                              setBusyFreezeUid(u.uid);
                              try {
                                await adminToggleWalletFreeze(u.uid, wFrozen ? 'Active' : 'Frozen');
                              } finally {
                                setBusyFreezeUid(null);
                              }
                            }}
                            className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ${
                              wFrozen
                                ? 'bg-blue-500/15 border-blue-500/35 text-blue-200'
                                : 'bg-slate-800 border-slate-700 text-slate-300 hover:text-white'
                            }`}
                          >
                            {wFrozen ? <Unlock className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                            {wFrozen ? 'Unfreeze' : 'Freeze'}
                          </button>
                        )}
                        {!isSelfUser &&
                          (isConfirming ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={removingUid === u.uid}
                                onClick={async () => {
                                  setRemovingUid(u.uid);
                                  try {
                                    await deletePlayerAccount(u.uid);
                                    setConfirmRemoveUid(null);
                                  } finally {
                                    setRemovingUid(null);
                                  }
                                }}
                                className="min-h-[34px] px-2.5 py-1 rounded-lg bg-red-600 text-white text-[11px] font-semibold cursor-pointer"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmRemoveUid(null)}
                                className="min-h-[34px] px-2 py-1 rounded-lg bg-slate-800 text-slate-300 text-[11px] cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmRemoveUid(u.uid)}
                              className="min-h-[34px] px-2.5 py-1 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-300 text-xs cursor-pointer"
                              title="Remove fake/inactive player"
                              aria-label={`Remove ${u.displayName}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Immutable Admin Wallet Transaction Audit Log */}
          <div className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-xl font-bold text-white">
                Admin Wallet Transaction Records
              </h3>
              <span className="text-xs font-mono text-slate-400 tabular-nums">
                {adminWalletLogs.length} Entries
              </span>
            </div>

            {adminWalletLogs.length === 0 ? (
              <div className="p-8 rounded-xl bg-[#070910] border border-slate-800/80 text-center text-xs text-slate-400">
                No admin coin credits or corrections recorded yet.
              </div>
            ) : (
              <div className="space-y-2.5">
                {adminWalletLogs.map((log: AdminWalletLog) => {
                  const isCredit = log.action === 'AdminCredit';
                  const { dateStr, timeStr } = formatLogDateTime(log.createdAt);
                  return (
                    <div
                      key={log.id}
                      className="p-3.5 rounded-xl bg-[#070910] border border-slate-800/90 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="flex items-start sm:items-center gap-3 min-w-0">
                        <div
                          className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${
                            isCredit
                              ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                              : 'bg-red-500/15 border-red-500/35 text-red-300'
                          }`}
                        >
                          {isCredit ? (
                            <ArrowDownLeft className="w-4 h-4" />
                          ) : (
                            <ArrowUpRight className="w-4 h-4" />
                          )}
                        </div>
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                            <span
                              className={`px-2 py-0.5 rounded font-semibold ${
                                isCredit
                                  ? 'bg-emerald-500/15 text-emerald-300'
                                  : 'bg-red-500/15 text-red-300'
                              }`}
                            >
                              {isCredit ? 'Admin Credit' : 'Balance Correction'}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="w-3 h-3" />
                              {dateStr}
                            </span>
                            <span className="inline-flex items-center gap-1 font-mono">
                              <Clock className="w-3 h-3" />
                              {timeStr}
                            </span>
                            <span>By: {log.adminName}</span>
                          </div>
                          <p className="text-sm font-semibold text-white truncate">
                            {log.targetUserName}{' '}
                            {log.targetFfUid ? (
                              <span className="text-xs font-mono font-normal text-slate-400">
                                (UID {log.targetFfUid})
                              </span>
                            ) : null}
                          </p>
                          <p className="text-xs text-slate-400 truncate">{log.note}</p>
                        </div>
                      </div>

                      <div className="flex sm:flex-col items-center sm:items-end justify-between gap-1 shrink-0">
                        <p
                          className={`font-mono text-base font-bold tabular-nums ${
                            isCredit ? 'text-emerald-300' : 'text-red-300'
                          }`}
                        >
                          {isCredit ? '+' : '-'}
                          {log.amount.toLocaleString()} DNex Coins
                        </p>
                        <p className="text-[11px] font-mono text-slate-400 tabular-nums">
                          {log.balanceBefore.toLocaleString()} → {log.balanceAfter.toLocaleString()} DNex
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SECTION: SECURITY EVENTS, ALL LEDGER TRANSACTIONS & AUDIT LOGS (MODULE 6) */}
      {section === 'security' && (
        <div className="space-y-6">
          {/* Suspicious Activity & Blocked Attempts */}
          <div className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-5 h-5 text-red-400" />
                <h2 className="font-display text-xl font-bold text-white">
                  Security Events &amp; Blocked Duplicate Attempts ({securityEvents.length})
                </h2>
              </div>
              <span className="text-xs text-slate-400">
                Tracks duplicate transactions, negative-balance blocks, expired sessions &amp; spam
              </span>
            </div>

            {securityEvents.length === 0 ? (
              <div className="p-6 rounded-xl bg-[#070910] border border-slate-800/80 text-center text-xs text-slate-400">
                No security warnings or blocked attempts recorded yet.
              </div>
            ) : (
              <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                {securityEvents.map((ev: SecurityEvent) => {
                  const { dateStr, timeStr } = formatLogDateTime(ev.createdAt);
                  return (
                    <div
                      key={ev.id}
                      className="p-3.5 rounded-xl bg-[#070910] border border-slate-800/90 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                    >
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-[11px]">
                          <span className="font-semibold text-red-300">{ev.eventType}</span>
                          <span className="text-slate-500">·</span>
                          <span className="font-mono text-amber-300">{ev.severity}</span>
                          <span className="text-slate-500">·</span>
                          <span className="text-slate-400">
                            {dateStr} {timeStr}
                          </span>
                        </div>
                        <p className="text-white font-semibold truncate">
                          {ev.userName} ({ev.userId})
                        </p>
                        <p className="text-slate-400">{ev.reason}</p>
                      </div>
                      <div className="shrink-0 font-mono text-right">
                        <span className="text-slate-300">
                          {ev.amountAttempted > 0
                            ? `${ev.amountAttempted.toLocaleString()} DNex`
                            : 'Session/Access'}
                        </span>
                        <p className="text-[10px] text-emerald-400">
                          {ev.blocked ? 'BLOCKED' : 'LOGGED'}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* All Platform Ledger Transactions */}
          <div className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <FileSearch className="w-5 h-5 text-blue-400" />
                <h2 className="font-display text-xl font-bold text-white">
                  All Ledger Transactions ({filteredAdminLedger.length})
                </h2>
              </div>
              <input
                type="text"
                value={ledgerSearch}
                onChange={(e) => setLedgerSearch(e.target.value)}
                placeholder="Search TX ID, User ID, or note..."
                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#070910] border border-slate-800 text-xs text-white sm:w-72"
              />
            </div>

            {filteredAdminLedger.length === 0 ? (
              <div className="p-6 rounded-xl bg-[#070910] border border-slate-800/80 text-center text-xs text-slate-400">
                No ledger transactions match this query.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-800/80 bg-[#070910]">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-800/80 text-slate-400">
                      <th className="py-2.5 px-3 font-semibold">TX ID</th>
                      <th className="py-2.5 px-3 font-semibold">User</th>
                      <th className="py-2.5 px-3 font-semibold">Type / Description</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Amount</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {filteredAdminLedger.slice(0, 60).map((tx: LedgerTransaction) => (
                      <tr key={tx.id} className="hover:bg-[#0D101B]">
                        <td className="py-2.5 px-3 font-mono text-blue-300 whitespace-nowrap">
                          {tx.id}
                        </td>
                        <td className="py-2.5 px-3">
                          <p className="font-semibold text-white">{tx.userName}</p>
                          <p className="font-mono text-[10px] text-slate-400">{tx.userId}</p>
                        </td>
                        <td className="py-2.5 px-3">
                          <p className="text-slate-200 font-semibold">{tx.type}</p>
                          <p className="text-[11px] text-slate-400 truncate max-w-xs">
                            {tx.description}
                          </p>
                        </td>
                        <td
                          className={`py-2.5 px-3 text-right font-mono font-bold tabular-nums whitespace-nowrap ${
                            tx.direction === 'debit' ? 'text-amber-300' : 'text-emerald-300'
                          }`}
                        >
                          {tx.direction === 'debit' ? '-' : '+'}
                          {tx.amount.toLocaleString()} DNex
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          <span className="text-slate-200 font-semibold">{tx.status}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Complete Admin Audit Logs */}
          <div className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-violet-400" />
                <h2 className="font-display text-xl font-bold text-white">
                  Complete Audit Logs ({adminAuditLogs.length})
                </h2>
              </div>
            </div>

            {adminAuditLogs.length === 0 ? (
              <div className="p-6 rounded-xl bg-[#070910] border border-slate-800/80 text-center text-xs text-slate-400">
                No administrative audit logs recorded yet.
              </div>
            ) : (
              <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                {adminAuditLogs.map((log: AdminAuditLog) => {
                  const { dateStr, timeStr } = formatLogDateTime(log.createdAt);
                  return (
                    <div
                      key={log.id}
                      className="p-3 rounded-xl bg-[#070910] border border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-[11px] text-slate-400">
                          <span className="text-blue-300 font-semibold">{log.category}</span>
                          {' · '}
                          <span className="font-mono">{log.action}</span>
                          {' · '}
                          <span>
                            {dateStr} {timeStr}
                          </span>
                        </p>
                        <p className="text-white font-semibold truncate">
                          Admin: {log.adminName} → Target: {log.targetUserName}
                        </p>
                        <p className="text-slate-400 truncate">{log.note}</p>
                      </div>
                      <div className="text-right font-mono shrink-0">
                        <p className="text-amber-300 font-semibold tabular-nums">
                          {log.amount.toLocaleString()} DNex
                        </p>
                        <p className="text-[10px] text-slate-400 tabular-nums">
                          {log.balanceBefore} → {log.balanceAfter}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SECTION: TOURNAMENTS CRUD + JOINED PLAYERS ROSTER */}
      {section === 'tournaments' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            ref={tournamentFormRef}
            onSubmit={(e) => void handleSaveTournament(e)}
            className={`lg:col-span-5 lg:sticky lg:top-20 bg-[#0D101B] rounded-2xl p-5 space-y-4 border scroll-mt-20 ${
              editingId
                ? 'border-blue-500/60 esports-glow-blue'
                : 'border-slate-800/90'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                {editingId && <Pencil className="w-4 h-4 text-blue-400 shrink-0" />}
                <h2 className="font-display text-xl font-bold text-white truncate">
                  {editingId ? 'Edit Tournament' : 'Create Tournament'}
                </h2>
              </div>
              {editingId && (
                <button
                  type="button"
                  onClick={resetTournamentForm}
                  className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-blue-300 cursor-pointer shrink-0"
                >
                  Cancel Edit
                </button>
              )}
            </div>

            {editingId && (
              <div className="rounded-xl bg-blue-500/10 border border-blue-500/35 px-3 py-2 text-xs text-blue-200 flex items-center justify-between gap-2">
                <span className="truncate">
                  Editing: <strong>{tTitle || 'Selected Tournament'}</strong>
                </span>
                <span className="font-mono text-[10px] text-blue-300 shrink-0">
                  Update &amp; Save
                </span>
              </div>
            )}

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Title</label>
                <input
                  type="text"
                  required
                  value={tTitle}
                  onChange={(e) => setTTitle(e.target.value)}
                  placeholder="e.g. Bermuda Apex Clash"
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#070910] border border-slate-800 text-sm text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Mode</label>
                  <select
                    value={tMode}
                    onChange={(e) => setTMode(e.target.value as TournamentMode)}
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#070910] border border-slate-800 text-sm text-white"
                  >
                    <option value="SOLO">SOLO</option>
                    <option value="DUO">DUO</option>
                    <option value="SQUAD">SQUAD</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Map</label>
                  <input
                    type="text"
                    required
                    value={tMap}
                    onChange={(e) => setTMap(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#070910] border border-slate-800 text-sm text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Banner</label>
                <select
                  value={tBanner}
                  onChange={(e) => setTBanner(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#070910] border border-slate-800 text-sm text-white"
                >
                  {BANNER_PRESETS.map((b) => (
                    <option key={b.url} value={b.url}>
                      {b.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Date</label>
                  <input
                    type="text"
                    required
                    value={tDate}
                    onChange={(e) => setTDate(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#070910] border border-slate-800 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Time</label>
                  <input
                    type="text"
                    required
                    value={tTime}
                    onChange={(e) => setTTime(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#070910] border border-slate-800 text-sm text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Entry (Coins)</label>
                  <input
                    type="number"
                    min={0}
                    value={tEntryFee}
                    onChange={(e) => setTEntryFee(Number(e.target.value))}
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#070910] border border-slate-800 text-sm font-mono text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Reward Pool (Coins)</label>
                  <input
                    type="number"
                    min={0}
                    value={tPrizePool}
                    onChange={(e) => setTPrizePool(Number(e.target.value))}
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#070910] border border-slate-800 text-sm font-mono text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Per Kill (Coins)</label>
                  <input
                    type="number"
                    min={0}
                    max={100000}
                    value={tPerKill}
                    onChange={(e) => setTPerKill(Number(e.target.value))}
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#070910] border border-slate-800 text-sm font-mono text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Slots</label>
                  <input
                    type="number"
                    min={2}
                    max={500}
                    value={tSlots}
                    onChange={(e) => setTSlots(Number(e.target.value))}
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#070910] border border-slate-800 text-sm font-mono text-white"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-300">
                  Match Start Date & Time (Triggers 5-Min Reminder)
                </label>
                <input
                  type="datetime-local"
                  value={tStartLocal}
                  onChange={(e) => {
                    const val = e.target.value;
                    setTStartLocal(val);
                    const parsed = new Date(val).getTime();
                    if (Number.isFinite(parsed) && parsed > 0) {
                      syncStartTimestampLabels(parsed);
                    }
                  }}
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#070910] border border-slate-800 text-xs font-mono text-white"
                />
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {[
                    { label: '+5 min', ms: 5 * 60 * 1000 },
                    { label: '+15 min', ms: 15 * 60 * 1000 },
                    { label: '+1 hr', ms: 60 * 60 * 1000 },
                    { label: '+24 hrs', ms: 24 * 60 * 60 * 1000 },
                  ].map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => syncStartTimestampLabels(Date.now() + preset.ms)}
                      className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-medium text-slate-300 cursor-pointer"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 items-center">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Status</label>
                  <select
                    value={tStatus}
                    onChange={(e) => setTStatus(e.target.value as TournamentStatus)}
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#070910] border border-slate-800 text-sm text-white"
                  >
                    <option value="Upcoming">Upcoming</option>
                    <option value="Live">Live</option>
                    <option value="Completed">Completed</option>
                  </select>
                </div>
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-300 pt-5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={tFeatured}
                    onChange={(e) => setTFeatured(e.target.checked)}
                    className="w-4 h-4 accent-blue-500"
                  />
                  Featured Tournament
                </label>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Instructions
                </label>
                <textarea
                  rows={2}
                  value={tInstructions}
                  onChange={(e) => setTInstructions(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#070910] border border-slate-800 text-xs text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Rules</label>
                <textarea
                  rows={3}
                  value={tRules}
                  onChange={(e) => setTRules(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#070910] border border-slate-800 text-xs text-white"
                />
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="submit"
                disabled={tSaving}
                className="flex-1 min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {editingId ? <Pencil className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                {tSaving ? 'Saving...' : editingId ? 'Save Changes' : 'Create Tournament'}
              </button>
              {editingId && (
                <button
                  type="button"
                  onClick={resetTournamentForm}
                  className="min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-semibold cursor-pointer"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>

          <div className="lg:col-span-7 space-y-3">
            <div className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-white">
                    Your Tournaments ({filteredTournamentsList.length}/{tournaments.length})
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Click <strong className="text-slate-200">Joined Players</strong> on any tournament to view Game Names &amp; UIDs.
                  </p>
                </div>
                {tournaments.some((t) => t.status === 'Live' || t.status === 'Upcoming') && (
                  <button
                    type="button"
                    disabled={clearingRunning}
                    onClick={async () => {
                      setClearingRunning(true);
                      try {
                        await deleteAllRunningTournaments();
                      } finally {
                        setClearingRunning(false);
                      }
                    }}
                    className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/40 text-red-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    {clearingRunning ? 'Clearing...' : 'Clear Running'}
                  </button>
                )}
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={tourneySearch}
                    onChange={(e) => setTourneySearch(e.target.value)}
                    placeholder="Search tournament, player Game Name, or UID..."
                    className="w-full min-h-[38px] pl-8 pr-3 py-1.5 rounded-xl bg-[#070910] border border-slate-800 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div className="flex items-center gap-1 p-1 bg-[#070910] border border-slate-800 rounded-xl overflow-x-auto shrink-0">
                  {(['ALL', 'Live', 'Upcoming', 'Completed'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setTourneyStatusFilter(st)}
                      className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                        tourneyStatusFilter === st
                          ? 'bg-slate-800 text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {st === 'ALL' ? 'All' : st}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {filteredTournamentsList.length === 0 && (
              <div className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-8 text-center space-y-1.5">
                <Trophy className="w-8 h-8 text-slate-600 mx-auto" />
                <p className="text-sm font-semibold text-white">
                  {tournaments.length === 0 ? 'No running tournaments right now' : 'No matching tournaments'}
                </p>
                <p className="text-xs text-slate-400">
                  {tournaments.length === 0
                    ? 'Use the Create Tournament form on the left to publish your own match.'
                    : 'Try clearing your search or status filter above.'}
                </p>
              </div>
            )}

            {filteredTournamentsList.map((t) => {
              const isBeingEdited = editingId === t.id;
              const joinedRegs = registrationsByTournament[t.id] || [];
              const joinedCount = joinedRegs.length;
              const fillPct = Math.min(
                100,
                Math.round((Math.max(joinedCount, t.registeredCount) / Math.max(1, t.totalSlots)) * 100),
              );
              const isRosterOpen = Boolean(expandedRosterIds[t.id]);
              const isConfirmingDelete = confirmDeleteTourneyId === t.id;

              return (
                <div
                  key={t.id}
                  className={`bg-[#0D101B] border rounded-2xl overflow-hidden transition-colors ${
                    isBeingEdited ? 'border-blue-500/60 bg-blue-950/15' : 'border-slate-800/90'
                  }`}
                >
                  <div className="p-4 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                          <span className="text-blue-300 font-semibold">{t.mode}</span>
                          <span>·</span>
                          <span
                            className={
                              t.status === 'Live'
                                ? 'text-emerald-400 font-semibold'
                                : t.status === 'Upcoming'
                                  ? 'text-violet-300 font-semibold'
                                  : 'text-slate-400'
                            }
                          >
                            {t.status}
                          </span>
                          <span>·</span>
                          <span className="font-mono tabular-nums text-white font-semibold">
                            {joinedCount} Joined
                          </span>
                          <span className="text-slate-500">/</span>
                          <span className="font-mono tabular-nums">
                            {t.totalSlots} slots
                          </span>
                          {isBeingEdited && (
                            <>
                              <span>·</span>
                              <span className="text-blue-300 font-semibold">Editing Now</span>
                            </>
                          )}
                        </div>
                        <h3 className="text-base font-semibold text-white truncate">{t.title}</h3>
                        <p className="text-xs text-slate-400">
                          {t.matchDate} · {t.matchTime} · {t.mapName} · Reward{' '}
                          <span className="font-mono text-amber-300">
                            {t.prizePool.toLocaleString()} Coins
                          </span>
                          {(t.perKill ?? 0) > 0 ? ` · Per Kill ${t.perKill} Coins` : ''}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => toggleRosterExpand(t.id)}
                        className={`min-h-[38px] px-3.5 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors whitespace-nowrap ${
                          isRosterOpen
                            ? 'bg-blue-600 border-blue-500 text-white'
                            : 'bg-[#070910] hover:bg-slate-800 border-slate-700 text-blue-200'
                        }`}
                      >
                        <Users className="w-3.5 h-3.5" />
                        <span>Joined Players ({joinedCount})</span>
                        {isRosterOpen ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>

                    {/* Slot Progress Bar */}
                    <div className="h-1 w-full bg-slate-800/90 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-blue-500 to-violet-500 rounded-full transition-all duration-300"
                        style={{ width: `${fillPct}%` }}
                      />
                    </div>

                    {/* Tournament Action Buttons */}
                    <div className="flex flex-wrap items-center gap-2">
                      {t.status === 'Upcoming' && (
                        <button
                          type="button"
                          onClick={() => void setTournamentStatus(t.id, 'Live')}
                          className="min-h-[36px] px-3 py-1.5 rounded-lg bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/40 text-blue-200 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                        >
                          <Play className="w-3.5 h-3.5" />
                          Start
                        </button>
                      )}
                      {t.status !== 'Completed' && (
                        <button
                          type="button"
                          onClick={() => {
                            handleSelectResultTournament(t.id);
                            setSection('results');
                          }}
                          className="min-h-[36px] px-3 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-200 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                        >
                          <Trophy className="w-3.5 h-3.5" />
                          Complete &amp; Award Coins
                        </button>
                      )}
                      {t.status === 'Live' && (
                        <button
                          type="button"
                          onClick={() => void setTournamentStatus(t.id, 'Completed')}
                          className="min-h-[36px] px-3 py-1.5 rounded-lg bg-violet-600/20 hover:bg-violet-600/30 border border-violet-500/40 text-violet-200 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                        >
                          <Square className="w-3.5 h-3.5" />
                          End
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          void handleLoadRoomCred(t.id);
                          setSection('rooms');
                        }}
                        className="min-h-[36px] px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <KeyRound className="w-3.5 h-3.5 text-blue-400" />
                        Room
                      </button>
                      <button
                        type="button"
                        onClick={() => handleLoadEditTournament(t)}
                        className="min-h-[36px] px-3 py-1.5 rounded-lg bg-blue-500/15 hover:bg-blue-500/25 border border-blue-500/35 text-blue-200 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        Edit
                      </button>
                      {isConfirmingDelete ? (
                        <div className="flex items-center gap-1.5 ml-auto">
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeleteTourneyId(null);
                              void deleteTournament(t.id);
                            }}
                            className="min-h-[36px] px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-semibold cursor-pointer"
                          >
                            Confirm Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteTourneyId(null)}
                            className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-slate-800 text-slate-300 text-xs cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteTourneyId(t.id)}
                          className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-300 text-xs cursor-pointer ml-auto"
                          aria-label={`Delete ${t.title}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Expandable Joined Players Roster (Game Name + UID) */}
                  <AnimatePresence initial={false}>
                    {isRosterOpen && (
                      <motion.div
                        initial={prefersReduced ? false : { opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={prefersReduced ? undefined : { opacity: 0 }}
                        transition={{ duration: prefersReduced ? 0 : 0.15 }}
                        className="border-t border-slate-800/90 bg-[#070910] p-4 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="text-xs text-slate-300">
                            <span className="font-semibold text-white">
                              Joined Players ({joinedCount})
                            </span>
                            <span className="mx-1.5 text-slate-600">·</span>
                            <span className="text-emerald-400">Auto-Joined</span>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            {joinedRegs.length > 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  void handleCopyText(
                                    joinedRegs
                                      .map((r, i) => `${i + 1}. ${r.ign || r.playerName} - ${r.ffUid}`)
                                      .join('\n'),
                                    `all_${t.id}`,
                                    'Player list & UIDs',
                                  )
                                }
                                className="min-h-[32px] px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                {copiedUidKey === `all_${t.id}` ? (
                                  <Check className="w-3 h-3 text-emerald-400" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                                Copy All Names &amp; UIDs
                              </button>
                            )}
                          </div>
                        </div>

                        {joinedRegs.length === 0 ? (
                          <p className="text-xs text-slate-500 py-3 text-center">
                            No players have joined this tournament yet.
                          </p>
                        ) : (
                          <div className="overflow-x-auto rounded-xl border border-slate-800/80 bg-[#0A0D16]">
                            <table className="w-full text-left text-xs">
                              <thead>
                                <tr className="border-b border-slate-800/80 text-slate-400">
                                  <th className="py-2 px-3 font-semibold w-10">#</th>
                                  <th className="py-2 px-3 font-semibold">Game Name (ID Name)</th>
                                  <th className="py-2 px-3 font-semibold">Free Fire UID</th>
                                  <th className="py-2 px-3 font-semibold">Status</th>
                                  <th className="py-2 px-3 font-semibold text-right">Actions</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-800/60">
                                {joinedRegs.map((reg, idx) => {
                                  const docId = reg.id || `${reg.tournamentId}_${reg.userId}`;
                                  const isBusy = Boolean(busyRegIds[docId]);
                                  const gameName = reg.ign || reg.playerName || 'Player';
                                  const copyKey = `uid_${docId}`;
                                  return (
                                    <tr key={docId} className="hover:bg-slate-900/50 transition-colors">
                                      <td className="py-2.5 px-3 font-mono text-slate-500 tabular-nums">
                                        {String(idx + 1).padStart(2, '0')}
                                      </td>
                                      <td className="py-2.5 px-3">
                                        <p className="font-semibold text-white">{gameName}</p>
                                        {reg.teamName && (
                                          <p className="text-[11px] text-slate-400">
                                            Team: {reg.teamName}
                                          </p>
                                        )}
                                      </td>
                                      <td className="py-2.5 px-3">
                                        <div className="flex items-center gap-1.5">
                                          <span className="font-mono text-blue-300 tabular-nums font-semibold">
                                            {reg.ffUid}
                                          </span>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              void handleCopyText(reg.ffUid, copyKey, `${gameName} UID`)
                                            }
                                            className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
                                            aria-label={`Copy UID for ${gameName}`}
                                          >
                                            {copiedUidKey === copyKey ? (
                                              <Check className="w-3 h-3 text-emerald-400" />
                                            ) : (
                                              <Copy className="w-3 h-3" />
                                            )}
                                          </button>
                                        </div>
                                        {reg.teammateUids && reg.teammateUids.length > 0 && (
                                          <p className="text-[10px] font-mono text-slate-400 tabular-nums mt-0.5">
                                            Mates: {reg.teammateUids.join(', ')}
                                          </p>
                                        )}
                                      </td>
                                      <td className="py-2.5 px-3 whitespace-nowrap">
                                        <span className="font-semibold text-emerald-400">
                                          Joined
                                        </span>
                                      </td>
                                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                                        <button
                                          type="button"
                                          disabled={isBusy}
                                          onClick={() => void handleRemoveJoinedPlayer(docId)}
                                          className="min-h-[30px] px-2.5 py-1 rounded-lg bg-red-500/15 hover:bg-red-500/25 border border-red-500/40 text-red-300 text-[11px] font-semibold disabled:opacity-50 cursor-pointer"
                                        >
                                          Remove
                                        </button>
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SECTION: CUSTOM ROOM ID & PASSWORD + VISIBILITY SCHEDULE */}
      {section === 'rooms' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={(e) => void handleSaveRoom(e)}
            className="lg:col-span-6 bg-[#0D101B] border border-slate-800/90 rounded-2xl p-6 space-y-5"
          >
            <div className="flex items-center gap-2">
              <KeyRound className="w-5 h-5 text-blue-400" />
              <h2 className="font-display text-2xl font-bold text-white">
                Custom Room ID &amp; Password
              </h2>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              Save Room ID and Password early—even before 5 minutes—as a hidden draft, set it to auto-unlock 5 minutes before match start, or show it immediately. Joined players can unlock and copy credentials securely in their Match Lobby.
            </p>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Select Tournament
                </label>
                <select
                  value={roomTourneyId}
                  onChange={(e) => void handleLoadRoomCred(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#070910] border border-slate-800 text-sm text-white"
                >
                  <option value="">-- Choose a Tournament --</option>
                  {tournaments.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title} ({t.status})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 allow-room-copy">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Custom Room ID
                  </label>
                  <input
                    type="text"
                    value={roomIdInput}
                    onChange={(e) => setRoomIdInput(e.target.value)}
                    placeholder="e.g. 88429104"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#070910] border border-slate-800 text-sm font-mono text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Room Password
                  </label>
                  <input
                    type="text"
                    value={roomPassInput}
                    onChange={(e) => setRoomPassInput(e.target.value)}
                    placeholder="e.g. DNX99"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#070910] border border-slate-800 text-sm font-mono text-white"
                  />
                </div>
              </div>

              {/* Visibility Timing Option */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-300">
                  User Visibility Control
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {[
                    { key: 'before5m' as const, label: 'Auto 5 Min Before' },
                    { key: 'now' as const, label: 'Visible Now' },
                    { key: 'hidden' as const, label: 'Keep Hidden Draft' },
                  ].map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setRoomVisMode(opt.key)}
                      className={`min-h-[40px] px-3 py-2 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                        roomVisMode === opt.key
                          ? 'bg-blue-600/25 border-blue-500 text-blue-200'
                          : 'bg-[#070910] border-slate-800 text-slate-400 hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                {roomTourneyId &&
                  roomVisMode === 'before5m' &&
                  (() => {
                    const target = tournaments.find((t) => t.id === roomTourneyId);
                    if (!target) return null;
                    const unlockAt = new Date(Math.max(0, target.startTimestamp - 5 * 60 * 1000));
                    return (
                      <p className="text-[11px] text-blue-300">
                        Scheduled to unlock automatically at {unlockAt.toLocaleString()} (5 mins before start).
                      </p>
                    );
                  })()}
              </div>
            </div>

            <button
              type="submit"
              disabled={roomSaving || !roomTourneyId}
              className="w-full min-h-[44px] px-6 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 disabled:opacity-50 text-white text-sm font-semibold cursor-pointer"
            >
              {roomSaving
                ? 'Saving...'
                : roomVisMode === 'hidden'
                  ? 'Save Room Details (Hidden)'
                  : roomVisMode === 'before5m'
                    ? 'Save & Schedule 5-Min Auto-Reveal'
                    : 'Save & Make Visible Now'}
            </button>
          </form>

          {/* Quick Live Visibility Toggles */}
          <div className="lg:col-span-6 bg-[#0D101B] border border-slate-800/90 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-xl font-bold text-white">
                Match Room Visibility Controls
              </h3>
              <span className="text-xs text-slate-400">Instant Admin Override</span>
            </div>
            <p className="text-xs text-slate-400">
              Toggle Room ID &amp; Password visibility on or off for joined players at any time.
            </p>

            <div className="space-y-3">
              {tournaments
                .filter((t) => t.status !== 'Completed')
                .map((t) => {
                  const isHidden = t.roomVisible === false;
                  const isScheduled = !isHidden && (t.roomRevealAt ?? 0) > Date.now();
                  const fiveMinAt = Math.max(0, t.startTimestamp - 5 * 60 * 1000);
                  return (
                    <div
                      key={t.id}
                      className="p-3.5 rounded-xl bg-[#070910] border border-slate-800/90 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-sm font-semibold text-white truncate">{t.title}</p>
                        <p className="text-[11px] text-slate-400">
                          {isHidden
                            ? 'Status: Hidden by Admin'
                            : isScheduled
                              ? `Status: Scheduled (${new Date(t.roomRevealAt!).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`
                              : 'Status: Visible to Joined Players'}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => void toggleRoomVisibility(t.id, true, 0)}
                          className={`min-h-[34px] px-2.5 py-1 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer ${
                            !isHidden && !isScheduled
                              ? 'bg-emerald-500/20 border border-emerald-500/50 text-emerald-300'
                              : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                          }`}
                        >
                          <Eye className="w-3 h-3" />
                          Show Now
                        </button>
                        <button
                          type="button"
                          onClick={() => void toggleRoomVisibility(t.id, true, fiveMinAt)}
                          className={`min-h-[34px] px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                            isScheduled
                              ? 'bg-blue-500/20 border border-blue-500/50 text-blue-200'
                              : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                          }`}
                        >
                          5m Auto
                        </button>
                        <button
                          type="button"
                          onClick={() => void toggleRoomVisibility(t.id, false, 0)}
                          className={`min-h-[34px] px-2.5 py-1 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer ${
                            isHidden
                              ? 'bg-amber-500/20 border border-amber-500/50 text-amber-200'
                              : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                          }`}
                        >
                          <EyeOff className="w-3 h-3" />
                          Hide
                        </button>
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>
        </div>
      )}

      {/* SECTION: CUSTOM NOTIFICATIONS & ANNOUNCEMENTS */}
      {section === 'announcements' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={(e) => void handleSendAnnouncement(e)}
            className="lg:col-span-5 bg-[#0D101B] border border-slate-800/90 rounded-2xl p-5 space-y-4"
          >
            <div className="flex items-center gap-2">
              <BellRing className="w-5 h-5 text-blue-400" />
              <h2 className="font-display text-xl font-bold text-white">
                Send Custom Notification to All Users
              </h2>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              Instantly pushes a live in-app alert banner, chime, notification center item, and browser push notification to every user on the app or website.
            </p>

            <div className="flex flex-wrap gap-1.5">
              {[
                {
                  label: 'Room Live',
                  title: 'Room ID & Password Live',
                  msg: 'Custom Room ID and Password are now open in your Match Lobby. Join on time!',
                  priority: 'Urgent' as const,
                },
                {
                  label: 'Match Soon',
                  title: 'Tournament Starting Soon',
                  msg: 'Get ready warriors! Your match lobby opens in 10 minutes. Keep notifications on.',
                  priority: 'Urgent' as const,
                },
                {
                  label: 'New Match',
                  title: 'New Free Tournament Open',
                  msg: 'Registration is now open for our next Free Fire tournament. Claim your slot now!',
                  priority: 'Normal' as const,
                },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setAnnTitle(preset.title);
                    setAnnMsg(preset.msg);
                    setAnnPriority(preset.priority);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-[#070910] hover:bg-slate-800 border border-slate-800 text-[11px] font-semibold text-blue-300 cursor-pointer"
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Audience</label>
                <select
                  value={annTourneyId}
                  onChange={(e) => setAnnTourneyId(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#070910] border border-slate-800 text-sm text-white"
                >
                  <option value="global">Every App &amp; Website User (Global)</option>
                  {tournaments.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Priority</label>
                <select
                  value={annPriority}
                  onChange={(e) => setAnnPriority(e.target.value as 'Normal' | 'Urgent')}
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#070910] border border-slate-800 text-sm text-white"
                >
                  <option value="Normal">Normal Notification</option>
                  <option value="Urgent">Urgent Alert</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Notification Title
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={100}
                  value={annTitle}
                  onChange={(e) => setAnnTitle(e.target.value)}
                  placeholder="e.g. Custom Room Created"
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#070910] border border-slate-800 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Custom Message
                </label>
                <textarea
                  rows={3}
                  required
                  minLength={4}
                  maxLength={800}
                  value={annMsg}
                  onChange={(e) => setAnnMsg(e.target.value)}
                  placeholder="Write your custom notification for all users..."
                  className="w-full px-3 py-2 rounded-xl bg-[#070910] border border-slate-800 text-xs text-white"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Megaphone className="w-4 h-4" />
              Send Notification to All Users
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-xl font-bold text-white">
                Sent Notifications ({announcements.length})
              </h3>
            </div>
            {announcements.length === 0 ? (
              <div className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-8 text-center text-xs text-slate-400">
                No notifications sent yet. Use the form on the left to notify all users.
              </div>
            ) : (
              announcements.map((a) => (
                <div
                  key={a.id}
                  className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-4 flex items-start justify-between gap-4"
                >
                  <div className="space-y-1">
                    <p className="text-xs text-blue-300">
                      {a.tournamentTitle} · {a.priority}
                    </p>
                    <h4 className="text-sm font-semibold text-white">{a.title}</h4>
                    <p className="text-xs text-slate-400">{a.message}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void deleteAnnouncement(a.id)}
                    className="min-h-[38px] px-2.5 py-1.5 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-300 cursor-pointer"
                    aria-label="Delete notification"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* SECTION: RESULTS & WINNERS + AUTOMATIC PER-KILL PAYOUTS */}
      {section === 'results' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={(e) => void handleDeclareResult(e)}
            className="lg:col-span-6 bg-[#0D101B] border border-slate-800/90 rounded-2xl p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Trophy className="w-5 h-5 text-amber-400" />
                <h2 className="font-display text-xl font-bold text-white">
                  Complete Match &amp; Award Coins
                </h2>
              </div>
              {selectedResTourney && (
                <span className="text-[11px] font-mono px-2.5 py-1 rounded-lg bg-blue-500/15 border border-blue-500/35 text-blue-200">
                  Per-Kill Rate: {selectedResTourney.perKill || 0} Coins
                </span>
              )}
            </div>

            <p className="text-xs text-slate-400 leading-relaxed">
              Enter placement reward and <strong className="text-slate-200">Per-Kill Coins</strong> for linked players. Completing the match securely credits each winner&apos;s Virtual Coin Wallet without duplicate payouts.
            </p>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Tournament
              </label>
              <select
                value={resTourneyId}
                onChange={(e) => handleSelectResultTournament(e.target.value)}
                required
                className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#070910] border border-slate-800 text-sm text-white"
              >
                <option value="">-- Select Tournament --</option>
                {tournaments.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title} ({t.mode} · {t.status})
                  </option>
                ))}
              </select>
            </div>

            {[
              {
                label: '1st Place Winner',
                ign: p1Ign,
                setIgn: setP1Ign,
                uid: p1Uid,
                setUid: setP1Uid,
                team: p1Team,
                setTeam: setP1Team,
                prize: p1Prize,
                setPrize: setP1Prize,
                kills: p1Kills,
                setKills: setP1Kills,
                killPay: p1KillPay,
                setKillPay: setP1KillPay,
                userId: p1UserId,
                setUserId: setP1UserId,
              },
              {
                label: '2nd Place Winner',
                ign: p2Ign,
                setIgn: setP2Ign,
                uid: p2Uid,
                setUid: setP2Uid,
                team: p2Team,
                setTeam: setP2Team,
                prize: p2Prize,
                setPrize: setP2Prize,
                kills: p2Kills,
                setKills: setP2Kills,
                killPay: p2KillPay,
                setKillPay: setP2KillPay,
                userId: p2UserId,
                setUserId: setP2UserId,
              },
              {
                label: '3rd Place Winner',
                ign: p3Ign,
                setIgn: setP3Ign,
                uid: p3Uid,
                setUid: setP3Uid,
                team: p3Team,
                setTeam: setP3Team,
                prize: p3Prize,
                setPrize: setP3Prize,
                kills: p3Kills,
                setKills: setP3Kills,
                killPay: p3KillPay,
                setKillPay: setP3KillPay,
                userId: p3UserId,
                setUserId: setP3UserId,
              },
            ].map((slot) => {
              const slotTotal = (Number(slot.prize) || 0) + (Number(slot.killPay) || 0);
              const perKillRate = selectedResTourney?.perKill || 0;
              return (
                <div
                  key={slot.label}
                  className="p-3.5 rounded-xl bg-[#070910] border border-slate-800 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-blue-300">{slot.label}</p>
                    {slot.userId ? (
                      <span className="text-[11px] font-mono text-emerald-300">
                        Auto-Credit: {slotTotal.toLocaleString()} Coins
                      </span>
                    ) : (
                      <span className="text-[11px] text-amber-400">
                        Select account below to credit Coin Wallet
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      required
                      value={slot.ign}
                      onChange={(e) => slot.setIgn(e.target.value)}
                      placeholder="Winner IGN"
                      className="min-h-[40px] px-3 py-1.5 rounded-lg bg-[#0D101B] border border-slate-800 text-xs text-white"
                    />
                    <input
                      type="text"
                      required
                      value={slot.uid}
                      onChange={(e) => slot.setUid(e.target.value.replace(/\D/g, '').slice(0, 12))}
                      placeholder="FF UID (8-12 digits)"
                      className="min-h-[40px] px-3 py-1.5 rounded-lg bg-[#0D101B] border border-slate-800 text-xs font-mono text-white"
                    />
                    <input
                      type="text"
                      value={slot.team}
                      onChange={(e) => slot.setTeam(e.target.value)}
                      placeholder="Team Name (optional)"
                      className="min-h-[40px] px-3 py-1.5 rounded-lg bg-[#0D101B] border border-slate-800 text-xs text-white"
                    />
                    <div>
                      <label className="block text-[10px] text-slate-400 mb-0.5">
                        Rank Reward (Coins)
                      </label>
                      <input
                        type="number"
                        min={0}
                        required
                        value={slot.prize}
                        onChange={(e) => slot.setPrize(Number(e.target.value))}
                        placeholder="Coins"
                        className="w-full min-h-[38px] px-3 py-1 rounded-lg bg-[#0D101B] border border-slate-800 text-xs font-mono text-white"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[10px] text-slate-400 mb-0.5">
                        Kills (optional)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={500}
                        value={slot.kills}
                        onChange={(e) => {
                          const k = Math.max(0, Math.trunc(Number(e.target.value) || 0));
                          slot.setKills(k);
                          if (perKillRate > 0) {
                            slot.setKillPay(k * perKillRate);
                          }
                        }}
                        placeholder="0"
                        className="w-full min-h-[38px] px-3 py-1 rounded-lg bg-[#0D101B] border border-slate-800 text-xs font-mono text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-emerald-300 font-semibold mb-0.5">
                        Per-Kill Bonus (Coins)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={1000000}
                        value={slot.killPay}
                        onChange={(e) =>
                          slot.setKillPay(Math.max(0, Number(e.target.value) || 0))
                        }
                        placeholder="Per-Kill Coins"
                        className="w-full min-h-[38px] px-3 py-1 rounded-lg bg-[#0D101B] border border-emerald-500/35 text-xs font-mono text-emerald-200"
                      />
                    </div>
                  </div>

                  <select
                    value={slot.userId}
                    onChange={(e) => {
                      const uid = e.target.value;
                      slot.setUserId(uid);
                      const regMatch = selectedResRegs.find((r) => r.userId === uid);
                      const userMatch = allUsers.find((u) => u.uid === uid);
                      if (regMatch) {
                        slot.setIgn(regMatch.ign || regMatch.playerName);
                        if (regMatch.ffUid) slot.setUid(regMatch.ffUid);
                        if (regMatch.teamName) slot.setTeam(regMatch.teamName);
                      } else if (userMatch) {
                        if (userMatch.ign) slot.setIgn(userMatch.ign);
                        else if (!slot.ign) slot.setIgn(userMatch.displayName);
                        if (userMatch.ffUid) slot.setUid(userMatch.ffUid);
                      }
                    }}
                    className="w-full min-h-[38px] px-3 py-1.5 rounded-lg bg-[#0D101B] border border-slate-800 text-xs text-slate-300"
                  >
                    <option value="">Link Player Account (Auto-credits Coin Wallet)</option>
                    {selectedResRegs.length > 0 && (
                      <optgroup label="Registered Match Players">
                        {selectedResRegs.map((r) => (
                          <option key={`reg_${r.userId}`} value={r.userId}>
                            {r.playerName && r.playerName !== r.ign
                              ? `${r.ign} (${r.playerName})`
                              : r.ign}{' '}
                            — UID {r.ffUid}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    <optgroup label="All App Users">
                      {allUsers.map((u) => (
                        <option key={u.uid} value={u.uid}>
                          {u.displayName} {u.ign ? `(${u.ign})` : ''}
                        </option>
                      ))}
                    </optgroup>
                  </select>
                </div>
              );
            })}

            {/* Additional Players Per-Kill Earnings */}
            {resTourneyId && (
              <div className="p-3.5 rounded-xl bg-[#070910] border border-slate-800 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-violet-300">
                      Other Match Players — Per-Kill Earnings
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Credit per-kill winnings to non-podium players automatically.
                    </p>
                  </div>
                </div>

                {(Object.values(playerKillInputs) as KillRewardEntry[]).length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No registered participants found yet. Add a player below if needed.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                    {(Object.values(playerKillInputs) as KillRewardEntry[]).map((entry) => {
                      const onPodium =
                        entry.userId === p1UserId ||
                        entry.userId === p2UserId ||
                        entry.userId === p3UserId;
                      const perKillRate = selectedResTourney?.perKill || 0;
                      return (
                        <div
                          key={entry.userId}
                          className="p-2.5 rounded-lg bg-[#0D101B] border border-slate-800/90 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-white truncate">
                              {entry.ign}
                            </p>
                            <p className="text-[10px] font-mono text-slate-400">
                              UID {entry.ffUid || 'N/A'}
                            </p>
                          </div>

                          {onPodium ? (
                            <span className="text-[11px] text-blue-300 font-medium">
                              Included in Podium Winner above
                            </span>
                          ) : (
                            <div className="flex items-center gap-2 shrink-0">
                              <input
                                type="number"
                                min={0}
                                max={500}
                                value={entry.kills}
                                onChange={(e) => {
                                  const k = Math.max(0, Math.trunc(Number(e.target.value) || 0));
                                  setPlayerKillInputs((prev) => ({
                                    ...prev,
                                    [entry.userId]: {
                                      ...entry,
                                      kills: k,
                                      perKillEarnings:
                                        perKillRate > 0 ? k * perKillRate : entry.perKillEarnings,
                                    },
                                  }));
                                }}
                                aria-label={`${entry.ign} kills`}
                                placeholder="Kills"
                                className="w-16 min-h-[34px] px-2 py-1 rounded-lg bg-[#070910] border border-slate-800 text-xs font-mono text-white"
                              />
                              <input
                                type="number"
                                min={0}
                                max={1000000}
                                value={entry.perKillEarnings}
                                onChange={(e) => {
                                  const amt = Math.max(0, Number(e.target.value) || 0);
                                  setPlayerKillInputs((prev) => ({
                                    ...prev,
                                    [entry.userId]: {
                                      ...entry,
                                      perKillEarnings: amt,
                                    },
                                  }));
                                }}
                                aria-label={`${entry.ign} per kill coins`}
                                placeholder="Coins"
                                className="w-24 min-h-[34px] px-2 py-1 rounded-lg bg-[#070910] border border-emerald-500/35 text-xs font-mono text-emerald-200"
                              />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="flex items-center gap-2 pt-1">
                  <select
                    value={extraKillUserId}
                    onChange={(e) => setExtraKillUserId(e.target.value)}
                    className="flex-1 min-h-[36px] px-2.5 py-1 rounded-lg bg-[#0D101B] border border-slate-800 text-xs text-slate-300"
                  >
                    <option value="">+ Add another player for per-kill payout</option>
                    {allUsers
                      .filter((u) => !playerKillInputs[u.uid])
                      .map((u) => (
                        <option key={u.uid} value={u.uid}>
                          {u.ign || u.displayName} ({u.ffUid || 'No UID'})
                        </option>
                      ))}
                  </select>
                  <button
                    type="button"
                    disabled={!extraKillUserId}
                    onClick={() => {
                      const u = allUsers.find((item) => item.uid === extraKillUserId);
                      if (!u) return;
                      setPlayerKillInputs((prev) => ({
                        ...prev,
                        [u.uid]: {
                          userId: u.uid,
                          ign: u.ign || u.displayName,
                          ffUid: u.ffUid || '',
                          kills: 0,
                          perKillEarnings: 0,
                        },
                      }));
                      setExtraKillUserId('');
                    }}
                    className="min-h-[36px] px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs font-semibold text-white cursor-pointer"
                  >
                    Add
                  </button>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={resSubmitting}
              className="w-full min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 disabled:opacity-50 text-white text-sm font-semibold cursor-pointer"
            >
              {resSubmitting
                ? 'Completing & Crediting Wallets...'
                : 'Complete Match & Credit Winner Wallets'}
            </button>
          </form>

          <div className="lg:col-span-6 space-y-4">
            <h2 className="font-display text-xl font-bold text-white">
              Reward Distribution Status Manager
            </h2>
            {results.map((r) => (
              <div
                key={r.id}
                className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-4 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-white">{r.tournamentName}</h3>
                  <span className="text-xs font-mono text-amber-300">
                    Pool {r.totalPrizePool.toLocaleString()} Coins
                  </span>
                </div>
                {(
                  [
                    { key: 'firstPlace', label: '1st', data: r.firstPlace },
                    { key: 'secondPlace', label: '2nd', data: r.secondPlace },
                    { key: 'thirdPlace', label: '3rd', data: r.thirdPlace },
                  ] as const
                ).map((item) => {
                  const nextStatus: PayoutStatus =
                    item.data.payoutStatus === 'Paid' ? 'Pending' : 'Paid';
                  const killPay = item.data.perKillEarnings || 0;
                  return (
                    <div
                      key={item.key}
                      className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#070910] border border-slate-800/80 text-xs"
                    >
                      <div>
                        <span className="font-semibold text-blue-300 mr-2">{item.label}</span>
                        <span className="text-white font-medium">{item.data.ign}</span>
                        <span className="text-slate-400 ml-2 font-mono">
                          {item.data.prizeAmount.toLocaleString()} Coins
                          {killPay > 0 ? ` + Kill ${killPay.toLocaleString()} Coins` : ''}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          void updateWinnerPayoutStatus(r.id, item.key, nextStatus)
                        }
                        className={`min-h-[34px] px-3 py-1 rounded-lg font-semibold cursor-pointer ${
                          item.data.payoutStatus === 'Paid'
                            ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                            : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                        }`}
                      >
                        {item.data.payoutStatus === 'Paid' ? 'Credited' : 'Pending'} (Toggle)
                      </button>
                    </div>
                  );
                })}
                {r.killRewards && r.killRewards.length > 0 && (
                  <div className="pt-2 border-t border-slate-800/80 space-y-1.5">
                    <p className="text-[11px] font-semibold text-emerald-300">
                      Kill Coins Credited ({r.killRewards.length})
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {r.killRewards.map((kr) => (
                        <span
                          key={kr.userId}
                          className="text-[11px] font-mono px-2.5 py-1 rounded-lg bg-[#070910] border border-slate-800 text-slate-300"
                        >
                          {kr.ign}: {kr.kills}k · {kr.perKillEarnings.toLocaleString()} Coins
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SECTION: USERS */}
      {section === 'users' && (
        <div className="space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <Users className="w-5 h-5 text-blue-400" />
              <h2 className="font-display text-2xl font-bold text-white">
                All Registered Users ({allUsers.length})
              </h2>
              {(userSearch.trim() || userFilter !== 'ALL') && (
                <span className="px-2.5 py-0.5 rounded-lg bg-blue-500/15 border border-blue-500/30 text-[11px] font-mono text-blue-300">
                  {filteredUsers.length} matching
                </span>
              )}
            </div>

            <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2">
              <div className="flex items-center gap-1 p-1 bg-[#0D101B] border border-slate-800 rounded-xl overflow-x-auto">
                {(
                  [
                    { key: 'ALL', label: `All (${allUsers.length})` },
                    {
                      key: 'ACTIVE',
                      label: `Active (${allUsers.filter((u) => !u.isBanned).length})`,
                    },
                    {
                      key: 'ADMIN',
                      label: `Admins (${allUsers.filter((u) => adminUids.includes(u.uid) || u.uid === user.uid).length})`,
                    },
                    {
                      key: 'BANNED',
                      label: `Suspended (${allUsers.filter((u) => u.isBanned).length})`,
                    },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setUserFilter(tab.key)}
                    className={`min-h-[34px] px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                      userFilter === tab.key
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setUserSort((prev) => (prev === 'newest' ? 'oldest' : 'newest'))}
                className="min-h-[42px] px-3 py-2 rounded-xl bg-[#0D101B] border border-slate-800 hover:border-slate-700 text-xs font-semibold text-slate-200 inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                title="Toggle registration date sort order"
              >
                <ArrowUpDown className="w-3.5 h-3.5 text-blue-400" />
                {userSort === 'newest' ? 'Newest First' : 'Oldest First'}
              </button>

              <div className="relative w-full sm:w-72">
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Search name, @handle, email, FF UID, or player ID..."
                  className="min-h-[42px] pl-8 pr-3.5 py-2 rounded-xl bg-[#0D101B] border border-slate-800 text-xs text-white w-full"
                />
              </div>

              <button
                type="button"
                disabled={usersLoading || manualRefreshingUsers}
                onClick={async () => {
                  setManualRefreshingUsers(true);
                  try {
                    await refreshAdminUsers();
                  } finally {
                    setManualRefreshingUsers(false);
                  }
                }}
                className="min-h-[42px] px-3.5 py-2 rounded-xl bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/40 text-xs font-semibold text-blue-200 inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${
                    usersLoading || manualRefreshingUsers ? 'animate-spin' : ''
                  }`}
                />
                {usersLoading || manualRefreshingUsers ? 'Refreshing...' : 'Refresh'}
              </button>
            </div>
          </div>

          {usersError && (
            <div className="bg-red-500/10 border border-red-500/35 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-semibold text-red-200">
                    Could not refresh the full registered users list
                  </p>
                  <p className="text-[11px] text-red-300/80 mt-0.5">{usersError}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void refreshAdminUsers()}
                className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-red-600/30 hover:bg-red-600/45 border border-red-500/40 text-xs font-semibold text-white cursor-pointer shrink-0"
              >
                Retry
              </button>
            </div>
          )}

          <div className="bg-[#0D101B] border border-slate-800/90 rounded-2xl divide-y divide-slate-800/80">
            {usersLoading && allUsers.length === 0 ? (
              <div className="p-10 text-center space-y-2.5">
                <RefreshCw className="w-6 h-6 text-blue-400 animate-spin mx-auto" />
                <p className="text-sm font-semibold text-white">Loading registered players...</p>
                <p className="text-xs text-slate-400">
                  Syncing user profiles, wallets, ranks, and contact emails from Firestore.
                </p>
              </div>
            ) : allUsers.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <Users className="w-7 h-7 text-slate-500 mx-auto" />
                <p className="text-sm font-semibold text-white">No registered players yet</p>
                <p className="text-xs text-slate-400">
                  Registered accounts will appear here automatically after Google Sign-In.
                </p>
                <button
                  type="button"
                  onClick={() => void refreshAdminUsers()}
                  className="mt-1 min-h-[36px] px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-blue-300 cursor-pointer"
                >
                  Check Again
                </button>
              </div>
            ) : paginatedUsers.totalCount === 0 ? (
              <div className="p-8 text-center space-y-2">
                <p className="text-sm font-semibold text-white">No users match this filter</p>
                <p className="text-xs text-slate-400">
                  Try clearing the search query or switching back to All users.
                </p>
                {(userSearch || userFilter !== 'ALL') && (
                  <button
                    type="button"
                    onClick={() => {
                      setUserSearch('');
                      setUserFilter('ALL');
                    }}
                    className="mt-1 min-h-[36px] px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-blue-300 cursor-pointer"
                  >
                    Show All {allUsers.length} Users
                  </button>
                )}
              </div>
            ) : (
              paginatedUsers.pageItems.map((u) => {
                const hasAdminDoc = adminUids.includes(u.uid);
                const isSelfUser = u.uid === user.uid;
                const walletRec = walletByUserId.get(u.uid);
                const liveBal = walletRec?.balance ?? u.walletBalance ?? 0;
                const isWalletFrozen = walletRec?.status === 'Frozen';
                const playerCode = getDeeNexPlayerCode(u.uid);
                const email = userEmailsByUid[u.uid] || '';
                const rankRec = rankByUserId.get(u.uid);
                const rankLabel = rankRec
                  ? `${formatRankName(rankRec.tier, rankRec.division, rankRec.legendRankPosition)} · ${rankRec.dr.toLocaleString()} DR`
                  : 'Unranked';
                const joinedLabel =
                  u.createdAt || u.updatedAt
                    ? formatLogDateTime(u.createdAt || u.updatedAt).dateStr
                    : 'Not recorded';

                return (
                  <div key={u.uid} className="p-4 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <img
                          src={u.photoURL || ASSETS.defaultAvatar}
                          alt={u.displayName || 'Player'}
                          className="w-10 h-10 rounded-xl object-cover border border-slate-700/80 shrink-0 bg-[#070910]"
                        />
                        <div className="space-y-1 min-w-0">
                          <p className="text-sm font-semibold text-white flex flex-wrap items-center gap-1.5">
                            <span>{u.displayName || 'Arena Player'}</span>
                            {u.ign && <span className="text-blue-300 font-normal">({u.ign})</span>}
                            {u.username && (
                              <span className="text-xs font-mono text-slate-400">@{u.username}</span>
                            )}
                            {(hasAdminDoc || isSelfUser) && (
                              <span className="px-2 py-0.5 rounded bg-violet-500/20 border border-violet-500/35 text-violet-200 text-[10px] font-semibold">
                                Admin
                              </span>
                            )}
                            {isWalletFrozen && (
                              <span className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/35 text-amber-200 text-[10px] font-semibold">
                                Wallet Frozen
                              </span>
                            )}
                          </p>
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono text-slate-300 tabular-nums">
                            <span className="text-amber-300 font-semibold">
                              {liveBal.toLocaleString()} Coins
                            </span>
                            <span className="text-violet-300">Rank: {rankLabel}</span>
                            <span className="text-slate-400">
                              FF UID: {u.ffUid || 'Unlinked'}
                            </span>
                            <span className="text-slate-400">
                              Matches {u.totalJoined ?? 0} · Wins {u.totalWins ?? 0}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] font-mono text-slate-500 break-all">
                            {email && (
                              <span className="inline-flex items-center gap-1 text-slate-300">
                                <Mail className="w-3 h-3 text-blue-400 shrink-0" />
                                {email}
                              </span>
                            )}
                            <span>
                              Player ID: <span className="text-slate-300">{playerCode}</span>
                            </span>
                            <span>UID: {u.uid}</span>
                            <span>Registered: {joinedLabel}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <span
                          className={`text-xs font-semibold ${
                            u.isBanned ? 'text-red-400' : 'text-emerald-400'
                          }`}
                        >
                          {u.isBanned ? 'Suspended' : 'Active'}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setCreditUid((prev) => (prev === u.uid ? '' : u.uid));
                            setInlineAction('AdminCredit');
                            setCreditNote('Admin Coin Credit');
                          }}
                          className="min-h-[38px] px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-xs font-semibold text-amber-200 inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Coins className="w-3.5 h-3.5" />
                          Adjust Coins
                        </button>
                        {!isSelfUser && (
                          <>
                            <button
                              type="button"
                              onClick={() => void setUserAdminAccess(u.uid, !hasAdminDoc, email || undefined)}
                              className={`min-h-[38px] px-3 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                                hasAdminDoc
                                  ? 'bg-violet-500/20 hover:bg-violet-500/30 border-violet-500/40 text-violet-200'
                                  : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
                              }`}
                            >
                              <Shield className="w-3.5 h-3.5" />
                              {hasAdminDoc ? 'Revoke Admin' : 'Grant Admin'}
                            </button>
                            <button
                              type="button"
                              onClick={() => void toggleUserBan(u.uid, !u.isBanned)}
                              className="min-h-[38px] px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <Ban className="w-3.5 h-3.5" />
                              {u.isBanned ? 'Reinstate' : 'Suspend'}
                            </button>
                            {confirmRemoveUid === u.uid ? (
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={removingUid === u.uid}
                                  onClick={async () => {
                                    setRemovingUid(u.uid);
                                    try {
                                      await deletePlayerAccount(u.uid);
                                      setConfirmRemoveUid(null);
                                    } finally {
                                      setRemovingUid(null);
                                    }
                                  }}
                                  className="min-h-[38px] px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold cursor-pointer"
                                >
                                  {removingUid === u.uid ? 'Removing...' : 'Confirm Remove'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmRemoveUid(null)}
                                  className="min-h-[38px] px-2.5 py-1.5 rounded-lg bg-slate-800 text-slate-300 text-xs cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmRemoveUid(u.uid)}
                                className="min-h-[38px] px-3 py-1.5 rounded-lg bg-red-500/15 hover:bg-red-500/25 border border-red-500/35 text-xs font-semibold text-red-300 inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                Remove Player
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </div>

                    {creditUid === u.uid && (
                      <div className="p-3 rounded-xl bg-[#070910] border border-slate-800 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                        <select
                          value={inlineAction}
                          onChange={(e) => {
                            const nextAct = e.target.value as AdminWalletAction;
                            setInlineAction(nextAct);
                            setCreditNote(
                              nextAct === 'AdminCredit'
                                ? 'Admin Coin Credit'
                                : 'Admin Balance Correction',
                            );
                          }}
                          className="min-h-[38px] px-2.5 py-1.5 rounded-lg bg-[#0D101B] border border-slate-800 text-xs text-white"
                        >
                          <option value="AdminCredit">+ Credit Coins</option>
                          <option value="AdminCorrection">- Deduct / Correct</option>
                        </select>
                        <input
                          type="number"
                          min={1}
                          max={1000000}
                          value={creditAmount}
                          onChange={(e) => setCreditAmount(e.target.value)}
                          placeholder="Coins"
                          className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#0D101B] border border-slate-800 text-xs font-mono text-white sm:w-28"
                        />
                        <input
                          type="text"
                          value={creditNote}
                          onChange={(e) => setCreditNote(e.target.value)}
                          placeholder="Reason / Note"
                          maxLength={160}
                          className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#0D101B] border border-slate-800 text-xs text-white flex-1"
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await adminUpdatePlayerCoins(
                                u.uid,
                                inlineAction,
                                Number(creditAmount),
                                creditNote,
                              );
                              setCreditUid('');
                            } catch (err) {
                              showToast(
                                err instanceof Error ? err.message : 'Coin update failed.',
                                'error',
                              );
                            }
                          }}
                          className="min-h-[38px] px-4 py-1.5 rounded-lg bg-gradient-to-r from-blue-600 to-violet-600 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
                        >
                          {inlineAction === 'AdminCredit' ? 'Credit' : 'Deduct'}{' '}
                          {(Number(creditAmount) || 0).toLocaleString()} Coins
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {paginatedUsers.totalCount > 0 && (
            <div className="bg-[#0D101B] border border-slate-800/90 rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs font-mono text-slate-400">
                Showing{' '}
                <span className="text-white font-semibold">
                  {paginatedUsers.startIndex + 1}–{paginatedUsers.endIndex}
                </span>{' '}
                of{' '}
                <span className="text-white font-semibold">{paginatedUsers.totalCount}</span>{' '}
                users
              </p>

              <div className="flex flex-wrap items-center gap-2">
                <label className="text-[11px] font-mono text-slate-400 inline-flex items-center gap-1.5">
                  Per page
                  <select
                    value={userPageSize}
                    onChange={(e) => setUserPageSize(Number(e.target.value) || 10)}
                    className="min-h-[34px] px-2 py-1 rounded-lg bg-[#070910] border border-slate-800 text-xs text-white"
                  >
                    <option value={10}>10</option>
                    <option value={25}>25</option>
                    <option value={50}>50</option>
                  </select>
                </label>

                <button
                  type="button"
                  disabled={paginatedUsers.safePage <= 1}
                  onClick={() => setUserPage((p) => Math.max(1, p - 1))}
                  className="min-h-[34px] px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs font-semibold text-slate-200 inline-flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  Prev
                </button>

                <span className="text-xs font-mono text-slate-300 px-1.5">
                  Page {paginatedUsers.safePage} / {paginatedUsers.totalPages}
                </span>

                <button
                  type="button"
                  disabled={paginatedUsers.safePage >= paginatedUsers.totalPages}
                  onClick={() =>
                    setUserPage((p) => Math.min(paginatedUsers.totalPages, p + 1))
                  }
                  className="min-h-[34px] px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs font-semibold text-slate-200 inline-flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed"
                >
                  Next
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {section === 'ranks' && <AdminRanksPanel />}
      {section === 'rivals' && <AdminRivalsPanel />}
      {section === 'referrals' && <AdminReferralsMissionsPanel mode="referrals" />}
      {section === 'missions' && <AdminReferralsMissionsPanel mode="missions" />}
        </motion.div>
      </AnimatePresence>
    </div>
  );
};
