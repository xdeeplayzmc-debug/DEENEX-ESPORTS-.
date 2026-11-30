import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Clock,
  Coins,
  ShieldAlert,
  Ticket,
  UserPlus,
  XCircle,
} from 'lucide-react';
import { useArena } from '../context/ArenaContext';
import { Registration, Tournament } from '../types';
import { AdSenseSlot } from './AdSenseSlot';

interface RegisterViewProps {
  preselectedTournamentId: string | null;
  onEnterLobby: (tournamentId: string) => void;
  onGoToWallet: () => void;
  onGoToGuidelines?: () => void;
}

const UID_REGEX = /^[0-9]{8,12}$/;

interface WalletEntryCheckResult {
  entryFee: number;
  isPaidTournament: boolean;
  hasSufficientBalance: boolean;
  insufficientBalance: boolean;
  shortfall: number;
  remainingBalance: number;
  verifyWalletSufficiency: () => { ok: boolean; reason: string | null };
}

/**
 * Automatically checks the signed-in player's wallet balance against the
 * selected tournament's entry fee and provides a pre-deduction gate for Join.
 */
export function useWalletEntryCheck(
  walletBalance: number,
  tournament: Tournament | undefined,
): WalletEntryCheckResult {
  const entryFee = tournament ? Math.max(0, Number(tournament.entryFee) || 0) : 0;
  const isPaidTournament = entryFee > 0;
  const hasSufficientBalance = !isPaidTournament || walletBalance >= entryFee;
  const insufficientBalance = Boolean(tournament && isPaidTournament && walletBalance < entryFee);
  const shortfall = insufficientBalance ? entryFee - walletBalance : 0;
  const remainingBalance = Math.max(0, walletBalance - entryFee);

  const verifyWalletSufficiency = useCallback((): { ok: boolean; reason: string | null } => {
    if (!tournament) {
      return { ok: false, reason: 'Please select an active tournament.' };
    }
    if (isPaidTournament && walletBalance < entryFee) {
      return {
        ok: false,
        reason: `Insufficient Virtual Coins. You need ${entryFee.toLocaleString()} Coins to join (current balance: ${walletBalance.toLocaleString()} Coins).`,
      };
    }
    return { ok: true, reason: null };
  }, [tournament, isPaidTournament, walletBalance, entryFee]);

  return {
    entryFee,
    isPaidTournament,
    hasSufficientBalance,
    insufficientBalance,
    shortfall,
    remainingBalance,
    verifyWalletSufficiency,
  };
}

export const RegisterView: React.FC<RegisterViewProps> = ({
  preselectedTournamentId,
  onEnterLobby,
  onGoToWallet,
  onGoToGuidelines,
}) => {
  const {
    user,
    userProfile,
    walletBalance,
    tournaments,
    myRegistrations,
    signInWithGoogle,
    registerForTournament,
    showToast,
    authBusy,
  } = useArena();

  const openTournaments = useMemo(
    () => tournaments.filter((t) => t.status !== 'Completed'),
    [tournaments],
  );

  const [selectedTournamentId, setSelectedTournamentId] = useState<string>('');
  const [ffUid, setFfUid] = useState('');
  const [ign, setIgn] = useState('');
  const [teamName, setTeamName] = useState('');
  const [teammate1, setTeammate1] = useState('');
  const [teammate2, setTeammate2] = useState('');
  const [teammate3, setTeammate3] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmedReg, setConfirmedReg] = useState<Registration | null>(null);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [pendingPayload, setPendingPayload] = useState<{
    tournament: Tournament;
    ffUid: string;
    ign: string;
    teamName: string;
    teammateUids: string[];
  } | null>(null);
  const userEditedRef = useRef(false);
  const autoPromptedKeyRef = useRef<string | null>(null);
  const ignInputRef = useRef<HTMLInputElement | null>(null);

  const savedEntryDetails = useMemo(() => {
    let stored: {
      ign?: string;
      ffUid?: string;
      teamName?: string;
      teammateUids?: string[];
    } | null = null;
    if (user) {
      try {
        const raw = localStorage.getItem(`deenex_saved_ff_entry_${user.uid}`);
        if (raw) stored = JSON.parse(raw);
      } catch {
        stored = null;
      }
    }
    const latestReg = myRegistrations.find((r) => r.ign && UID_REGEX.test(r.ffUid || '')) || myRegistrations[0];
    const latestTeamReg = myRegistrations.find((r) => r.mode !== 'SOLO' && r.teamName);

    const savedIgn =
      (stored?.ign && stored.ign.trim()) ||
      (userProfile?.ign && userProfile.ign.trim()) ||
      (latestReg?.ign && latestReg.ign.trim()) ||
      '';
    const savedUid =
      (stored?.ffUid && UID_REGEX.test(stored.ffUid) ? stored.ffUid : '') ||
      (userProfile?.ffUid && UID_REGEX.test(userProfile.ffUid) ? userProfile.ffUid : '') ||
      (latestReg?.ffUid && UID_REGEX.test(latestReg.ffUid) ? latestReg.ffUid : '') ||
      '';
    const savedTeamName =
      (stored?.teamName && stored.teamName.trim()) ||
      (latestTeamReg?.teamName && latestTeamReg.teamName.trim()) ||
      '';
    const savedMates =
      Array.isArray(stored?.teammateUids) && stored.teammateUids.length > 0
        ? stored.teammateUids
        : latestTeamReg?.teammateUids || [];

    return {
      ign: savedIgn,
      ffUid: savedUid,
      teamName: savedTeamName,
      teammateUids: savedMates,
      hasSavedIdentity: Boolean(savedIgn.length >= 2 && UID_REGEX.test(savedUid)),
    };
  }, [user, userProfile, myRegistrations]);

  useEffect(() => {
    if (preselectedTournamentId && openTournaments.some((t) => t.id === preselectedTournamentId)) {
      setSelectedTournamentId(preselectedTournamentId);
    } else if (!selectedTournamentId && openTournaments.length > 0) {
      setSelectedTournamentId(openTournaments[0].id);
    }
  }, [preselectedTournamentId, openTournaments, selectedTournamentId]);

  useEffect(() => {
    if (userEditedRef.current) return;
    if (savedEntryDetails.ign) {
      setIgn((prev) => prev || savedEntryDetails.ign);
    }
    if (savedEntryDetails.ffUid) {
      setFfUid((prev) => prev || savedEntryDetails.ffUid);
    }
    if (savedEntryDetails.teamName) {
      setTeamName((prev) => prev || savedEntryDetails.teamName);
    }
    if (savedEntryDetails.teammateUids.length > 0) {
      setTeammate1((prev) => prev || savedEntryDetails.teammateUids[0] || '');
      setTeammate2((prev) => prev || savedEntryDetails.teammateUids[1] || '');
      setTeammate3((prev) => prev || savedEntryDetails.teammateUids[2] || '');
    }
  }, [savedEntryDetails]);

  const selectedTournament: Tournament | undefined = useMemo(
    () => openTournaments.find((t) => t.id === selectedTournamentId),
    [openTournaments, selectedTournamentId],
  );

  const alreadyRegistered = useMemo(
    () => myRegistrations.find((r) => r.tournamentId === selectedTournamentId),
    [myRegistrations, selectedTournamentId],
  );

  const {
    entryFee,
    isPaidTournament,
    hasSufficientBalance,
    insufficientBalance,
    shortfall,
    remainingBalance,
    verifyWalletSufficiency,
  } = useWalletEntryCheck(walletBalance, selectedTournament);

  // Automatically clear stale balance warnings once wallet balance becomes sufficient
  useEffect(() => {
    if (
      hasSufficientBalance &&
      (formError?.startsWith('Insufficient Virtual Coins') ||
        formError?.startsWith('Insufficient wallet balance'))
    ) {
      setFormError(null);
    }
  }, [hasSufficientBalance, formError]);

  // If the user joined a tournament before and clicked a tournament to join, auto-open Confirm Tournament Entry
  useEffect(() => {
    if (
      !user ||
      !preselectedTournamentId ||
      !selectedTournament ||
      selectedTournament.id !== preselectedTournamentId ||
      alreadyRegistered ||
      confirmedReg ||
      userProfile?.isBanned ||
      !hasSufficientBalance ||
      !savedEntryDetails.hasSavedIdentity
    ) {
      return;
    }

    const promptKey = `${user.uid}_${selectedTournament.id}`;
    if (autoPromptedKeyRef.current === promptKey) return;

    const isTeamReady =
      selectedTournament.mode === 'SOLO' ||
      (savedEntryDetails.teamName.length >= 2 &&
        savedEntryDetails.teammateUids.length > 0 &&
        UID_REGEX.test(savedEntryDetails.teammateUids[0] || ''));

    if (!isTeamReady) return;

    autoPromptedKeyRef.current = promptKey;
    setPendingPayload({
      tournament: selectedTournament,
      ffUid: savedEntryDetails.ffUid,
      ign: savedEntryDetails.ign,
      teamName: selectedTournament.mode === 'SOLO' ? '' : savedEntryDetails.teamName,
      teammateUids: selectedTournament.mode === 'SOLO' ? [] : savedEntryDetails.teammateUids,
    });
    setShowConfirmModal(true);
  }, [
    user,
    preselectedTournamentId,
    selectedTournament,
    alreadyRegistered,
    confirmedReg,
    userProfile?.isBanned,
    hasSufficientBalance,
    savedEntryDetails,
  ]);

  const validateAndBuildPayload = () => {
    if (!selectedTournament) {
      setFormError('Please select an active tournament.');
      return null;
    }
    if (alreadyRegistered) {
      setFormError('Duplicate registration blocked: you are already registered for this tournament.');
      return null;
    }

    const walletCheck = verifyWalletSufficiency();
    if (!walletCheck.ok) {
      const msg = walletCheck.reason || 'Insufficient wallet balance.';
      setFormError(msg);
      showToast(msg, 'error');
      return null;
    }
    if (ign.trim().length < 2) {
      setFormError('Enter your Free Fire ID Name (at least 2 characters).');
      return null;
    }
    if (!UID_REGEX.test(ffUid.trim())) {
      setFormError('Free Fire UID must be 8 to 12 numeric digits.');
      return null;
    }

    let teammateUids: string[] = [];
    if (selectedTournament.mode !== 'SOLO') {
      if (teamName.trim().length < 2) {
        setFormError(`Team Name is required for ${selectedTournament.mode} tournaments.`);
        return null;
      }
      const rawMates =
        selectedTournament.mode === 'DUO'
          ? [teammate1.trim()]
          : [teammate1.trim(), teammate2.trim(), teammate3.trim()].filter(Boolean);

      if (rawMates.length === 0) {
        setFormError(
          selectedTournament.mode === 'DUO'
            ? 'Enter your Duo partner Free Fire UID.'
            : 'Enter at least 1 Squad teammate Free Fire UID.',
        );
        return null;
      }

      for (const mate of rawMates) {
        if (!UID_REGEX.test(mate)) {
          setFormError(`Invalid teammate UID "${mate}". Must be 8 to 12 digits.`);
          return null;
        }
        if (mate === ffUid.trim()) {
          setFormError('Teammate UID cannot be identical to your own Free Fire UID.');
          return null;
        }
      }
      if (new Set(rawMates).size !== rawMates.length) {
        setFormError('Teammate UIDs must all be unique.');
        return null;
      }
      teammateUids = rawMates;
    }

    return {
      tournament: selectedTournament,
      ffUid: ffUid.trim(),
      ign: ign.trim(),
      teamName: selectedTournament.mode === 'SOLO' ? '' : teamName.trim(),
      teammateUids,
    };
  };

  const handleJoinTournament = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!user) {
      await signInWithGoogle();
      return;
    }

    const payload = validateAndBuildPayload();
    if (!payload) return;

    setPendingPayload(payload);
    setShowConfirmModal(true);
  };

  const handleConfirmEntry = async () => {
    const payload = pendingPayload || validateAndBuildPayload();
    if (!payload) {
      setShowConfirmModal(false);
      return;
    }

    setSubmitting(true);
    try {
      const created = await registerForTournament(payload);
      setShowConfirmModal(false);
      setPendingPayload(null);
      setConfirmedReg(created);
      showToast(`Registered! Ticket ID: ${created.registrationCode}`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Registration failed.';
      setShowConfirmModal(false);
      setFormError(msg);
      showToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const renderStatusLabel = (status: Registration['status']) => {
    if (status === 'Approved') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
          <CheckCircle2 className="w-3.5 h-3.5" />
          Approved
        </span>
      );
    }
    if (status === 'Rejected') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-400">
          <XCircle className="w-3.5 h-3.5" />
          Rejected
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-400">
        <Clock className="w-3.5 h-3.5" />
        Pending
      </span>
    );
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* Left: Registration Form */}
      <div className="lg:col-span-7 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="space-y-1">
            <h1 className="font-display text-3xl font-extrabold tracking-wide text-white">
              Tournament Registration
            </h1>
            <p className="text-sm text-slate-400">
              Enter only your Free Fire ID Name and UID to join. Duplicates are automatically blocked.
            </p>
          </div>
          {onGoToGuidelines && (
            <button
              type="button"
              onClick={onGoToGuidelines}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#0D101B] hover:bg-[#13182A] border border-slate-800 text-blue-300 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5" />
              Beginner Guidelines
            </button>
          )}
        </div>
        <AdSenseSlot
          key="ad-register-header"
          className="w-full overflow-hidden rounded-xl"
        />
        {!user ? (
          <div className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-6 sm:p-8 text-center space-y-4">
            <UserPlus className="w-10 h-10 text-blue-400 mx-auto" />
            <div className="space-y-1">
              <h2 className="font-display text-2xl font-bold text-white">Sign In Required</h2>
              <p className="text-sm text-slate-400 max-w-md mx-auto">
                Authenticate with Google so your registration ID, approval status, and private room access stay securely tied to your player account.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              disabled={authBusy}
              className="min-h-[44px] px-6 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-white text-sm font-semibold esports-glow-blue cursor-pointer"
            >
              {authBusy ? 'Signing In...' : 'Continue with Google'}
            </button>
          </div>
        ) : confirmedReg ? (
          <div className="bg-[#0D101B] border border-blue-500/40 rounded-2xl p-6 sm:p-8 space-y-5 esports-glow-blue">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-blue-500/15 border border-blue-500/30 text-blue-400 flex items-center justify-center shrink-0">
                <Ticket className="w-6 h-6" />
              </div>
              <div>
                <p className="text-xs text-blue-300 font-semibold">Registration Confirmed</p>
                <h2 className="font-display text-2xl font-bold text-white">
                  {confirmedReg.tournamentTitle}
                </h2>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 py-4 border-y border-slate-800/80 text-sm">
              <div>
                <p className="text-xs text-slate-400">Registration ID</p>
                <p className="font-mono font-bold text-white tabular-nums mt-0.5">
                  {confirmedReg.registrationCode}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-400">Free Fire UID</p>
                <p className="font-mono text-slate-200 tabular-nums mt-0.5">{confirmedReg.ffUid}</p>
              </div>
              <div>
                <p className="text-xs text-slate-400">Status</p>
                <div className="mt-0.5">{renderStatusLabel(confirmedReg.status)}</div>
              </div>
            </div>

            <p className="text-xs text-slate-400 leading-relaxed">
              {confirmedReg.entryFeePaid > 0
                ? `${confirmedReg.entryFeePaid.toLocaleString()} Coins were deducted from your Virtual Coin Wallet. `
                : 'Free tournament entry confirmed — 0 Coins deducted. '}
              Once an admin reviews and approves your entry, the Custom Room ID and Password will unlock automatically inside the Match Lobby.
            </p>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => onEnterLobby(confirmedReg.tournamentId)}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 text-white text-sm font-semibold cursor-pointer"
              >
                Open Match Lobby
              </button>
              <button
                type="button"
                onClick={() => setConfirmedReg(null)}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-semibold cursor-pointer"
              >
                Register Another Match
              </button>
            </div>

            <AdSenseSlot
              key={`ad-confirmed-${confirmedReg.id || confirmedReg.registrationCode}`}
              className="w-full overflow-hidden rounded-xl"
            />
          </div>
        ) : (
          <form
            onSubmit={(e) => void handleJoinTournament(e)}
            className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-5 sm:p-7 space-y-5"
          >
            {userProfile?.isBanned && (
              <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 flex items-center gap-3 text-sm text-red-300">
                <ShieldAlert className="w-5 h-5 shrink-0" />
                <span>Your player account is currently suspended from joining new tournaments.</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2 space-y-1.5">
                <label htmlFor="reg-tournament" className="block text-xs font-semibold text-slate-300">
                  Tournament Selection
                </label>
                <select
                  id="reg-tournament"
                  value={selectedTournamentId}
                  onChange={(e) => {
                    setSelectedTournamentId(e.target.value);
                    setFormError(null);
                  }}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#070910] border border-slate-800 text-sm text-white focus:outline-none focus:border-blue-500"
                >
                  {openTournaments.length === 0 ? (
                    <option value="">No open tournaments available</option>
                  ) : (
                    openTournaments.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title} — {t.mode} ({Math.max(0, t.totalSlots - t.registeredCount)} slots left)
                      </option>
                    ))
                  )}
                </select>
              </div>

              {selectedTournament && (
                <div className="sm:col-span-2 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 rounded-xl bg-[#090C15] border border-slate-800/80 text-xs text-slate-300">
                    <span>
                      Game Mode: <strong className="text-blue-300">{selectedTournament.mode}</strong>
                    </span>
                    <span>
                      Entry:{' '}
                      <strong className="font-mono text-white">
                        {selectedTournament.entryFee === 0
                          ? 'Free (0 Coins)'
                          : `${selectedTournament.entryFee.toLocaleString()} Coins`}
                      </strong>
                    </span>
                    <span>
                      Reward Pool:{' '}
                      <strong className="font-mono text-amber-300">
                        {selectedTournament.prizePool.toLocaleString()} Coins
                      </strong>
                    </span>
                    {(selectedTournament.perKill ?? 0) > 0 && (
                      <span>
                        Per Kill:{' '}
                        <strong className="font-mono text-emerald-300">
                          {selectedTournament.perKill?.toLocaleString()} Coins
                        </strong>
                      </span>
                    )}
                  </div>

                  {!alreadyRegistered && (
                    <div
                      className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
                        !isPaidTournament
                          ? 'bg-blue-500/10 border-blue-500/30 text-blue-200'
                          : insufficientBalance
                            ? 'bg-amber-500/10 border-amber-500/35 text-amber-200'
                            : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <Coins className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
                        <div className="space-y-0.5">
                          <p className="font-semibold">
                            {!isPaidTournament
                              ? `Free Entry Tournament · Your Wallet: ${walletBalance.toLocaleString()} Coins`
                              : insufficientBalance
                                ? `Insufficient Virtual Coins (Need ${entryFee.toLocaleString()} Coins · Wallet: ${walletBalance.toLocaleString()} Coins)`
                                : `Coin Entry Ready: ${walletBalance.toLocaleString()} Coins available`}
                          </p>
                          <p className="text-[11px] opacity-90">
                            {!isPaidTournament
                              ? 'No coins required to join. Win matches to earn Virtual Coins into your wallet.'
                              : insufficientBalance
                                ? `You need ${shortfall.toLocaleString()} more Virtual Coins. Win free tournaments or contact an admin to receive coins.`
                                : `${entryFee.toLocaleString()} Coins will be deducted only after registration succeeds (remaining: ${remainingBalance.toLocaleString()} Coins).`}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={onGoToWallet}
                        className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-slate-900/80 hover:bg-slate-900 border border-white/15 text-white text-xs font-semibold whitespace-nowrap cursor-pointer shrink-0"
                      >
                        View Wallet
                      </button>
                    </div>
                  )}
                </div>
              )}

              {alreadyRegistered && (
                <div className="sm:col-span-2 p-4 rounded-xl bg-blue-500/10 border border-blue-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm">
                  <div className="space-y-0.5">
                    <p className="font-semibold text-blue-200">
                      Already Registered ({alreadyRegistered.registrationCode})
                    </p>
                    <p className="text-xs text-slate-300">
                      Current status: {alreadyRegistered.status}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onEnterLobby(alreadyRegistered.tournamentId)}
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
                  >
                    View Match Lobby
                  </button>
                </div>
              )}

              {savedEntryDetails.hasSavedIdentity && !alreadyRegistered && (
                <div className="sm:col-span-2 px-3.5 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-200 flex items-center justify-between gap-2">
                  <span>Saved Free Fire details autofilled from your previous entry.</span>
                </div>
              )}

              <div className="space-y-1.5">
                <label htmlFor="reg-ign" className="block text-xs font-semibold text-slate-300">
                  ID Name (In-Game Name)
                </label>
                <input
                  ref={ignInputRef}
                  id="reg-ign"
                  type="text"
                  required
                  value={ign}
                  onChange={(e) => {
                    userEditedRef.current = true;
                    setIgn(e.target.value);
                  }}
                  placeholder="e.g. DNX_Vortex"
                  maxLength={40}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#070910] border border-slate-800 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="reg-ff-uid" className="block text-xs font-semibold text-slate-300">
                  Free Fire UID (8–12 digits)
                </label>
                <input
                  id="reg-ff-uid"
                  type="text"
                  inputMode="numeric"
                  required
                  value={ffUid}
                  onChange={(e) => {
                    userEditedRef.current = true;
                    setFfUid(e.target.value.replace(/\D/g, '').slice(0, 12));
                  }}
                  placeholder="e.g. 2148905512"
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#070910] border border-slate-800 text-sm font-mono text-white placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
                />
              </div>

              {selectedTournament && selectedTournament.mode !== 'SOLO' && (
                <>
                  <div className="sm:col-span-2 space-y-1.5 pt-2 border-t border-slate-800/80">
                    <label htmlFor="reg-team" className="block text-xs font-semibold text-slate-300">
                      Team Name
                    </label>
                    <input
                      id="reg-team"
                      type="text"
                      required
                      value={teamName}
                      onChange={(e) => setTeamName(e.target.value)}
                      placeholder="e.g. Vanguard Elite"
                      maxLength={50}
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#070910] border border-slate-800 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="reg-mate1" className="block text-xs font-semibold text-slate-300">
                      Teammate 1 UID {selectedTournament.mode === 'DUO' ? '(Partner)' : '(Required)'}
                    </label>
                    <input
                      id="reg-mate1"
                      type="text"
                      inputMode="numeric"
                      required
                      value={teammate1}
                      onChange={(e) => setTeammate1(e.target.value.replace(/\D/g, '').slice(0, 12))}
                      placeholder="8-12 digit UID"
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#070910] border border-slate-800 text-sm font-mono text-white placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
                    />
                  </div>

                  {selectedTournament.mode === 'SQUAD' && (
                    <>
                      <div className="space-y-1.5">
                        <label htmlFor="reg-mate2" className="block text-xs font-semibold text-slate-300">
                          Teammate 2 UID <span className="text-slate-500">(optional)</span>
                        </label>
                        <input
                          id="reg-mate2"
                          type="text"
                          inputMode="numeric"
                          value={teammate2}
                          onChange={(e) => setTeammate2(e.target.value.replace(/\D/g, '').slice(0, 12))}
                          placeholder="8-12 digit UID"
                          className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#070910] border border-slate-800 text-sm font-mono text-white placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label htmlFor="reg-mate3" className="block text-xs font-semibold text-slate-300">
                          Teammate 3 UID <span className="text-slate-500">(optional)</span>
                        </label>
                        <input
                          id="reg-mate3"
                          type="text"
                          inputMode="numeric"
                          value={teammate3}
                          onChange={(e) => setTeammate3(e.target.value.replace(/\D/g, '').slice(0, 12))}
                          placeholder="8-12 digit UID"
                          className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#070910] border border-slate-800 text-sm font-mono text-white placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
                        />
                      </div>
                    </>
                  )}
                </>
              )}
            </div>

            {formError && (
              <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-xs font-medium text-red-300">
                {formError}
              </div>
            )}

            <button
              type="submit"
              disabled={
                submitting ||
                !selectedTournament ||
                Boolean(alreadyRegistered) ||
                Boolean(userProfile?.isBanned)
              }
              className="w-full min-h-[48px] px-6 py-3 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold esports-glow-blue transition-all cursor-pointer"
            >
              {alreadyRegistered
                ? 'Joined'
                : submitting
                  ? 'Checking Coins & Joining...'
                  : insufficientBalance && selectedTournament
                    ? `Need ${shortfall.toLocaleString()} More Coins to Join`
                    : isPaidTournament
                      ? `Join Tournament (${entryFee.toLocaleString()} Coins)`
                      : 'Join Free Tournament'}
            </button>

            <AdSenseSlot
              key={`ad-join-${selectedTournamentId || 'form'}`}
              className="w-full overflow-hidden rounded-xl"
            />
          </form>
        )}
      </div>

      {/* Right: Registered Tournaments List */}
      <div className="lg:col-span-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-2xl font-bold tracking-wide text-white">
            My Registered Tournaments
          </h2>
          <span className="text-xs font-mono text-slate-400 tabular-nums">
            {myRegistrations.length} Total
          </span>
        </div>

        {!user ? (
          <div className="bg-[#0D101B] border border-slate-800/80 rounded-2xl p-6 text-sm text-slate-400">
            Sign in to view your registration tickets and approval status.
          </div>
        ) : myRegistrations.length === 0 ? (
          <div className="bg-[#0D101B] border border-slate-800/80 rounded-2xl p-6 text-center space-y-2">
            <Ticket className="w-8 h-8 text-slate-600 mx-auto" />
            <p className="text-sm font-medium text-slate-300">No registrations yet</p>
            <p className="text-xs text-slate-500">
              Complete the form to reserve your slot in an upcoming match.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {myRegistrations.map((reg) => (
              <div
                key={reg.id || reg.registrationCode}
                className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-mono text-xs text-blue-300">{reg.registrationCode}</p>
                    <h3 className="text-sm font-semibold text-white mt-0.5">{reg.tournamentTitle}</h3>
                  </div>
                  {renderStatusLabel(reg.status)}
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400">
                  <span>Mode: {reg.mode}</span>
                  <span>IGN: {reg.ign}</span>
                  <span className="font-mono tabular-nums">UID: {reg.ffUid}</span>
                  {reg.teamName && <span>Team: {reg.teamName}</span>}
                </div>
                <button
                  type="button"
                  onClick={() => onEnterLobby(reg.tournamentId)}
                  className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-slate-800/80 hover:bg-slate-800 text-xs font-semibold text-slate-200 transition-colors cursor-pointer"
                >
                  Open Match Lobby
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Confirm Tournament Entry Modal (Autofilled Verification) */}
      {showConfirmModal && pendingPayload && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-entry-title"
          className="fixed inset-0 z-[110] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-sm rounded-3xl bg-[#0D101B] border border-slate-700/90 shadow-2xl p-6 sm:p-7 space-y-5">
            <div className="space-y-2">
              <h2
                id="confirm-entry-title"
                className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-white leading-tight"
              >
                Confirm Tournament Entry
              </h2>
              <p className="text-sm text-slate-300 leading-relaxed">
                Please verify your Free Fire details before entering:
              </p>
            </div>

            <div className="rounded-2xl bg-[#070910] border border-slate-800 p-4 space-y-1.5">
              <p className="text-base font-bold text-white break-words">
                {pendingPayload.ign}
              </p>
              <p className="text-sm font-mono text-slate-300 tabular-nums">
                UID: {pendingPayload.ffUid}
              </p>
              {pendingPayload.teamName && (
                <p className="text-xs text-slate-400 pt-1">
                  Team: <span className="text-slate-200 font-medium">{pendingPayload.teamName}</span>
                </p>
              )}
              {pendingPayload.teammateUids.length > 0 && (
                <p className="text-xs font-mono text-slate-400 tabular-nums">
                  Mates: {pendingPayload.teammateUids.join(', ')}
                </p>
              )}
              <p className="text-[11px] text-blue-300 pt-1.5 border-t border-slate-800/80">
                {pendingPayload.tournament.title} ·{' '}
                {pendingPayload.tournament.entryFee > 0
                  ? `${pendingPayload.tournament.entryFee.toLocaleString()} Coins`
                  : 'Free Entry'}
              </p>
            </div>

            <div className="flex items-center justify-end gap-3 pt-1">
              <button
                type="button"
                disabled={submitting}
                onClick={() => {
                  setShowConfirmModal(false);
                  userEditedRef.current = true;
                  requestAnimationFrame(() => {
                    ignInputRef.current?.focus();
                  });
                }}
                className="min-h-[44px] px-4 py-2 rounded-xl text-sm font-bold tracking-wide text-amber-400 hover:text-amber-300 hover:bg-amber-500/10 transition-colors cursor-pointer"
              >
                EDIT
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleConfirmEntry()}
                className="min-h-[44px] px-6 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white text-sm font-bold tracking-wide shadow-lg transition-colors cursor-pointer"
              >
                {submitting ? 'CONFIRMING...' : 'CONFIRM'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
