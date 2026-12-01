import {
  LedgerTransactionStatus,
  LedgerTransactionType,
  PaymentSessionStatus,
  SecurityEventType,
  WalletStatus,
} from '../types';

export const DNEX_CURRENCY_NAME = 'DNex Coins' as const;
export const DEMO_QR_DURATION_SECONDS = 120; // 2 minutes
export const TX_RATE_LIMIT_MS = 3000;
export const MAX_TRANSFER_COINS = 100000;
export const MAX_SESSION_COINS = 100000;
export const MAX_WITHDRAW_COINS = 1000000;

export function normalizeHandleKey(raw: string): string {
  const cleaned = (raw || '')
    .trim()
    .replace(/^@+/, '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  return cleaned;
}

export function isValidIdString(id: string): boolean {
  return typeof id === 'string' && id.length >= 1 && id.length <= 128 && /^[a-zA-Z0-9_-]+$/.test(id);
}

export function isValidTestMobileNumber(raw: string): boolean {
  const digits = (raw || '').replace(/[\s()-]/g, '').replace(/^\+/, '');
  return /^[0-9]{8,15}$/.test(digits);
}

export function cleanTestMobileDigits(raw: string): string {
  return (raw || '').replace(/\D/g, '').slice(0, 15);
}

export function validateCoinAmount(
  amount: unknown,
  maxAmount = MAX_TRANSFER_COINS,
): { ok: boolean; value: number; reason?: string } {
  if (typeof amount !== 'number' && typeof amount !== 'string') {
    return { ok: false, value: 0, reason: 'Invalid transaction amount.' };
  }
  const num = Number(amount);
  if (!Number.isFinite(num) || Number.isNaN(num)) {
    return { ok: false, value: 0, reason: 'Transaction amount must be a valid number.' };
  }
  if (!Number.isInteger(num)) {
    return { ok: false, value: 0, reason: 'DNex Coins amount must be a whole number.' };
  }
  if (num < 1) {
    return { ok: false, value: 0, reason: 'Amount must be at least 1 DNex Coin.' };
  }
  if (num > maxAmount) {
    return {
      ok: false,
      value: 0,
      reason: `Amount cannot exceed ${maxAmount.toLocaleString()} DNex Coins per transaction.`,
    };
  }
  return { ok: true, value: num };
}

export function generateTxGroupId(prefix = 'DNXTX'): string {
  const ts = Date.now().toString(36).toUpperCase();
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `${prefix}_${ts}_${rand}`;
}

export function generateSessionCode(): string {
  const ts = Date.now().toString(36).toUpperCase().slice(-5);
  const rand = Math.random().toString(36).slice(2, 7).toUpperCase();
  return `SES-${ts}${rand}`;
}

export function generateWithdrawalCode(): string {
  const ts = Date.now().toString(36).toUpperCase().slice(-5);
  const rand = Math.random().toString(36).slice(2, 7).toUpperCase();
  return `WDR-${ts}${rand}`;
}

export function buildDemoQrPayload(params: {
  sessionCode: string;
  transactionId: string;
  userId: string;
  amount: number;
  expiresAtMs: number;
}): string {
  // Strictly non-payable internal demo credit URI (never UPI / banking URI)
  return `DEENEX-DEMO-CREDIT://NON-PAYABLE?sid=${encodeURIComponent(params.sessionCode)}&tx=${encodeURIComponent(params.transactionId)}&uid=${encodeURIComponent(params.userId)}&amt=${params.amount}&exp=${params.expiresAtMs}&mode=DEMO_ONLY`;
}

export function formatCountdownMmSs(remainingMs: number): string {
  const totalSeconds = Math.max(0, Math.ceil(remainingMs / 1000));
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export interface ValidationDecision {
  ok: boolean;
  eventType?: SecurityEventType;
  reason?: string;
}

export function canConfirmDemoSession(
  session: { status: PaymentSessionStatus; expiresAtMs: number },
  nowMs: number,
): ValidationDecision {
  if (session.status === 'Confirmed') {
    return {
      ok: false,
      eventType: 'DuplicateTransaction',
      reason: 'Double credit blocked: this demo payment session was already confirmed.',
    };
  }
  if (session.status === 'Rejected') {
    return {
      ok: false,
      eventType: 'SuspiciousActivity',
      reason: 'Rejected demo payment sessions cannot be confirmed.',
    };
  }
  if (session.status === 'Expired' || nowMs > session.expiresAtMs) {
    return {
      ok: false,
      eventType: 'ExpiredSession',
      reason: 'Session Expired — Try Again. Expired QR sessions cannot be credited.',
    };
  }
  return { ok: true };
}

export function validateTransferOperation(params: {
  senderUid: string;
  recipientUid: string;
  senderStatus: WalletStatus;
  recipientStatus: WalletStatus;
  senderBanned: boolean;
  recipientBanned: boolean;
  senderBalance: number;
  amount: unknown;
  lastTxAtMs: number;
  nowMs: number;
  knownIdempotencyKeys: Set<string>;
  idempotencyKey: string;
}): ValidationDecision {
  if (!params.senderUid || !params.recipientUid) {
    return {
      ok: false,
      eventType: 'UnauthorizedAccess',
      reason: 'Both sender and recipient accounts are required.',
    };
  }
  if (params.senderUid === params.recipientUid) {
    return {
      ok: false,
      eventType: 'SuspiciousActivity',
      reason: 'You cannot send DNex Coins to your own wallet.',
    };
  }
  if (params.senderBanned || params.recipientBanned) {
    return {
      ok: false,
      eventType: 'UnauthorizedAccess',
      reason: 'Suspended accounts cannot send or receive DNex Coins.',
    };
  }
  if (params.senderStatus === 'Frozen') {
    return {
      ok: false,
      eventType: 'UnauthorizedAccess',
      reason: 'Your DNex Coins wallet is frozen by an administrator.',
    };
  }
  if (params.recipientStatus === 'Frozen') {
    return {
      ok: false,
      eventType: 'UnauthorizedAccess',
      reason: 'Recipient wallet is currently frozen and cannot accept transfers.',
    };
  }

  const amtCheck = validateCoinAmount(params.amount, MAX_TRANSFER_COINS);
  if (!amtCheck.ok) {
    return {
      ok: false,
      eventType: Number(params.amount) < 0 ? 'NegativeBalanceAttempt' : 'InvalidAmount',
      reason: amtCheck.reason || 'Invalid transfer amount.',
    };
  }

  if (params.knownIdempotencyKeys.has(params.idempotencyKey)) {
    return {
      ok: false,
      eventType: 'DuplicateTransaction',
      reason: 'Duplicate transaction blocked by idempotency protection.',
    };
  }

  if (params.lastTxAtMs > 0 && params.nowMs - params.lastTxAtMs < TX_RATE_LIMIT_MS) {
    return {
      ok: false,
      eventType: 'RateLimitExceeded',
      reason: 'Rate limit active: please wait 3 seconds between DNex Coins transfers.',
    };
  }

  if (params.senderBalance < amtCheck.value) {
    return {
      ok: false,
      eventType: 'NegativeBalanceAttempt',
      reason: `Insufficient balance (${params.senderBalance.toLocaleString()} DNex Coins available). Negative balances are strictly blocked.`,
    };
  }

  return { ok: true };
}

export function validateWithdrawalRequestOperation(params: {
  userId: string;
  walletStatus: WalletStatus;
  isBanned: boolean;
  availableBalance: number;
  amount: unknown;
  testMobileNumber: string;
  knownIdempotencyKeys: Set<string>;
  idempotencyKey: string;
}): ValidationDecision {
  if (!params.userId) {
    return {
      ok: false,
      eventType: 'UnauthorizedAccess',
      reason: 'Authentication required to submit a withdrawal simulation.',
    };
  }
  if (params.isBanned || params.walletStatus === 'Frozen') {
    return {
      ok: false,
      eventType: 'UnauthorizedAccess',
      reason: 'Wallet is frozen or account suspended.',
    };
  }
  if (params.knownIdempotencyKeys.has(params.idempotencyKey)) {
    return {
      ok: false,
      eventType: 'DuplicateTransaction',
      reason: 'Duplicate withdrawal simulation blocked.',
    };
  }
  const amtCheck = validateCoinAmount(params.amount, MAX_WITHDRAW_COINS);
  if (!amtCheck.ok) {
    return {
      ok: false,
      eventType: Number(params.amount) < 0 ? 'NegativeBalanceAttempt' : 'InvalidAmount',
      reason: amtCheck.reason,
    };
  }
  if (!isValidTestMobileNumber(params.testMobileNumber)) {
    return {
      ok: false,
      eventType: 'InvalidAmount',
      reason: 'Enter a valid 8–15 digit TEST mobile number (simulation only).',
    };
  }
  if (params.availableBalance < amtCheck.value) {
    return {
      ok: false,
      eventType: 'NegativeBalanceAttempt',
      reason: `Cannot request ${amtCheck.value.toLocaleString()} DNex Coins — available balance is ${params.availableBalance.toLocaleString()} DNex Coins.`,
    };
  }
  return { ok: true };
}

export function validateTransactionStatusTransition(
  type: LedgerTransactionType,
  currentStatus: LedgerTransactionStatus,
  nextStatus: LedgerTransactionStatus,
  actor: 'user' | 'admin',
): ValidationDecision {
  const validStatuses: LedgerTransactionStatus[] = [
    'Completed',
    'Pending',
    'Failed',
    'Rejected',
    'Cancelled',
    'Expired',
  ];
  if (!validStatuses.includes(nextStatus)) {
    return {
      ok: false,
      eventType: 'SuspiciousActivity',
      reason: `Unsupported transaction status: ${String(nextStatus)}`,
    };
  }
  if (currentStatus !== 'Pending') {
    return {
      ok: false,
      eventType: 'SuspiciousActivity',
      reason: `Immutable ledger: transactions in status "${currentStatus}" cannot be modified.`,
    };
  }
  if (type !== 'WithdrawalSim') {
    return {
      ok: false,
      eventType: 'SuspiciousActivity',
      reason: `Transaction type "${type}" cannot change status after creation.`,
    };
  }
  if (actor === 'user') {
    if (nextStatus !== 'Cancelled') {
      return {
        ok: false,
        eventType: 'UnauthorizedAccess',
        reason: 'Players can only cancel their own Pending withdrawal simulation.',
      };
    }
    return { ok: true };
  }
  if (nextStatus === 'Completed' || nextStatus === 'Rejected' || nextStatus === 'Cancelled') {
    return { ok: true };
  }
  return {
    ok: false,
    eventType: 'SuspiciousActivity',
    reason: `Invalid transition from Pending to ${nextStatus}.`,
  };
}

export function canReadWalletRecord(
  requesterUid: string | null,
  targetUid: string,
  requesterIsAdmin: boolean,
): boolean {
  if (!requesterUid) return false;
  return requesterUid === targetUid || requesterIsAdmin;
}

export function isAuthorizedAdmin(params: {
  emailVerified: boolean;
  email: string | null;
  primaryAdminEmail: string;
  hasAdminRegistryDoc: boolean;
}): boolean {
  if (!params.emailVerified) return false;
  if (params.email === params.primaryAdminEmail) return true;
  return params.hasAdminRegistryDoc;
}
