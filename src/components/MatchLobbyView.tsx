import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  KeyRound,
  Lock,
  MapPin,
  Megaphone,
  ScrollText,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { useArena } from '../context/ArenaContext';
import { RoomCredential } from '../types';
import { AdSenseSlot } from './AdSenseSlot';
import { BannerImage } from './BannerImage';
import { SupportButton } from './SupportButton';

interface MatchLobbyViewProps {
  selectedTournamentId: string | null;
  onGoToRegister: (tournamentId?: string) => void;
  onOpenFloatingRoom?: (tournamentId: string) => void;
}

function formatCountdown(targetMs: number, nowMs: number) {
  const diff = Math.max(0, targetMs - nowMs);
  if (diff === 0) return { ended: true, days: 0, hours: 0, mins: 0, secs: 0 };
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const mins = Math.floor((diff / (1000 * 60)) % 60);
  const secs = Math.floor((diff / 1000) % 60);
  return { ended: false, days, hours, mins, secs };
}

export const MatchLobbyView: React.FC<MatchLobbyViewProps> = ({
  selectedTournamentId,
  onGoToRegister,
  onOpenFloatingRoom,
}) => {
  const {
    user,
    tournaments,
    myRegistrations,
    roomCredentialsByTournament,
    announcements,
    matchReminders,
    pushPermission,
    notificationPref,
    enablePushReminders,
    sendTestPushReminder,
    fetchRoomCredentials,
    signInWithGoogle,
    showToast,
    authBusy,
  } = useArena();

  const [activeTournamentId, setActiveTournamentId] = useState<string>('');
  const [roomCred, setRoomCred] = useState<RoomCredential | null>(null);
  const [credLoading, setCredLoading] = useState(false);
  const [copiedField, setCopiedField] = useState<'id' | 'pass' | null>(null);
  const [roomViewedTournamentId, setRoomViewedTournamentId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (selectedTournamentId) {
      setActiveTournamentId(selectedTournamentId);
    } else if (!activeTournamentId) {
      if (myRegistrations.length > 0) {
        setActiveTournamentId(myRegistrations[0].tournamentId);
      } else if (tournaments.length > 0) {
        setActiveTournamentId(tournaments[0].id);
      }
    }
  }, [selectedTournamentId, activeTournamentId, myRegistrations, tournaments]);

  const activeTournament = useMemo(
    () => tournaments.find((t) => t.id === activeTournamentId) || null,
    [tournaments, activeTournamentId],
  );

  const activeRegistration = useMemo(
    () => myRegistrations.find((r) => r.tournamentId === activeTournamentId) || null,
    [myRegistrations, activeTournamentId],
  );

  const activeReminder = useMemo(
    () => matchReminders.find((r) => r.tournamentId === activeTournamentId) || null,
    [matchReminders, activeTournamentId],
  );

  const isPushEnabled =
    pushPermission === 'granted' && (notificationPref ? notificationPref.pushEnabled : true);

  const isApproved = activeRegistration?.status === 'Approved';
  const liveCred = activeTournamentId ? roomCredentialsByTournament[activeTournamentId] : undefined;
  const isAdminHidden = activeTournament?.roomVisible === false;
  const revealAtMs = activeTournament?.roomRevealAt ?? 0;
  const isWaitingForRelease = !isAdminHidden && revealAtMs > nowMs;
  const canQueryCreds = isApproved && !isAdminHidden && !isWaitingForRelease;

  useEffect(() => {
    let cancelled = false;
    if (!user || !activeTournamentId || !canQueryCreds) {
      setRoomCred(null);
      return;
    }
    if (liveCred) {
      setRoomCred(liveCred);
      setCredLoading(false);
      return;
    }
    setCredLoading(true);
    void fetchRoomCredentials(activeTournamentId)
      .then((cred) => {
        if (!cancelled) setRoomCred(cred);
      })
      .catch(() => {
        if (!cancelled) setRoomCred(null);
      })
      .finally(() => {
        if (!cancelled) setCredLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [user, activeTournamentId, canQueryCreds, liveCred, fetchRoomCredentials]);

  const lobbyAnnouncements = useMemo(() => {
    return announcements.filter(
      (a) => a.tournamentId === 'global' || a.tournamentId === activeTournamentId,
    );
  }, [announcements, activeTournamentId]);

  const handleCopy = async (text: string, field: 'id' | 'pass') => {
    if (!text) return;
    let copied = false;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text);
        copied = true;
      }
    } catch {
      copied = false;
    }
    if (!copied) {
      try {
        const textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.top = '-9999px';
        document.body.appendChild(textarea);
        textarea.select();
        copied = document.execCommand('copy');
        document.body.removeChild(textarea);
      } catch {
        copied = false;
      }
    }
    if (copied) {
      setCopiedField(field);
      showToast(field === 'id' ? 'Room ID copied.' : 'Room password copied.', 'success');
      setTimeout(() => setCopiedField(null), 2000);
    } else {
      showToast('Clipboard permission denied.', 'error');
    }
  };

  if (!user) {
    return (
      <div className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-8 text-center space-y-4 max-w-xl mx-auto">
        <Lock className="w-10 h-10 text-blue-400 mx-auto" />
        <h1 className="font-display text-3xl font-bold text-white">Match Lobby Access</h1>
        <p className="text-sm text-slate-400">
          Sign in with Google to view your registered match schedules, countdown timers, and approved Custom Room credentials.
        </p>
        <button
          type="button"
          onClick={() => void signInWithGoogle()}
          disabled={authBusy}
          className="min-h-[44px] px-6 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 text-white text-sm font-semibold esports-glow-blue cursor-pointer"
        >
          {authBusy ? 'Connecting...' : 'Sign In to Enter Lobby'}
        </button>
      </div>
    );
  }

  if (myRegistrations.length === 0) {
    return (
      <div className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-8 text-center space-y-4 max-w-xl mx-auto">
        <KeyRound className="w-10 h-10 text-violet-400 mx-auto" />
        <h1 className="font-display text-3xl font-bold text-white">No Active Match Lobbies</h1>
        <p className="text-sm text-slate-400">
          Register for an upcoming or live Free Fire tournament first. Your lobby details and room credentials will appear here.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => onGoToRegister()}
            className="min-h-[44px] px-6 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 text-white text-sm font-semibold cursor-pointer"
          >
            Register for a Tournament
          </button>
          <SupportButton label="Contact Support" showExternalIcon />
        </div>
      </div>
    );
  }

  const countdown = activeTournament
    ? formatCountdown(activeTournament.startTimestamp, nowMs)
    : { ended: true, days: 0, hours: 0, mins: 0, secs: 0 };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-extrabold tracking-wide text-white">
            Match Lobby
          </h1>
          <p className="text-sm text-slate-400">
            Verified room credentials, countdown timer, and official match rules.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 sm:min-w-[340px]">
          <label htmlFor="lobby-select" className="sr-only">
            Select Registered Tournament
          </label>
          <select
            id="lobby-select"
            value={activeTournamentId}
            onChange={(e) => setActiveTournamentId(e.target.value)}
            className="flex-1 min-w-[200px] min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#0D101B] border border-slate-800 text-sm text-white focus:outline-none focus:border-blue-500"
          >
            {myRegistrations.map((reg) => (
              <option key={reg.tournamentId} value={reg.tournamentId}>
                {reg.tournamentTitle} (Joined)
              </option>
            ))}
          </select>
          <SupportButton label="Get Help" showExternalIcon />
        </div>
      </div>

      {/* 5-Minute Pre-Match Alert Banner */}
      {activeTournament && activeTournament.status !== 'Completed' && (
        <div className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-xs font-semibold text-blue-300">
              5-Minute Pre-Match Reminder:{' '}
              {activeReminder?.status === 'Sent'
                ? 'Dispatched'
                : isPushEnabled
                  ? 'Push & In-App Armed'
                  : 'In-App Armed (Push Off)'}
            </p>
            <p className="text-xs text-slate-400">
              {isPushEnabled
                ? 'Browser push alert will trigger automatically 5 minutes before match start.'
                : 'Enable browser push notifications to receive an alert even if this tab is minimized.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {!isPushEnabled && (
              <button
                type="button"
                onClick={() => void enablePushReminders()}
                className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                Enable 5-Min Push Alert
              </button>
            )}
            <button
              type="button"
              onClick={() => void sendTestPushReminder()}
              className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              Test Alert
            </button>
          </div>
        </div>
      )}

      {activeTournament && activeRegistration && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Match Card + Countdown + Room Credentials */}
          <div className="lg:col-span-7 space-y-6">
            <div className="bg-[#0D101B] border border-slate-800/90 rounded-2xl overflow-hidden">
              <div className="relative h-44 sm:h-52">
                <BannerImage
                  src={activeTournament.bannerUrl}
                  alt={activeTournament.title}
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0D101B] via-[#0D101B]/50 to-transparent" />
                <div className="absolute bottom-4 left-5 right-5 flex flex-wrap items-end justify-between gap-2">
                  <div>
                    <p className="text-xs font-medium text-blue-300">
                      {activeTournament.mode} · {activeTournament.mapName}
                    </p>
                    <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
                      {activeTournament.title}
                    </h2>
                  </div>
                  <span className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-slate-900/90 border border-slate-700 text-slate-200">
                    {activeTournament.status}
                  </span>
                </div>
              </div>

              <div className="p-5 sm:p-6 space-y-5">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
                  <div>
                    <p className="text-xs text-slate-400">Match Date</p>
                    <p className="font-semibold text-white mt-0.5">{activeTournament.matchDate}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-400">Start Time</p>
                    <p className="font-semibold text-white mt-0.5">{activeTournament.matchTime}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-400">
                      {(activeTournament.perKill ?? 0) > 0 ? 'Map / Per Kill' : 'Map'}
                    </p>
                    <p className="font-semibold text-slate-200 mt-0.5 flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                      <span>{activeTournament.mapName}</span>
                      {(activeTournament.perKill ?? 0) > 0 && (
                        <span className="font-mono text-xs text-amber-300">
                          · {activeTournament.perKill} Coins/kill
                        </span>
                      )}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-400">Your Ticket</p>
                    <p className="font-mono text-blue-300 font-semibold mt-0.5">
                      {activeRegistration.registrationCode}
                    </p>
                  </div>
                </div>

                {/* Countdown Timer */}
                <div className="p-4 rounded-xl bg-[#070910] border border-slate-800/90 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-300">
                    <Clock className="w-4 h-4 text-violet-400" />
                    <span>
                      {activeTournament.status === 'Completed'
                        ? 'Match Completed'
                        : countdown.ended
                          ? 'Match Window Active'
                          : 'Countdown to Match Start'}
                    </span>
                  </div>
                  {activeTournament.status !== 'Completed' && !countdown.ended ? (
                    <div className="flex items-center gap-2 font-mono text-lg font-bold text-white tabular-nums">
                      <span>{String(countdown.days).padStart(2, '0')}d</span>
                      <span className="text-slate-600">:</span>
                      <span>{String(countdown.hours).padStart(2, '0')}h</span>
                      <span className="text-slate-600">:</span>
                      <span>{String(countdown.mins).padStart(2, '0')}m</span>
                      <span className="text-slate-600">:</span>
                      <span className="text-blue-400">{String(countdown.secs).padStart(2, '0')}s</span>
                    </div>
                  ) : (
                    <span className="font-mono text-sm font-semibold text-blue-300">
                      {activeTournament.status}
                    </span>
                  )}
                </div>

                {/* Custom Room ID & Password (Approved Only) */}
                <div className="p-5 rounded-xl bg-gradient-to-br from-[#0E1426] to-[#120F24] border border-blue-500/30 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <KeyRound className="w-5 h-5 text-blue-400" />
                      <h3 className="font-display text-xl font-bold text-white">
                        Custom Room Credentials
                      </h3>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {isApproved && onOpenFloatingRoom && activeTournament && (
                        <button
                          type="button"
                          onClick={() => onOpenFloatingRoom(activeTournament.id)}
                          className="min-h-[36px] px-3 py-1 rounded-lg bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/40 text-blue-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          Floating Window
                        </button>
                      )}
                      {activeRegistration.status === 'Approved' ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400">
                          <CheckCircle2 className="w-4 h-4" />
                          Joined
                        </span>
                      ) : activeRegistration.status === 'Rejected' ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-400">
                          <XCircle className="w-4 h-4" />
                          Removed
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400">
                          <CheckCircle2 className="w-4 h-4" />
                          Joined
                        </span>
                      )}
                    </div>
                  </div>

                  {roomViewedTournamentId !== activeTournamentId ? (
                    <div className="p-4 rounded-xl bg-[#070910]/80 border border-slate-800 space-y-3">
                      <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                        Click below to view the Room ID &amp; Password or check the time left to open this tournament.
                      </p>
                      <button
                        type="button"
                        onClick={() => setRoomViewedTournamentId(activeTournamentId)}
                        className="w-full min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <KeyRound className="w-4 h-4" />
                        View Room ID &amp; Password
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <AdSenseSlot
                        key={`ad-room-${activeTournamentId}`}
                        className="w-full overflow-hidden rounded-xl"
                      />

                      {!isApproved ? (
                        <div className="flex items-start gap-3 p-4 rounded-xl bg-[#070910]/80 border border-slate-800 text-sm text-slate-300">
                          <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                          <p className="leading-relaxed text-xs sm:text-sm">
                            {activeRegistration.status === 'Rejected'
                              ? 'Your entry was removed by an administrator. Custom Room ID and Password are hidden.'
                              : 'Syncing your automatic tournament entry... Custom Room ID and Password will appear here as soon as released.'}
                          </p>
                        </div>
                      ) : isAdminHidden || isWaitingForRelease || credLoading || !roomCred || (!roomCred.roomId && !roomCred.roomPassword) ? (
                        credLoading && !isAdminHidden && !isWaitingForRelease ? (
                          <div className="h-20 rounded-xl bg-slate-900/60 animate-pulse" />
                        ) : (
                          (() => {
                            const openTargetMs =
                              revealAtMs > nowMs ? revealAtMs : activeTournament.startTimestamp;
                            const rel = formatCountdown(openTargetMs, nowMs);
                            return (
                              <div className="p-4 rounded-xl bg-[#070910]/80 border border-blue-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs sm:text-sm text-slate-300">
                                <span>
                                  Room ID &amp; Password not yet released by Admin. Time left to open the tournament:
                                </span>
                                {rel.ended ? (
                                  <span className="font-mono font-bold text-amber-300 shrink-0">
                                    Opening soon — waiting for Admin
                                  </span>
                                ) : (
                                  <span className="font-mono font-bold text-blue-300 tabular-nums shrink-0">
                                    {rel.days > 0 ? `${String(rel.days).padStart(2, '0')}d : ` : ''}
                                    {String(rel.hours).padStart(2, '0')}h :{' '}
                                    {String(rel.mins).padStart(2, '0')}m :{' '}
                                    {String(rel.secs).padStart(2, '0')}s
                                  </span>
                                )}
                              </div>
                            );
                          })()
                        )
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 allow-room-copy">
                          <button
                            type="button"
                            onClick={() => void handleCopy(roomCred.roomId, 'id')}
                            className="p-3.5 rounded-xl bg-[#070910] hover:bg-[#0D1324] border border-slate-800 hover:border-blue-500/50 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
                          >
                            <div>
                              <p className="text-[11px] text-slate-400">Room ID (Tap to Copy)</p>
                              <p className="font-mono text-base font-bold text-white tabular-nums select-text">
                                {roomCred.roomId}
                              </p>
                            </div>
                            <span className="min-h-[40px] px-3 py-1.5 rounded-lg bg-blue-600/20 border border-blue-500/40 text-blue-200 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0">
                              {copiedField === 'id' ? (
                                <Check className="w-3.5 h-3.5" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                              {copiedField === 'id' ? 'Copied' : 'Copy ID'}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => void handleCopy(roomCred.roomPassword, 'pass')}
                            className="p-3.5 rounded-xl bg-[#070910] hover:bg-[#0D1324] border border-slate-800 hover:border-violet-500/50 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
                          >
                            <div>
                              <p className="text-[11px] text-slate-400">Room Password (Tap to Copy)</p>
                              <p className="font-mono text-base font-bold text-violet-300 tabular-nums select-text">
                                {roomCred.roomPassword}
                              </p>
                            </div>
                            <span className="min-h-[40px] px-3 py-1.5 rounded-lg bg-violet-600/20 border border-violet-500/40 text-violet-200 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0">
                              {copiedField === 'pass' ? (
                                <Check className="w-3.5 h-3.5" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                              {copiedField === 'pass' ? 'Copied' : 'Copy Pass'}
                            </span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Instructions, Rules & Announcements */}
          <div className="lg:col-span-5 space-y-6">
            <div className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-5 space-y-3">
              <div className="flex items-center gap-2">
                <Megaphone className="w-5 h-5 text-blue-400" />
                <h3 className="font-display text-xl font-bold text-white">
                  Tournament Announcements
                </h3>
              </div>
              {lobbyAnnouncements.length === 0 ? (
                <p className="text-xs text-slate-400">
                  No announcements posted for this match yet.
                </p>
              ) : (
                <div className="space-y-3">
                  {lobbyAnnouncements.map((ann) => (
                    <div
                      key={ann.id}
                      className="p-3.5 rounded-xl bg-[#070910] border border-slate-800/90 space-y-1"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-white">{ann.title}</span>
                        <span
                          className={
                            ann.priority === 'Urgent' ? 'text-amber-400 font-semibold' : 'text-blue-400'
                          }
                        >
                          {ann.priority}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300 leading-relaxed">{ann.message}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-[#0D101B] border border-slate-800/90 rounded-2xl p-5 space-y-4">
              <div className="flex items-center gap-2">
                <ScrollText className="w-5 h-5 text-violet-400" />
                <h3 className="font-display text-xl font-bold text-white">
                  Match Instructions & Rules
                </h3>
              </div>
              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-300">Lobby Briefing</p>
                <p className="text-xs text-slate-400 leading-relaxed whitespace-pre-line">
                  {activeTournament.instructions || 'Join 10 minutes before match start time.'}
                </p>
              </div>
              <div className="pt-3 border-t border-slate-800/80 space-y-2">
                <p className="text-xs font-semibold text-slate-300">Rules & Guidelines</p>
                <p className="text-xs text-slate-400 leading-relaxed whitespace-pre-line">
                  {activeTournament.rules || 'Standard DEENEX fair-play rules apply.'}
                </p>
              </div>
              <div className="pt-3 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-slate-400">Room or match issue?</span>
                <SupportButton label="Contact Support" variant="compact" />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
