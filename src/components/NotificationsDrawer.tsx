import React from 'react';
import { Bell, BellRing, CheckCircle2, Clock, Megaphone, X, AlertCircle } from 'lucide-react';
import { useArena } from '../context/ArenaContext';
import { Announcement } from '../types';

interface NotificationsDrawerProps {
  open: boolean;
  onClose: () => void;
  announcements: Announcement[];
  onGoToLobby: (tournamentId: string) => void;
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
    pushPermission,
    notificationPref,
    enablePushReminders,
    sendTestPushReminder,
    dismissMatchReminder,
  } = useArena();

  if (!open) return null;

  const isPushEnabled =
    pushPermission === 'granted' && (notificationPref ? notificationPref.pushEnabled : true);

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-black/70 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        className="relative z-10 w-full max-w-md bg-[#0B0E17] border-l border-slate-800/80 h-full flex flex-col shadow-2xl"
        aria-label="Tournament Notifications"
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
                  className="bg-[#111524] border border-slate-800/90 rounded-2xl p-4 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-slate-400 truncate">{item.tournamentTitle}</span>
                    {item.priority === 'Urgent' ? (
                      <span className="inline-flex items-center gap-1 text-amber-400 font-semibold shrink-0">
                        <AlertCircle className="w-3.5 h-3.5" />
                        Urgent
                      </span>
                    ) : (
                      <span className="text-blue-400 font-medium shrink-0">Update</span>
                    )}
                  </div>
                  <h4 className="text-sm font-semibold text-white">{item.title}</h4>
                  <p className="text-sm text-slate-300 leading-relaxed">{item.message}</p>
                  {item.tournamentId !== 'global' && (
                    <div className="pt-1">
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
      </aside>
    </div>
  );
};
