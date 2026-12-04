import { Timestamp } from 'firebase/firestore';

export type TournamentMode = 'SOLO' | 'DUO' | 'SQUAD';
export type TournamentStatus = 'Upcoming' | 'Live' | 'Completed';
export type RegistrationStatus = 'Pending' | 'Approved' | 'Rejected';
export type PayoutStatus = 'Pending' | 'Paid';
export type AppTab =
  | 'home'
  | 'register'
  | 'wallet'
  | 'ranks'
  | 'rivals'
  | 'lobby'
  | 'rewards'
  | 'profile'
  | 'referrals'
  | 'missions'
  | 'guidelines'
  | 'admin';

export type WalletTxType =
  | 'EntryFee'
  | 'MatchReward'
  | 'Refund'
  | 'AdminCredit'
  | 'AdminCorrection'
  | 'Prize'
  | 'Adjustment'
  | 'DemoCredit'
  | 'TransferSent'
  | 'TransferReceived'
  | 'WithdrawalSim'
  | 'WithdrawalRefund'
  | 'ReferralReward'
  | 'MissionReward';

export type LedgerTransactionType =
  | 'DemoCredit'
  | 'TransferSent'
  | 'TransferReceived'
  | 'WithdrawalSim'
  | 'WithdrawalRefund'
  | 'EntryFee'
  | 'MatchReward'
  | 'Refund'
  | 'AdminCredit'
  | 'AdminCorrection'
  | 'ReferralReward'
  | 'MissionReward';

export type LedgerTransactionStatus =
  | 'Completed'
  | 'Pending'
  | 'Failed'
  | 'Rejected'
  | 'Cancelled'
  | 'Expired';

export type WalletStatus = 'Active' | 'Frozen';

export type PaymentSessionStatus =
  | 'Active'
  | 'PendingVerification'
  | 'Confirmed'
  | 'Expired'
  | 'Rejected';

export type WithdrawalRequestStatus =
  | 'Pending'
  | 'Approved'
  | 'Rejected'
  | 'Cancelled';

export type SecurityEventType =
  | 'DuplicateTransaction'
  | 'ExpiredSession'
  | 'RateLimitExceeded'
  | 'NegativeBalanceAttempt'
  | 'InvalidAmount'
  | 'UnauthorizedAccess'
  | 'SuspiciousActivity'
  | 'RepeatedSessionSpam';

export type SecuritySeverity = 'Low' | 'Medium' | 'High' | 'Critical';

export type AdminWalletAction = 'AdminCredit' | 'AdminCorrection';

export interface UserProfile {
  uid: string;
  displayName: string;
  username?: string;
  ign: string;
  ffUid: string;
  photoURL: string;
  walletBalance: number;
  totalJoined: number;
  totalWins: number;
  totalEarnings: number;
  isBanned: boolean;
  referralCode?: string;
  referredByUid?: string;
  referredByCode?: string;
  xp?: number;
  level?: number;
  lastMissionClaimId?: string;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface WalletAccount {
  userId: string;
  currency: 'DNex Coins';
  balance: number;
  totalCreditsReceived: number;
  totalCreditsSpent: number;
  status: WalletStatus;
  lastTxId?: string;
  lastTxAt?: Timestamp | unknown;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface LedgerTransaction {
  id: string;
  txGroupId: string;
  idempotencyKey: string;
  userId: string;
  userName: string;
  counterpartyId: string;
  counterpartyName: string;
  type: LedgerTransactionType;
  direction: 'credit' | 'debit' | 'neutral';
  amount: number;
  balanceBefore: number;
  balanceAfter: number;
  status: LedgerTransactionStatus;
  description: string;
  sessionId: string;
  referenceId: string;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface PaymentSession {
  id: string;
  sessionCode: string;
  transactionId: string;
  userId: string;
  userName: string;
  amount: number;
  qrPayload: string;
  status: PaymentSessionStatus;
  expiresAtMs: number;
  durationSeconds: number;
  confirmedBy: string;
  confirmedAt?: Timestamp | unknown;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface WithdrawalRequest {
  id: string;
  requestCode: string;
  userId: string;
  userName: string;
  amount: number;
  testMobileNumber: string;
  status: WithdrawalRequestStatus;
  simulationNote: string;
  reviewedBy: string;
  reviewedAt?: Timestamp | unknown;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface AdminAuditLog {
  id: string;
  adminUid: string;
  adminName: string;
  targetUserId: string;
  targetUserName: string;
  action: string;
  category:
    | 'DemoCredit'
    | 'WithdrawalSim'
    | 'WalletAdjustment'
    | 'WalletStatus'
    | 'Security'
    | 'RankAdjustment'
    | 'SeasonReset'
    | 'LegendException'
    | 'ReferralAdjustment'
    | 'MissionAdjustment'
    | 'RivalModeration';
  amount: number;
  balanceBefore: number;
  balanceAfter: number;
  referenceId: string;
  note: string;
  createdAt?: Timestamp | unknown;
}

export interface SecurityEvent {
  id: string;
  userId: string;
  userName: string;
  eventType: SecurityEventType;
  severity: SecuritySeverity;
  reason: string;
  referenceId: string;
  amountAttempted: number;
  blocked: boolean;
  createdAt?: Timestamp | unknown;
}

export interface PlayerDirectoryEntry {
  uid: string;
  playerCode?: string;
  username: string;
  ign: string;
  displayName: string;
  photoURL: string;
  isBanned: boolean;
  updatedAt?: Timestamp | unknown;
}

export type WalletNotificationCategory =
  | 'demo_credit_added'
  | 'payment_sent'
  | 'payment_received'
  | 'payment_failed'
  | 'withdrawal_submitted'
  | 'withdrawal_approved'
  | 'withdrawal_rejected'
  | 'qr_expired'
  | 'security_warning'
  | 'rank_up'
  | 'rank_update'
  | 'referral_reward'
  | 'mission_reward'
  | 'rival_request'
  | 'rival_accepted'
  | 'rival_overtake'
  | 'rival_rank_up'
  | 'rival_h2h_result';

export interface UserWalletNotification {
  id: string;
  userId: string;
  category: WalletNotificationCategory;
  title: string;
  message: string;
  referenceId: string;
  read: boolean;
  createdAt?: Timestamp | unknown;
}

export interface WalletTransaction {
  id: string;
  userId: string;
  type: WalletTxType;
  amount: number;
  balanceAfter: number;
  title: string;
  referenceId: string;
  createdAt?: Timestamp | unknown;
}

export interface AdminWalletLog {
  id: string;
  targetUserId: string;
  targetUserName: string;
  targetFfUid: string;
  adminUid: string;
  adminName: string;
  action: AdminWalletAction;
  amount: number;
  balanceBefore: number;
  balanceAfter: number;
  note: string;
  createdAt?: Timestamp | unknown;
}

export interface UserPrivateContact {
  userId: string;
  email: string;
  phone: string;
  updatedAt?: Timestamp | unknown;
}

export interface Tournament {
  id: string;
  title: string;
  mode: TournamentMode;
  mapName: string;
  bannerUrl: string;
  matchDate: string;
  matchTime: string;
  startTimestamp: number;
  entryFee: number;
  prizePool: number;
  perKill?: number;
  totalSlots: number;
  registeredCount: number;
  status: TournamentStatus;
  featured: boolean;
  roomVisible?: boolean;
  roomRevealAt?: number;
  instructions: string;
  rules: string;
  createdBy: string;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface RoomCredential {
  tournamentId: string;
  roomId: string;
  roomPassword: string;
  isVisible?: boolean;
  revealAt?: number;
  updatedBy: string;
  updatedAt?: Timestamp | unknown;
}

export interface Registration {
  id?: string;
  registrationCode: string;
  tournamentId: string;
  tournamentTitle: string;
  userId: string;
  playerName: string;
  ffUid: string;
  ign: string;
  mobileNumber: string;
  mode: TournamentMode;
  teamName: string;
  teammateUids: string[];
  entryFeePaid: number;
  status: RegistrationStatus;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface WinnerPlacement {
  ign: string;
  ffUid: string;
  teamName: string;
  prizeAmount: number;
  kills?: number;
  perKillEarnings?: number;
  payoutStatus: PayoutStatus;
  userId: string;
}

export interface KillRewardEntry {
  userId: string;
  ign: string;
  ffUid: string;
  kills: number;
  perKillEarnings: number;
}

export interface TournamentResult {
  id: string;
  tournamentId: string;
  tournamentName: string;
  mode: TournamentMode;
  matchDate: string;
  totalPrizePool: number;
  firstPlace: WinnerPlacement;
  secondPlace: WinnerPlacement;
  thirdPlace: WinnerPlacement;
  killRewards?: KillRewardEntry[];
  declaredBy: string;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface Announcement {
  id: string;
  title: string;
  message: string;
  tournamentId: string;
  tournamentTitle: string;
  priority: 'Normal' | 'Urgent';
  createdBy: string;
  createdAt?: Timestamp | unknown;
}

export interface NotificationPreference {
  userId: string;
  pushEnabled: boolean;
  leadMinutes: number;
  rivalRequests?: boolean;
  rivalAccepted?: boolean;
  rivalOvertakes?: boolean;
  rivalRankUps?: boolean;
  rivalH2h?: boolean;
  updatedAt?: Timestamp | unknown;
}

export type ReminderStatus = 'Scheduled' | 'Sent' | 'Dismissed';

export interface MatchReminder {
  id: string;
  userId: string;
  tournamentId: string;
  tournamentTitle: string;
  matchStartTimestamp: number;
  leadMinutes: number;
  channel: 'push' | 'in_app';
  status: ReminderStatus;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

// ==========================================
// DEENEX ESPORTS COMPETITIVE RANK SYSTEM
// ==========================================

export type RankTier =
  | 'IRON'
  | 'BRONZE'
  | 'SILVER'
  | 'GOLD'
  | 'PLATINUM'
  | 'DIAMOND'
  | 'MASTER'
  | 'GRANDMASTER'
  | 'CHALLENGER'
  | 'DEENEX_LEGEND';

export type RankDivision = 'V' | 'IV' | 'III' | 'II' | 'I' | '';

export type VerificationStatus = 'Pending' | 'Verified' | 'Disputed' | 'Invalidated';

export type LeaderboardPeriod = 'Global' | 'Weekly' | 'Monthly' | 'Seasonal';

export interface RankConfig {
  id: string;
  firstPlaceDelta: number;
  secondPlaceDelta: number;
  thirdPlaceDelta: number;
  participationDelta: number;
  matchWinBonus: number;
  verifiedLossDelta: number;
  mvpBonus: number;
  killPointDelta: number;
  maxKillBonusPerMatch: number;
  legendMinDr: number;
  legendMinTournaments: number;
  legendActiveWindowDays: number;
  legendMaxSlots: number;
  softResetKeepRatio: number;
  softResetBaseDr: number;
  updatedBy: string;
  updatedAt?: Timestamp | unknown;
}

export interface RankProfile {
  uid: string;
  displayName: string;
  ign: string;
  username: string;
  photoURL: string;
  dr: number;
  tier: RankTier;
  division: RankDivision;
  highestDr: number;
  highestTier: RankTier;
  highestDivision: RankDivision;
  seasonId: string;
  weeklyDrDelta: number;
  weeklyKey: string;
  monthlyDrDelta: number;
  monthlyKey: string;
  seasonDr: number;
  verifiedTournaments: number;
  verifiedWins: number;
  verifiedMvps: number;
  lifetimeTournaments: number;
  lifetimeWins: number;
  lifetimeMvps: number;
  isLegendEligible: boolean;
  legendRankPosition: number; // 1..100 when in Top 100 DEENEX_LEGEND, else 0
  legendExceptionGranted: boolean;
  equippedFrame: string;
  equippedNameplate: string;
  equippedBadge: string;
  unlockedFrames: string[];
  unlockedNameplates: string[];
  unlockedBadges: string[];
  seasonalBadges: string[];
  isBanned: boolean;
  lastMatchVerifiedAtMs: number;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export type RatingEventType =
  | 'TournamentPlacement'
  | 'MatchWin'
  | 'VerifiedLoss'
  | 'MvpBonus'
  | 'DisputeAdjustment'
  | 'AdminCorrection'
  | 'SeasonSoftReset'
  | 'LegendException';

export interface RatingHistoryEntry {
  id: string;
  idempotencyKey: string;
  userId: string;
  userName: string;
  tournamentId: string;
  tournamentTitle: string;
  seasonId: string;
  eventType: RatingEventType;
  drBefore: number;
  drDelta: number;
  drAfter: number;
  tierBefore: RankTier;
  divisionBefore: RankDivision;
  tierAfter: RankTier;
  divisionAfter: RankDivision;
  placementRank: number;
  isMvp: boolean;
  kills: number;
  verifiedBy: string;
  note: string;
  createdAt?: Timestamp | unknown;
}

export interface RankHistoryEntry {
  id: string;
  userId: string;
  seasonId: string;
  previousTier: RankTier;
  previousDivision: RankDivision;
  newTier: RankTier;
  newDivision: RankDivision;
  drAtTransition: number;
  reason: string;
  referenceId: string;
  createdAt?: Timestamp | unknown;
}

export interface MatchParticipantRatingPayload {
  userId: string;
  ign: string;
  ffUid: string;
  placement: number; // 1, 2, 3, or 0 for participant
  wonMatch: boolean;
  lostMatch: boolean;
  kills: number;
  isMvp: boolean;
  drDelta: number;
}

export interface MatchResultVerification {
  id: string; // tournamentId
  tournamentId: string;
  tournamentTitle: string;
  seasonId: string;
  status: VerificationStatus;
  mvpUserId: string;
  mvpIgn: string;
  disputeReason: string;
  participants: MatchParticipantRatingPayload[];
  processedBy: string;
  processedAtMs: number;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface SeasonRecord {
  id: string;
  name: string;
  seasonNumber: number;
  status: 'Active' | 'Upcoming' | 'Ended';
  startDate: string;
  endDate: string;
  badgeId: string;
  badgeLabel: string;
  softResetCompleted: boolean;
  createdBy: string;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface SeasonSnapshot {
  id: string; // `${seasonId}_${userId}`
  seasonId: string;
  seasonName: string;
  userId: string;
  displayName: string;
  ign: string;
  finalDr: number;
  finalTier: RankTier;
  finalDivision: RankDivision;
  finalRankPosition: number;
  verifiedTournaments: number;
  verifiedWins: number;
  badgeAwarded: string;
  createdAt?: Timestamp | unknown;
}

export interface RankAuditLog {
  id: string;
  adminUid: string;
  adminName: string;
  targetUserId: string;
  targetUserName: string;
  action: 'AdminRatingAdjustment' | 'LegendAuditedException' | 'DisputeResolution' | 'SeasonSoftReset' | 'ConfigUpdate';
  reason: string;
  drBefore: number;
  drAfter: number;
  tierBefore: RankTier;
  tierAfter: RankTier;
  referenceId: string;
  createdAt?: Timestamp | unknown;
}

// ==========================================
// DEENEX ESPORTS REFERRAL SYSTEM
// ==========================================

export type ReferralStatus = 'Pending' | 'Successful' | 'Rejected' | 'Expired';
export type ReferralAttributionSource = 'web_link' | 'pwa_link' | 'play_install_referrer';

export interface ReferralCodeClaim {
  code: string;
  ownerUid: string;
  ownerName: string;
  active: boolean;
  createdAt?: Timestamp | unknown;
}

export interface ReferralConfig {
  id: string; // 'default'
  rewardCoins: number;
  rewardXp: number;
  requireEmailVerified: boolean;
  requireProfileComplete: boolean;
  requireTournamentJoin: boolean;
  expiryWindowDays: number;
  maxDailyReferralsPerUser: number;
  isActive: boolean;
  updatedBy: string;
  updatedAt?: Timestamp | unknown;
}

export interface ReferralEligibilityChecks {
  emailVerified: boolean;
  profileCompleted: boolean;
  tournamentJoined: boolean;
}

export interface ReferralRecord {
  id: string; // referredUid — enforces 1 referral owner per new account
  referrerUid: string;
  referrerName: string;
  referrerCode: string;
  referredUid: string;
  referredName: string;
  referredIgn: string;
  status: ReferralStatus;
  attributionSource: ReferralAttributionSource;
  deviceFingerprintHash: string;
  eligibilityChecks: ReferralEligibilityChecks;
  rewardCoins: number;
  rewardXp: number;
  fraudFlag: boolean;
  fraudReason: string;
  expiresAtMs: number;
  verifiedBy: string;
  processedAtMs: number;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface ReferralTransaction {
  id: string; // ref_tx_{referredUid}
  idempotencyKey: string;
  referralId: string;
  referrerUid: string;
  referrerName: string;
  referredUid: string;
  referredName: string;
  coinsCredited: number;
  xpCredited: number;
  status: 'Completed' | 'Reversed';
  processedBy: string;
  note: string;
  createdAt?: Timestamp | unknown;
}

// ==========================================
// DEENEX ESPORTS DAILY & WEEKLY MISSIONS
// ==========================================

export type MissionFrequency = 'daily' | 'weekly';

export type MissionConditionType =
  | 'complete_profile'
  | 'join_tournament'
  | 'complete_verified_tournament'
  | 'win_verified_match'
  | 'refer_new_player';

export interface MissionDefinition {
  id: string;
  title: string;
  description: string;
  frequency: MissionFrequency;
  conditionType: MissionConditionType;
  targetCount: number;
  rewardCoins: number;
  rewardXp: number;
  rewardCosmeticId: string;
  rewardCosmeticLabel: string;
  iconKey: string;
  isActive: boolean;
  sortOrder: number;
  createdBy: string;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface MissionProgress {
  id: string; // {userId}_{missionId}_{periodKey}
  userId: string;
  missionId: string;
  frequency: MissionFrequency;
  periodKey: string;
  periodEpoch: number;
  progressCount: number;
  targetCount: number;
  completed: boolean;
  proofRefId: string;
  updatedAt?: Timestamp | unknown;
}

export interface MissionClaim {
  id: string; // mc_{userId}_{missionId}_{periodKey}
  idempotencyKey: string;
  userId: string;
  userName: string;
  missionId: string;
  missionTitle: string;
  frequency: MissionFrequency;
  conditionType: MissionConditionType;
  periodKey: string;
  periodEpoch: number;
  proofRefId: string;
  rewardCoins: number;
  rewardXp: number;
  rewardCosmeticId: string;
  rewardCosmeticLabel: string;
  claimedBy: string;
  createdAt?: Timestamp | unknown;
}

// ==========================================
// DEENEX ESPORTS RIVAL SYSTEM
// ==========================================

export type RivalRequestStatus = 'Pending' | 'Accepted' | 'Rejected' | 'Cancelled' | 'Removed';
export type RivalryStatus = 'Active';
export type RivalReportStatus = 'Open' | 'Investigating' | 'Resolved' | 'Dismissed';
export type RivalMatchOutcome = 'A_WIN' | 'B_WIN' | 'DRAW';

export interface RivalRoster {
  uid: string;
  activeRivalUids: string[];
  activeCount: number;
  lastAction: 'init' | 'accept' | 'remove' | 'admin';
  lastPairId: string;
  updatedAt?: Timestamp | unknown;
}

export interface RivalRequest {
  id: string; // canonical sorted pairId: `${minUid}__${maxUid}`
  senderUid: string;
  receiverUid: string;
  participants: string[];
  senderName: string;
  senderUsername: string;
  senderPhoto: string;
  receiverName: string;
  receiverUsername: string;
  receiverPhoto: string;
  status: RivalRequestStatus;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface RivalRelationship {
  id: string; // canonical sorted pairId: `${minUid}__${maxUid}`
  userA: string; // lexicographically smaller UID
  userB: string; // lexicographically larger UID
  participants: string[];
  userAName: string;
  userBName: string;
  winsA: number;
  winsB: number;
  draws: number;
  totalMatches: number;
  lastMatchAtMs: number;
  status: RivalryStatus;
  createdByRequestId: string;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface RivalMatchRecord {
  id: string; // `${tournamentId}__${pairId}`
  tournamentId: string;
  tournamentTitle: string;
  seasonId: string;
  pairId: string;
  userA: string;
  userB: string;
  participants: string[];
  userAName: string;
  userBName: string;
  placementA: number;
  placementB: number;
  killsA: number;
  killsB: number;
  winnerUid: string; // userA | userB | 'DRAW'
  outcome: RivalMatchOutcome;
  status: 'Verified' | 'Invalidated';
  verifiedBy: string;
  processedAtMs: number;
  createdAt?: Timestamp | unknown;
}

export interface RivalBlockRecord {
  id: string; // `${blockerUid}__${blockedUid}`
  blockerUid: string;
  blockedUid: string;
  blockedName: string;
  reason: string;
  createdAt?: Timestamp | unknown;
}

export interface RivalReport {
  id: string;
  reporterUid: string;
  reporterName: string;
  targetUid: string;
  targetName: string;
  pairId: string;
  reason: string;
  details: string;
  status: RivalReportStatus;
  resolutionNote: string;
  reviewedBy: string;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface RivalComparisonRow {
  key:
    | 'currentRank'
    | 'dr'
    | 'verifiedWins'
    | 'verifiedTournaments'
    | 'winRate'
    | 'seasonPerformance'
    | 'highestRank';
  label: string;
  selfDisplay: string;
  rivalDisplay: string;
  selfUnavailable: boolean;
  rivalUnavailable: boolean;
  advantage: 'self' | 'rival' | 'tie' | 'unavailable';
}

export interface RivalLeaderboardEntry {
  uid: string;
  displayName: string;
  ign: string;
  username: string;
  photoURL: string;
  playerCode: string;
  tier: RankTier | null;
  division: RankDivision;
  dr: number | null;
  rivalryScore: number;
  verifiedH2hWins: number;
  verifiedH2hMatches: number;
  activeRivalCount: number;
  activeRivalryStatus: 'Active' | 'Available';
}



