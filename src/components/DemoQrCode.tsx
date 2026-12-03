import React from 'react';
import { QrCode, ShieldCheck } from 'lucide-react';

interface DemoQrCodeProps {
  payload: string;
  sessionCode: string;
  amount: number;
  expired: boolean;
}

export const PAYMENT_QR_IMAGE_PATH = '/assets/aistudio/IMG_20261203_233350_f619e4ea.jpg';

export const DemoQrCode: React.FC<DemoQrCodeProps> = ({
  payload,
  sessionCode,
  amount,
  expired,
}) => {
  return (
    <div
      data-session-payload={payload}
      className="rounded-2xl bg-[#070910] border border-blue-500/35 p-4 flex flex-col items-center gap-3 text-center"
    >
      <div className="w-full flex items-center justify-center gap-1.5 text-[11px] font-semibold text-blue-300 tracking-wide">
        <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-emerald-400" />
        <span>SCAN &amp; PAY QR · ADMIN VERIFIED CREDIT</span>
      </div>

      <div className="relative p-2 rounded-xl bg-[#050608] border border-slate-700/90 shadow-lg">
        <img
          src="/assets/aistudio/IMG_20261203_233350_f619e4ea.jpg"
          alt={`Scan and Pay QR for wallet top-up session ${sessionCode}`}
          className={`block w-56 h-56 sm:w-64 sm:h-64 object-contain rounded-lg transition-opacity duration-200 ${
            expired ? 'opacity-20 grayscale' : 'opacity-100'
          }`}
          loading="eager"
          decoding="async"
        />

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
          Submit session for verification after payment · Wallet balance updates after confirmation.
        </p>
      </div>
    </div>
  );
};
