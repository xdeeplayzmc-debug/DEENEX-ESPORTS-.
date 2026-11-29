import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  GripHorizontal,
  KeyRound,
  Minimize2,
  Swords,
} from 'lucide-react';
import { useArena } from '../context/ArenaContext';

interface FloatingRoomWindowProps {
  open: boolean;
  preferredTournamentId: string | null;
  onOpenChange: (nextOpen: boolean) => void;
  onEnterLobby: (tournamentId: string) => void;
}

async function copyToClipboard(text: string): Promise<boolean> {
  if (!text) return false;
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export const FloatingRoomWindow: React.FC<FloatingRoomWindowProps> = ({
  open,
  preferredTournamentId,
  onOpenChange,
  onEnterLobby,
}) => {
  const {
    user,
    tournaments,
    myRegistrations,
    roomCredentialsByTournament,
    showToast,
  } = useArena();

  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const approvedMatches = useMemo(() => {
    return myRegistrations
      .filter((reg) => {
        if (reg.status !== 'Approved') return false;
        const t = tournaments.find((item) => item.id === reg.tournamentId);
        return !t || t.status !== 'Completed';
      })
      .map((reg) => ({
        registration: reg,
        tournament: tournaments.find((item) => item.id === reg.tournamentId) || null,
        credential: roomCredentialsByTournament[reg.tournamentId] || null,
      }));
  }, [myRegistrations, tournaments, roomCredentialsByTournament]);

  const [selectedTid, setSelectedTid] = useState<string>('');
  const [copiedKey, setCopiedKey] = useState<'id' | 'pass' | 'both' | null>(null);

  // Drag offset relative to bottom-right anchor (dx, dy)
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const dragStateRef = useRef<{
    dragging: boolean;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  }>({
    dragging: false,
    startX: 0,
    startY: 0,
    originX: 0,
    originY: 0,
  });

  useEffect(() => {
    if (
      preferredTournamentId &&
      approvedMatches.some((m) => m.registration.tournamentId === preferredTournamentId)
    ) {
      setSelectedTid(preferredTournamentId);
      return;
    }
    if (
      !selectedTid ||
      !approvedMatches.some((m) => m.registration.tournamentId === selectedTid)
    ) {
      const withCreds = approvedMatches.find(
        (m) => m.credential && (m.credential.roomId || m.credential.roomPassword),
      );
      setSelectedTid(
        withCreds?.registration.tournamentId ||
          approvedMatches[0]?.registration.tournamentId ||
          '',
      );
    }
  }, [approvedMatches, preferredTournamentId, selectedTid]);

  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      if (!dragStateRef.current.dragging) return;
      const dx = e.clientX - dragStateRef.current.startX;
      const dy = e.clientY - dragStateRef.current.startY;
      const maxLeftShift = -(Math.max(0, window.innerWidth - 360));
      const maxUpShift = -(Math.max(0, window.innerHeight - 360));
      const nextX = Math.min(0, Math.max(maxLeftShift, dragStateRef.current.originX + dx));
      const nextY = Math.min(0, Math.max(maxUpShift, dragStateRef.current.originY + dy));
      setOffset({ x: nextX, y: nextY });
    };

    const handlePointerUp = () => {
      dragStateRef.current.dragging = false;
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, []);

  if (!user || approvedMatches.length === 0) {
    return null;
  }

  const activeEntry =
    approvedMatches.find((m) => m.registration.tournamentId === selectedTid) ||
    approvedMatches[0];
  const activeTid = activeEntry.registration.tournamentId;
  const activeTourney = activeEntry.tournament;
  const isAdminHidden = activeTourney?.roomVisible === false;
  const revealAtMs = activeTourney?.roomRevealAt ?? 0;
  const isWaitingForRelease = !isAdminHidden && revealAtMs > nowMs;
  const cred = activeEntry.credential;
  const hasRoomData =
    !isAdminHidden &&
    !isWaitingForRelease &&
    Boolean(cred && (cred.roomId || cred.roomPassword));

  const handleCopy = async (text: string, key: 'id' | 'pass' | 'both', label: string) => {
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopiedKey(key);
      showToast(`${label} copied — paste directly into Free Fire.`, 'success');
      setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1800);
    } else {
      showToast('Unable to access clipboard. Please copy manually.', 'error');
    }
  };

  if (!open) {
    return (
      <div className="fixed bottom-20 md:bottom-6 right-4 z-40">
        <button
          type="button"
          onClick={() => onOpenChange(true)}
          className="min-h-[44px] px-4 py-2.5 rounded-2xl bg-[#0D101B]/95 hover:bg-[#141A2E] backdrop-blur-md border border-blue-500/45 text-white text-xs font-semibold shadow-2xl esports-glow-blue inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
        >
          <KeyRound className="w-4 h-4 text-blue-400 shrink-0" />
          <span>{hasRoomData ? 'Room ID & Pass' : 'Quick Room Key'}</span>
        </button>
      </div>
    );
  }

  return (
    <aside
      aria-label="Floating room ID and password window"
      style={{ transform: `translate3d(${offset.x}px, ${offset.y}px, 0)` }}
      className="fixed bottom-20 md:bottom-6 right-4 z-50 w-[min(344px,calc(100vw-2rem))] bg-[#0D101B]/95 backdrop-blur-md border border-blue-500/45 rounded-2xl shadow-2xl esports-glow-blue overflow-hidden"
    >
      {/* Draggable Header */}
      <div
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest('button')) return;
          dragStateRef.current = {
            dragging: true,
            startX: e.clientX,
            startY: e.clientY,
            originX: offset.x,
            originY: offset.y,
          };
        }}
        className="px-4 py-2.5 bg-[#090C15] border-b border-slate-800/90 flex items-center justify-between gap-2 cursor-grab active:cursor-grabbing select-none touch-none"
      >
        <div className="flex items-center gap-2 min-w-0">
          <GripHorizontal className="w-4 h-4 text-slate-500 shrink-0" />
          <KeyRound className="w-4 h-4 text-blue-400 shrink-0" />
          <span className="text-xs font-semibold text-white truncate">
            Room ID & Password
          </span>
        </div>

        <button
          type="button"
          onClick={() => onOpenChange(false)}
          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
          aria-label="Minimize room window"
        >
          <Minimize2 className="w-4 h-4" />
        </button>
      </div>

      {/* Body */}
      <div className="p-4 space-y-3">
        {approvedMatches.length > 1 ? (
          <select
            aria-label="Select approved match"
            value={activeEntry.registration.tournamentId}
            onChange={(e) => setSelectedTid(e.target.value)}
            className="w-full min-h-[40px] px-3 py-1.5 rounded-xl bg-[#070910] border border-slate-800 text-xs font-semibold text-white focus:outline-none focus:border-blue-500"
          >
            {approvedMatches.map((m) => (
              <option key={m.registration.tournamentId} value={m.registration.tournamentId}>
                {m.registration.tournamentTitle}
              </option>
            ))}
          </select>
        ) : (
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-slate-200 truncate">
              {activeEntry.registration.tournamentTitle}
            </span>
            {activeEntry.tournament && (
              <span className="font-mono text-[11px] text-blue-300 shrink-0">
                {activeEntry.tournament.matchTime}
              </span>
            )}
          </div>
        )}

        {isAdminHidden ? (
          <div className="p-3 rounded-xl bg-[#070910] border border-slate-800 text-xs text-slate-400 space-y-2">
            <p className="leading-relaxed">
              Your slot is approved. Admin has stored the Room ID &amp; Password securely and will reveal it before the match.
            </p>
            <button
              type="button"
              onClick={() => {
                onEnterLobby(activeTid);
                onOpenChange(false);
              }}
              className="min-h-[38px] w-full px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Swords className="w-3.5 h-3.5 text-blue-400" />
              Open Match Lobby
            </button>
          </div>
        ) : isWaitingForRelease ? (
          <div className="p-3 rounded-xl bg-[#070910] border border-blue-500/30 text-xs text-slate-300 space-y-2">
            <p className="leading-relaxed">
              Scheduled to unlock 5 minutes before match start ({Math.max(1, Math.ceil((revealAtMs - nowMs) / 60000))}m left).
            </p>
            <button
              type="button"
              onClick={() => {
                onEnterLobby(activeTid);
                onOpenChange(false);
              }}
              className="min-h-[38px] w-full px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Swords className="w-3.5 h-3.5 text-blue-400" />
              Open Match Lobby
            </button>
          </div>
        ) : !hasRoomData ? (
          <div className="p-3 rounded-xl bg-[#070910] border border-slate-800 text-xs text-slate-400 space-y-2">
            <p className="leading-relaxed">
              Your slot is approved. Waiting for the admin to publish Room ID &amp; Password—this window updates live automatically.
            </p>
            <button
              type="button"
              onClick={() => {
                onEnterLobby(activeTid);
                onOpenChange(false);
              }}
              className="min-h-[38px] w-full px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Swords className="w-3.5 h-3.5 text-blue-400" />
              Open Match Lobby
            </button>
          </div>
        ) : (
          <div className="space-y-2.5 allow-room-copy">
            <p className="text-[11px] text-slate-400">
              Tap either box below to copy immediately and paste in Free Fire:
            </p>

            {/* Click-to-Copy Room ID */}
            <button
              type="button"
              onClick={() => void handleCopy(cred!.roomId, 'id', 'Room ID')}
              className={`w-full min-h-[52px] px-3.5 py-2.5 rounded-xl border text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                copiedKey === 'id'
                  ? 'bg-emerald-500/15 border-emerald-500/50'
                  : 'bg-[#070910] hover:bg-[#0D1324] border-slate-800 hover:border-blue-500/50'
              }`}
            >
              <div className="min-w-0">
                <p className="text-[11px] text-slate-400">Room ID (Click to Copy)</p>
                <p className="font-mono text-lg font-bold text-white tabular-nums truncate select-text">
                  {cred!.roomId || '—'}
                </p>
              </div>
              <span
                className={`inline-flex items-center gap-1 text-xs font-semibold shrink-0 ${
                  copiedKey === 'id' ? 'text-emerald-400' : 'text-blue-300'
                }`}
              >
                {copiedKey === 'id' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                {copiedKey === 'id' ? 'Copied' : 'Copy'}
              </span>
            </button>

            {/* Click-to-Copy Room Password */}
            <button
              type="button"
              onClick={() => void handleCopy(cred!.roomPassword, 'pass', 'Room Password')}
              className={`w-full min-h-[52px] px-3.5 py-2.5 rounded-xl border text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                copiedKey === 'pass'
                  ? 'bg-emerald-500/15 border-emerald-500/50'
                  : 'bg-[#070910] hover:bg-[#0D1324] border-slate-800 hover:border-violet-500/50'
              }`}
            >
              <div className="min-w-0">
                <p className="text-[11px] text-slate-400">Password (Click to Copy)</p>
                <p className="font-mono text-lg font-bold text-violet-300 tabular-nums truncate select-text">
                  {cred!.roomPassword || '—'}
                </p>
              </div>
              <span
                className={`inline-flex items-center gap-1 text-xs font-semibold shrink-0 ${
                  copiedKey === 'pass' ? 'text-emerald-400' : 'text-violet-300'
                }`}
              >
                {copiedKey === 'pass' ? (
                  <Check className="w-4 h-4" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
                {copiedKey === 'pass' ? 'Copied' : 'Copy'}
              </span>
            </button>

            <div className="flex items-center gap-2 pt-0.5">
              <button
                type="button"
                onClick={() =>
                  void handleCopy(
                    `Room ID: ${cred!.roomId}\nPassword: ${cred!.roomPassword}`,
                    'both',
                    'Room ID & Password',
                  )
                }
                className="flex-1 min-h-[40px] px-3 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {copiedKey === 'both' ? (
                  <Check className="w-3.5 h-3.5" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                {copiedKey === 'both' ? 'Copied Both!' : 'Copy Both ID & Pass'}
              </button>
              <button
                type="button"
                onClick={() => onEnterLobby(activeEntry.registration.tournamentId)}
                className="min-h-[40px] px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                Lobby
              </button>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
