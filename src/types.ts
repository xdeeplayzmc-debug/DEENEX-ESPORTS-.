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
  | 'Adjustment';

export type AdminWalletAction = 'AdminCredit' | 'AdminCorrection';

export interface UserProfile {
  uid: string;
  displayName: string;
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
