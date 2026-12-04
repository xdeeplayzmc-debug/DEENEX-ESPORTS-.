import React, { useEffect, useState } from 'react';
import {
  Bell,
  ClipboardCheck,
  Crown,
  Home,
  Shield,
  Trophy,
  User,
  Volume2,
  X,
} from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { playNotificationVoice } from './utils/introVoice';
import { AdminDashboardView } from './components/AdminDashboardView';
import { BeginnerGuidelinesView } from './components/BeginnerGuidelinesView';
import { BrandLogo } from './components/BrandLogo';
import { FloatingRoomWindow } from './components/FloatingRoomWindow';
import { HomeView } from './components/HomeView';
import { MatchLobbyView } from './components/MatchLobbyView';
import { MissionsView } from './components/MissionsView';
import { NotificationsDrawer } from './components/NotificationsDrawer';
import { OfflineIndicator } from './components/OfflineIndicator';
import { ProfileView } from './components/ProfileView';
import { RankUpOverlay } from './components/RankUpOverlay';
import { RanksView } from './components/RanksView';
import { ReferralCenterView } from './components/ReferralCenterView';
import { RegisterView } from './components/RegisterView';
import { RewardsView } from './components/RewardsView';
import { RivalsView } from './components/RivalsView';
import { SplashScreen } from './components/SplashScreen';
import { SupportButton } from './components/SupportButton';
import { WalletView } from './components/WalletView';
import { useArena } from './context/ArenaContext';
import { AppTab, Tournament } from './types';
import { getSupportAnchorProps } from './utils/supportLink';

const NAV_TABS: Array<{ id: AppTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'register', label: 'Register', icon: ClipboardCheck },
  { id: 'ranks', label: 'Ranks', icon: Crown },
  { id: 'rewards', label: 'Rewards', icon: Trophy },
  { id: 'profile', label: 'Profile', icon: User },
];

export default function App() {
  const {
    user,
    authReady,
    dataLoading,
    isAdmin,
    announcements,
    walletNotifications,
    activeMatchAlert,
    activeBroadcastAlert,
    dismissMatchReminder,
    dismissBroadcastAlert,
    toast,
    signInWithGoogle,
    authBusy,
  } = useArena();

  const unreadWalletCount = walletNotifications.filter((n) => !n.read).length;
  const totalAlertCount = announcements.length + unreadWalletCount;

  const prefersReduced = useReducedMotion();
  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [preselectedTournamentId, setPreselectedTournamentId] = useState<string | null>(null);
  const [selectedLobbyId, setSelectedLobbyId] = useState<string | null>(null);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [floatingRoomOpen, setFloatingRoomOpen] = useState(false);
  const [floatingRoomTid, setFloatingRoomTid] = useState<string | null>(null);
  const [adminEditTournamentId, setAdminEditTournamentId] = useState<string | null>(null);
  const [walletInitialSubView, setWalletInitialSubView] = useState<'overview' | 'history'>('overview');
  const [walletSubViewKey, setWalletSubViewKey] = useState(0);

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const handler = (event: MessageEvent) => {
      if (event.data && event.data.type === 'DEENEX_OPEN_LOBBY' && event.data.tournamentId) {
        setSelectedLobbyId(event.data.tournamentId);
        setActiveTab('lobby');
      }
    };
    navigator.serviceWorker.addEventListener('message', handler);
    return () => navigator.serviceWorker.removeEventListener('message', handler);
  }, []);

  // Lock app-like viewport zoom & block web text copying except inputs and Room ID/Password
  useEffect(() => {
    const isCopyAllowedTarget = (target: EventTarget | null): boolean => {
      if (!(target instanceof Element)) return false;
      return Boolean(target.closest('input, textarea, .allow-room-copy'));
    };

    const preventZoomGesture = (e: Event) => {
      e.preventDefault();
    };

    const preventMultiTouchZoom = (e: TouchEvent) => {
      if (e.touches.length > 1) {
        e.preventDefault();
      }
    };

    const preventWheelZoom = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
      }
    };

    const preventKeyZoom = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && (e.key === '+' || e.key === '-' || e.key === '=' || e.key === '0')) {
        e.preventDefault();
      }
    };

    const preventUnwantedCopy = (e: ClipboardEvent) => {
      if (isCopyAllowedTarget(e.target)) return;
      const anchorNode = window.getSelection()?.anchorNode;
      const anchorEl =
        anchorNode instanceof Element ? anchorNode : anchorNode?.parentElement ?? null;
      if (anchorEl && anchorEl.closest('input, textarea, .allow-room-copy')) return;
      e.preventDefault();
    };

    const preventContextMenu = (e: MouseEvent) => {
      if (isCopyAllowedTarget(e.target)) return;
      e.preventDefault();
    };

    document.addEventListener('gesturestart', preventZoomGesture, { passive: false });
    document.addEventListener('gesturechange', preventZoomGesture, { passive: false });
    document.addEventListener('gestureend', preventZoomGesture, { passive: false });
    document.addEventListener('touchmove', preventMultiTouchZoom, { passive: false });
    window.addEventListener('wheel', preventWheelZoom, { passive: false });
    window.addEventListener('keydown', preventKeyZoom);
    document.addEventListener('copy', preventUnwantedCopy);
    document.addEventListener('cut', preventUnwantedCopy);
    document.addEventListener('contextmenu', preventContextMenu);

    return () => {
      document.removeEventListener('gesturestart', preventZoomGesture);
      document.removeEventListener('gesturechange', preventZoomGesture);
      document.removeEventListener('gestureend', preventZoomGesture);
      document.removeEventListener('touchmove', preventMultiTouchZoom);
      window.removeEventListener('wheel', preventWheelZoom);
      window.removeEventListener('keydown', preventKeyZoom);
      document.removeEventListener('copy', preventUnwantedCopy);
      document.removeEventListener('cut', preventUnwantedCopy);
      document.removeEventListener('contextmenu', preventContextMenu);
    };
  }, []);

  const handleJoinTournament = (tournament: Tournament) => {
    setPreselectedTournamentId(tournament.id);
    setActiveTab('register');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleEnterLobby = (tournamentId: string) => {
    setSelectedLobbyId(tournamentId);
    setActiveTab('lobby');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleTabChange = (tab: AppTab) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openWalletSubView = (subView: 'overview' | 'history') => {
    setWalletInitialSubView(subView);
    setWalletSubViewKey((k) => k + 1);
    handleTabChange('wallet');
  };

  return (
    <div className="min-h-screen bg-[#06070B] text-slate-100 flex flex-col">
      <SplashScreen ready={authReady && !dataLoading} />
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-30 h-14 bg-[#06070B]/90 backdrop-blur-md border-b border-slate-800/80">
        <div className="max-w-7xl mx-auto h-full px-3 sm:px-6 flex items-center justify-between gap-2 md:gap-6">
          <button
            type="button"
            onClick={() => handleTabChange('home')}
            className="text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-lg cursor-pointer shrink-0"
          >
            <BrandLogo compact />
          </button>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-400"
          >
            {NAV_TABS.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleTabChange(tab.id)}
                  className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'border-blue-500 text-white font-semibold'
                      : 'border-transparent hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => handleTabChange('rivals')}
              className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'rivals'
                  ? 'border-blue-500 text-white font-semibold'
                  : 'border-transparent hover:text-white'
              }`}
            >
              Rivals
            </button>
            <button
              type="button"
              onClick={() => handleTabChange('wallet')}
              className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'wallet'
                  ? 'border-blue-500 text-white font-semibold'
                  : 'border-transparent hover:text-white'
              }`}
            >
              Wallet
            </button>
            <button
              type="button"
              onClick={() => handleTabChange('guidelines')}
              className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'guidelines'
                  ? 'border-blue-500 text-white font-semibold'
                  : 'border-transparent hover:text-white'
              }`}
            >
              Guidelines
            </button>
            <a
              {...getSupportAnchorProps('Support')}
              className="py-1.5 border-b-2 border-transparent hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Support
            </a>
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setNotificationsOpen(true)}
              className="relative min-h-[38px] min-w-[38px] sm:min-h-[40px] sm:min-w-[40px] flex items-center justify-center rounded-xl text-slate-300 hover:text-white hover:bg-slate-800/70 transition-colors cursor-pointer"
              aria-label={`Notifications (${totalAlertCount})`}
            >
              <Bell className="w-5 h-5" />
              {totalAlertCount > 0 && (
                <span className="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-blue-600 text-[10px] font-mono font-bold text-white flex items-center justify-center">
                  {Math.min(9, totalAlertCount)}
                </span>
              )}
            </button>

            {isAdmin ? (
              <button
                type="button"
                onClick={() => handleTabChange(activeTab === 'admin' ? 'home' : 'admin')}
                className="min-h-[38px] sm:min-h-[40px] px-2.5 sm:px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-white text-[11px] sm:text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Shield className="w-3.5 h-3.5 shrink-0" />
                <span>{activeTab === 'admin' ? 'Player View' : 'Admin Panel'}</span>
              </button>
            ) : !user ? (
              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                disabled={authBusy}
                className="min-h-[40px] px-4 py-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                {authBusy ? 'Signing In...' : 'Sign In'}
              </button>
            ) : null}
          </div>
        </div>
      </header>

      {/* Main Content Workspace */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 pt-6 pb-24 md:pb-12">
        {activeBroadcastAlert && (
          <div
            className={`mb-6 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border ${
              activeBroadcastAlert.priority === 'Urgent'
                ? 'bg-gradient-to-r from-amber-950/90 via-[#19121B] to-red-950/90 border-amber-500/50'
                : 'bg-gradient-to-r from-blue-950/90 via-[#11152A] to-violet-950/90 border-blue-500/40 esports-glow-blue'
            }`}
          >
            <div className="flex items-start sm:items-center gap-3">
              <img
                src="/assets/aistudio/file_000000008d5081f4b483e6962881d2d0_88fd1279.png"
                alt="DeeNex Esports"
                className="w-11 h-11 rounded-xl object-cover shrink-0 border border-blue-500/40"
              />
              <div className="min-w-0">
                <p className="text-sm font-bold text-white">DeeNex Esports</p>
                <p className="text-xs text-slate-200 mt-0.5 leading-relaxed">
                  {activeBroadcastAlert.message}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {activeBroadcastAlert.tournamentId !== 'global' && (
                <button
                  type="button"
                  onClick={() => {
                    handleEnterLobby(activeBroadcastAlert.tournamentId);
                    dismissBroadcastAlert(activeBroadcastAlert.id);
                  }}
                  className="min-h-[40px] px-4 py-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  Open Lobby
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  playNotificationVoice(activeBroadcastAlert.title, activeBroadcastAlert.message)
                }
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-slate-800/80 hover:bg-slate-800 text-blue-300 cursor-pointer"
                aria-label="Hear notification voice"
              >
                <Volume2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => dismissBroadcastAlert(activeBroadcastAlert.id)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-slate-800/80 hover:bg-slate-800 text-slate-300 cursor-pointer"
                aria-label="Dismiss notification"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {activeMatchAlert && (
          <div className="mb-6 bg-gradient-to-r from-blue-950/90 via-[#11152A] to-violet-950/90 border border-blue-500/40 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 esports-glow-blue">
            <div className="flex items-start sm:items-center gap-3">
              <img
                src="/assets/aistudio/file_000000008d5081f4b483e6962881d2d0_88fd1279.png"
                alt="DeeNex Esports"
                className="w-11 h-11 rounded-xl object-cover shrink-0 border border-blue-500/40"
              />
              <div>
                <p className="text-sm font-bold text-white">DeeNex Esports</p>
                <p className="text-xs text-slate-200 mt-0.5 leading-relaxed">
                  {activeMatchAlert.tournamentTitle} starts soon — check your room details now.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleEnterLobby(activeMatchAlert.tournamentId)}
                className="min-h-[40px] px-4 py-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                Enter Match Lobby
              </button>
              <button
                type="button"
                onClick={() => void dismissMatchReminder(activeMatchAlert.id)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-slate-800/80 hover:bg-slate-800 text-slate-300 cursor-pointer"
                aria-label="Dismiss 5-minute match reminder"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        <motion.div
          key={activeTab}
          initial={prefersReduced ? false : { opacity: 0.45, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.12, ease: 'easeOut' }}
        >
          {activeTab === 'home' && (
            <HomeView
              onJoinTournament={handleJoinTournament}
              onEnterLobby={handleEnterLobby}
              onGoToRewards={() => handleTabChange('rewards')}
              onGoToWallet={() => handleTabChange('wallet')}
              onGoToRivals={() => handleTabChange('rivals')}
              onGoToGuidelines={() => handleTabChange('guidelines')}
              onOpenAdmin={() => handleTabChange('admin')}
              onEditTournament={(t) => {
                setAdminEditTournamentId(t.id);
                handleTabChange('admin');
              }}
            />
          )}
          {activeTab === 'register' && (
            <RegisterView
              preselectedTournamentId={preselectedTournamentId}
              onEnterLobby={handleEnterLobby}
              onGoToWallet={() => handleTabChange('wallet')}
              onGoToGuidelines={() => handleTabChange('guidelines')}
            />
          )}
          {activeTab === 'wallet' && (
            <WalletView
              onGoToRegister={() => handleTabChange('register')}
              initialSubView={walletInitialSubView}
              subViewKey={walletSubViewKey}
            />
          )}
          {activeTab === 'lobby' && (
            <MatchLobbyView
              selectedTournamentId={selectedLobbyId}
              onGoToRegister={(tid) => {
                if (tid) setPreselectedTournamentId(tid);
                handleTabChange('register');
              }}
              onOpenFloatingRoom={(tid) => {
                setFloatingRoomTid(tid);
                setFloatingRoomOpen(true);
              }}
            />
          )}
          {activeTab === 'ranks' && <RanksView onGoToRivals={() => handleTabChange('rivals')} />}
          {activeTab === 'rivals' && <RivalsView />}
          {activeTab === 'rewards' && <RewardsView />}
          {activeTab === 'referrals' && (
            <ReferralCenterView
              onBackToProfile={() => handleTabChange('profile')}
              onGoToWallet={() => openWalletSubView('overview')}
            />
          )}
          {activeTab === 'missions' && (
            <MissionsView
              onBackToProfile={() => handleTabChange('profile')}
              onGoToWallet={() => openWalletSubView('overview')}
              onGoToReferrals={() => handleTabChange('referrals')}
              onGoToHome={() => handleTabChange('home')}
            />
          )}
          {activeTab === 'profile' && (
            <ProfileView
              onOpenAdmin={() => handleTabChange('admin')}
              onEnterLobby={handleEnterLobby}
              onGoToWallet={() => openWalletSubView('overview')}
              onGoToTransactionHistory={() => openWalletSubView('history')}
              onGoToReferrals={() => handleTabChange('referrals')}
              onGoToMissions={() => handleTabChange('missions')}
              onGoToRanks={() => handleTabChange('ranks')}
              onGoToRivals={() => handleTabChange('rivals')}
              onGoToGuidelines={() => handleTabChange('guidelines')}
            />
          )}
          {activeTab === 'guidelines' && (
            <BeginnerGuidelinesView
              onGoToHome={() => handleTabChange('home')}
              onGoToRegister={() => handleTabChange('register')}
              onGoToProfile={() => handleTabChange('profile')}
            />
          )}
          {activeTab === 'admin' && (
            <AdminDashboardView
              onBackToApp={() => handleTabChange('home')}
              initialEditTournamentId={adminEditTournamentId}
              onClearInitialEdit={() => setAdminEditTournamentId(null)}
            />
          )}
        </motion.div>
      </main>

      {/* Responsive Footer (Mobile & Desktop) */}
      <footer className="border-t border-slate-800/80 py-6 px-4 sm:px-6 pb-24 md:pb-6 text-xs text-slate-500">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <span>DEENEX ESPORTS — Free Fire Tournament Management Platform</span>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <button
              type="button"
              onClick={() => handleTabChange('home')}
              className="hover:text-slate-300 cursor-pointer"
            >
              Tournaments
            </button>
            <button
              type="button"
              onClick={() => handleTabChange('ranks')}
              className="hover:text-slate-300 cursor-pointer"
            >
              Competitive Ranks
            </button>
            <button
              type="button"
              onClick={() => handleTabChange('rivals')}
              className="hover:text-slate-300 cursor-pointer"
            >
              DeeNex Rivals
            </button>
            <button
              type="button"
              onClick={() => handleTabChange('rewards')}
              className="hover:text-slate-300 cursor-pointer"
            >
              Leaderboard
            </button>
            <button
              type="button"
              onClick={() => handleTabChange('wallet')}
              className="hover:text-slate-300 cursor-pointer"
            >
              DNex Wallet
            </button>
            <button
              type="button"
              onClick={() => handleTabChange('guidelines')}
              className="hover:text-slate-300 cursor-pointer"
            >
              Beginner Guidelines
            </button>
            <SupportButton label="Support" variant="link" />
            <SupportButton label="Contact Us" variant="link" />
            {isAdmin && (
              <button
                type="button"
                onClick={() => handleTabChange('admin')}
                className="hover:text-blue-300 cursor-pointer"
              >
                Admin Console
              </button>
            )}
          </div>
        </div>
      </footer>

      {/* Mobile Fixed 5-Tab Bottom Navigation Bar */}
      <nav
        aria-label="Mobile bottom navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#090C15]/95 backdrop-blur-md border-t border-slate-800/90 pb-safe"
      >
        <div className="grid grid-cols-5 items-center h-16">
          {NAV_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleTabChange(tab.id)}
                className={`h-full flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                  isActive ? 'text-blue-400' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-medium tracking-tight whitespace-nowrap">
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Notifications Drawer */}
      <NotificationsDrawer
        open={notificationsOpen}
        onClose={() => setNotificationsOpen(false)}
        announcements={announcements}
        onGoToLobby={handleEnterLobby}
      />

      {/* Floating Quick Room ID & Password Window */}
      <FloatingRoomWindow
        open={floatingRoomOpen}
        preferredTournamentId={floatingRoomTid}
        onOpenChange={setFloatingRoomOpen}
        onEnterLobby={handleEnterLobby}
      />

      {/* Rank Promotion Animation Overlay */}
      <RankUpOverlay />

      {/* Offline Indicator */}
      <OfflineIndicator />

      {/* Toast Feedback */}
      {toast && (
        <div
          role="status"
          className={`fixed top-16 right-4 left-4 sm:left-auto sm:max-w-sm z-50 px-4 py-3 rounded-xl border text-xs font-semibold shadow-2xl ${
            toast.type === 'error'
              ? 'bg-[#190D12] border-red-500/40 text-red-200'
              : toast.type === 'success'
                ? 'bg-[#0D1924] border-blue-500/40 text-blue-100'
                : 'bg-[#0F1320] border-slate-700 text-slate-200'
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}
