import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Ban,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Coins,
  Copy,
  FileSearch,
  History,
  Info,
  PlusCircle,
  QrCode,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Shield,
  ShieldCheck,
  Smartphone,
  Timer,
  Trophy,
  UserCheck,
  Wallet as WalletIcon,
  X,
  XCircle,
} from 'lucide-react';
import { ASSETS } from '../firebase';
import { useArena } from '../context/ArenaContext';
import {
  LedgerTransaction,
  LedgerTransactionStatus,
  LedgerTransactionType,
  PaymentSession,
  PlayerDirectoryEntry,
  WalletTransaction,
  WithdrawalRequest,
} from '../types';
import {
  MAX_SESSION_COINS,
  MAX_TRANSFER_COINS,
  MAX_WITHDRAW_COINS,
  cleanTestMobileDigits,
  formatCountdownMmSs,
  isValidTestMobileNumber,
  validateCoinAmount,
} from '../utils/walletEngine';
import { BannerImage } from './BannerImage';
import { DemoQrCode } from './DemoQrCode';

type WalletSubView = 'overview' | 'add' | 'pay' | 'withdraw' | 'history';

interface WalletViewProps {
  onGoToRegister: () => void;
  initialSubView?: WalletSubView;
  subViewKey?: number;
}

type DateRangePreset = 'all' | 'today' | '7d' | '30d';

interface DisplayTransaction {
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
  createdAtMs: number;
}

function extractTimestampMs(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'number' && Number.isFinite(ts)) return ts;
  if (typeof ts === 'object') {
    const maybe = ts as { toMillis?: () => number; seconds?: number };
    if (typeof maybe.toMillis === 'function') {
      try {
        return maybe.toMillis();
      } catch {
        return 0;
      }
    }
    if (typeof maybe.seconds === 'number') {
      return maybe.seconds * 1000;
    }
  }
  return 0;
}

function formatDateAndTime(ms: number): { dateStr: string; timeStr: string; isoDate: string } {
  if (!ms) {
    const now = new Date();
    return {
      dateStr: 'Pending sync',
      timeStr: '--:--',
      isoDate: now.toISOString().slice(0, 10),
    };
  }
  const dateObj = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  const isoDate = `${dateObj.getFullYear()}-${pad(dateObj.getMonth() + 1)}-${pad(dateObj.getDate())}`;
  try {
    const dateStr = new Intl.DateTimeFormat('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(dateObj);
    const timeStr = new Intl.DateTimeFormat('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    }).format(dateObj);
    return { dateStr, timeStr, isoDate };
  } catch {
    return { dateStr: dateObj.toLocaleDateString(), timeStr: dateObj.toLocaleTimeString(), isoDate };
  }
}

function mapLegacyType(type: WalletTransaction['type']): {
  ledgerType: LedgerTransactionType;
  direction: 'credit' | 'debit';
} {
  switch (type) {
    case 'EntryFee':
      return { ledgerType: 'EntryFee', direction: 'debit' };
    case 'AdminCorrection':
      return { ledgerType: 'AdminCorrection', direction: 'debit' };
    case 'Refund':
      return { ledgerType: 'Refund', direction: 'credit' };
    case 'DemoCredit':
      return { ledgerType: 'DemoCredit', direction: 'credit' };
    case 'TransferSent':
      return { ledgerType: 'TransferSent', direction: 'debit' };
    case 'TransferReceived':
      return { ledgerType: 'TransferReceived', direction: 'credit' };
    case 'WithdrawalSim':
      return { ledgerType: 'WithdrawalSim', direction: 'debit' };
    case 'WithdrawalRefund':
      return { ledgerType: 'WithdrawalRefund', direction: 'credit' };
    case 'AdminCredit':
    case 'Adjustment':
      return { ledgerType: 'AdminCredit', direction: 'credit' };
    case 'ReferralReward':
      return { ledgerType: 'ReferralReward', direction: 'credit' };
    case 'MissionReward':
      return { ledgerType: 'MissionReward', direction: 'credit' };
    case 'MatchReward':
    case 'Prize':
    default:
      return { ledgerType: 'MatchReward', direction: 'credit' };
  }
}

function getTypeLabel(type: LedgerTransactionType): string {
  switch (type) {
    case 'DemoCredit':
      return 'Demo Credit';
    case 'TransferSent':
      return 'Payment Sent';
    case 'TransferReceived':
      return 'Payment Received';
    case 'WithdrawalSim':
      return 'Withdrawal Sim';
    case 'WithdrawalRefund':
      return 'Withdrawal Refund';
    case 'EntryFee':
      return 'Match Entry';
    case 'MatchReward':
      return 'Match Reward';
    case 'Refund':
      return 'Entry Refund';
    case 'ReferralReward':
      return 'Referral Bonus';
    case 'MissionReward':
      return 'Mission Reward';
    case 'AdminCorrection':
      return 'Admin Correction';
    case 'AdminCredit':
    default:
      return 'Admin Credit';
  }
}

function getStatusTextClass(status: LedgerTransactionStatus): string {
  switch (status) {
    case 'Completed':
      return 'text-emerald-300 bg-emerald-500/15 border-emerald-500/35';
    case 'Pending':
      return 'text-amber-300 bg-amber-500/15 border-amber-500/35';
    case 'Rejected':
    case 'Failed':
      return 'text-red-300 bg-red-500/15 border-red-500/35';
    case 'Cancelled':
    case 'Expired':
    default:
      return 'text-slate-300 bg-slate-800 border-slate-700';
  }
}

function getSessionStatusClass(status: PaymentSession['status']): string {
  switch (status) {
    case 'Confirmed':
      return 'text-emerald-300 bg-emerald-500/15 border-emerald-500/35';
    case 'PendingVerification':
      return 'text-blue-300 bg-blue-500/15 border-blue-500/35';
    case 'Active':
      return 'text-violet-300 bg-violet-500/15 border-violet-500/35';
    case 'Rejected':
      return 'text-red-300 bg-red-500/15 border-red-500/35';
    case 'Expired':
    default:
      return 'text-amber-300 bg-amber-500/15 border-amber-500/35';
  }
}

function getWithdrawalStatusLabel(status: WithdrawalRequest['status']): string {
  if (status === 'Approved') return 'Approved (demo only)';
  return status;
}

function getWithdrawalStatusClass(status: WithdrawalRequest['status']): string {
  switch (status) {
    case 'Approved':
      return 'text-emerald-300 bg-emerald-500/15 border-emerald-500/35';
    case 'Pending':
      return 'text-amber-300 bg-amber-500/15 border-amber-500/35';
    case 'Rejected':
      return 'text-red-300 bg-red-500/15 border-red-500/35';
    case 'Cancelled':
    default:
      return 'text-slate-300 bg-slate-800 border-slate-700';
  }
}

export const WalletView: React.FC<WalletViewProps> = ({
  onGoToRegister,
  initialSubView,
  subViewKey,
}) => {
  const {
    user,
    userProfile,
    walletAccount,
    walletBalance,
    walletTransactions,
    ledgerTransactions,
    paymentSessions,
    withdrawalRequests,
    signInWithGoogle,
    createDemoPaymentSession,
    submitDemoSessionForVerification,
    expirePaymentSession,
    lookupPaymentRecipient,
    sendDnexCoins,
    submitWithdrawalSimulation,
    cancelWithdrawalSimulation,
    showToast,
    authBusy,
  } = useArena();

  const [subView, setSubView] = useState<WalletSubView>(initialSubView || 'overview');

  useEffect(() => {
    if (initialSubView) {
      setSubView(initialSubView);
    }
  }, [initialSubView, subViewKey]);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Module 2: Add DNex Coins state
  const [addAmountInput, setAddAmountInput] = useState('500');
  const [creatingSession, setCreatingSession] = useState(false);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [submittingSessionId, setSubmittingSessionId] = useState<string | null>(null);
  const autoExpiredSessionsRef = useRef<Set<string>>(new Set());

  // Module 3: Pay DNex Coins state
  const [recipientQuery, setRecipientQuery] = useState('');
  const [searchingRecipient, setSearchingRecipient] = useState(false);
  const [recipientPreview, setRecipientPreview] = useState<PlayerDirectoryEntry | null>(null);
  const [recipientNotFound, setRecipientNotFound] = useState(false);
  const [payAmountInput, setPayAmountInput] = useState('100');
  const [payDescription, setPayDescription] = useState('');
  const [payConfirmOpen, setPayConfirmOpen] = useState(false);
  const [payBusy, setPayBusy] = useState(false);
  const [payAttemptKey, setPayAttemptKey] = useState<string>('');
  const [lastPayTxGroupId, setLastPayTxGroupId] = useState<string | null>(null);

  // Module 4: Withdrawal Simulator state
  const [withdrawAmountInput, setWithdrawAmountInput] = useState('200');
  const [testMobileInput, setTestMobileInput] = useState('');
  const [withdrawConfirmOpen, setWithdrawConfirmOpen] = useState(false);
  const [withdrawBusy, setWithdrawBusy] = useState(false);
  const [withdrawAttemptKey, setWithdrawAttemptKey] = useState<string>('');
  const [cancellingWithdrawId, setCancellingWithdrawId] = useState<string | null>(null);

  // Module 5: Transaction History filters & details modal state
  const [txSearch, setTxSearch] = useState('');
  const [txTypeFilter, setTxTypeFilter] = useState<'all' | LedgerTransactionType>('all');
  const [txStatusFilter, setTxStatusFilter] = useState<'all' | LedgerTransactionStatus>('all');
  const [txDatePreset, setTxDatePreset] = useState<DateRangePreset>('all');
  const [txExactDate, setTxExactDate] = useState('');
  const [selectedTx, setSelectedTx] = useState<DisplayTransaction | null>(null);

  // Live 1s ticker for Module 2 QR countdown
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Select latest session automatically if activeSessionId isn't set
  const currentSession: PaymentSession | null = useMemo(() => {
    if (paymentSessions.length === 0) return null;
    if (activeSessionId) {
      const found = paymentSessions.find((s) => s.id === activeSessionId);
      if (found) return found;
    }
    return paymentSessions[0];
  }, [paymentSessions, activeSessionId]);

  // Automatically expire active QR session once countdown hits 00:00
  useEffect(() => {
    if (!currentSession || !user) return;
    const isTerminal =
      currentSession.status === 'Confirmed' ||
      currentSession.status === 'Rejected' ||
      currentSession.status === 'Expired';
    if (isTerminal) return;

    if (nowMs >= currentSession.expiresAtMs && !autoExpiredSessionsRef.current.has(currentSession.id)) {
      autoExpiredSessionsRef.current.add(currentSession.id);
      void expirePaymentSession(currentSession.id, true);
    }
  }, [currentSession, nowMs, user, expirePaymentSession]);

  // Normalize transactions across `transactions` ledger + legacy `walletTransactions`
  const unifiedTransactions: DisplayTransaction[] = useMemo(() => {
    const rows: DisplayTransaction[] = [];
    const seenIds = new Set<string>();
    const seenRefs = new Set<string>();

    for (const tx of ledgerTransactions as LedgerTransaction[]) {
      const ms = extractTimestampMs(tx.createdAt);
      seenIds.add(tx.id);
      if (tx.referenceId) seenRefs.add(`${tx.type}_${tx.referenceId}`);
      rows.push({
        id: tx.id,
        txGroupId: tx.txGroupId || tx.id,
        idempotencyKey: tx.idempotencyKey || tx.id,
        userId: tx.userId,
        userName: tx.userName || userProfile?.displayName || 'Player',
        counterpartyId: tx.counterpartyId || '',
        counterpartyName: tx.counterpartyName || '',
        type: tx.type,
        direction: tx.direction,
        amount: Number(tx.amount) || 0,
        balanceBefore: Number(tx.balanceBefore) || 0,
        balanceAfter: Number(tx.balanceAfter) || 0,
        status: tx.status,
        description: tx.description || getTypeLabel(tx.type),
        sessionId: tx.sessionId || '',
        referenceId: tx.referenceId || '',
        createdAtMs: ms,
      });
    }

    for (const leg of walletTransactions) {
      if (seenIds.has(leg.id)) continue;
      const mapped = mapLegacyType(leg.type);
      if (leg.referenceId && seenRefs.has(`${mapped.ledgerType}_${leg.referenceId}`)) continue;
      const ms = extractTimestampMs(leg.createdAt);
      const amt = Number(leg.amount) || 0;
      const balAfter = Number(leg.balanceAfter) || 0;
      const balBefore = mapped.direction === 'debit' ? balAfter + amt : Math.max(0, balAfter - amt);
      rows.push({
        id: leg.id,
        txGroupId: leg.id,
        idempotencyKey: leg.id,
        userId: leg.userId,
        userName: userProfile?.displayName || 'Player',
        counterpartyId: '',
        counterpartyName: 'DEENEX Platform',
        type: mapped.ledgerType,
        direction: mapped.direction,
        amount: amt,
        balanceBefore: balBefore,
        balanceAfter: balAfter,
        status: 'Completed',
        description: leg.title || getTypeLabel(mapped.ledgerType),
        sessionId: '',
        referenceId: leg.referenceId || '',
        createdAtMs: ms,
      });
    }

    rows.sort((a, b) => b.createdAtMs - a.createdAtMs);
    return rows;
  }, [ledgerTransactions, walletTransactions, userProfile?.displayName]);

  const computedTotals = useMemo(() => {
    let received = 0;
    let spent = 0;
    let demoCreditsCount = 0;
    let transfersCount = 0;
    let matchRewardsTotal = 0;

    for (const tx of unifiedTransactions) {
      if (tx.status !== 'Completed' && tx.status !== 'Pending') continue;
      if (tx.direction === 'credit' && tx.status === 'Completed') {
        received += tx.amount;
        if (tx.type === 'DemoCredit') demoCreditsCount += 1;
        if (tx.type === 'MatchReward') matchRewardsTotal += tx.amount;
      } else if (tx.direction === 'debit') {
        if (tx.status === 'Completed') spent += tx.amount;
        if (tx.type === 'TransferSent') transfersCount += 1;
      }
      if (tx.type === 'TransferReceived' && tx.status === 'Completed') {
        transfersCount += 1;
      }
    }

    const totalCreditsReceived = Math.max(walletAccount?.totalCreditsReceived ?? 0, received);
    const totalCreditsSpent = Math.max(walletAccount?.totalCreditsSpent ?? 0, spent);
    const totalVolume = Math.max(1, totalCreditsReceived + totalCreditsSpent);
    const receivedPct = Math.round((totalCreditsReceived / totalVolume) * 100);

    return {
      totalCreditsReceived,
      totalCreditsSpent,
      receivedPct,
      demoCreditsCount,
      transfersCount,
      matchRewardsTotal,
    };
  }, [unifiedTransactions, walletAccount]);

  const filteredTransactions = useMemo(() => {
    const q = txSearch.trim().toLowerCase();
    const todayIso = formatDateAndTime(nowMs).isoDate;
    const sevenDaysAgo = nowMs - 7 * 24 * 60 * 60 * 1000;
    const thirtyDaysAgo = nowMs - 30 * 24 * 60 * 60 * 1000;

    return unifiedTransactions.filter((tx) => {
      if (txTypeFilter !== 'all' && tx.type !== txTypeFilter) return false;
      if (txStatusFilter !== 'all' && tx.status !== txStatusFilter) return false;

      if (txExactDate) {
        if (formatDateAndTime(tx.createdAtMs).isoDate !== txExactDate) return false;
      } else if (txDatePreset === 'today') {
        if (formatDateAndTime(tx.createdAtMs).isoDate !== todayIso) return false;
      } else if (txDatePreset === '7d') {
        if (tx.createdAtMs < sevenDaysAgo) return false;
      } else if (txDatePreset === '30d') {
        if (tx.createdAtMs < thirtyDaysAgo) return false;
      }

      if (q) {
        const matches =
          tx.id.toLowerCase().includes(q) ||
          tx.txGroupId.toLowerCase().includes(q) ||
          tx.description.toLowerCase().includes(q) ||
          tx.counterpartyName.toLowerCase().includes(q) ||
          tx.referenceId.toLowerCase().includes(q);
        if (!matches) return false;
      }

      return true;
    });
  }, [unifiedTransactions, txSearch, txTypeFilter, txStatusFilter, txDatePreset, txExactDate, nowMs]);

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
    if (ok) {
      setCopiedKey(key);
      showToast(`${label} copied.`, 'success');
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1600);
    } else {
      showToast('Unable to access clipboard.', 'error');
    }
  };

  const handleCreateDemoSession = async (overrideAmount?: number) => {
    const raw = overrideAmount ?? Number(addAmountInput);
    const check = validateCoinAmount(raw, MAX_SESSION_COINS);
    if (!check.ok) {
      showToast(check.reason || 'Enter a valid DNex Coins amount.', 'error');
      return;
    }
    setCreatingSession(true);
    try {
      const created = await createDemoPaymentSession(check.value);
      setActiveSessionId(created.id);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to start demo QR session.', 'error');
    } finally {
      setCreatingSession(false);
    }
  };

  const handleLookupRecipient = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!recipientQuery.trim()) {
      showToast('Enter recipient @username, IGN, or User ID.', 'error');
      return;
    }
    setSearchingRecipient(true);
    setRecipientNotFound(false);
    setRecipientPreview(null);
    try {
      const match = await lookupPaymentRecipient(recipientQuery);
      if (!match) {
        setRecipientNotFound(true);
      } else if (user && match.uid === user.uid) {
        showToast('Self-transfer is disabled. Choose another player.', 'error');
      } else {
        setRecipientPreview(match);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Lookup failed.', 'error');
    } finally {
      setSearchingRecipient(false);
    }
  };

  const handlePrepareTransfer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!recipientPreview) {
      showToast('Search and select a valid recipient first.', 'error');
      return;
    }
    const amtCheck = validateCoinAmount(Number(payAmountInput), MAX_TRANSFER_COINS);
    if (!amtCheck.ok) {
      showToast(amtCheck.reason || 'Invalid amount.', 'error');
      return;
    }
    if (walletAccount?.status === 'Frozen') {
      showToast('Your wallet is frozen by an administrator.', 'error');
      return;
    }
    if (amtCheck.value > walletBalance) {
      showToast('Insufficient DNex Coins balance.', 'error');
      return;
    }
    setPayAttemptKey(`PAY_${Date.now()}_${Math.random().toString(36).slice(2, 8).toUpperCase()}`);
    setPayConfirmOpen(true);
  };

  const handleConfirmTransfer = async () => {
    if (!recipientPreview) return;
    const amt = Math.trunc(Number(payAmountInput));
    setPayBusy(true);
    try {
      const txGroupId = await sendDnexCoins({
        recipientUid: recipientPreview.uid,
        amount: amt,
        description: payDescription.trim(),
        idempotencyKey: payAttemptKey,
      });
      setLastPayTxGroupId(txGroupId);
      setPayConfirmOpen(false);
      setPayDescription('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Payment failed.', 'error');
    } finally {
      setPayBusy(false);
    }
  };

  const handlePrepareWithdrawal = (e: React.FormEvent) => {
    e.preventDefault();
    const amtCheck = validateCoinAmount(Number(withdrawAmountInput), MAX_WITHDRAW_COINS);
    if (!amtCheck.ok) {
      showToast(amtCheck.reason || 'Invalid amount.', 'error');
      return;
    }
    if (!isValidTestMobileNumber(testMobileInput)) {
      showToast('Enter an 8–15 digit TEST mobile number (simulation only).', 'error');
      return;
    }
    if (walletAccount?.status === 'Frozen') {
      showToast('Your wallet is frozen by an administrator.', 'error');
      return;
    }
    if (amtCheck.value > walletBalance) {
      showToast('Insufficient DNex Coins balance.', 'error');
      return;
    }
    setWithdrawAttemptKey(`WDR_${Date.now()}_${Math.random().toString(36).slice(2, 8).toUpperCase()}`);
    setWithdrawConfirmOpen(true);
  };

  const handleConfirmWithdrawal = async () => {
    setWithdrawBusy(true);
    try {
      await submitWithdrawalSimulation({
        amount: Math.trunc(Number(withdrawAmountInput)),
        testMobileNumber: testMobileInput,
        idempotencyKey: withdrawAttemptKey,
      });
      setWithdrawConfirmOpen(false);
      setTestMobileInput('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Withdrawal simulation failed.', 'error');
    } finally {
      setWithdrawBusy(false);
    }
  };

  if (!user) {
    return (
      <div className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-8 text-center space-y-4 max-w-lg mx-auto">
        <div className="w-14 h-14 rounded-2xl bg-amber-500/15 border border-amber-500/35 text-amber-300 flex items-center justify-center mx-auto">
          <Coins className="w-7 h-7" />
        </div>
        <h1 className="font-display text-3xl font-bold text-white">DeeNex Coins Wallet</h1>
        <p className="text-sm text-slate-400">
          Sign in with Google to access your virtual DNex Coins wallet, generate non-payable demo credit QRs, transfer virtual credits inside the app, and review full transaction logs.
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

  const walletFrozen = walletAccount?.status === 'Frozen';
  const subNavTabs: Array<{
    key: WalletSubView;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { key: 'overview', label: 'Wallet Dashboard', icon: WalletIcon },
    { key: 'add', label: 'Add DNex Coins', icon: PlusCircle },
    { key: 'pay', label: 'Pay DNex Coins', icon: Send },
    { key: 'withdraw', label: 'Withdrawal Sim', icon: Smartphone },
    { key: 'history', label: `History (${unifiedTransactions.length})`, icon: History },
  ];

  return (
    <div className="space-y-6">
      {/* Compliance & Virtual Credit Disclosure */}
      <div className="bg-[#0D101B] border border-blue-500/30 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <ShieldCheck className="w-5 h-5 text-blue-400 shrink-0 mt-0.5" />
          <div className="space-y-0.5 text-xs">
            <p className="font-semibold text-white">
              DeeNex Coins (DNex Coins) · Non-Monetary Virtual Demo Credits
            </p>
            <p className="text-slate-400 leading-relaxed">
              DNex Coins are virtual credits for in-app simulation and tournament play only — not pegged to INR or real money, cannot be purchased with cash, and cannot be redeemed to banks or UPI.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 text-xs font-mono">
          <span
            className={`px-2.5 py-1 rounded-lg border font-semibold ${
              walletFrozen
                ? 'bg-red-500/15 border-red-500/40 text-red-300'
                : 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
            }`}
          >
            Wallet {walletFrozen ? 'Frozen' : 'Active'}
          </span>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex items-center gap-1.5 p-1.5 bg-[#0D101B] border border-slate-800/90 rounded-xl overflow-x-auto">
        {subNavTabs.map((tab) => {
          const Icon = tab.icon;
          const active = subView === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setSubView(tab.key)}
              className={`min-h-[42px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 cursor-pointer ${
                active
                  ? 'bg-gradient-to-r from-blue-600 to-violet-600 text-white'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* MODULE 1: WALLET DASHBOARD */}
      {subView === 'overview' && (
        <div className="space-y-6">
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Hero Balance & 4 Core Action Buttons */}
            <div className="lg:col-span-7 bg-[#0D101B] border border-blue-500/35 rounded-2xl p-6 flex flex-col justify-between gap-6 esports-glow-blue">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-amber-300 font-semibold">
                    <Coins className="w-4 h-4 shrink-0" />
                    <span>Available Balance</span>
                    <span aria-hidden="true" className="text-slate-600">·</span>
                    <span className={walletFrozen ? 'text-red-400' : 'text-emerald-400'}>
                      {walletFrozen ? 'Frozen' : 'Active'}
                    </span>
                  </div>
                  <div className="flex items-baseline gap-2.5 flex-wrap">
                    <h1 className="font-display text-4xl sm:text-5xl font-extrabold text-white tabular-nums font-mono">
                      {walletBalance.toLocaleString()}
                    </h1>
                    <span className="font-display text-xl sm:text-2xl font-bold text-amber-300">
                      DNex Coins
                    </span>
                  </div>
                  <p className="text-xs text-slate-400">
                    Holder:{' '}
                    <strong className="text-slate-200">
                      {userProfile?.ign || userProfile?.displayName || user.displayName || 'Arena Player'}
                    </strong>
                    {userProfile?.username ? (
                      <span className="font-mono text-blue-300"> · @{userProfile.username}</span>
                    ) : null}
                    <span className="font-mono text-slate-500"> · ID {user.uid.slice(0, 10)}...</span>
                  </p>
                </div>

                <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-500/35 text-amber-300 flex items-center justify-center shrink-0">
                  <WalletIcon className="w-6 h-6" />
                </div>
              </div>

              {/* 4 Primary Module Buttons */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <button
                  type="button"
                  onClick={() => setSubView('add')}
                  className="min-h-[48px] px-3 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 hover:brightness-110 text-white text-xs font-semibold flex flex-col items-center justify-center gap-1 cursor-pointer transition-all"
                >
                  <PlusCircle className="w-4 h-4" />
                  <span className="whitespace-nowrap">Add DNex Coins</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSubView('pay')}
                  className="min-h-[48px] px-3 py-2.5 rounded-xl bg-[#070910] hover:bg-slate-800 border border-blue-500/35 text-blue-200 text-xs font-semibold flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors"
                >
                  <Send className="w-4 h-4 text-blue-400" />
                  <span className="whitespace-nowrap">Pay DNex Coins</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSubView('history')}
                  className="min-h-[48px] px-3 py-2.5 rounded-xl bg-[#070910] hover:bg-slate-800 border border-slate-700 text-slate-100 text-xs font-semibold flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors"
                >
                  <History className="w-4 h-4 text-violet-400" />
                  <span className="whitespace-nowrap">Transaction History</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSubView('withdraw')}
                  className="min-h-[48px] px-3 py-2.5 rounded-xl bg-[#070910] hover:bg-slate-800 border border-amber-500/35 text-amber-200 text-xs font-semibold flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors"
                >
                  <Smartphone className="w-4 h-4 text-amber-400" />
                  <span className="whitespace-nowrap">Withdrawal Sim</span>
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 pt-4 border-t border-slate-800/80 text-xs">
                <div>
                  <p className="text-slate-400">Total Demo Credits Received</p>
                  <p className="font-mono text-base font-bold text-emerald-300 tabular-nums mt-0.5">
                    +{computedTotals.totalCreditsReceived.toLocaleString()} DNex
                  </p>
                </div>
                <div>
                  <p className="text-slate-400">Total Demo Credits Spent</p>
                  <p className="font-mono text-base font-bold text-amber-300 tabular-nums mt-0.5">
                    -{computedTotals.totalCreditsSpent.toLocaleString()} DNex
                  </p>
                </div>
                <div className="col-span-2 sm:col-span-1 flex sm:justify-end items-end">
                  <button
                    type="button"
                    onClick={onGoToRegister}
                    className="min-h-[40px] w-full sm:w-auto px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    Join Tournament
                  </button>
                </div>
              </div>
            </div>

            {/* Wallet Activity Summary Panel */}
            <div className="lg:col-span-5 bg-[#0D101B] border border-slate-800/90 rounded-2xl p-6 flex flex-col justify-between gap-5">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-2xl font-bold text-white">Wallet Activity</h2>
                  <span className="text-xs font-mono text-slate-400 tabular-nums">
                    {unifiedTransactions.length} Ledger Events
                  </span>
                </div>
                <p className="text-xs text-slate-400">
                  Real-time Firestore atomic transaction ledger protected by default-deny security rules.
                </p>

                {/* Credits vs Spent Balance Bar */}
                <div className="pt-2 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                    <span className="text-emerald-300">
                      Credits {computedTotals.receivedPct}%
                    </span>
                    <span className="text-amber-300">
                      Spent {100 - computedTotals.receivedPct}%
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-amber-500/30 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-emerald-500 to-blue-500 transition-all duration-300"
                      style={{ width: `${computedTotals.receivedPct}%` }}
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-[#070910] border border-slate-800">
                  <p className="text-[11px] text-slate-400">Match Rewards</p>
                  <p className="font-mono text-sm font-bold text-emerald-300 tabular-nums mt-0.5">
                    {computedTotals.matchRewardsTotal.toLocaleString()} DNex
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-[#070910] border border-slate-800">
                  <p className="text-[11px] text-slate-400">Internal Transfers</p>
                  <p className="font-mono text-sm font-bold text-blue-300 tabular-nums mt-0.5">
                    {computedTotals.transfersCount} Completed
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-[#070910] border border-slate-800">
                  <p className="text-[11px] text-slate-400">Demo QR Sessions</p>
                  <p className="font-mono text-sm font-bold text-violet-300 tabular-nums mt-0.5">
                    {paymentSessions.length} Total
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-[#070910] border border-slate-800">
                  <p className="text-[11px] text-slate-400">Withdrawal Sims</p>
                  <p className="font-mono text-sm font-bold text-amber-300 tabular-nums mt-0.5">
                    {withdrawalRequests.length} Requests
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* Recent Transactions Preview */}
          <section className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-2xl font-bold text-white">Recent Transactions</h2>
                <p className="text-xs text-slate-400">
                  Click any entry to inspect Transaction ID, User ID, status, and balance snapshot.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSubView('history')}
                className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-blue-300 cursor-pointer whitespace-nowrap"
              >
                View Full History
              </button>
            </div>

            {unifiedTransactions.length === 0 ? (
              <div className="bg-[#070910] border border-slate-800/80 rounded-2xl p-8 text-center space-y-2">
                <Coins className="w-8 h-8 text-slate-600 mx-auto" />
                <p className="text-sm font-semibold text-white">No transactions recorded yet</p>
                <p className="text-xs text-slate-400 max-w-md mx-auto">
                  Start a Demo QR request under Add DNex Coins, send credits to a teammate, or join a tournament to view ledger activity here.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {unifiedTransactions.slice(0, 6).map((tx) => {
                  const { dateStr, timeStr } = formatDateAndTime(tx.createdAtMs);
                  const isDebit = tx.direction === 'debit';
                  return (
                    <button
                      key={tx.id}
                      type="button"
                      onClick={() => setSelectedTx(tx)}
                      className="w-full text-left bg-[#070910] hover:bg-[#0B0F1C] border border-slate-800/90 hover:border-blue-500/35 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
                            isDebit
                              ? 'bg-amber-500/15 border-amber-500/35 text-amber-300'
                              : 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                          }`}
                        >
                          {tx.type === 'MatchReward' ? (
                            <Trophy className="w-4 h-4" />
                          ) : isDebit ? (
                            <ArrowUpRight className="w-4 h-4" />
                          ) : (
                            <ArrowDownLeft className="w-4 h-4" />
                          )}
                        </div>
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                            <span className="font-semibold text-blue-300">
                              {getTypeLabel(tx.type)}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono">{tx.id}</span>
                            <span aria-hidden="true">·</span>
                            <span>
                              {dateStr} {timeStr}
                            </span>
                          </div>
                          <p className="text-sm font-semibold text-white truncate">
                            {tx.description}
                          </p>
                        </div>
                      </div>

                      <div className="flex sm:flex-col items-center sm:items-end justify-between gap-1 shrink-0">
                        <p
                          className={`font-mono text-sm font-bold tabular-nums ${
                            tx.status === 'Rejected' || tx.status === 'Failed' || tx.status === 'Cancelled'
                              ? 'text-slate-400 line-through'
                              : isDebit
                                ? 'text-amber-300'
                                : 'text-emerald-300'
                          }`}
                        >
                          {isDebit ? '-' : '+'}
                          {tx.amount.toLocaleString()} DNex Coins
                        </p>
                        <span
                          className={`px-2 py-0.5 rounded border text-[10px] font-semibold ${getStatusTextClass(tx.status)}`}
                        >
                          {tx.status}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* MODULE 2: ADD DNEX COINS (NON-PAYABLE DEMO QR + 2-MINUTE TIMER) */}
      {subView === 'add' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Request Form */}
          <div className="lg:col-span-5 bg-[#0D101B] border border-slate-800/90 rounded-2xl p-6 space-y-5">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-blue-400 text-xs font-semibold">
                <QrCode className="w-4 h-4" />
                <span>Demo Credit Session Generator</span>
              </div>
              <h2 className="font-display text-2xl font-bold text-white">Add DNex Coins (Demo)</h2>
              <p className="text-xs text-slate-400 leading-relaxed">
                Generate a unique non-payable Demo QR session with a strict 2-minute countdown. Displaying or scanning a Demo QR never auto-credits your wallet — only an administrator verification credits DNex Coins.
              </p>
            </div>

            <div className="space-y-3">
              <label htmlFor="add-coins-amt" className="block text-xs font-semibold text-slate-300">
                Demo Credit Amount (1 – {MAX_SESSION_COINS.toLocaleString()} DNex Coins)
              </label>
              <input
                id="add-coins-amt"
                type="number"
                min={1}
                max={MAX_SESSION_COINS}
                step={1}
                value={addAmountInput}
                onChange={(e) => setAddAmountInput(e.target.value)}
                className="w-full min-h-[46px] px-4 py-2 rounded-xl bg-[#070910] border border-slate-800 text-base font-mono font-bold text-white focus:outline-none focus:border-blue-500"
              />
              <div className="grid grid-cols-4 gap-2">
                {[100, 250, 500, 1000].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setAddAmountInput(String(preset))}
                    className={`min-h-[38px] rounded-lg border text-xs font-mono font-semibold cursor-pointer transition-colors ${
                      Number(addAmountInput) === preset
                        ? 'bg-blue-600/25 border-blue-500 text-blue-200'
                        : 'bg-[#070910] border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    +{preset}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              disabled={creatingSession || walletFrozen}
              onClick={() => void handleCreateDemoSession()}
              className="w-full min-h-[46px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 hover:brightness-110 disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <QrCode className="w-4 h-4" />
              {creatingSession ? 'Creating Demo Session...' : 'Generate Demo QR Session'}
            </button>

            <div className="p-3.5 rounded-xl bg-[#070910] border border-slate-800 text-[11px] text-slate-400 space-y-1">
              <p className="font-semibold text-slate-200">Session Rules</p>
              <p>• Each session expires automatically after 02:00 (MM:SS).</p>
              <p>• Reloading creates a brand-new session ID; expired sessions stay permanently expired.</p>
              <p>• Never uses UPI, payment gateways, or real money.</p>
            </div>
          </div>

          {/* Active Demo QR Session Card + Session List */}
          <div className="lg:col-span-7 space-y-5">
            {currentSession ? (() => {
              const remainingMs = Math.max(0, currentSession.expiresAtMs - nowMs);
              const isExpired =
                currentSession.status === 'Expired' ||
                (currentSession.status !== 'Confirmed' &&
                  currentSession.status !== 'Rejected' &&
                  remainingMs <= 0);
              const countdownText = formatCountdownMmSs(remainingMs);

              return (
                <div className="bg-[#0D101B] border border-blue-500/35 rounded-2xl p-5 sm:p-6 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-xs text-slate-400 font-mono">
                        TX ID: <span className="text-blue-300">{currentSession.transactionId}</span>
                      </p>
                      <h3 className="font-display text-2xl font-bold text-white mt-0.5">
                        {currentSession.amount.toLocaleString()} DNex Coins Session
                      </h3>
                    </div>

                    <div className="flex items-center gap-2">
                      {!isExpired && currentSession.status !== 'Confirmed' && currentSession.status !== 'Rejected' ? (
                        <div className="px-3.5 py-2 rounded-xl bg-[#070910] border border-violet-500/40 flex items-center gap-2">
                          <Timer className="w-4 h-4 text-violet-400" />
                          <span className="font-mono text-base font-bold text-white tabular-nums">
                            {countdownText}
                          </span>
                        </div>
                      ) : (
                        <span
                          className={`px-3 py-1.5 rounded-xl border text-xs font-semibold ${getSessionStatusClass(
                            isExpired && currentSession.status !== 'Confirmed' && currentSession.status !== 'Rejected'
                              ? 'Expired'
                              : currentSession.status,
                          )}`}
                        >
                          {currentSession.status === 'Confirmed'
                            ? 'Confirmed & Credited'
                            : currentSession.status === 'Rejected'
                              ? 'Rejected'
                              : 'Session Expired — Try Again'}
                        </span>
                      )}
                    </div>
                  </div>

                  <DemoQrCode
                    payload={currentSession.qrPayload}
                    sessionCode={currentSession.sessionCode}
                    amount={currentSession.amount}
                    expired={
                      isExpired &&
                      currentSession.status !== 'Confirmed' &&
                      currentSession.status !== 'Rejected'
                    }
                  />

                  {isExpired &&
                    currentSession.status !== 'Confirmed' &&
                    currentSession.status !== 'Rejected' && (
                      <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/35 flex items-center gap-2.5 text-xs text-red-200">
                        <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
                        <span>
                          Session Expired — Try Again. Previous expired sessions remain permanently closed. Click Reload Demo QR to create a fresh session ID.
                        </span>
                      </div>
                    )}

                  <div className="flex flex-wrap items-center gap-3">
                    {!isExpired && currentSession.status === 'Active' && (
                      <button
                        type="button"
                        disabled={submittingSessionId === currentSession.id}
                        onClick={async () => {
                          setSubmittingSessionId(currentSession.id);
                          try {
                            await submitDemoSessionForVerification(currentSession.id);
                          } catch (err) {
                            showToast(
                              err instanceof Error ? err.message : 'Unable to submit session.',
                              'error',
                            );
                          } finally {
                            setSubmittingSessionId(null);
                          }
                        }}
                        className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        {submittingSessionId === currentSession.id
                          ? 'Submitting...'
                          : 'Submit for Admin Verification'}
                      </button>
                    )}

                    {currentSession.status === 'PendingVerification' && !isExpired && (
                      <div className="flex-1 p-3 rounded-xl bg-blue-500/10 border border-blue-500/35 text-xs text-blue-200">
                        Queued for server-verified admin confirmation before <strong>{countdownText}</strong> expires.
                      </div>
                    )}

                    <button
                      type="button"
                      disabled={creatingSession}
                      onClick={() => void handleCreateDemoSession(currentSession.amount)}
                      className="min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Reload Demo QR
                    </button>
                  </div>
                </div>
              );
            })() : (
              <div className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-8 text-center space-y-2.5">
                <QrCode className="w-10 h-10 text-blue-400 mx-auto" />
                <p className="text-sm font-semibold text-white">No Demo QR Session Active</p>
                <p className="text-xs text-slate-400 max-w-md mx-auto">
                  Choose a DNex Coins amount on the left and click Generate Demo QR Session to start a 2-minute demo verification session.
                </p>
              </div>
            )}

            {/* Recent Demo QR Sessions History */}
            {paymentSessions.length > 0 && (
              <div className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-5 space-y-3">
                <h3 className="font-display text-lg font-bold text-white">
                  Your Demo QR Sessions ({paymentSessions.length})
                </h3>
                <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                  {paymentSessions.map((sess) => {
                    const expiredNow =
                      sess.status !== 'Confirmed' &&
                      sess.status !== 'Rejected' &&
                      nowMs > sess.expiresAtMs;
                    const displayStatus: PaymentSession['status'] = expiredNow
                      ? 'Expired'
                      : sess.status;
                    return (
                      <button
                        key={sess.id}
                        type="button"
                        onClick={() => setActiveSessionId(sess.id)}
                        className={`w-full text-left p-3 rounded-xl border flex items-center justify-between gap-3 text-xs cursor-pointer transition-colors ${
                          currentSession?.id === sess.id
                            ? 'bg-blue-500/10 border-blue-500/40'
                            : 'bg-[#070910] border-slate-800/80 hover:border-slate-700'
                        }`}
                      >
                        <div className="min-w-0 space-y-0.5">
                          <p className="font-mono font-semibold text-white truncate">
                            {sess.sessionCode} · {sess.transactionId}
                          </p>
                          <p className="text-[11px] text-slate-400 font-mono">
                            {sess.amount.toLocaleString()} DNex Coins
                          </p>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded border text-[10px] font-semibold shrink-0 ${getSessionStatusClass(
                            displayStatus,
                          )}`}
                        >
                          {displayStatus === 'PendingVerification'
                            ? 'Pending Admin'
                            : displayStatus}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODULE 3: PAY DNEX COINS (ATOMIC INTERNAL TRANSFER) */}
      {subView === 'pay' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-6 bg-[#0D101B] border border-slate-800/90 rounded-2xl p-6 space-y-5">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-blue-400 text-xs font-semibold">
                <Send className="w-4 h-4" />
                <span>Internal Virtual-Credit Transfer</span>
              </div>
              <h2 className="font-display text-2xl font-bold text-white">Pay DNex Coins</h2>
              <p className="text-xs text-slate-400">
                Transfer DNex Coins instantly to another DeeNex player by searching their @username, IGN, or Firebase User ID. Both debit &amp; credit entries are stored atomically in the ledger.
              </p>
            </div>

            {/* Step 1: Lookup Recipient */}
            <form onSubmit={(e) => void handleLookupRecipient(e)} className="space-y-2">
              <label htmlFor="pay-recipient-search" className="block text-xs font-semibold text-slate-300">
                1. Find Recipient (@username, IGN, or User ID)
              </label>
              <div className="flex gap-2">
                <input
                  id="pay-recipient-search"
                  type="text"
                  value={recipientQuery}
                  onChange={(e) => setRecipientQuery(e.target.value)}
                  placeholder="e.g. @yush_444 or UID"
                  className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl bg-[#070910] border border-slate-800 text-sm text-white focus:outline-none focus:border-blue-500"
                />
                <button
                  type="submit"
                  disabled={searchingRecipient}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Search className="w-3.5 h-3.5" />
                  {searchingRecipient ? 'Finding...' : 'Verify User'}
                </button>
              </div>
            </form>

            {recipientNotFound && (
              <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/35 text-xs text-red-300">
                No active player directory profile matched that @username, IGN, or User ID. Ask your teammate to sign in once or update their Profile handle.
              </div>
            )}

            {recipientPreview && (
              <div className="p-4 rounded-2xl bg-[#070910] border border-emerald-500/35 flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-xl overflow-hidden border border-slate-700 shrink-0">
                  <BannerImage
                    src={recipientPreview.photoURL || ASSETS.defaultAvatar}
                    alt={recipientPreview.displayName}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex items-center gap-1.5 text-xs text-emerald-400 font-semibold">
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>Verified Recipient</span>
                  </div>
                  <p className="text-sm font-bold text-white truncate">
                    {recipientPreview.ign || recipientPreview.displayName}
                    {recipientPreview.username ? ` (@${recipientPreview.username})` : ''}
                  </p>
                  <p className="text-[11px] font-mono text-slate-400 truncate">
                    UID: {recipientPreview.uid}
                  </p>
                </div>
              </div>
            )}

            {/* Step 2: Amount & Submit */}
            <form onSubmit={handlePrepareTransfer} className="space-y-4 pt-2 border-t border-slate-800/80">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400">Available Balance</span>
                <span className="font-mono font-bold text-amber-300 tabular-nums">
                  {walletBalance.toLocaleString()} DNex Coins
                </span>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="pay-amount" className="block text-xs font-semibold text-slate-300">
                  2. Amount (DNex Coins)
                </label>
                <input
                  id="pay-amount"
                  type="number"
                  min={1}
                  max={MAX_TRANSFER_COINS}
                  step={1}
                  required
                  value={payAmountInput}
                  onChange={(e) => setPayAmountInput(e.target.value)}
                  className="w-full min-h-[46px] px-4 py-2 rounded-xl bg-[#070910] border border-slate-800 text-base font-mono font-bold text-white focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="pay-note" className="block text-xs font-semibold text-slate-300">
                  Note (optional)
                </label>
                <input
                  id="pay-note"
                  type="text"
                  maxLength={120}
                  value={payDescription}
                  onChange={(e) => setPayDescription(e.target.value)}
                  placeholder="e.g. Squad entry split"
                  className="w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-[#070910] border border-slate-800 text-xs text-white focus:outline-none focus:border-blue-500"
                />
              </div>

              <button
                type="submit"
                disabled={!recipientPreview || walletFrozen || payBusy}
                className="w-full min-h-[46px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 hover:brightness-110 disabled:opacity-50 text-white text-sm font-semibold cursor-pointer"
              >
                Review &amp; Confirm Payment
              </button>
            </form>

            {lastPayTxGroupId && (
              <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/35 text-xs text-emerald-200 flex items-center justify-between gap-2">
                <span>
                  Transfer completed! Group TX: <strong className="font-mono">{lastPayTxGroupId}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyText(lastPayTxGroupId, 'last_tx', 'TX Group ID')}
                  className="px-2 py-1 rounded bg-emerald-500/20 text-emerald-200 font-semibold cursor-pointer"
                >
                  Copy ID
                </button>
              </div>
            )}
          </div>

          <div className="lg:col-span-6 bg-[#0D101B] border border-slate-800/90 rounded-2xl p-6 space-y-4">
            <h3 className="font-display text-xl font-bold text-white">Security &amp; Ledger Guarantees</h3>
            <ul className="space-y-2.5 text-xs text-slate-300 leading-relaxed">
              <li className="p-3 rounded-xl bg-[#070910] border border-slate-800">
                <strong className="text-white block mb-0.5">Atomic Balance Enforcement</strong>
                Sender deduction, recipient credit, and double-entry ledger logs execute together inside an atomic transaction. Negative balances are impossible.
              </li>
              <li className="p-3 rounded-xl bg-[#070910] border border-slate-800">
                <strong className="text-white block mb-0.5">Idempotency &amp; Rate Protection</strong>
                Duplicate payment replays with the same attempt key or rapid-fire spam under 3 seconds are blocked and logged in security events.
              </li>
              <li className="p-3 rounded-xl bg-[#070910] border border-slate-800">
                <strong className="text-white block mb-0.5">Internal Credits Only</strong>
                DNex Coins stay strictly inside DEENEX ESPORTS and hold zero cash or monetary exchange value.
              </li>
            </ul>
          </div>
        </div>
      )}

      {/* MODULE 4: WITHDRAWAL REQUEST SIMULATOR (DEMO ONLY) */}
      {subView === 'withdraw' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handlePrepareWithdrawal}
            className="lg:col-span-5 bg-[#0D101B] border border-amber-500/35 rounded-2xl p-6 space-y-5"
          >
            <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/35 flex items-start gap-2.5 text-xs text-amber-200">
              <Info className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">SIMULATION ONLY — NO REAL PAYOUT</p>
                <p className="text-[11px] opacity-90 mt-0.5">
                  This interface demonstrates banking-style withdrawal workflow using DNex Coins demo credits. It never sends money to bank accounts, UPI, or phone numbers.
                </p>
              </div>
            </div>

            <div className="space-y-1">
              <h2 className="font-display text-2xl font-bold text-white">
                Withdrawal Request Simulator
              </h2>
              <p className="text-xs text-slate-400">
                Available Balance:{' '}
                <strong className="font-mono text-amber-300 tabular-nums">
                  {walletBalance.toLocaleString()} DNex Coins
                </strong>
              </p>
            </div>

            <div className="space-y-3">
              <div>
                <label htmlFor="wdr-amt" className="block text-xs font-semibold text-slate-300 mb-1">
                  Demo Withdrawal Amount (DNex Coins)
                </label>
                <input
                  id="wdr-amt"
                  type="number"
                  min={1}
                  max={MAX_WITHDRAW_COINS}
                  step={1}
                  required
                  value={withdrawAmountInput}
                  onChange={(e) => setWithdrawAmountInput(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#070910] border border-slate-800 text-sm font-mono text-white"
                />
              </div>

              <div>
                <label htmlFor="wdr-mobile" className="block text-xs font-semibold text-slate-300 mb-1">
                  TEST Mobile Number (8–15 digits · Demo Identifier Only)
                </label>
                <input
                  id="wdr-mobile"
                  type="tel"
                  inputMode="numeric"
                  required
                  value={testMobileInput}
                  onChange={(e) => setTestMobileInput(cleanTestMobileDigits(e.target.value))}
                  placeholder="e.g. 9000012345 (TEST)"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#070910] border border-slate-800 text-sm font-mono text-white"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={walletFrozen || withdrawBusy}
              className="w-full min-h-[46px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 disabled:opacity-50 text-white text-sm font-semibold cursor-pointer"
            >
              Review Demo Withdrawal
            </button>
          </form>

          {/* Withdrawal History */}
          <div className="lg:col-span-7 bg-[#0D101B] border border-slate-800/90 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-xl font-bold text-white">
                Withdrawal Simulation History ({withdrawalRequests.length})
              </h3>
              <span className="text-[11px] text-slate-400">Pending · Approved (demo only) · Rejected · Cancelled</span>
            </div>

            {withdrawalRequests.length === 0 ? (
              <div className="p-8 rounded-2xl bg-[#070910] border border-slate-800/80 text-center space-y-2">
                <Smartphone className="w-8 h-8 text-slate-600 mx-auto" />
                <p className="text-sm font-semibold text-white">No withdrawal simulations submitted</p>
                <p className="text-xs text-slate-400">
                  Submitted demo withdrawal requests deduct your available virtual balance into a Pending state and refund automatically if Rejected or Cancelled.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {withdrawalRequests.map((req) => {
                  const { dateStr, timeStr } = formatDateAndTime(extractTimestampMs(req.createdAt));
                  return (
                    <div
                      key={req.id}
                      className="p-4 rounded-xl bg-[#070910] border border-slate-800/90 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                          <span className="font-mono text-blue-300 font-semibold">
                            {req.requestCode}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {dateStr} {timeStr}
                          </span>
                        </div>
                        <p className="text-sm font-bold text-white font-mono tabular-nums">
                          {req.amount.toLocaleString()} DNex Coins
                        </p>
                        <p className="text-xs text-slate-400 font-mono">
                          TEST Mobile: {req.testMobileNumber}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`px-2.5 py-1 rounded-lg border text-xs font-semibold ${getWithdrawalStatusClass(
                            req.status,
                          )}`}
                        >
                          {getWithdrawalStatusLabel(req.status)}
                        </span>
                        {req.status === 'Pending' && (
                          <button
                            type="button"
                            disabled={cancellingWithdrawId === req.id}
                            onClick={async () => {
                              setCancellingWithdrawId(req.id);
                              try {
                                await cancelWithdrawalSimulation(req.id);
                              } catch (err) {
                                showToast(
                                  err instanceof Error ? err.message : 'Unable to cancel.',
                                  'error',
                                );
                              } finally {
                                setCancellingWithdrawId(null);
                              }
                            }}
                            className="min-h-[34px] px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 cursor-pointer"
                          >
                            {cancellingWithdrawId === req.id ? 'Cancelling...' : 'Cancel'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODULE 5: TRANSACTION HISTORY + SEARCH & MULTI-FILTERS */}
      {subView === 'history' && (
        <section className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl font-bold text-white">
                Detailed Transaction History
              </h2>
              <p className="text-xs text-slate-400">
                Search by Transaction ID and filter by type, date, or status. Click any record to view full details.
              </p>
            </div>
            <span className="text-xs font-mono text-slate-400 tabular-nums">
              Showing {filteredTransactions.length} of {unifiedTransactions.length}
            </span>
          </div>

          {/* Search & Filters Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={txSearch}
                onChange={(e) => setTxSearch(e.target.value)}
                placeholder="Search Transaction ID or note..."
                className="w-full min-h-[42px] pl-9 pr-3 py-2 rounded-xl bg-[#070910] border border-slate-800 text-xs text-white"
              />
            </div>

            <select
              value={txTypeFilter}
              onChange={(e) => setTxTypeFilter(e.target.value as 'all' | LedgerTransactionType)}
              aria-label="Filter by transaction type"
              className="min-h-[42px] px-3 py-2 rounded-xl bg-[#070910] border border-slate-800 text-xs text-white"
            >
              <option value="all">All Types</option>
              <option value="DemoCredit">Demo Credit</option>
              <option value="TransferSent">Payment Sent</option>
              <option value="TransferReceived">Payment Received</option>
              <option value="WithdrawalSim">Withdrawal Simulation</option>
              <option value="WithdrawalRefund">Withdrawal Refund</option>
              <option value="EntryFee">Tournament Entry</option>
              <option value="MatchReward">Match Reward</option>
              <option value="Refund">Entry Refund</option>
              <option value="AdminCredit">Admin Credit</option>
              <option value="AdminCorrection">Admin Correction</option>
            </select>

            <select
              value={txStatusFilter}
              onChange={(e) => setTxStatusFilter(e.target.value as 'all' | LedgerTransactionStatus)}
              aria-label="Filter by transaction status"
              className="min-h-[42px] px-3 py-2 rounded-xl bg-[#070910] border border-slate-800 text-xs text-white"
            >
              <option value="all">All Statuses</option>
              <option value="Completed">Completed</option>
              <option value="Pending">Pending</option>
              <option value="Failed">Failed</option>
              <option value="Rejected">Rejected</option>
              <option value="Cancelled">Cancelled</option>
              <option value="Expired">Expired</option>
            </select>

            <div className="flex gap-2">
              <select
                value={txDatePreset}
                onChange={(e) => {
                  setTxDatePreset(e.target.value as DateRangePreset);
                  setTxExactDate('');
                }}
                aria-label="Filter by date range"
                className="flex-1 min-h-[42px] px-3 py-2 rounded-xl bg-[#070910] border border-slate-800 text-xs text-white"
              >
                <option value="all">All Dates</option>
                <option value="today">Today</option>
                <option value="7d">Last 7 Days</option>
                <option value="30d">Last 30 Days</option>
              </select>
              <input
                type="date"
                value={txExactDate}
                onChange={(e) => setTxExactDate(e.target.value)}
                aria-label="Filter by specific date"
                className="min-h-[42px] px-2.5 py-2 rounded-xl bg-[#070910] border border-slate-800 text-xs font-mono text-white"
              />
            </div>
          </div>

          {filteredTransactions.length === 0 ? (
            <div className="bg-[#070910] border border-slate-800/80 rounded-2xl p-10 text-center space-y-2.5">
              <FileSearch className="w-9 h-9 text-slate-600 mx-auto" />
              <p className="text-sm font-semibold text-white">No matching transactions</p>
              <p className="text-xs text-slate-400">
                Try clearing your TX ID search or date/status filters.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredTransactions.map((tx) => {
                const { dateStr, timeStr } = formatDateAndTime(tx.createdAtMs);
                const isDebit = tx.direction === 'debit';
                return (
                  <button
                    key={tx.id}
                    type="button"
                    onClick={() => setSelectedTx(tx)}
                    className="w-full text-left bg-[#070910] hover:bg-[#0B0F1C] border border-slate-800/90 hover:border-blue-500/40 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors cursor-pointer"
                  >
                    <div className="flex items-start sm:items-center gap-3.5 min-w-0">
                      <div
                        className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
                          isDebit
                            ? 'bg-amber-500/15 border-amber-500/35 text-amber-300'
                            : 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                        }`}
                      >
                        {tx.type === 'MatchReward' ? (
                          <Trophy className="w-4 h-4" />
                        ) : tx.type === 'Refund' || tx.type === 'WithdrawalRefund' ? (
                          <RotateCcw className="w-4 h-4" />
                        ) : tx.type === 'AdminCredit' || tx.type === 'AdminCorrection' ? (
                          <Shield className="w-4 h-4" />
                        ) : isDebit ? (
                          <ArrowUpRight className="w-4 h-4" />
                        ) : (
                          <ArrowDownLeft className="w-4 h-4" />
                        )}
                      </div>

                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                          <span className="font-semibold text-blue-300">
                            {getTypeLabel(tx.type)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono text-slate-300">{tx.id}</span>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="w-3 h-3 text-slate-500" />
                            {dateStr}
                          </span>
                          <span className="inline-flex items-center gap-1 font-mono">
                            <Clock className="w-3 h-3 text-slate-500" />
                            {timeStr}
                          </span>
                        </div>
                        <p className="text-sm font-semibold text-white truncate">
                          {tx.description}
                        </p>
                      </div>
                    </div>

                    <div className="flex sm:flex-col items-center sm:items-end justify-between gap-1 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-800/70">
                      <p
                        className={`font-mono text-base font-bold tabular-nums ${
                          isDebit ? 'text-amber-300' : 'text-emerald-300'
                        }`}
                      >
                        {isDebit ? '-' : '+'}
                        {tx.amount.toLocaleString()} DNex Coins
                      </p>
                      <span
                        className={`px-2 py-0.5 rounded border text-[10px] font-semibold ${getStatusTextClass(tx.status)}`}
                      >
                        {tx.status}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* CONFIRMATION MODAL: PAY DNEX COINS */}
      {payConfirmOpen && recipientPreview && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-2xl bg-[#0D101B] border border-blue-500/40 p-6 space-y-5 shadow-2xl">
            <div className="space-y-1">
              <h3 className="font-display text-2xl font-bold text-white">
                Confirm Virtual Credit Payment
              </h3>
              <p className="text-xs text-slate-400">
                Verify recipient and DNex Coins amount before completing this atomic internal transfer.
              </p>
            </div>

            <div className="p-4 rounded-xl bg-[#070910] border border-slate-800 space-y-2 text-xs">
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Recipient</span>
                <span className="font-semibold text-white text-right">
                  {recipientPreview.ign || recipientPreview.displayName}
                  {recipientPreview.username ? ` (@${recipientPreview.username})` : ''}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Transfer Amount</span>
                <span className="font-mono font-bold text-amber-300 tabular-nums">
                  {Math.trunc(Number(payAmountInput)).toLocaleString()} DNex Coins
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Remaining Balance</span>
                <span className="font-mono font-semibold text-emerald-300 tabular-nums">
                  {Math.max(0, walletBalance - Math.trunc(Number(payAmountInput))).toLocaleString()} DNex Coins
                </span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={payBusy}
                onClick={() => setPayConfirmOpen(false)}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-800 text-slate-200 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={payBusy}
                onClick={() => void handleConfirmTransfer()}
                className="min-h-[42px] px-5 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
              >
                {payBusy ? 'Processing...' : 'Confirm & Send DNex Coins'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CONFIRMATION MODAL: WITHDRAWAL SIMULATION */}
      {withdrawConfirmOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-2xl bg-[#0D101B] border border-amber-500/40 p-6 space-y-5 shadow-2xl">
            <div className="space-y-1">
              <h3 className="font-display text-2xl font-bold text-white">
                Confirm Withdrawal Simulation
              </h3>
              <p className="text-xs text-slate-400">
                Demo simulation only — no bank account, UPI, or mobile money transfer is ever initiated.
              </p>
            </div>

            <div className="p-4 rounded-xl bg-[#070910] border border-slate-800 space-y-2 text-xs">
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Demo Amount</span>
                <span className="font-mono font-bold text-amber-300 tabular-nums">
                  {Math.trunc(Number(withdrawAmountInput)).toLocaleString()} DNex Coins
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">TEST Mobile Number</span>
                <span className="font-mono text-white">{cleanTestMobileDigits(testMobileInput)}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Available After Hold</span>
                <span className="font-mono text-slate-200 tabular-nums">
                  {Math.max(0, walletBalance - Math.trunc(Number(withdrawAmountInput))).toLocaleString()} DNex Coins
                </span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={withdrawBusy}
                onClick={() => setWithdrawConfirmOpen(false)}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-800 text-slate-200 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={withdrawBusy}
                onClick={() => void handleConfirmWithdrawal()}
                className="min-h-[42px] px-5 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
              >
                {withdrawBusy ? 'Submitting...' : 'Submit Simulation Request'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODULE 5: TRANSACTION DETAILS MODAL */}
      {selectedTx && (() => {
        const { dateStr, timeStr } = formatDateAndTime(selectedTx.createdAtMs);
        return (
          <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <div className="w-full max-w-lg rounded-2xl bg-[#0D101B] border border-slate-700 p-6 space-y-5 shadow-2xl">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-blue-400">
                    {getTypeLabel(selectedTx.type)}
                  </p>
                  <h3 className="font-display text-2xl font-bold text-white">
                    Transaction Details
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedTx(null)}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
                  aria-label="Close transaction details"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-4 rounded-xl bg-[#070910] border border-slate-800 space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-800/80">
                  <span className="text-slate-400">Amount</span>
                  <span
                    className={`font-mono text-lg font-bold tabular-nums ${
                      selectedTx.direction === 'debit' ? 'text-amber-300' : 'text-emerald-300'
                    }`}
                  >
                    {selectedTx.direction === 'debit' ? '-' : '+'}
                    {selectedTx.amount.toLocaleString()} DNex Coins
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-400">Transaction ID</span>
                  <button
                    type="button"
                    onClick={() => void handleCopyText(selectedTx.id, 'modal_txid', 'Transaction ID')}
                    className="font-mono text-blue-300 hover:text-blue-200 inline-flex items-center gap-1 cursor-pointer"
                  >
                    {selectedTx.id}
                    {copiedKey === 'modal_txid' ? (
                      <Check className="w-3 h-3 text-emerald-400" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-400">Status</span>
                  <span
                    className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${getStatusTextClass(
                      selectedTx.status,
                    )}`}
                  >
                    {selectedTx.status}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-400">User ID</span>
                  <span className="font-mono text-slate-200 truncate max-w-[230px]">
                    {selectedTx.userId}
                  </span>
                </div>

                {selectedTx.counterpartyName && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-400">Counterparty</span>
                    <span className="text-slate-200">{selectedTx.counterpartyName}</span>
                  </div>
                )}

                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-400">Date &amp; Time</span>
                  <span className="font-mono text-slate-200">
                    {dateStr} · {timeStr}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-400">Balance Snapshot</span>
                  <span className="font-mono text-slate-200 tabular-nums">
                    {selectedTx.balanceBefore.toLocaleString()} →{' '}
                    {selectedTx.balanceAfter.toLocaleString()} DNex
                  </span>
                </div>

                <div className="pt-2 border-t border-slate-800/80 space-y-1">
                  <span className="text-slate-400 block">Description</span>
                  <p className="text-slate-200 leading-relaxed">{selectedTx.description}</p>
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setSelectedTx(null)}
                  className="min-h-[42px] px-5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
