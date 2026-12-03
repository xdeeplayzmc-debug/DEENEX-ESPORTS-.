import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Coins,
  Gift,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Trophy,
  UserPlus,
  XCircle,
} from 'lucide-react';
import { useArena } from '../context/ArenaContext';
import {
  AdminWalletAction,
  MissionConditionType,
  MissionDefinition,
  MissionFrequency,
  ReferralConfig,
  ReferralRecord,
} from '../types';
import { CONDITION_LABELS, getMissionPeriodKey } from '../utils/missionEngine';
import { COSMETIC_CATALOG } from '../utils/rankEngine';

interface AdminReferralsMissionsPanelProps {
  mode: 'referrals' | 'missions';
}

const BADGE_OPTIONS = COSMETIC_CATALOG.filter((c) => c.kind === 'badge');

export const AdminReferralsMissionsPanel: React.FC<AdminReferralsMissionsPanelProps> = ({
  mode,
}) => {
  const {
    allUsers,
    referralConfig,
    allReferrals,
    allReferralTransactions,
    missions,
    allMissionClaims,
    saveReferralConfig,
    adminVerifyAndCreditReferral,
    adminRejectReferral,
    adminManualReferralAdjustment,
    adminSaveMission,
    adminToggleMissionActive,
    adminDeleteMission,
    adminSeedDefaultMissions,
    adminMarkMissionProgressComplete,
    showToast,
  } = useArena();

  // ---- REFERRAL ADMIN STATE ----
  const [cfgDraft, setCfgDraft] = useState<ReferralConfig>(referralConfig);
  const [cfgSaving, setCfgSaving] = useState(false);
  const [refFilter, setRefFilter] = useState<'all' | 'Pending' | 'Successful' | 'RejectedOrExpired' | 'Flagged'>('all');
  const [refSearch, setRefSearch] = useState('');
  const [busyRefUid, setBusyRefUid] = useState<string | null>(null);
  const [rejectReasonInput, setRejectReasonInput] = useState('Suspicious or ineligible referral.');

  const [adjTargetUid, setAdjTargetUid] = useState('');
  const [adjAction, setAdjAction] = useState<AdminWalletAction>('AdminCredit');
  const [adjAmount, setAdjAmount] = useState('50');
  const [adjNote, setAdjNote] = useState('Manual referral bonus adjustment');
  const [adjBusy, setAdjBusy] = useState(false);

  // ---- MISSION ADMIN STATE ----
  const [editingMissionId, setEditingMissionId] = useState<string | null>(null);
  const [mTitle, setMTitle] = useState('');
  const [mDesc, setMDesc] = useState('');
  const [mFreq, setMFreq] = useState<MissionFrequency>('daily');
  const [mCond, setMCond] = useState<MissionConditionType>('join_tournament');
  const [mTarget, setMTarget] = useState(1);
  const [mCoins, setMCoins] = useState(35);
  const [mXp, setMXp] = useState(75);
  const [mCosmeticId, setMCosmeticId] = useState('');
  const [mCosmeticLabel, setMCosmeticLabel] = useState('');
  const [mSortOrder, setMSortOrder] = useState(10);
  const [mActive, setMActive] = useState(true);
  const [mSaving, setMSaving] = useState(false);
  const [seedingMissions, setSeedingMissions] = useState(false);
  const [confirmDeleteMissionId, setConfirmDeleteMissionId] = useState<string | null>(null);

  const [verifyUserUid, setVerifyUserUid] = useState('');
  const [verifyMissionId, setVerifyMissionId] = useState('');
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [claimSearch, setClaimSearch] = useState('');

  useEffect(() => {
    setCfgDraft(referralConfig);
  }, [referralConfig]);

  const referralStats = useMemo(() => {
    let pending = 0;
    let successful = 0;
    let flagged = 0;
    for (const r of allReferrals) {
      if (r.status === 'Pending') pending += 1;
      else if (r.status === 'Successful') successful += 1;
      if (r.fraudFlag || r.status === 'Rejected') flagged += 1;
    }
    const totalPaid = allReferralTransactions.reduce(
      (acc, tx) => acc + (tx.coinsCredited || 0),
      0,
    );
    return {
      total: allReferrals.length,
      pending,
      successful,
      flagged,
      totalPaid,
    };
  }, [allReferrals, allReferralTransactions]);

  const filteredReferrals = useMemo(() => {
    const q = refSearch.trim().toLowerCase();
    return allReferrals.filter((r: ReferralRecord) => {
      if (refFilter === 'Pending' && r.status !== 'Pending') return false;
      if (refFilter === 'Successful' && r.status !== 'Successful') return false;
      if (refFilter === 'RejectedOrExpired' && r.status !== 'Rejected' && r.status !== 'Expired') {
        return false;
      }
      if (refFilter === 'Flagged' && !r.fraudFlag) return false;
      if (!q) return true;
      return (
        r.referrerName.toLowerCase().includes(q) ||
        r.referrerCode.toLowerCase().includes(q) ||
        r.referredName.toLowerCase().includes(q) ||
        r.referredIgn.toLowerCase().includes(q) ||
        r.referredUid.toLowerCase().includes(q) ||
        r.referrerUid.toLowerCase().includes(q)
      );
    });
  }, [allReferrals, refFilter, refSearch]);

  const filteredClaims = useMemo(() => {
    const q = claimSearch.trim().toLowerCase();
    if (!q) return allMissionClaims;
    return allMissionClaims.filter(
      (c) =>
        c.userName.toLowerCase().includes(q) ||
        c.userId.toLowerCase().includes(q) ||
        c.missionTitle.toLowerCase().includes(q) ||
        c.periodKey.toLowerCase().includes(q),
    );
  }, [allMissionClaims, claimSearch]);

  const claimCountByUserPeriod = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of allMissionClaims) {
      const key = `${c.userId}_${c.periodKey}`;
      map.set(key, (map.get(key) || 0) + 1);
    }
    return map;
  }, [allMissionClaims]);

  const resetMissionForm = () => {
    setEditingMissionId(null);
    setMTitle('');
    setMDesc('');
    setMFreq('daily');
    setMCond('join_tournament');
    setMTarget(1);
    setMCoins(35);
    setMXp(75);
    setMCosmeticId('');
    setMCosmeticLabel('');
    setMSortOrder(10);
    setMActive(true);
  };

  const handleEditMission = (m: MissionDefinition) => {
    setEditingMissionId(m.id);
    setMTitle(m.title);
    setMDesc(m.description);
    setMFreq(m.frequency);
    setMCond(m.conditionType);
    setMTarget(m.targetCount);
    setMCoins(m.rewardCoins);
    setMXp(m.rewardXp);
    setMCosmeticId(m.rewardCosmeticId || '');
    setMCosmeticLabel(m.rewardCosmeticLabel || '');
    setMSortOrder(m.sortOrder || 1);
    setMActive(m.isActive);
  };

  const handleSaveMissionForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mTitle.trim().length < 3 || mDesc.trim().length < 5) {
      showToast('Enter mission title and description.', 'error');
      return;
    }
    setMSaving(true);
    try {
      const id = editingMissionId || `${mFreq}_${Date.now()}`;
      const selectedBadge = BADGE_OPTIONS.find((b) => b.id === mCosmeticId);
      const resolvedLabel = selectedBadge
        ? selectedBadge.name
        : mCosmeticId
          ? mCosmeticLabel.trim() || mCosmeticId
          : '';
      await adminSaveMission(
        {
          id,
          title: mTitle.trim(),
          description: mDesc.trim(),
          frequency: mFreq,
          conditionType: mCond,
          targetCount: Math.max(1, Math.trunc(Number(mTarget) || 1)),
          rewardCoins: Math.max(0, Math.trunc(Number(mCoins) || 0)),
          rewardXp: Math.max(0, Math.trunc(Number(mXp) || 0)),
          rewardCosmeticId: mCosmeticId.trim(),
          rewardCosmeticLabel: resolvedLabel,
          iconKey: mCond === 'win_verified_match' ? 'trophy' : 'swords',
          isActive: mActive,
          sortOrder: Math.max(0, Math.trunc(Number(mSortOrder) || 0)),
        },
        !editingMissionId,
      );
      resetMissionForm();
    } finally {
      setMSaving(false);
    }
  };

  if (mode === 'referrals') {
    return (
      <div className="space-y-6">
        {/* KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-5">
            <p className="text-xs text-slate-400">Total Invited</p>
            <p className="font-mono text-3xl font-bold text-white tabular-nums mt-1">
              {referralStats.total}
            </p>
          </div>
          <div className="bg-[#0D101B] border border-amber-500/30 rounded-2xl p-5">
            <p className="text-xs text-amber-300">Pending Review</p>
            <p className="font-mono text-3xl font-bold text-amber-300 tabular-nums mt-1">
              {referralStats.pending}
            </p>
          </div>
          <div className="bg-[#0D101B] border border-emerald-500/30 rounded-2xl p-5">
            <p className="text-xs text-emerald-300">Successful Payouts</p>
            <p className="font-mono text-3xl font-bold text-emerald-300 tabular-nums mt-1">
              {referralStats.successful}
            </p>
          </div>
          <div className="bg-[#0D101B] border border-violet-500/30 rounded-2xl p-5">
            <p className="text-xs text-violet-300">Coins Paid Out</p>
            <p className="font-mono text-2xl sm:text-3xl font-bold text-white tabular-nums mt-1">
              {referralStats.totalPaid.toLocaleString()}
            </p>
            <p className="text-[11px] text-red-300 mt-1">
              {referralStats.flagged} flagged/rejected
            </p>
          </div>
        </div>

        {/* Program Rules & Manual Adjustment */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setCfgSaving(true);
              try {
                await saveReferralConfig(cfgDraft);
              } finally {
                setCfgSaving(false);
              }
            }}
            className="lg:col-span-7 bg-[#0D101B] border border-slate-800/90 rounded-2xl p-5 space-y-4"
          >
            <div className="flex items-center gap-2">
              <Settings2 className="w-5 h-5 text-blue-400" />
              <h2 className="font-display text-xl font-bold text-white">
                Referral Program Configuration
              </h2>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="space-y-1">
                <label className="block text-[11px] text-slate-400">Reward DNex</label>
                <input
                  type="number"
                  min={0}
                  max={50000}
                  value={cfgDraft.rewardCoins}
                  onChange={(e) =>
                    setCfgDraft((p) => ({ ...p, rewardCoins: Math.max(0, Number(e.target.value) || 0) }))
                  }
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#070910] border border-slate-800 text-xs font-mono text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-[11px] text-slate-400">Reward XP</label>
                <input
                  type="number"
                  min={0}
                  max={10000}
                  value={cfgDraft.rewardXp}
                  onChange={(e) =>
                    setCfgDraft((p) => ({ ...p, rewardXp: Math.max(0, Number(e.target.value) || 0) }))
                  }
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#070910] border border-slate-800 text-xs font-mono text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-[11px] text-slate-400">Expiry (Days)</label>
                <input
                  type="number"
                  min={1}
                  max={90}
                  value={cfgDraft.expiryWindowDays}
                  onChange={(e) =>
                    setCfgDraft((p) => ({ ...p, expiryWindowDays: Math.max(1, Number(e.target.value) || 14) }))
                  }
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#070910] border border-slate-800 text-xs font-mono text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-[11px] text-slate-400">Daily Cap</label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={cfgDraft.maxDailyReferralsPerUser}
                  onChange={(e) =>
                    setCfgDraft((p) => ({
                      ...p,
                      maxDailyReferralsPerUser: Math.max(1, Number(e.target.value) || 10),
                    }))
                  }
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#070910] border border-slate-800 text-xs font-mono text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              {(
                [
                  { key: 'isActive', label: 'Program Active' },
                  { key: 'requireEmailVerified', label: 'Require Email Verified' },
                  { key: 'requireProfileComplete', label: 'Require Free Fire IGN + UID' },
                  { key: 'requireTournamentJoin', label: 'Require 1 Tournament Join' },
                ] as const
              ).map((toggle) => (
                <label
                  key={toggle.key}
                  className="flex items-center justify-between p-3 rounded-xl bg-[#070910] border border-slate-800 cursor-pointer"
                >
                  <span className="text-slate-200 font-medium">{toggle.label}</span>
                  <input
                    type="checkbox"
                    checked={Boolean(cfgDraft[toggle.key])}
                    onChange={(e) =>
                      setCfgDraft((p) => ({ ...p, [toggle.key]: e.target.checked }))
                    }
                    className="w-4 h-4 accent-blue-500"
                  />
                </label>
              ))}
            </div>

            <button
              type="submit"
              disabled={cfgSaving}
              className="min-h-[42px] px-5 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 text-xs font-semibold text-white cursor-pointer"
            >
              {cfgSaving ? 'Saving...' : 'Save Referral Config'}
            </button>
          </form>

          {/* Manual Audited Coin Adjustment */}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!adjTargetUid) {
                showToast('Select a player first.', 'error');
                return;
              }
              setAdjBusy(true);
              try {
                await adminManualReferralAdjustment({
                  targetUid: adjTargetUid,
                  action: adjAction,
                  amount: Math.trunc(Number(adjAmount) || 0),
                  note: adjNote.trim() || 'Manual referral adjustment',
                });
              } catch (err) {
                showToast(err instanceof Error ? err.message : 'Adjustment failed.', 'error');
              } finally {
                setAdjBusy(false);
              }
            }}
            className="lg:col-span-5 bg-[#0D101B] border border-slate-800/90 rounded-2xl p-5 space-y-4"
          >
            <div className="flex items-center gap-2">
              <Coins className="w-5 h-5 text-amber-400" />
              <h2 className="font-display text-xl font-bold text-white">
                Manual Referral Adjustment
              </h2>
            </div>

            <select
              value={adjTargetUid}
              onChange={(e) => setAdjTargetUid(e.target.value)}
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#070910] border border-slate-800 text-xs text-white"
            >
              <option value="">Select Player...</option>
              {allUsers.map((u) => (
                <option key={u.uid} value={u.uid}>
                  {u.displayName} ({u.ign || 'No IGN'}) · {u.referralCode || u.uid.slice(0, 8)}
                </option>
              ))}
            </select>

            <div className="grid grid-cols-2 gap-3">
              <select
                value={adjAction}
                onChange={(e) => setAdjAction(e.target.value as AdminWalletAction)}
                className="min-h-[42px] px-3 rounded-xl bg-[#070910] border border-slate-800 text-xs text-white"
              >
                <option value="AdminCredit">+ Credit Bonus</option>
                <option value="AdminCorrection">- Deduct Clawback</option>
              </select>
              <input
                type="number"
                min={1}
                max={100000}
                value={adjAmount}
                onChange={(e) => setAdjAmount(e.target.value)}
                placeholder="DNex Coins"
                className="min-h-[42px] px-3 rounded-xl bg-[#070910] border border-slate-800 text-xs font-mono text-white"
              />
            </div>

            <input
              type="text"
              value={adjNote}
              onChange={(e) => setAdjNote(e.target.value)}
              placeholder="Audit reason (required)"
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#070910] border border-slate-800 text-xs text-white"
            />

            <button
              type="submit"
              disabled={adjBusy}
              className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white cursor-pointer"
            >
              {adjBusy ? 'Applying...' : 'Apply Audited Adjustment'}
            </button>
          </form>
        </div>

        {/* Referral Queue & Anti-Abuse Moderation */}
        <section className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-5 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <UserPlus className="w-5 h-5 text-blue-400" />
              <h2 className="font-display text-xl font-bold text-white">
                Referral Moderation Queue ({filteredReferrals.length})
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={refSearch}
                  onChange={(e) => setRefSearch(e.target.value)}
                  placeholder="Search player, IGN, code..."
                  className="min-h-[38px] pl-8 pr-3 rounded-xl bg-[#070910] border border-slate-800 text-xs text-white"
                />
              </div>
              <div className="flex items-center gap-1 p-1 bg-[#070910] border border-slate-800 rounded-xl overflow-x-auto">
                {(
                  [
                    { key: 'all', label: 'All' },
                    { key: 'Pending', label: 'Pending' },
                    { key: 'Successful', label: 'Successful' },
                    { key: 'RejectedOrExpired', label: 'Rejected/Exp' },
                    { key: 'Flagged', label: 'Flagged' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() => setRefFilter(f.key)}
                    className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                      refFilter === f.key ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2 text-xs">
            <span className="text-slate-400 shrink-0">Default Reject Reason:</span>
            <input
              type="text"
              value={rejectReasonInput}
              onChange={(e) => setRejectReasonInput(e.target.value)}
              className="flex-1 min-h-[38px] px-3 rounded-xl bg-[#070910] border border-slate-800 text-xs text-white"
            />
          </div>

          {filteredReferrals.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">
              No referral records match the current filter.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[460px] overflow-y-auto pr-1">
              {filteredReferrals.map((r) => {
                const isBusy = busyRefUid === r.referredUid;
                return (
                  <div
                    key={r.id}
                    className="p-4 rounded-xl bg-[#070910] border border-slate-800/90 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-semibold text-white">{r.referrerName}</span>
                        <span className="font-mono text-blue-300">({r.referrerCode})</span>
                        <span className="text-slate-500">invited</span>
                        <span className="font-semibold text-violet-200">
                          {r.referredName} {r.referredIgn ? `[${r.referredIgn}]` : ''}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-semibold ${
                            r.status === 'Successful'
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : r.status === 'Pending'
                                ? 'bg-amber-500/15 text-amber-300'
                                : 'bg-red-500/15 text-red-300'
                          }`}
                        >
                          {r.status}
                        </span>
                        {r.fraudFlag && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-red-500/20 text-red-300 text-[10px] font-semibold">
                            <ShieldAlert className="w-3 h-3" />
                            Fraud Flag
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-400">
                        <span>Source: {r.attributionSource}</span>
                        <span>Device: {r.deviceFingerprintHash}</span>
                        <span>
                          Email: {r.eligibilityChecks.emailVerified ? '✓' : '✗'} · IGN/UID:{' '}
                          {r.eligibilityChecks.profileCompleted ? '✓' : '✗'} · Match:{' '}
                          {r.eligibilityChecks.tournamentJoined ? '✓' : '✗'}
                        </span>
                      </div>

                      {r.fraudReason && (
                        <p className="text-[11px] text-red-300">{r.fraudReason}</p>
                      )}
                    </div>

                    {r.status === 'Pending' && (
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={async () => {
                            setBusyRefUid(r.referredUid);
                            try {
                              await adminVerifyAndCreditReferral(r.referredUid);
                            } finally {
                              setBusyRefUid(null);
                            }
                          }}
                          className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Verify &amp; Credit
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={async () => {
                            setBusyRefUid(r.referredUid);
                            try {
                              await adminRejectReferral(r.referredUid, rejectReasonInput, false);
                            } finally {
                              setBusyRefUid(null);
                            }
                          }}
                          className="min-h-[38px] px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Reject
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={async () => {
                            setBusyRefUid(r.referredUid);
                            try {
                              await adminRejectReferral(
                                r.referredUid,
                                rejectReasonInput || 'Flagged for multi-account abuse',
                                true,
                              );
                            } finally {
                              setBusyRefUid(null);
                            }
                          }}
                          className="min-h-[38px] px-3 py-1.5 rounded-lg bg-red-500/15 hover:bg-red-500/25 border border-red-500/40 text-red-200 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <AlertTriangle className="w-3.5 h-3.5" />
                          Flag Fraud
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Referral Payout Ledger */}
        <section className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-5 space-y-3">
          <h2 className="font-display text-lg font-bold text-white">
            Verified Referral Payout Ledger ({allReferralTransactions.length})
          </h2>
          {allReferralTransactions.length === 0 ? (
            <p className="text-xs text-slate-400">No referral rewards paid yet.</p>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {allReferralTransactions.slice(0, 40).map((tx) => (
                <div
                  key={tx.id}
                  className="p-3 rounded-xl bg-[#070910] border border-slate-800/80 flex items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <p className="font-semibold text-white">
                      {tx.referrerName} ← {tx.referredName}
                    </p>
                    <p className="text-[11px] font-mono text-slate-400">{tx.id}</p>
                  </div>
                  <div className="text-right font-mono tabular-nums">
                    <p className="text-emerald-300 font-bold">+{tx.coinsCredited} DNex</p>
                    <p className="text-blue-300 text-[11px]">+{tx.xpCredited} XP</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    );
  }

  // ---- MODE: MISSIONS ----
  const activeCount = missions.filter((m) => m.isActive).length;
  const totalCoinsDistributed = allMissionClaims.reduce(
    (acc, c) => acc + (c.rewardCoins || 0),
    0,
  );
  const totalXpDistributed = allMissionClaims.reduce(
    (acc, c) => acc + (c.rewardXp || 0),
    0,
  );

  return (
    <div className="space-y-6">
      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-5">
          <p className="text-xs text-slate-400">Active Missions</p>
          <p className="font-mono text-3xl font-bold text-white tabular-nums mt-1">
            {activeCount} / {missions.length}
          </p>
        </div>
        <div className="bg-[#0D101B] border border-blue-500/30 rounded-2xl p-5">
          <p className="text-xs text-blue-300">Total Claims</p>
          <p className="font-mono text-3xl font-bold text-blue-300 tabular-nums mt-1">
            {allMissionClaims.length}
          </p>
        </div>
        <div className="bg-[#0D101B] border border-amber-500/30 rounded-2xl p-5">
          <p className="text-xs text-amber-300">DNex Coins Awarded</p>
          <p className="font-mono text-2xl sm:text-3xl font-bold text-amber-300 tabular-nums mt-1">
            {totalCoinsDistributed.toLocaleString()}
          </p>
        </div>
        <div className="bg-[#0D101B] border border-violet-500/30 rounded-2xl p-5">
          <p className="text-xs text-violet-300">Total XP Awarded</p>
          <p className="font-mono text-2xl sm:text-3xl font-bold text-violet-300 tabular-nums mt-1">
            {totalXpDistributed.toLocaleString()}
          </p>
        </div>
      </div>

      {/* Create / Edit Mission Form + Seed Action */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={(e) => void handleSaveMissionForm(e)}
          className="lg:col-span-7 bg-[#0D101B] border border-slate-800/90 rounded-2xl p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Gift className="w-5 h-5 text-violet-400" />
              <h2 className="font-display text-xl font-bold text-white">
                {editingMissionId ? 'Edit Mission' : 'Create Daily / Weekly Mission'}
              </h2>
            </div>
            <button
              type="button"
              disabled={seedingMissions}
              onClick={async () => {
                setSeedingMissions(true);
                try {
                  await adminSeedDefaultMissions();
                } finally {
                  setSeedingMissions(false);
                }
              }}
              className="min-h-[36px] px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-blue-300 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${seedingMissions ? 'animate-spin' : ''}`} />
              Seed Default Missions
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1 sm:col-span-2">
              <label className="block text-[11px] text-slate-400">Mission Title</label>
              <input
                type="text"
                required
                value={mTitle}
                onChange={(e) => setMTitle(e.target.value)}
                placeholder="e.g. Daily Squad Drop"
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#070910] border border-slate-800 text-xs text-white"
              />
            </div>

            <div className="space-y-1 sm:col-span-2">
              <label className="block text-[11px] text-slate-400">Description</label>
              <input
                type="text"
                required
                value={mDesc}
                onChange={(e) => setMDesc(e.target.value)}
                placeholder="Explain what players must complete"
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#070910] border border-slate-800 text-xs text-white"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] text-slate-400">Frequency</label>
              <select
                value={mFreq}
                onChange={(e) => setMFreq(e.target.value as MissionFrequency)}
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#070910] border border-slate-800 text-xs text-white"
              >
                <option value="daily">Daily (IST Midnight Reset)</option>
                <option value="weekly">Weekly (IST Monday Reset)</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] text-slate-400">Verified Condition</label>
              <select
                value={mCond}
                onChange={(e) => setMCond(e.target.value as MissionConditionType)}
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#070910] border border-slate-800 text-xs text-white"
              >
                {(Object.keys(CONDITION_LABELS) as MissionConditionType[]).map((key) => (
                  <option key={key} value={key}>
                    {CONDITION_LABELS[key]}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] text-slate-400">Target Count</label>
              <input
                type="number"
                min={1}
                max={100}
                value={mTarget}
                onChange={(e) => setMTarget(Math.max(1, Number(e.target.value) || 1))}
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#070910] border border-slate-800 text-xs font-mono text-white"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] text-slate-400">Sort Order</label>
              <input
                type="number"
                min={0}
                max={999}
                value={mSortOrder}
                onChange={(e) => setMSortOrder(Math.max(0, Number(e.target.value) || 0))}
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#070910] border border-slate-800 text-xs font-mono text-white"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] text-slate-400">Reward DNex Coins</label>
              <input
                type="number"
                min={0}
                max={50000}
                value={mCoins}
                onChange={(e) => setMCoins(Math.max(0, Number(e.target.value) || 0))}
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#070910] border border-slate-800 text-xs font-mono text-white"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] text-slate-400">Reward XP</label>
              <input
                type="number"
                min={0}
                max={10000}
                value={mXp}
                onChange={(e) => setMXp(Math.max(0, Number(e.target.value) || 0))}
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#070910] border border-slate-800 text-xs font-mono text-white"
              />
            </div>

            <div className="space-y-1 sm:col-span-2">
              <label className="block text-[11px] text-slate-400">
                Optional Cosmetic Badge Reward
              </label>
              <select
                value={mCosmeticId}
                onChange={(e) => {
                  const val = e.target.value;
                  setMCosmeticId(val);
                  const found = BADGE_OPTIONS.find((b) => b.id === val);
                  setMCosmeticLabel(found ? found.name : '');
                }}
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#070910] border border-slate-800 text-xs text-white"
              >
                <option value="">None (Coins + XP Only)</option>
                {BADGE_OPTIONS.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.requiredTier})
                  </option>
                ))}
                <option value="badge_iron_recruit">Verified Competitor Badge</option>
                <option value="badge_gold_sovereign">Booyah Champion Crest</option>
              </select>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={mActive}
              onChange={(e) => setMActive(e.target.checked)}
              className="w-4 h-4 accent-blue-500"
            />
            Mission is Active and visible to players
          </label>

          <div className="flex items-center gap-2">
            <button
              type="submit"
              disabled={mSaving}
              className="min-h-[42px] px-5 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {mSaving ? 'Saving...' : editingMissionId ? 'Update Mission' : 'Create Mission'}
            </button>
            {editingMissionId && (
              <button
                type="button"
                onClick={resetMissionForm}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-800 text-xs font-semibold text-slate-200 cursor-pointer"
              >
                Cancel Edit
              </button>
            )}
          </div>
        </form>

        {/* Admin Verify Player Mission Progress */}
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!verifyUserUid || !verifyMissionId) {
              showToast('Select both a player and a mission.', 'error');
              return;
            }
            const targetMission = missions.find((m) => m.id === verifyMissionId);
            setVerifyBusy(true);
            try {
              await adminMarkMissionProgressComplete({
                targetUid: verifyUserUid,
                missionId: verifyMissionId,
                periodKey: targetMission
                  ? getMissionPeriodKey(targetMission.frequency)
                  : undefined,
              });
            } finally {
              setVerifyBusy(false);
            }
          }}
          className="lg:col-span-5 bg-[#0D101B] border border-slate-800/90 rounded-2xl p-5 space-y-4"
        >
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-400" />
            <h2 className="font-display text-xl font-bold text-white">
              Verify Player Progress
            </h2>
          </div>
          <p className="text-xs text-slate-400">
            Mark a player&apos;s mission as verified for the current IST period (for multi-step or manual tournament overrides).
          </p>

          <select
            value={verifyUserUid}
            onChange={(e) => setVerifyUserUid(e.target.value)}
            className="w-full min-h-[42px] px-3 rounded-xl bg-[#070910] border border-slate-800 text-xs text-white"
          >
            <option value="">Select Player...</option>
            {allUsers.map((u) => (
              <option key={u.uid} value={u.uid}>
                {u.displayName} ({u.ign || 'No IGN'})
              </option>
            ))}
          </select>

          <select
            value={verifyMissionId}
            onChange={(e) => setVerifyMissionId(e.target.value)}
            className="w-full min-h-[42px] px-3 rounded-xl bg-[#070910] border border-slate-800 text-xs text-white"
          >
            <option value="">Select Mission...</option>
            {missions.map((m) => (
              <option key={m.id} value={m.id}>
                [{m.frequency.toUpperCase()}] {m.title}
              </option>
            ))}
          </select>

          <button
            type="submit"
            disabled={verifyBusy}
            className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-xs font-semibold text-emerald-200 cursor-pointer"
          >
            {verifyBusy ? 'Verifying...' : 'Mark Verified for Current Period'}
          </button>
        </form>
      </div>

      {/* Configured Missions List */}
      <section className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Trophy className="w-5 h-5 text-amber-400" />
          <h2 className="font-display text-xl font-bold text-white">
            Configured Missions ({missions.length})
          </h2>
        </div>

        <div className="space-y-2.5">
          {missions.map((m) => (
            <div
              key={m.id}
              className="p-4 rounded-xl bg-[#070910] border border-slate-800/90 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                      m.frequency === 'daily'
                        ? 'bg-blue-500/15 text-blue-300'
                        : 'bg-violet-500/15 text-violet-300'
                    }`}
                  >
                    {m.frequency}
                  </span>
                  <span className="text-sm font-bold text-white">{m.title}</span>
                  <span
                    className={`px-2 py-0.5 rounded-md text-[10px] font-semibold ${
                      m.isActive
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {m.isActive ? 'Active' : 'Paused'}
                  </span>
                </div>
                <p className="text-xs text-slate-400">
                  {CONDITION_LABELS[m.conditionType]} · Target: {m.targetCount} ·{' '}
                  <span className="text-amber-300 font-mono">+{m.rewardCoins} DNex</span> ·{' '}
                  <span className="text-blue-300 font-mono">+{m.rewardXp} XP</span>
                  {m.rewardCosmeticLabel ? ` · Badge: ${m.rewardCosmeticLabel}` : ''}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void adminToggleMissionActive(m.id, !m.isActive)}
                  className="min-h-[36px] px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 cursor-pointer"
                >
                  {m.isActive ? 'Pause' : 'Activate'}
                </button>
                <button
                  type="button"
                  onClick={() => handleEditMission(m)}
                  className="min-h-[36px] px-3 py-1.5 rounded-lg bg-blue-500/15 hover:bg-blue-500/25 border border-blue-500/35 text-xs font-semibold text-blue-200 cursor-pointer"
                >
                  Edit
                </button>
                {confirmDeleteMissionId === m.id ? (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={async () => {
                        await adminDeleteMission(m.id);
                        setConfirmDeleteMissionId(null);
                      }}
                      className="min-h-[36px] px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold cursor-pointer"
                    >
                      Confirm
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteMissionId(null)}
                      className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-slate-800 text-slate-300 text-xs cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteMissionId(m.id)}
                    className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-red-500/15 hover:bg-red-500/25 border border-red-500/35 text-red-300 text-xs cursor-pointer"
                    aria-label={`Delete ${m.title}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Mission Claims & Suspicious Activity Review */}
      <section className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-violet-400" />
            <h2 className="font-display text-xl font-bold text-white">
              Claims &amp; Suspicious Activity Review ({filteredClaims.length})
            </h2>
          </div>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={claimSearch}
              onChange={(e) => setClaimSearch(e.target.value)}
              placeholder="Search player or periodKey..."
              className="min-h-[38px] pl-8 pr-3 rounded-xl bg-[#070910] border border-slate-800 text-xs text-white"
            />
          </div>
        </div>

        {filteredClaims.length === 0 ? (
          <p className="text-xs text-slate-400">No mission claims recorded yet.</p>
        ) : (
          <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
            {filteredClaims.slice(0, 60).map((c) => {
              const burstCount = claimCountByUserPeriod.get(`${c.userId}_${c.periodKey}`) || 0;
              const isHighVolume = burstCount >= 6;
              return (
                <div
                  key={c.id}
                  className="p-3 rounded-xl bg-[#070910] border border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-white">{c.userName}</span>
                      <span className="text-slate-400">claimed</span>
                      <span className="text-blue-300 font-semibold">{c.missionTitle}</span>
                      <span className="px-1.5 py-0.5 rounded bg-slate-800 text-[10px] font-mono text-slate-300">
                        {c.periodKey}
                      </span>
                      {isHighVolume && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 text-[10px] font-semibold">
                          <AlertTriangle className="w-3 h-3" />
                          High Burst ({burstCount})
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] font-mono text-slate-500">
                      Proof: {c.proofRefId || c.userId} · {c.id}
                    </p>
                  </div>
                  <div className="text-right font-mono tabular-nums shrink-0">
                    <span className="text-amber-300 font-bold">+{c.rewardCoins} DNex</span>
                    <span className="mx-1.5 text-slate-600">·</span>
                    <span className="text-blue-300">+{c.rewardXp} XP</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
