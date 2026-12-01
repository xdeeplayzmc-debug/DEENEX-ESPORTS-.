import { Timestamp } from 'firebase/firestore';

export type TournamentMode = 'SOLO' | 'DUO' | 'SQUAD';
export type TournamentStatus = 'Upcoming' | 'Live' | 'Completed';
export type RegistrationStatus = 'Pending' | 'Approved' | 'Rejected';
export type PayoutStatus = 'Pending' | 'Paid';
export type AppTab =
  | 'home'
  | 'register'
  | 'wallet'
  | 'lobby'
  | 'rewards'
  | 'profile'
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
  | 'WithdrawalRefund';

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
  | 'AdminCorrection';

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
  category: 'DemoCredit' | 'WithdrawalSim' | 'WalletAdjustment' | 'WalletStatus' | 'Security';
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
  | 'security_warning';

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
