import React, { useMemo } from 'react';
import { QrCode, ShieldAlert } from 'lucide-react';

interface DemoQrCodeProps {
  payload: string;
  sessionCode: string;
  amount: number;
  expired: boolean;
}

const GRID_SIZE = 25;

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function isFinderCell(row: number, col: number): { inFinder: boolean; filled: boolean } {
  const corners: Array<[number, number]> = [
    [0, 0],
    [0, GRID_SIZE - 7],
    [GRID_SIZE - 7, 0],
  ];

  for (const [r0, c0] of corners) {
    const dr = row - r0;
    const dc = col - c0;
    if (dr >= 0 && dr < 7 && dc >= 0 && dc < 7) {
      const border = dr === 0 || dr === 6 || dc === 0 || dc === 6;
      const core = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
      return { inFinder: true, filled: border || core };
    }
    // Quiet separator margin around finder square
    if (dr >= -1 && dr <= 7 && dc >= -1 && dc <= 7) {
      return { inFinder: true, filled: false };
    }
  }
  return { inFinder: false, filled: false };
}

function buildMatrix(payload: string): boolean[][] {
  const baseSeed = hashString(payload || 'DEENEX-DEMO-QR');
  const rows: boolean[][] = [];

  for (let r = 0; r < GRID_SIZE; r += 1) {
    const row: boolean[] = [];
    for (let c = 0; c < GRID_SIZE; c += 1) {
      const finder = isFinderCell(r, c);
      if (finder.inFinder) {
        row.push(finder.filled);
        continue;
      }
      // Center badge clearance (3x3 reserved)
      if (r >= 10 && r <= 14 && c >= 10 && c <= 14) {
        row.push(false);
        continue;
      }
      // Timing strips
      if (r === 6 || c === 6) {
        row.push((r + c) % 2 === 0);
        continue;
      }
      const cellHash = hashString(`${baseSeed}:${r}:${c}:${payload.slice(-12)}`);
      row.push((cellHash & 1) === 1);
    }
    rows.push(row);
  }
  return rows;
}

export const DemoQrCode: React.FC<DemoQrCodeProps> = ({
  payload,
  sessionCode,
  amount,
  expired,
}) => {
  const matrix = useMemo(() => buildMatrix(payload), [payload]);

  return (
    <div className="rounded-2xl bg-[#070910] border border-blue-500/35 p-4 flex flex-col items-center gap-3 text-center">
      <div className="w-full flex items-center justify-center gap-1.5 text-[11px] font-semibold text-amber-300 tracking-wide">
        <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
        <span>NON-PAYABLE DEMO QR · NO UPI / NO REAL MONEY</span>
      </div>

      <div className="relative p-3 rounded-xl bg-white border-2 border-slate-200 shadow-lg">
        <svg
          width="196"
          height="196"
          viewBox={`0 0 ${GRID_SIZE} ${GRID_SIZE}`}
          role="img"
          aria-label={`Non-payable Demo QR illustration for session ${sessionCode}`}
          className={`block transition-opacity duration-200 ${expired ? 'opacity-20 grayscale' : 'opacity-100'}`}
        >
          <rect x="0" y="0" width={GRID_SIZE} height={GRID_SIZE} fill="#FFFFFF" />
          {matrix.map((row, r) =>
            row.map((filled, c) =>
              filled ? (
                <rect
                  key={`${r}-${c}`}
                  x={c}
                  y={r}
                  width="1"
                  height="1"
                  rx="0.12"
                  fill="#0B1120"
                />
              ) : null,
            ),
          )}
          {/* Center DEENEX emblem */}
          <rect x="10.2" y="10.2" width="4.6" height="4.6" rx="0.8" fill="#1D4ED8" />
          <text
            x="12.5"
            y="13.2"
            textAnchor="middle"
            fontSize="2.2"
            fontWeight="800"
            fill="#FFFFFF"
            fontFamily="monospace"
          >
            DNX
          </text>
        </svg>

        {expired && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/85 rounded-xl p-3 text-center">
            <QrCode className="w-7 h-7 text-red-400 mb-1" />
            <p className="text-xs font-bold text-red-300">Session Expired — Try Again</p>
            <p className="text-[10px] text-slate-300 mt-0.5">
              Reload Demo QR for a fresh session ID.
            </p>
          </div>
        )}
      </div>

      <div className="w-full space-y-0.5 text-xs">
        <p className="font-mono font-semibold text-white tabular-nums">
          Session: {sessionCode} · {amount.toLocaleString()} DNex Coins
        </p>
        <p className="text-[11px] text-slate-400">
          Display only · Scanning does not credit your wallet automatically.
        </p>
      </div>
    </div>
  );
};
