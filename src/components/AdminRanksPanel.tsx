import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Calendar,
  CheckCircle2,
  Crown,
  History,
  RefreshCw,
  Search,
  Settings2,
  ShieldAlert,
  Sliders,
  Sparkles,
  Swords,
  XCircle,
} from 'lucide-react';
import { useArena } from '../context/ArenaContext';
import { RankConfig, Tournament, VerificationStatus } from '../types';
import {
  RANK_TIERS,
  calculateParticipantDrDelta,
  calculateSeasonSoftResetDr,
  formatRankName,
} from '../utils/rankEngine';
import { RankEmblem } from './RankEmblem';

type AdminRanksTab = 'verify' | 'players' | 'seasons' | 'rules' | 'audit';

interface DraftParticipant {
  userId: string;
  ign: string;
  ffUid: string;
  placement: number; // 1, 2, 3, 0
  wonMatch: boolean;
  lostMatch: boolean;
  kills: number;
  isMvp: boolean;
}

export const AdminRanksPanel: React.FC = () => {
  const {
    tournaments,
    allRegistrations,
    allUsers,
    results,
    rankProfiles,
    allRatingHistory,
    seasons,
    activeSeason,
    rankConfig,
    matchVerifications,
    rankAuditLogs,
    saveRankConfig,
    processVerifiedTournamentRating,
    updateMatchVerificationStatus,
    adminAdjustPlayerRating,
    adminGrantLegendException,
    createOrUpdateSeason,
    closeSeasonAndSoftReset,
    showToast,
  } = useArena();

  const [subTab, setSubTab] = useState<AdminRanksTab>('verify');

  // Verify Match State
  const [selectedTid, setSelectedTid] = useState('');
  const [mvpUid, setMvpUid] = useState('');
  const [participants, setParticipants] = useState<DraftParticipant[]>([]);
  const [disputeNote, setDisputeNote] = useState('');
  const [verifyBusy, setVerifyBusy] = useState(false);

  // Player Search & Audited Adjustments
  const [playerQuery, setPlayerQuery] = useState('');
  const [selectedPlayerUid, setSelectedPlayerUid] = useState('');
  const [adjDelta, setAdjDelta] = useState<number>(25);
  const [adjReason, setAdjReason] = useState('');
  const [legendReason, setLegendReason] = useState('');
  const [adjBusy, setAdjBusy] = useState(false);

  // Seasons State
  const [newSeasonId, setNewSeasonId] = useState(() => `season_${(activeSeason?.seasonNumber || 1) + 1}`);
  const [newSeasonName, setNewSeasonName] = useState(
    () => `Season ${(activeSeason?.seasonNumber || 1) + 1}: Rising Champions`,
  );
  const [newSeasonStart, setNewSeasonStart] = useState('2027-02-01');
  const [newSeasonEnd, setNewSeasonEnd] = useState('2027-04-30');
  const [seasonBusy, setSeasonBusy] = useState(false);

  // Configurable Rules Draft
  const [cfgDraft, setCfgDraft] = useState<RankConfig>(rankConfig);
  const [cfgSaving, setCfgSaving] = useState(false);

  React.useEffect(() => {
    setCfgDraft(rankConfig);
  }, [rankConfig]);

  const distribution = useMemo(() => {
    const counts = new Map<string, number>();
    for (const t of RANK_TIERS) counts.set(t.tier, 0);
    for (const p of rankProfiles) {
      counts.set(p.tier, (counts.get(p.tier) || 0) + 1);
    }
    const maxCount = Math.max(1, ...Array.from(counts.values()));
    return RANK_TIERS.map((t) => ({
      ...t,
      count: counts.get(t.tier) || 0,
      pctWidth: Math.round(((counts.get(t.tier) || 0) / maxCount) * 100),
    }));
  }, [rankProfiles]);

  const selectedTourney: Tournament | undefined = useMemo(
    () => tournaments.find((t) => t.id === selectedTid),
    [tournaments, selectedTid],
  );

  const selectedVerification = useMemo(
    () => matchVerifications.find((v) => v.tournamentId === selectedTid) || null,
    [matchVerifications, selectedTid],
  );

  const handleLoadTournamentParticipants = (tid: string) => {
    setSelectedTid(tid);
    setDisputeNote('');
    setMvpUid('');
    if (!tid) {
      setParticipants([]);
      return;
    }

    const res = results.find((r) => r.tournamentId === tid);
    const regs = allRegistrations.filter((r) => r.tournamentId === tid && r.status === 'Approved');
    const draftMap = new Map<string, DraftParticipant>();

    for (const r of regs) {
      draftMap.set(r.userId, {
        userId: r.userId,
        ign: r.ign || r.playerName || 'Player',
        ffUid: r.ffUid || '',
        placement: 0,
        wonMatch: false,
        lostMatch: false,
        kills: 0,
        isMvp: false,
      });
    }

    if (res) {
      const applyWinner = (
        uid: string,
        ign: string,
        ffUid: string,
        kills: number,
        placement: number,
      ) => {
        if (!uid) return;
        const prev = draftMap.get(uid);
        draftMap.set(uid, {
          userId: uid,
          ign: ign || prev?.ign || 'Player',
          ffUid: ffUid || prev?.ffUid || '',
          placement,
          wonMatch: placement === 1,
          lostMatch: false,
          kills: Math.max(kills || 0, prev?.kills || 0),
          isMvp: placement === 1,
        });
        if (placement === 1) setMvpUid(uid);
      };

      applyWinner(
        res.firstPlace.userId,
        res.firstPlace.ign,
        res.firstPlace.ffUid,
        res.firstPlace.kills || 0,
        1,
      );
      applyWinner(
        res.secondPlace.userId,
        res.secondPlace.ign,
        res.secondPlace.ffUid,
        res.secondPlace.kills || 0,
        2,
      );
      applyWinner(
        res.thirdPlace.userId,
        res.thirdPlace.ign,
        res.thirdPlace.ffUid,
        res.thirdPlace.kills || 0,
        3,
      );

      for (const kr of res.killRewards || []) {
        if (!kr.userId) continue;
        const prev = draftMap.get(kr.userId);
        if (prev) {
          draftMap.set(kr.userId, { ...prev, kills: Math.max(prev.kills, kr.kills || 0) });
        }
      }
    }

    setParticipants(Array.from(draftMap.values()));
  };

  const handleVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTourney || participants.length === 0) {
      showToast('Select a tournament with linked player accounts.', 'error');
      return;
    }
    setVerifyBusy(true);
    try {
      const mvpPlayer = participants.find((p) => p.userId === mvpUid);
      await processVerifiedTournamentRating({
        tournament: selectedTourney,
        participants: participants.map((p) => ({
          ...p,
          isMvp: p.userId === mvpUid || p.isMvp,
        })),
        mvpUserId: mvpUid || '',
        mvpIgn: mvpPlayer?.ign || '',
      });
    } catch {
      // Handled by context toast
    } finally {
      setVerifyBusy(false);
    }
  };

  const handleVerificationDecision = async (status: VerificationStatus) => {
    if (!selectedTid) return;
    setVerifyBusy(true);
    try {
      await updateMatchVerificationStatus(selectedTid, status, disputeNote || `${status} by Admin`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Status update failed.', 'error');
    } finally {
      setVerifyBusy(false);
    }
  };

  const filteredRankPlayers = useMemo(() => {
    const q = playerQuery.trim().toLowerCase();
    return [...rankProfiles]
      .sort((a, b) => b.dr - a.dr)
      .filter((p) => {
        if (!q) return true;
        return (
          p.displayName.toLowerCase().includes(q) ||
          p.ign.toLowerCase().includes(q) ||
          p.username.toLowerCase().includes(q) ||
          p.uid.toLowerCase().includes(q)
        );
      });
  }, [rankProfiles, playerQuery]);

  const selectedRankPlayer = useMemo(
    () => rankProfiles.find((p) => p.uid === selectedPlayerUid) || null,
    [rankProfiles, selectedPlayerUid],
  );

  const selectedPlayerRatingLogs = useMemo(
    () => allRatingHistory.filter((r) => r.userId === selectedPlayerUid),
    [allRatingHistory, selectedPlayerUid],
  );

  const handleApplyAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPlayerUid) return;
    setAdjBusy(true);
    try {
      await adminAdjustPlayerRating({
        targetUid: selectedPlayerUid,
        drDelta: adjDelta,
        reason: adjReason,
      });
      setAdjReason('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Adjustment failed.', 'error');
    } finally {
      setAdjBusy(false);
    }
  };

  const handleGrantLegend = async () => {
    if (!selectedPlayerUid) return;
    setAdjBusy(true);
    try {
      await adminGrantLegendException({
        targetUid: selectedPlayerUid,
        reason: legendReason,
      });
      setLegendReason('');
    } catch {
      // Toast handled
    } finally {
      setAdjBusy(false);
    }
  };

  const handleSaveRules = async (e: React.FormEvent) => {
    e.preventDefault();
    setCfgSaving(true);
    try {
      await saveRankConfig(cfgDraft);
    } finally {
      setCfgSaving(false);
    }
  };

  const handleCloseSeason = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSeason) return;
    setSeasonBusy(true);
    try {
      await closeSeasonAndSoftReset({
        endingSeasonId: activeSeason.id,
        nextSeasonName: newSeasonName,
        nextSeasonStartDate: newSeasonStart,
        nextSeasonEndDate: newSeasonEnd,
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Season close failed.', 'error');
    } finally {
      setSeasonBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Distribution Analytics Card */}
      <section className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-violet-400" />
            <h2 className="font-display text-2xl font-bold text-white">
              Rank Distribution &amp; Rating Control
            </h2>
          </div>
          <span className="text-xs font-mono text-amber-300">
            Active: {activeSeason?.name} · {rankProfiles.length} Ranked Players
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 lg:grid-cols-10 gap-2.5">
          {distribution.map((d) => (
            <div
              key={d.tier}
              className="p-2.5 rounded-xl bg-[#070910] border border-slate-800/90 flex flex-col items-center text-center gap-1.5"
            >
              <RankEmblem tier={d.tier} division={d.hasDivisions ? 'I' : ''} size="xs" />
              <span className={`text-[10px] font-bold truncate w-full ${d.textClass}`}>
                {d.shortLabel}
              </span>
              <span className="font-mono text-sm font-extrabold text-white tabular-nums">
                {d.count}
              </span>
              <div className="w-full h-1 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className={`h-full bg-gradient-to-r ${d.badgeGradient}`}
                  style={{ width: `${Math.max(d.count > 0 ? 12 : 0, d.pctWidth)}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Sub-Tabs */}
      <div className="flex items-center gap-1.5 p-1 bg-[#0D101B] border border-slate-800/90 rounded-xl overflow-x-auto">
        {(
          [
            { key: 'verify', label: 'Verify Match Ratings & Disputes', icon: Swords },
            { key: 'players', label: 'Player Search, History & Legend Gate', icon: Search },
            { key: 'seasons', label: 'Seasons & Soft Reset', icon: Calendar },
            { key: 'rules', label: 'DR Rules & Legend Config', icon: Sliders },
            { key: 'audit', label: `Audit Logs (${rankAuditLogs.length})`, icon: History },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setSubTab(tab.key)}
              className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap inline-flex items-center gap-1.5 cursor-pointer ${
                active
                  ? 'bg-gradient-to-r from-blue-600 to-violet-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: VERIFY TOURNAMENT RATINGS & DISPUTES */}
      {subTab === 'verify' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={(e) => void handleVerifySubmit(e)}
            className="lg:col-span-7 bg-[#0D101B] border border-slate-800/90 rounded-2xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-xl font-bold text-white">
                Verify Tournament DR &amp; Select MVP
              </h3>
              {selectedVerification && (
                <span
                  className={`text-xs font-semibold ${
                    selectedVerification.status === 'Verified'
                      ? 'text-emerald-400'
                      : selectedVerification.status === 'Disputed'
                        ? 'text-amber-400'
                        : selectedVerification.status === 'Invalidated'
                          ? 'text-red-400'
                          : 'text-blue-300'
                  }`}
                >
                  Status: {selectedVerification.status}
                </span>
              )}
            </div>

            <select
              value={selectedTid}
              onChange={(e) => handleLoadTournamentParticipants(e.target.value)}
              className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#070910] border border-slate-800 text-sm text-white"
            >
              <option value="">-- Select Tournament to Verify Ratings --</option>
              {tournaments.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title} ({t.mode} · {t.status})
                </option>
              ))}
            </select>

            {selectedTid && participants.length === 0 && (
              <div className="p-4 rounded-xl bg-[#070910] border border-slate-800 space-y-2">
                <p className="text-xs text-slate-400">
                  No joined players loaded for this match yet. Add a player manually below if needed:
                </p>
                <select
                  value=""
                  onChange={(e) => {
                    const u = allUsers.find((x) => x.uid === e.target.value);
                    if (!u) return;
                    setParticipants((prev) => [
                      ...prev,
                      {
                        userId: u.uid,
                        ign: u.ign || u.displayName,
                        ffUid: u.ffUid || '',
                        placement: 1,
                        wonMatch: true,
                        lostMatch: false,
                        kills: 0,
                        isMvp: false,
                      },
                    ]);
                  }}
                  className="w-full min-h-[38px] px-3 py-1.5 rounded-lg bg-[#0D101B] border border-slate-800 text-xs text-slate-300"
                >
                  <option value="">+ Add Registered User Account</option>
                  {allUsers.map((u) => (
                    <option key={u.uid} value={u.uid}>
                      {u.ign || u.displayName} ({u.ffUid || 'No UID'})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {participants.length > 0 && (
              <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
                {participants.map((p, idx) => {
                  const previewDelta = calculateParticipantDrDelta(
                    {
                      placement: p.placement,
                      wonMatch: p.wonMatch,
                      lostMatch: p.lostMatch,
                      kills: p.kills,
                      isMvp: p.userId === mvpUid,
                    },
                    rankConfig,
                  );
                  return (
                    <div
                      key={p.userId}
                      className="p-3 rounded-xl bg-[#070910] border border-slate-800 space-y-2.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <span className="font-semibold text-white">{p.ign}</span>
                          <span className="text-slate-500 font-mono ml-2">
                            {p.ffUid || p.userId.slice(0, 8)}
                          </span>
                        </div>
                        <span
                          className={`font-mono font-bold tabular-nums ${
                            previewDelta >= 0 ? 'text-emerald-400' : 'text-red-400'
                          }`}
                        >
                          {previewDelta >= 0 ? `+${previewDelta}` : previewDelta} DR
                        </span>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        <select
                          value={p.placement}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            setParticipants((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? {
                                      ...item,
                                      placement: val,
                                      wonMatch: val === 1 ? true : item.wonMatch,
                                      lostMatch: val > 0 ? false : item.lostMatch,
                                    }
                                  : item,
                              ),
                            );
                          }}
                          className="min-h-[36px] px-2 py-1 rounded-lg bg-[#0D101B] border border-slate-800 text-xs text-white"
                        >
                          <option value={0}>Participant</option>
                          <option value={1}>1st Place</option>
                          <option value={2}>2nd Place</option>
                          <option value={3}>3rd Place</option>
                        </select>

                        <input
                          type="number"
                          min={0}
                          max={200}
                          value={p.kills}
                          onChange={(e) => {
                            const kills = Math.max(0, Math.trunc(Number(e.target.value) || 0));
                            setParticipants((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, kills } : item)),
                            );
                          }}
                          placeholder="Kills"
                          className="min-h-[36px] px-2.5 py-1 rounded-lg bg-[#0D101B] border border-slate-800 text-xs font-mono text-white"
                        />

                        <select
                          value={p.wonMatch ? 'win' : p.lostMatch ? 'loss' : 'neutral'}
                          onChange={(e) => {
                            const v = e.target.value;
                            setParticipants((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? {
                                      ...item,
                                      wonMatch: v === 'win',
                                      lostMatch: v === 'loss',
                                    }
                                  : item,
                              ),
                            );
                          }}
                          className="min-h-[36px] px-2 py-1 rounded-lg bg-[#0D101B] border border-slate-800 text-xs text-white"
                        >
                          <option value="neutral">Standard Match</option>
                          <option value="win">Verified Win</option>
                          <option value="loss">Verified Loss</option>
                        </select>

                        <button
                          type="button"
                          onClick={() => setMvpUid((cur) => (cur === p.userId ? '' : p.userId))}
                          className={`min-h-[36px] px-2.5 py-1 rounded-lg border text-xs font-semibold cursor-pointer ${
                            mvpUid === p.userId
                              ? 'bg-amber-500/20 border-amber-400/60 text-amber-200'
                              : 'bg-[#0D101B] border-slate-800 text-slate-400 hover:text-white'
                          }`}
                        >
                          {mvpUid === p.userId ? 'Selected MVP' : 'Set MVP'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <button
              type="submit"
              disabled={verifyBusy || !selectedTid || participants.length === 0}
              className="w-full min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 disabled:opacity-45 text-white text-sm font-semibold cursor-pointer"
            >
              {verifyBusy ? 'Processing Verified Ratings...' : 'Verify Results & Award DeeNex Rating'}
            </button>
          </form>

          {/* Dispute & Invalidation Control Box */}
          <div className="lg:col-span-5 space-y-4">
            <div className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-5 space-y-4">
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-5 h-5 text-amber-400" />
                <h3 className="font-display text-xl font-bold text-white">
                  Dispute &amp; Invalidation Gate
                </h3>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Flagging a tournament as <strong className="text-amber-300">Disputed</strong> or{' '}
                <strong className="text-red-300">Invalidated</strong> atomically blocks DR awards until resolved.
              </p>

              <textarea
                rows={3}
                value={disputeNote}
                onChange={(e) => setDisputeNote(e.target.value)}
                placeholder="Dispute / invalidation or resolution reason..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#070910] border border-slate-800 text-xs text-white"
              />

              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  disabled={!selectedTid || verifyBusy}
                  onClick={() => void handleVerificationDecision('Disputed')}
                  className="min-h-[40px] px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-amber-200 text-xs font-semibold cursor-pointer disabled:opacity-40"
                >
                  Dispute
                </button>
                <button
                  type="button"
                  disabled={!selectedTid || verifyBusy}
                  onClick={() => void handleVerificationDecision('Invalidated')}
                  className="min-h-[40px] px-3 py-1.5 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/35 text-red-200 text-xs font-semibold cursor-pointer disabled:opacity-40"
                >
                  Invalidate
                </button>
                <button
                  type="button"
                  disabled={!selectedTid || verifyBusy}
                  onClick={() => void handleVerificationDecision('Pending')}
                  className="min-h-[40px] px-3 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-200 text-xs font-semibold cursor-pointer disabled:opacity-40"
                >
                  Clear Gate
                </button>
              </div>
            </div>

            <div className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-5 space-y-3">
              <h3 className="font-display text-lg font-bold text-white">
                Verified &amp; Disputed Matches ({matchVerifications.length})
              </h3>
              <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                {matchVerifications.length === 0 ? (
                  <p className="text-xs text-slate-500">No match rating verifications recorded yet.</p>
                ) : (
                  matchVerifications.map((mv) => (
                    <button
                      key={mv.id}
                      type="button"
                      onClick={() => handleLoadTournamentParticipants(mv.tournamentId)}
                      className="w-full text-left p-3 rounded-xl bg-[#070910] border border-slate-800/80 hover:border-blue-500/40 flex items-center justify-between gap-2 text-xs cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-white truncate">{mv.tournamentTitle}</p>
                        <p className="text-[11px] text-slate-400 truncate">
                          {mv.participants.length} players
                          {mv.mvpIgn ? ` · MVP ${mv.mvpIgn}` : ''}
                          {mv.disputeReason ? ` · ${mv.disputeReason}` : ''}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 font-semibold ${
                          mv.status === 'Verified'
                            ? 'text-emerald-400'
                            : mv.status === 'Disputed'
                              ? 'text-amber-400'
                              : mv.status === 'Invalidated'
                                ? 'text-red-400'
                                : 'text-blue-300'
                        }`}
                      >
                        {mv.status}
                      </span>
                    </button>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: PLAYER RANK SEARCH, HISTORY & AUDITED CORRECTIONS */}
      {subTab === 'players' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-6 bg-[#0D101B] border border-slate-800/90 rounded-2xl p-5 space-y-4">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={playerQuery}
                onChange={(e) => setPlayerQuery(e.target.value)}
                placeholder="Search ranked player by IGN, username, or UID..."
                className="w-full min-h-[42px] pl-10 pr-4 py-2 rounded-xl bg-[#070910] border border-slate-800 text-xs text-white"
              />
            </div>

            <div className="divide-y divide-slate-800/80 max-h-[460px] overflow-y-auto pr-1">
              {filteredRankPlayers.map((p) => (
                <button
                  key={p.uid}
                  type="button"
                  onClick={() => setSelectedPlayerUid(p.uid)}
                  className={`w-full text-left py-3 px-2.5 rounded-xl flex items-center justify-between gap-3 cursor-pointer ${
                    selectedPlayerUid === p.uid ? 'bg-blue-950/35' : 'hover:bg-slate-800/35'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <RankEmblem tier={p.tier} division={p.division} size="sm" showDivisionBadge />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-white truncate">
                        {p.ign || p.displayName}
                      </p>
                      <p className="text-[11px] font-mono text-slate-400 truncate">
                        {formatRankName(p.tier, p.division, p.legendRankPosition)} · {p.verifiedTournaments}M / {p.verifiedWins}W
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-sm font-bold text-blue-300 tabular-nums shrink-0">
                    {p.dr} DR
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="lg:col-span-6 space-y-4">
            {!selectedRankPlayer ? (
              <div className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-8 text-center text-xs text-slate-400">
                Select a player on the left to inspect rating history, apply an audited DR correction, or review DeeNex Legend eligibility.
              </div>
            ) : (
              <>
                <form
                  onSubmit={(e) => void handleApplyAdjustment(e)}
                  className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-5 space-y-4"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <RankEmblem
                        tier={selectedRankPlayer.tier}
                        division={selectedRankPlayer.division}
                        size="md"
                        showDivisionBadge
                      />
                      <div>
                        <h3 className="font-display text-xl font-bold text-white">
                          {selectedRankPlayer.ign || selectedRankPlayer.displayName}
                        </h3>
                        <p className="text-xs font-mono text-blue-300">
                          {selectedRankPlayer.dr} DR ·{' '}
                          {formatRankName(
                            selectedRankPlayer.tier,
                            selectedRankPlayer.division,
                            selectedRankPlayer.legendRankPosition,
                          )}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">
                        DR Adjustment (+/-)
                      </label>
                      <input
                        type="number"
                        value={adjDelta}
                        onChange={(e) => setAdjDelta(Math.trunc(Number(e.target.value) || 0))}
                        className="w-full min-h-[40px] px-3 py-1.5 rounded-xl bg-[#070910] border border-slate-800 text-xs font-mono text-white"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] text-slate-400 mb-1">
                        Mandatory Audit Reason
                      </label>
                      <input
                        type="text"
                        required
                        minLength={5}
                        value={adjReason}
                        onChange={(e) => setAdjReason(e.target.value)}
                        placeholder="e.g. Verified appeal match #104 correction"
                        className="w-full min-h-[40px] px-3 py-1.5 rounded-xl bg-[#070910] border border-slate-800 text-xs text-white"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={adjBusy}
                    className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 text-white text-xs font-semibold cursor-pointer"
                  >
                    {adjBusy ? 'Applying...' : 'Apply Audited DR Correction'}
                  </button>
                </form>

                {/* DeeNex Legend Audited Exception Box */}
                <div className="bg-[#0D101B] border border-amber-500/35 rounded-2xl p-5 space-y-3">
                  <div className="flex items-center gap-2 text-amber-300">
                    <Crown className="w-4 h-4" />
                    <h4 className="font-display text-lg font-bold text-white">
                      DeeNex Legend Audited Exception Gate
                    </h4>
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Cannot manually award DEENEX LEGEND unless player meets{' '}
                    <strong className="text-slate-200">{rankConfig.legendMinDr}+ DR</strong> &amp;{' '}
                    <strong className="text-slate-200">
                      {rankConfig.legendMinTournaments}+ verified tournaments
                    </strong>{' '}
                    and an audited exception reason is permanently logged.
                  </p>
                  <input
                    type="text"
                    value={legendReason}
                    onChange={(e) => setLegendReason(e.target.value)}
                    placeholder="Audit justification (min 8 chars)..."
                    className="w-full min-h-[40px] px-3 py-1.5 rounded-xl bg-[#070910] border border-slate-800 text-xs text-white"
                  />
                  <button
                    type="button"
                    disabled={adjBusy}
                    onClick={() => void handleGrantLegend()}
                    className="min-h-[40px] px-4 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-amber-200 text-xs font-semibold cursor-pointer"
                  >
                    Record Audited DeeNex Legend Exception
                  </button>
                </div>

                {/* Player Rating History */}
                <div className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-5 space-y-3">
                  <h4 className="font-display text-lg font-bold text-white">
                    Player Rating History ({selectedPlayerRatingLogs.length})
                  </h4>
                  <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                    {selectedPlayerRatingLogs.length === 0 ? (
                      <p className="text-xs text-slate-500">No rating events yet for this player.</p>
                    ) : (
                      selectedPlayerRatingLogs.map((log) => (
                        <div
                          key={log.id}
                          className="p-2.5 rounded-xl bg-[#070910] border border-slate-800 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-white truncate">{log.tournamentTitle}</p>
                            <p className="text-[11px] text-slate-400 truncate">{log.note}</p>
                          </div>
                          <span
                            className={`font-mono font-bold tabular-nums shrink-0 ${
                              log.drDelta >= 0 ? 'text-emerald-400' : 'text-red-400'
                            }`}
                          >
                            {log.drDelta >= 0 ? `+${log.drDelta}` : log.drDelta} ({log.drAfter})
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: SEASONS & SOFT RESET */}
      {subTab === 'seasons' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={(e) => void handleCloseSeason(e)}
            className="lg:col-span-6 bg-[#0D101B] border border-slate-800/90 rounded-2xl p-5 space-y-4"
          >
            <div className="flex items-center gap-2">
              <RefreshCw className="w-5 h-5 text-violet-400" />
              <h3 className="font-display text-xl font-bold text-white">
                Close Active Season &amp; Run Soft DR Reset
              </h3>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              Snapshots every player&apos;s final rank, awards seasonal achievement badges, launches the next season, and applies a soft reset keeping{' '}
              <strong className="text-white">{Math.round(rankConfig.softResetKeepRatio * 100)}%</strong>{' '}
              above {rankConfig.softResetBaseDr} DR while preserving all lifetime statistics &amp; peak rank.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Next Season ID</label>
                <input
                  type="text"
                  required
                  value={newSeasonId}
                  onChange={(e) => setNewSeasonId(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-1.5 rounded-xl bg-[#070910] border border-slate-800 font-mono text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Next Season Name</label>
                <input
                  type="text"
                  required
                  value={newSeasonName}
                  onChange={(e) => setNewSeasonName(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-1.5 rounded-xl bg-[#070910] border border-slate-800 text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Start Date</label>
                <input
                  type="date"
                  required
                  value={newSeasonStart}
                  onChange={(e) => setNewSeasonStart(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-1.5 rounded-xl bg-[#070910] border border-slate-800 text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">End Date</label>
                <input
                  type="date"
                  required
                  value={newSeasonEnd}
                  onChange={(e) => setNewSeasonEnd(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-1.5 rounded-xl bg-[#070910] border border-slate-800 text-white"
                />
              </div>
            </div>

            <div className="p-3 rounded-xl bg-[#070910] border border-slate-800 text-xs text-slate-300 space-y-1">
              <p className="font-semibold text-blue-300">Soft Reset Preview Examples:</p>
              <p className="font-mono text-[11px]">
                3000 DR &rarr; {calculateSeasonSoftResetDr(3000, rankConfig)} DR · 4500 DR &rarr;{' '}
                {calculateSeasonSoftResetDr(4500, rankConfig)} DR
              </p>
            </div>

            <button
              type="submit"
              disabled={seasonBusy}
              className="w-full min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 text-white text-sm font-semibold cursor-pointer"
            >
              {seasonBusy
                ? 'Archiving Snapshots & Resetting...'
                : `Archive ${activeSeason?.name || 'Season'} & Launch Next`}
            </button>
          </form>

          <div className="lg:col-span-6 bg-[#0D101B] border border-slate-800/90 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-xl font-bold text-white">Competitive Seasons</h3>
              <button
                type="button"
                onClick={() =>
                  void createOrUpdateSeason({
                    id: newSeasonId,
                    name: newSeasonName,
                    seasonNumber: (activeSeason?.seasonNumber || 1) + 1,
                    status: 'Upcoming',
                    startDate: newSeasonStart,
                    endDate: newSeasonEnd,
                    badgeLabel: `S${(activeSeason?.seasonNumber || 1) + 1} Competitor`,
                  })
                }
                className="min-h-[36px] px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white cursor-pointer"
              >
                + Schedule Upcoming
              </button>
            </div>

            <div className="space-y-2.5">
              {seasons.length === 0 ? (
                <p className="text-xs text-slate-400">
                  {activeSeason?.name} is currently active as the genesis season.
                </p>
              ) : (
                seasons.map((s) => (
                  <div
                    key={s.id}
                    className="p-3.5 rounded-xl bg-[#070910] border border-slate-800 flex items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-white">{s.name}</p>
                      <p className="text-[11px] font-mono text-slate-400">
                        {s.startDate} to {s.endDate} · Badge: {s.badgeLabel}
                      </p>
                    </div>
                    <span
                      className={`font-semibold shrink-0 ${
                        s.status === 'Active'
                          ? 'text-emerald-400'
                          : s.status === 'Upcoming'
                            ? 'text-blue-300'
                            : 'text-slate-400'
                      }`}
                    >
                      {s.status}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: CONFIGURABLE RATING RULES */}
      {subTab === 'rules' && (
        <form
          onSubmit={(e) => void handleSaveRules(e)}
          className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-5 space-y-5"
        >
          <div className="flex items-center gap-2">
            <Settings2 className="w-5 h-5 text-blue-400" />
            <h3 className="font-display text-xl font-bold text-white">
              Configurable DeeNex Rating (DR) &amp; Legend Rules
            </h3>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 text-xs">
            {(
              [
                ['firstPlaceDelta', '1st Place DR Award'],
                ['secondPlaceDelta', '2nd Place DR Award'],
                ['thirdPlaceDelta', '3rd Place DR Award'],
                ['participationDelta', 'Participation DR'],
                ['matchWinBonus', 'Verified Win Bonus'],
                ['verifiedLossDelta', 'Verified Loss Adjustment'],
                ['mvpBonus', 'Verified MVP Bonus'],
                ['killPointDelta', 'DR Per Kill'],
                ['maxKillBonusPerMatch', 'Max Kill DR Cap'],
                ['legendMinDr', 'Legend Min DR (4500+)'],
                ['legendMinTournaments', 'Legend Min Verified Matches'],
                ['legendActiveWindowDays', 'Legend Active Window (Days)'],
                ['legendMaxSlots', 'Legend Top Slots (<=100)'],
                ['softResetKeepRatio', 'Soft Reset Keep Ratio (0.1–0.95)'],
                ['softResetBaseDr', 'Soft Reset Floor Base DR'],
              ] as Array<[keyof RankConfig, string]>
            ).map(([field, label]) => (
              <div key={field} className="space-y-1">
                <label className="block text-[11px] font-semibold text-slate-300">{label}</label>
                <input
                  type="number"
                  step={field === 'softResetKeepRatio' ? '0.05' : '1'}
                  value={Number(cfgDraft[field] ?? 0)}
                  onChange={(e) =>
                    setCfgDraft((prev) => ({
                      ...prev,
                      [field]: Number(e.target.value),
                    }))
                  }
                  className="w-full min-h-[40px] px-3 py-1.5 rounded-xl bg-[#070910] border border-slate-800 font-mono text-white"
                />
              </div>
            ))}
          </div>

          <button
            type="submit"
            disabled={cfgSaving}
            className="min-h-[44px] px-6 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 text-white text-sm font-semibold cursor-pointer"
          >
            {cfgSaving ? 'Saving Configuration...' : 'Save Rating Rules'}
          </button>
        </form>
      )}

      {/* TAB 5: AUDIT LOGS */}
      {subTab === 'audit' && (
        <div className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-5 space-y-3">
          <h3 className="font-display text-xl font-bold text-white">
            Immutable Rank Audit Trail ({rankAuditLogs.length})
          </h3>
          {rankAuditLogs.length === 0 ? (
            <p className="text-xs text-slate-500">No rank administrative actions recorded yet.</p>
          ) : (
            <div className="divide-y divide-slate-800/80 max-h-[460px] overflow-y-auto pr-1">
              {rankAuditLogs.map((log) => (
                <div key={log.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <div className="space-y-0.5 min-w-0">
                    <p className="font-semibold text-white">
                      {log.action} · <span className="text-blue-300">{log.targetUserName}</span>
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {log.reason} · By {log.adminName}
                    </p>
                  </div>
                  <span className="font-mono text-xs text-slate-300 tabular-nums shrink-0">
                    {log.drBefore} &rarr; {log.drAfter} ({log.tierAfter})
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
