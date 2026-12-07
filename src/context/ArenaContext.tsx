import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';
import { playJoinCelebrationSound, playNotificationVoice } from '../utils/introVoice';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  ASSETS,
  OperationType,
  PRIMARY_ADMIN_EMAIL,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
} from '../firebase';
import {
  AdminAuditLog,
  AdminWalletAction,
  AdminWalletLog,
  Announcement,
  KillRewardEntry,
  LeaderboardPeriod,
  LedgerTransaction,
  MatchParticipantRatingPayload,
  MatchReminder,
  MatchResultVerification,
  MissionClaim,
  MissionConditionType,
  MissionDefinition,
  MissionFrequency,
  MissionProgress,
  NotificationPreference,
  PaymentSession,
  PayoutStatus,
  PlayerDirectoryEntry,
  RankAuditLog,
  RankConfig,
  RankDivision,
  RankHistoryEntry,
  RankProfile,
  RankTier,
  RatingHistoryEntry,
  ReferralConfig,
  ReferralRecord,
  ReferralTransaction,
  Registration,
  RegistrationStatus,
  RivalBlockRecord,
  RivalMatchRecord,
  RivalRelationship,
  RivalReport,
  RivalRequest,
  RivalRoster,
  RoomCredential,
  SeasonRecord,
  SeasonSnapshot,
  SecurityEvent,
  SecurityEventType,
  SecuritySeverity,
  Tournament,
  TournamentMode,
  TournamentResult,
  TournamentStatus,
  UserPrivateContact,
  UserProfile,
  UserWalletNotification,
  VerificationStatus,
  WalletAccount,
  WalletNotificationCategory,
  WalletStatus,
  WalletTransaction,
  WinnerPlacement,
  WithdrawalRequest,
} from '../types';
import {
  DEMO_QR_DURATION_SECONDS,
  MAX_SESSION_COINS,
  buildDemoQrPayload,
  canConfirmDemoSession,
  cleanTestMobileDigits,
  generateSessionCode,
  generateTxGroupId,
  generateWithdrawalCode,
  normalizeHandleKey,
  validateCoinAmount,
  validateTransferOperation,
  validateWithdrawalRequestOperation,
} from '../utils/walletEngine';
import {
  COSMETIC_CATALOG,
  DEFAULT_RANK_CONFIG,
  applySeasonSoftResetToProfile,
  buildInitialRankProfile,
  calculateParticipantDrDelta,
  canGrantLegendException,
  canModifyCompetitiveRating,
  compareRanks,
  computeStandingsWithLegendCap,
  formatRankName,
  getMonthKey,
  getUnlockedCosmeticsForTier,
  getWeekKey,
  isEligibleForDeeNexLegend,
  resolveRankFromDr,
} from '../utils/rankEngine';
import {
  DEFAULT_REFERRAL_CONFIG,
  REFERRAL_STORAGE_KEY,
  computeDeviceHeuristicHash,
  detectReferralAttributionSource,
  evaluateReferralEligibility,
  extractReferralCodeFromSearch,
  generateDeterministicReferralCode,
  normalizeReferralCode,
  validateNewReferralAttribution,
} from '../utils/referralEngine';
import {
  DEFAULT_MISSIONS,
  EvaluatedMissionStatus,
  computePlayerLevel,
  evaluateMissionStatus,
  getMissionPeriodEpoch,
  getMissionPeriodKey,
  validateMissionClaimAttempt,
} from '../utils/missionEngine';
import {
  evaluateHeadToHeadFromMatch,
  getCanonicalRivalPairId,
  getDeeNexPlayerCode,
  getRivalBlockId,
  getSortedRivalPair,
  matchPlayerSearchQuery,
  validateAcceptRivalRequest,
  validateRejectOrCancelRivalRequest,
  validateRemoveRivalry,
  validateSendRivalRequest,
} from '../utils/rivalEngine';
import { mergeAdminUserRecords } from '../utils/adminUsers';

const REMINDER_LEAD_MS = 5 * 60 * 1000; // 5 minutes before match start

interface RegisterPayload {
  tournament: Tournament;
  playerName?: string;
  ffUid: string;
  ign: string;
  mobileNumber?: string;
  teamName: string;
  teammateUids: string[];
}

export type PushPermissionState = NotificationPermission | 'unsupported';

interface ArenaContextValue {
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  userProfile: UserProfile | null;
  walletAccount: WalletAccount | null;
  walletBalance: number;
  walletTransactions: WalletTransaction[];
  ledgerTransactions: LedgerTransaction[];
  paymentSessions: PaymentSession[];
  withdrawalRequests: WithdrawalRequest[];
  walletNotifications: UserWalletNotification[];
  adminWalletLogs: AdminWalletLog[];
  adminAuditLogs: AdminAuditLog[];
  securityEvents: SecurityEvent[];
  allWallets: WalletAccount[];
  allLedgerTransactions: LedgerTransaction[];
  allPaymentSessions: PaymentSession[];
  allWithdrawalRequests: WithdrawalRequest[];
  userContact: UserPrivateContact | null;
  notificationPref: NotificationPreference | null;
  matchReminders: MatchReminder[];
  activeMatchAlert: MatchReminder | null;
  activeBroadcastAlert: Announcement | null;
  pushPermission: PushPermissionState;
  tournaments: Tournament[];
  myRegistrations: Registration[];
  roomCredentialsByTournament: Record<string, RoomCredential>;
  results: TournamentResult[];
  announcements: Announcement[];
  allRegistrations: Registration[];
  allUsers: UserProfile[];
  userEmailsByUid: Record<string, string>;
  usersLoading: boolean;
  usersError: string | null;
  refreshAdminUsers: () => Promise<void>;
  adminUids: string[];
  dataLoading: boolean;
  authBusy: boolean;
  toast: { id: number; type: 'success' | 'error' | 'info'; message: string } | null;
  showToast: (message: string, type?: 'success' | 'error' | 'info') => void;
  signInWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  enablePushReminders: () => Promise<boolean>;
  disablePushReminders: () => Promise<void>;
  sendTestPushReminder: () => Promise<void>;
  dismissMatchReminder: (reminderId: string) => Promise<void>;
  dismissBroadcastAlert: (announcementId: string) => void;
  createDemoPaymentSession: (amount: number) => Promise<PaymentSession>;
  submitDemoSessionForVerification: (sessionId: string) => Promise<void>;
  expirePaymentSession: (sessionId: string, notifyUser?: boolean) => Promise<void>;
  adminConfirmDemoSession: (sessionId: string, note?: string) => Promise<void>;
  adminRejectDemoSession: (sessionId: string, note?: string) => Promise<void>;
  lookupPaymentRecipient: (queryText: string) => Promise<PlayerDirectoryEntry | null>;
  sendDnexCoins: (payload: {
    recipientUid: string;
    amount: number;
    description?: string;
    idempotencyKey?: string;
  }) => Promise<string>;
  submitWithdrawalSimulation: (payload: {
    amount: number;
    testMobileNumber: string;
    idempotencyKey?: string;
  }) => Promise<WithdrawalRequest>;
  cancelWithdrawalSimulation: (requestId: string) => Promise<void>;
  adminProcessWithdrawal: (
    requestId: string,
    decision: 'Approved' | 'Rejected',
    note?: string,
  ) => Promise<void>;
  adminToggleWalletFreeze: (
    targetUid: string,
    nextStatus: WalletStatus,
    note?: string,
  ) => Promise<void>;
  markWalletNotificationRead: (notifId: string) => Promise<void>;
  markAllWalletNotificationsRead: () => Promise<void>;
  adminUpdatePlayerCoins: (
    targetUid: string,
    action: AdminWalletAction,
    amount: number,
    note: string,
  ) => Promise<void>;
  deletePlayerAccount: (targetUid: string) => Promise<void>;
  registerForTournament: (payload: RegisterPayload) => Promise<Registration>;
  updateUserProfile: (updates: {
    displayName: string;
    username?: string;
    ign: string;
    ffUid: string;
    photoURL: string;
    phone: string;
  }) => Promise<void>;
  fetchRoomCredentials: (tournamentId: string) => Promise<RoomCredential | null>;
  saveTournament: (
    data: Omit<Tournament, 'createdBy' | 'createdAt' | 'updatedAt'>,
    isNew: boolean,
  ) => Promise<void>;
  deleteTournament: (tournamentId: string) => Promise<void>;
  deleteAllRunningTournaments: () => Promise<number>;
  setTournamentStatus: (tournamentId: string, status: TournamentStatus) => Promise<void>;
  saveRoomCredentials: (
    tournamentId: string,
    roomId: string,
    roomPassword: string,
    options?: { isVisible: boolean; revealAt: number },
  ) => Promise<void>;
  toggleRoomVisibility: (
    tournamentId: string,
    isVisible: boolean,
    revealAt?: number,
  ) => Promise<void>;
  updateRegistrationStatus: (registrationDocId: string, status: RegistrationStatus) => Promise<void>;
  sendAnnouncement: (payload: {
    title: string;
    message: string;
    tournamentId: string;
    tournamentTitle: string;
    priority: 'Normal' | 'Urgent';
  }) => Promise<void>;
  deleteAnnouncement: (announcementId: string) => Promise<void>;
  declareTournamentResult: (payload: {
    tournament: Tournament;
    firstPlace: WinnerPlacement;
    secondPlace: WinnerPlacement;
    thirdPlace: WinnerPlacement;
    killRewards?: KillRewardEntry[];
  }) => Promise<void>;
  updateWinnerPayoutStatus: (
    resultId: string,
    placementKey: 'firstPlace' | 'secondPlace' | 'thirdPlace',
    payoutStatus: PayoutStatus,
  ) => Promise<void>;
  toggleUserBan: (targetUid: string, nextBan: boolean) => Promise<void>;
  setUserAdminAccess: (targetUid: string, grant: boolean, targetEmail?: string) => Promise<void>;
  seedStarterData: () => Promise<void>;

  // Competitive Rank System
  rankProfiles: RankProfile[];
  myRankProfile: RankProfile | null;
  ratingHistory: RatingHistoryEntry[];
  allRatingHistory: RatingHistoryEntry[];
  rankHistory: RankHistoryEntry[];
  seasons: SeasonRecord[];
  activeSeason: SeasonRecord | null;
  seasonSnapshots: SeasonSnapshot[];
  rankConfig: RankConfig;
  matchVerifications: MatchResultVerification[];
  rankAuditLogs: RankAuditLog[];
  activeRankUpModal: {
    previousTier: RankTier;
    previousDivision: RankDivision;
    newTier: RankTier;
    newDivision: RankDivision;
    newDr: number;
    drDelta: number;
    reason: string;
    newlyUnlockedCosmetics: string[];
  } | null;
  dismissRankUpModal: () => void;
  equipRankCosmetic: (kind: 'frame' | 'nameplate' | 'badge', itemId: string) => Promise<void>;
  saveRankConfig: (updates: Partial<RankConfig>) => Promise<void>;
  processVerifiedTournamentRating: (payload: {
    tournament: Tournament;
    participants: Array<{
      userId: string;
      ign: string;
      ffUid: string;
      placement: number;
      wonMatch: boolean;
      lostMatch: boolean;
      kills: number;
      isMvp: boolean;
      customDelta?: number;
    }>;
    mvpUserId?: string;
    mvpIgn?: string;
  }) => Promise<void>;
  updateMatchVerificationStatus: (
    tournamentId: string,
    status: VerificationStatus,
    reason: string,
  ) => Promise<void>;
  adminAdjustPlayerRating: (payload: {
    targetUid: string;
    drDelta: number;
    reason: string;
  }) => Promise<void>;
  adminGrantLegendException: (payload: {
    targetUid: string;
    reason: string;
  }) => Promise<void>;
  createOrUpdateSeason: (payload: {
    id: string;
    name: string;
    seasonNumber: number;
    status: 'Active' | 'Upcoming' | 'Ended';
    startDate: string;
    endDate: string;
    badgeLabel: string;
  }) => Promise<void>;
  closeSeasonAndSoftReset: (payload: {
    endingSeasonId: string;
    nextSeasonName: string;
    nextSeasonStartDate: string;
    nextSeasonEndDate: string;
  }) => Promise<void>;

  // Referral System & Daily/Weekly Missions
  referralConfig: ReferralConfig;
  myReferralCode: string;
  myReferrals: ReferralRecord[];
  myReferredBy: ReferralRecord | null;
  referralTransactions: ReferralTransaction[];
  allReferrals: ReferralRecord[];
  allReferralTransactions: ReferralTransaction[];
  missions: MissionDefinition[];
  myMissionProgress: MissionProgress[];
  myMissionClaims: MissionClaim[];
  allMissionProgress: MissionProgress[];
  allMissionClaims: MissionClaim[];
  evaluatedMissions: EvaluatedMissionStatus[];
  playerXp: number;
  playerLevelInfo: ReturnType<typeof computePlayerLevel>;
  claimMissionReward: (missionId: string) => Promise<void>;
  saveReferralConfig: (updates: Partial<ReferralConfig>) => Promise<void>;
  adminVerifyAndCreditReferral: (referredUid: string, note?: string) => Promise<void>;
  adminRejectReferral: (referredUid: string, reason: string, markFraud?: boolean) => Promise<void>;
  adminManualReferralAdjustment: (payload: {
    targetUid: string;
    action: AdminWalletAction;
    amount: number;
    note: string;
  }) => Promise<void>;
  adminSaveMission: (
    payload: Omit<MissionDefinition, 'createdBy' | 'createdAt' | 'updatedAt'>,
    isNew: boolean,
  ) => Promise<void>;
  adminToggleMissionActive: (missionId: string, isActive: boolean) => Promise<void>;
  adminDeleteMission: (missionId: string) => Promise<void>;
  adminSeedDefaultMissions: () => Promise<void>;
  adminMarkMissionProgressComplete: (payload: {
    targetUid: string;
    missionId: string;
    periodKey?: string;
  }) => Promise<void>;

  // DeeNex Rival System
  myRivalRoster: RivalRoster | null;
  myRivalRequests: RivalRequest[];
  myRivalries: RivalRelationship[];
  allActiveRivalries: RivalRelationship[];
  myRivalMatchRecords: RivalMatchRecord[];
  allVerifiedRivalMatchRecords: RivalMatchRecord[];
  myRivalBlocks: RivalBlockRecord[];
  myRivalReports: RivalReport[];
  rivalPlayerDirCache: Record<string, PlayerDirectoryEntry>;
  allAdminRivalries: RivalRelationship[];
  allAdminRivalReports: RivalReport[];
  searchPlayersForRival: (queryText: string) => Promise<
    Array<{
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
    }>
  >;
  fetchPublicRivalTarget: (targetUid: string) => Promise<{
    directory: PlayerDirectoryEntry | null;
    rankProfile: RankProfile | null;
    activeRivalCount: number;
    blockedBySelf: boolean;
    blockedByTarget: boolean;
  }>;
  sendRivalRequest: (targetUid: string) => Promise<void>;
  acceptRivalRequest: (requestId: string) => Promise<void>;
  rejectRivalRequest: (requestId: string) => Promise<void>;
  cancelRivalRequest: (requestId: string) => Promise<void>;
  removeRivalry: (pairId: string) => Promise<void>;
  blockPlayerForRival: (targetUid: string, targetName: string, reason?: string) => Promise<void>;
  unblockPlayerForRival: (targetUid: string) => Promise<void>;
  reportRival: (payload: {
    targetUid: string;
    targetName: string;
    pairId?: string;
    reason: string;
    details?: string;
  }) => Promise<void>;
  updateRivalNotificationPrefs: (
    updates: Partial<
      Pick<
        NotificationPreference,
        'rivalRequests' | 'rivalAccepted' | 'rivalOvertakes' | 'rivalRankUps' | 'rivalH2h'
      >
    >,
  ) => Promise<void>;
  adminResolveRivalReport: (
    reportId: string,
    status: RivalReport['status'],
    resolutionNote: string,
  ) => Promise<void>;
  adminRemoveRivalry: (pairId: string, reason: string) => Promise<void>;
}

const ArenaContext = createContext<ArenaContextValue | null>(null);

export const useArena = () => {
  const ctx = useContext(ArenaContext);
  if (!ctx) throw new Error('useArena must be used inside ArenaProvider');
  return ctx;
};

function clampStr(val: string, max: number): string {
  return (val || '').trim().slice(0, max);
}

function getTsMillis(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'number' && Number.isFinite(ts)) return ts;
  if (typeof ts === 'object') {
    const obj = ts as { toMillis?: () => number; seconds?: number };
    if (typeof obj.toMillis === 'function') {
      try {
        return obj.toMillis();
      } catch {
        return 0;
      }
    }
    if (typeof obj.seconds === 'number') return obj.seconds * 1000;
  }
  return 0;
}

export const ArenaProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdminDoc, setIsAdminDoc] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [dataLoading, setDataLoading] = useState(true);

  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [walletAccount, setWalletAccount] = useState<WalletAccount | null>(null);
  const [userContact, setUserContact] = useState<UserPrivateContact | null>(null);
  const [notificationPref, setNotificationPref] = useState<NotificationPreference | null>(null);
  const [matchReminders, setMatchReminders] = useState<MatchReminder[]>([]);
  const [walletTransactions, setWalletTransactions] = useState<WalletTransaction[]>([]);
  const [ledgerTransactions, setLedgerTransactions] = useState<LedgerTransaction[]>([]);
  const [paymentSessions, setPaymentSessions] = useState<PaymentSession[]>([]);
  const [withdrawalRequests, setWithdrawalRequests] = useState<WithdrawalRequest[]>([]);
  const [walletNotifications, setWalletNotifications] = useState<UserWalletNotification[]>([]);

  const [adminWalletLogs, setAdminWalletLogs] = useState<AdminWalletLog[]>([]);
  const [adminAuditLogs, setAdminAuditLogs] = useState<AdminAuditLog[]>([]);
  const [securityEvents, setSecurityEvents] = useState<SecurityEvent[]>([]);
  const [allWallets, setAllWallets] = useState<WalletAccount[]>([]);
  const [allLedgerTransactions, setAllLedgerTransactions] = useState<LedgerTransaction[]>([]);
  const [allPaymentSessions, setAllPaymentSessions] = useState<PaymentSession[]>([]);
  const [allWithdrawalRequests, setAllWithdrawalRequests] = useState<WithdrawalRequest[]>([]);

  const [pushPermission, setPushPermission] = useState<PushPermissionState>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported',
  );

  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [myRegistrations, setMyRegistrations] = useState<Registration[]>([]);
  const [roomCredentialsByTournament, setRoomCredentialsByTournament] = useState<Record<string, RoomCredential>>({});
  const [results, setResults] = useState<TournamentResult[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [activeBroadcastAlert, setActiveBroadcastAlert] = useState<Announcement | null>(null);

  const [allRegistrations, setAllRegistrations] = useState<Registration[]>([]);
  const [rawUsers, setRawUsers] = useState<UserProfile[]>([]);
  const [adminDirectoryUsers, setAdminDirectoryUsers] = useState<PlayerDirectoryEntry[]>([]);
  const [userEmailsByUid, setUserEmailsByUid] = useState<Record<string, string>>({});
  const [usersLoading, setUsersLoading] = useState(false);
  const [usersError, setUsersError] = useState<string | null>(null);
  const [adminUids, setAdminUids] = useState<string[]>([]);
  const [roomClockMs, setRoomClockMs] = useState<number>(() => Date.now());
  const fetchedEmailUidsRef = useRef<Set<string>>(new Set());
  const ensureUserInFlightRef = useRef<Map<string, Promise<void>>>(new Map());

  // Competitive Rank System State
  const [rawRankProfiles, setRawRankProfiles] = useState<RankProfile[]>([]);
  const [ratingHistory, setRatingHistory] = useState<RatingHistoryEntry[]>([]);
  const [allRatingHistory, setAllRatingHistory] = useState<RatingHistoryEntry[]>([]);
  const [rankHistory, setRankHistory] = useState<RankHistoryEntry[]>([]);
  const [seasons, setSeasons] = useState<SeasonRecord[]>([]);
  const [seasonSnapshots, setSeasonSnapshots] = useState<SeasonSnapshot[]>([]);
  const [rankConfig, setRankConfig] = useState<RankConfig>(DEFAULT_RANK_CONFIG);
  const [matchVerifications, setMatchVerifications] = useState<MatchResultVerification[]>([]);
  const [rankAuditLogs, setRankAuditLogs] = useState<RankAuditLog[]>([]);
  const [activeRankUpModal, setActiveRankUpModal] = useState<ArenaContextValue['activeRankUpModal']>(null);

  // Referral System & Daily/Weekly Missions State
  const [referralConfig, setReferralConfig] = useState<ReferralConfig>(DEFAULT_REFERRAL_CONFIG);
  const [myReferrals, setMyReferrals] = useState<ReferralRecord[]>([]);
  const [myReferredBy, setMyReferredBy] = useState<ReferralRecord | null>(null);
  const [referralTransactions, setReferralTransactions] = useState<ReferralTransaction[]>([]);
  const [allReferrals, setAllReferrals] = useState<ReferralRecord[]>([]);
  const [allReferralTransactions, setAllReferralTransactions] = useState<ReferralTransaction[]>([]);
  const [missions, setMissions] = useState<MissionDefinition[]>([]);
  const [myMissionProgress, setMyMissionProgress] = useState<MissionProgress[]>([]);
  const [myMissionClaims, setMyMissionClaims] = useState<MissionClaim[]>([]);
  const [allMissionProgress, setAllMissionProgress] = useState<MissionProgress[]>([]);
  const [allMissionClaims, setAllMissionClaims] = useState<MissionClaim[]>([]);

  // DeeNex Rival System State
  const [myRivalRoster, setMyRivalRoster] = useState<RivalRoster | null>(null);
  const [myRivalRequests, setMyRivalRequests] = useState<RivalRequest[]>([]);
  const [allActiveRivalries, setAllActiveRivalries] = useState<RivalRelationship[]>([]);
  const [allVerifiedRivalMatchRecords, setAllVerifiedRivalMatchRecords] = useState<RivalMatchRecord[]>([]);
  const [myRivalBlocks, setMyRivalBlocks] = useState<RivalBlockRecord[]>([]);
  const [myRivalReports, setMyRivalReports] = useState<RivalReport[]>([]);
  const [rivalPlayerDirCache, setRivalPlayerDirCache] = useState<Record<string, PlayerDirectoryEntry>>({});
  const [allAdminRivalries, setAllAdminRivalries] = useState<RivalRelationship[]>([]);
  const [allAdminRivalReports, setAllAdminRivalReports] = useState<RivalReport[]>([]);

  const allUsers = useMemo<UserProfile[]>(
    () =>
      mergeAdminUserRecords({
        rawUsers,
        directoryUsers: adminDirectoryUsers,
        wallets: allWallets,
        rankProfiles: rawRankProfiles,
        registrations: allRegistrations,
        defaultAvatar: ASSETS.defaultAvatar,
      }),
    [rawUsers, adminDirectoryUsers, allWallets, rawRankProfiles, allRegistrations],
  );

  const [toast, setToast] = useState<{ id: number; type: 'success' | 'error' | 'info'; message: string } | null>(
    null,
  );
  const swRegRef = useRef<ServiceWorkerRegistration | null>(null);
  const triggeredRemindersRef = useRef<Set<string>>(new Set());
  const announcementsLoadedRef = useRef(false);
  const seenAnnouncementIdsRef = useRef<Set<string>>(new Set());
  const recentSessionCreatesRef = useRef<number[]>([]);
  const inFlightTxRef = useRef<Set<string>>(new Set());
  const knownIdempotencyKeysRef = useRef<Set<string>>(new Set());

  const showToast = useCallback((message: string, type: 'success' | 'error' | 'info' = 'info') => {
    const id = Date.now();
    setToast({ id, type, message });
    setTimeout(() => {
      setToast((prev) => (prev && prev.id === id ? null : prev));
    }, 4500);
  }, []);

  const dismissBroadcastAlert = useCallback((announcementId: string) => {
    setActiveBroadcastAlert((prev) => (prev && prev.id === announcementId ? null : prev));
    try {
      const raw = localStorage.getItem('deenex_dismissed_broadcasts');
      const existing: string[] = raw ? (JSON.parse(raw) as string[]) : [];
      const next = Array.from(new Set([...existing, announcementId])).slice(-50);
      localStorage.setItem('deenex_dismissed_broadcasts', JSON.stringify(next));
    } catch {
      // Ignore storage error
    }
  }, []);

  // Register VitePWA Service Worker for offline caching & Push Notifications
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    registerSW({
      immediate: true,
      onRegisteredSW(_swUrl, r) {
        if (r) swRegRef.current = r;
      },
    });
    void navigator.serviceWorker.ready.then((reg) => {
      swRegRef.current = reg;
    });
  }, []);

  const dispatchBrowserNotification = useCallback(
    async (_title: string, body: string, tournamentId?: string) => {
      if (typeof window === 'undefined' || !('Notification' in window)) return;
      if (Notification.permission !== 'granted') return;
      const notificationLogo = '/assets/aistudio/file_000000008d5081f4b483e6962881d2d0_88fd1279.png';
      const options: NotificationOptions = {
        body,
        icon: notificationLogo,
        badge: notificationLogo,
        tag: tournamentId ? `deenex-match-${tournamentId}` : 'deenex-alert',
        data: { url: '/', tournamentId: tournamentId || null },
      };
      try {
        if (swRegRef.current) {
          await swRegRef.current.showNotification('DeeNex Esports', options);
        } else {
          new Notification('DeeNex Esports', options);
        }
      } catch {
        try {
          new Notification('DeeNex Esports', options);
        } catch {
          // Fallback handled by in-app alert banner
        }
      }
    },
    [],
  );

  const isPrimaryAdmin = Boolean(
    user && user.emailVerified && user.email === PRIMARY_ADMIN_EMAIL,
  );
  const isAdmin = isPrimaryAdmin || isAdminDoc;

  const pushUserNotification = useCallback(
    async (params: {
      targetUserId: string;
      category: WalletNotificationCategory;
      title: string;
      message: string;
      referenceId?: string;
    }) => {
      try {
        const notifId = generateTxGroupId('NTF');
        await setDoc(doc(db, 'users', params.targetUserId, 'notifications', notifId), {
          id: notifId,
          userId: params.targetUserId,
          category: params.category,
          title: clampStr(params.title, 100),
          message: clampStr(params.message, 300),
          referenceId: clampStr(params.referenceId || '', 128),
          read: false,
          createdAt: serverTimestamp(),
        });
      } catch {
        // Non-fatal notification write error
      }
    },
    [],
  );

  const recordSecurityEvent = useCallback(
    async (params: {
      userId: string;
      userName: string;
      eventType: SecurityEventType;
      severity: SecuritySeverity;
      reason: string;
      referenceId?: string;
      amountAttempted?: number;
      blocked?: boolean;
    }) => {
      try {
        const eventId = generateTxGroupId('SEC');
        await setDoc(doc(db, 'security_events', eventId), {
          id: eventId,
          userId: clampStr(params.userId, 128),
          userName: clampStr(params.userName || 'Player', 80) || 'Player',
          eventType: params.eventType,
          severity: params.severity,
          reason: clampStr(params.reason, 240),
          referenceId: clampStr(params.referenceId || '', 128),
          amountAttempted: Number.isFinite(params.amountAttempted) ? Number(params.amountAttempted) : 0,
          blocked: params.blocked !== false,
          createdAt: serverTimestamp(),
        });
      } catch {
        // Non-fatal security telemetry error
      }
    },
    [],
  );

  // Bootstrap or sync user profile, wallet account, rank profile, and recipient directory on login
  const runEnsureUserDoc = useCallback(async (firebaseUser: User) => {
    const userRef = doc(db, 'users', firebaseUser.uid);
    const contactRef = doc(db, 'users', firebaseUser.uid, 'private', 'contact');
    const walletRef = doc(db, 'wallets', firebaseUser.uid);
    const dirRef = doc(db, 'player_directory', firebaseUser.uid);
    const rankRef = doc(db, 'rank_profiles', firebaseUser.uid);

    const safeRead = async <T,>(fn: () => Promise<T>, fallback: T): Promise<T> => {
      try {
        return await fn();
      } catch {
        return fallback;
      }
    };

    try {
      const [userSnap, contactSnap, walletSnap, dirSnap, rankSnap] = await Promise.all([
        getDoc(userRef),
        safeRead(() => getDoc(contactRef), null),
        safeRead(() => getDoc(walletRef), null),
        safeRead(() => getDoc(dirRef), null),
        safeRead(() => getDoc(rankRef), null),
      ]);

      const fallbackName =
        clampStr(
          firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Arena Player',
          80,
        ) || 'Arena Player';
      const normalizedDefaultHandle = clampStr(
        normalizeHandleKey(firebaseUser.email?.split('@')[0] || fallbackName),
        40,
      );
      const defaultUsername =
        normalizedDefaultHandle || `dnx_${firebaseUser.uid.slice(0, 6).toLowerCase()}`;
      const safePhoto =
        firebaseUser.photoURL && firebaseUser.photoURL.length <= 500
          ? firebaseUser.photoURL
          : ASSETS.defaultAvatar;
      const myReferralCode = generateDeterministicReferralCode(firebaseUser.uid);

      // Capture pending referral code if present in URL or localStorage (honest Web/PWA + optional Play Install Referrer bridge)
      let pendingRefCode = '';
      try {
        if (typeof window !== 'undefined') {
          const fromUrl = extractReferralCodeFromSearch(window.location.search);
          if (fromUrl) {
            pendingRefCode = fromUrl;
            localStorage.setItem(
              REFERRAL_STORAGE_KEY,
              JSON.stringify({ code: fromUrl, capturedAtMs: Date.now() }),
            );
          } else {
            const rawStored = localStorage.getItem(REFERRAL_STORAGE_KEY);
            if (rawStored) {
              const parsed = JSON.parse(rawStored) as { code?: string };
              if (parsed?.code) pendingRefCode = normalizeReferralCode(parsed.code);
            }
          }
          const winBridge = window as unknown as {
            AndroidInstallReferrer?: { getReferrer?: () => string };
          };
          if (!pendingRefCode && winBridge.AndroidInstallReferrer?.getReferrer) {
            const bridgeStr = winBridge.AndroidInstallReferrer.getReferrer() || '';
            const fromBridge = extractReferralCodeFromSearch(bridgeStr);
            if (fromBridge) pendingRefCode = fromBridge;
          }
        }
      } catch {
        // Ignore storage errors
      }

      let resolvedProfile = userSnap.exists() ? (userSnap.data() as UserProfile) : null;
      let initialBalance = 0;

      // Phase A: Critical core profile + private contact + wallet creation/repair
      if (!resolvedProfile) {
        let attributedReferrerUid = '';
        let attributedReferrerCode = '';
        let attributedReferrerName = 'Arena Player';
        let activeExpiryDays = 14;
        if (pendingRefCode && firebaseUser.emailVerified) {
          try {
            const codeSnap = await getDoc(doc(db, 'referralCodes', pendingRefCode));
            const cfgSnap = await getDoc(doc(db, 'referral_config', 'default'));
            const activeCfg = cfgSnap.exists()
              ? (cfgSnap.data() as ReferralConfig)
              : DEFAULT_REFERRAL_CONFIG;
            if (codeSnap.exists() && codeSnap.data()?.active) {
              const ownerUid = String(codeSnap.data()?.ownerUid || '');
              const ownerName =
                clampStr(String(codeSnap.data()?.ownerName || 'Arena Player'), 80) ||
                'Arena Player';
              const attrCheck = validateNewReferralAttribution({
                referrerUid: ownerUid,
                referredUid: firebaseUser.uid,
                referredUserAlreadyExisted: false,
                existingReferralForReferredUser: false,
                referredUserTotalJoined: 0,
                config: activeCfg,
              });
              if (attrCheck.ok) {
                attributedReferrerUid = ownerUid;
                attributedReferrerCode = pendingRefCode;
                attributedReferrerName = ownerName;
                activeExpiryDays = Math.max(1, Number(activeCfg.expiryWindowDays || 14));
              }
            }
          } catch {
            // Non-fatal attribution lookup failure
          }
        }
        try {
          if (pendingRefCode) localStorage.removeItem(REFERRAL_STORAGE_KEY);
        } catch {
          // Ignore
        }

        const baseNewProfile: UserProfile = {
          uid: firebaseUser.uid,
          displayName: fallbackName,
          username: defaultUsername,
          ign: '',
          ffUid: '',
          photoURL: safePhoto,
          walletBalance: 0,
          totalJoined: 0,
          totalWins: 0,
          totalEarnings: 0,
          isBanned: false,
          referralCode: myReferralCode,
          xp: 0,
          level: 1,
        };

        const commitCoreNewUser = async (withReferral: boolean) => {
          const coreBatch = writeBatch(db);
          const profilePayload: UserProfile =
            withReferral && attributedReferrerUid
              ? {
                  ...baseNewProfile,
                  referredByUid: attributedReferrerUid,
                  referredByCode: attributedReferrerCode,
                }
              : baseNewProfile;

          if (withReferral && attributedReferrerUid) {
            const { source } = detectReferralAttributionSource();
            coreBatch.set(doc(db, 'referrals', firebaseUser.uid), {
              id: firebaseUser.uid,
              referrerUid: attributedReferrerUid,
              referrerName: attributedReferrerName,
              referrerCode: attributedReferrerCode,
              referredUid: firebaseUser.uid,
              referredName: fallbackName,
              referredIgn: '',
              status: 'Pending',
              attributionSource: source,
              deviceFingerprintHash: computeDeviceHeuristicHash(),
              eligibilityChecks: {
                emailVerified: Boolean(firebaseUser.emailVerified),
                profileCompleted: false,
                tournamentJoined: false,
              },
              rewardCoins: 0,
              rewardXp: 0,
              fraudFlag: false,
              fraudReason: '',
              expiresAtMs: Date.now() + activeExpiryDays * 86400 * 1000,
              verifiedBy: '',
              processedAtMs: 0,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }

          coreBatch.set(userRef, {
            ...profilePayload,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          coreBatch.set(contactRef, {
            userId: firebaseUser.uid,
            email: clampStr(firebaseUser.email || '', 160),
            phone: '',
            updatedAt: serverTimestamp(),
          });
          if (!walletSnap || !walletSnap.exists()) {
            coreBatch.set(walletRef, {
              userId: firebaseUser.uid,
              currency: 'DNex Coins',
              balance: 0,
              totalCreditsReceived: 0,
              totalCreditsSpent: 0,
              status: 'Active',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
          await coreBatch.commit();
          return profilePayload;
        };

        const commitCoreProfileOnly = async () => {
          await setDoc(userRef, {
            ...baseNewProfile,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          if (!contactSnap || !contactSnap.exists()) {
            await setDoc(contactRef, {
              userId: firebaseUser.uid,
              email: clampStr(firebaseUser.email || '', 160),
              phone: '',
              updatedAt: serverTimestamp(),
            }).catch(() => undefined);
          }
          if (!walletSnap || !walletSnap.exists()) {
            await setDoc(walletRef, {
              userId: firebaseUser.uid,
              currency: 'DNex Coins',
              balance: 0,
              totalCreditsReceived: 0,
              totalCreditsSpent: 0,
              status: 'Active',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            }).catch(() => undefined);
          }
          return baseNewProfile;
        };

        if (attributedReferrerUid) {
          try {
            resolvedProfile = await commitCoreNewUser(true);
          } catch {
            try {
              // If referral doc validation fails for any reason, still guarantee user & wallet creation
              resolvedProfile = await commitCoreNewUser(false);
            } catch {
              resolvedProfile = await commitCoreProfileOnly();
            }
          }
        } else {
          try {
            resolvedProfile = await commitCoreNewUser(false);
          } catch {
            resolvedProfile = await commitCoreProfileOnly();
          }
        }
      } else {
        try {
          if (pendingRefCode) localStorage.removeItem(REFERRAL_STORAGE_KEY);
        } catch {
          // Ignore
        }
        initialBalance =
          typeof resolvedProfile.walletBalance === 'number' ? resolvedProfile.walletBalance : 0;

        const cleanEmail = clampStr(firebaseUser.email || '', 160);
        if (!contactSnap || !contactSnap.exists()) {
          try {
            await setDoc(contactRef, {
              userId: firebaseUser.uid,
              email: cleanEmail,
              phone: '',
              updatedAt: serverTimestamp(),
            });
          } catch {
            // Non-fatal contact sync
          }
        } else {
          const contactData = contactSnap.data() as Partial<UserPrivateContact>;
          if (cleanEmail && !contactData.email) {
            try {
              await updateDoc(contactRef, {
                email: cleanEmail,
                updatedAt: serverTimestamp(),
              });
            } catch {
              // Non-fatal contact email backfill
            }
          }
        }

        if (typeof resolvedProfile.walletBalance !== 'number') {
          try {
            await updateDoc(userRef, {
              walletBalance: 0,
              updatedAt: serverTimestamp(),
            });
            resolvedProfile = { ...resolvedProfile, walletBalance: 0 };
          } catch {
            // Non-fatal
          }
        }

        if (resolvedProfile.username && resolvedProfile.username.length > 40) {
          try {
            const fixedUsername = clampStr(resolvedProfile.username, 40);
            await updateDoc(userRef, {
              username: fixedUsername,
              updatedAt: serverTimestamp(),
            });
            resolvedProfile = { ...resolvedProfile, username: fixedUsername };
          } catch {
            // Non-fatal
          }
        }

        if (!resolvedProfile.referralCode) {
          try {
            await updateDoc(userRef, {
              referralCode: myReferralCode,
              xp: typeof resolvedProfile.xp === 'number' ? resolvedProfile.xp : 0,
              level: typeof resolvedProfile.level === 'number' ? resolvedProfile.level : 1,
              updatedAt: serverTimestamp(),
            });
            resolvedProfile = { ...resolvedProfile, referralCode: myReferralCode };
          } catch {
            // Non-fatal
          }
        }

        if (!walletSnap || !walletSnap.exists()) {
          try {
            await setDoc(walletRef, {
              userId: firebaseUser.uid,
              currency: 'DNex Coins',
              balance: initialBalance,
              totalCreditsReceived: initialBalance,
              totalCreditsSpent: 0,
              status: 'Active',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } catch {
            // Non-fatal
          }
        } else {
          const wData = walletSnap.data() as WalletAccount;
          if (typeof wData.balance === 'number' && wData.balance !== initialBalance) {
            try {
              await updateDoc(userRef, {
                walletBalance: wData.balance,
                updatedAt: serverTimestamp(),
              });
              resolvedProfile = { ...resolvedProfile, walletBalance: wData.balance };
            } catch {
              // Non-fatal
            }
          }
        }
      }

      // Phase B: Non-blocking auxiliary syncs (directory, rank profile, username index, referral code)
      // Executed independently so an auxiliary rule mismatch never blocks user visibility or wallet setup.
      const activeUsername =
        clampStr(resolvedProfile.username || resolvedProfile.ign || defaultUsername, 40) ||
        defaultUsername;
      const activePlayerCode = getDeeNexPlayerCode(firebaseUser.uid);

      try {
        if (!dirSnap || !dirSnap.exists()) {
          const dirPayload = {
            uid: firebaseUser.uid,
            playerCode: activePlayerCode,
            username: activeUsername,
            ign: clampStr(resolvedProfile.ign || '', 40),
            displayName: clampStr(resolvedProfile.displayName || fallbackName, 80) || 'Arena Player',
            photoURL: clampStr(resolvedProfile.photoURL || safePhoto, 500) || ASSETS.defaultAvatar,
            isBanned: Boolean(resolvedProfile.isBanned),
            updatedAt: serverTimestamp(),
          };
          try {
            await setDoc(dirRef, dirPayload);
          } catch {
            const { playerCode: _omitted, ...legacyDirPayload } = dirPayload;
            void _omitted;
            await setDoc(dirRef, legacyDirPayload);
          }
        } else if (!dirSnap.data()?.playerCode) {
          await updateDoc(dirRef, {
            playerCode: activePlayerCode,
            updatedAt: serverTimestamp(),
          });
        }
      } catch {
        // Non-fatal directory sync failure
      }

      if ((!rankSnap || !rankSnap.exists()) && firebaseUser.emailVerified) {
        try {
          const initRank = buildInitialRankProfile({
            uid: firebaseUser.uid,
            displayName: clampStr(resolvedProfile.displayName || fallbackName, 80) || 'Arena Player',
            ign: clampStr(resolvedProfile.ign || '', 40),
            username: activeUsername,
            photoURL: clampStr(resolvedProfile.photoURL || safePhoto, 500) || ASSETS.defaultAvatar,
            seasonId: 'season_1',
          });
          await setDoc(rankRef, {
            ...initRank,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch {
          // Non-fatal rank initialization failure
        }
      }

      // Register normalized lookup handle(s) & DeeNex Player ID if unclaimed
      const handles = Array.from(
        new Set(
          [
            normalizeHandleKey(activeUsername),
            normalizeHandleKey(resolvedProfile.ign || ''),
            activePlayerCode.toLowerCase(),
          ].filter((h) => h.length >= 2),
        ),
      );
      for (const handleKey of handles) {
        try {
          const handleRef = doc(db, 'usernames', handleKey);
          const hSnap = await getDoc(handleRef);
          if (!hSnap.exists() || hSnap.data()?.uid === firebaseUser.uid) {
            await setDoc(handleRef, {
              handleKey,
              uid: firebaseUser.uid,
              username: activeUsername,
              ign: clampStr(resolvedProfile.ign || '', 40),
              displayName: clampStr(resolvedProfile.displayName || fallbackName, 80) || 'Arena Player',
              photoURL: clampStr(resolvedProfile.photoURL || safePhoto, 500) || ASSETS.defaultAvatar,
              updatedAt: serverTimestamp(),
            });
          }
        } catch {
          // Ignore handle collision cleanly
        }
      }

      // Register player's unique referral code lookup if unclaimed
      const activeRefCode = resolvedProfile.referralCode || myReferralCode;
      try {
        const refCodeRef = doc(db, 'referralCodes', activeRefCode);
        const refCodeSnap = await getDoc(refCodeRef);
        if (!refCodeSnap.exists()) {
          await setDoc(refCodeRef, {
            code: activeRefCode,
            ownerUid: firebaseUser.uid,
            ownerName: clampStr(resolvedProfile.displayName || fallbackName, 80) || 'Arena Player',
            active: true,
            createdAt: serverTimestamp(),
          });
        }
      } catch {
        // Non-fatal
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${firebaseUser.uid}`);
    }
  }, []);

  const ensureUserDoc = useCallback(
    async (firebaseUser: User) => {
      const existing = ensureUserInFlightRef.current.get(firebaseUser.uid);
      if (existing) {
        await existing;
        return;
      }
      const task = runEnsureUserDoc(firebaseUser).finally(() => {
        ensureUserInFlightRef.current.delete(firebaseUser.uid);
      });
      ensureUserInFlightRef.current.set(firebaseUser.uid, task);
      await task;
    },
    [runEnsureUserDoc],
  );

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        try {
          const adminSnap = await getDoc(doc(db, 'admins', nextUser.uid));
          setIsAdminDoc(adminSnap.exists());
        } catch {
          setIsAdminDoc(false);
        }
        try {
          await ensureUserDoc(nextUser);
        } catch (err) {
          console.error('Failed ensuring profile:', err);
        }
      } else {
        setIsAdminDoc(false);
        setUserProfile(null);
        setWalletAccount(null);
        setUserContact(null);
        setNotificationPref(null);
        setMatchReminders([]);
        setWalletTransactions([]);
        setLedgerTransactions([]);
        setPaymentSessions([]);
        setWithdrawalRequests([]);
        setWalletNotifications([]);
        setAdminWalletLogs([]);
        setAdminAuditLogs([]);
        setSecurityEvents([]);
        setAllWallets([]);
        setAllLedgerTransactions([]);
        setAllPaymentSessions([]);
        setAllWithdrawalRequests([]);
        setMyRegistrations([]);
        setRoomCredentialsByTournament({});
        setAllRegistrations([]);
        setRawUsers([]);
        setAdminDirectoryUsers([]);
        setUserEmailsByUid({});
        setUsersLoading(false);
        setUsersError(null);
        fetchedEmailUidsRef.current.clear();
        setRatingHistory([]);
        setAllRatingHistory([]);
        setRankHistory([]);
        setMatchVerifications([]);
        setRankAuditLogs([]);
        setActiveRankUpModal(null);
        setMyReferrals([]);
        setMyReferredBy(null);
        setReferralTransactions([]);
        setAllReferrals([]);
        setAllReferralTransactions([]);
        setMyMissionProgress([]);
        setMyMissionClaims([]);
        setAllMissionProgress([]);
        setAllMissionClaims([]);
        setMyRivalRoster(null);
        setMyRivalRequests([]);
        setMyRivalBlocks([]);
        setMyRivalReports([]);
        setAllAdminRivalries([]);
        setAllAdminRivalReports([]);
        triggeredRemindersRef.current.clear();
        knownIdempotencyKeysRef.current.clear();
      }
      setAuthReady(true);
    });
    return () => unsub();
  }, [ensureUserDoc]);

  // Self-healing guard: if a signed-in user is active without a users/{uid} document (e.g., transient or prior rule error), provision it once automatically
  const healedMissingProfileUidsRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!authReady || !user || userProfile !== null) return;
    if (healedMissingProfileUidsRef.current.has(user.uid)) return;
    const timer = window.setTimeout(() => {
      healedMissingProfileUidsRef.current.add(user.uid);
      void ensureUserDoc(user).catch((err) => {
        console.error('Auto-heal profile failed:', err);
      });
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [authReady, user, userProfile, ensureUserDoc]);

  // Live listener on current user's /admins/{uid} record
  useEffect(() => {
    if (!authReady || !user) {
      setIsAdminDoc(false);
      return;
    }
    const unsubAdminSelf = onSnapshot(
      doc(db, 'admins', user.uid),
      (snap) => {
        setIsAdminDoc(snap.exists());
      },
      () => {
        setIsAdminDoc(false);
      },
    );
    return () => unsubAdminSelf();
  }, [authReady, user]);

  // Public collections
  useEffect(() => {
    const loadingSafetyTimer = window.setTimeout(() => {
      setDataLoading(false);
    }, 4000);

    const qTournaments = query(collection(db, 'tournaments'), orderBy('startTimestamp', 'asc'));
    const unsubT = onSnapshot(
      qTournaments,
      (snap) => {
        window.clearTimeout(loadingSafetyTimer);
        setTournaments(snap.docs.map((d) => ({ ...(d.data() as Tournament), id: d.id })));
        setDataLoading(false);
      },
      (err) => {
        window.clearTimeout(loadingSafetyTimer);
        setDataLoading(false);
        handleFirestoreError(err, OperationType.LIST, 'tournaments');
      },
    );

    const qResults = query(collection(db, 'results'), orderBy('createdAt', 'desc'));
    const unsubR = onSnapshot(
      qResults,
      (snap) => {
        setResults(snap.docs.map((d) => ({ ...(d.data() as TournamentResult), id: d.id })));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'results'),
    );

    const getDismissedIds = (): Set<string> => {
      try {
        const raw = localStorage.getItem('deenex_dismissed_broadcasts');
        return new Set(raw ? (JSON.parse(raw) as string[]) : []);
      } catch {
        return new Set();
      }
    };

    const qAnn = query(collection(db, 'announcements'), orderBy('createdAt', 'desc'), limit(40));
    const unsubA = onSnapshot(
      qAnn,
      (snap) => {
        const list = snap.docs.map((d) => ({ ...(d.data() as Announcement), id: d.id }));
        setAnnouncements(list);

        const dismissed = getDismissedIds();
        if (!announcementsLoadedRef.current) {
          announcementsLoadedRef.current = true;
          for (const item of list) {
            seenAnnouncementIdsRef.current.add(item.id);
          }
          const latest = list[0];
          if (latest && !dismissed.has(latest.id)) {
            const ageMs = Date.now() - getTsMillis(latest.createdAt);
            if (ageMs >= 0 && ageMs <= 15 * 60 * 1000) {
              setActiveBroadcastAlert(latest);
            }
          }
          return;
        }

        for (const change of snap.docChanges()) {
          if (change.type !== 'added') continue;
          const ann = { ...(change.doc.data() as Announcement), id: change.doc.id };
          if (seenAnnouncementIdsRef.current.has(ann.id)) continue;
          seenAnnouncementIdsRef.current.add(ann.id);
          if (dismissed.has(ann.id)) continue;

          setActiveBroadcastAlert(ann);
          playNotificationVoice('DeeNex Esports', ann.message);
          showToast(ann.message, ann.priority === 'Urgent' ? 'error' : 'info');
          void dispatchBrowserNotification(
            'DeeNex Esports',
            ann.message,
            ann.tournamentId === 'global' ? undefined : ann.tournamentId,
          );
        }
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'announcements'),
    );

    const unsubRankProfiles = onSnapshot(
      collection(db, 'rank_profiles'),
      (snap) => {
        setRawRankProfiles(snap.docs.map((d) => ({ ...(d.data() as RankProfile), uid: d.id })));
      },
      () => {},
    );

    const unsubRankConfig = onSnapshot(
      doc(db, 'rank_config', 'default'),
      (snap) => {
        if (snap.exists()) {
          setRankConfig({ ...DEFAULT_RANK_CONFIG, ...(snap.data() as RankConfig), id: snap.id });
        }
      },
      () => {},
    );

    const unsubSeasons = onSnapshot(
      query(collection(db, 'seasons'), orderBy('seasonNumber', 'desc')),
      (snap) => {
        setSeasons(snap.docs.map((d) => ({ ...(d.data() as SeasonRecord), id: d.id })));
      },
      () => {},
    );

    const unsubSnapshots = onSnapshot(
      query(collection(db, 'season_snapshots'), orderBy('createdAt', 'desc'), limit(300)),
      (snap) => {
        setSeasonSnapshots(snap.docs.map((d) => ({ ...(d.data() as SeasonSnapshot), id: d.id })));
      },
      () => {},
    );

    const unsubReferralCfg = onSnapshot(
      doc(db, 'referral_config', 'default'),
      (snap) => {
        if (snap.exists()) {
          setReferralConfig({ ...DEFAULT_REFERRAL_CONFIG, ...(snap.data() as ReferralConfig), id: snap.id });
        }
      },
      () => {},
    );

    const unsubMissions = onSnapshot(
      query(collection(db, 'missions'), orderBy('sortOrder', 'asc')),
      (snap) => {
        setMissions(snap.docs.map((d) => ({ ...(d.data() as MissionDefinition), id: d.id })));
      },
      () => {},
    );

    const unsubActiveRivalries = onSnapshot(
      query(collection(db, 'rivalries'), where('status', '==', 'Active'), limit(200)),
      (snap) => {
        setAllActiveRivalries(snap.docs.map((d) => ({ ...(d.data() as RivalRelationship), id: d.id })));
      },
      () => {},
    );

    const unsubVerifiedRivalMatches = onSnapshot(
      query(collection(db, 'rival_match_records'), where('status', '==', 'Verified'), limit(250)),
      (snap) => {
        setAllVerifiedRivalMatchRecords(
          snap.docs.map((d) => ({ ...(d.data() as RivalMatchRecord), id: d.id })),
        );
      },
      () => {},
    );

    return () => {
      window.clearTimeout(loadingSafetyTimer);
      unsubT();
      unsubR();
      unsubA();
      unsubRankProfiles();
      unsubRankConfig();
      unsubSeasons();
      unsubSnapshots();
      unsubReferralCfg();
      unsubMissions();
      unsubActiveRivalries();
      unsubVerifiedRivalMatches();
    };
  }, [dispatchBrowserNotification, showToast]);

  // Authenticated player listeners
  useEffect(() => {
    if (!authReady || !user) return;

    const unsubProf = onSnapshot(
      doc(db, 'users', user.uid),
      (snap) => {
        setUserProfile(snap.exists() ? (snap.data() as UserProfile) : null);
      },
      (err) => handleFirestoreError(err, OperationType.GET, `users/${user.uid}`),
    );

    const unsubWallet = onSnapshot(
      doc(db, 'wallets', user.uid),
      (snap) => {
        setWalletAccount(snap.exists() ? (snap.data() as WalletAccount) : null);
      },
      (err) => handleFirestoreError(err, OperationType.GET, `wallets/${user.uid}`),
    );

    const unsubContact = onSnapshot(
      doc(db, 'users', user.uid, 'private', 'contact'),
      (snap) => {
        setUserContact(snap.exists() ? (snap.data() as UserPrivateContact) : null);
      },
      (err) => handleFirestoreError(err, OperationType.GET, `users/${user.uid}/private/contact`),
    );

    const unsubPref = onSnapshot(
      doc(db, 'users', user.uid, 'private', 'preferences'),
      (snap) => {
        setNotificationPref(snap.exists() ? (snap.data() as NotificationPreference) : null);
      },
      (err) => handleFirestoreError(err, OperationType.GET, `users/${user.uid}/private/preferences`),
    );

    const unsubReminders = onSnapshot(
      query(collection(db, 'users', user.uid, 'reminders'), orderBy('matchStartTimestamp', 'asc')),
      (snap) => {
        setMatchReminders(snap.docs.map((d) => ({ ...(d.data() as MatchReminder), id: d.id })));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${user.uid}/reminders`),
    );

    const unsubNotifs = onSnapshot(
      query(collection(db, 'users', user.uid, 'notifications'), orderBy('createdAt', 'desc'), limit(40)),
      (snap) => {
        setWalletNotifications(
          snap.docs.map((d) => ({ ...(d.data() as UserWalletNotification), id: d.id })),
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${user.uid}/notifications`),
    );

    const qMyReg = query(collection(db, 'registrations'), where('userId', '==', user.uid));
    const unsubReg = onSnapshot(
      qMyReg,
      (snap) => {
        const list = snap.docs.map((d) => ({ ...(d.data() as Registration), id: d.id }));
        setMyRegistrations(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'registrations'),
    );

    const qMyTx = query(
      collection(db, 'users', user.uid, 'walletTransactions'),
      orderBy('createdAt', 'desc'),
      limit(50),
    );
    const unsubTx = onSnapshot(
      qMyTx,
      (snap) => {
        setWalletTransactions(snap.docs.map((d) => ({ ...(d.data() as WalletTransaction), id: d.id })));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${user.uid}/walletTransactions`),
    );

    const qLedger = query(collection(db, 'transactions'), where('userId', '==', user.uid), limit(150));
    const unsubLedger = onSnapshot(
      qLedger,
      (snap) => {
        const rows = snap.docs.map((d) => ({ ...(d.data() as LedgerTransaction), id: d.id }));
        rows.sort((a, b) => getTsMillis(b.createdAt) - getTsMillis(a.createdAt));
        setLedgerTransactions(rows);
        for (const row of rows) {
          if (row.idempotencyKey) {
            knownIdempotencyKeysRef.current.add(row.idempotencyKey);
          }
        }
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'transactions'),
    );

    const qSessions = query(collection(db, 'payment_sessions'), where('userId', '==', user.uid), limit(40));
    const unsubSessions = onSnapshot(
      qSessions,
      (snap) => {
        const rows = snap.docs.map((d) => ({ ...(d.data() as PaymentSession), id: d.id }));
        rows.sort((a, b) => getTsMillis(b.createdAt) - getTsMillis(a.createdAt));
        setPaymentSessions(rows);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'payment_sessions'),
    );

    const qWithdrawals = query(
      collection(db, 'withdrawal_requests'),
      where('userId', '==', user.uid),
      limit(40),
    );
    const unsubWithdrawals = onSnapshot(
      qWithdrawals,
      (snap) => {
        const rows = snap.docs.map((d) => ({ ...(d.data() as WithdrawalRequest), id: d.id }));
        rows.sort((a, b) => getTsMillis(b.createdAt) - getTsMillis(a.createdAt));
        setWithdrawalRequests(rows);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'withdrawal_requests'),
    );

    const unsubMyRating = onSnapshot(
      query(collection(db, 'rating_history'), where('userId', '==', user.uid), limit(100)),
      (snap) => {
        const rows = snap.docs.map((d) => ({ ...(d.data() as RatingHistoryEntry), id: d.id }));
        rows.sort((a, b) => getTsMillis(b.createdAt) - getTsMillis(a.createdAt));
        setRatingHistory(rows);
      },
      () => {},
    );

    const unsubMyRankHist = onSnapshot(
      query(collection(db, 'rank_history'), where('userId', '==', user.uid), limit(60)),
      (snap) => {
        const rows = snap.docs.map((d) => ({ ...(d.data() as RankHistoryEntry), id: d.id }));
        rows.sort((a, b) => getTsMillis(b.createdAt) - getTsMillis(a.createdAt));
        setRankHistory(rows);
      },
      () => {},
    );

    const unsubMyReferrals = onSnapshot(
      query(collection(db, 'referrals'), where('referrerUid', '==', user.uid), limit(150)),
      (snap) => {
        const rows = snap.docs.map((d) => ({ ...(d.data() as ReferralRecord), id: d.id }));
        rows.sort((a, b) => getTsMillis(b.createdAt) - getTsMillis(a.createdAt));
        setMyReferrals(rows);
      },
      () => {},
    );

    const unsubMyReferredBy = onSnapshot(
      doc(db, 'referrals', user.uid),
      (snap) => {
        setMyReferredBy(snap.exists() ? ({ ...(snap.data() as ReferralRecord), id: snap.id }) : null);
      },
      () => {},
    );

    const unsubMyRefTx = onSnapshot(
      query(collection(db, 'referralTransactions'), where('referrerUid', '==', user.uid), limit(150)),
      (snap) => {
        const rows = snap.docs.map((d) => ({ ...(d.data() as ReferralTransaction), id: d.id }));
        rows.sort((a, b) => getTsMillis(b.createdAt) - getTsMillis(a.createdAt));
        setReferralTransactions(rows);
      },
      () => {},
    );

    const unsubMyMissionProgress = onSnapshot(
      query(collection(db, 'missionProgress'), where('userId', '==', user.uid), limit(100)),
      (snap) => {
        setMyMissionProgress(snap.docs.map((d) => ({ ...(d.data() as MissionProgress), id: d.id })));
      },
      () => {},
    );

    const unsubMyMissionClaims = onSnapshot(
      query(collection(db, 'missionClaims'), where('userId', '==', user.uid), limit(150)),
      (snap) => {
        const rows = snap.docs.map((d) => ({ ...(d.data() as MissionClaim), id: d.id }));
        rows.sort((a, b) => getTsMillis(b.createdAt) - getTsMillis(a.createdAt));
        setMyMissionClaims(rows);
      },
      () => {},
    );

    const unsubMyRivalRoster = onSnapshot(
      doc(db, 'rival_rosters', user.uid),
      (snap) => {
        setMyRivalRoster(snap.exists() ? ({ ...(snap.data() as RivalRoster), uid: snap.id }) : null);
      },
      () => {},
    );

    const unsubMyRivalRequests = onSnapshot(
      query(collection(db, 'rival_requests'), where('participants', 'array-contains', user.uid), limit(100)),
      (snap) => {
        const rows = snap.docs.map((d) => ({ ...(d.data() as RivalRequest), id: d.id }));
        rows.sort((a, b) => getTsMillis(b.updatedAt) - getTsMillis(a.updatedAt));
        setMyRivalRequests(rows);
      },
      () => {},
    );

    const unsubMyRivalBlocks = onSnapshot(
      query(collection(db, 'rival_blocks'), where('blockerUid', '==', user.uid), limit(100)),
      (snap) => {
        setMyRivalBlocks(snap.docs.map((d) => ({ ...(d.data() as RivalBlockRecord), id: d.id })));
      },
      () => {},
    );

    const unsubMyRivalReports = onSnapshot(
      query(collection(db, 'rival_reports'), where('reporterUid', '==', user.uid), limit(100)),
      (snap) => {
        const rows = snap.docs.map((d) => ({ ...(d.data() as RivalReport), id: d.id }));
        rows.sort((a, b) => getTsMillis(b.createdAt) - getTsMillis(a.createdAt));
        setMyRivalReports(rows);
      },
      () => {},
    );

    return () => {
      unsubProf();
      unsubWallet();
      unsubContact();
      unsubPref();
      unsubReminders();
      unsubNotifs();
      unsubReg();
      unsubTx();
      unsubLedger();
      unsubSessions();
      unsubWithdrawals();
      unsubMyRating();
      unsubMyRankHist();
      unsubMyReferrals();
      unsubMyReferredBy();
      unsubMyRefTx();
      unsubMyMissionProgress();
      unsubMyMissionClaims();
      unsubMyRivalRoster();
      unsubMyRivalRequests();
      unsubMyRivalBlocks();
      unsubMyRivalReports();
    };
  }, [authReady, user]);

  // Scheduled 5-minute room reveal clock tick
  useEffect(() => {
    const hasScheduledRoom = tournaments.some(
      (t) =>
        t.status !== 'Completed' &&
        (t.roomVisible === undefined || t.roomVisible === true) &&
        typeof t.roomRevealAt === 'number' &&
        t.roomRevealAt > Date.now(),
    );
    if (!hasScheduledRoom) return;
    const timer = setInterval(() => {
      setRoomClockMs(Date.now());
    }, 3000);
    return () => clearInterval(timer);
  }, [tournaments]);

  // Real-time room credentials listener for approved active/upcoming registrations when visible
  useEffect(() => {
    if (!authReady || !user) {
      setRoomCredentialsByTournament({});
      return;
    }

    const approvedIds = Array.from(
      new Set(
        myRegistrations
          .filter((r) => {
            if (r.status !== 'Approved') return false;
            const t = tournaments.find((item) => item.id === r.tournamentId);
            if (!t || t.status === 'Completed') return false;
            const isVis = t.roomVisible === undefined || t.roomVisible === true;
            const revealPassed =
              !t.roomRevealAt || t.roomRevealAt === 0 || roomClockMs >= t.roomRevealAt + 1500;
            return isVis && revealPassed;
          })
          .map((r) => r.tournamentId),
      ),
    );

    setRoomCredentialsByTournament((prev) => {
      const next: Record<string, RoomCredential> = {};
      let changed = false;
      for (const tid of Object.keys(prev)) {
        if (approvedIds.includes(tid)) {
          next[tid] = prev[tid];
        } else {
          changed = true;
        }
      }
      return changed ? next : prev;
    });

    if (approvedIds.length === 0) {
      return;
    }

    const unsubs = approvedIds.map((tid) =>
      onSnapshot(
        doc(db, 'tournaments', tid, 'roomCredentials', 'secret'),
        (snap) => {
          setRoomCredentialsByTournament((prev) => {
            if (!snap.exists()) {
              if (!(tid in prev)) return prev;
              const next = { ...prev };
              delete next[tid];
              return next;
            }
            return { ...prev, [tid]: snap.data() as RoomCredential };
          });
        },
        () => {
          // Non-fatal
        },
      ),
    );

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, user, myRegistrations, tournaments, roomClockMs]);

  const fetchAdminUserEmails = useCallback(
    async (uids: string[], force = false) => {
      if (!user || !isAdmin) return;
      const validUidPattern = /^[a-zA-Z0-9_-]{1,128}$/;
      const targetUids = Array.from(new Set(uids)).filter(
        (id) => validUidPattern.test(id) && (force || !fetchedEmailUidsRef.current.has(id)),
      );
      if (targetUids.length === 0) return;

      for (const id of targetUids) {
        fetchedEmailUidsRef.current.add(id);
      }

      const nextEmails: Record<string, string> = {};
      const chunkSize = 20;
      for (let i = 0; i < targetUids.length; i += chunkSize) {
        const chunk = targetUids.slice(i, i + chunkSize);
        const settled = await Promise.allSettled(
          chunk.map(async (uid) => {
            const snap = await getDoc(doc(db, 'users', uid, 'private', 'contact'));
            if (!snap.exists()) return { uid, email: '' };
            const data = snap.data() as Partial<UserPrivateContact>;
            return { uid, email: typeof data.email === 'string' ? data.email : '' };
          }),
        );
        for (const item of settled) {
          if (item.status === 'fulfilled' && item.value.email) {
            nextEmails[item.value.uid] = item.value.email;
          }
        }
      }

      if (Object.keys(nextEmails).length > 0) {
        setUserEmailsByUid((prev) => ({ ...prev, ...nextEmails }));
      }
    },
    [user, isAdmin],
  );

  const refreshAdminUsers = useCallback(async () => {
    if (!user || !isAdmin) return;
    setUsersLoading(true);
    setUsersError(null);
    try {
      const [usersRes, dirRes, walletsRes, ranksRes, adminsRes] = await Promise.allSettled([
        getDocs(collection(db, 'users')),
        getDocs(collection(db, 'player_directory')),
        getDocs(collection(db, 'wallets')),
        getDocs(collection(db, 'rank_profiles')),
        getDocs(collection(db, 'admins')),
      ]);

      if (usersRes.status === 'rejected') {
        throw usersRes.reason;
      }

      const nextUsers = usersRes.value.docs.map((d) => {
        const raw = d.data() as Partial<UserProfile>;
        return {
          ...raw,
          uid: raw.uid || d.id,
          displayName: raw.displayName || 'Arena Player',
          username: raw.username || '',
          ign: raw.ign || '',
          ffUid: raw.ffUid || '',
          photoURL: raw.photoURL || ASSETS.defaultAvatar,
          walletBalance: typeof raw.walletBalance === 'number' ? raw.walletBalance : 0,
          totalJoined: typeof raw.totalJoined === 'number' ? raw.totalJoined : 0,
          totalWins: typeof raw.totalWins === 'number' ? raw.totalWins : 0,
          totalEarnings: typeof raw.totalEarnings === 'number' ? raw.totalEarnings : 0,
          isBanned: Boolean(raw.isBanned),
        } as UserProfile;
      });
      setRawUsers(nextUsers);

      const discoveredUids = new Set<string>(nextUsers.map((u) => u.uid).filter(Boolean));

      if (dirRes.status === 'fulfilled') {
        const nextDir = dirRes.value.docs.map((d) => {
          const raw = d.data() as Partial<PlayerDirectoryEntry>;
          const uid = raw.uid || d.id;
          if (uid) discoveredUids.add(uid);
          return {
            uid,
            playerCode: raw.playerCode || getDeeNexPlayerCode(uid),
            username: raw.username || '',
            ign: raw.ign || '',
            displayName: raw.displayName || 'Arena Player',
            photoURL: raw.photoURL || ASSETS.defaultAvatar,
            isBanned: Boolean(raw.isBanned),
            updatedAt: raw.updatedAt,
          };
        });
        setAdminDirectoryUsers(nextDir);
      }

      if (walletsRes.status === 'fulfilled') {
        const list = walletsRes.value.docs.map((d) => {
          discoveredUids.add(d.id);
          return { ...(d.data() as WalletAccount), userId: d.id };
        });
        list.sort((a, b) => getTsMillis(b.updatedAt) - getTsMillis(a.updatedAt));
        setAllWallets(list);
      }

      if (ranksRes.status === 'fulfilled') {
        setRawRankProfiles(
          ranksRes.value.docs.map((d) => {
            discoveredUids.add(d.id);
            return { ...(d.data() as RankProfile), uid: d.id };
          }),
        );
      }

      if (adminsRes.status === 'fulfilled') {
        setAdminUids(adminsRes.value.docs.map((d) => d.id));
      }

      await fetchAdminUserEmails(Array.from(discoveredUids), true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to load registered users.';
      setUsersError(msg);
      console.error('Admin user refresh failed:', err);
    } finally {
      setUsersLoading(false);
    }
  }, [user, isAdmin, fetchAdminUserEmails]);

  useEffect(() => {
    if (!authReady || !user || !isAdmin || allUsers.length === 0) return;
    void fetchAdminUserEmails(allUsers.map((u) => u.uid));
  }, [authReady, user, isAdmin, allUsers, fetchAdminUserEmails]);

  // Admin-only listeners
  useEffect(() => {
    if (!authReady || !user || !isAdmin) {
      setAdminUids([]);
      setRawUsers([]);
      setAdminDirectoryUsers([]);
      setUserEmailsByUid({});
      setUsersLoading(false);
      setUsersError(null);
      fetchedEmailUidsRef.current.clear();
      setAdminWalletLogs([]);
      setAdminAuditLogs([]);
      setSecurityEvents([]);
      setAllWallets([]);
      setAllLedgerTransactions([]);
      setAllPaymentSessions([]);
      setAllWithdrawalRequests([]);
      return;
    }

    setUsersLoading(true);
    setUsersError(null);

    const unsubAllReg = onSnapshot(
      collection(db, 'registrations'),
      (snap) => {
        const list = snap.docs.map((d) => ({ ...(d.data() as Registration), id: d.id }));
        list.sort((a, b) => getTsMillis(b.createdAt) - getTsMillis(a.createdAt));
        setAllRegistrations(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'registrations'),
    );

    const unsubAllUsers = onSnapshot(
      collection(db, 'users'),
      (snap) => {
        setRawUsers(
          snap.docs.map((d) => {
            const raw = d.data() as Partial<UserProfile>;
            return {
              ...raw,
              uid: raw.uid || d.id,
              displayName: raw.displayName || 'Arena Player',
              username: raw.username || '',
              ign: raw.ign || '',
              ffUid: raw.ffUid || '',
              photoURL: raw.photoURL || ASSETS.defaultAvatar,
              walletBalance: typeof raw.walletBalance === 'number' ? raw.walletBalance : 0,
              totalJoined: typeof raw.totalJoined === 'number' ? raw.totalJoined : 0,
              totalWins: typeof raw.totalWins === 'number' ? raw.totalWins : 0,
              totalEarnings: typeof raw.totalEarnings === 'number' ? raw.totalEarnings : 0,
              isBanned: Boolean(raw.isBanned),
            } as UserProfile;
          }),
        );
        setUsersLoading(false);
        setUsersError(null);
      },
      (err) => {
        console.error('Failed listening to users collection:', err);
        setUsersLoading(false);
        setUsersError(err instanceof Error ? err.message : 'Failed to load users from Firestore.');
      },
    );

    const unsubAdminDirectory = onSnapshot(
      collection(db, 'player_directory'),
      (snap) => {
        setAdminDirectoryUsers(
          snap.docs.map((d) => {
            const raw = d.data() as Partial<PlayerDirectoryEntry>;
            return {
              uid: raw.uid || d.id,
              playerCode: raw.playerCode || getDeeNexPlayerCode(raw.uid || d.id),
              username: raw.username || '',
              ign: raw.ign || '',
              displayName: raw.displayName || 'Arena Player',
              photoURL: raw.photoURL || ASSETS.defaultAvatar,
              isBanned: Boolean(raw.isBanned),
              updatedAt: raw.updatedAt,
            };
          }),
        );
      },
      () => {},
    );

    const unsubAllWallets = onSnapshot(
      collection(db, 'wallets'),
      (snap) => {
        const list = snap.docs.map((d) => ({ ...(d.data() as WalletAccount), userId: d.id }));
        list.sort((a, b) => getTsMillis(b.updatedAt) - getTsMillis(a.updatedAt));
        setAllWallets(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'wallets'),
    );

    const unsubAllTx = onSnapshot(
      query(collection(db, 'transactions'), orderBy('createdAt', 'desc'), limit(250)),
      (snap) => {
        setAllLedgerTransactions(
          snap.docs.map((d) => ({ ...(d.data() as LedgerTransaction), id: d.id })),
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'transactions'),
    );

    const unsubAllSessions = onSnapshot(
      query(collection(db, 'payment_sessions'), orderBy('createdAt', 'desc'), limit(150)),
      (snap) => {
        setAllPaymentSessions(
          snap.docs.map((d) => ({ ...(d.data() as PaymentSession), id: d.id })),
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'payment_sessions'),
    );

    const unsubAllWithdrawals = onSnapshot(
      query(collection(db, 'withdrawal_requests'), orderBy('createdAt', 'desc'), limit(150)),
      (snap) => {
        setAllWithdrawalRequests(
          snap.docs.map((d) => ({ ...(d.data() as WithdrawalRequest), id: d.id })),
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'withdrawal_requests'),
    );

    const unsubAdminWalletLogs = onSnapshot(
      query(collection(db, 'adminWalletLogs'), orderBy('createdAt', 'desc'), limit(100)),
      (snap) => {
        setAdminWalletLogs(snap.docs.map((d) => ({ ...(d.data() as AdminWalletLog), id: d.id })));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'adminWalletLogs'),
    );

    const unsubAdminLogs = onSnapshot(
      query(collection(db, 'admin_logs'), orderBy('createdAt', 'desc'), limit(150)),
      (snap) => {
        setAdminAuditLogs(snap.docs.map((d) => ({ ...(d.data() as AdminAuditLog), id: d.id })));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'admin_logs'),
    );

    const unsubSecurityEvents = onSnapshot(
      query(collection(db, 'security_events'), orderBy('createdAt', 'desc'), limit(150)),
      (snap) => {
        setSecurityEvents(snap.docs.map((d) => ({ ...(d.data() as SecurityEvent), id: d.id })));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'security_events'),
    );

    const unsubAdminsList = onSnapshot(
      collection(db, 'admins'),
      (snap) => {
        setAdminUids(snap.docs.map((d) => d.id));
      },
      () => {},
    );

    const unsubAllRatingHistory = onSnapshot(
      query(collection(db, 'rating_history'), orderBy('createdAt', 'desc'), limit(250)),
      (snap) => {
        setAllRatingHistory(snap.docs.map((d) => ({ ...(d.data() as RatingHistoryEntry), id: d.id })));
      },
      () => {},
    );

    const unsubMatchVerifications = onSnapshot(
      query(collection(db, 'match_verifications'), orderBy('updatedAt', 'desc'), limit(150)),
      (snap) => {
        setMatchVerifications(
          snap.docs.map((d) => ({ ...(d.data() as MatchResultVerification), id: d.id })),
        );
      },
      () => {},
    );

    const unsubRankAudit = onSnapshot(
      query(collection(db, 'rank_audit_logs'), orderBy('createdAt', 'desc'), limit(150)),
      (snap) => {
        setRankAuditLogs(snap.docs.map((d) => ({ ...(d.data() as RankAuditLog), id: d.id })));
      },
      () => {},
    );

    const unsubAllReferrals = onSnapshot(
      query(collection(db, 'referrals'), orderBy('createdAt', 'desc'), limit(250)),
      (snap) => {
        setAllReferrals(snap.docs.map((d) => ({ ...(d.data() as ReferralRecord), id: d.id })));
      },
      () => {},
    );

    const unsubAllRefTx = onSnapshot(
      query(collection(db, 'referralTransactions'), orderBy('createdAt', 'desc'), limit(250)),
      (snap) => {
        setAllReferralTransactions(
          snap.docs.map((d) => ({ ...(d.data() as ReferralTransaction), id: d.id })),
        );
      },
      () => {},
    );

    const unsubAllMissionProgress = onSnapshot(
      query(collection(db, 'missionProgress'), orderBy('updatedAt', 'desc'), limit(250)),
      (snap) => {
        setAllMissionProgress(
          snap.docs.map((d) => ({ ...(d.data() as MissionProgress), id: d.id })),
        );
      },
      () => {},
    );

    const unsubAllMissionClaims = onSnapshot(
      query(collection(db, 'missionClaims'), orderBy('createdAt', 'desc'), limit(250)),
      (snap) => {
        setAllMissionClaims(snap.docs.map((d) => ({ ...(d.data() as MissionClaim), id: d.id })));
      },
      () => {},
    );

    const unsubAdminRivalries = onSnapshot(
      query(collection(db, 'rivalries'), orderBy('createdAt', 'desc'), limit(200)),
      (snap) => {
        setAllAdminRivalries(snap.docs.map((d) => ({ ...(d.data() as RivalRelationship), id: d.id })));
      },
      () => {},
    );

    const unsubAdminRivalReports = onSnapshot(
      query(collection(db, 'rival_reports'), orderBy('createdAt', 'desc'), limit(200)),
      (snap) => {
        setAllAdminRivalReports(snap.docs.map((d) => ({ ...(d.data() as RivalReport), id: d.id })));
      },
      () => {},
    );

    return () => {
      unsubAllReg();
      unsubAllUsers();
      unsubAdminDirectory();
      unsubAllWallets();
      unsubAllTx();
      unsubAllSessions();
      unsubAllWithdrawals();
      unsubAdminWalletLogs();
      unsubAdminLogs();
      unsubSecurityEvents();
      unsubAdminsList();
      unsubAllRatingHistory();
      unsubMatchVerifications();
      unsubRankAudit();
      unsubAllReferrals();
      unsubAllRefTx();
      unsubAllMissionProgress();
      unsubAllMissionClaims();
      unsubAdminRivalries();
      unsubAdminRivalReports();
    };
  }, [authReady, user, isAdmin]);

  // 5-Minute Pre-Match Reminder Scheduler
  useEffect(() => {
    if (!authReady || !user || myRegistrations.length === 0 || tournaments.length === 0) return;

    const pushActive =
      pushPermission === 'granted' && (notificationPref ? notificationPref.pushEnabled : true);

    const checkAndDispatch = async () => {
      const now = Date.now();
      for (const reg of myRegistrations) {
        if (reg.status === 'Rejected') continue;
        const tournament = tournaments.find((t) => t.id === reg.tournamentId);
        if (!tournament || tournament.status === 'Completed') continue;

        const timeUntilStart = tournament.startTimestamp - now;
        const existingReminder = matchReminders.find((r) => r.tournamentId === tournament.id);

        if (timeUntilStart > REMINDER_LEAD_MS) {
          if (!existingReminder && !triggeredRemindersRef.current.has(`sched:${tournament.id}`)) {
            triggeredRemindersRef.current.add(`sched:${tournament.id}`);
            const remRef = doc(db, 'users', user.uid, 'reminders', tournament.id);
            try {
              await setDoc(remRef, {
                id: tournament.id,
                userId: user.uid,
                tournamentId: tournament.id,
                tournamentTitle: clampStr(tournament.title, 100),
                matchStartTimestamp: tournament.startTimestamp,
                leadMinutes: 5,
                channel: pushActive ? 'push' : 'in_app',
                status: 'Scheduled',
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            } catch {
              triggeredRemindersRef.current.delete(`sched:${tournament.id}`);
            }
          }
          continue;
        }

        if (timeUntilStart > 0 && timeUntilStart <= REMINDER_LEAD_MS) {
          const alreadySent =
            existingReminder?.status === 'Sent' || existingReminder?.status === 'Dismissed';
          if (alreadySent || triggeredRemindersRef.current.has(`sent:${tournament.id}`)) {
            continue;
          }
          triggeredRemindersRef.current.add(`sent:${tournament.id}`);

          const remRef = doc(db, 'users', user.uid, 'reminders', tournament.id);
          const channel: 'push' | 'in_app' = pushActive ? 'push' : 'in_app';
          try {
            if (existingReminder) {
              await updateDoc(remRef, {
                matchStartTimestamp: tournament.startTimestamp,
                channel,
                status: 'Sent',
                updatedAt: serverTimestamp(),
              });
            } else {
              await setDoc(remRef, {
                id: tournament.id,
                userId: user.uid,
                tournamentId: tournament.id,
                tournamentTitle: clampStr(tournament.title, 100),
                matchStartTimestamp: tournament.startTimestamp,
                leadMinutes: 5,
                channel,
                status: 'Sent',
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            }

            const minsLeft = Math.max(1, Math.ceil(timeUntilStart / 60000));
            const body = `${tournament.title} (${tournament.mode} on ${tournament.mapName}) starts in ${minsLeft} min at ${tournament.matchTime}. Open Match Lobby for room details.`;
            if (pushActive) {
              await dispatchBrowserNotification('DeeNex Esports', body, tournament.id);
            }
            playNotificationVoice('DeeNex Esports', body);
            showToast(body, 'info');
          } catch (err) {
            triggeredRemindersRef.current.delete(`sent:${tournament.id}`);
            console.error('Failed dispatching 5-minute match reminder:', err);
          }
        }
      }
    };

    void checkAndDispatch();
    const timer = setInterval(() => {
      void checkAndDispatch();
    }, 5000);
    return () => clearInterval(timer);
  }, [
    authReady,
    user,
    myRegistrations,
    tournaments,
    matchReminders,
    pushPermission,
    notificationPref,
    dispatchBrowserNotification,
    showToast,
  ]);

  const activeMatchAlert = useMemo(() => {
    const now = Date.now();
    return (
      matchReminders.find((r) => {
        if (r.status !== 'Sent') return false;
        const t = tournaments.find((item) => item.id === r.tournamentId);
        if (!t || t.status === 'Completed') return false;
        return t.startTimestamp + 10 * 60 * 1000 > now;
      }) || null
    );
  }, [matchReminders, tournaments]);

  const enablePushReminders = useCallback(async (): Promise<boolean> => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      showToast('Browser notifications are not supported on this device.', 'error');
      return false;
    }
    let perm = Notification.permission;
    if (perm === 'default') {
      perm = await Notification.requestPermission();
    }
    setPushPermission(perm);

    if (perm !== 'granted') {
      showToast('Notification permission was blocked by browser settings.', 'error');
      return false;
    }

    if (user) {
      const prefRef = doc(db, 'users', user.uid, 'private', 'preferences');
      try {
        await setDoc(prefRef, {
          userId: user.uid,
          pushEnabled: true,
          leadMinutes: 5,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}/private/preferences`);
      }
    }
    showToast('5-minute push reminders enabled.', 'success');
    return true;
  }, [user, showToast]);

  const disablePushReminders = useCallback(async () => {
    if (!user) return;
    try {
      await setDoc(doc(db, 'users', user.uid, 'private', 'preferences'), {
        userId: user.uid,
        pushEnabled: false,
        leadMinutes: 5,
        updatedAt: serverTimestamp(),
      });
      showToast('Push notifications paused (in-app 5-min alerts remain active).', 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}/private/preferences`);
    }
  }, [user, showToast]);

  const sendTestPushReminder = useCallback(async () => {
    const ok = pushPermission === 'granted' ? true : await enablePushReminders();
    if (!ok) return;
    await dispatchBrowserNotification(
      'DeeNex Esports',
      'Push reminders are active! You will be alerted 5 minutes before registered matches start.',
    );
    playNotificationVoice('DeeNex Esports', 'Push reminders are active.');
    showToast('Test push notification sent.', 'success');
  }, [pushPermission, enablePushReminders, dispatchBrowserNotification, showToast]);

  const dismissMatchReminder = useCallback(
    async (reminderId: string) => {
      if (!user) return;
      try {
        await updateDoc(doc(db, 'users', user.uid, 'reminders', reminderId), {
          status: 'Dismissed',
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}/reminders/${reminderId}`);
      }
    },
    [user],
  );

  // Automatically grant Admin Panel access to Deeplayz_MC when primary admin / existing admin is online
  const grantedAdminDeeplayzRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!authReady || !user || !isAdmin || allUsers.length === 0) return;

    const matchesDeeplayzMc = (u: UserProfile) => {
      const norm = (val: string | undefined) => (val || '').trim().toLowerCase().replace(/\s+/g, '_');
      return norm(u.ign) === 'deeplayz_mc' || norm(u.displayName) === 'deeplayz_mc';
    };

    const target = allUsers.find(matchesDeeplayzMc);
    if (!target || adminUids.includes(target.uid) || grantedAdminDeeplayzRef.current.has(target.uid)) {
      return;
    }
    grantedAdminDeeplayzRef.current.add(target.uid);

    void (async () => {
      try {
        const adminRef = doc(db, 'admins', target.uid);
        const existingSnap = await getDoc(adminRef);
        if (existingSnap.exists()) return;

        let targetEmail = 'deeplayz_mc@admin.deenex';
        try {
          const contactSnap = await getDoc(doc(db, 'users', target.uid, 'private', 'contact'));
          const maybeEmail = contactSnap.exists() ? (contactSnap.data()?.email as string | undefined) : undefined;
          if (maybeEmail && maybeEmail.trim().length >= 3) {
            targetEmail = clampStr(maybeEmail, 160);
          }
        } catch {
          // Fallback
        }

        await setDoc(adminRef, {
          uid: target.uid,
          email: targetEmail,
          grantedBy: user.uid,
          createdAt: serverTimestamp(),
        });
        showToast('Admin panel access enabled for Deeplayz_MC.', 'success');
      } catch {
        grantedAdminDeeplayzRef.current.delete(target.uid);
      }
    })();
  }, [authReady, user, isAdmin, allUsers, adminUids, showToast]);

  const signInWithGoogle = useCallback(async () => {
    setAuthBusy(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      if (cred.user) {
        await ensureUserDoc(cred.user);
      }
      showToast('Signed in to DEENEX ESPORTS.', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in failed.';
      if (!msg.includes('popup-closed-by-user')) {
        showToast(msg, 'error');
      }
    } finally {
      setAuthBusy(false);
    }
  }, [ensureUserDoc, showToast]);

  const logout = useCallback(async () => {
    await signOut(auth);
    showToast('Signed out cleanly.', 'info');
  }, [showToast]);

  const walletBalance = useMemo(() => {
    if (walletAccount && typeof walletAccount.balance === 'number') return walletAccount.balance;
    return typeof userProfile?.walletBalance === 'number' ? userProfile.walletBalance : 0;
  }, [walletAccount, userProfile]);

  const currentUserDisplayName = useMemo(
    () =>
      clampStr(
        userProfile?.ign || userProfile?.displayName || user?.displayName || 'Arena Player',
        80,
      ) || 'Arena Player',
    [userProfile, user],
  );

  // =========================================================================
  // MODULE 2: DEMO QR PAYMENT SESSIONS (NON-PAYABLE DEMO ONLY)
  // =========================================================================
  const createDemoPaymentSession = useCallback(
    async (amount: number): Promise<PaymentSession> => {
      if (!user) throw new Error('Please sign in first.');
      if (userProfile?.isBanned) {
        throw new Error('Your account is currently suspended.');
      }
      if (walletAccount?.status === 'Frozen') {
        await recordSecurityEvent({
          userId: user.uid,
          userName: currentUserDisplayName,
          eventType: 'UnauthorizedAccess',
          severity: 'High',
          reason: 'Demo QR session attempted while wallet is Frozen.',
          amountAttempted: Number(amount) || 0,
        });
        throw new Error('Your DNex Coins wallet is frozen by an administrator.');
      }

      const amtCheck = validateCoinAmount(amount, MAX_SESSION_COINS);
      if (!amtCheck.ok) {
        await recordSecurityEvent({
          userId: user.uid,
          userName: currentUserDisplayName,
          eventType: Number(amount) < 0 ? 'NegativeBalanceAttempt' : 'InvalidAmount',
          severity: 'Medium',
          reason: amtCheck.reason || 'Invalid demo credit amount.',
          amountAttempted: Number(amount) || 0,
        });
        throw new Error(amtCheck.reason || 'Enter a valid whole number of DNex Coins.');
      }

      const now = Date.now();
      recentSessionCreatesRef.current = recentSessionCreatesRef.current.filter(
        (ts) => now - ts < 20000,
      );
      if (recentSessionCreatesRef.current.length >= 5) {
        const msg = 'Too many demo QR requests in a short window. Please wait a few seconds.';
        await recordSecurityEvent({
          userId: user.uid,
          userName: currentUserDisplayName,
          eventType: 'RepeatedSessionSpam',
          severity: 'Medium',
          reason: msg,
          amountAttempted: amtCheck.value,
        });
        await pushUserNotification({
          targetUserId: user.uid,
          category: 'security_warning',
          title: 'Rate Limit Protection',
          message: msg,
        });
        throw new Error(msg);
      }
      recentSessionCreatesRef.current.push(now);

      // Mark any prior active sessions expired so reload always supersedes old QR codes
      const batch = writeBatch(db);
      for (const prev of paymentSessions) {
        if (prev.status === 'Active' || prev.status === 'PendingVerification') {
          batch.update(doc(db, 'payment_sessions', prev.id), {
            status: 'Expired',
            updatedAt: serverTimestamp(),
          });
        }
      }

      const sessionId = generateTxGroupId('SESDOC');
      const sessionCode = generateSessionCode();
      const transactionId = generateTxGroupId('DNXADD');
      const expiresAtMs = now + DEMO_QR_DURATION_SECONDS * 1000;
      const qrPayload = buildDemoQrPayload({
        sessionCode,
        transactionId,
        userId: user.uid,
        amount: amtCheck.value,
        expiresAtMs,
      });

      const sessionDoc: PaymentSession = {
        id: sessionId,
        sessionCode,
        transactionId,
        userId: user.uid,
        userName: currentUserDisplayName,
        amount: amtCheck.value,
        qrPayload,
        status: 'Active',
        expiresAtMs,
        durationSeconds: DEMO_QR_DURATION_SECONDS,
        confirmedBy: '',
      };

      batch.set(doc(db, 'payment_sessions', sessionId), {
        ...sessionDoc,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      try {
        await batch.commit();
        return sessionDoc;
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `payment_sessions/${sessionId}`);
      }
    },
    [
      user,
      userProfile,
      walletAccount,
      currentUserDisplayName,
      paymentSessions,
      recordSecurityEvent,
      pushUserNotification,
    ],
  );

  const submitDemoSessionForVerification = useCallback(
    async (sessionId: string) => {
      if (!user) throw new Error('Please sign in first.');
      const sessRef = doc(db, 'payment_sessions', sessionId);
      const snap = await getDoc(sessRef);
      if (!snap.exists()) throw new Error('Demo payment session not found.');
      const sess = snap.data() as PaymentSession;
      if (sess.userId !== user.uid) throw new Error('Unauthorized session access.');

      if (sess.status === 'Expired' || Date.now() > sess.expiresAtMs) {
        if (sess.status !== 'Expired') {
          await updateDoc(sessRef, { status: 'Expired', updatedAt: serverTimestamp() }).catch(
            () => undefined,
          );
        }
        await recordSecurityEvent({
          userId: user.uid,
          userName: currentUserDisplayName,
          eventType: 'ExpiredSession',
          severity: 'Medium',
          reason: `Attempted verification on expired demo session ${sess.sessionCode}.`,
          referenceId: sess.id,
          amountAttempted: sess.amount,
        });
        await pushUserNotification({
          targetUserId: user.uid,
          category: 'qr_expired',
          title: 'Demo QR Session Expired',
          message: `Session ${sess.sessionCode} expired before verification. Generate a fresh Demo QR to try again.`,
          referenceId: sess.id,
        });
        throw new Error('Session Expired — Try Again');
      }

      if (sess.status !== 'Active') {
        throw new Error(`Session is already ${sess.status}.`);
      }

      await updateDoc(sessRef, {
        status: 'PendingVerification',
        updatedAt: serverTimestamp(),
      });
      showToast(
        `Session ${sess.sessionCode} queued for admin demo verification (no coins added yet).`,
        'info',
      );
    },
    [user, currentUserDisplayName, recordSecurityEvent, pushUserNotification, showToast],
  );

  const expirePaymentSession = useCallback(
    async (sessionId: string, notifyUser = true) => {
      if (!user) return;
      const target = paymentSessions.find((s) => s.id === sessionId);
      if (!target || target.status === 'Expired' || target.status === 'Confirmed') return;
      try {
        await updateDoc(doc(db, 'payment_sessions', sessionId), {
          status: 'Expired',
          updatedAt: serverTimestamp(),
        });
        if (notifyUser) {
          await pushUserNotification({
            targetUserId: user.uid,
            category: 'qr_expired',
            title: 'Demo QR Session Expired',
            message: `Demo QR session ${target.sessionCode} (${target.amount.toLocaleString()} DNex Coins) timed out after 2:00.`,
            referenceId: sessionId,
          });
        }
      } catch {
        // Ignore transient expiry race
      }
    },
    [user, paymentSessions, pushUserNotification],
  );

  const adminConfirmDemoSession = useCallback(
    async (sessionId: string, note = 'Verified demo QR credit by Admin') => {
      if (!user || !isAdmin) throw new Error('Server-verified admin access required.');
      const sessRef = doc(db, 'payment_sessions', sessionId);
      const adminName = currentUserDisplayName;

      try {
        let creditedUserId = '';
        let creditedAmount = 0;

        await runTransaction(db, async (tx) => {
          const sessSnap = await tx.get(sessRef);
          if (!sessSnap.exists()) throw new Error('Payment session not found.');
          const sess = sessSnap.data() as PaymentSession;

          const decision = canConfirmDemoSession(sess, Date.now());
          if (!decision.ok) {
            throw new Error(decision.reason || 'Session cannot be confirmed.');
          }

          const walletRef = doc(db, 'wallets', sess.userId);
          const playerRef = doc(db, 'users', sess.userId);
          const ledgerRef = doc(db, 'transactions', sess.transactionId);

          const [walletSnap, playerSnap, ledgerSnap] = await Promise.all([
            tx.get(walletRef),
            tx.get(playerRef),
            tx.get(ledgerRef),
          ]);

          if (ledgerSnap.exists()) {
            throw new Error('Double credit blocked: transaction ID already exists.');
          }
          if (!playerSnap.exists()) throw new Error('Target player profile not found.');

          const playerData = playerSnap.data() as UserProfile;
          const prevBal = walletSnap.exists()
            ? (walletSnap.data() as WalletAccount).balance
            : typeof playerData.walletBalance === 'number'
              ? playerData.walletBalance
              : 0;
          const prevReceived = walletSnap.exists()
            ? (walletSnap.data() as WalletAccount).totalCreditsReceived
            : prevBal;
          const prevSpent = walletSnap.exists()
            ? (walletSnap.data() as WalletAccount).totalCreditsSpent
            : 0;
          const walletStatus: WalletStatus = walletSnap.exists()
            ? (walletSnap.data() as WalletAccount).status
            : 'Active';

          if (walletStatus === 'Frozen') {
            throw new Error('Cannot credit a Frozen wallet.');
          }

          const nextBal = prevBal + sess.amount;
          const cleanNote = clampStr(note, 200) || 'Admin simulated QR credit confirmed';

          tx.update(sessRef, {
            status: 'Confirmed',
            confirmedBy: user.uid,
            confirmedAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          if (walletSnap.exists()) {
            tx.update(walletRef, {
              balance: nextBal,
              totalCreditsReceived: prevReceived + sess.amount,
              lastTxId: sess.transactionId,
              lastTxAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } else {
            tx.set(walletRef, {
              userId: sess.userId,
              currency: 'DNex Coins',
              balance: nextBal,
              totalCreditsReceived: prevReceived + sess.amount,
              totalCreditsSpent: prevSpent,
              status: 'Active',
              lastTxId: sess.transactionId,
              lastTxAt: serverTimestamp(),
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }

          tx.update(playerRef, {
            walletBalance: nextBal,
            updatedAt: serverTimestamp(),
          });

          tx.set(ledgerRef, {
            id: sess.transactionId,
            txGroupId: sess.transactionId,
            idempotencyKey: sess.id,
            userId: sess.userId,
            userName: clampStr(sess.userName, 80) || 'Player',
            counterpartyId: user.uid,
            counterpartyName: adminName,
            type: 'DemoCredit',
            direction: 'credit',
            amount: sess.amount,
            balanceBefore: prevBal,
            balanceAfter: nextBal,
            status: 'Completed',
            description: clampStr(`Demo QR Credit (${sess.sessionCode}) · ${cleanNote}`, 200),
            sessionId: sess.id,
            referenceId: sess.id,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          tx.set(doc(db, 'users', sess.userId, 'walletTransactions', sess.transactionId), {
            id: sess.transactionId,
            userId: sess.userId,
            type: 'DemoCredit',
            amount: sess.amount,
            balanceAfter: nextBal,
            title: clampStr(`Demo QR Credit (${sess.sessionCode})`, 120),
            referenceId: sess.id,
            createdAt: serverTimestamp(),
          });

          const auditId = generateTxGroupId('AUD');
          tx.set(doc(db, 'admin_logs', auditId), {
            id: auditId,
            adminUid: user.uid,
            adminName,
            targetUserId: sess.userId,
            targetUserName: clampStr(sess.userName, 80) || 'Player',
            action: 'ConfirmDemoSession',
            category: 'DemoCredit',
            amount: sess.amount,
            balanceBefore: prevBal,
            balanceAfter: nextBal,
            referenceId: sess.id,
            note: cleanNote,
            createdAt: serverTimestamp(),
          });

          creditedUserId = sess.userId;
          creditedAmount = sess.amount;
        });

        if (creditedUserId) {
          await pushUserNotification({
            targetUserId: creditedUserId,
            category: 'demo_credit_added',
            title: 'Demo DNex Coins Added',
            message: `+${creditedAmount.toLocaleString()} DNex Coins (demo only) confirmed and credited to your wallet.`,
            referenceId: sessionId,
          });
        }
        showToast(`Confirmed +${creditedAmount.toLocaleString()} demo DNex Coins.`, 'success');
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to confirm demo session.';
        if (msg.includes('Session Expired') || msg.includes('Double credit')) {
          await recordSecurityEvent({
            userId: user.uid,
            userName: adminName,
            eventType: msg.includes('Expired') ? 'ExpiredSession' : 'DuplicateTransaction',
            severity: 'High',
            reason: msg,
            referenceId: sessionId,
          });
        }
        if (err instanceof Error && !err.message.includes('Missing or insufficient permissions')) {
          throw err;
        }
        handleFirestoreError(err, OperationType.WRITE, `payment_sessions/${sessionId}`);
      }
    },
    [user, isAdmin, currentUserDisplayName, pushUserNotification, recordSecurityEvent, showToast],
  );

  const adminRejectDemoSession = useCallback(
    async (sessionId: string, note = 'Rejected by administrator') => {
      if (!user || !isAdmin) throw new Error('Server-verified admin access required.');
      const sessRef = doc(db, 'payment_sessions', sessionId);
      const snap = await getDoc(sessRef);
      if (!snap.exists()) throw new Error('Payment session not found.');
      const sess = snap.data() as PaymentSession;
      if (sess.status !== 'Active' && sess.status !== 'PendingVerification') {
        throw new Error(`Cannot reject session with status "${sess.status}".`);
      }

      const batch = writeBatch(db);
      batch.update(sessRef, {
        status: 'Rejected',
        confirmedBy: user.uid,
        confirmedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      const auditId = generateTxGroupId('AUD');
      batch.set(doc(db, 'admin_logs', auditId), {
        id: auditId,
        adminUid: user.uid,
        adminName: currentUserDisplayName,
        targetUserId: sess.userId,
        targetUserName: clampStr(sess.userName, 80) || 'Player',
        action: 'RejectDemoSession',
        category: 'DemoCredit',
        amount: sess.amount,
        balanceBefore: 0,
        balanceAfter: 0,
        referenceId: sess.id,
        note: clampStr(note, 200),
        createdAt: serverTimestamp(),
      });
      await batch.commit();

      await pushUserNotification({
        targetUserId: sess.userId,
        category: 'security_warning',
        title: 'Demo Credit Request Rejected',
        message: `Demo session ${sess.sessionCode} was rejected (${clampStr(note, 120)}).`,
        referenceId: sessionId,
      });
      showToast(`Demo session ${sess.sessionCode} rejected.`, 'info');
    },
    [user, isAdmin, currentUserDisplayName, pushUserNotification, showToast],
  );

  // =========================================================================
  // MODULE 3: PAY DNEX COINS (ATOMIC INTERNAL P2P TRANSFERS)
  // =========================================================================
  const lookupPaymentRecipient = useCallback(
    async (queryText: string): Promise<PlayerDirectoryEntry | null> => {
      const trimmed = (queryText || '').trim();
      if (!trimmed) return null;

      // 1. Check direct UID lookup first if format looks like UID or any ID
      const handleKey = normalizeHandleKey(trimmed);
      if (handleKey.length >= 2) {
        try {
          const handleSnap = await getDoc(doc(db, 'usernames', handleKey));
          if (handleSnap.exists()) {
            const hData = handleSnap.data() as { uid: string };
            if (hData.uid) {
              const dirSnap = await getDoc(doc(db, 'player_directory', hData.uid));
              if (dirSnap.exists()) {
                return dirSnap.data() as PlayerDirectoryEntry;
              }
            }
          }
        } catch {
          // Continue to UID lookup
        }
      }

      if (/^[a-zA-Z0-9_-]{3,128}$/.test(trimmed)) {
        try {
          const dirSnap = await getDoc(doc(db, 'player_directory', trimmed));
          if (dirSnap.exists()) {
            return dirSnap.data() as PlayerDirectoryEntry;
          }
        } catch {
          return null;
        }
      }

      return null;
    },
    [],
  );

  const sendDnexCoins = useCallback(
    async (payload: {
      recipientUid: string;
      amount: number;
      description?: string;
      idempotencyKey?: string;
    }): Promise<string> => {
      if (!user) throw new Error('Please sign in first.');
      const idempKey = clampStr(payload.idempotencyKey || generateTxGroupId('IDEMP'), 128);

      if (inFlightTxRef.current.has(idempKey) || knownIdempotencyKeysRef.current.has(idempKey)) {
        const dupMsg = 'Duplicate transaction blocked by idempotency protection.';
        await recordSecurityEvent({
          userId: user.uid,
          userName: currentUserDisplayName,
          eventType: 'DuplicateTransaction',
          severity: 'High',
          reason: dupMsg,
          referenceId: idempKey,
          amountAttempted: Number(payload.amount) || 0,
        });
        await pushUserNotification({
          targetUserId: user.uid,
          category: 'payment_failed',
          title: 'Duplicate Payment Blocked',
          message: dupMsg,
          referenceId: idempKey,
        });
        throw new Error(dupMsg);
      }

      inFlightTxRef.current.add(idempKey);
      const txGroupId = generateTxGroupId('DNXPAY');

      try {
        const senderWalletRef = doc(db, 'wallets', user.uid);
        const recipientWalletRef = doc(db, 'wallets', payload.recipientUid);
        const senderUserRef = doc(db, 'users', user.uid);
        const recipientDirRef = doc(db, 'player_directory', payload.recipientUid);

        let senderAfterBal = 0;
        let recipientName = 'Player';

        await runTransaction(db, async (tx) => {
          const [senderWalletSnap, senderUserSnap, recipientDirSnap] = await Promise.all([
            tx.get(senderWalletRef),
            tx.get(senderUserRef),
            tx.get(recipientDirRef),
          ]);

          if (!senderWalletSnap.exists() || !senderUserSnap.exists()) {
            throw new Error('Your DNex Coins wallet is not initialized yet.');
          }
          if (!recipientDirSnap.exists()) {
            throw new Error('Recipient DeeNex account not found.');
          }

          const sWallet = senderWalletSnap.data() as WalletAccount;
          const sUser = senderUserSnap.data() as UserProfile;
          const rDir = recipientDirSnap.data() as PlayerDirectoryEntry;
          recipientName = clampStr(rDir.ign || rDir.username || rDir.displayName, 80) || 'Player';

          const decision = validateTransferOperation({
            senderUid: user.uid,
            recipientUid: payload.recipientUid,
            senderStatus: sWallet.status,
            recipientStatus: 'Active',
            senderBanned: Boolean(sUser.isBanned),
            recipientBanned: Boolean(rDir.isBanned),
            senderBalance: sWallet.balance,
            amount: payload.amount,
            lastTxAtMs: getTsMillis(sWallet.lastTxAt),
            nowMs: Date.now(),
            knownIdempotencyKeys: knownIdempotencyKeysRef.current,
            idempotencyKey: idempKey,
          });

          if (!decision.ok) {
            throw Object.assign(new Error(decision.reason || 'Transfer blocked.'), {
              securityEventType: decision.eventType || 'SuspiciousActivity',
            });
          }

          const cleanAmt = Math.trunc(Number(payload.amount));
          const oldBal = sWallet.balance;
          const nextBal = oldBal - cleanAmt;
          senderAfterBal = nextBal;

          const cleanDesc =
            clampStr(payload.description || '', 140) ||
            `Internal transfer to ${recipientName}`;

          tx.update(senderWalletRef, {
            balance: nextBal,
            totalCreditsSpent: (sWallet.totalCreditsSpent || 0) + cleanAmt,
            lastTxId: txGroupId,
            lastTxAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          // Blind atomic increment preserves recipient balance privacy while enforcing server-side rules
          tx.update(recipientWalletRef, {
            balance: increment(cleanAmt),
            totalCreditsReceived: increment(cleanAmt),
            lastTxId: txGroupId,
            updatedAt: serverTimestamp(),
          });

          tx.update(senderUserRef, {
            walletBalance: nextBal,
            updatedAt: serverTimestamp(),
          });

          const outTxId = `${txGroupId}_OUT`;
          const inTxId = `${txGroupId}_IN`;

          tx.set(doc(db, 'transactions', outTxId), {
            id: outTxId,
            txGroupId,
            idempotencyKey: idempKey,
            userId: user.uid,
            userName: currentUserDisplayName,
            counterpartyId: payload.recipientUid,
            counterpartyName: recipientName,
            type: 'TransferSent',
            direction: 'debit',
            amount: cleanAmt,
            balanceBefore: oldBal,
            balanceAfter: nextBal,
            status: 'Completed',
            description: clampStr(`Sent to ${recipientName} · ${cleanDesc}`, 200),
            sessionId: '',
            referenceId: txGroupId,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          tx.set(doc(db, 'transactions', inTxId), {
            id: inTxId,
            txGroupId,
            idempotencyKey: `${idempKey}_IN`,
            userId: payload.recipientUid,
            userName: recipientName,
            counterpartyId: user.uid,
            counterpartyName: currentUserDisplayName,
            type: 'TransferReceived',
            direction: 'credit',
            amount: cleanAmt,
            balanceBefore: 0,
            balanceAfter: 0,
            status: 'Completed',
            description: clampStr(`Received from ${currentUserDisplayName} · ${cleanDesc}`, 200),
            sessionId: '',
            referenceId: txGroupId,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          const recNotifId = generateTxGroupId('NTF');
          tx.set(doc(db, 'users', payload.recipientUid, 'notifications', recNotifId), {
            id: recNotifId,
            userId: payload.recipientUid,
            category: 'payment_received',
            title: 'DNex Coins Received',
            message: `+${cleanAmt.toLocaleString()} DNex Coins received from ${currentUserDisplayName} (Ref ${txGroupId}).`,
            referenceId: txGroupId,
            read: false,
            createdAt: serverTimestamp(),
          });
        });

        knownIdempotencyKeysRef.current.add(idempKey);
        await pushUserNotification({
          targetUserId: user.uid,
          category: 'payment_sent',
          title: 'Internal Payment Successful',
          message: `Sent ${Math.trunc(Number(payload.amount)).toLocaleString()} DNex Coins to ${recipientName}. Remaining balance: ${senderAfterBal.toLocaleString()} DNex Coins.`,
          referenceId: txGroupId,
        });
        showToast(
          `Paid ${Math.trunc(Number(payload.amount)).toLocaleString()} DNex Coins to ${recipientName}.`,
          'success',
        );
        return txGroupId;
      } catch (err) {
        const typedErr = err as Error & { securityEventType?: SecurityEventType };
        const msg = typedErr?.message || 'Payment failed.';
        const evType: SecurityEventType =
          typedErr?.securityEventType ||
          (msg.includes('Insufficient')
            ? 'NegativeBalanceAttempt'
            : msg.includes('Rate limit')
              ? 'RateLimitExceeded'
              : 'SuspiciousActivity');

        await recordSecurityEvent({
          userId: user.uid,
          userName: currentUserDisplayName,
          eventType: evType,
          severity: evType === 'DuplicateTransaction' ? 'High' : 'Medium',
          reason: msg,
          referenceId: txGroupId,
          amountAttempted: Number(payload.amount) || 0,
        });
        await pushUserNotification({
          targetUserId: user.uid,
          category: 'payment_failed',
          title: 'Internal Payment Failed',
          message: msg,
          referenceId: txGroupId,
        });
        if (err instanceof Error && !err.message.includes('Missing or insufficient permissions')) {
          throw err;
        }
        handleFirestoreError(err, OperationType.WRITE, `wallets/${user.uid}`);
      } finally {
        inFlightTxRef.current.delete(idempKey);
      }
    },
    [user, currentUserDisplayName, pushUserNotification, recordSecurityEvent, showToast],
  );

  // =========================================================================
  // MODULE 4: WITHDRAWAL REQUEST SIMULATOR (SIMULATION ONLY)
  // =========================================================================
  const submitWithdrawalSimulation = useCallback(
    async (payload: {
      amount: number;
      testMobileNumber: string;
      idempotencyKey?: string;
    }): Promise<WithdrawalRequest> => {
      if (!user) throw new Error('Please sign in first.');
      const idempKey = clampStr(payload.idempotencyKey || generateTxGroupId('WDRIDEMP'), 128);
      if (inFlightTxRef.current.has(idempKey) || knownIdempotencyKeysRef.current.has(idempKey)) {
        throw new Error('Duplicate withdrawal simulation blocked.');
      }

      const cleanDigits = cleanTestMobileDigits(payload.testMobileNumber);
      const decision = validateWithdrawalRequestOperation({
        userId: user.uid,
        walletStatus: walletAccount?.status || 'Active',
        isBanned: Boolean(userProfile?.isBanned),
        availableBalance: walletBalance,
        amount: payload.amount,
        testMobileNumber: cleanDigits,
        knownIdempotencyKeys: knownIdempotencyKeysRef.current,
        idempotencyKey: idempKey,
      });

      if (!decision.ok) {
        await recordSecurityEvent({
          userId: user.uid,
          userName: currentUserDisplayName,
          eventType: decision.eventType || 'InvalidAmount',
          severity: 'Medium',
          reason: decision.reason || 'Invalid withdrawal simulation request.',
          amountAttempted: Number(payload.amount) || 0,
        });
        throw new Error(decision.reason || 'Invalid withdrawal simulation request.');
      }

      inFlightTxRef.current.add(idempKey);
      const requestId = generateTxGroupId('WDRREQ');
      const requestCode = generateWithdrawalCode();
      const cleanAmt = Math.trunc(Number(payload.amount));

      const newRequest: WithdrawalRequest = {
        id: requestId,
        requestCode,
        userId: user.uid,
        userName: currentUserDisplayName,
        amount: cleanAmt,
        testMobileNumber: cleanDigits,
        status: 'Pending',
        simulationNote: `TEST SIMULATION ONLY · No real money/UPI/bank payout (${cleanDigits})`,
        reviewedBy: '',
      };

      try {
        await runTransaction(db, async (tx) => {
          const wSnap = await tx.get(doc(db, 'wallets', user.uid));
          if (!wSnap.exists()) throw new Error('Wallet not initialized yet.');
          const wData = wSnap.data() as WalletAccount;
          if (wData.status === 'Frozen') throw new Error('Wallet is frozen.');
          if (wData.balance < cleanAmt) {
            throw new Error(
              `Insufficient DNex Coins (${wData.balance.toLocaleString()} available).`,
            );
          }

          tx.set(doc(db, 'withdrawal_requests', requestId), {
            ...newRequest,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          tx.set(doc(db, 'transactions', requestId), {
            id: requestId,
            txGroupId: requestId,
            idempotencyKey: idempKey,
            userId: user.uid,
            userName: currentUserDisplayName,
            counterpartyId: 'SIMULATION',
            counterpartyName: `TEST ${cleanDigits}`,
            type: 'WithdrawalSim',
            direction: 'debit',
            amount: cleanAmt,
            balanceBefore: wData.balance,
            balanceAfter: wData.balance,
            status: 'Pending',
            description: clampStr(
              `Demo Withdrawal Simulation ${requestCode} (TEST #${cleanDigits}) — Non-monetary`,
              200,
            ),
            sessionId: '',
            referenceId: requestId,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        });

        knownIdempotencyKeysRef.current.add(idempKey);
        await pushUserNotification({
          targetUserId: user.uid,
          category: 'withdrawal_submitted',
          title: 'Withdrawal Simulation Submitted',
          message: `Demo request ${requestCode} for ${cleanAmt.toLocaleString()} DNex Coins (TEST ${cleanDigits}) is Pending admin review.`,
          referenceId: requestId,
        });
        showToast(`Simulation request ${requestCode} submitted (Pending review).`, 'success');
        return newRequest;
      } catch (err) {
        if (err instanceof Error && !err.message.includes('Missing or insufficient permissions')) {
          throw err;
        }
        handleFirestoreError(err, OperationType.WRITE, `withdrawal_requests/${requestId}`);
      } finally {
        inFlightTxRef.current.delete(idempKey);
      }
    },
    [
      user,
      userProfile,
      walletAccount,
      walletBalance,
      currentUserDisplayName,
      recordSecurityEvent,
      pushUserNotification,
      showToast,
    ],
  );

  const cancelWithdrawalSimulation = useCallback(
    async (requestId: string) => {
      if (!user) throw new Error('Please sign in first.');
      const reqRef = doc(db, 'withdrawal_requests', requestId);
      const txRef = doc(db, 'transactions', requestId);
      const batch = writeBatch(db);
      batch.update(reqRef, {
        status: 'Cancelled',
        updatedAt: serverTimestamp(),
      });
      batch.update(txRef, {
        status: 'Cancelled',
        updatedAt: serverTimestamp(),
      });
      try {
        await batch.commit();
        showToast('Withdrawal simulation cancelled.', 'info');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `withdrawal_requests/${requestId}`);
      }
    },
    [user, showToast],
  );

  const adminProcessWithdrawal = useCallback(
    async (
      requestId: string,
      decision: 'Approved' | 'Rejected',
      note?: string,
    ) => {
      if (!user || !isAdmin) throw new Error('Server-verified admin authorization required.');
      const reqRef = doc(db, 'withdrawal_requests', requestId);
      const txRef = doc(db, 'transactions', requestId);
      const adminName = currentUserDisplayName;

      let targetUid = '';
      let targetAmount = 0;
      let reqCode = '';

      try {
        await runTransaction(db, async (tx) => {
          const reqSnap = await tx.get(reqRef);
          if (!reqSnap.exists()) throw new Error('Withdrawal request not found.');
          const req = reqSnap.data() as WithdrawalRequest;
          if (req.status !== 'Pending') {
            throw new Error(`Request ${req.requestCode} is already ${req.status}.`);
          }

          const walletRef = doc(db, 'wallets', req.userId);
          const userRef = doc(db, 'users', req.userId);
          const [wSnap, uSnap, txSnap] = await Promise.all([
            tx.get(walletRef),
            tx.get(userRef),
            tx.get(txRef),
          ]);

          if (!wSnap.exists() || !uSnap.exists()) {
            throw new Error('Target wallet or profile not found.');
          }
          const wData = wSnap.data() as WalletAccount;
          targetUid = req.userId;
          targetAmount = req.amount;
          reqCode = req.requestCode;

          const cleanNote =
            clampStr(note || '', 180) ||
            (decision === 'Approved'
              ? 'Demo withdrawal approved (simulation only — zero fiat/UPI payout)'
              : 'Demo withdrawal simulation rejected');

          if (decision === 'Approved') {
            if (wData.balance < req.amount) {
              throw new Error(
                `Cannot approve ${req.requestCode}: player balance (${wData.balance.toLocaleString()}) is below ${req.amount.toLocaleString()} DNex Coins.`,
              );
            }
            const nextBal = wData.balance - req.amount;
            tx.update(walletRef, {
              balance: nextBal,
              totalCreditsSpent: (wData.totalCreditsSpent || 0) + req.amount,
              lastTxId: req.id,
              lastTxAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            tx.update(userRef, {
              walletBalance: nextBal,
              updatedAt: serverTimestamp(),
            });
            if (txSnap.exists()) {
              tx.update(txRef, {
                status: 'Completed',
                balanceBefore: wData.balance,
                balanceAfter: nextBal,
                description: clampStr(
                  `Approved (Demo Only) ${req.requestCode} · TEST #${req.testMobileNumber}`,
                  200,
                ),
                updatedAt: serverTimestamp(),
              });
            }
            tx.set(doc(db, 'users', req.userId, 'walletTransactions', req.id), {
              id: req.id,
              userId: req.userId,
              type: 'WithdrawalSim',
              amount: req.amount,
              balanceAfter: nextBal,
              title: clampStr(`Withdrawal Simulation Approved (${req.requestCode})`, 120),
              referenceId: req.id,
              createdAt: serverTimestamp(),
            });

            const auditId = generateTxGroupId('AUD');
            tx.set(doc(db, 'admin_logs', auditId), {
              id: auditId,
              adminUid: user.uid,
              adminName,
              targetUserId: req.userId,
              targetUserName: req.userName,
              action: 'ApproveWithdrawalSimulation',
              category: 'WithdrawalSim',
              amount: req.amount,
              balanceBefore: wData.balance,
              balanceAfter: nextBal,
              referenceId: req.id,
              note: cleanNote,
              createdAt: serverTimestamp(),
            });
          } else {
            if (txSnap.exists()) {
              tx.update(txRef, {
                status: 'Rejected',
                description: clampStr(
                  `Rejected Simulation ${req.requestCode} · ${cleanNote}`,
                  200,
                ),
                updatedAt: serverTimestamp(),
              });
            }
            const auditId = generateTxGroupId('AUD');
            tx.set(doc(db, 'admin_logs', auditId), {
              id: auditId,
              adminUid: user.uid,
              adminName,
              targetUserId: req.userId,
              targetUserName: req.userName,
              action: 'RejectWithdrawalSimulation',
              category: 'WithdrawalSim',
              amount: req.amount,
              balanceBefore: wData.balance,
              balanceAfter: wData.balance,
              referenceId: req.id,
              note: cleanNote,
              createdAt: serverTimestamp(),
            });
          }

          tx.update(reqRef, {
            status: decision,
            simulationNote: cleanNote,
            reviewedBy: user.uid,
            reviewedAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        });

        if (targetUid) {
          await pushUserNotification({
            targetUserId: targetUid,
            category: decision === 'Approved' ? 'withdrawal_approved' : 'withdrawal_rejected',
            title:
              decision === 'Approved'
                ? 'Withdrawal Simulation Approved (Demo Only)'
                : 'Withdrawal Simulation Rejected',
            message:
              decision === 'Approved'
                ? `Simulation ${reqCode} (${targetAmount.toLocaleString()} DNex Coins) marked Approved (demo only — no real money transferred).`
                : `Simulation ${reqCode} (${targetAmount.toLocaleString()} DNex Coins) was rejected. Your DNex Coins balance was unchanged.`,
            referenceId: requestId,
          });
        }
        showToast(`Withdrawal simulation ${reqCode} marked ${decision}.`, 'success');
      } catch (err) {
        if (err instanceof Error && !err.message.includes('Missing or insufficient permissions')) {
          throw err;
        }
        handleFirestoreError(err, OperationType.WRITE, `withdrawal_requests/${requestId}`);
      }
    },
    [user, isAdmin, currentUserDisplayName, pushUserNotification, showToast],
  );

  const adminToggleWalletFreeze = useCallback(
    async (targetUid: string, nextStatus: WalletStatus, note?: string) => {
      if (!user || !isAdmin) throw new Error('Server-verified admin authorization required.');
      const walletRef = doc(db, 'wallets', targetUid);
      const snap = await getDoc(walletRef);
      if (!snap.exists()) throw new Error('Target wallet document does not exist yet.');
      const wData = snap.data() as WalletAccount;
      const targetUser = allUsers.find((u) => u.uid === targetUid);
      const targetName = clampStr(
        targetUser?.ign || targetUser?.displayName || 'Player',
        80,
      );

      const batch = writeBatch(db);
      batch.update(walletRef, {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      const auditId = generateTxGroupId('AUD');
      batch.set(doc(db, 'admin_logs', auditId), {
        id: auditId,
        adminUid: user.uid,
        adminName: currentUserDisplayName,
        targetUserId: targetUid,
        targetUserName: targetName,
        action: nextStatus === 'Frozen' ? 'FreezeWallet' : 'UnfreezeWallet',
        category: 'WalletStatus',
        amount: 0,
        balanceBefore: wData.balance,
        balanceAfter: wData.balance,
        referenceId: targetUid,
        note: clampStr(note || `Wallet status changed to ${nextStatus}`, 200),
        createdAt: serverTimestamp(),
      });
      await batch.commit();

      await pushUserNotification({
        targetUserId: targetUid,
        category: 'security_warning',
        title: nextStatus === 'Frozen' ? 'Wallet Temporarily Frozen' : 'Wallet Re-Activated',
        message:
          nextStatus === 'Frozen'
            ? 'An administrator froze your DNex Coins wallet pending security review.'
            : 'Your DNex Coins wallet has been restored to Active status.',
        referenceId: targetUid,
      });
      showToast(`${targetName}'s wallet set to ${nextStatus}.`, 'info');
    },
    [user, isAdmin, allUsers, currentUserDisplayName, pushUserNotification, showToast],
  );

  const markWalletNotificationRead = useCallback(
    async (notifId: string) => {
      if (!user) return;
      try {
        await updateDoc(doc(db, 'users', user.uid, 'notifications', notifId), {
          read: true,
        });
      } catch {
        // Ignore
      }
    },
    [user],
  );

  const markAllWalletNotificationsRead = useCallback(async () => {
    if (!user) return;
    const unread = walletNotifications.filter((n) => !n.read);
    if (unread.length === 0) return;
    const batch = writeBatch(db);
    for (const n of unread) {
      batch.update(doc(db, 'users', user.uid, 'notifications', n.id), { read: true });
    }
    try {
      await batch.commit();
    } catch {
      // Ignore
    }
  }, [user, walletNotifications]);

  // =========================================================================
  // EXISTING ADMIN & TOURNAMENT METHODS (NOW SYNCED WITH /wallets & /transactions)
  // =========================================================================
  const adminUpdatePlayerCoins = useCallback(
    async (
      targetUid: string,
      action: AdminWalletAction,
      amount: number,
      note: string,
    ) => {
      if (!user || !isAdmin) throw new Error('Admin authorization required.');
      const cleanAmount = Math.trunc(Number(amount));
      if (!Number.isFinite(cleanAmount) || cleanAmount !== Number(amount) || cleanAmount < 1 || cleanAmount > 1000000) {
        throw new Error('Enter a whole coin amount between 1 and 1,000,000 DNex Coins.');
      }
      const cleanNote =
        clampStr(note, 160) ||
        (action === 'AdminCredit' ? 'Admin DNex Coin Credit' : 'Admin Balance Correction');

      const targetUserRef = doc(db, 'users', targetUid);
      const targetWalletRef = doc(db, 'wallets', targetUid);
      const txId = `adm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const adminName = currentUserDisplayName;

      try {
        await runTransaction(db, async (tx) => {
          const [snap, wSnap] = await Promise.all([tx.get(targetUserRef), tx.get(targetWalletRef)]);
          if (!snap.exists()) throw new Error('Player account not found.');
          const uData = snap.data() as UserProfile;
          const wData = wSnap.exists() ? (wSnap.data() as WalletAccount) : null;
          const currentBal = wData ? wData.balance : typeof uData.walletBalance === 'number' ? uData.walletBalance : 0;

          if (action === 'AdminCorrection' && currentBal < cleanAmount) {
            throw new Error(
              `Cannot deduct ${cleanAmount.toLocaleString()} DNex Coins. Player currently has ${currentBal.toLocaleString()} DNex Coins.`,
            );
          }

          const nextBal =
            action === 'AdminCredit' ? currentBal + cleanAmount : currentBal - cleanAmount;
          const targetName = clampStr(uData.ign || uData.displayName || 'Player', 80) || 'Player';

          tx.update(targetUserRef, {
            walletBalance: nextBal,
            updatedAt: serverTimestamp(),
          });

          if (wSnap.exists() && wData) {
            tx.update(targetWalletRef, {
              balance: nextBal,
              totalCreditsReceived:
                wData.totalCreditsReceived + (action === 'AdminCredit' ? cleanAmount : 0),
              totalCreditsSpent:
                wData.totalCreditsSpent + (action === 'AdminCorrection' ? cleanAmount : 0),
              lastTxId: txId,
              lastTxAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } else {
            tx.set(targetWalletRef, {
              userId: targetUid,
              currency: 'DNex Coins',
              balance: nextBal,
              totalCreditsReceived: action === 'AdminCredit' ? nextBal : currentBal,
              totalCreditsSpent: action === 'AdminCorrection' ? cleanAmount : 0,
              status: 'Active',
              lastTxId: txId,
              lastTxAt: serverTimestamp(),
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }

          tx.set(doc(db, 'transactions', txId), {
            id: txId,
            txGroupId: txId,
            idempotencyKey: txId,
            userId: targetUid,
            userName: targetName,
            counterpartyId: user.uid,
            counterpartyName: adminName,
            type: action,
            direction: action === 'AdminCredit' ? 'credit' : 'debit',
            amount: cleanAmount,
            balanceBefore: currentBal,
            balanceAfter: nextBal,
            status: 'Completed',
            description: clampStr(cleanNote, 200),
            sessionId: '',
            referenceId: txId,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          tx.set(doc(db, 'users', targetUid, 'walletTransactions', txId), {
            id: txId,
            userId: targetUid,
            type: action,
            amount: cleanAmount,
            balanceAfter: nextBal,
            title: clampStr(cleanNote, 120),
            referenceId: txId,
            createdAt: serverTimestamp(),
          });

          tx.set(doc(db, 'adminWalletLogs', txId), {
            id: txId,
            targetUserId: targetUid,
            targetUserName: targetName,
            targetFfUid: (uData.ffUid || '').trim(),
            adminUid: user.uid,
            adminName,
            action,
            amount: cleanAmount,
            balanceBefore: currentBal,
            balanceAfter: nextBal,
            note: cleanNote,
            createdAt: serverTimestamp(),
          });

          const auditId = generateTxGroupId('AUD');
          tx.set(doc(db, 'admin_logs', auditId), {
            id: auditId,
            adminUid: user.uid,
            adminName,
            targetUserId: targetUid,
            targetUserName: targetName,
            action,
            category: 'WalletAdjustment',
            amount: cleanAmount,
            balanceBefore: currentBal,
            balanceAfter: nextBal,
            referenceId: txId,
            note: cleanNote,
            createdAt: serverTimestamp(),
          });
        });

        await pushUserNotification({
          targetUserId: targetUid,
          category: action === 'AdminCredit' ? 'demo_credit_added' : 'security_warning',
          title: action === 'AdminCredit' ? 'Admin Credited DNex Coins' : 'Wallet Balance Adjusted',
          message:
            action === 'AdminCredit'
              ? `+${cleanAmount.toLocaleString()} DNex Coins credited by admin (${cleanNote}).`
              : `-${cleanAmount.toLocaleString()} DNex Coins adjusted by admin (${cleanNote}).`,
          referenceId: txId,
        });

        showToast(
          action === 'AdminCredit'
            ? `Credited +${cleanAmount.toLocaleString()} DNex Coins to player wallet.`
            : `Corrected wallet balance by -${cleanAmount.toLocaleString()} DNex Coins.`,
          'success',
        );
      } catch (err) {
        if (err instanceof Error && !err.message.includes('Missing or insufficient permissions')) {
          throw err;
        }
        handleFirestoreError(err, OperationType.WRITE, `users/${targetUid}`);
      }
    },
    [user, isAdmin, currentUserDisplayName, pushUserNotification, showToast],
  );

  const deletePlayerAccount = useCallback(
    async (targetUid: string) => {
      if (!user || !isAdmin) throw new Error('Admin authorization required.');
      if (targetUid === user.uid) {
        throw new Error('You cannot remove your own active admin account.');
      }
      try {
        await deleteDoc(doc(db, 'users', targetUid));
        await deleteDoc(doc(db, 'player_directory', targetUid)).catch(() => undefined);
        if (adminUids.includes(targetUid)) {
          await deleteDoc(doc(db, 'admins', targetUid)).catch(() => undefined);
        }
        fetchedEmailUidsRef.current.delete(targetUid);
        setUserEmailsByUid((prev) => {
          if (!(targetUid in prev)) return prev;
          const next = { ...prev };
          delete next[targetUid];
          return next;
        });
        showToast('Player record removed.', 'info');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `users/${targetUid}`);
      }
    },
    [user, isAdmin, adminUids, showToast],
  );

  const registerForTournament = useCallback(
    async (payload: RegisterPayload): Promise<Registration> => {
      if (!user) throw new Error('Please sign in first.');
      if (userProfile?.isBanned) {
        throw new Error('Your account is currently suspended from tournament entry.');
      }
      const needsProfileSync =
        !userProfile ||
        (userProfile.username || '').length > 40 ||
        typeof userProfile.walletBalance !== 'number' ||
        (walletAccount &&
          typeof walletAccount.balance === 'number' &&
          walletAccount.balance !== userProfile.walletBalance);
      if (needsProfileSync) {
        await ensureUserDoc(user).catch(() => undefined);
      }

      const { tournament, playerName, ffUid, ign, mobileNumber, teamName, teammateUids } = payload;
      const regDocId = `${tournament.id}_${user.uid}`;
      const regRef = doc(db, 'registrations', regDocId);
      const tourneyRef = doc(db, 'tournaments', tournament.id);
      const userRef = doc(db, 'users', user.uid);
      const walletRef = doc(db, 'wallets', user.uid);
      const reminderRef = doc(db, 'users', user.uid, 'reminders', tournament.id);

      const codeAlphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
      const cleanCode = `DNX-${Array.from({ length: 6 }, () =>
        codeAlphabet.charAt(Math.floor(Math.random() * codeAlphabet.length)),
      ).join('')}`;
      const cleanTeammates =
        tournament.mode === 'SOLO'
          ? []
          : teammateUids.map((u) => u.trim()).filter(Boolean).slice(0, 3);
      const pushActive =
        pushPermission === 'granted' && (notificationPref ? notificationPref.pushEnabled : true);

      const entryTxId = `entry_${tournament.id}_${user.uid}`;
      const entryTxRef = doc(db, 'users', user.uid, 'walletTransactions', entryTxId);
      const ledgerTxRef = doc(db, 'transactions', entryTxId);

      try {
        const createdReg = await runTransaction(db, async (tx) => {
          const [existingRegSnap, existingEntryTxSnap, freshTourneySnap, freshUserSnap, freshWalletSnap] =
            await Promise.all([
              tx.get(regRef),
              tx.get(entryTxRef),
              tx.get(tourneyRef),
              tx.get(userRef),
              tx.get(walletRef),
            ]);

          if (existingRegSnap.exists()) {
            throw new Error('You have already registered for this tournament.');
          }
          if (existingEntryTxSnap.exists()) {
            throw new Error('Duplicate coin deduction blocked for this tournament.');
          }
          if (!freshTourneySnap.exists()) {
            throw new Error('This tournament is no longer available.');
          }
          if (!freshUserSnap.exists()) {
            throw new Error('Player profile not initialized yet. Please retry.');
          }

          const freshTourney = freshTourneySnap.data() as Tournament;
          const freshUser = freshUserSnap.data() as UserProfile;
          const freshWallet = freshWalletSnap.exists()
            ? (freshWalletSnap.data() as WalletAccount)
            : null;

          if (freshUser.isBanned) {
            throw new Error('Your account is currently suspended from tournament entry.');
          }
          if (freshWallet?.status === 'Frozen') {
            throw new Error('Your DNex Coins wallet is frozen by an administrator.');
          }
          if (freshTourney.status === 'Completed') {
            throw new Error('This tournament has already ended.');
          }
          if (freshTourney.registeredCount >= freshTourney.totalSlots) {
            throw new Error('All tournament slots are full.');
          }

          const currentBalance = freshWallet
            ? freshWallet.balance
            : typeof freshUser.walletBalance === 'number'
              ? freshUser.walletBalance
              : 0;
          const entryFee = Number(freshTourney.entryFee) || 0;
          if (entryFee > 0 && currentBalance < entryFee) {
            throw new Error(
              `Insufficient DNex Coins. You need ${entryFee.toLocaleString()} DNex Coins in your wallet (available: ${currentBalance.toLocaleString()} DNex Coins).`,
            );
          }

          const nextBalance = currentBalance - entryFee;
          const regData = {
            registrationCode: cleanCode,
            tournamentId: freshTourney.id,
            tournamentTitle: clampStr(freshTourney.title, 100),
            userId: user.uid,
            playerName: clampStr(playerName || ign, 60),
            ffUid: ffUid.trim(),
            ign: clampStr(ign, 40),
            mobileNumber: clampStr(mobileNumber || '', 20),
            mode: freshTourney.mode,
            teamName: freshTourney.mode === 'SOLO' ? '' : clampStr(teamName, 50),
            teammateUids: cleanTeammates,
            entryFeePaid: entryFee,
            status: 'Approved' as RegistrationStatus,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };

          tx.set(regRef, regData);
          tx.update(tourneyRef, {
            registeredCount: freshTourney.registeredCount + 1,
            updatedAt: serverTimestamp(),
          });
          tx.update(userRef, {
            totalJoined: (freshUser.totalJoined || 0) + 1,
            walletBalance: nextBalance,
            updatedAt: serverTimestamp(),
          });

          if (entryFee > 0) {
            if (freshWallet) {
              tx.update(walletRef, {
                balance: nextBalance,
                totalCreditsSpent: (freshWallet.totalCreditsSpent || 0) + entryFee,
                lastTxId: entryTxId,
                lastTxAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            }
            tx.set(entryTxRef, {
              id: entryTxId,
              userId: user.uid,
              type: 'EntryFee',
              amount: entryFee,
              balanceAfter: nextBalance,
              title: clampStr(`Match Entry: ${freshTourney.title}`, 120),
              referenceId: freshTourney.id,
              createdAt: serverTimestamp(),
            });
            tx.set(ledgerTxRef, {
              id: entryTxId,
              txGroupId: entryTxId,
              idempotencyKey: entryTxId,
              userId: user.uid,
              userName: clampStr(ign || freshUser.displayName, 80) || 'Player',
              counterpartyId: freshTourney.id,
              counterpartyName: clampStr(freshTourney.title, 80),
              type: 'EntryFee',
              direction: 'debit',
              amount: entryFee,
              balanceBefore: currentBalance,
              balanceAfter: nextBalance,
              status: 'Completed',
              description: clampStr(`Tournament Entry: ${freshTourney.title}`, 200),
              sessionId: '',
              referenceId: freshTourney.id,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }

          return { ...regData, id: regDocId };
        });

        try {
          const existingRemSnap = await getDoc(reminderRef);
          if (!existingRemSnap.exists()) {
            await setDoc(reminderRef, {
              id: tournament.id,
              userId: user.uid,
              tournamentId: tournament.id,
              tournamentTitle: clampStr(tournament.title, 100),
              matchStartTimestamp: tournament.startTimestamp,
              leadMinutes: 5,
              channel: pushActive ? 'push' : 'in_app',
              status: 'Scheduled',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        } catch {
          // Non-fatal reminder schedule failure
        }

        try {
          await updateDoc(userRef, {
            ign: clampStr(ign, 40),
            ffUid: ffUid.trim(),
            updatedAt: serverTimestamp(),
          });
        } catch {
          // Non-fatal
        }
        try {
          localStorage.setItem(
            `deenex_saved_ff_entry_${user.uid}`,
            JSON.stringify({
              ign: clampStr(ign, 40),
              ffUid: ffUid.trim(),
              teamName: tournament.mode === 'SOLO' ? '' : clampStr(teamName, 50),
              teammateUids: cleanTeammates,
            }),
          );
        } catch {
          // Ignore storage errors
        }

        playJoinCelebrationSound();
        return createdReg;
      } catch (err) {
        if (
          err instanceof Error &&
          (err.message.includes('already registered') ||
            err.message.includes('Duplicate coin deduction') ||
            err.message.includes('Insufficient DNex Coins') ||
            err.message.includes('slots are full') ||
            err.message.includes('already ended') ||
            err.message.includes('frozen') ||
            err.message.includes('suspended') ||
            err.message.includes('not initialized'))
        ) {
          throw err;
        }
        handleFirestoreError(err, OperationType.WRITE, `registrations/${regDocId}`);
      }
    },
    [user, userProfile, walletAccount, pushPermission, notificationPref, ensureUserDoc],
  );

  const updateUserProfile = useCallback(
    async (updates: {
      displayName: string;
      username?: string;
      ign: string;
      ffUid: string;
      photoURL: string;
      phone: string;
    }) => {
      if (!user) throw new Error('Not signed in.');
      if (!userProfile) {
        await ensureUserDoc(user).catch(() => undefined);
      }
      const cleanName = clampStr(updates.displayName, 80) || 'Arena Player';
      const cleanIgn = clampStr(updates.ign, 40);
      const cleanPhoto = clampStr(updates.photoURL, 500) || ASSETS.defaultAvatar;
      const cleanUsername =
        clampStr(updates.username || userProfile?.username || cleanIgn || cleanName, 40) ||
        cleanName;

      const batch = writeBatch(db);
      batch.update(doc(db, 'users', user.uid), {
        displayName: cleanName,
        username: cleanUsername,
        ign: cleanIgn,
        ffUid: updates.ffUid.trim(),
        photoURL: cleanPhoto,
        updatedAt: serverTimestamp(),
      });
      batch.set(
        doc(db, 'users', user.uid, 'private', 'contact'),
        {
          userId: user.uid,
          email: clampStr(user.email || '', 160),
          phone: clampStr(updates.phone, 24),
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );

      try {
        await batch.commit();

        const dirPayload = {
          uid: user.uid,
          playerCode: getDeeNexPlayerCode(user.uid),
          username: cleanUsername,
          ign: cleanIgn,
          displayName: cleanName,
          photoURL: cleanPhoto,
          isBanned: Boolean(userProfile?.isBanned),
          updatedAt: serverTimestamp(),
        };
        try {
          await setDoc(doc(db, 'player_directory', user.uid), dirPayload);
        } catch {
          const { playerCode: _omitted, ...legacyDirPayload } = dirPayload;
          void _omitted;
          await setDoc(doc(db, 'player_directory', user.uid), legacyDirPayload).catch(() => undefined);
        }

        try {
          const rankRef = doc(db, 'rank_profiles', user.uid);
          const rankSnap = await getDoc(rankRef);
          if (rankSnap.exists()) {
            await updateDoc(rankRef, {
              displayName: cleanName,
              ign: cleanIgn,
              username: cleanUsername,
              photoURL: cleanPhoto,
              updatedAt: serverTimestamp(),
            });
          }
        } catch {
          // Non-fatal rank sync
        }

        const handles = Array.from(
          new Set(
            [
              normalizeHandleKey(cleanUsername),
              normalizeHandleKey(cleanIgn),
              getDeeNexPlayerCode(user.uid).toLowerCase(),
            ].filter((h) => h.length >= 2),
          ),
        );
        for (const handleKey of handles) {
          try {
            const hRef = doc(db, 'usernames', handleKey);
            const hSnap = await getDoc(hRef);
            if (!hSnap.exists() || hSnap.data()?.uid === user.uid) {
              await setDoc(hRef, {
                handleKey,
                uid: user.uid,
                username: cleanUsername,
                ign: cleanIgn,
                displayName: cleanName,
                photoURL: cleanPhoto,
                updatedAt: serverTimestamp(),
              });
            }
          } catch {
            // Ignore collision
          }
        }
        showToast('Profile updated.', 'success');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
      }
    },
    [user, userProfile, showToast, ensureUserDoc],
  );

  const fetchRoomCredentials = useCallback(
    async (tournamentId: string): Promise<RoomCredential | null> => {
      const path = `tournaments/${tournamentId}/roomCredentials/secret`;
      try {
        const snap = await getDoc(doc(db, 'tournaments', tournamentId, 'roomCredentials', 'secret'));
        if (!snap.exists()) return null;
        return snap.data() as RoomCredential;
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, path);
      }
    },
    [],
  );

  const saveTournament = useCallback(
    async (
      data: Omit<Tournament, 'createdBy' | 'createdAt' | 'updatedAt'>,
      isNew: boolean,
    ) => {
      if (!user || !isAdmin) throw new Error('Admin authorization required.');
      const ref = doc(db, 'tournaments', data.id);
      const safePerKill = Math.max(0, Math.trunc(Number(data.perKill) || 0));
      try {
        if (isNew) {
          await setDoc(ref, {
            ...data,
            perKill: safePerKill,
            title: clampStr(data.title, 100),
            mapName: clampStr(data.mapName, 40),
            bannerUrl: clampStr(data.bannerUrl, 500),
            matchDate: clampStr(data.matchDate, 20),
            matchTime: clampStr(data.matchTime, 20),
            instructions: clampStr(data.instructions, 1200),
            rules: clampStr(data.rules, 1500),
            createdBy: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          showToast('Tournament created.', 'success');
        } else {
          await updateDoc(ref, {
            title: clampStr(data.title, 100),
            mode: data.mode,
            mapName: clampStr(data.mapName, 40),
            bannerUrl: clampStr(data.bannerUrl, 500),
            matchDate: clampStr(data.matchDate, 20),
            matchTime: clampStr(data.matchTime, 20),
            startTimestamp: data.startTimestamp,
            entryFee: data.entryFee,
            prizePool: data.prizePool,
            perKill: safePerKill,
            totalSlots: data.totalSlots,
            registeredCount: Math.min(data.registeredCount, data.totalSlots),
            status: data.status,
            featured: data.featured,
            instructions: clampStr(data.instructions, 1200),
            rules: clampStr(data.rules, 1500),
            updatedAt: serverTimestamp(),
          });
          showToast('Tournament updated.', 'success');
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `tournaments/${data.id}`);
      }
    },
    [user, isAdmin, showToast],
  );

  const deleteTournament = useCallback(
    async (tournamentId: string) => {
      if (!isAdmin) throw new Error('Admin authorization required.');
      try {
        await deleteDoc(doc(db, 'tournaments', tournamentId));
        showToast('Tournament deleted.', 'info');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `tournaments/${tournamentId}`);
      }
    },
    [isAdmin, showToast],
  );

  const deleteAllRunningTournaments = useCallback(async (): Promise<number> => {
    if (!isAdmin) throw new Error('Admin authorization required.');
    const activeList = tournaments.filter((t) => t.status === 'Live' || t.status === 'Upcoming');
    if (activeList.length === 0) {
      showToast('No running or upcoming tournaments to remove.', 'info');
      return 0;
    }
    try {
      const batch = writeBatch(db);
      for (const t of activeList) {
        batch.delete(doc(db, 'tournaments', t.id));
      }
      await batch.commit();
      showToast(`Removed ${activeList.length} running tournament${activeList.length > 1 ? 's' : ''}.`, 'success');
      return activeList.length;
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, 'tournaments');
    }
  }, [isAdmin, tournaments, showToast]);

  const setTournamentStatus = useCallback(
    async (tournamentId: string, status: TournamentStatus) => {
      if (!isAdmin) throw new Error('Admin authorization required.');
      try {
        await updateDoc(doc(db, 'tournaments', tournamentId), {
          status,
          updatedAt: serverTimestamp(),
        });
        showToast(`Tournament marked as ${status}.`, 'success');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `tournaments/${tournamentId}`);
      }
    },
    [isAdmin, showToast],
  );

  const saveRoomCredentials = useCallback(
    async (
      tournamentId: string,
      roomId: string,
      roomPassword: string,
      options?: { isVisible: boolean; revealAt: number },
    ) => {
      if (!user || !isAdmin) throw new Error('Admin authorization required.');
      const path = `tournaments/${tournamentId}/roomCredentials/secret`;
      const isVisible = options ? options.isVisible : true;
      const revealAt = options ? Math.max(0, Math.trunc(options.revealAt || 0)) : 0;

      try {
        const batch = writeBatch(db);
        batch.set(doc(db, 'tournaments', tournamentId, 'roomCredentials', 'secret'), {
          tournamentId,
          roomId: clampStr(roomId, 40),
          roomPassword: clampStr(roomPassword, 40),
          isVisible,
          revealAt,
          updatedBy: user.uid,
          updatedAt: serverTimestamp(),
        });
        batch.update(doc(db, 'tournaments', tournamentId), {
          roomVisible: isVisible,
          roomRevealAt: revealAt,
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
        showToast(
          !isVisible
            ? 'Room ID & password saved privately (hidden from players until you reveal).'
            : revealAt > Date.now()
              ? 'Room ID & password saved — auto-unlocks 5 mins before match start.'
              : 'Room ID & password published and visible to approved players.',
          'success',
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, path);
      }
    },
    [user, isAdmin, showToast],
  );

  const toggleRoomVisibility = useCallback(
    async (tournamentId: string, isVisible: boolean, revealAt = 0) => {
      if (!user || !isAdmin) throw new Error('Admin authorization required.');
      const safeReveal = Math.max(0, Math.trunc(revealAt || 0));
      const secretRef = doc(db, 'tournaments', tournamentId, 'roomCredentials', 'secret');
      try {
        const snap = await getDoc(secretRef);
        const batch = writeBatch(db);
        if (snap.exists()) {
          batch.update(secretRef, {
            isVisible,
            revealAt: safeReveal,
            updatedBy: user.uid,
            updatedAt: serverTimestamp(),
          });
        }
        batch.update(doc(db, 'tournaments', tournamentId), {
          roomVisible: isVisible,
          roomRevealAt: safeReveal,
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
        showToast(
          isVisible
            ? safeReveal > Date.now()
              ? 'Room scheduled to reveal 5 minutes before match.'
              : 'Room ID & password are now visible to approved users.'
            : 'Room ID & password hidden from users.',
          'success',
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `tournaments/${tournamentId}`);
      }
    },
    [user, isAdmin, showToast],
  );

  const updateRegistrationStatus = useCallback(
    async (registrationDocId: string, status: RegistrationStatus) => {
      if (!user || !isAdmin) throw new Error('Admin authorization required.');
      const regRef = doc(db, 'registrations', registrationDocId);
      try {
        let refundedAmount = 0;
        let deletedOnReject = false;

        await runTransaction(db, async (tx) => {
          const regSnap = await tx.get(regRef);
          if (!regSnap.exists()) throw new Error('Registration not found.');
          const reg = regSnap.data() as Registration;
          const feePaid = typeof reg.entryFeePaid === 'number' ? reg.entryFeePaid : 0;

          if (status === 'Rejected') {
            const tourneyRef = doc(db, 'tournaments', reg.tournamentId);
            const playerRef = doc(db, 'users', reg.userId);
            const walletRef = doc(db, 'wallets', reg.userId);
            const reminderRef = doc(db, 'users', reg.userId, 'reminders', reg.tournamentId);
            const [tourneySnap, playerSnap, walletSnap, reminderSnap] = await Promise.all([
              tx.get(tourneyRef),
              tx.get(playerRef),
              tx.get(walletRef),
              tx.get(reminderRef),
            ]);

            const tourneyStatus = tourneySnap.exists()
              ? (tourneySnap.data() as Tournament).status
              : 'Upcoming';

            if (playerSnap.exists()) {
              const pData = playerSnap.data() as UserProfile;
              const wData = walletSnap.exists() ? (walletSnap.data() as WalletAccount) : null;
              const currentJoined = typeof pData.totalJoined === 'number' ? pData.totalJoined : 0;
              const nextJoined = reg.status !== 'Rejected' ? Math.max(0, currentJoined - 1) : currentJoined;

              if (reg.status !== 'Rejected' && feePaid > 0 && tourneyStatus !== 'Completed') {
                const currentBal = wData ? wData.balance : typeof pData.walletBalance === 'number' ? pData.walletBalance : 0;
                const nextBal = currentBal + feePaid;
                tx.update(playerRef, {
                  walletBalance: nextBal,
                  totalJoined: nextJoined,
                  updatedAt: serverTimestamp(),
                });
                const txId = `refund_${reg.tournamentId}_${reg.userId}_${Date.now()}`;
                if (wData) {
                  tx.update(walletRef, {
                    balance: nextBal,
                    totalCreditsReceived: (wData.totalCreditsReceived || 0) + feePaid,
                    lastTxId: txId,
                    lastTxAt: serverTimestamp(),
                    updatedAt: serverTimestamp(),
                  });
                }
                tx.set(doc(db, 'users', reg.userId, 'walletTransactions', txId), {
                  id: txId,
                  userId: reg.userId,
                  type: 'Refund',
                  amount: feePaid,
                  balanceAfter: nextBal,
                  title: clampStr(`Entry Refund: ${reg.tournamentTitle}`, 120),
                  referenceId: reg.tournamentId,
                  createdAt: serverTimestamp(),
                });
                tx.set(doc(db, 'transactions', txId), {
                  id: txId,
                  txGroupId: txId,
                  idempotencyKey: txId,
                  userId: reg.userId,
                  userName: clampStr(reg.ign || reg.playerName, 80) || 'Player',
                  counterpartyId: user.uid,
                  counterpartyName: currentUserDisplayName,
                  type: 'Refund',
                  direction: 'credit',
                  amount: feePaid,
                  balanceBefore: currentBal,
                  balanceAfter: nextBal,
                  status: 'Completed',
                  description: clampStr(`Tournament Entry Refund: ${reg.tournamentTitle}`, 200),
                  sessionId: '',
                  referenceId: reg.tournamentId,
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                });
                refundedAmount = feePaid;
              } else if (nextJoined !== currentJoined) {
                tx.update(playerRef, {
                  totalJoined: nextJoined,
                  updatedAt: serverTimestamp(),
                });
              }
            }

            if (tourneySnap.exists() && reg.status !== 'Rejected') {
              const tData = tourneySnap.data() as Tournament;
              const nextCount = Math.max(0, (tData.registeredCount || 0) - 1);
              tx.update(tourneyRef, {
                registeredCount: nextCount,
                updatedAt: serverTimestamp(),
              });
            }

            if (reminderSnap.exists()) {
              tx.delete(reminderRef);
            }
            tx.delete(regRef);
            deletedOnReject = true;
            return;
          }

          tx.update(regRef, {
            status,
            updatedAt: serverTimestamp(),
          });
        });

        showToast(
          deletedOnReject
            ? refundedAmount > 0
              ? `Player removed and ${refundedAmount.toLocaleString()} DNex Coins refunded to wallet.`
              : 'Player removed from tournament.'
            : `Registration ${status.toLowerCase()}.`,
          'success',
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `registrations/${registrationDocId}`);
      }
    },
    [user, isAdmin, currentUserDisplayName, showToast],
  );

  const sendAnnouncement = useCallback(
    async (payload: {
      title: string;
      message: string;
      tournamentId: string;
      tournamentTitle: string;
      priority: 'Normal' | 'Urgent';
    }) => {
      if (!user || !isAdmin) throw new Error('Admin authorization required.');
      const id = `ann_${Date.now()}`;
      try {
        await setDoc(doc(db, 'announcements', id), {
          id,
          title: clampStr(payload.title, 100),
          message: clampStr(payload.message, 800),
          tournamentId: clampStr(payload.tournamentId, 128),
          tournamentTitle: clampStr(payload.tournamentTitle, 100),
          priority: payload.priority,
          createdBy: user.uid,
          createdAt: serverTimestamp(),
        });
        showToast('Custom notification broadcasted to all users.', 'success');
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `announcements/${id}`);
      }
    },
    [user, isAdmin, showToast],
  );

  const deleteAnnouncement = useCallback(
    async (announcementId: string) => {
      if (!isAdmin) throw new Error('Admin authorization required.');
      try {
        await deleteDoc(doc(db, 'announcements', announcementId));
        showToast('Announcement removed.', 'info');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `announcements/${announcementId}`);
      }
    },
    [isAdmin, showToast],
  );

  const declareTournamentResult = useCallback(
    async (payload: {
      tournament: Tournament;
      firstPlace: WinnerPlacement;
      secondPlace: WinnerPlacement;
      thirdPlace: WinnerPlacement;
      killRewards?: KillRewardEntry[];
    }) => {
      if (!user || !isAdmin) throw new Error('Admin authorization required.');
      const resultId = `res_${payload.tournament.id}`;
      const resRef = doc(db, 'results', resultId);
      const tourneyRef = doc(db, 'tournaments', payload.tournament.id);

      const sanitizePlacement = (p: WinnerPlacement): WinnerPlacement => ({
        ign: clampStr(p.ign, 40),
        ffUid: p.ffUid.trim(),
        teamName: clampStr(p.teamName, 50),
        prizeAmount: Math.max(0, Number(p.prizeAmount) || 0),
        kills: Math.max(0, Math.trunc(Number(p.kills) || 0)),
        perKillEarnings: Math.max(0, Number(p.perKillEarnings) || 0),
        payoutStatus: p.payoutStatus === 'Paid' ? 'Paid' : 'Pending',
        userId: p.userId.trim(),
      });

      const p1 = sanitizePlacement(payload.firstPlace);
      const p2 = sanitizePlacement(payload.secondPlace);
      const p3 = sanitizePlacement(payload.thirdPlace);

      const podiumUserIds = new Set(
        [p1.userId, p2.userId, p3.userId].filter((id) => id.length > 0),
      );

      const cleanKillRewards: KillRewardEntry[] = [];
      const seenKillRewardUids = new Set<string>();
      for (const entry of payload.killRewards || []) {
        const uid = (entry.userId || '').trim();
        if (!uid || podiumUserIds.has(uid) || seenKillRewardUids.has(uid)) continue;
        seenKillRewardUids.add(uid);
        const kills = Math.max(0, Math.trunc(Number(entry.kills) || 0));
        const perKillEarnings = Math.max(0, Number(entry.perKillEarnings) || 0);
        if (kills === 0 && perKillEarnings === 0) continue;
        cleanKillRewards.push({
          userId: uid,
          ign: clampStr(entry.ign || 'Player', 40) || 'Player',
          ffUid: (entry.ffUid || '').trim(),
          kills,
          perKillEarnings,
        });
      }

      const creditMap = new Map<
        string,
        { placementPrize: number; perKillEarnings: number; isFirst: boolean; total: number }
      >();

      const addCredit = (
        uid: string,
        placementPrize: number,
        perKillEarnings: number,
        isFirst: boolean,
      ) => {
        if (!uid) return;
        const prev = creditMap.get(uid) || {
          placementPrize: 0,
          perKillEarnings: 0,
          isFirst: false,
          total: 0,
        };
        const nextPlacement = prev.placementPrize + placementPrize;
        const nextKill = prev.perKillEarnings + perKillEarnings;
        creditMap.set(uid, {
          placementPrize: nextPlacement,
          perKillEarnings: nextKill,
          isFirst: prev.isFirst || isFirst,
          total: nextPlacement + nextKill,
        });
      };

      addCredit(p1.userId, p1.prizeAmount, p1.perKillEarnings || 0, true);
      addCredit(p2.userId, p2.prizeAmount, p2.perKillEarnings || 0, false);
      addCredit(p3.userId, p3.prizeAmount, p3.perKillEarnings || 0, false);
      for (const kr of cleanKillRewards) {
        addCredit(kr.userId, 0, kr.perKillEarnings, false);
      }

      try {
        let creditedPlayers = 0;
        let totalCreditedAmount = 0;

        await runTransaction(db, async (tx) => {
          const resSnap = await tx.get(resRef);
          const uids = Array.from(creditMap.keys());
          const userReads = await Promise.all(
            uids.map(async (uid) => {
              const userRef = doc(db, 'users', uid);
              const walletRef = doc(db, 'wallets', uid);
              const txId = `prize_${payload.tournament.id}_${uid}`;
              const txRef = doc(db, 'users', uid, 'walletTransactions', txId);
              const [userSnap, walletSnap, txSnap] = await Promise.all([
                tx.get(userRef),
                tx.get(walletRef),
                tx.get(txRef),
              ]);
              return { uid, userRef, userSnap, walletRef, walletSnap, txId, txRef, txSnap };
            }),
          );

          const paidUserIds = new Set<string>();
          for (const rec of userReads) {
            const credit = creditMap.get(rec.uid);
            if (!credit || !rec.userSnap.exists()) continue;

            if (rec.txSnap.exists()) {
              paidUserIds.add(rec.uid);
              continue;
            }

            if (credit.total > 0) {
              const uData = rec.userSnap.data() as UserProfile;
              const wData = rec.walletSnap.exists() ? (rec.walletSnap.data() as WalletAccount) : null;
              const currentBal = wData ? wData.balance : typeof uData.walletBalance === 'number' ? uData.walletBalance : 0;
              const nextBal = currentBal + credit.total;

              tx.update(rec.userRef, {
                walletBalance: nextBal,
                totalWins: (uData.totalWins || 0) + (credit.isFirst ? 1 : 0),
                totalEarnings: (uData.totalEarnings || 0) + credit.total,
                updatedAt: serverTimestamp(),
              });

              if (wData) {
                tx.update(rec.walletRef, {
                  balance: nextBal,
                  totalCreditsReceived: (wData.totalCreditsReceived || 0) + credit.total,
                  lastTxId: rec.txId,
                  lastTxAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                });
              }

              const breakdown =
                credit.placementPrize > 0 && credit.perKillEarnings > 0
                  ? `Rank ${credit.placementPrize} + Kills ${credit.perKillEarnings} DNex Coins`
                  : credit.perKillEarnings > 0
                    ? `Kill Bonus ${credit.perKillEarnings} DNex Coins`
                    : `Rank Reward ${credit.placementPrize} DNex Coins`;

              tx.set(rec.txRef, {
                id: rec.txId,
                userId: rec.uid,
                type: 'MatchReward',
                amount: credit.total,
                balanceAfter: nextBal,
                title: clampStr(`${payload.tournament.title} (${breakdown})`, 120),
                referenceId: payload.tournament.id,
                createdAt: serverTimestamp(),
              });

              tx.set(doc(db, 'transactions', rec.txId), {
                id: rec.txId,
                txGroupId: rec.txId,
                idempotencyKey: rec.txId,
                userId: rec.uid,
                userName: clampStr(uData.ign || uData.displayName, 80) || 'Player',
                counterpartyId: payload.tournament.id,
                counterpartyName: clampStr(payload.tournament.title, 80),
                type: 'MatchReward',
                direction: 'credit',
                amount: credit.total,
                balanceBefore: currentBal,
                balanceAfter: nextBal,
                status: 'Completed',
                description: clampStr(`${payload.tournament.title} (${breakdown})`, 200),
                sessionId: '',
                referenceId: payload.tournament.id,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });

              paidUserIds.add(rec.uid);
              creditedPlayers += 1;
              totalCreditedAmount += credit.total;
            } else if (credit.isFirst) {
              const uData = rec.userSnap.data() as UserProfile;
              tx.update(rec.userRef, {
                totalWins: (uData.totalWins || 0) + 1,
                updatedAt: serverTimestamp(),
              });
            }
          }

          const withAutoStatus = (p: WinnerPlacement): WinnerPlacement => ({
            ...p,
            payoutStatus:
              p.userId && paidUserIds.has(p.userId) && p.prizeAmount + (p.perKillEarnings || 0) > 0
                ? 'Paid'
                : p.payoutStatus,
          });

          const existingResData = resSnap.exists() ? resSnap.data() : null;

          tx.set(resRef, {
            id: resultId,
            tournamentId: payload.tournament.id,
            tournamentName: clampStr(payload.tournament.title, 100),
            mode: payload.tournament.mode as TournamentMode,
            matchDate: payload.tournament.matchDate,
            totalPrizePool: payload.tournament.prizePool,
            firstPlace: withAutoStatus(p1),
            secondPlace: withAutoStatus(p2),
            thirdPlace: withAutoStatus(p3),
            killRewards: cleanKillRewards,
            declaredBy: existingResData?.declaredBy || user.uid,
            createdAt: existingResData?.createdAt || serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          tx.update(tourneyRef, {
            status: 'Completed',
            updatedAt: serverTimestamp(),
          });
        });

        showToast(
          creditedPlayers > 0
            ? `Match completed! ${totalCreditedAmount.toLocaleString()} DNex Coins credited to ${creditedPlayers} player wallet${creditedPlayers > 1 ? 's' : ''}.`
            : 'Official winners declared and tournament completed.',
          'success',
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `results/${resultId}`);
      }
    },
    [user, isAdmin, showToast],
  );

  const updateWinnerPayoutStatus = useCallback(
    async (
      resultId: string,
      placementKey: 'firstPlace' | 'secondPlace' | 'thirdPlace',
      payoutStatus: PayoutStatus,
    ) => {
      if (!isAdmin) throw new Error('Admin authorization required.');
      const existing = results.find((r) => r.id === resultId);
      if (!existing) return;
      try {
        await updateDoc(doc(db, 'results', resultId), {
          [placementKey]: {
            ...existing[placementKey],
            payoutStatus,
          },
          updatedAt: serverTimestamp(),
        });
        showToast(`Payout marked as ${payoutStatus}.`, 'success');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `results/${resultId}`);
      }
    },
    [isAdmin, results, showToast],
  );

  const toggleUserBan = useCallback(
    async (targetUid: string, nextBan: boolean) => {
      if (!isAdmin) throw new Error('Admin authorization required.');
      try {
        const [userSnap, dirSnap, rankSnap] = await Promise.all([
          getDoc(doc(db, 'users', targetUid)),
          getDoc(doc(db, 'player_directory', targetUid)),
          getDoc(doc(db, 'rank_profiles', targetUid)),
        ]);
        const batch = writeBatch(db);
        if (userSnap.exists()) {
          batch.update(doc(db, 'users', targetUid), {
            isBanned: nextBan,
            updatedAt: serverTimestamp(),
          });
        }
        if (dirSnap.exists()) {
          batch.update(doc(db, 'player_directory', targetUid), {
            isBanned: nextBan,
            updatedAt: serverTimestamp(),
          });
        }
        if (rankSnap.exists()) {
          batch.update(doc(db, 'rank_profiles', targetUid), {
            isBanned: nextBan,
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
        showToast(nextBan ? 'Player suspended.' : 'Player reinstated.', 'info');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${targetUid}`);
      }
    },
    [isAdmin, showToast],
  );

  const setUserAdminAccess = useCallback(
    async (targetUid: string, grant: boolean, targetEmail?: string) => {
      if (!user || !isAdmin) throw new Error('Admin authorization required.');
      const adminRef = doc(db, 'admins', targetUid);
      try {
        if (grant) {
          let emailStr = clampStr(targetEmail || '', 160);
          if (emailStr.length < 3) {
            try {
              const contactSnap = await getDoc(doc(db, 'users', targetUid, 'private', 'contact'));
              const fetched = contactSnap.exists() ? (contactSnap.data()?.email as string | undefined) : undefined;
              if (fetched && fetched.trim().length >= 3) {
                emailStr = clampStr(fetched, 160);
              }
            } catch {
              // Ignore
            }
          }
          if (emailStr.length < 3) {
            emailStr = `${clampStr(targetUid, 40)}@admin.deenex`;
          }
          await setDoc(adminRef, {
            uid: targetUid,
            email: emailStr,
            grantedBy: user.uid,
            createdAt: serverTimestamp(),
          });
          showToast('Admin Panel access granted.', 'success');
        } else {
          if (targetUid === user.uid) {
            throw new Error('You cannot remove your own admin access.');
          }
          await deleteDoc(adminRef);
          showToast('Admin Panel access revoked.', 'info');
        }
      } catch (err) {
        handleFirestoreError(err, grant ? OperationType.WRITE : OperationType.DELETE, `admins/${targetUid}`);
      }
    },
    [user, isAdmin, showToast],
  );

  // =========================================================================
  // COMPETITIVE RANK SYSTEM DERIVED STATE & ACTIONS
  // =========================================================================

  const rankProfiles = useMemo(
    () => computeStandingsWithLegendCap(rawRankProfiles, rankConfig),
    [rawRankProfiles, rankConfig],
  );

  const myRankProfile = useMemo(() => {
    if (!user) return null;
    return rankProfiles.find((p) => p.uid === user.uid) || null;
  }, [rankProfiles, user]);

  const activeSeason = useMemo<SeasonRecord | null>(() => {
    const live = seasons.find((s) => s.status === 'Active');
    if (live) return live;
    if (seasons.length > 0) return seasons[0];
    return {
      id: 'season_1',
      name: 'Season 1: Genesis Arena',
      seasonNumber: 1,
      status: 'Active',
      startDate: '2026-11-01',
      endDate: '2027-01-31',
      badgeId: 'badge_season_1',
      badgeLabel: 'S1 Genesis Competitor',
      softResetCompleted: false,
      createdBy: 'system',
    };
  }, [seasons]);

  // Seed default rank_config and Season 1 when admin visits if missing
  useEffect(() => {
    if (!authReady || !user || !isAdmin) return;
    const seedRankInfrastructure = async () => {
      try {
        const cfgRef = doc(db, 'rank_config', 'default');
        const cfgSnap = await getDoc(cfgRef);
        if (!cfgSnap.exists()) {
          await setDoc(cfgRef, {
            ...DEFAULT_RANK_CONFIG,
            updatedBy: user.uid,
            updatedAt: serverTimestamp(),
          });
        }
        const s1Ref = doc(db, 'seasons', 'season_1');
        const s1Snap = await getDoc(s1Ref);
        if (!s1Snap.exists()) {
          await setDoc(s1Ref, {
            id: 'season_1',
            name: 'Season 1: Genesis Arena',
            seasonNumber: 1,
            status: 'Active',
            startDate: '2026-11-01',
            endDate: '2027-01-31',
            badgeId: 'badge_season_1',
            badgeLabel: 'S1 Genesis Competitor',
            softResetCompleted: false,
            createdBy: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch {
        // Non-fatal
      }
    };
    void seedRankInfrastructure();
  }, [authReady, user, isAdmin]);

  // Detect live Rank-Up promotion for current user to display smooth rank-up animation
  useEffect(() => {
    if (!user || !myRankProfile) return;
    const storageKey = `deenex_last_seen_rank_${user.uid}`;
    try {
      const raw = localStorage.getItem(storageKey);
      if (!raw) {
        localStorage.setItem(
          storageKey,
          JSON.stringify({
            tier: myRankProfile.tier,
            division: myRankProfile.division,
            dr: myRankProfile.dr,
          }),
        );
        return;
      }
      const prev = JSON.parse(raw) as { tier: RankTier; division: RankDivision; dr: number };
      const diff = compareRanks(
        { tier: myRankProfile.tier, division: myRankProfile.division, dr: myRankProfile.dr },
        { tier: prev.tier, division: prev.division, dr: myRankProfile.dr }, // Compare tier/div promotion
      );
      if (
        compareRanks(
          { tier: myRankProfile.tier, division: myRankProfile.division },
          { tier: prev.tier, division: prev.division },
        ) > 0 &&
        myRankProfile.dr > prev.dr
      ) {
        const prevUnlocked = getUnlockedCosmeticsForTier(prev.tier);
        const nowUnlocked = getUnlockedCosmeticsForTier(myRankProfile.tier);
        const newlyIds = [
          ...nowUnlocked.unlockedFrames.filter((id) => !prevUnlocked.unlockedFrames.includes(id)),
          ...nowUnlocked.unlockedNameplates.filter((id) => !prevUnlocked.unlockedNameplates.includes(id)),
          ...nowUnlocked.unlockedBadges.filter((id) => !prevUnlocked.unlockedBadges.includes(id)),
        ];
        const names = newlyIds
          .map((id) => COSMETIC_CATALOG.find((c) => c.id === id)?.name || id)
          .slice(0, 4);

        setActiveRankUpModal({
          previousTier: prev.tier,
          previousDivision: prev.division,
          newTier: myRankProfile.tier,
          newDivision: myRankProfile.division,
          newDr: myRankProfile.dr,
          drDelta: Math.max(0, myRankProfile.dr - prev.dr),
          reason: `Verified Tournament Promotion (${diff > 0 ? 'Rank Up' : 'Division Up'})`,
          newlyUnlockedCosmetics: names,
        });
      }
      localStorage.setItem(
        storageKey,
        JSON.stringify({
          tier: myRankProfile.tier,
          division: myRankProfile.division,
          dr: myRankProfile.dr,
        }),
      );
    } catch {
      // Ignore storage error
    }
  }, [user, myRankProfile]);

  const dismissRankUpModal = useCallback(() => {
    setActiveRankUpModal(null);
  }, []);

  const equipRankCosmetic = useCallback(
    async (kind: 'frame' | 'nameplate' | 'badge', itemId: string) => {
      if (!user || !myRankProfile) throw new Error('Sign in required.');
      const field =
        kind === 'frame'
          ? 'equippedFrame'
          : kind === 'nameplate'
            ? 'equippedNameplate'
            : 'equippedBadge';
      const unlockedList =
        kind === 'frame'
          ? myRankProfile.unlockedFrames
          : kind === 'nameplate'
            ? myRankProfile.unlockedNameplates
            : myRankProfile.unlockedBadges;

      if (!unlockedList.includes(itemId)) {
        throw new Error('Cosmetic not yet unlocked for your rank.');
      }

      try {
        await updateDoc(doc(db, 'rank_profiles', user.uid), {
          [field]: itemId,
          updatedAt: serverTimestamp(),
        });
        showToast('Cosmetic loadout updated.', 'success');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `rank_profiles/${user.uid}`);
      }
    },
    [user, myRankProfile, showToast],
  );

  const saveRankConfig = useCallback(
    async (updates: Partial<RankConfig>) => {
      if (!user || !isAdmin) throw new Error('Admin authorization required.');
      const next: RankConfig = {
        ...rankConfig,
        ...updates,
        id: 'default',
        updatedBy: user.uid,
      };
      try {
        const batch = writeBatch(db);
        batch.set(doc(db, 'rank_config', 'default'), {
          ...next,
          updatedAt: serverTimestamp(),
        });
        const logId = generateTxGroupId('RAUD');
        batch.set(doc(db, 'rank_audit_logs', logId), {
          id: logId,
          adminUid: user.uid,
          adminName: clampStr(userProfile?.ign || userProfile?.displayName || 'Admin', 80),
          targetUserId: 'system_config',
          targetUserName: 'Rank Rules Config',
          action: 'ConfigUpdate',
          reason: clampStr(
            `Updated DR formula: 1st +${next.firstPlaceDelta}, Win +${next.matchWinBonus}, Loss ${next.verifiedLossDelta}, MVP +${next.mvpBonus}`,
            240,
          ),
          drBefore: 0,
          drAfter: 0,
          tierBefore: 'IRON',
          tierAfter: 'IRON',
          referenceId: 'default',
          createdAt: serverTimestamp(),
        });
        await batch.commit();
        showToast('Rank DR rules configuration saved.', 'success');
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'rank_config/default');
      }
    },
    [user, isAdmin, rankConfig, userProfile, showToast],
  );

  const processVerifiedTournamentRating = useCallback(
    async (payload: {
      tournament: Tournament;
      participants: Array<{
        userId: string;
        ign: string;
        ffUid: string;
        placement: number;
        wonMatch: boolean;
        lostMatch: boolean;
        kills: number;
        isMvp: boolean;
        customDelta?: number;
      }>;
      mvpUserId?: string;
      mvpIgn?: string;
    }) => {
      if (!user || !isAdmin) throw new Error('Admin authorization required.');
      const seasonId = activeSeason?.id || 'season_1';
      const nowMs = Date.now();
      const weekKey = getWeekKey(nowMs);
      const monthKey = getMonthKey(nowMs);
      const verifRef = doc(db, 'match_verifications', payload.tournament.id);
      const adminDisplay = clampStr(userProfile?.ign || userProfile?.displayName || 'Admin', 80) || 'Admin';

      try {
        let processedCount = 0;
        const verifiedParticipantDeltas: Array<{
          userId: string;
          drBefore: number;
          drAfter: number;
          tierBefore: RankTier;
          divisionBefore: RankDivision;
          tierAfter: RankTier;
          divisionAfter: RankDivision;
          userName: string;
        }> = [];
        let verifiedMatchDoc: MatchResultVerification | null = null;

        await runTransaction(db, async (tx) => {
          const verifSnap = await tx.get(verifRef);
          const currentVerif = verifSnap.exists() ? (verifSnap.data() as MatchResultVerification) : null;
          const gate = canModifyCompetitiveRating({
            actorIsAdmin: isAdmin,
            verificationStatus: currentVerif?.status,
          });
          if (!gate.ok) {
            throw new Error(gate.reason || 'Match verification blocked.');
          }
          if (currentVerif?.status === 'Verified') {
            throw new Error('Duplicate rating processing blocked: this tournament is already verified.');
          }

          const uniqueParticipants = payload.participants.filter(
            (p, idx, arr) => p.userId && arr.findIndex((x) => x.userId === p.userId) === idx,
          );
          if (uniqueParticipants.length === 0) {
            throw new Error('At least one linked player account is required.');
          }

          const snapshots = await Promise.all(
            uniqueParticipants.map(async (p) => {
              const ledgerId = `rt_${payload.tournament.id}_${seasonId}_${p.userId}`.slice(0, 128);
              const ledgerRef = doc(db, 'rating_history', ledgerId);
              const rankRef = doc(db, 'rank_profiles', p.userId);
              const userRef = doc(db, 'users', p.userId);
              const [ledgerSnap, rankSnap, userSnap] = await Promise.all([
                tx.get(ledgerRef),
                tx.get(rankRef),
                tx.get(userRef),
              ]);
              return { p, ledgerId, ledgerRef, rankRef, ledgerSnap, rankSnap, userSnap };
            }),
          );

          const computedParticipants: MatchParticipantRatingPayload[] = [];
          const otherEligiblePool = rankProfiles.filter(
            (rp) =>
              !uniqueParticipants.some((u) => u.userId === rp.uid) &&
              isEligibleForDeeNexLegend(rp, rankConfig, nowMs),
          ).length;

          for (const rec of snapshots) {
            if (rec.ledgerSnap.exists()) {
              continue; // Strict idempotency skip
            }
            const uData = rec.userSnap.exists() ? (rec.userSnap.data() as UserProfile) : null;
            const existingRank: RankProfile = rec.rankSnap.exists()
              ? (rec.rankSnap.data() as RankProfile)
              : buildInitialRankProfile({
                  uid: rec.p.userId,
                  displayName: clampStr(uData?.displayName || rec.p.ign || 'Player', 80),
                  ign: clampStr(uData?.ign || rec.p.ign || '', 40),
                  username: clampStr(uData?.username || rec.p.ign || 'player', 40),
                  photoURL: clampStr(uData?.photoURL || ASSETS.defaultAvatar, 500),
                  seasonId,
                  nowMs,
                });

            const delta =
              typeof rec.p.customDelta === 'number' && Number.isFinite(rec.p.customDelta)
                ? Math.trunc(rec.p.customDelta)
                : calculateParticipantDrDelta(
                    {
                      placement: rec.p.placement,
                      wonMatch: rec.p.wonMatch,
                      lostMatch: rec.p.lostMatch,
                      kills: rec.p.kills,
                      isMvp: rec.p.isMvp || rec.p.userId === payload.mvpUserId,
                    },
                    rankConfig,
                  );

            const isMvpFlag = Boolean(rec.p.isMvp || rec.p.userId === payload.mvpUserId);
            const drBefore = existingRank.dr || 0;
            const drAfter = Math.max(0, drBefore + delta);
            const nextVerifiedCount = (existingRank.verifiedTournaments || 0) + 1;
            const nextWinsCount =
              (existingRank.verifiedWins || 0) + (rec.p.placement === 1 || rec.p.wonMatch ? 1 : 0);
            const nextMvpCount = (existingRank.verifiedMvps || 0) + (isMvpFlag ? 1 : 0);

            const candidateEligible = isEligibleForDeeNexLegend(
              {
                dr: drAfter,
                verifiedTournaments: nextVerifiedCount,
                isBanned: existingRank.isBanned,
                lastMatchVerifiedAtMs: nowMs,
                legendExceptionGranted: existingRank.legendExceptionGranted,
              },
              rankConfig,
              nowMs,
            );
            const qualifiesTop100 =
              candidateEligible && otherEligiblePool < rankConfig.legendMaxSlots;
            const resolved = resolveRankFromDr(drAfter, {
              qualifyForLegend: qualifiesTop100,
              legendMinDr: rankConfig.legendMinDr,
            });

            const highestBetter =
              compareRanks(
                { tier: resolved.tier, division: resolved.division, dr: drAfter },
                {
                  tier: existingRank.highestTier,
                  division: existingRank.highestDivision,
                  dr: existingRank.highestDr,
                },
              ) > 0;
            const nextHighestTier = highestBetter ? resolved.tier : existingRank.highestTier;
            const nextHighestDiv = highestBetter ? resolved.division : existingRank.highestDivision;
            const nextHighestDr = Math.max(existingRank.highestDr || 0, drAfter);
            const cosmetics = getUnlockedCosmeticsForTier(nextHighestTier, {
              frames: existingRank.unlockedFrames,
              nameplates: existingRank.unlockedNameplates,
              badges: existingRank.unlockedBadges,
            });

            const nextWeekly =
              existingRank.weeklyKey === weekKey
                ? (existingRank.weeklyDrDelta || 0) + delta
                : delta;
            const nextMonthly =
              existingRank.monthlyKey === monthKey
                ? (existingRank.monthlyDrDelta || 0) + delta
                : delta;

            tx.set(rec.rankRef, {
              ...existingRank,
              uid: rec.p.userId,
              displayName: clampStr(uData?.displayName || existingRank.displayName || rec.p.ign, 80) || 'Player',
              ign: clampStr(uData?.ign || rec.p.ign || existingRank.ign, 40),
              username: clampStr(uData?.username || existingRank.username || 'player', 40) || 'player',
              photoURL: clampStr(uData?.photoURL || existingRank.photoURL || ASSETS.defaultAvatar, 500),
              dr: drAfter,
              tier: resolved.tier,
              division: resolved.division,
              highestDr: nextHighestDr,
              highestTier: nextHighestTier,
              highestDivision: nextHighestDiv,
              seasonId,
              weeklyDrDelta: nextWeekly,
              weeklyKey: weekKey,
              monthlyDrDelta: nextMonthly,
              monthlyKey: monthKey,
              seasonDr: Math.max(0, (existingRank.seasonDr || 0) + delta),
              verifiedTournaments: nextVerifiedCount,
              verifiedWins: nextWinsCount,
              verifiedMvps: nextMvpCount,
              lifetimeTournaments: (existingRank.lifetimeTournaments || 0) + 1,
              lifetimeWins:
                (existingRank.lifetimeWins || 0) + (rec.p.placement === 1 || rec.p.wonMatch ? 1 : 0),
              lifetimeMvps: (existingRank.lifetimeMvps || 0) + (isMvpFlag ? 1 : 0),
              isLegendEligible: candidateEligible,
              legendRankPosition: qualifiesTop100 ? existingRank.legendRankPosition || 1 : 0,
              unlockedFrames: cosmetics.unlockedFrames,
              unlockedNameplates: cosmetics.unlockedNameplates,
              unlockedBadges: cosmetics.unlockedBadges,
              lastMatchVerifiedAtMs: nowMs,
              createdAt: rec.rankSnap.exists() ? existingRank.createdAt || serverTimestamp() : serverTimestamp(),
              updatedAt: serverTimestamp(),
            });

            tx.set(rec.ledgerRef, {
              id: rec.ledgerId,
              idempotencyKey: rec.ledgerId,
              userId: rec.p.userId,
              userName: clampStr(rec.p.ign || existingRank.displayName || 'Player', 80) || 'Player',
              tournamentId: payload.tournament.id,
              tournamentTitle: clampStr(payload.tournament.title, 120),
              seasonId,
              eventType: isMvpFlag
                ? 'MvpBonus'
                : rec.p.placement > 0
                  ? 'TournamentPlacement'
                  : rec.p.lostMatch
                    ? 'VerifiedLoss'
                    : 'MatchWin',
              drBefore,
              drDelta: delta,
              drAfter,
              tierBefore: existingRank.tier,
              divisionBefore: existingRank.division,
              tierAfter: resolved.tier,
              divisionAfter: resolved.division,
              placementRank: Math.max(0, Math.trunc(rec.p.placement || 0)),
              isMvp: isMvpFlag,
              kills: Math.max(0, Math.trunc(rec.p.kills || 0)),
              verifiedBy: user.uid,
              note: clampStr(
                `${payload.tournament.title} · ${rec.p.placement > 0 ? `#${rec.p.placement}` : rec.p.wonMatch ? 'Win' : rec.p.lostMatch ? 'Loss' : 'Verified'}${isMvpFlag ? ' · MVP' : ''}`,
                200,
              ),
              createdAt: serverTimestamp(),
            });

            const rankMoved =
              resolved.tier !== existingRank.tier || resolved.division !== existingRank.division;
            if (rankMoved) {
              const rhId = `rh_${payload.tournament.id}_${rec.p.userId}`.slice(0, 128);
              tx.set(doc(db, 'rank_history', rhId), {
                id: rhId,
                userId: rec.p.userId,
                seasonId,
                previousTier: existingRank.tier,
                previousDivision: existingRank.division,
                newTier: resolved.tier,
                newDivision: resolved.division,
                drAtTransition: drAfter,
                reason: clampStr(`${payload.tournament.title} verified match result`, 160),
                referenceId: payload.tournament.id,
                createdAt: serverTimestamp(),
              });
            }

            const notifId = `rntf_${payload.tournament.id}_${rec.p.userId}`.slice(0, 128);
            const promoted =
              compareRanks(
                { tier: resolved.tier, division: resolved.division },
                { tier: existingRank.tier, division: existingRank.division },
              ) > 0;
            tx.set(doc(db, 'users', rec.p.userId, 'notifications', notifId), {
              id: notifId,
              userId: rec.p.userId,
              category: promoted ? 'rank_up' : 'rank_update',
              title: promoted
                ? `Rank Up: ${formatRankName(resolved.tier, resolved.division)}`
                : `DR ${delta >= 0 ? `+${delta}` : delta} Verified`,
              message: `${payload.tournament.title} verified (${delta >= 0 ? `+${delta}` : delta} DR -> ${drAfter} DR · ${formatRankName(resolved.tier, resolved.division)}).`,
              referenceId: payload.tournament.id,
              read: false,
              createdAt: serverTimestamp(),
            });

            computedParticipants.push({
              userId: rec.p.userId,
              ign: clampStr(rec.p.ign || existingRank.ign || existingRank.displayName, 40) || 'Player',
              ffUid: (rec.p.ffUid || '').trim(),
              placement: Math.max(0, Math.trunc(rec.p.placement || 0)),
              wonMatch: Boolean(rec.p.wonMatch),
              lostMatch: Boolean(rec.p.lostMatch),
              kills: Math.max(0, Math.trunc(rec.p.kills || 0)),
              isMvp: isMvpFlag,
              drDelta: delta,
            });
            verifiedParticipantDeltas.push({
              userId: rec.p.userId,
              drBefore,
              drAfter,
              tierBefore: existingRank.tier,
              divisionBefore: existingRank.division,
              tierAfter: resolved.tier,
              divisionAfter: resolved.division,
              userName: clampStr(rec.p.ign || existingRank.ign || existingRank.displayName, 80) || 'Player',
            });
            processedCount += 1;
          }

          if (processedCount === 0) {
            throw new Error('Duplicate processing blocked: all participants already received verified DR for this tournament.');
          }

          verifiedMatchDoc = {
            id: payload.tournament.id,
            tournamentId: payload.tournament.id,
            tournamentTitle: clampStr(payload.tournament.title, 120),
            seasonId,
            status: 'Verified',
            mvpUserId: clampStr(payload.mvpUserId || '', 128),
            mvpIgn: clampStr(payload.mvpIgn || '', 60),
            disputeReason: '',
            participants: computedParticipants,
            processedBy: user.uid,
            processedAtMs: nowMs,
          };

          tx.set(verifRef, {
            ...verifiedMatchDoc,
            createdAt: currentVerif?.createdAt || serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          const auditId = generateTxGroupId('RAUD');
          tx.set(doc(db, 'rank_audit_logs', auditId), {
            id: auditId,
            adminUid: user.uid,
            adminName: adminDisplay,
            targetUserId: payload.tournament.id,
            targetUserName: clampStr(payload.tournament.title, 80),
            action: 'DisputeResolution',
            reason: clampStr(
              `Verified DR awarded to ${processedCount} participants${payload.mvpIgn ? ` · MVP ${payload.mvpIgn}` : ''}`,
              240,
            ),
            drBefore: 0,
            drAfter: processedCount,
            tierBefore: 'IRON',
            tierAfter: 'IRON',
            referenceId: payload.tournament.id,
            createdAt: serverTimestamp(),
          });
        });

        // Synchronize verified Head-to-Head Rival Records & Rival Overtake / Rank-Up notifications
        if (verifiedMatchDoc && verifiedParticipantDeltas.length > 0) {
          const deltaMap = new Map(verifiedParticipantDeltas.map((d) => [d.userId, d]));
          const activeList = allActiveRivalries.length > 0 ? allActiveRivalries : allAdminRivalries;

          for (const rivalry of activeList) {
            if (rivalry.status !== 'Active') continue;
            const partA = deltaMap.get(rivalry.userA);
            const partB = deltaMap.get(rivalry.userB);

            // 1. Head-to-Head verified tournament outcome if both rivals participated
            if (partA && partB) {
              try {
                const h2h = evaluateHeadToHeadFromMatch({
                  verification: verifiedMatchDoc,
                  userA: rivalry.userA,
                  userB: rivalry.userB,
                  userAName: rivalry.userAName,
                  userBName: rivalry.userBName,
                });
                if (h2h) {
                  const recRef = doc(db, 'rival_match_records', h2h.id);
                  const rivalryRef = doc(db, 'rivalries', rivalry.id);
                  let recordedNew = false;
                  await runTransaction(db, async (tx) => {
                    const [recSnap, rivSnap] = await Promise.all([tx.get(recRef), tx.get(rivalryRef)]);
                    if (recSnap.exists() || !rivSnap.exists()) return;
                    const curr = rivSnap.data() as RivalRelationship;
                    tx.set(recRef, {
                      ...h2h,
                      createdAt: serverTimestamp(),
                    });
                    tx.update(rivalryRef, {
                      winsA: curr.winsA + (h2h.outcome === 'A_WIN' ? 1 : 0),
                      winsB: curr.winsB + (h2h.outcome === 'B_WIN' ? 1 : 0),
                      draws: curr.draws + (h2h.outcome === 'DRAW' ? 1 : 0),
                      totalMatches: curr.totalMatches + 1,
                      lastMatchAtMs: h2h.processedAtMs,
                      updatedAt: serverTimestamp(),
                    });
                    recordedNew = true;
                  });
                  if (recordedNew) {
                    const summaryMsg =
                      h2h.outcome === 'DRAW'
                        ? `${payload.tournament.title}: Head-to-Head match between ${h2h.userAName} and ${h2h.userBName} ended in a verified Draw.`
                        : `${payload.tournament.title}: ${h2h.winnerUid === rivalry.userA ? h2h.userAName : h2h.userBName} won the verified Head-to-Head clash!`;
                    await Promise.all([
                      pushUserNotification({
                        targetUserId: rivalry.userA,
                        category: 'rival_h2h_result',
                        title: 'Verified Rival H2H Result',
                        message: summaryMsg,
                        referenceId: h2h.id,
                      }),
                      pushUserNotification({
                        targetUserId: rivalry.userB,
                        category: 'rival_h2h_result',
                        title: 'Verified Rival H2H Result',
                        message: summaryMsg,
                        referenceId: h2h.id,
                      }),
                    ]);
                  }
                }
              } catch {
                // Non-fatal H2H sync error
              }
            }

            // 2. Rival Rank-Up & DR Overtake notifications
            const checkSide = async (actorUid: string, rivalUid: string) => {
              const actorDelta = deltaMap.get(actorUid);
              if (!actorDelta) return;
              const rivalDelta = deltaMap.get(rivalUid);
              const rivalCurrentRp = rankProfiles.find((rp) => rp.uid === rivalUid);
              const rivalFinalDr = rivalDelta ? rivalDelta.drAfter : (rivalCurrentRp?.dr ?? null);

              if (
                compareRanks(
                  { tier: actorDelta.tierAfter, division: actorDelta.divisionAfter },
                  { tier: actorDelta.tierBefore, division: actorDelta.divisionBefore },
                ) > 0
              ) {
                await pushUserNotification({
                  targetUserId: rivalUid,
                  category: 'rival_rank_up',
                  title: `Rival Promoted: ${actorDelta.userName}`,
                  message: `Your rival ${actorDelta.userName} climbed to ${formatRankName(actorDelta.tierAfter, actorDelta.divisionAfter)} (${actorDelta.drAfter.toLocaleString()} DR)!`,
                  referenceId: rivalry.id,
                });
              }

              if (
                rivalFinalDr !== null &&
                actorDelta.drBefore <= rivalFinalDr &&
                actorDelta.drAfter > rivalFinalDr
              ) {
                await pushUserNotification({
                  targetUserId: rivalUid,
                  category: 'rival_overtake',
                  title: `Rival DR Overtake: ${actorDelta.userName}`,
                  message: `${actorDelta.userName} overtook your DeeNex Rating (${actorDelta.drAfter.toLocaleString()} DR vs ${rivalFinalDr.toLocaleString()} DR) in ${payload.tournament.title}.`,
                  referenceId: rivalry.id,
                });
              }
            };
            await checkSide(rivalry.userA, rivalry.userB);
            await checkSide(rivalry.userB, rivalry.userA);
          }
        }

        showToast(
          `Verified DeeNex Rating updated for ${processedCount} participant${processedCount > 1 ? 's' : ''}.`,
          'success',
        );
      } catch (err) {
        if (err instanceof Error && (err.message.includes('Duplicate') || err.message.includes('Disputed') || err.message.includes('Invalidated'))) {
          showToast(err.message, 'error');
          throw err;
        }
        handleFirestoreError(err, OperationType.WRITE, `match_verifications/${payload.tournament.id}`);
      }
    },
    [
      user,
      isAdmin,
      activeSeason,
      userProfile,
      rankProfiles,
      rankConfig,
      allActiveRivalries,
      allAdminRivalries,
      pushUserNotification,
      showToast,
    ],
  );

  const updateMatchVerificationStatus = useCallback(
    async (tournamentId: string, status: VerificationStatus, reason: string) => {
      if (!user || !isAdmin) throw new Error('Admin authorization required.');
      const tourney = tournaments.find((t) => t.id === tournamentId);
      const cleanReason = clampStr(reason, 240);
      if ((status === 'Disputed' || status === 'Invalidated') && cleanReason.length < 4) {
        throw new Error('Provide a clear reason (min 4 characters) to dispute or invalidate a match.');
      }

      const verifRef = doc(db, 'match_verifications', tournamentId);
      try {
        const snap = await getDoc(verifRef);
        const existing = snap.exists() ? (snap.data() as MatchResultVerification) : null;
        const batch = writeBatch(db);
        batch.set(verifRef, {
          id: tournamentId,
          tournamentId,
          tournamentTitle: clampStr(existing?.tournamentTitle || tourney?.title || tournamentId, 120),
          seasonId: existing?.seasonId || activeSeason?.id || 'season_1',
          status,
          mvpUserId: existing?.mvpUserId || '',
          mvpIgn: existing?.mvpIgn || '',
          disputeReason: cleanReason,
          participants: existing?.participants || [],
          processedBy: user.uid,
          processedAtMs: Date.now(),
          createdAt: existing?.createdAt || serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        const auditId = generateTxGroupId('RAUD');
        batch.set(doc(db, 'rank_audit_logs', auditId), {
          id: auditId,
          adminUid: user.uid,
          adminName: clampStr(userProfile?.ign || userProfile?.displayName || 'Admin', 80),
          targetUserId: tournamentId,
          targetUserName: clampStr(tourney?.title || tournamentId, 80),
          action: 'DisputeResolution',
          reason: clampStr(`Status set to ${status}: ${cleanReason || 'Reviewed'}`, 240),
          drBefore: 0,
          drAfter: 0,
          tierBefore: 'IRON',
          tierAfter: 'IRON',
          referenceId: tournamentId,
          createdAt: serverTimestamp(),
        });
        await batch.commit();
        showToast(`Match verification status updated to ${status}.`, 'info');
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `match_verifications/${tournamentId}`);
      }
    },
    [user, isAdmin, tournaments, activeSeason, userProfile, showToast],
  );

  const adminAdjustPlayerRating = useCallback(
    async (payload: { targetUid: string; drDelta: number; reason: string }) => {
      if (!user || !isAdmin) throw new Error('Admin authorization required.');
      const delta = Math.trunc(Number(payload.drDelta));
      const cleanReason = clampStr(payload.reason, 240);
      if (!delta || cleanReason.length < 5) {
        throw new Error('Non-zero DR delta and an audit reason (min 5 chars) are required.');
      }
      const seasonId = activeSeason?.id || 'season_1';
      const nowMs = Date.now();
      const weekKey = getWeekKey(nowMs);
      const monthKey = getMonthKey(nowMs);

      try {
        await runTransaction(db, async (tx) => {
          const rankRef = doc(db, 'rank_profiles', payload.targetUid);
          const userRef = doc(db, 'users', payload.targetUid);
          const [rankSnap, userSnap] = await Promise.all([tx.get(rankRef), tx.get(userRef)]);
          const uData = userSnap.exists() ? (userSnap.data() as UserProfile) : null;
          const existing: RankProfile = rankSnap.exists()
            ? (rankSnap.data() as RankProfile)
            : buildInitialRankProfile({
                uid: payload.targetUid,
                displayName: clampStr(uData?.displayName || 'Player', 80),
                ign: clampStr(uData?.ign || '', 40),
                username: clampStr(uData?.username || 'player', 40),
                photoURL: clampStr(uData?.photoURL || ASSETS.defaultAvatar, 500),
                seasonId,
                nowMs,
              });

          const drBefore = existing.dr || 0;
          const drAfter = Math.max(0, drBefore + delta);
          const resolved = resolveRankFromDr(drAfter, {
            qualifyForLegend:
              existing.legendExceptionGranted && drAfter >= rankConfig.legendMinDr,
            legendMinDr: rankConfig.legendMinDr,
          });
          const highestBetter =
            compareRanks(
              { tier: resolved.tier, division: resolved.division, dr: drAfter },
              { tier: existing.highestTier, division: existing.highestDivision, dr: existing.highestDr },
            ) > 0;
          const nextHighestTier = highestBetter ? resolved.tier : existing.highestTier;
          const nextHighestDiv = highestBetter ? resolved.division : existing.highestDivision;
          const nextHighestDr = Math.max(existing.highestDr || 0, drAfter);
          const cosmetics = getUnlockedCosmeticsForTier(nextHighestTier, {
            frames: existing.unlockedFrames,
            nameplates: existing.unlockedNameplates,
            badges: existing.unlockedBadges,
          });

          tx.set(rankRef, {
            ...existing,
            dr: drAfter,
            tier: resolved.tier,
            division: resolved.division,
            highestDr: nextHighestDr,
            highestTier: nextHighestTier,
            highestDivision: nextHighestDiv,
            seasonDr: Math.max(0, (existing.seasonDr || 0) + delta),
            weeklyDrDelta: existing.weeklyKey === weekKey ? (existing.weeklyDrDelta || 0) + delta : delta,
            weeklyKey: weekKey,
            monthlyDrDelta: existing.monthlyKey === monthKey ? (existing.monthlyDrDelta || 0) + delta : delta,
            monthlyKey: monthKey,
            unlockedFrames: cosmetics.unlockedFrames,
            unlockedNameplates: cosmetics.unlockedNameplates,
            unlockedBadges: cosmetics.unlockedBadges,
            createdAt: rankSnap.exists() ? existing.createdAt || serverTimestamp() : serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          const entryId = generateTxGroupId('RADJ');
          tx.set(doc(db, 'rating_history', entryId), {
            id: entryId,
            idempotencyKey: entryId,
            userId: payload.targetUid,
            userName: clampStr(existing.ign || existing.displayName || 'Player', 80),
            tournamentId: 'admin_adjustment',
            tournamentTitle: 'Audited DR Correction',
            seasonId,
            eventType: 'AdminCorrection',
            drBefore,
            drDelta: delta,
            drAfter,
            tierBefore: existing.tier,
            divisionBefore: existing.division,
            tierAfter: resolved.tier,
            divisionAfter: resolved.division,
            placementRank: 0,
            isMvp: false,
            kills: 0,
            verifiedBy: user.uid,
            note: cleanReason,
            createdAt: serverTimestamp(),
          });

          if (resolved.tier !== existing.tier || resolved.division !== existing.division) {
            const rhId = generateTxGroupId('RHIS');
            tx.set(doc(db, 'rank_history', rhId), {
              id: rhId,
              userId: payload.targetUid,
              seasonId,
              previousTier: existing.tier,
              previousDivision: existing.division,
              newTier: resolved.tier,
              newDivision: resolved.division,
              drAtTransition: drAfter,
              reason: clampStr(cleanReason, 160),
              referenceId: entryId,
              createdAt: serverTimestamp(),
            });
          }

          const auditId = generateTxGroupId('RAUD');
          tx.set(doc(db, 'rank_audit_logs', auditId), {
            id: auditId,
            adminUid: user.uid,
            adminName: clampStr(userProfile?.ign || userProfile?.displayName || 'Admin', 80),
            targetUserId: payload.targetUid,
            targetUserName: clampStr(existing.ign || existing.displayName || 'Player', 80),
            action: 'AdminRatingAdjustment',
            reason: cleanReason,
            drBefore,
            drAfter,
            tierBefore: existing.tier,
            tierAfter: resolved.tier,
            referenceId: entryId,
            createdAt: serverTimestamp(),
          });
        });

        showToast('Audited DR adjustment applied.', 'success');
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `rank_profiles/${payload.targetUid}`);
      }
    },
    [user, isAdmin, activeSeason, rankConfig, userProfile, showToast],
  );

  const adminGrantLegendException = useCallback(
    async (payload: { targetUid: string; reason: string }) => {
      if (!user || !isAdmin) throw new Error('Admin authorization required.');
      const target = rankProfiles.find((p) => p.uid === payload.targetUid);
      if (!target) throw new Error('Player rank profile not found.');

      const check = canGrantLegendException({
        actorIsAdmin: isAdmin,
        profile: target,
        auditReason: payload.reason,
        config: rankConfig,
      });
      if (!check.ok) {
        showToast(check.reason || 'Legend eligibility requirements not met.', 'error');
        throw new Error(check.reason);
      }

      const cleanReason = clampStr(payload.reason, 240);
      const cosmetics = getUnlockedCosmeticsForTier('DEENEX_LEGEND', {
        frames: target.unlockedFrames,
        nameplates: target.unlockedNameplates,
        badges: target.unlockedBadges,
      });

      try {
        const batch = writeBatch(db);
        batch.update(doc(db, 'rank_profiles', target.uid), {
          legendExceptionGranted: true,
          isLegendEligible: true,
          tier: 'DEENEX_LEGEND',
          division: '',
          highestTier: 'DEENEX_LEGEND',
          highestDivision: '',
          unlockedFrames: cosmetics.unlockedFrames,
          unlockedNameplates: cosmetics.unlockedNameplates,
          unlockedBadges: cosmetics.unlockedBadges,
          updatedAt: serverTimestamp(),
        });

        const auditId = generateTxGroupId('RLGD');
        batch.set(doc(db, 'rank_audit_logs', auditId), {
          id: auditId,
          adminUid: user.uid,
          adminName: clampStr(userProfile?.ign || userProfile?.displayName || 'Admin', 80),
          targetUserId: target.uid,
          targetUserName: clampStr(target.ign || target.displayName, 80),
          action: 'LegendAuditedException',
          reason: cleanReason,
          drBefore: target.dr,
          drAfter: target.dr,
          tierBefore: target.tier,
          tierAfter: 'DEENEX_LEGEND',
          referenceId: target.uid,
          createdAt: serverTimestamp(),
        });

        const rhId = generateTxGroupId('RHIS');
        batch.set(doc(db, 'rank_history', rhId), {
          id: rhId,
          userId: target.uid,
          seasonId: activeSeason?.id || target.seasonId,
          previousTier: target.tier,
          previousDivision: target.division,
          newTier: 'DEENEX_LEGEND',
          newDivision: '',
          drAtTransition: target.dr,
          reason: clampStr(`Audited Legend Exception: ${cleanReason}`, 160),
          referenceId: auditId,
          createdAt: serverTimestamp(),
        });

        await batch.commit();
        showToast('Audited DeeNex Legend exception recorded.', 'success');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `rank_profiles/${target.uid}`);
      }
    },
    [user, isAdmin, rankProfiles, rankConfig, userProfile, activeSeason, showToast],
  );

  const createOrUpdateSeason = useCallback(
    async (payload: {
      id: string;
      name: string;
      seasonNumber: number;
      status: 'Active' | 'Upcoming' | 'Ended';
      startDate: string;
      endDate: string;
      badgeLabel: string;
    }) => {
      if (!user || !isAdmin) throw new Error('Admin authorization required.');
      const cleanId = payload.id.trim().replace(/[^a-zA-Z0-9_-]/g, '_');
      try {
        const batch = writeBatch(db);
        if (payload.status === 'Active') {
          for (const s of seasons) {
            if (s.id !== cleanId && s.status === 'Active') {
              batch.update(doc(db, 'seasons', s.id), {
                status: 'Ended',
                updatedAt: serverTimestamp(),
              });
            }
          }
        }
        const existing = seasons.find((s) => s.id === cleanId);
        batch.set(doc(db, 'seasons', cleanId), {
          id: cleanId,
          name: clampStr(payload.name, 80),
          seasonNumber: Math.max(1, Math.trunc(payload.seasonNumber)),
          status: payload.status,
          startDate: clampStr(payload.startDate, 40),
          endDate: clampStr(payload.endDate, 40),
          badgeId: `badge_${cleanId}`,
          badgeLabel: clampStr(payload.badgeLabel, 64),
          softResetCompleted: existing?.softResetCompleted || false,
          createdBy: existing?.createdBy || user.uid,
          createdAt: existing?.createdAt || serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
        showToast(`Season "${payload.name}" saved.`, 'success');
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `seasons/${cleanId}`);
      }
    },
    [user, isAdmin, seasons, showToast],
  );

  const closeSeasonAndSoftReset = useCallback(
    async (payload: {
      endingSeasonId: string;
      nextSeasonName: string;
      nextSeasonStartDate: string;
      nextSeasonEndDate: string;
    }) => {
      if (!user || !isAdmin) throw new Error('Admin authorization required.');
      const ending = seasons.find((s) => s.id === payload.endingSeasonId) || activeSeason;
      if (!ending) throw new Error('Ending season not found.');
      const nextNum = (ending.seasonNumber || 1) + 1;
      const nextSeasonId = `season_${nextNum}`;

      try {
        const batch = writeBatch(db);
        const sortedStandings = [...rankProfiles].sort((a, b) => b.dr - a.dr);

        sortedStandings.forEach((profile, idx) => {
          const snapId = `${ending.id}_${profile.uid}`;
          const badgeEarned = `${ending.badgeLabel} · ${formatRankName(profile.tier, profile.division, profile.legendRankPosition)}`;
          batch.set(doc(db, 'season_snapshots', snapId), {
            id: snapId,
            seasonId: ending.id,
            seasonName: clampStr(ending.name, 80),
            userId: profile.uid,
            displayName: clampStr(profile.displayName, 80),
            ign: clampStr(profile.ign, 40),
            finalDr: profile.dr,
            finalTier: profile.tier,
            finalDivision: profile.division,
            finalRankPosition: idx + 1,
            verifiedTournaments: profile.verifiedTournaments,
            verifiedWins: profile.verifiedWins,
            badgeAwarded: clampStr(badgeEarned, 80),
            createdAt: serverTimestamp(),
          });

          const resetProfile = applySeasonSoftResetToProfile(
            profile,
            nextSeasonId,
            badgeEarned,
            rankConfig,
          );
          batch.update(doc(db, 'rank_profiles', profile.uid), {
            dr: resetProfile.dr,
            seasonDr: resetProfile.seasonDr,
            weeklyDrDelta: 0,
            monthlyDrDelta: 0,
            seasonId: nextSeasonId,
            tier: resetProfile.tier,
            division: resetProfile.division,
            legendRankPosition: 0,
            legendExceptionGranted: false,
            isLegendEligible: false,
            verifiedTournaments: 0,
            verifiedWins: 0,
            verifiedMvps: 0,
            seasonalBadges: resetProfile.seasonalBadges,
            updatedAt: serverTimestamp(),
          });

          const rhId = `rh_reset_${ending.id}_${profile.uid}`.slice(0, 128);
          batch.set(doc(db, 'rank_history', rhId), {
            id: rhId,
            userId: profile.uid,
            seasonId: nextSeasonId,
            previousTier: profile.tier,
            previousDivision: profile.division,
            newTier: resetProfile.tier,
            newDivision: resetProfile.division,
            drAtTransition: resetProfile.dr,
            reason: clampStr(`Soft Reset from ${ending.name}`, 160),
            referenceId: ending.id,
            createdAt: serverTimestamp(),
          });
        });

        batch.update(doc(db, 'seasons', ending.id), {
          status: 'Ended',
          softResetCompleted: true,
          updatedAt: serverTimestamp(),
        });

        batch.set(doc(db, 'seasons', nextSeasonId), {
          id: nextSeasonId,
          name: clampStr(payload.nextSeasonName || `Season ${nextNum}`, 80),
          seasonNumber: nextNum,
          status: 'Active',
          startDate: clampStr(payload.nextSeasonStartDate, 40),
          endDate: clampStr(payload.nextSeasonEndDate, 40),
          badgeId: `badge_${nextSeasonId}`,
          badgeLabel: `S${nextNum} Competitor`,
          softResetCompleted: false,
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        const auditId = generateTxGroupId('RSEA');
        batch.set(doc(db, 'rank_audit_logs', auditId), {
          id: auditId,
          adminUid: user.uid,
          adminName: clampStr(userProfile?.ign || userProfile?.displayName || 'Admin', 80),
          targetUserId: ending.id,
          targetUserName: clampStr(ending.name, 80),
          action: 'SeasonSoftReset',
          reason: clampStr(
            `Closed ${ending.name}, snapshotted ${sortedStandings.length} players, launched ${nextSeasonId}`,
            240,
          ),
          drBefore: 0,
          drAfter: sortedStandings.length,
          tierBefore: 'IRON',
          tierAfter: 'IRON',
          referenceId: nextSeasonId,
          createdAt: serverTimestamp(),
        });

        await batch.commit();
        showToast(
          `Season closed! ${sortedStandings.length} snapshots archived & Season ${nextNum} started.`,
          'success',
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `seasons/${ending.id}`);
      }
    },
    [user, isAdmin, seasons, activeSeason, rankProfiles, rankConfig, userProfile, showToast],
  );

  // ==========================================
  // REFERRAL SYSTEM & DAILY/WEEKLY MISSIONS
  // ==========================================

  // Capture ?ref= even while already browsing before signing in
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const code = extractReferralCodeFromSearch(window.location.search);
    if (code) {
      try {
        localStorage.setItem(
          REFERRAL_STORAGE_KEY,
          JSON.stringify({ code, capturedAtMs: Date.now() }),
        );
      } catch {
        // Ignore storage failure
      }
    }
  }, []);

  const myReferralCode = useMemo(() => {
    if (userProfile?.referralCode) return userProfile.referralCode;
    if (user?.uid) return generateDeterministicReferralCode(user.uid);
    return '';
  }, [userProfile, user]);

  const playerXp = useMemo(() => Number(userProfile?.xp || 0), [userProfile]);
  const playerLevelInfo = useMemo(() => computePlayerLevel(playerXp), [playerXp]);

  const evaluatedMissions = useMemo<EvaluatedMissionStatus[]>(() => {
    if (!user) return [];
    const activeCatalog = missions.filter((m) => m.isActive);
    return activeCatalog.map((mission) =>
      evaluateMissionStatus({
        mission,
        userId: user.uid,
        userProfile,
        registrations: myRegistrations,
        verifications: matchVerifications,
        results,
        referrals: myReferrals,
        serverProgress: myMissionProgress,
        claims: myMissionClaims,
      }),
    );
  }, [
    user,
    missions,
    userProfile,
    myRegistrations,
    matchVerifications,
    results,
    myReferrals,
    myMissionProgress,
    myMissionClaims,
  ]);

  // Seed default missions & referral config automatically if admin initializes an empty project
  const autoSeededRef = useRef(false);
  useEffect(() => {
    if (!authReady || !user || !isAdmin || autoSeededRef.current) return;
    if (missions.length > 0) return;
    autoSeededRef.current = true;
    const initDefaults = async () => {
      try {
        const cfgRef = doc(db, 'referral_config', 'default');
        const cfgSnap = await getDoc(cfgRef);
        const batch = writeBatch(db);
        if (!cfgSnap.exists()) {
          batch.set(cfgRef, {
            ...DEFAULT_REFERRAL_CONFIG,
            updatedBy: user.uid,
            updatedAt: serverTimestamp(),
          });
        }
        for (const m of DEFAULT_MISSIONS) {
          const mRef = doc(db, 'missions', m.id);
          const mSnap = await getDoc(mRef);
          if (!mSnap.exists()) {
            batch.set(mRef, {
              ...m,
              createdBy: user.uid,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        }
        await batch.commit();
      } catch {
        // Non-fatal auto seed check
      }
    };
    void initDefaults();
  }, [authReady, user, isAdmin, missions.length]);

  const claimMissionReward = useCallback(
    async (missionId: string) => {
      if (!user) throw new Error('Please sign in first.');
      const evaluation = evaluatedMissions.find((e) => e.mission.id === missionId) || null;
      const mission = evaluation?.mission || missions.find((m) => m.id === missionId) || null;
      const existingClaim =
        myMissionClaims.find(
          (c) =>
            c.missionId === missionId &&
            c.periodKey === (evaluation?.periodKey || getMissionPeriodKey(mission?.frequency || 'daily')),
        ) || null;

      const decision = validateMissionClaimAttempt({
        mission,
        evaluation,
        existingClaim,
        userBanned: Boolean(userProfile?.isBanned),
        walletFrozen: walletAccount?.status === 'Frozen',
      });
      if (!decision.ok || !mission || !evaluation) {
        throw new Error(decision.reason);
      }

      const periodKey = getMissionPeriodKey(mission.frequency);
      const periodEpoch = getMissionPeriodEpoch(mission.frequency);
      const claimId = `mc_${user.uid}_${mission.id}_${periodKey}`;
      const proofRefId = evaluation.proofRefId || user.uid;

      const claimRef = doc(db, 'missionClaims', claimId);
      const userRef = doc(db, 'users', user.uid);
      const walletRef = doc(db, 'wallets', user.uid);
      const rankRef = doc(db, 'rank_profiles', user.uid);

      try {
        await runTransaction(db, async (tx) => {
          const [cSnap, uSnap, wSnap, rSnap] = await Promise.all([
            tx.get(claimRef),
            tx.get(userRef),
            tx.get(walletRef),
            tx.get(rankRef),
          ]);
          if (cSnap.exists()) {
            throw new Error('Reward already claimed for this mission period.');
          }
          if (!uSnap.exists()) throw new Error('Player account not initialized.');
          const uData = uSnap.data() as UserProfile;
          const wData = wSnap.exists() ? (wSnap.data() as WalletAccount) : null;
          if (uData.isBanned || wData?.status === 'Frozen') {
            throw new Error('Account or wallet is currently restricted.');
          }

          const currentBal = wData ? wData.balance : Number(uData.walletBalance || 0);
          const rewardCoins = Math.max(0, Math.trunc(mission.rewardCoins || 0));
          const rewardXp = Math.max(0, Math.trunc(mission.rewardXp || 0));
          const nextBal = currentBal + rewardCoins;
          const nextXp = Number(uData.xp || 0) + rewardXp;
          const nextLevel = Math.floor(nextXp / 250) + 1;
          const userName = clampStr(uData.ign || uData.displayName || 'Player', 80) || 'Player';

          tx.set(claimRef, {
            id: claimId,
            idempotencyKey: claimId,
            userId: user.uid,
            userName,
            missionId: mission.id,
            missionTitle: clampStr(mission.title, 100),
            frequency: mission.frequency,
            conditionType: mission.conditionType,
            periodKey,
            periodEpoch,
            proofRefId: clampStr(proofRefId, 128),
            rewardCoins,
            rewardXp,
            rewardCosmeticId: clampStr(mission.rewardCosmeticId || '', 64),
            rewardCosmeticLabel: clampStr(mission.rewardCosmeticLabel || '', 80),
            claimedBy: user.uid,
            createdAt: serverTimestamp(),
          });

          tx.update(userRef, {
            walletBalance: nextBal,
            xp: nextXp,
            level: nextLevel,
            lastMissionClaimId: claimId,
            updatedAt: serverTimestamp(),
          });

          if (rewardCoins > 0) {
            if (wSnap.exists() && wData) {
              tx.update(walletRef, {
                balance: nextBal,
                totalCreditsReceived: wData.totalCreditsReceived + rewardCoins,
                lastTxId: claimId,
                lastTxAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            }
            tx.set(doc(db, 'transactions', claimId), {
              id: claimId,
              txGroupId: claimId,
              idempotencyKey: claimId,
              userId: user.uid,
              userName,
              counterpartyId: mission.id,
              counterpartyName: 'DeeNex Missions',
              type: 'MissionReward',
              direction: 'credit',
              amount: rewardCoins,
              balanceBefore: currentBal,
              balanceAfter: nextBal,
              status: 'Completed',
              description: clampStr(`Mission Reward: ${mission.title}`, 200),
              sessionId: '',
              referenceId: claimId,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            tx.set(doc(db, 'users', user.uid, 'walletTransactions', claimId), {
              id: claimId,
              userId: user.uid,
              type: 'MissionReward',
              amount: rewardCoins,
              balanceAfter: nextBal,
              title: clampStr(`Mission Reward: ${mission.title}`, 120),
              referenceId: claimId,
              createdAt: serverTimestamp(),
            });
          }

          if (mission.rewardCosmeticId && rSnap.exists()) {
            const rp = rSnap.data() as RankProfile;
            const currentBadges = Array.isArray(rp.unlockedBadges) ? rp.unlockedBadges : ['badge_iron_recruit'];
            if (!currentBadges.includes(mission.rewardCosmeticId)) {
              tx.update(rankRef, {
                unlockedBadges: [...currentBadges, mission.rewardCosmeticId],
                updatedAt: serverTimestamp(),
              });
            }
          }
        });

        await pushUserNotification({
          targetUserId: user.uid,
          category: 'mission_reward',
          title: 'Mission Reward Claimed',
          message: `Earned +${mission.rewardCoins.toLocaleString()} DNex Coins and +${mission.rewardXp} XP from "${mission.title}".`,
          referenceId: claimId,
        });
        showToast(
          `Claimed +${mission.rewardCoins} DNex Coins & +${mission.rewardXp} XP!`,
          'success',
        );
      } catch (err) {
        if (err instanceof Error && !err.message.includes('Missing or insufficient permissions')) {
          throw err;
        }
        handleFirestoreError(err, OperationType.WRITE, `missionClaims/${claimId}`);
      }
    },
    [
      user,
      evaluatedMissions,
      missions,
      myMissionClaims,
      userProfile,
      walletAccount,
      pushUserNotification,
      showToast,
    ],
  );

  const saveReferralConfig = useCallback(
    async (updates: Partial<ReferralConfig>) => {
      if (!user || !isAdmin) throw new Error('Admin authorization required.');
      const merged: ReferralConfig = {
        ...DEFAULT_REFERRAL_CONFIG,
        ...referralConfig,
        ...updates,
        id: 'default',
        rewardCoins: Math.max(0, Math.min(100000, Math.trunc(Number(updates.rewardCoins ?? referralConfig.rewardCoins)))),
        rewardXp: Math.max(0, Math.min(100000, Math.trunc(Number(updates.rewardXp ?? referralConfig.rewardXp)))),
        expiryWindowDays: Math.max(1, Math.min(365, Math.trunc(Number(updates.expiryWindowDays ?? referralConfig.expiryWindowDays)))),
        maxDailyReferralsPerUser: Math.max(1, Math.min(1000, Math.trunc(Number(updates.maxDailyReferralsPerUser ?? referralConfig.maxDailyReferralsPerUser)))),
        updatedBy: user.uid,
      };
      try {
        await setDoc(doc(db, 'referral_config', 'default'), {
          ...merged,
          updatedAt: serverTimestamp(),
        });
        showToast('Referral program configuration saved.', 'success');
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'referral_config/default');
      }
    },
    [user, isAdmin, referralConfig, showToast],
  );

  const adminVerifyAndCreditReferral = useCallback(
    async (referredUid: string, note?: string) => {
      if (!user || !isAdmin) throw new Error('Admin authorization required.');
      const refRef = doc(db, 'referrals', referredUid);
      const txDocId = `ref_tx_${referredUid}`;
      const refTxRef = doc(db, 'referralTransactions', txDocId);
      const referredUserRef = doc(db, 'users', referredUid);
      const adminName = currentUserDisplayName;

      try {
        await runTransaction(db, async (tx) => {
          const [refSnap, existingTxSnap, referredUserSnap] = await Promise.all([
            tx.get(refRef),
            tx.get(refTxRef),
            tx.get(referredUserRef),
          ]);
          if (!refSnap.exists()) throw new Error('Referral record not found.');
          if (existingTxSnap.exists()) {
            throw new Error('Duplicate referral credit blocked.');
          }

          const referral = { ...(refSnap.data() as ReferralRecord), id: refSnap.id };
          const referredUser = referredUserSnap.exists() ? (referredUserSnap.data() as UserProfile) : null;
          const referrerUserRef = doc(db, 'users', referral.referrerUid);
          const referrerWalletRef = doc(db, 'wallets', referral.referrerUid);
          const [referrerUserSnap, referrerWalletSnap] = await Promise.all([
            tx.get(referrerUserRef),
            tx.get(referrerWalletRef),
          ]);
          const referrerUser = referrerUserSnap.exists() ? (referrerUserSnap.data() as UserProfile) : null;

          const todayEpoch = getMissionPeriodEpoch('daily');
          const referrerDailySuccessCount = allReferrals.filter(
            (r) =>
              r.referrerUid === referral.referrerUid &&
              r.status === 'Successful' &&
              getMissionPeriodEpoch('daily', r.processedAtMs || 0) === todayEpoch,
          ).length;

          const evalResult = evaluateReferralEligibility({
            referral,
            referredUser,
            referrerUser,
            referredEmailVerified: true,
            referredJoinCount: referredUser?.totalJoined || 0,
            config: referralConfig,
            referrerDailySuccessCount,
          });
          if (!evalResult.eligible) {
            if (evalResult.expired) {
              tx.update(refRef, {
                status: 'Expired',
                updatedAt: serverTimestamp(),
              });
            }
            throw new Error(evalResult.reason);
          }

          if (!referrerUser) throw new Error('Referrer profile not found.');
          const rewardCoins = Math.max(0, Math.trunc(referralConfig.rewardCoins || 0));
          const rewardXp = Math.max(0, Math.trunc(referralConfig.rewardXp || 0));
          const wData = referrerWalletSnap.exists() ? (referrerWalletSnap.data() as WalletAccount) : null;
          const currentBal = wData ? wData.balance : Number(referrerUser.walletBalance || 0);
          const nextBal = currentBal + rewardCoins;
          const nextXp = Number(referrerUser.xp || 0) + rewardXp;
          const nextLevel = Math.floor(nextXp / 250) + 1;
          const referrerDisplay = clampStr(referrerUser.ign || referrerUser.displayName || 'Player', 80) || 'Player';
          const referredDisplay = clampStr(referredUser?.ign || referral.referredName || 'Invited Player', 80) || 'Invited Player';
          const cleanNote = clampStr(note || `Verified referral bonus for inviting ${referredDisplay}`, 200);
          const nowMs = Date.now();

          tx.update(refRef, {
            status: 'Successful',
            eligibilityChecks: {
              emailVerified: evalResult.emailVerified,
              profileCompleted: evalResult.profileCompleted,
              tournamentJoined: evalResult.tournamentJoined,
            },
            rewardCoins,
            rewardXp,
            verifiedBy: user.uid,
            processedAtMs: nowMs,
            updatedAt: serverTimestamp(),
          });

          tx.set(refTxRef, {
            id: txDocId,
            idempotencyKey: txDocId,
            referralId: referredUid,
            referrerUid: referral.referrerUid,
            referrerName: referrerDisplay,
            referredUid,
            referredName: referredDisplay,
            coinsCredited: rewardCoins,
            xpCredited: rewardXp,
            status: 'Completed',
            processedBy: user.uid,
            note: cleanNote,
            createdAt: serverTimestamp(),
          });

          tx.update(referrerUserRef, {
            walletBalance: nextBal,
            xp: nextXp,
            level: nextLevel,
            updatedAt: serverTimestamp(),
          });

          if (rewardCoins > 0) {
            if (wData) {
              tx.update(referrerWalletRef, {
                balance: nextBal,
                totalCreditsReceived: wData.totalCreditsReceived + rewardCoins,
                lastTxId: txDocId,
                lastTxAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            }
            tx.set(doc(db, 'transactions', txDocId), {
              id: txDocId,
              txGroupId: txDocId,
              idempotencyKey: txDocId,
              userId: referral.referrerUid,
              userName: referrerDisplay,
              counterpartyId: referredUid,
              counterpartyName: referredDisplay,
              type: 'ReferralReward',
              direction: 'credit',
              amount: rewardCoins,
              balanceBefore: currentBal,
              balanceAfter: nextBal,
              status: 'Completed',
              description: cleanNote,
              sessionId: '',
              referenceId: txDocId,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            tx.set(doc(db, 'users', referral.referrerUid, 'walletTransactions', txDocId), {
              id: txDocId,
              userId: referral.referrerUid,
              type: 'ReferralReward',
              amount: rewardCoins,
              balanceAfter: nextBal,
              title: cleanNote.slice(0, 120),
              referenceId: txDocId,
              createdAt: serverTimestamp(),
            });
          }

          const auditId = generateTxGroupId('RAUD');
          tx.set(doc(db, 'admin_logs', auditId), {
            id: auditId,
            adminUid: user.uid,
            adminName,
            targetUserId: referral.referrerUid,
            targetUserName: referrerDisplay,
            action: 'VerifyReferralCredit',
            category: 'ReferralAdjustment',
            amount: rewardCoins,
            balanceBefore: currentBal,
            balanceAfter: nextBal,
            referenceId: txDocId,
            note: cleanNote,
            createdAt: serverTimestamp(),
          });
        });

        const refItem = allReferrals.find((r) => r.referredUid === referredUid);
        if (refItem) {
          await pushUserNotification({
            targetUserId: refItem.referrerUid,
            category: 'referral_reward',
            title: 'Referral Verified & Credited',
            message: `+${referralConfig.rewardCoins.toLocaleString()} DNex Coins and +${referralConfig.rewardXp} XP credited for referring ${refItem.referredName}.`,
            referenceId: txDocId,
          });
        }
        showToast('Referral verified and reward credited.', 'success');
      } catch (err) {
        if (err instanceof Error && !err.message.includes('Missing or insufficient permissions')) {
          throw err;
        }
        handleFirestoreError(err, OperationType.WRITE, `referrals/${referredUid}`);
      }
    },
    [user, isAdmin, currentUserDisplayName, allReferrals, referralConfig, pushUserNotification, showToast],
  );

  const adminRejectReferral = useCallback(
    async (referredUid: string, reason: string, markFraud = false) => {
      if (!user || !isAdmin) throw new Error('Admin authorization required.');
      const cleanReason = clampStr(reason, 220) || 'Referral rejected by admin review.';
      const refRef = doc(db, 'referrals', referredUid);
      try {
        await updateDoc(refRef, {
          status: 'Rejected',
          fraudFlag: Boolean(markFraud),
          fraudReason: cleanReason,
          verifiedBy: user.uid,
          processedAtMs: Date.now(),
          updatedAt: serverTimestamp(),
        });
        const auditId = generateTxGroupId('RREJ');
        await setDoc(doc(db, 'admin_logs', auditId), {
          id: auditId,
          adminUid: user.uid,
          adminName: currentUserDisplayName,
          targetUserId: referredUid,
          targetUserName: referredUid,
          action: markFraud ? 'FlagReferralFraud' : 'RejectReferral',
          category: 'ReferralAdjustment',
          amount: 0,
          balanceBefore: 0,
          balanceAfter: 0,
          referenceId: referredUid,
          note: cleanReason.slice(0, 200),
          createdAt: serverTimestamp(),
        });
        showToast('Referral marked rejected.', 'info');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `referrals/${referredUid}`);
      }
    },
    [user, isAdmin, currentUserDisplayName, showToast],
  );

  const adminManualReferralAdjustment = useCallback(
    async (payload: {
      targetUid: string;
      action: AdminWalletAction;
      amount: number;
      note: string;
    }) => {
      await adminUpdatePlayerCoins(
        payload.targetUid,
        payload.action,
        payload.amount,
        `[Referral Audit] ${payload.note || 'Manual referral correction'}`,
      );
    },
    [adminUpdatePlayerCoins],
  );

  const adminSaveMission = useCallback(
    async (
      payload: Omit<MissionDefinition, 'createdBy' | 'createdAt' | 'updatedAt'>,
      isNew: boolean,
    ) => {
      if (!user || !isAdmin) throw new Error('Admin authorization required.');
      const cleanId = payload.id.trim().replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 100);
      const ref = doc(db, 'missions', cleanId);
      const existing = missions.find((m) => m.id === cleanId);
      try {
        await setDoc(ref, {
          id: cleanId,
          title: clampStr(payload.title, 100),
          description: clampStr(payload.description, 240),
          frequency: payload.frequency,
          conditionType: payload.conditionType,
          targetCount: Math.max(1, Math.min(100, Math.trunc(payload.targetCount || 1))),
          rewardCoins: Math.max(0, Math.min(100000, Math.trunc(payload.rewardCoins || 0))),
          rewardXp: Math.max(0, Math.min(100000, Math.trunc(payload.rewardXp || 0))),
          rewardCosmeticId: clampStr(payload.rewardCosmeticId || '', 64),
          rewardCosmeticLabel: clampStr(payload.rewardCosmeticLabel || '', 80),
          iconKey: clampStr(payload.iconKey || 'trophy', 32) || 'trophy',
          isActive: Boolean(payload.isActive),
          sortOrder: Math.max(0, Math.min(1000, Math.trunc(payload.sortOrder || 10))),
          createdBy: existing?.createdBy || user.uid,
          createdAt: isNew || !existing?.createdAt ? serverTimestamp() : existing.createdAt,
          updatedAt: serverTimestamp(),
        });
        showToast(isNew ? 'Mission created.' : 'Mission updated.', 'success');
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `missions/${cleanId}`);
      }
    },
    [user, isAdmin, missions, showToast],
  );

  const adminToggleMissionActive = useCallback(
    async (missionId: string, isActive: boolean) => {
      if (!user || !isAdmin) throw new Error('Admin authorization required.');
      try {
        await updateDoc(doc(db, 'missions', missionId), {
          isActive,
          updatedAt: serverTimestamp(),
        });
        showToast(isActive ? 'Mission activated.' : 'Mission paused.', 'info');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `missions/${missionId}`);
      }
    },
    [user, isAdmin, showToast],
  );

  const adminDeleteMission = useCallback(
    async (missionId: string) => {
      if (!user || !isAdmin) throw new Error('Admin authorization required.');
      try {
        await deleteDoc(doc(db, 'missions', missionId));
        showToast('Mission deleted.', 'info');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `missions/${missionId}`);
      }
    },
    [user, isAdmin, showToast],
  );

  const adminSeedDefaultMissions = useCallback(async () => {
    if (!user || !isAdmin) throw new Error('Admin authorization required.');
    try {
      const batch = writeBatch(db);
      for (const m of DEFAULT_MISSIONS) {
        batch.set(doc(db, 'missions', m.id), {
          ...m,
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      showToast('Default daily & weekly missions restored.', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'missions');
    }
  }, [user, isAdmin, showToast]);

  const adminMarkMissionProgressComplete = useCallback(
    async (payload: { targetUid: string; missionId: string; periodKey?: string }) => {
      if (!user || !isAdmin) throw new Error('Admin authorization required.');
      const mission = missions.find((m) => m.id === payload.missionId);
      if (!mission) throw new Error('Mission not found.');
      const periodKey = payload.periodKey || getMissionPeriodKey(mission.frequency);
      const periodEpoch = getMissionPeriodEpoch(mission.frequency);
      const progId = `${payload.targetUid}_${mission.id}_${periodKey}`;
      try {
        await setDoc(doc(db, 'missionProgress', progId), {
          id: progId,
          userId: payload.targetUid,
          missionId: mission.id,
          frequency: mission.frequency,
          periodKey,
          periodEpoch,
          progressCount: mission.targetCount,
          targetCount: mission.targetCount,
          completed: true,
          proofRefId: user.uid,
          updatedAt: serverTimestamp(),
        });
        showToast('Player mission progress marked verified.', 'success');
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `missionProgress/${progId}`);
      }
    },
    [user, isAdmin, missions, showToast],
  );

  const seedStarterData = useCallback(async () => {
    if (!user || !isAdmin) return;
    const now = Date.now();
    const hour = 3600 * 1000;
    const batch = writeBatch(db);

    const starterTournaments: Array<Omit<Tournament, 'createdAt' | 'updatedAt'>> = [
      {
        id: 'dnx_squad_championship',
        title: 'DEENEX Bermuda Pro League',
        mode: 'SQUAD',
        mapName: 'Bermuda Remastered',
        bannerUrl: ASSETS.heroFeatured,
        matchDate: 'Tonight',
        matchTime: '21:00 IST',
        startTimestamp: now + 2 * hour,
        entryFee: 50,
        prizePool: 15000,
        perKill: 25,
        totalSlots: 48,
        registeredCount: 34,
        status: 'Live',
        featured: true,
        instructions:
          'Join the custom room 10 minutes before match start. Squad captains must ensure all registered UIDs match the lobby slots. Emulators and third-party scripts are strictly prohibited.',
        rules:
          '1. Strictly mobile devices only; emulator players face instant disqualification.\n2. Teaming with rival squads results in permanent account ban.\n3. Booyah awards 12 placement points; each elimination grants 1 point.\n4. Screenshot your final standings in case of tie-breaker review.',
        createdBy: user.uid,
      },
    ];

    for (const t of starterTournaments) {
      const tRef = doc(db, 'tournaments', t.id);
      const tSnap = await getDoc(tRef);
      if (!tSnap.exists()) {
        batch.set(tRef, {
          ...t,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }

    try {
      await batch.commit();
      showToast('Starter tournaments initialized.', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'tournaments');
    }
  }, [user, isAdmin, showToast]);

  // =========================================================================
  // DEENEX RIVAL SYSTEM DERIVED STATE & ATOMIC OPERATIONS
  // =========================================================================
  const myRivalries = useMemo(() => {
    if (!user) return [];
    return allActiveRivalries.filter((r) => r.participants.includes(user.uid));
  }, [allActiveRivalries, user]);

  const myRivalMatchRecords = useMemo(() => {
    if (!user) return [];
    return allVerifiedRivalMatchRecords
      .filter((m) => m.participants.includes(user.uid))
      .sort((a, b) => (b.processedAtMs || 0) - (a.processedAtMs || 0));
  }, [allVerifiedRivalMatchRecords, user]);

  // Hydrate public player_directory metadata for counterparts in requests, active rivalries & H2H records
  useEffect(() => {
    if (!authReady || !user) return;
    const neededUids = new Set<string>();
    for (const req of myRivalRequests) {
      if (req.senderUid !== user.uid) neededUids.add(req.senderUid);
      if (req.receiverUid !== user.uid) neededUids.add(req.receiverUid);
    }
    for (const riv of myRivalries) {
      const other = riv.userA === user.uid ? riv.userB : riv.userA;
      neededUids.add(other);
    }
    const missing = Array.from(neededUids).filter((uid) => !rivalPlayerDirCache[uid]);
    if (missing.length === 0) return;

    let cancelled = false;
    void (async () => {
      const updates: Record<string, PlayerDirectoryEntry> = {};
      await Promise.all(
        missing.slice(0, 20).map(async (uid) => {
          try {
            const snap = await getDoc(doc(db, 'player_directory', uid));
            if (snap.exists()) {
              updates[uid] = snap.data() as PlayerDirectoryEntry;
            }
          } catch {
            // Non-fatal
          }
        }),
      );
      if (!cancelled && Object.keys(updates).length > 0) {
        setRivalPlayerDirCache((prev) => ({ ...prev, ...updates }));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authReady, user, myRivalRequests, myRivalries, rivalPlayerDirCache]);

  const fetchPublicRivalTarget = useCallback(
    async (targetUid: string) => {
      const cleanUid = (targetUid || '').trim();
      if (!cleanUid) {
        return {
          directory: null,
          rankProfile: null,
          activeRivalCount: 0,
          blockedBySelf: false,
          blockedByTarget: false,
        };
      }
      const [dirSnap, rankSnap, rosterSnap, blockSelfSnap, blockTargetSnap] = await Promise.all([
        getDoc(doc(db, 'player_directory', cleanUid)).catch(() => null),
        getDoc(doc(db, 'rank_profiles', cleanUid)).catch(() => null),
        getDoc(doc(db, 'rival_rosters', cleanUid)).catch(() => null),
        user
          ? getDoc(doc(db, 'rival_blocks', getRivalBlockId(user.uid, cleanUid))).catch(() => null)
          : Promise.resolve(null),
        user
          ? getDoc(doc(db, 'rival_blocks', getRivalBlockId(cleanUid, user.uid))).catch(() => null)
          : Promise.resolve(null),
      ]);

      const dirEntry = dirSnap && dirSnap.exists() ? (dirSnap.data() as PlayerDirectoryEntry) : null;
      if (dirEntry) {
        setRivalPlayerDirCache((prev) => ({ ...prev, [cleanUid]: dirEntry }));
      }
      const rpFromSnap = rankSnap && rankSnap.exists() ? (rankSnap.data() as RankProfile) : null;
      const rankProfile =
        rankProfiles.find((rp) => rp.uid === cleanUid) || rpFromSnap || null;
      const activeRivalCount =
        rosterSnap && rosterSnap.exists() ? Number((rosterSnap.data() as RivalRoster).activeCount || 0) : 0;

      return {
        directory: dirEntry,
        rankProfile,
        activeRivalCount,
        blockedBySelf: Boolean(blockSelfSnap && blockSelfSnap.exists()),
        blockedByTarget: Boolean(blockTargetSnap && blockTargetSnap.exists()),
      };
    },
    [user, rankProfiles],
  );

  const searchPlayersForRival = useCallback(
    async (queryText: string) => {
      const raw = (queryText || '').trim();
      if (!raw) return [];
      const candidateUids = new Set<string>();

      // 1. Normalized handle or DeeNex Player ID lookup in /usernames/{handleKey}
      const normalized = normalizeHandleKey(raw);
      const lowerRaw = raw.replace(/^@+/, '').toLowerCase();
      const lookupKeys = Array.from(new Set([normalized, lowerRaw].filter((k) => k.length >= 2)));
      for (const k of lookupKeys) {
        try {
          const hSnap = await getDoc(doc(db, 'usernames', k));
          if (hSnap.exists()) {
            const uid = String(hSnap.data()?.uid || '');
            if (uid) candidateUids.add(uid);
          }
        } catch {
          // Continue
        }
      }

      // 2. Exact UID lookup if query matches ID format
      if (/^[a-zA-Z0-9_-]{3,128}$/.test(raw)) {
        try {
          const dirSnap = await getDoc(doc(db, 'player_directory', raw));
          if (dirSnap.exists()) {
            candidateUids.add(raw);
          }
        } catch {
          // Continue
        }
      }

      // 3. In-memory match over public rank_profiles (username, IGN, displayName, DeeNex Player ID prefix)
      for (const rp of rankProfiles) {
        if (rp.isBanned) continue;
        if (
          matchPlayerSearchQuery(raw, {
            uid: rp.uid,
            username: rp.username,
            ign: rp.ign,
            displayName: rp.displayName,
            playerCode: getDeeNexPlayerCode(rp.uid),
          })
        ) {
          candidateUids.add(rp.uid);
        }
      }

      // Remove self from candidates
      if (user) {
        candidateUids.delete(user.uid);
      }

      const targetList = Array.from(candidateUids).slice(0, 12);
      const hydrated = await Promise.all(
        targetList.map(async (uid) => {
          const info = await fetchPublicRivalTarget(uid);
          const dir = info.directory;
          const rp = info.rankProfile;
          if (!dir && !rp) return null;
          if (dir?.isBanned || rp?.isBanned) return null;
          return {
            uid,
            playerCode: dir?.playerCode || getDeeNexPlayerCode(uid),
            displayName: dir?.displayName || rp?.displayName || 'Arena Player',
            ign: dir?.ign || rp?.ign || '',
            username: dir?.username || rp?.username || '',
            photoURL: dir?.photoURL || rp?.photoURL || ASSETS.defaultAvatar,
            isBanned: Boolean(dir?.isBanned || rp?.isBanned),
            rankProfile: rp,
            activeRivalCount: info.activeRivalCount,
            blockedBySelf: info.blockedBySelf,
            blockedByTarget: info.blockedByTarget,
          };
        }),
      );

      return hydrated.filter((item): item is NonNullable<typeof item> => item !== null);
    },
    [user, rankProfiles, fetchPublicRivalTarget],
  );

  const sendRivalRequest = useCallback(
    async (targetUid: string) => {
      if (!user || !user.emailVerified) {
        throw new Error('Verified Google sign-in is required to send rival requests.');
      }
      const cleanTargetUid = (targetUid || '').trim();
      const { userA, userB, pairId } = getSortedRivalPair(user.uid, cleanTargetUid);
      if (!pairId) throw new Error('Invalid player selection.');

      const senderDirRef = doc(db, 'player_directory', user.uid);
      const receiverDirRef = doc(db, 'player_directory', cleanTargetUid);
      const senderRosterRef = doc(db, 'rival_rosters', user.uid);
      const receiverRosterRef = doc(db, 'rival_rosters', cleanTargetUid);
      const rivalryRef = doc(db, 'rivalries', pairId);
      const reqRef = doc(db, 'rival_requests', pairId);
      const blockSelfRef = doc(db, 'rival_blocks', getRivalBlockId(user.uid, cleanTargetUid));
      const blockTargetRef = doc(db, 'rival_blocks', getRivalBlockId(cleanTargetUid, user.uid));

      try {
        let resolvedReceiverName = 'Player';

        await runTransaction(db, async (tx) => {
          const [
            senderDirSnap,
            receiverDirSnap,
            senderRosterSnap,
            receiverRosterSnap,
            rivalrySnap,
            reqSnap,
            blockSelfSnap,
            blockTargetSnap,
          ] = await Promise.all([
            tx.get(senderDirRef),
            tx.get(receiverDirRef),
            tx.get(senderRosterRef),
            tx.get(receiverRosterRef),
            tx.get(rivalryRef),
            tx.get(reqRef),
            tx.get(blockSelfRef),
            tx.get(blockTargetRef),
          ]);

          const sDir = senderDirSnap.exists() ? (senderDirSnap.data() as PlayerDirectoryEntry) : null;
          const rDir = receiverDirSnap.exists() ? (receiverDirSnap.data() as PlayerDirectoryEntry) : null;
          const sRoster = senderRosterSnap.exists() ? (senderRosterSnap.data() as RivalRoster) : null;
          const rRoster = receiverRosterSnap.exists() ? (receiverRosterSnap.data() as RivalRoster) : null;
          const existingReq = reqSnap.exists() ? (reqSnap.data() as RivalRequest) : null;

          const decision = validateSendRivalRequest({
            senderUid: user.uid,
            receiverUid: cleanTargetUid,
            senderEmailVerified: Boolean(user.emailVerified),
            senderBanned: Boolean(userProfile?.isBanned || sDir?.isBanned),
            receiverExists: Boolean(rDir),
            receiverBanned: Boolean(rDir?.isBanned),
            senderActiveRivalCount: sRoster ? sRoster.activeCount : 0,
            receiverActiveRivalCount: rRoster ? rRoster.activeCount : 0,
            existingRivalryActive: rivalrySnap.exists(),
            existingRequestStatus: existingReq?.status || null,
            blockedBySender: blockSelfSnap.exists(),
            blockedByReceiver: blockTargetSnap.exists(),
          });
          if (!decision.ok) {
            throw new Error(decision.reason || 'Unable to send rival request.');
          }

          const senderName =
            clampStr(sDir?.ign || sDir?.displayName || currentUserDisplayName, 80) || 'Player';
          const senderUsername = clampStr(sDir?.username || userProfile?.username || '', 40);
          const senderPhoto = clampStr(sDir?.photoURL || userProfile?.photoURL || ASSETS.defaultAvatar, 500);
          resolvedReceiverName =
            clampStr(rDir?.ign || rDir?.displayName || 'Player', 80) || 'Player';
          const receiverUsername = clampStr(rDir?.username || '', 40);
          const receiverPhoto = clampStr(rDir?.photoURL || ASSETS.defaultAvatar, 500);

          if (!reqSnap.exists()) {
            tx.set(reqRef, {
              id: pairId,
              senderUid: user.uid,
              receiverUid: cleanTargetUid,
              participants: [userA, userB],
              senderName,
              senderUsername,
              senderPhoto,
              receiverName: resolvedReceiverName,
              receiverUsername,
              receiverPhoto,
              status: 'Pending',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } else {
            tx.update(reqRef, {
              senderUid: user.uid,
              receiverUid: cleanTargetUid,
              senderName,
              senderUsername,
              senderPhoto,
              receiverName: resolvedReceiverName,
              receiverUsername,
              receiverPhoto,
              status: 'Pending',
              updatedAt: serverTimestamp(),
            });
          }

          const notifId = generateTxGroupId('RNTF');
          tx.set(doc(db, 'users', cleanTargetUid, 'notifications', notifId), {
            id: notifId,
            userId: cleanTargetUid,
            category: 'rival_request',
            title: 'New Rival Request',
            message: `${senderName} challenged you to become DeeNex Rivals!`,
            referenceId: pairId,
            read: false,
            createdAt: serverTimestamp(),
          });
        });

        showToast(`Rival request sent to ${resolvedReceiverName}.`, 'success');
      } catch (err) {
        if (err instanceof Error && !err.message.includes('Missing or insufficient permissions')) {
          throw err;
        }
        handleFirestoreError(err, OperationType.WRITE, `rival_requests/${pairId}`);
      }
    },
    [user, userProfile, currentUserDisplayName, showToast],
  );

  const acceptRivalRequest = useCallback(
    async (requestId: string) => {
      if (!user || !user.emailVerified) throw new Error('Verified sign-in required.');
      const reqRef = doc(db, 'rival_requests', requestId);
      const rivalryRef = doc(db, 'rivalries', requestId);

      try {
        let senderDisplayName = 'Rival';

        await runTransaction(db, async (tx) => {
          const reqSnap = await tx.get(reqRef);
          const existingReq = reqSnap.exists() ? ({ ...(reqSnap.data() as RivalRequest), id: reqSnap.id }) : null;
          if (!existingReq) throw new Error('Rival request not found.');

          const { userA, userB } = getSortedRivalPair(existingReq.senderUid, existingReq.receiverUid);
          const rosterARef = doc(db, 'rival_rosters', userA);
          const rosterBRef = doc(db, 'rival_rosters', userB);
          const senderDirRef = doc(db, 'player_directory', existingReq.senderUid);
          const receiverDirRef = doc(db, 'player_directory', existingReq.receiverUid);
          const blockABRef = doc(db, 'rival_blocks', getRivalBlockId(userA, userB));
          const blockBARef = doc(db, 'rival_blocks', getRivalBlockId(userB, userA));

          const [rivalrySnap, rosterASnap, rosterBSnap, senderDirSnap, receiverDirSnap, blockABSnap, blockBASnap] =
            await Promise.all([
              tx.get(rivalryRef),
              tx.get(rosterARef),
              tx.get(rosterBRef),
              tx.get(senderDirRef),
              tx.get(receiverDirRef),
              tx.get(blockABRef),
              tx.get(blockBARef),
            ]);

          const rosterA = rosterASnap.exists() ? (rosterASnap.data() as RivalRoster) : null;
          const rosterB = rosterBSnap.exists() ? (rosterBSnap.data() as RivalRoster) : null;
          const sDir = senderDirSnap.exists() ? (senderDirSnap.data() as PlayerDirectoryEntry) : null;
          const rDir = receiverDirSnap.exists() ? (receiverDirSnap.data() as PlayerDirectoryEntry) : null;

          const actorCount = existingReq.receiverUid === userA ? (rosterA?.activeCount || 0) : (rosterB?.activeCount || 0);
          const senderCount = existingReq.senderUid === userA ? (rosterA?.activeCount || 0) : (rosterB?.activeCount || 0);

          const decision = validateAcceptRivalRequest({
            actorUid: user.uid,
            request: existingReq,
            actorBanned: Boolean(userProfile?.isBanned || rDir?.isBanned),
            senderBanned: Boolean(sDir?.isBanned),
            actorActiveRivalCount: actorCount,
            senderActiveRivalCount: senderCount,
            existingRivalryActive: rivalrySnap.exists(),
            blockedEitherWay: blockABSnap.exists() || blockBASnap.exists(),
          });
          if (!decision.ok) {
            throw new Error(decision.reason || 'Unable to accept rival request.');
          }

          const existingListA = rosterA?.activeRivalUids || [];
          const existingListB = rosterB?.activeRivalUids || [];
          const nextListA = existingListA.includes(userB) ? existingListA : [...existingListA, userB];
          const nextListB = existingListB.includes(userA) ? existingListB : [...existingListB, userA];

          if (nextListA.length > 3 || nextListB.length > 3) {
            throw new Error('Maximum of 3 active rivals per player cannot be exceeded.');
          }

          const nameForA =
            userA === existingReq.senderUid
              ? clampStr(sDir?.ign || sDir?.displayName || existingReq.senderName, 80) || 'Player'
              : clampStr(rDir?.ign || rDir?.displayName || existingReq.receiverName, 80) || 'Player';
          const nameForB =
            userB === existingReq.senderUid
              ? clampStr(sDir?.ign || sDir?.displayName || existingReq.senderName, 80) || 'Player'
              : clampStr(rDir?.ign || rDir?.displayName || existingReq.receiverName, 80) || 'Player';
          senderDisplayName = existingReq.senderName || nameForA;
          const receiverDisplayName =
            clampStr(rDir?.ign || rDir?.displayName || currentUserDisplayName, 80) || 'Player';

          if (!rosterASnap.exists()) {
            tx.set(rosterARef, {
              uid: userA,
              activeRivalUids: nextListA,
              activeCount: nextListA.length,
              lastAction: 'accept',
              lastPairId: requestId,
              updatedAt: serverTimestamp(),
            });
          } else {
            tx.update(rosterARef, {
              activeRivalUids: nextListA,
              activeCount: nextListA.length,
              lastAction: 'accept',
              lastPairId: requestId,
              updatedAt: serverTimestamp(),
            });
          }

          if (!rosterBSnap.exists()) {
            tx.set(rosterBRef, {
              uid: userB,
              activeRivalUids: nextListB,
              activeCount: nextListB.length,
              lastAction: 'accept',
              lastPairId: requestId,
              updatedAt: serverTimestamp(),
            });
          } else {
            tx.update(rosterBRef, {
              activeRivalUids: nextListB,
              activeCount: nextListB.length,
              lastAction: 'accept',
              lastPairId: requestId,
              updatedAt: serverTimestamp(),
            });
          }

          tx.set(rivalryRef, {
            id: requestId,
            userA,
            userB,
            participants: [userA, userB],
            userAName: nameForA,
            userBName: nameForB,
            winsA: 0,
            winsB: 0,
            draws: 0,
            totalMatches: 0,
            lastMatchAtMs: 0,
            status: 'Active',
            createdByRequestId: requestId,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          tx.update(reqRef, {
            status: 'Accepted',
            updatedAt: serverTimestamp(),
          });

          const notifId = generateTxGroupId('RNTF');
          tx.set(doc(db, 'users', existingReq.senderUid, 'notifications', notifId), {
            id: notifId,
            userId: existingReq.senderUid,
            category: 'rival_accepted',
            title: 'Rival Request Accepted',
            message: `${receiverDisplayName} accepted your DeeNex Rivalry! Head-to-Head tracking is now live.`,
            referenceId: requestId,
            read: false,
            createdAt: serverTimestamp(),
          });
        });

        showToast(`Rivalry with ${senderDisplayName} is now Active!`, 'success');
      } catch (err) {
        if (err instanceof Error && !err.message.includes('Missing or insufficient permissions')) {
          throw err;
        }
        handleFirestoreError(err, OperationType.WRITE, `rivalries/${requestId}`);
      }
    },
    [user, userProfile, currentUserDisplayName, showToast],
  );

  const rejectRivalRequest = useCallback(
    async (requestId: string) => {
      if (!user) throw new Error('Sign in required.');
      const targetReq = myRivalRequests.find((r) => r.id === requestId) || null;
      const check = validateRejectOrCancelRivalRequest({
        actorUid: user.uid,
        request: targetReq,
        action: 'reject',
      });
      if (!check.ok) throw new Error(check.reason || 'Unable to reject request.');

      try {
        await updateDoc(doc(db, 'rival_requests', requestId), {
          status: 'Rejected',
          updatedAt: serverTimestamp(),
        });
        showToast('Rival request declined.', 'info');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `rival_requests/${requestId}`);
      }
    },
    [user, myRivalRequests, showToast],
  );

  const cancelRivalRequest = useCallback(
    async (requestId: string) => {
      if (!user) throw new Error('Sign in required.');
      const targetReq = myRivalRequests.find((r) => r.id === requestId) || null;
      const check = validateRejectOrCancelRivalRequest({
        actorUid: user.uid,
        request: targetReq,
        action: 'cancel',
      });
      if (!check.ok) throw new Error(check.reason || 'Unable to cancel request.');

      try {
        await updateDoc(doc(db, 'rival_requests', requestId), {
          status: 'Cancelled',
          updatedAt: serverTimestamp(),
        });
        showToast('Pending rival request cancelled.', 'info');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `rival_requests/${requestId}`);
      }
    },
    [user, myRivalRequests, showToast],
  );

  const removeRivalry = useCallback(
    async (pairId: string) => {
      if (!user) throw new Error('Sign in required.');
      const rivalryRef = doc(db, 'rivalries', pairId);
      const reqRef = doc(db, 'rival_requests', pairId);

      try {
        await runTransaction(db, async (tx) => {
          const [rivSnap, reqSnap] = await Promise.all([tx.get(rivalryRef), tx.get(reqRef)]);
          const riv = rivSnap.exists() ? ({ ...(rivSnap.data() as RivalRelationship), id: rivSnap.id }) : null;
          const check = validateRemoveRivalry({ actorUid: user.uid, rivalry: riv });
          if (!check.ok || !riv) {
            throw new Error(check.reason || 'Rivalry not found.');
          }

          const rosterARef = doc(db, 'rival_rosters', riv.userA);
          const rosterBRef = doc(db, 'rival_rosters', riv.userB);
          const [rosterASnap, rosterBSnap] = await Promise.all([
            tx.get(rosterARef),
            tx.get(rosterBRef),
          ]);

          if (rosterASnap.exists()) {
            const listA = ((rosterASnap.data() as RivalRoster).activeRivalUids || []).filter(
              (id) => id !== riv.userB,
            );
            tx.update(rosterARef, {
              activeRivalUids: listA,
              activeCount: listA.length,
              lastAction: 'remove',
              lastPairId: pairId,
              updatedAt: serverTimestamp(),
            });
          }

          if (rosterBSnap.exists()) {
            const listB = ((rosterBSnap.data() as RivalRoster).activeRivalUids || []).filter(
              (id) => id !== riv.userA,
            );
            tx.update(rosterBRef, {
              activeRivalUids: listB,
              activeCount: listB.length,
              lastAction: 'remove',
              lastPairId: pairId,
              updatedAt: serverTimestamp(),
            });
          }

          if (reqSnap.exists() && (reqSnap.data() as RivalRequest).status === 'Accepted') {
            tx.update(reqRef, {
              status: 'Removed',
              updatedAt: serverTimestamp(),
            });
          }

          tx.delete(rivalryRef);
        });

        showToast('Rival removed from your active roster.', 'info');
      } catch (err) {
        if (err instanceof Error && !err.message.includes('Missing or insufficient permissions')) {
          throw err;
        }
        handleFirestoreError(err, OperationType.DELETE, `rivalries/${pairId}`);
      }
    },
    [user, showToast],
  );

  const blockPlayerForRival = useCallback(
    async (targetUid: string, targetName: string, reason = '') => {
      if (!user) throw new Error('Sign in required.');
      const cleanTarget = (targetUid || '').trim();
      if (!cleanTarget || cleanTarget === user.uid) {
        throw new Error('Invalid player selection.');
      }

      const blockId = getRivalBlockId(user.uid, cleanTarget);
      const { userA, userB, pairId } = getSortedRivalPair(user.uid, cleanTarget);
      const blockRef = doc(db, 'rival_blocks', blockId);
      const rivalryRef = doc(db, 'rivalries', pairId);
      const reqRef = doc(db, 'rival_requests', pairId);
      const rosterARef = doc(db, 'rival_rosters', userA);
      const rosterBRef = doc(db, 'rival_rosters', userB);

      try {
        await runTransaction(db, async (tx) => {
          const [blockSnap, rivSnap, reqSnap, rosterASnap, rosterBSnap] = await Promise.all([
            tx.get(blockRef),
            tx.get(rivalryRef),
            tx.get(reqRef),
            tx.get(rosterARef),
            tx.get(rosterBRef),
          ]);

          if (!blockSnap.exists()) {
            tx.set(blockRef, {
              id: blockId,
              blockerUid: user.uid,
              blockedUid: cleanTarget,
              blockedName: clampStr(targetName || 'Player', 80) || 'Player',
              reason: clampStr(reason || '', 200),
              createdAt: serverTimestamp(),
            });
          }

          if (rivSnap.exists()) {
            if (rosterASnap.exists()) {
              const listA = ((rosterASnap.data() as RivalRoster).activeRivalUids || []).filter(
                (id) => id !== userB,
              );
              tx.update(rosterARef, {
                activeRivalUids: listA,
                activeCount: listA.length,
                lastAction: 'remove',
                lastPairId: pairId,
                updatedAt: serverTimestamp(),
              });
            }
            if (rosterBSnap.exists()) {
              const listB = ((rosterBSnap.data() as RivalRoster).activeRivalUids || []).filter(
                (id) => id !== userA,
              );
              tx.update(rosterBRef, {
                activeRivalUids: listB,
                activeCount: listB.length,
                lastAction: 'remove',
                lastPairId: pairId,
                updatedAt: serverTimestamp(),
              });
            }
            tx.delete(rivalryRef);
            if (reqSnap.exists() && (reqSnap.data() as RivalRequest).status === 'Accepted') {
              tx.update(reqRef, {
                status: 'Removed',
                updatedAt: serverTimestamp(),
              });
            }
          } else if (reqSnap.exists()) {
            const reqData = reqSnap.data() as RivalRequest;
            if (reqData.status === 'Pending') {
              tx.update(reqRef, {
                status: reqData.senderUid === user.uid ? 'Cancelled' : 'Rejected',
                updatedAt: serverTimestamp(),
              });
            }
          }
        });

        showToast(`${clampStr(targetName || 'Player', 40)} blocked for Rival interactions.`, 'info');
      } catch (err) {
        if (err instanceof Error && !err.message.includes('Missing or insufficient permissions')) {
          throw err;
        }
        handleFirestoreError(err, OperationType.WRITE, `rival_blocks/${blockId}`);
      }
    },
    [user, showToast],
  );

  const unblockPlayerForRival = useCallback(
    async (targetUid: string) => {
      if (!user) throw new Error('Sign in required.');
      const blockId = getRivalBlockId(user.uid, (targetUid || '').trim());
      if (!blockId) return;
      try {
        await deleteDoc(doc(db, 'rival_blocks', blockId));
        showToast('Player unblocked.', 'success');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `rival_blocks/${blockId}`);
      }
    },
    [user, showToast],
  );

  const reportRival = useCallback(
    async (payload: {
      targetUid: string;
      targetName: string;
      pairId?: string;
      reason: string;
      details?: string;
    }) => {
      if (!user || !user.emailVerified) throw new Error('Verified sign-in required.');
      const cleanTarget = (payload.targetUid || '').trim();
      const cleanReason = clampStr(payload.reason, 100);
      if (!cleanTarget || cleanTarget === user.uid) {
        throw new Error('Cannot report yourself.');
      }
      if (cleanReason.length < 2) {
        throw new Error('Select or describe a reason for reporting.');
      }

      const reportId = generateTxGroupId('RRPT');
      const pairId = payload.pairId || getCanonicalRivalPairId(user.uid, cleanTarget);
      try {
        await setDoc(doc(db, 'rival_reports', reportId), {
          id: reportId,
          reporterUid: user.uid,
          reporterName: currentUserDisplayName,
          targetUid: cleanTarget,
          targetName: clampStr(payload.targetName || 'Player', 80) || 'Player',
          pairId: clampStr(pairId, 128),
          reason: cleanReason,
          details: clampStr(payload.details || '', 300),
          status: 'Open',
          resolutionNote: '',
          reviewedBy: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        showToast('Report submitted to DeeNex moderation team.', 'success');
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `rival_reports/${reportId}`);
      }
    },
    [user, currentUserDisplayName, showToast],
  );

  const updateRivalNotificationPrefs = useCallback(
    async (
      updates: Partial<
        Pick<
          NotificationPreference,
          'rivalRequests' | 'rivalAccepted' | 'rivalOvertakes' | 'rivalRankUps' | 'rivalH2h'
        >
      >,
    ) => {
      if (!user) throw new Error('Sign in required.');
      const prefRef = doc(db, 'users', user.uid, 'private', 'preferences');
      const base: NotificationPreference = {
        userId: user.uid,
        pushEnabled: notificationPref ? notificationPref.pushEnabled : true,
        leadMinutes: notificationPref ? notificationPref.leadMinutes : 5,
        rivalRequests: notificationPref?.rivalRequests ?? true,
        rivalAccepted: notificationPref?.rivalAccepted ?? true,
        rivalOvertakes: notificationPref?.rivalOvertakes ?? true,
        rivalRankUps: notificationPref?.rivalRankUps ?? true,
        rivalH2h: notificationPref?.rivalH2h ?? true,
      };
      try {
        await setDoc(prefRef, {
          ...base,
          ...updates,
          updatedAt: serverTimestamp(),
        });
        showToast('Rival alert preferences saved.', 'success');
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}/private/preferences`);
      }
    },
    [user, notificationPref, showToast],
  );

  const adminResolveRivalReport = useCallback(
    async (reportId: string, status: RivalReport['status'], resolutionNote: string) => {
      if (!user || !isAdmin) throw new Error('Admin authorization required.');
      const repRef = doc(db, 'rival_reports', reportId);
      const cleanNote = clampStr(resolutionNote || `Marked ${status} by Admin`, 240);
      try {
        const snap = await getDoc(repRef);
        if (!snap.exists()) throw new Error('Report not found.');
        const rep = snap.data() as RivalReport;
        const batch = writeBatch(db);
        batch.update(repRef, {
          status,
          resolutionNote: cleanNote,
          reviewedBy: user.uid,
          updatedAt: serverTimestamp(),
        });
        const auditId = generateTxGroupId('RMDR');
        batch.set(doc(db, 'admin_logs', auditId), {
          id: auditId,
          adminUid: user.uid,
          adminName: currentUserDisplayName,
          targetUserId: rep.targetUid,
          targetUserName: clampStr(rep.targetName, 80) || 'Player',
          action: `ResolveRivalReport:${status}`,
          category: 'RivalModeration',
          amount: 0,
          balanceBefore: 0,
          balanceAfter: 0,
          referenceId: reportId,
          note: cleanNote.slice(0, 200),
          createdAt: serverTimestamp(),
        });
        await batch.commit();
        showToast(`Rival report updated to ${status}.`, 'success');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `rival_reports/${reportId}`);
      }
    },
    [user, isAdmin, currentUserDisplayName, showToast],
  );

  const adminRemoveRivalry = useCallback(
    async (pairId: string, reason: string) => {
      if (!user || !isAdmin) throw new Error('Admin authorization required.');
      const cleanReason = clampStr(reason || 'Removed by Admin moderation review', 200);
      const rivalryRef = doc(db, 'rivalries', pairId);
      const reqRef = doc(db, 'rival_requests', pairId);

      try {
        await runTransaction(db, async (tx) => {
          const [rivSnap, reqSnap] = await Promise.all([tx.get(rivalryRef), tx.get(reqRef)]);
          if (!rivSnap.exists()) throw new Error('Rivalry no longer exists.');
          const riv = rivSnap.data() as RivalRelationship;
          const rosterARef = doc(db, 'rival_rosters', riv.userA);
          const rosterBRef = doc(db, 'rival_rosters', riv.userB);
          const [rosterASnap, rosterBSnap] = await Promise.all([
            tx.get(rosterARef),
            tx.get(rosterBRef),
          ]);

          if (rosterASnap.exists()) {
            const listA = ((rosterASnap.data() as RivalRoster).activeRivalUids || []).filter(
              (id) => id !== riv.userB,
            );
            tx.update(rosterARef, {
              activeRivalUids: listA,
              activeCount: listA.length,
              lastAction: 'admin',
              lastPairId: pairId,
              updatedAt: serverTimestamp(),
            });
          }
          if (rosterBSnap.exists()) {
            const listB = ((rosterBSnap.data() as RivalRoster).activeRivalUids || []).filter(
              (id) => id !== riv.userA,
            );
            tx.update(rosterBRef, {
              activeRivalUids: listB,
              activeCount: listB.length,
              lastAction: 'admin',
              lastPairId: pairId,
              updatedAt: serverTimestamp(),
            });
          }
          if (reqSnap.exists() && (reqSnap.data() as RivalRequest).status === 'Accepted') {
            tx.update(reqRef, {
              status: 'Removed',
              updatedAt: serverTimestamp(),
            });
          }
          tx.delete(rivalryRef);

          const auditId = generateTxGroupId('RMRM');
          tx.set(doc(db, 'admin_logs', auditId), {
            id: auditId,
            adminUid: user.uid,
            adminName: currentUserDisplayName,
            targetUserId: riv.userA,
            targetUserName: clampStr(`${riv.userAName} vs ${riv.userBName}`, 80) || 'Rivalry',
            action: 'AdminRemoveRivalry',
            category: 'RivalModeration',
            amount: 0,
            balanceBefore: 0,
            balanceAfter: 0,
            referenceId: pairId,
            note: cleanReason,
            createdAt: serverTimestamp(),
          });
        });
        showToast('Rivalry removed and action logged.', 'info');
      } catch (err) {
        if (err instanceof Error && !err.message.includes('Missing or insufficient permissions')) {
          throw err;
        }
        handleFirestoreError(err, OperationType.DELETE, `rivalries/${pairId}`);
      }
    },
    [user, isAdmin, currentUserDisplayName, showToast],
  );

  return (
    <ArenaContext.Provider
      value={{
        user,
        authReady,
        isAdmin,
        userProfile,
        walletAccount,
        walletBalance,
        walletTransactions,
        ledgerTransactions,
        paymentSessions,
        withdrawalRequests,
        walletNotifications,
        adminWalletLogs,
        adminAuditLogs,
        securityEvents,
        allWallets,
        allLedgerTransactions,
        allPaymentSessions,
        allWithdrawalRequests,
        userContact,
        notificationPref,
        matchReminders,
        activeMatchAlert,
        activeBroadcastAlert,
        pushPermission,
        tournaments,
        myRegistrations,
        roomCredentialsByTournament,
        results,
        announcements,
        allRegistrations,
        allUsers,
        userEmailsByUid,
        usersLoading,
        usersError,
        refreshAdminUsers,
        adminUids,
        dataLoading,
        authBusy,
        toast,
        showToast,
        signInWithGoogle,
        logout,
        enablePushReminders,
        disablePushReminders,
        sendTestPushReminder,
        dismissMatchReminder,
        dismissBroadcastAlert,
        createDemoPaymentSession,
        submitDemoSessionForVerification,
        expirePaymentSession,
        adminConfirmDemoSession,
        adminRejectDemoSession,
        lookupPaymentRecipient,
        sendDnexCoins,
        submitWithdrawalSimulation,
        cancelWithdrawalSimulation,
        adminProcessWithdrawal,
        adminToggleWalletFreeze,
        markWalletNotificationRead,
        markAllWalletNotificationsRead,
        adminUpdatePlayerCoins,
        deletePlayerAccount,
        registerForTournament,
        updateUserProfile,
        fetchRoomCredentials,
        saveTournament,
        deleteTournament,
        deleteAllRunningTournaments,
        setTournamentStatus,
        saveRoomCredentials,
        toggleRoomVisibility,
        updateRegistrationStatus,
        sendAnnouncement,
        deleteAnnouncement,
        declareTournamentResult,
        updateWinnerPayoutStatus,
        toggleUserBan,
        setUserAdminAccess,
        seedStarterData,
        rankProfiles,
        myRankProfile,
        ratingHistory,
        allRatingHistory,
        rankHistory,
        seasons,
        activeSeason,
        seasonSnapshots,
        rankConfig,
        matchVerifications,
        rankAuditLogs,
        activeRankUpModal,
        dismissRankUpModal,
        equipRankCosmetic,
        saveRankConfig,
        processVerifiedTournamentRating,
        updateMatchVerificationStatus,
        adminAdjustPlayerRating,
        adminGrantLegendException,
        createOrUpdateSeason,
        closeSeasonAndSoftReset,
        referralConfig,
        myReferralCode,
        myReferrals,
        myReferredBy,
        referralTransactions,
        allReferrals,
        allReferralTransactions,
        missions,
        myMissionProgress,
        myMissionClaims,
        allMissionProgress,
        allMissionClaims,
        evaluatedMissions,
        playerXp,
        playerLevelInfo,
        claimMissionReward,
        saveReferralConfig,
        adminVerifyAndCreditReferral,
        adminRejectReferral,
        adminManualReferralAdjustment,
        adminSaveMission,
        adminToggleMissionActive,
        adminDeleteMission,
        adminSeedDefaultMissions,
        adminMarkMissionProgressComplete,
        myRivalRoster,
        myRivalRequests,
        myRivalries,
        allActiveRivalries,
        myRivalMatchRecords,
        allVerifiedRivalMatchRecords,
        myRivalBlocks,
        myRivalReports,
        rivalPlayerDirCache,
        allAdminRivalries,
        allAdminRivalReports,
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
        adminResolveRivalReport,
        adminRemoveRivalry,
      }}
    >
      {children}
    </ArenaContext.Provider>
  );
};
