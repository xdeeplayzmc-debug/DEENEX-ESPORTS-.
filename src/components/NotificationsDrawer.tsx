import React from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Bell,
  BellRing,
  CheckCheck,
  CheckCircle2,
  Clock,
  Coins,
  Crown,
  Megaphone,
  ShieldAlert,
  Swords,
  TimerOff,
  TrendingUp,
  UserCheck,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import { useArena } from '../context/ArenaContext';
import { Announcement, UserWalletNotification, WalletNotificationCategory } from '../types';
import { SupportButton } from './SupportButton';

interface NotificationsDrawerProps {
  open: boolean;
  onClose: () => void;
  announcements: Announcement[];
  onGoToLobby: (tournamentId: string) => void;
}

function getWalletNotifMeta(category: WalletNotificationCategory): {
  icon: React.ComponentType<{ className?: string }>;
  accent: string;
} {
  switch (category) {
    case 'demo_credit_added':
      return { icon: Coins, accent: 'text-emerald-400 bg-emerald-500/15 border-emerald-500/30' };
    case 'payment_received':
      return { icon: ArrowDownLeft, accent: 'text-emerald-400 bg-emerald-500/15 border-emerald-500/30' };
    case 'payment_sent':
      return { icon: ArrowUpRight, accent: 'text-blue-400 bg-blue-500/15 border-blue-500/30' };
    case 'payment_failed':
      return { icon: XCircle, accent: 'text-red-400 bg-red-500/15 border-red-500/30' };
    case 'withdrawal_submitted':
      return { icon: Clock, accent: 'text-amber-400 bg-amber-500/15 border-amber-500/30' };
    case 'withdrawal_approved':
      return { icon: CheckCircle2, accent: 'text-emerald-400 bg-emerald-500/15 border-emerald-500/30' };
    case 'withdrawal_rejected':
      return { icon: AlertTriangle, accent: 'text-red-400 bg-red-500/15 border-red-500/30' };
    case 'qr_expired':
      return { icon: TimerOff, accent: 'text-amber-400 bg-amber-500/15 border-amber-500/30' };
    case 'rank_up':
      return { icon: Crown, accent: 'text-amber-300 bg-amber-500/15 border-amber-500/35' };
    case 'rank_update':
      return { icon: TrendingUp, accent: 'text-violet-300 bg-violet-500/15 border-violet-500/35' };
    case 'rival_request':
      return { icon: Swords, accent: 'text-blue-300 bg-blue-500/15 border-blue-500/35' };
    case 'rival_accepted':
      return { icon: UserCheck, accent: 'text-emerald-300 bg-emerald-500/15 border-emerald-500/35' };
    case 'rival_overtake':
      return { icon: Zap, accent: 'text-violet-300 bg-violet-500/15 border-violet-500/35' };
    case 'rival_rank_up':
      return { icon: Crown, accent: 'text-amber-300 bg-amber-500/15 border-amber-500/35' };
    case 'rival_h2h_result':
      return { icon: Swords, accent: 'text-amber-300 bg-amber-500/15 border-amber-500/35' };
    case 'security_warning':
    default:
      return { icon: ShieldAlert, accent: 'text-red-400 bg-red-500/15 border-red-500/30' };
  }
}

export const NotificationsDrawer: React.FC<NotificationsDrawerProps> = ({
  open,
  onClose,
  announcements,
  onGoToLobby,
}) => {
  const {
    user,
    matchReminders,
    walletNotifications,
    pushPermission,
    notificationPref,
    enablePushReminders,
    sendTestPushReminder,
    dismissMatchReminder,
    markWalletNotificationRead,
    markAllWalletNotificationsRead,
  } = useArena();

  if (!open) return null;

  const isPushEnabled =
    pushPermission === 'granted' && (notificationPref ? notificationPref.pushEnabled : true);
  const unreadWalletCount = walletNotifications.filter((n) => !n.read).length;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-black/70 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        className="relative z-10 w-full max-w-md bg-[#0B0E17] border-l border-slate-800/80 h-full flex flex-col shadow-2xl"
        aria-label="Tournament and Wallet Notifications"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800/80">
          <div className="flex items-center gap-2.5">
            <Bell className="w-5 h-5 text-blue-400" />
            <h2 className="font-display text-xl font-bold tracking-wide text-white">
              Alerts & Reminders
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-slate-800/60 transition-colors cursor-pointer"
            aria-label="Close notifications"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {/* Wallet & Security Notifications (Module 9) */}
          {user && (
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-slate-300 tracking-wide">
                  DNex Coins &amp; Security Alerts ({unreadWalletCount} unread)
                </h3>
                {unreadWalletCount > 0 && (
                  <button
                    type="button"
                    onClick={() => void markAllWalletNotificationsRead()}
                    className="min-h-[30px] px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-blue-300 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    Mark all read
                  </button>
                )}
              </div>

              {walletNotifications.length === 0 ? (
                <div className="p-4 rounded-2xl bg-[#111524] border border-slate-800/90 text-xs text-slate-400">
                  No DNex Coins wallet alerts yet. Demo credits, transfers, withdrawal simulations, QR expiries, and security notices appear here automatically.
                </div>
              ) : (
                <div className="space-y-2">
                  {walletNotifications.slice(0, 15).map((item: UserWalletNotification) => {
                    const meta = getWalletNotifMeta(item.category);
                    const Icon = meta.icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          if (!item.read) {
                            void markWalletNotificationRead(item.id);
                          }
                        }}
                        className={`w-full text-left p-3.5 rounded-2xl border transition-colors cursor-pointer flex items-start gap-3 ${
                          item.read
                            ? 'bg-[#0F1320]/60 border-slate-800/70 opacity-80'
                            : 'bg-[#111524] border-blue-500/35 hover:border-blue-400/50'
                        }`}
                      >
                        <div
                          className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${meta.accent}`}
                        >
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-semibold text-white truncate">
                              {item.title}
                            </p>
                            {!item.read && (
                              <span className="text-[10px] font-semibold text-blue-300 shrink-0">
                                New
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-300 leading-relaxed">{item.message}</p>
                          {item.referenceId && (
                            <p className="text-[10px] font-mono text-slate-500 truncate pt-0.5">
                              Ref: {item.referenceId}
                            </p>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* 5-Minute Match Reminder Status */}
          {user && (
            <section className="bg-[#111524] border border-blue-500/30 rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <BellRing className="w-4 h-4 text-blue-400" />
                  <h3 className="text-sm font-semibold text-white">5-Minute Match Reminders</h3>
                </div>
                <span
                  className={`text-xs font-semibold ${
                    isPushEnabled ? 'text-emerald-400' : 'text-amber-400'
                  }`}
                >
                  {isPushEnabled ? 'Push Active' : 'In-App Only'}
                </span>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Registered matches automatically alert you 5 minutes before kickoff with lobby access.
              </p>
              <div className="flex flex-wrap gap-2">
                {!isPushEnabled && (
                  <button
                    type="button"
                    onClick={() => void enablePushReminders()}
                    className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 text-white text-xs font-semibold cursor-pointer"
                  >
                    Enable Push Alerts
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void sendTestPushReminder()}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold cursor-pointer"
                >
                  Test Push Alert
                </button>
              </div>

              {matchReminders.length > 0 && (
                <div className="pt-3 border-t border-slate-800/80 space-y-2">
                  {matchReminders.map((rem) => (
                    <div
                      key={rem.id}
                      className="p-2.5 rounded-xl bg-[#090C15] border border-slate-800/80 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-white truncate">{rem.tournamentTitle}</p>
                        <p className="text-[11px] text-slate-400 flex items-center gap-1 mt-0.5">
                          {rem.status === 'Sent' ? (
                            <>
                              <CheckCircle2 className="w-3 h-3 text-blue-400" />
                              5-min alert dispatched
                            </>
                          ) : rem.status === 'Dismissed' ? (
                            <span>Alert dismissed</span>
                          ) : (
                            <>
                              <Clock className="w-3 h-3 text-violet-400" />
                              Scheduled · 5 min before start
                            </>
                          )}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            onGoToLobby(rem.tournamentId);
                            onClose();
                          }}
                          className="px-2.5 py-1 rounded-lg bg-blue-600/20 text-blue-300 font-semibold hover:bg-blue-600/30 cursor-pointer"
                        >
                          Lobby
                        </button>
                        {rem.status === 'Sent' && (
                          <button
                            type="button"
                            onClick={() => void dismissMatchReminder(rem.id)}
                            className="px-2 py-1 rounded-lg bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
                          >
                            Clear
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Official Announcements */}
          <section className="space-y-3">
            <h3 className="text-xs font-semibold text-slate-400 tracking-wide">
              Official Announcements
            </h3>
            {announcements.length === 0 ? (
              <div className="py-10 text-center space-y-2">
                <Megaphone className="w-8 h-8 text-slate-600 mx-auto" />
                <p className="text-sm font-medium text-slate-300">No announcements yet</p>
                <p className="text-xs text-slate-500">
                  Room openings, schedule updates, and match alerts appear here.
                </p>
              </div>
            ) : (
              announcements.map((item) => (
                <div
                  key={item.id}
                  className="bg-[#111524] border border-slate-800/90 rounded-2xl p-4 space-y-2.5"
                >
                  <div className="flex items-start gap-3">
                    <img
                      src="/assets/aistudio/file_000000008d5081f4b483e6962881d2d0_88fd1279.png"
                      alt="DeeNex Esports"
                      className="w-10 h-10 rounded-xl object-cover shrink-0 border border-blue-500/35"
                    />
                    <div className="min-w-0 flex-1">
                      <h4 className="text-sm font-bold text-white">DeeNex Esports</h4>
                      <p className="text-sm text-slate-300 leading-relaxed mt-0.5">
                        {item.message}
                      </p>
                    </div>
                  </div>
                  {item.tournamentId !== 'global' && (
                    <div className="pt-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          onGoToLobby(item.tournamentId);
                          onClose();
                        }}
                        className="text-xs font-semibold text-blue-400 hover:text-blue-300 transition-colors cursor-pointer"
                      >
                        Open Match Lobby &rarr;
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </section>
        </div>

        <div className="px-5 py-3.5 border-t border-slate-800/80 bg-[#080B12] flex items-center justify-between gap-3">
          <span className="text-xs text-slate-400">Need match or wallet help?</span>
          <SupportButton label="Contact Support" variant="compact" />
        </div>
      </aside>
    </div>
  );
};
