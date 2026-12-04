import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  Flag,
  Search,
  ShieldAlert,
  Swords,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useArena } from '../context/ArenaContext';
import { RivalReportStatus } from '../types';
import { getDeeNexPlayerCode } from '../utils/rivalEngine';

function formatAdminDate(ts: unknown): string {
  if (!ts) return 'Recent';
  let ms = 0;
  if (typeof ts === 'number' && Number.isFinite(ts)) ms = ts;
  else if (typeof ts === 'object') {
    const o = ts as { toMillis?: () => number; seconds?: number };
    if (typeof o.toMillis === 'function') {
      try {
        ms = o.toMillis();
      } catch {
        ms = 0;
      }
    } else if (typeof o.seconds === 'number') {
      ms = o.seconds * 1000;
    }
  }
  if (!ms) return 'Recent';
  try {
    return new Intl.DateTimeFormat('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toLocaleString();
  }
}

export const AdminRivalsPanel: React.FC = () => {
  const {
    allAdminRivalries,
    allAdminRivalReports,
    allUsers,
    adminAuditLogs,
    adminResolveRivalReport,
    adminRemoveRivalry,
    showToast,
  } = useArena();

  const [reportFilter, setReportFilter] = useState<'ALL' | RivalReportStatus>('ALL');
  const [rivalrySearch, setRivalrySearch] = useState('');
  const [resolutionNotes, setResolutionNotes] = useState<Record<string, string>>({});
  const [removeReasons, setRemoveReasons] = useState<Record<string, string>>({});
  const [confirmRemovePairId, setConfirmRemovePairId] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const bannedUids = useMemo(() => {
    const s = new Set<string>();
    for (const u of allUsers) {
      if (u.isBanned) s.add(u.uid);
    }
    return s;
  }, [allUsers]);

  const reportedPairIds = useMemo(() => {
    const s = new Set<string>();
    for (const rep of allAdminRivalReports) {
      if (rep.pairId && (rep.status === 'Open' || rep.status === 'Investigating')) {
        s.add(rep.pairId);
      }
    }
    return s;
  }, [allAdminRivalReports]);

  const filteredReports = useMemo(() => {
    if (reportFilter === 'ALL') return allAdminRivalReports;
    return allAdminRivalReports.filter((r) => r.status === reportFilter);
  }, [allAdminRivalReports, reportFilter]);

  const filteredRivalries = useMemo(() => {
    const q = rivalrySearch.trim().toLowerCase();
    if (!q) return allAdminRivalries;
    return allAdminRivalries.filter(
      (r) =>
        r.id.toLowerCase().includes(q) ||
        r.userAName.toLowerCase().includes(q) ||
        r.userBName.toLowerCase().includes(q) ||
        r.userA.toLowerCase().includes(q) ||
        r.userB.toLowerCase().includes(q) ||
        getDeeNexPlayerCode(r.userA).toLowerCase().includes(q) ||
        getDeeNexPlayerCode(r.userB).toLowerCase().includes(q),
    );
  }, [allAdminRivalries, rivalrySearch]);

  const rivalModLogs = useMemo(
    () => adminAuditLogs.filter((l) => l.category === 'RivalModeration').slice(0, 15),
    [adminAuditLogs],
  );

  const openReportCount = allAdminRivalReports.filter(
    (r) => r.status === 'Open' || r.status === 'Investigating',
  ).length;

  const flaggedRivalryCount = allAdminRivalries.filter(
    (r) => bannedUids.has(r.userA) || bannedUids.has(r.userB) || reportedPairIds.has(r.id),
  ).length;

  const handleResolve = async (reportId: string, status: RivalReportStatus) => {
    setBusyKey(`rep_${reportId}`);
    try {
      const note = resolutionNotes[reportId]?.trim() || `Marked ${status} by admin.`;
      await adminResolveRivalReport(reportId, status, note);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Report update failed.', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const handleAdminRemove = async (pairId: string) => {
    setBusyKey(`rem_${pairId}`);
    try {
      const reason =
        removeReasons[pairId]?.trim() || 'Removed by administrator after rivalry integrity review.';
      await adminRemoveRivalry(pairId, reason);
      setConfirmRemovePairId(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to remove rivalry.', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-5">
          <p className="text-xs text-slate-400">Active Rivalries</p>
          <p className="font-mono text-3xl font-bold text-white tabular-nums mt-1">
            {allAdminRivalries.length}
          </p>
          <p className="text-[11px] text-blue-300 mt-1">Max 3 active slots per player</p>
        </div>
        <div className="bg-[#0D101B] border border-amber-500/35 rounded-2xl p-5">
          <p className="text-xs text-amber-300">Open Rival Reports</p>
          <p className="font-mono text-3xl font-bold text-amber-200 tabular-nums mt-1">
            {openReportCount}
          </p>
          <p className="text-[11px] text-slate-400 mt-1">Total reports: {allAdminRivalReports.length}</p>
        </div>
        <div className="bg-[#0D101B] border border-red-500/35 rounded-2xl p-5">
          <p className="text-xs text-red-300">Suspicious / Flagged Pairs</p>
          <p className="font-mono text-3xl font-bold text-red-200 tabular-nums mt-1">
            {flaggedRivalryCount}
          </p>
          <p className="text-[11px] text-slate-400 mt-1">Suspended participant or open report</p>
        </div>
      </div>

      {/* Reported Rivalries Moderation Queue */}
      <section className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-bold text-white flex items-center gap-2">
              <Flag className="w-5 h-5 text-amber-300" />
              Reported Rivalries Queue
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Review cheating, harassment, or win-trading reports and remove abusive rivalries atomically.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(['ALL', 'Open', 'Investigating', 'Resolved', 'Dismissed'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setReportFilter(st)}
                className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                  reportFilter === st
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        {filteredReports.length === 0 ? (
          <div className="p-6 rounded-xl bg-[#070910] border border-slate-800 text-xs text-slate-400 text-center">
            No rival reports match this filter.
          </div>
        ) : (
          <div className="space-y-3">
            {filteredReports.map((rep) => {
              const pairStillActive = Boolean(
                rep.pairId && allAdminRivalries.some((r) => r.id === rep.pairId),
              );

              return (
                <div
                  key={rep.id}
                  className="p-4 rounded-xl bg-[#070910] border border-slate-800/90 space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            rep.status === 'Open'
                              ? 'bg-amber-500/20 text-amber-300'
                              : rep.status === 'Investigating'
                                ? 'bg-blue-500/20 text-blue-300'
                                : rep.status === 'Resolved'
                                  ? 'bg-emerald-500/20 text-emerald-300'
                                  : 'bg-slate-800 text-slate-400'
                          }`}
                        >
                          {rep.status}
                        </span>
                        <span className="text-sm font-bold text-white">{rep.reason}</span>
                      </div>
                      <p className="text-xs text-slate-300">
                        Reporter: <span className="font-semibold text-white">{rep.reporterName}</span>{' '}
                        ({getDeeNexPlayerCode(rep.reporterUid)}) &rarr; Target:{' '}
                        <span className="font-semibold text-red-300">{rep.targetName}</span> (
                        {getDeeNexPlayerCode(rep.targetUid)})
                      </p>
                      {rep.details && <p className="text-xs text-slate-400">{rep.details}</p>}
                      {rep.pairId && (
                        <p className="text-[11px] font-mono text-slate-500">Pair ID: {rep.pairId}</p>
                      )}
                      {rep.resolutionNote && (
                        <p className="text-[11px] text-emerald-300">
                          Resolution: {rep.resolutionNote}
                        </p>
                      )}
                    </div>

                    <span className="text-[11px] font-mono text-slate-500 shrink-0">
                      {formatAdminDate(rep.createdAt)}
                    </span>
                  </div>

                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-2 border-t border-slate-800/70">
                    <input
                      type="text"
                      value={resolutionNotes[rep.id] ?? ''}
                      onChange={(e) =>
                        setResolutionNotes((prev) => ({ ...prev, [rep.id]: e.target.value }))
                      }
                      placeholder="Resolution note..."
                      className="flex-1 min-h-[38px] px-3 py-1.5 rounded-lg bg-[#0D101B] border border-slate-800 text-xs text-white"
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={busyKey === `rep_${rep.id}`}
                        onClick={() => void handleResolve(rep.id, 'Investigating')}
                        className="min-h-[38px] px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-blue-300 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Investigate
                      </button>
                      <button
                        type="button"
                        disabled={busyKey === `rep_${rep.id}`}
                        onClick={() => void handleResolve(rep.id, 'Resolved')}
                        className="min-h-[38px] px-3 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-300 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Resolve
                      </button>
                      <button
                        type="button"
                        disabled={busyKey === `rep_${rep.id}`}
                        onClick={() => void handleResolve(rep.id, 'Dismissed')}
                        className="min-h-[38px] px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Dismiss
                      </button>
                      {pairStillActive && (
                        <button
                          type="button"
                          disabled={busyKey === `rem_${rep.pairId}`}
                          onClick={() => void handleAdminRemove(rep.pairId)}
                          className="min-h-[38px] px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Remove Rivalry
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Active Rivalries Directory & Fraud Removal */}
      <section className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-bold text-white flex items-center gap-2">
              <Swords className="w-5 h-5 text-violet-300" />
              All Active Rivalries ({filteredRivalries.length})
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Search active rival pairs, inspect H2H tallies, and dissolve fraudulent or abusive rivalries atomically.
            </p>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={rivalrySearch}
              onChange={(e) => setRivalrySearch(e.target.value)}
              placeholder="Search player name, UID, or pair ID..."
              className="w-full min-h-[40px] pl-9 pr-3 py-1.5 rounded-xl bg-[#070910] border border-slate-800 text-xs text-white"
            />
          </div>
        </div>

        {filteredRivalries.length === 0 ? (
          <div className="p-6 rounded-xl bg-[#070910] border border-slate-800 text-xs text-slate-400 text-center">
            No active rivalries match your search.
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredRivalries.map((r) => {
              const hasBannedUser = bannedUids.has(r.userA) || bannedUids.has(r.userB);
              const hasOpenReport = reportedPairIds.has(r.id);

              return (
                <div
                  key={r.id}
                  className={`p-4 rounded-xl bg-[#070910] border space-y-3 ${
                    hasBannedUser || hasOpenReport ? 'border-red-500/45' : 'border-slate-800/90'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-white">
                          {r.userAName} <span className="text-violet-400">vs</span> {r.userBName}
                        </span>
                        {hasBannedUser && (
                          <span className="px-2 py-0.5 rounded bg-red-500/20 text-red-300 text-[10px] font-bold inline-flex items-center gap-1">
                            <ShieldAlert className="w-3 h-3" />
                            Suspended Account
                          </span>
                        )}
                        {hasOpenReport && (
                          <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-bold inline-flex items-center gap-1">
                            <AlertTriangle className="w-3 h-3" />
                            Reported Pair
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] font-mono text-slate-400 break-all">
                        {getDeeNexPlayerCode(r.userA)} vs {getDeeNexPlayerCode(r.userB)} · Pair: {r.id}
                      </p>
                    </div>

                    <div className="flex items-center gap-4 text-xs font-mono tabular-nums shrink-0">
                      <span className="text-blue-300">
                        {r.winsA}W - {r.winsB}L - {r.draws}D
                      </span>
                      <span className="text-slate-400">{r.totalMatches} verified</span>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-2 border-t border-slate-800/70">
                    <input
                      type="text"
                      value={removeReasons[r.id] ?? ''}
                      onChange={(e) =>
                        setRemoveReasons((prev) => ({ ...prev, [r.id]: e.target.value }))
                      }
                      placeholder="Removal reason for audit log..."
                      className="flex-1 min-h-[38px] px-3 py-1.5 rounded-lg bg-[#0D101B] border border-slate-800 text-xs text-white"
                    />
                    {confirmRemovePairId === r.id ? (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={busyKey === `rem_${r.id}`}
                          onClick={() => void handleAdminRemove(r.id)}
                          className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold cursor-pointer"
                        >
                          {busyKey === `rem_${r.id}` ? 'Removing...' : 'Confirm Remove'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmRemovePairId(null)}
                          className="min-h-[38px] px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300 text-xs cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmRemovePairId(r.id)}
                        className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-red-500/15 hover:bg-red-500/25 border border-red-500/35 text-red-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Remove Rivalry
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Rival Moderation Audit Logs */}
      {rivalModLogs.length > 0 && (
        <section className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-5 space-y-3">
          <h3 className="font-display text-lg font-bold text-white">
            Recent Rival Moderation Logs
          </h3>
          <div className="space-y-2">
            {rivalModLogs.map((log) => (
              <div
                key={log.id}
                className="p-3 rounded-xl bg-[#070910] border border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div>
                  <p className="font-semibold text-white">
                    {log.action} · <span className="text-blue-300">{log.targetUserName}</span>
                  </p>
                  <p className="text-slate-400">{log.note}</p>
                </div>
                <span className="text-[11px] font-mono text-slate-500 shrink-0">
                  {formatAdminDate(log.createdAt)}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
