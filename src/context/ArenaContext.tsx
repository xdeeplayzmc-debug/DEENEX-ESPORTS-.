import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';
import { playJoinCelebrationSound, playNotificationVoice } from '../utils/introVoice';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  ASSETS,
  OperationType,
  PRIMARY_ADMIN_EMAIL,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
} from '../firebase';
import {
  AdminWalletAction,
  AdminWalletLog,
  Announcement,
  KillRewardEntry,
  MatchReminder,
  NotificationPreference,
  PayoutStatus,
  Registration,
  RegistrationStatus,
  RoomCredential,
  Tournament,
  TournamentMode,
  TournamentResult,
  TournamentStatus,
  UserPrivateContact,
  UserProfile,
  WalletTransaction,
  WinnerPlacement,
} from '../types';

const REMINDER_LEAD_MS = 5 * 60 * 1000; // 5 minutes before match start

interface RegisterPayload {
  tournament: Tournament;
  playerName?: string;
  ffUid: string;
  ign: string;
  mobileNumber?: string;
  teamName: string;
  teammateUids: string[];
}

export type PushPermissionState = NotificationPermission | 'unsupported';

interface ArenaContextValue {
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  userProfile: UserProfile | null;
  walletBalance: number;
  walletTransactions: WalletTransaction[];
  adminWalletLogs: AdminWalletLog[];
  userContact: UserPrivateContact | null;
  notificationPref: NotificationPreference | null;
  matchReminders: MatchReminder[];
  activeMatchAlert: MatchReminder | null;
  activeBroadcastAlert: Announcement | null;
  pushPermission: PushPermissionState;
  tournaments: Tournament[];
  myRegistrations: Registration[];
  roomCredentialsByTournament: Record<string, RoomCredential>;
  results: TournamentResult[];
  announcements: Announcement[];
  allRegistrations: Registration[];
  allUsers: UserProfile[];
  adminUids: string[];
  dataLoading: boolean;
  authBusy: boolean;
  toast: { id: number; type: 'success' | 'error' | 'info'; message: string } | null;
  showToast: (message: string, type?: 'success' | 'error' | 'info') => void;
  signInWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  enablePushReminders: () => Promise<boolean>;
  disablePushReminders: () => Promise<void>;
  sendTestPushReminder: () => Promise<void>;
  dismissMatchReminder: (reminderId: string) => Promise<void>;
  dismissBroadcastAlert: (announcementId: string) => void;
  adminUpdatePlayerCoins: (
    targetUid: string,
    action: AdminWalletAction,
    amount: number,
    note: string,
  ) => Promise<void>;
  deletePlayerAccount: (targetUid: string) => Promise<void>;
  registerForTournament: (payload: RegisterPayload) => Promise<Registration>;
  updateUserProfile: (updates: {
    displayName: string;
    ign: string;
    ffUid: string;
    photoURL: string;
    phone: string;
  }) => Promise<void>;
  fetchRoomCredentials: (tournamentId: string) => Promise<RoomCredential | null>;
  saveTournament: (
    data: Omit<Tournament, 'createdBy' | 'createdAt' | 'updatedAt'>,
    isNew: boolean,
  ) => Promise<void>;
  deleteTournament: (tournamentId: string) => Promise<void>;
  deleteAllRunningTournaments: () => Promise<number>;
  setTournamentStatus: (tournamentId: string, status: TournamentStatus) => Promise<void>;
  saveRoomCredentials: (
    tournamentId: string,
    roomId: string,
    roomPassword: string,
    options?: { isVisible: boolean; revealAt: number },
  ) => Promise<void>;
  toggleRoomVisibility: (
    tournamentId: string,
    isVisible: boolean,
    revealAt?: number,
  ) => Promise<void>;
  updateRegistrationStatus: (registrationDocId: string, status: RegistrationStatus) => Promise<void>;
  sendAnnouncement: (payload: {
    title: string;
    message: string;
    tournamentId: string;
    tournamentTitle: string;
    priority: 'Normal' | 'Urgent';
  }) => Promise<void>;
  deleteAnnouncement: (announcementId: string) => Promise<void>;
  declareTournamentResult: (payload: {
    tournament: Tournament;
    firstPlace: WinnerPlacement;
    secondPlace: WinnerPlacement;
    thirdPlace: WinnerPlacement;
    killRewards?: KillRewardEntry[];
  }) => Promise<void>;
  updateWinnerPayoutStatus: (
    resultId: string,
    placementKey: 'firstPlace' | 'secondPlace' | 'thirdPlace',
    payoutStatus: PayoutStatus,
  ) => Promise<void>;
  toggleUserBan: (targetUid: string, nextBan: boolean) => Promise<void>;
  setUserAdminAccess: (targetUid: string, grant: boolean, targetEmail?: string) => Promise<void>;
  seedStarterData: () => Promise<void>;
}

const ArenaContext = createContext<ArenaContextValue | null>(null);

export const useArena = () => {
  const ctx = useContext(ArenaContext);
  if (!ctx) throw new Error('useArena must be used inside ArenaProvider');
  return ctx;
};

function clampStr(val: string, max: number): string {
  return (val || '').trim().slice(0, max);
}

export const ArenaProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdminDoc, setIsAdminDoc] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [dataLoading, setDataLoading] = useState(true);

  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [userContact, setUserContact] = useState<UserPrivateContact | null>(null);
  const [notificationPref, setNotificationPref] = useState<NotificationPreference | null>(null);
  const [matchReminders, setMatchReminders] = useState<MatchReminder[]>([]);
  const [walletTransactions, setWalletTransactions] = useState<WalletTransaction[]>([]);
  const [adminWalletLogs, setAdminWalletLogs] = useState<AdminWalletLog[]>([]);
  const [pushPermission, setPushPermission] = useState<PushPermissionState>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported',
  );

  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [myRegistrations, setMyRegistrations] = useState<Registration[]>([]);
  const [roomCredentialsByTournament, setRoomCredentialsByTournament] = useState<Record<string, RoomCredential>>({});
  const [results, setResults] = useState<TournamentResult[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [activeBroadcastAlert, setActiveBroadcastAlert] = useState<Announcement | null>(null);

  const [allRegistrations, setAllRegistrations] = useState<Registration[]>([]);
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [adminUids, setAdminUids] = useState<string[]>([]);
  const [roomClockMs, setRoomClockMs] = useState<number>(() => Date.now());

  const [toast, setToast] = useState<{ id: number; type: 'success' | 'error' | 'info'; message: string } | null>(
    null,
  );
  const seededOnceRef = useRef(false);
  const swRegRef = useRef<ServiceWorkerRegistration | null>(null);
  const triggeredRemindersRef = useRef<Set<string>>(new Set());
  const announcementsLoadedRef = useRef(false);
  const seenAnnouncementIdsRef = useRef<Set<string>>(new Set());

  const showToast = useCallback((message: string, type: 'success' | 'error' | 'info' = 'info') => {
    const id = Date.now();
    setToast({ id, type, message });
    setTimeout(() => {
      setToast((prev) => (prev && prev.id === id ? null : prev));
    }, 4500);
  }, []);

  const dismissBroadcastAlert = useCallback((announcementId: string) => {
    setActiveBroadcastAlert((prev) => (prev && prev.id === announcementId ? null : prev));
    try {
      const raw = localStorage.getItem('deenex_dismissed_broadcasts');
      const existing: string[] = raw ? (JSON.parse(raw) as string[]) : [];
      const next = Array.from(new Set([...existing, announcementId])).slice(-50);
      localStorage.setItem('deenex_dismissed_broadcasts', JSON.stringify(next));
    } catch {
      // Ignore storage error
    }
  }, []);

  // Register VitePWA Service Worker for offline caching & Push Notifications
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    registerSW({
      immediate: true,
      onRegisteredSW(_swUrl, r) {
        if (r) swRegRef.current = r;
      },
    });
    void navigator.serviceWorker.ready.then((reg) => {
      swRegRef.current = reg;
    });
  }, []);

  const dispatchBrowserNotification = useCallback(
    async (_title: string, body: string, tournamentId?: string) => {
      if (typeof window === 'undefined' || !('Notification' in window)) return;
      if (Notification.permission !== 'granted') return;
      const notificationLogo = '/assets/aistudio/file_000000008d5081f4b483e6962881d2d0_88fd1279.png';
      const options: NotificationOptions = {
        body,
        icon: notificationLogo,
        badge: notificationLogo,
        tag: tournamentId ? `deenex-match-${tournamentId}` : 'deenex-alert',
        data: { url: '/', tournamentId: tournamentId || null },
      };
      try {
        if (swRegRef.current) {
          await swRegRef.current.showNotification('DeeNex Esports', options);
        } else {
          new Notification('DeeNex Esports', options);
        }
      } catch {
        try {
          new Notification('DeeNex Esports', options);
        } catch {
          // Fallback handled by in-app alert banner
        }
      }
    },
    [],
  );

  const isPrimaryAdmin = Boolean(
    user && user.emailVerified && user.email === PRIMARY_ADMIN_EMAIL,
  );
  const isAdmin = isPrimaryAdmin || isAdminDoc;

  // Bootstrap or sync user profile on login
  const ensureUserDoc = useCallback(async (firebaseUser: User) => {
    const userRef = doc(db, 'users', firebaseUser.uid);
    const contactRef = doc(db, 'users', firebaseUser.uid, 'private', 'contact');
    try {
      const snap = await getDoc(userRef);
      if (!snap.exists()) {
        const fallbackName =
          firebaseUser.displayName ||
          firebaseUser.email?.split('@')[0] ||
          'Arena Player';
        const safePhoto =
          firebaseUser.photoURL && firebaseUser.photoURL.length <= 500
            ? firebaseUser.photoURL
            : ASSETS.defaultAvatar;
        const batch = writeBatch(db);
        batch.set(userRef, {
          uid: firebaseUser.uid,
          displayName: clampStr(fallbackName, 80) || 'Arena Player',
          ign: '',
          ffUid: '',
          photoURL: safePhoto,
          walletBalance: 0,
          totalJoined: 0,
          totalWins: 0,
          totalEarnings: 0,
          isBanned: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        batch.set(contactRef, {
          userId: firebaseUser.uid,
          email: clampStr(firebaseUser.email || '', 160),
          phone: '',
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
      } else if (typeof snap.data().walletBalance !== 'number') {
        await updateDoc(userRef, {
          walletBalance: 0,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${firebaseUser.uid}`);
    }
  }, []);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        try {
          const adminSnap = await getDoc(doc(db, 'admins', nextUser.uid));
          setIsAdminDoc(adminSnap.exists());
        } catch {
          setIsAdminDoc(false);
        }
        try {
          await ensureUserDoc(nextUser);
        } catch (err) {
          console.error('Failed ensuring profile:', err);
        }
      } else {
        setIsAdminDoc(false);
        setUserProfile(null);
        setUserContact(null);
        setNotificationPref(null);
        setMatchReminders([]);
        setWalletTransactions([]);
        setAdminWalletLogs([]);
        setMyRegistrations([]);
        setRoomCredentialsByTournament({});
        setAllRegistrations([]);
        setAllUsers([]);
        triggeredRemindersRef.current.clear();
      }
      setAuthReady(true);
    });
    return () => unsub();
  }, [ensureUserDoc]);

  // Live listener on current user's /admins/{uid} record so newly granted admin access applies immediately
  useEffect(() => {
    if (!authReady || !user) {
      setIsAdminDoc(false);
      return;
    }
    const unsubAdminSelf = onSnapshot(
      doc(db, 'admins', user.uid),
      (snap) => {
        setIsAdminDoc(snap.exists());
      },
      () => {
        setIsAdminDoc(false);
      },
    );
    return () => unsubAdminSelf();
  }, [authReady, user]);

  // Public collections
  useEffect(() => {
    const loadingSafetyTimer = window.setTimeout(() => {
      setDataLoading(false);
    }, 4000);

    const qTournaments = query(collection(db, 'tournaments'), orderBy('startTimestamp', 'asc'));
    const unsubT = onSnapshot(
      qTournaments,
      (snap) => {
        window.clearTimeout(loadingSafetyTimer);
        setTournaments(snap.docs.map((d) => ({ ...(d.data() as Tournament), id: d.id })));
        setDataLoading(false);
      },
      (err) => {
        window.clearTimeout(loadingSafetyTimer);
        setDataLoading(false);
        handleFirestoreError(err, OperationType.LIST, 'tournaments');
      },
    );

    const qResults = query(collection(db, 'results'), orderBy('createdAt', 'desc'));
    const unsubR = onSnapshot(
      qResults,
      (snap) => {
        setResults(snap.docs.map((d) => ({ ...(d.data() as TournamentResult), id: d.id })));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'results'),
    );

    const getDismissedIds = (): Set<string> => {
      try {
        const raw = localStorage.getItem('deenex_dismissed_broadcasts');
        return new Set(raw ? (JSON.parse(raw) as string[]) : []);
      } catch {
        return new Set();
      }
    };

    const getAnnCreatedMs = (ts: unknown): number => {
      if (typeof ts === 'number' && Number.isFinite(ts)) return ts;
      if (ts && typeof ts === 'object') {
        const obj = ts as { toMillis?: () => number; seconds?: number };
        if (typeof obj.toMillis === 'function') {
          try {
            return obj.toMillis();
          } catch {
            return 0;
          }
        }
        if (typeof obj.seconds === 'number') return obj.seconds * 1000;
      }
      return 0;
    };

    const qAnn = query(collection(db, 'announcements'), orderBy('createdAt', 'desc'), limit(40));
    const unsubA = onSnapshot(
      qAnn,
      (snap) => {
        const list = snap.docs.map((d) => ({ ...(d.data() as Announcement), id: d.id }));
        setAnnouncements(list);

        const dismissed = getDismissedIds();
        if (!announcementsLoadedRef.current) {
          announcementsLoadedRef.current = true;
          for (const item of list) {
            seenAnnouncementIdsRef.current.add(item.id);
          }
          const latest = list[0];
          if (latest && !dismissed.has(latest.id)) {
            const ageMs = Date.now() - getAnnCreatedMs(latest.createdAt);
            if (ageMs >= 0 && ageMs <= 15 * 60 * 1000) {
              setActiveBroadcastAlert(latest);
            }
          }
          return;
        }

        for (const change of snap.docChanges()) {
          if (change.type !== 'added') continue;
          const ann = { ...(change.doc.data() as Announcement), id: change.doc.id };
          if (seenAnnouncementIdsRef.current.has(ann.id)) continue;
          seenAnnouncementIdsRef.current.add(ann.id);
          if (dismissed.has(ann.id)) continue;

          setActiveBroadcastAlert(ann);
          playNotificationVoice('DeeNex Esports', ann.message);
          showToast(ann.message, ann.priority === 'Urgent' ? 'error' : 'info');
          void dispatchBrowserNotification(
            'DeeNex Esports',
            ann.message,
            ann.tournamentId === 'global' ? undefined : ann.tournamentId,
          );
        }
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'announcements'),
    );

    return () => {
      window.clearTimeout(loadingSafetyTimer);
      unsubT();
      unsubR();
      unsubA();
    };
  }, [dispatchBrowserNotification, showToast]);

  // Authenticated player listeners
  useEffect(() => {
    if (!authReady || !user) return;

    const unsubProf = onSnapshot(
      doc(db, 'users', user.uid),
      (snap) => {
        setUserProfile(snap.exists() ? (snap.data() as UserProfile) : null);
      },
      (err) => handleFirestoreError(err, OperationType.GET, `users/${user.uid}`),
    );

    const unsubContact = onSnapshot(
      doc(db, 'users', user.uid, 'private', 'contact'),
      (snap) => {
        setUserContact(snap.exists() ? (snap.data() as UserPrivateContact) : null);
      },
      (err) => handleFirestoreError(err, OperationType.GET, `users/${user.uid}/private/contact`),
    );

    const unsubPref = onSnapshot(
      doc(db, 'users', user.uid, 'private', 'preferences'),
      (snap) => {
        setNotificationPref(snap.exists() ? (snap.data() as NotificationPreference) : null);
      },
      (err) => handleFirestoreError(err, OperationType.GET, `users/${user.uid}/private/preferences`),
    );

    const unsubReminders = onSnapshot(
      query(collection(db, 'users', user.uid, 'reminders'), orderBy('matchStartTimestamp', 'asc')),
      (snap) => {
        setMatchReminders(snap.docs.map((d) => ({ ...(d.data() as MatchReminder), id: d.id })));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${user.uid}/reminders`),
    );

    const qMyReg = query(collection(db, 'registrations'), where('userId', '==', user.uid));
    const unsubReg = onSnapshot(
      qMyReg,
      (snap) => {
        const list = snap.docs.map((d) => ({ ...(d.data() as Registration), id: d.id }));
        setMyRegistrations(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'registrations'),
    );

    const qMyTx = query(
      collection(db, 'users', user.uid, 'walletTransactions'),
      orderBy('createdAt', 'desc'),
      limit(50),
    );
    const unsubTx = onSnapshot(
      qMyTx,
      (snap) => {
        setWalletTransactions(snap.docs.map((d) => ({ ...(d.data() as WalletTransaction), id: d.id })));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${user.uid}/walletTransactions`),
    );

    return () => {
      unsubProf();
      unsubContact();
      unsubPref();
      unsubReminders();
      unsubReg();
      unsubTx();
    };
  }, [authReady, user]);

  // Scheduled 5-minute room reveal clock tick
  useEffect(() => {
    const hasScheduledRoom = tournaments.some(
      (t) =>
        t.status !== 'Completed' &&
        (t.roomVisible === undefined || t.roomVisible === true) &&
        typeof t.roomRevealAt === 'number' &&
        t.roomRevealAt > Date.now(),
    );
    if (!hasScheduledRoom) return;
    const timer = setInterval(() => {
      setRoomClockMs(Date.now());
    }, 3000);
    return () => clearInterval(timer);
  }, [tournaments]);

  // Real-time room credentials listener for approved active/upcoming registrations when visible
  useEffect(() => {
    if (!authReady || !user) {
      setRoomCredentialsByTournament({});
      return;
    }

    const approvedIds = Array.from(
      new Set(
        myRegistrations
          .filter((r) => {
            if (r.status !== 'Approved') return false;
            const t = tournaments.find((item) => item.id === r.tournamentId);
            if (!t || t.status === 'Completed') return false;
            const isVis = t.roomVisible === undefined || t.roomVisible === true;
            const revealPassed =
              !t.roomRevealAt || t.roomRevealAt === 0 || roomClockMs >= t.roomRevealAt + 1500;
            return isVis && revealPassed;
          })
          .map((r) => r.tournamentId),
      ),
    );

    // Clear credentials for any match that was hidden by admin
    setRoomCredentialsByTournament((prev) => {
      const next: Record<string, RoomCredential> = {};
      let changed = false;
      for (const tid of Object.keys(prev)) {
        if (approvedIds.includes(tid)) {
          next[tid] = prev[tid];
        } else {
          changed = true;
        }
      }
      return changed ? next : prev;
    });

    if (approvedIds.length === 0) {
      return;
    }

    const unsubs = approvedIds.map((tid) =>
      onSnapshot(
        doc(db, 'tournaments', tid, 'roomCredentials', 'secret'),
        (snap) => {
          setRoomCredentialsByTournament((prev) => {
            if (!snap.exists()) {
              if (!(tid in prev)) return prev;
              const next = { ...prev };
              delete next[tid];
              return next;
            }
            return { ...prev, [tid]: snap.data() as RoomCredential };
          });
        },
        () => {
          // Non-fatal if reveal timestamp or approval transitions concurrently
        },
      ),
    );

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, user, myRegistrations, tournaments, roomClockMs]);

  // Admin-only listeners
  useEffect(() => {
    if (!authReady || !user || !isAdmin) {
      setAdminUids([]);
      setAdminWalletLogs([]);
      return;
    }

    const unsubAllReg = onSnapshot(
      query(collection(db, 'registrations'), orderBy('createdAt', 'desc')),
      (snap) => {
        setAllRegistrations(snap.docs.map((d) => ({ ...(d.data() as Registration), id: d.id })));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'registrations'),
    );

    const unsubAllUsers = onSnapshot(
      query(collection(db, 'users'), orderBy('createdAt', 'desc')),
      (snap) => {
        setAllUsers(snap.docs.map((d) => ({ ...(d.data() as UserProfile), id: d.id })) as UserProfile[]);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'users'),
    );

    const unsubAdminWalletLogs = onSnapshot(
      query(collection(db, 'adminWalletLogs'), orderBy('createdAt', 'desc'), limit(100)),
      (snap) => {
        setAdminWalletLogs(snap.docs.map((d) => ({ ...(d.data() as AdminWalletLog), id: d.id })));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'adminWalletLogs'),
    );

    const unsubAdminsList = onSnapshot(
      collection(db, 'admins'),
      (snap) => {
        setAdminUids(snap.docs.map((d) => d.id));
      },
      () => {},
    );

    return () => {
      unsubAllReg();
      unsubAllUsers();
      unsubAdminWalletLogs();
      unsubAdminsList();
    };
  }, [authReady, user, isAdmin]);

  // 5-Minute Pre-Match Reminder Scheduler
  useEffect(() => {
    if (!authReady || !user || myRegistrations.length === 0 || tournaments.length === 0) return;

    const pushActive =
      pushPermission === 'granted' && (notificationPref ? notificationPref.pushEnabled : true);

    const checkAndDispatch = async () => {
      const now = Date.now();
      for (const reg of myRegistrations) {
        if (reg.status === 'Rejected') continue;
        const tournament = tournaments.find((t) => t.id === reg.tournamentId);
        if (!tournament || tournament.status === 'Completed') continue;

        const timeUntilStart = tournament.startTimestamp - now;
        const existingReminder = matchReminders.find((r) => r.tournamentId === tournament.id);

        // If outside the 5-min window (more than 5 min left), ensure a Scheduled reminder exists
        if (timeUntilStart > REMINDER_LEAD_MS) {
          if (!existingReminder && !triggeredRemindersRef.current.has(`sched:${tournament.id}`)) {
            triggeredRemindersRef.current.add(`sched:${tournament.id}`);
            const remRef = doc(db, 'users', user.uid, 'reminders', tournament.id);
            try {
              await setDoc(remRef, {
                id: tournament.id,
                userId: user.uid,
                tournamentId: tournament.id,
                tournamentTitle: clampStr(tournament.title, 100),
                matchStartTimestamp: tournament.startTimestamp,
                leadMinutes: 5,
                channel: pushActive ? 'push' : 'in_app',
                status: 'Scheduled',
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            } catch {
              triggeredRemindersRef.current.delete(`sched:${tournament.id}`);
            }
          }
          continue;
        }

        // Inside the 5-minute window before match start (0 < timeUntilStart <= 5 minutes)
        if (timeUntilStart > 0 && timeUntilStart <= REMINDER_LEAD_MS) {
          const alreadySent =
            existingReminder?.status === 'Sent' || existingReminder?.status === 'Dismissed';
          if (alreadySent || triggeredRemindersRef.current.has(`sent:${tournament.id}`)) {
            continue;
          }
          triggeredRemindersRef.current.add(`sent:${tournament.id}`);

          const remRef = doc(db, 'users', user.uid, 'reminders', tournament.id);
          const channel: 'push' | 'in_app' = pushActive ? 'push' : 'in_app';
          try {
            if (existingReminder) {
              await updateDoc(remRef, {
                matchStartTimestamp: tournament.startTimestamp,
                channel,
                status: 'Sent',
                updatedAt: serverTimestamp(),
              });
            } else {
              await setDoc(remRef, {
                id: tournament.id,
                userId: user.uid,
                tournamentId: tournament.id,
                tournamentTitle: clampStr(tournament.title, 100),
                matchStartTimestamp: tournament.startTimestamp,
                leadMinutes: 5,
                channel,
                status: 'Sent',
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            }

            const minsLeft = Math.max(1, Math.ceil(timeUntilStart / 60000));
            const body = `${tournament.title} (${tournament.mode} on ${tournament.mapName}) starts in ${minsLeft} min at ${tournament.matchTime}. Open Match Lobby for room details.`;
            if (pushActive) {
              await dispatchBrowserNotification('DeeNex Esports', body, tournament.id);
            }
            playNotificationVoice('DeeNex Esports', body);
            showToast(body, 'info');
          } catch (err) {
            triggeredRemindersRef.current.delete(`sent:${tournament.id}`);
            console.error('Failed dispatching 5-minute match reminder:', err);
          }
        }
      }
    };

    void checkAndDispatch();
    const timer = setInterval(() => {
      void checkAndDispatch();
    }, 5000);
    return () => clearInterval(timer);
  }, [
    authReady,
    user,
    myRegistrations,
    tournaments,
    matchReminders,
    pushPermission,
    notificationPref,
    dispatchBrowserNotification,
    showToast,
  ]);

  const activeMatchAlert = useMemo(() => {
    const now = Date.now();
    return (
      matchReminders.find((r) => {
        if (r.status !== 'Sent') return false;
        const t = tournaments.find((item) => item.id === r.tournamentId);
        if (!t || t.status === 'Completed') return false;
        // Keep visible up to 10 minutes past scheduled start or until dismissed
        return t.startTimestamp + 10 * 60 * 1000 > now;
      }) || null
    );
  }, [matchReminders, tournaments]);

  const enablePushReminders = useCallback(async (): Promise<boolean> => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      showToast('Browser notifications are not supported on this device.', 'error');
      return false;
    }
    let perm = Notification.permission;
    if (perm === 'default') {
      perm = await Notification.requestPermission();
    }
    setPushPermission(perm);

    if (perm !== 'granted') {
      showToast('Notification permission was blocked by browser settings.', 'error');
      return false;
    }

    if (user) {
      const prefRef = doc(db, 'users', user.uid, 'private', 'preferences');
      try {
        await setDoc(prefRef, {
          userId: user.uid,
          pushEnabled: true,
          leadMinutes: 5,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}/private/preferences`);
      }
    }
    showToast('5-minute push reminders enabled.', 'success');
    return true;
  }, [user, showToast]);

  const disablePushReminders = useCallback(async () => {
    if (!user) return;
    try {
      await setDoc(doc(db, 'users', user.uid, 'private', 'preferences'), {
        userId: user.uid,
        pushEnabled: false,
        leadMinutes: 5,
        updatedAt: serverTimestamp(),
      });
      showToast('Push notifications paused (in-app 5-min alerts remain active).', 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}/private/preferences`);
    }
  }, [user, showToast]);

  const sendTestPushReminder = useCallback(async () => {
    const ok = pushPermission === 'granted' ? true : await enablePushReminders();
    if (!ok) return;
    await dispatchBrowserNotification(
      'DeeNex Esports',
      'Push reminders are active! You will be alerted 5 minutes before registered matches start.',
    );
    playNotificationVoice('DeeNex Esports', 'Push reminders are active.');
    showToast('Test push notification sent.', 'success');
  }, [pushPermission, enablePushReminders, dispatchBrowserNotification, showToast]);

  const dismissMatchReminder = useCallback(
    async (reminderId: string) => {
      if (!user) return;
      try {
        await updateDoc(doc(db, 'users', user.uid, 'reminders', reminderId), {
          status: 'Dismissed',
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}/reminders/${reminderId}`);
      }
    },
    [user],
  );

  const seedStarterData = useCallback(async () => {
    if (!user || !isAdmin) return;
    const now = Date.now();
    const hour = 3600 * 1000;
    const batch = writeBatch(db);

    const starterTournaments: Array<Omit<Tournament, 'createdAt' | 'updatedAt'>> = [
      {
        id: 'dnx_squad_championship',
        title: 'DEENEX Bermuda Pro League',
        mode: 'SQUAD',
        mapName: 'Bermuda Remastered',
        bannerUrl: ASSETS.heroFeatured,
        matchDate: 'Tonight',
        matchTime: '21:00 IST',
        startTimestamp: now + 2 * hour,
        entryFee: 50,
        prizePool: 15000,
        perKill: 25,
        totalSlots: 48,
        registeredCount: 34,
        status: 'Live',
        featured: true,
        instructions:
          'Join the custom room 10 minutes before match start. Squad captains must ensure all registered UIDs match the lobby slots. Emulators and third-party scripts are strictly prohibited.',
        rules:
          '1. Strictly mobile devices only; emulator players face instant disqualification.\n2. Teaming with rival squads results in permanent account ban.\n3. Booyah awards 12 placement points; each elimination grants 1 point.\n4. Screenshot your final standings in case of tie-breaker review.',
        createdBy: user.uid,
      },
      {
        id: 'dnx_purgatory_duo',
        title: 'Purgatory Nightfall Duo Cup',
        mode: 'DUO',
        mapName: 'Purgatory',
        bannerUrl: ASSETS.bannerDuo,
        matchDate: 'Tomorrow',
        matchTime: '19:30 IST',
        startTimestamp: now + 20 * hour,
        entryFee: 30,
        prizePool: 6000,
        perKill: 15,
        totalSlots: 24,
        registeredCount: 15,
        status: 'Upcoming',
        featured: false,
        instructions:
          'Custom Room ID and Password unlock automatically in Match Lobby once an admin approves your Duo registration.',
        rules:
          '1. Both Duo teammates must use the exact Free Fire UIDs submitted during registration.\n2. Character skills are enabled; gun attributes are set to balanced tournament preset.\n3. Late entries after room lock will not be refunded.',
        createdBy: user.uid,
      },
      {
        id: 'dnx_kalahari_solo',
        title: 'Kalahari Lone Wolf Showdown',
        mode: 'SOLO',
        mapName: 'Kalahari',
        bannerUrl: ASSETS.bannerSolo,
        matchDate: 'Nov 28, 2026',
        matchTime: '20:00 IST',
        startTimestamp: now + 48 * hour,
        entryFee: 0,
        prizePool: 3500,
        perKill: 10,
        totalSlots: 48,
        registeredCount: 28,
        status: 'Upcoming',
        featured: false,
        instructions:
          'Free-entry community qualifier. Top 3 Solo finishers earn Virtual Coin rewards and leaderboard points.',
        rules:
          '1. Solo queue only — cross-teaming results in zero points and immediate kick.\n2. Minimum account level 30 required to maintain competitive integrity.',
        createdBy: user.uid,
      },
      {
        id: 'dnx_bermuda_clash_s4',
        title: 'DEENEX Apex Squad Series S4',
        mode: 'SQUAD',
        mapName: 'Bermuda',
        bannerUrl: ASSETS.bannerSquad,
        matchDate: 'Nov 22, 2026',
        matchTime: '21:00 IST',
        startTimestamp: now - 72 * hour,
        entryFee: 100,
        prizePool: 25000,
        perKill: 30,
        totalSlots: 48,
        registeredCount: 48,
        status: 'Completed',
        featured: false,
        instructions: 'Season 4 Championship Finale — Completed.',
        rules: 'Standard DEENEX competitive squad ruleset.',
        createdBy: user.uid,
      },
    ];

    for (const t of starterTournaments) {
      const tRef = doc(db, 'tournaments', t.id);
      const tSnap = await getDoc(tRef);
      if (!tSnap.exists()) {
        batch.set(tRef, {
          ...t,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }

    const credRef = doc(db, 'tournaments', 'dnx_squad_championship', 'roomCredentials', 'secret');
    const credSnap = await getDoc(credRef);
    if (!credSnap.exists()) {
      batch.set(credRef, {
        tournamentId: 'dnx_squad_championship',
        roomId: '88429104',
        roomPassword: 'DNX99',
        updatedBy: user.uid,
        updatedAt: serverTimestamp(),
      });
    }

    const ann1Ref = doc(db, 'announcements', 'ann_s5_launch');
    if (!(await getDoc(ann1Ref)).exists()) {
      batch.set(ann1Ref, {
        id: 'ann_s5_launch',
        title: 'Season 5 Custom Rooms Open Early',
        message:
          'Approved captains can view Room IDs & Passwords 15 minutes before start time inside the Match Lobby tab. Verify your squad UIDs before entering.',
        tournamentId: 'dnx_squad_championship',
        tournamentTitle: 'DEENEX Bermuda Pro League',
        priority: 'Urgent',
        createdBy: user.uid,
        createdAt: serverTimestamp(),
      });
    }

    const ann2Ref = doc(db, 'announcements', 'ann_fairplay');
    if (!(await getDoc(ann2Ref)).exists()) {
      batch.set(ann2Ref, {
        id: 'ann_fairplay',
        title: 'Zero-Tolerance Fair Play Check',
        message:
          'All prize payouts are verified against official match replay logs within 24 hours of match completion.',
        tournamentId: 'global',
        tournamentTitle: 'All Tournaments',
        priority: 'Normal',
        createdBy: user.uid,
        createdAt: serverTimestamp(),
      });
    }

    try {
      await batch.commit();
      showToast('Starter tournaments, results, and announcements initialized.', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'tournaments');
    }
  }, [user, isAdmin, showToast]);

  // One-time pre-reset cleanup & removal of legacy fake/pending seeded result
  const cleanedPreResetRef = useRef(false);
  const cleanedFakeResultRef = useRef(false);

  useEffect(() => {
    if (!authReady || dataLoading || !user || !isAdmin || cleanedPreResetRef.current) return;
    if (tournaments.length === 0) {
      cleanedPreResetRef.current = true;
      return;
    }

    const PRE_RESET_CUTOFF_MS = 1795774320000;
    const extractCreatedMs = (ts: unknown): number | null => {
      if (typeof ts === 'number' && Number.isFinite(ts)) return ts;
      if (ts && typeof ts === 'object') {
        const obj = ts as { toMillis?: () => number; seconds?: number };
        if (typeof obj.toMillis === 'function') {
          try {
            return obj.toMillis();
          } catch {
            return null;
          }
        }
        if (typeof obj.seconds === 'number') return obj.seconds * 1000;
      }
      return null;
    };

    const toDelete = tournaments.filter((t) => {
      const createdMs = extractCreatedMs(t.createdAt);
      return createdMs !== null && createdMs < PRE_RESET_CUTOFF_MS;
    });

    cleanedPreResetRef.current = true;
    if (toDelete.length === 0) return;

    const batch = writeBatch(db);
    for (const t of toDelete) {
      batch.delete(doc(db, 'tournaments', t.id));
    }
    void batch.commit().then(() => {
      showToast(
        `Removed ${toDelete.length} previous tournament${toDelete.length > 1 ? 's' : ''}. You can add your own tournaments now.`,
        'info',
      );
    }).catch(() => {
      cleanedPreResetRef.current = false;
    });
  }, [authReady, dataLoading, user, isAdmin, tournaments, showToast]);

  // Remove any legacy fake placeholder result (no linked userId + pending payout)
  useEffect(() => {
    if (!authReady || !user || !isAdmin || cleanedFakeResultRef.current || results.length === 0) return;
    const fakeResults = results.filter(
      (r) =>
        !r.firstPlace?.userId &&
        !r.secondPlace?.userId &&
        !r.thirdPlace?.userId &&
        (r.firstPlace?.payoutStatus === 'Pending' ||
          r.secondPlace?.payoutStatus === 'Pending' ||
          r.thirdPlace?.payoutStatus === 'Pending' ||
          r.id === 'res_dnx_bermuda_clash_s4'),
    );
    cleanedFakeResultRef.current = true;
    if (fakeResults.length === 0) return;

    const batch = writeBatch(db);
    for (const fake of fakeResults) {
      batch.delete(doc(db, 'results', fake.id));
    }
    void batch.commit().catch(() => {
      cleanedFakeResultRef.current = false;
    });
  }, [authReady, user, isAdmin, results]);

  // Automatically remove legacy Rejected registrations and auto-approve any legacy Pending registrations
  useEffect(() => {
    if (!authReady || !user || !isAdmin || allRegistrations.length === 0) return;
    const rejected = allRegistrations.filter((r) => r.status === 'Rejected');
    const pending = allRegistrations.filter((r) => r.status === 'Pending');
    if (rejected.length === 0 && pending.length === 0) return;

    const batch = writeBatch(db);
    for (const reg of rejected) {
      const docId = reg.id || `${reg.tournamentId}_${reg.userId}`;
      batch.delete(doc(db, 'registrations', docId));
    }
    for (const reg of pending) {
      const docId = reg.id || `${reg.tournamentId}_${reg.userId}`;
      batch.update(doc(db, 'registrations', docId), {
        status: 'Approved',
        updatedAt: serverTimestamp(),
      });
    }
    void batch.commit().catch(() => {
      // Ignore transient batch cleanup error
    });
  }, [authReady, user, isAdmin, allRegistrations]);

  // Automatically grant Admin Panel access to Deeplayz_MC when primary admin / existing admin is online
  const grantedAdminDeeplayzRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!authReady || !user || !isAdmin || allUsers.length === 0) return;

    const matchesDeeplayzMc = (u: UserProfile) => {
      const norm = (val: string | undefined) => (val || '').trim().toLowerCase().replace(/\s+/g, '_');
      return norm(u.ign) === 'deeplayz_mc' || norm(u.displayName) === 'deeplayz_mc';
    };

    const target = allUsers.find(matchesDeeplayzMc);
    if (!target || adminUids.includes(target.uid) || grantedAdminDeeplayzRef.current.has(target.uid)) {
      return;
    }
    grantedAdminDeeplayzRef.current.add(target.uid);

    void (async () => {
      try {
        const adminRef = doc(db, 'admins', target.uid);
        const existingSnap = await getDoc(adminRef);
        if (existingSnap.exists()) return;

        let targetEmail = 'deeplayz_mc@admin.deenex';
        try {
          const contactSnap = await getDoc(doc(db, 'users', target.uid, 'private', 'contact'));
          const maybeEmail = contactSnap.exists() ? (contactSnap.data()?.email as string | undefined) : undefined;
          if (maybeEmail && maybeEmail.trim().length >= 3) {
            targetEmail = clampStr(maybeEmail, 160);
          }
        } catch {
          // Use fallback email string cleanly
        }

        await setDoc(adminRef, {
          uid: target.uid,
          email: targetEmail,
          grantedBy: user.uid,
          createdAt: serverTimestamp(),
        });
        showToast('Admin panel access enabled for Deeplayz_MC.', 'success');
      } catch {
        grantedAdminDeeplayzRef.current.delete(target.uid);
      }
    })();
  }, [authReady, user, isAdmin, allUsers, adminUids, showToast]);

  const signInWithGoogle = useCallback(async () => {
    setAuthBusy(true);
    try {
      await signInWithPopup(auth, googleProvider);
      showToast('Signed in to DEENEX ESPORTS.', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in failed.';
      if (!msg.includes('popup-closed-by-user')) {
        showToast(msg, 'error');
      }
    } finally {
      setAuthBusy(false);
    }
  }, [showToast]);

  const logout = useCallback(async () => {
    await signOut(auth);
    showToast('Signed out cleanly.', 'info');
  }, [showToast]);

  const walletBalance = useMemo(
    () => (typeof userProfile?.walletBalance === 'number' ? userProfile.walletBalance : 0),
    [userProfile],
  );

  const adminUpdatePlayerCoins = useCallback(
    async (
      targetUid: string,
      action: AdminWalletAction,
      amount: number,
      note: string,
    ) => {
      if (!user || !isAdmin) throw new Error('Admin authorization required.');
      const cleanAmount = Math.trunc(Number(amount));
      if (!Number.isFinite(cleanAmount) || cleanAmount !== Number(amount) || cleanAmount < 1 || cleanAmount > 1000000) {
        throw new Error('Enter a whole coin amount between 1 and 1,000,000 Coins.');
      }
      const cleanNote =
        clampStr(note, 160) ||
        (action === 'AdminCredit' ? 'Admin Coin Credit' : 'Admin Balance Correction');

      const targetUserRef = doc(db, 'users', targetUid);
      const txId = `adm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const adminName =
        clampStr(userProfile?.ign || userProfile?.displayName || user.displayName || 'Admin', 80) || 'Admin';

      try {
        await runTransaction(db, async (tx) => {
          const snap = await tx.get(targetUserRef);
          if (!snap.exists()) throw new Error('Player account not found.');
          const uData = snap.data() as UserProfile;
          const currentBal = typeof uData.walletBalance === 'number' ? uData.walletBalance : 0;

          if (action === 'AdminCorrection' && currentBal < cleanAmount) {
            throw new Error(
              `Cannot deduct ${cleanAmount.toLocaleString()} Coins. Player currently has ${currentBal.toLocaleString()} Coins (negative balances are blocked).`,
            );
          }

          const nextBal =
            action === 'AdminCredit' ? currentBal + cleanAmount : currentBal - cleanAmount;

          tx.update(targetUserRef, {
            walletBalance: nextBal,
            updatedAt: serverTimestamp(),
          });

          tx.set(doc(db, 'users', targetUid, 'walletTransactions', txId), {
            id: txId,
            userId: targetUid,
            type: action,
            amount: cleanAmount,
            balanceAfter: nextBal,
            title: clampStr(cleanNote, 120),
            referenceId: txId,
            createdAt: serverTimestamp(),
          });

          tx.set(doc(db, 'adminWalletLogs', txId), {
            id: txId,
            targetUserId: targetUid,
            targetUserName: clampStr(uData.ign || uData.displayName || 'Player', 80) || 'Player',
            targetFfUid: (uData.ffUid || '').trim(),
            adminUid: user.uid,
            adminName,
            action,
            amount: cleanAmount,
            balanceBefore: currentBal,
            balanceAfter: nextBal,
            note: cleanNote,
            createdAt: serverTimestamp(),
          });
        });

        showToast(
          action === 'AdminCredit'
            ? `Credited +${cleanAmount.toLocaleString()} Coins to player wallet.`
            : `Corrected wallet balance by -${cleanAmount.toLocaleString()} Coins.`,
          'success',
        );
      } catch (err) {
        if (err instanceof Error && !err.message.includes('Missing or insufficient permissions')) {
          throw err;
        }
        handleFirestoreError(err, OperationType.WRITE, `users/${targetUid}`);
      }
    },
    [user, userProfile, isAdmin, showToast],
  );

  const deletePlayerAccount = useCallback(
    async (targetUid: string) => {
      if (!user || !isAdmin) throw new Error('Admin authorization required.');
      if (targetUid === user.uid) {
        throw new Error('You cannot remove your own active admin account.');
      }
      try {
        await deleteDoc(doc(db, 'users', targetUid));
        if (adminUids.includes(targetUid)) {
          await deleteDoc(doc(db, 'admins', targetUid)).catch(() => undefined);
        }
        showToast('Player record removed.', 'info');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `users/${targetUid}`);
      }
    },
    [user, isAdmin, adminUids, showToast],
  );

  const registerForTournament = useCallback(
    async (payload: RegisterPayload): Promise<Registration> => {
      if (!user) throw new Error('Please sign in first.');
      if (userProfile?.isBanned) {
        throw new Error('Your account is currently suspended from tournament entry.');
      }

      const { tournament, playerName, ffUid, ign, mobileNumber, teamName, teammateUids } = payload;
      const regDocId = `${tournament.id}_${user.uid}`;
      const regRef = doc(db, 'registrations', regDocId);
      const tourneyRef = doc(db, 'tournaments', tournament.id);
      const userRef = doc(db, 'users', user.uid);
      const reminderRef = doc(db, 'users', user.uid, 'reminders', tournament.id);

      const cleanCode = `DNX-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
      const cleanTeammates =
        tournament.mode === 'SOLO'
          ? []
          : teammateUids.map((u) => u.trim()).filter(Boolean).slice(0, 3);
      const pushActive =
        pushPermission === 'granted' && (notificationPref ? notificationPref.pushEnabled : true);

      const entryTxId = `entry_${tournament.id}_${user.uid}`;
      const entryTxRef = doc(db, 'users', user.uid, 'walletTransactions', entryTxId);

      try {
        const createdReg = await runTransaction(db, async (tx) => {
          const [existingRegSnap, existingEntryTxSnap, freshTourneySnap, freshUserSnap] = await Promise.all([
            tx.get(regRef),
            tx.get(entryTxRef),
            tx.get(tourneyRef),
            tx.get(userRef),
          ]);

          if (existingRegSnap.exists()) {
            throw new Error('You have already registered for this tournament.');
          }
          if (existingEntryTxSnap.exists()) {
            throw new Error('Duplicate coin deduction blocked for this tournament.');
          }
          if (!freshTourneySnap.exists()) {
            throw new Error('This tournament is no longer available.');
          }
          if (!freshUserSnap.exists()) {
            throw new Error('Player profile not initialized yet. Please retry.');
          }

          const freshTourney = freshTourneySnap.data() as Tournament;
          const freshUser = freshUserSnap.data() as UserProfile;

          if (freshUser.isBanned) {
            throw new Error('Your account is currently suspended from tournament entry.');
          }
          if (freshTourney.status === 'Completed') {
            throw new Error('This tournament has already ended.');
          }
          if (freshTourney.registeredCount >= freshTourney.totalSlots) {
            throw new Error('All tournament slots are full.');
          }

          const currentBalance = typeof freshUser.walletBalance === 'number' ? freshUser.walletBalance : 0;
          const entryFee = Number(freshTourney.entryFee) || 0;
          if (entryFee > 0 && currentBalance < entryFee) {
            throw new Error(
              `Insufficient Virtual Coins. You need ${entryFee.toLocaleString()} Coins in your wallet (available: ${currentBalance.toLocaleString()} Coins).`,
            );
          }

          const nextBalance = currentBalance - entryFee;
          const regData = {
            registrationCode: cleanCode,
            tournamentId: freshTourney.id,
            tournamentTitle: clampStr(freshTourney.title, 100),
            userId: user.uid,
            playerName: clampStr(playerName || ign, 60),
            ffUid: ffUid.trim(),
            ign: clampStr(ign, 40),
            mobileNumber: clampStr(mobileNumber || '', 20),
            mode: freshTourney.mode,
            teamName: freshTourney.mode === 'SOLO' ? '' : clampStr(teamName, 50),
            teammateUids: cleanTeammates,
            entryFeePaid: entryFee,
            status: 'Approved' as RegistrationStatus,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };

          tx.set(regRef, regData);
          tx.update(tourneyRef, {
            registeredCount: freshTourney.registeredCount + 1,
            updatedAt: serverTimestamp(),
          });
          tx.update(userRef, {
            totalJoined: (freshUser.totalJoined || 0) + 1,
            walletBalance: nextBalance,
            updatedAt: serverTimestamp(),
          });
          tx.set(reminderRef, {
            id: freshTourney.id,
            userId: user.uid,
            tournamentId: freshTourney.id,
            tournamentTitle: clampStr(freshTourney.title, 100),
            matchStartTimestamp: freshTourney.startTimestamp,
            leadMinutes: 5,
            channel: pushActive ? 'push' : 'in_app',
            status: 'Scheduled',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          if (entryFee > 0) {
            tx.set(entryTxRef, {
              id: entryTxId,
              userId: user.uid,
              type: 'EntryFee',
              amount: entryFee,
              balanceAfter: nextBalance,
              title: clampStr(`Match Entry: ${freshTourney.title}`, 120),
              referenceId: freshTourney.id,
              createdAt: serverTimestamp(),
            });
          }

          return { ...regData, id: regDocId };
        });

        try {
          await updateDoc(userRef, {
            ign: clampStr(ign, 40),
            ffUid: ffUid.trim(),
            updatedAt: serverTimestamp(),
          });
        } catch {
          // Non-fatal if profile sync fails
        }
        try {
          localStorage.setItem(
            `deenex_saved_ff_entry_${user.uid}`,
            JSON.stringify({
              ign: clampStr(ign, 40),
              ffUid: ffUid.trim(),
              teamName: tournament.mode === 'SOLO' ? '' : clampStr(teamName, 50),
              teammateUids: cleanTeammates,
            }),
          );
        } catch {
          // Ignore storage errors
        }

        playJoinCelebrationSound();
        return createdReg;
      } catch (err) {
        if (
          err instanceof Error &&
          (err.message.includes('already registered') ||
            err.message.includes('Duplicate coin deduction') ||
            err.message.includes('Insufficient Virtual Coins') ||
            err.message.includes('slots are full') ||
            err.message.includes('already ended') ||
            err.message.includes('suspended'))
        ) {
          throw err;
        }
        handleFirestoreError(err, OperationType.WRITE, `registrations/${regDocId}`);
      }
    },
    [user, userProfile, pushPermission, notificationPref],
  );

  const updateUserProfile = useCallback(
    async (updates: {
      displayName: string;
      ign: string;
      ffUid: string;
      photoURL: string;
      phone: string;
    }) => {
      if (!user) throw new Error('Not signed in.');
      const batch = writeBatch(db);
      batch.update(doc(db, 'users', user.uid), {
        displayName: clampStr(updates.displayName, 80) || 'Arena Player',
        ign: clampStr(updates.ign, 40),
        ffUid: updates.ffUid.trim(),
        photoURL: clampStr(updates.photoURL, 500) || ASSETS.defaultAvatar,
        updatedAt: serverTimestamp(),
      });
      batch.set(
        doc(db, 'users', user.uid, 'private', 'contact'),
        {
          userId: user.uid,
          email: clampStr(user.email || '', 160),
          phone: clampStr(updates.phone, 24),
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
      try {
        await batch.commit();
        showToast('Profile updated.', 'success');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
      }
    },
    [user, showToast],
  );

  const fetchRoomCredentials = useCallback(
    async (tournamentId: string): Promise<RoomCredential | null> => {
      const path = `tournaments/${tournamentId}/roomCredentials/secret`;
      try {
        const snap = await getDoc(doc(db, 'tournaments', tournamentId, 'roomCredentials', 'secret'));
        if (!snap.exists()) return null;
        return snap.data() as RoomCredential;
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, path);
      }
    },
    [],
  );

  const saveTournament = useCallback(
    async (
      data: Omit<Tournament, 'createdBy' | 'createdAt' | 'updatedAt'>,
      isNew: boolean,
    ) => {
      if (!user || !isAdmin) throw new Error('Admin authorization required.');
      const ref = doc(db, 'tournaments', data.id);
      const safePerKill = Math.max(0, Math.trunc(Number(data.perKill) || 0));
      try {
        if (isNew) {
          await setDoc(ref, {
            ...data,
            perKill: safePerKill,
            title: clampStr(data.title, 100),
            mapName: clampStr(data.mapName, 40),
            bannerUrl: clampStr(data.bannerUrl, 500),
            matchDate: clampStr(data.matchDate, 20),
            matchTime: clampStr(data.matchTime, 20),
            instructions: clampStr(data.instructions, 1200),
            rules: clampStr(data.rules, 1500),
            createdBy: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          showToast('Tournament created.', 'success');
        } else {
          await updateDoc(ref, {
            title: clampStr(data.title, 100),
            mode: data.mode,
            mapName: clampStr(data.mapName, 40),
            bannerUrl: clampStr(data.bannerUrl, 500),
            matchDate: clampStr(data.matchDate, 20),
            matchTime: clampStr(data.matchTime, 20),
            startTimestamp: data.startTimestamp,
            entryFee: data.entryFee,
            prizePool: data.prizePool,
            perKill: safePerKill,
            totalSlots: data.totalSlots,
            registeredCount: Math.min(data.registeredCount, data.totalSlots),
            status: data.status,
            featured: data.featured,
            instructions: clampStr(data.instructions, 1200),
            rules: clampStr(data.rules, 1500),
            updatedAt: serverTimestamp(),
          });
          showToast('Tournament updated.', 'success');
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `tournaments/${data.id}`);
      }
    },
    [user, isAdmin, showToast],
  );

  const deleteTournament = useCallback(
    async (tournamentId: string) => {
      if (!isAdmin) throw new Error('Admin authorization required.');
      try {
        await deleteDoc(doc(db, 'tournaments', tournamentId));
        showToast('Tournament deleted.', 'info');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `tournaments/${tournamentId}`);
      }
    },
    [isAdmin, showToast],
  );

  const deleteAllRunningTournaments = useCallback(async (): Promise<number> => {
    if (!isAdmin) throw new Error('Admin authorization required.');
    const activeList = tournaments.filter((t) => t.status === 'Live' || t.status === 'Upcoming');
    if (activeList.length === 0) {
      showToast('No running or upcoming tournaments to remove.', 'info');
      return 0;
    }
    try {
      const batch = writeBatch(db);
      for (const t of activeList) {
        batch.delete(doc(db, 'tournaments', t.id));
      }
      await batch.commit();
      showToast(`Removed ${activeList.length} running tournament${activeList.length > 1 ? 's' : ''}.`, 'success');
      return activeList.length;
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, 'tournaments');
    }
  }, [isAdmin, tournaments, showToast]);

  const setTournamentStatus = useCallback(
    async (tournamentId: string, status: TournamentStatus) => {
      if (!isAdmin) throw new Error('Admin authorization required.');
      try {
        await updateDoc(doc(db, 'tournaments', tournamentId), {
          status,
          updatedAt: serverTimestamp(),
        });
        showToast(`Tournament marked as ${status}.`, 'success');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `tournaments/${tournamentId}`);
      }
    },
    [isAdmin, showToast],
  );

  const saveRoomCredentials = useCallback(
    async (
      tournamentId: string,
      roomId: string,
      roomPassword: string,
      options?: { isVisible: boolean; revealAt: number },
    ) => {
      if (!user || !isAdmin) throw new Error('Admin authorization required.');
      const path = `tournaments/${tournamentId}/roomCredentials/secret`;
      const isVisible = options ? options.isVisible : true;
      const revealAt = options ? Math.max(0, Math.trunc(options.revealAt || 0)) : 0;

      try {
        const batch = writeBatch(db);
        batch.set(doc(db, 'tournaments', tournamentId, 'roomCredentials', 'secret'), {
          tournamentId,
          roomId: clampStr(roomId, 40),
          roomPassword: clampStr(roomPassword, 40),
          isVisible,
          revealAt,
          updatedBy: user.uid,
          updatedAt: serverTimestamp(),
        });
        batch.update(doc(db, 'tournaments', tournamentId), {
          roomVisible: isVisible,
          roomRevealAt: revealAt,
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
        showToast(
          !isVisible
            ? 'Room ID & password saved privately (hidden from players until you reveal).'
            : revealAt > Date.now()
              ? 'Room ID & password saved — auto-unlocks 5 mins before match start.'
              : 'Room ID & password published and visible to approved players.',
          'success',
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, path);
      }
    },
    [user, isAdmin, showToast],
  );

  const toggleRoomVisibility = useCallback(
    async (tournamentId: string, isVisible: boolean, revealAt = 0) => {
      if (!user || !isAdmin) throw new Error('Admin authorization required.');
      const safeReveal = Math.max(0, Math.trunc(revealAt || 0));
      const secretRef = doc(db, 'tournaments', tournamentId, 'roomCredentials', 'secret');
      try {
        const snap = await getDoc(secretRef);
        const batch = writeBatch(db);
        if (snap.exists()) {
          batch.update(secretRef, {
            isVisible,
            revealAt: safeReveal,
            updatedBy: user.uid,
            updatedAt: serverTimestamp(),
          });
        }
        batch.update(doc(db, 'tournaments', tournamentId), {
          roomVisible: isVisible,
          roomRevealAt: safeReveal,
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
        showToast(
          isVisible
            ? safeReveal > Date.now()
              ? 'Room scheduled to reveal 5 minutes before match.'
              : 'Room ID & password are now visible to approved users.'
            : 'Room ID & password hidden from users.',
          'success',
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `tournaments/${tournamentId}`);
      }
    },
    [user, isAdmin, showToast],
  );

  const updateRegistrationStatus = useCallback(
    async (registrationDocId: string, status: RegistrationStatus) => {
      if (!isAdmin) throw new Error('Admin authorization required.');
      const regRef = doc(db, 'registrations', registrationDocId);
      try {
        let refundedAmount = 0;
        let deletedOnReject = false;

        await runTransaction(db, async (tx) => {
          const regSnap = await tx.get(regRef);
          if (!regSnap.exists()) throw new Error('Registration not found.');
          const reg = regSnap.data() as Registration;
          const feePaid = typeof reg.entryFeePaid === 'number' ? reg.entryFeePaid : 0;

          if (status === 'Rejected') {
            const tourneyRef = doc(db, 'tournaments', reg.tournamentId);
            const playerRef = doc(db, 'users', reg.userId);
            const reminderRef = doc(db, 'users', reg.userId, 'reminders', reg.tournamentId);
            const [tourneySnap, playerSnap, reminderSnap] = await Promise.all([
              tx.get(tourneyRef),
              tx.get(playerRef),
              tx.get(reminderRef),
            ]);

            const tourneyStatus = tourneySnap.exists()
              ? (tourneySnap.data() as Tournament).status
              : 'Upcoming';

            if (playerSnap.exists()) {
              const pData = playerSnap.data() as UserProfile;
              const currentJoined = typeof pData.totalJoined === 'number' ? pData.totalJoined : 0;
              const nextJoined = reg.status !== 'Rejected' ? Math.max(0, currentJoined - 1) : currentJoined;

              if (reg.status !== 'Rejected' && feePaid > 0 && tourneyStatus !== 'Completed') {
                const currentBal = typeof pData.walletBalance === 'number' ? pData.walletBalance : 0;
                const nextBal = currentBal + feePaid;
                tx.update(playerRef, {
                  walletBalance: nextBal,
                  totalJoined: nextJoined,
                  updatedAt: serverTimestamp(),
                });
                const txId = `refund_${reg.tournamentId}_${reg.userId}_${Date.now()}`;
                tx.set(doc(db, 'users', reg.userId, 'walletTransactions', txId), {
                  id: txId,
                  userId: reg.userId,
                  type: 'Refund',
                  amount: feePaid,
                  balanceAfter: nextBal,
                  title: clampStr(`Entry Refund: ${reg.tournamentTitle}`, 120),
                  referenceId: reg.tournamentId,
                  createdAt: serverTimestamp(),
                });
                refundedAmount = feePaid;
              } else if (nextJoined !== currentJoined) {
                tx.update(playerRef, {
                  totalJoined: nextJoined,
                  updatedAt: serverTimestamp(),
                });
              }
            }

            if (tourneySnap.exists() && reg.status !== 'Rejected') {
              const tData = tourneySnap.data() as Tournament;
              const nextCount = Math.max(0, (tData.registeredCount || 0) - 1);
              tx.update(tourneyRef, {
                registeredCount: nextCount,
                updatedAt: serverTimestamp(),
              });
            }

            if (reminderSnap.exists()) {
              tx.delete(reminderRef);
            }
            tx.delete(regRef);
            deletedOnReject = true;
            return;
          }

          tx.update(regRef, {
            status,
            updatedAt: serverTimestamp(),
          });
        });

        showToast(
          deletedOnReject
            ? refundedAmount > 0
              ? `Player removed and ${refundedAmount.toLocaleString()} Coins refunded to wallet.`
              : 'Player removed from tournament.'
            : `Registration ${status.toLowerCase()}.`,
          'success',
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `registrations/${registrationDocId}`);
      }
    },
    [isAdmin, showToast],
  );

  const sendAnnouncement = useCallback(
    async (payload: {
      title: string;
      message: string;
      tournamentId: string;
      tournamentTitle: string;
      priority: 'Normal' | 'Urgent';
    }) => {
      if (!user || !isAdmin) throw new Error('Admin authorization required.');
      const id = `ann_${Date.now()}`;
      try {
        await setDoc(doc(db, 'announcements', id), {
          id,
          title: clampStr(payload.title, 100),
          message: clampStr(payload.message, 800),
          tournamentId: clampStr(payload.tournamentId, 128),
          tournamentTitle: clampStr(payload.tournamentTitle, 100),
          priority: payload.priority,
          createdBy: user.uid,
          createdAt: serverTimestamp(),
        });
        showToast('Custom notification broadcasted to all users.', 'success');
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `announcements/${id}`);
      }
    },
    [user, isAdmin, showToast],
  );

  const deleteAnnouncement = useCallback(
    async (announcementId: string) => {
      if (!isAdmin) throw new Error('Admin authorization required.');
      try {
        await deleteDoc(doc(db, 'announcements', announcementId));
        showToast('Announcement removed.', 'info');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `announcements/${announcementId}`);
      }
    },
    [isAdmin, showToast],
  );

  const declareTournamentResult = useCallback(
    async (payload: {
      tournament: Tournament;
      firstPlace: WinnerPlacement;
      secondPlace: WinnerPlacement;
      thirdPlace: WinnerPlacement;
      killRewards?: KillRewardEntry[];
    }) => {
      if (!user || !isAdmin) throw new Error('Admin authorization required.');
      const resultId = `res_${payload.tournament.id}`;
      const resRef = doc(db, 'results', resultId);
      const tourneyRef = doc(db, 'tournaments', payload.tournament.id);

      const sanitizePlacement = (p: WinnerPlacement): WinnerPlacement => ({
        ign: clampStr(p.ign, 40),
        ffUid: p.ffUid.trim(),
        teamName: clampStr(p.teamName, 50),
        prizeAmount: Math.max(0, Number(p.prizeAmount) || 0),
        kills: Math.max(0, Math.trunc(Number(p.kills) || 0)),
        perKillEarnings: Math.max(0, Number(p.perKillEarnings) || 0),
        payoutStatus: p.payoutStatus === 'Paid' ? 'Paid' : 'Pending',
        userId: p.userId.trim(),
      });

      const p1 = sanitizePlacement(payload.firstPlace);
      const p2 = sanitizePlacement(payload.secondPlace);
      const p3 = sanitizePlacement(payload.thirdPlace);

      const podiumUserIds = new Set(
        [p1.userId, p2.userId, p3.userId].filter((id) => id.length > 0),
      );

      const cleanKillRewards: KillRewardEntry[] = [];
      const seenKillRewardUids = new Set<string>();
      for (const entry of payload.killRewards || []) {
        const uid = (entry.userId || '').trim();
        if (!uid || podiumUserIds.has(uid) || seenKillRewardUids.has(uid)) continue;
        seenKillRewardUids.add(uid);
        const kills = Math.max(0, Math.trunc(Number(entry.kills) || 0));
        const perKillEarnings = Math.max(0, Number(entry.perKillEarnings) || 0);
        if (kills === 0 && perKillEarnings === 0) continue;
        cleanKillRewards.push({
          userId: uid,
          ign: clampStr(entry.ign || 'Player', 40) || 'Player',
          ffUid: (entry.ffUid || '').trim(),
          kills,
          perKillEarnings,
        });
      }

      const creditMap = new Map<
        string,
        { placementPrize: number; perKillEarnings: number; isFirst: boolean; total: number }
      >();

      const addCredit = (
        uid: string,
        placementPrize: number,
        perKillEarnings: number,
        isFirst: boolean,
      ) => {
        if (!uid) return;
        const prev = creditMap.get(uid) || {
          placementPrize: 0,
          perKillEarnings: 0,
          isFirst: false,
          total: 0,
        };
        const nextPlacement = prev.placementPrize + placementPrize;
        const nextKill = prev.perKillEarnings + perKillEarnings;
        creditMap.set(uid, {
          placementPrize: nextPlacement,
          perKillEarnings: nextKill,
          isFirst: prev.isFirst || isFirst,
          total: nextPlacement + nextKill,
        });
      };

      addCredit(p1.userId, p1.prizeAmount, p1.perKillEarnings || 0, true);
      addCredit(p2.userId, p2.prizeAmount, p2.perKillEarnings || 0, false);
      addCredit(p3.userId, p3.prizeAmount, p3.perKillEarnings || 0, false);
      for (const kr of cleanKillRewards) {
        addCredit(kr.userId, 0, kr.perKillEarnings, false);
      }

      try {
        let creditedPlayers = 0;
        let totalCreditedAmount = 0;

        await runTransaction(db, async (tx) => {
          // 1. Perform all Firestore reads before any writes
          const resSnap = await tx.get(resRef);
          const uids = Array.from(creditMap.keys());
          const userReads = await Promise.all(
            uids.map(async (uid) => {
              const userRef = doc(db, 'users', uid);
              const txId = `prize_${payload.tournament.id}_${uid}`;
              const txRef = doc(db, 'users', uid, 'walletTransactions', txId);
              const [userSnap, txSnap] = await Promise.all([tx.get(userRef), tx.get(txRef)]);
              return { uid, userRef, userSnap, txId, txRef, txSnap };
            }),
          );

          // 2. Credit wallets & write passbook entries
          const paidUserIds = new Set<string>();
          for (const rec of userReads) {
            const credit = creditMap.get(rec.uid);
            if (!credit || !rec.userSnap.exists()) continue;

            if (rec.txSnap.exists()) {
              paidUserIds.add(rec.uid);
              continue;
            }

            if (credit.total > 0) {
              const uData = rec.userSnap.data() as UserProfile;
              const currentBal = typeof uData.walletBalance === 'number' ? uData.walletBalance : 0;
              const nextBal = currentBal + credit.total;

              tx.update(rec.userRef, {
                walletBalance: nextBal,
                totalWins: (uData.totalWins || 0) + (credit.isFirst ? 1 : 0),
                totalEarnings: (uData.totalEarnings || 0) + credit.total,
                updatedAt: serverTimestamp(),
              });

              const breakdown =
                credit.placementPrize > 0 && credit.perKillEarnings > 0
                  ? `Rank ${credit.placementPrize} Coins + Kills ${credit.perKillEarnings} Coins`
                  : credit.perKillEarnings > 0
                    ? `Kill Bonus ${credit.perKillEarnings} Coins`
                    : `Rank Reward ${credit.placementPrize} Coins`;

              tx.set(rec.txRef, {
                id: rec.txId,
                userId: rec.uid,
                type: 'MatchReward',
                amount: credit.total,
                balanceAfter: nextBal,
                title: clampStr(`${payload.tournament.title} (${breakdown})`, 120),
                referenceId: payload.tournament.id,
                createdAt: serverTimestamp(),
              });

              paidUserIds.add(rec.uid);
              creditedPlayers += 1;
              totalCreditedAmount += credit.total;
            } else if (credit.isFirst) {
              const uData = rec.userSnap.data() as UserProfile;
              tx.update(rec.userRef, {
                totalWins: (uData.totalWins || 0) + 1,
                updatedAt: serverTimestamp(),
              });
            }
          }

          const withAutoStatus = (p: WinnerPlacement): WinnerPlacement => ({
            ...p,
            payoutStatus:
              p.userId && paidUserIds.has(p.userId) && p.prizeAmount + (p.perKillEarnings || 0) > 0
                ? 'Paid'
                : p.payoutStatus,
          });

          const existingResData = resSnap.exists() ? resSnap.data() : null;

          tx.set(resRef, {
            id: resultId,
            tournamentId: payload.tournament.id,
            tournamentName: clampStr(payload.tournament.title, 100),
            mode: payload.tournament.mode as TournamentMode,
            matchDate: payload.tournament.matchDate,
            totalPrizePool: payload.tournament.prizePool,
            firstPlace: withAutoStatus(p1),
            secondPlace: withAutoStatus(p2),
            thirdPlace: withAutoStatus(p3),
            killRewards: cleanKillRewards,
            declaredBy: existingResData?.declaredBy || user.uid,
            createdAt: existingResData?.createdAt || serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          tx.update(tourneyRef, {
            status: 'Completed',
            updatedAt: serverTimestamp(),
          });
        });

        showToast(
          creditedPlayers > 0
            ? `Match completed! ${totalCreditedAmount.toLocaleString()} Coins credited to ${creditedPlayers} player wallet${creditedPlayers > 1 ? 's' : ''}.`
            : 'Official winners declared and tournament completed.',
          'success',
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `results/${resultId}`);
      }
    },
    [user, isAdmin, showToast],
  );

  const updateWinnerPayoutStatus = useCallback(
    async (
      resultId: string,
      placementKey: 'firstPlace' | 'secondPlace' | 'thirdPlace',
      payoutStatus: PayoutStatus,
    ) => {
      if (!isAdmin) throw new Error('Admin authorization required.');
      const existing = results.find((r) => r.id === resultId);
      if (!existing) return;
      try {
        await updateDoc(doc(db, 'results', resultId), {
          [placementKey]: {
            ...existing[placementKey],
            payoutStatus,
          },
          updatedAt: serverTimestamp(),
        });
        showToast(`Payout marked as ${payoutStatus}.`, 'success');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `results/${resultId}`);
      }
    },
    [isAdmin, results, showToast],
  );

  const toggleUserBan = useCallback(
    async (targetUid: string, nextBan: boolean) => {
      if (!isAdmin) throw new Error('Admin authorization required.');
      try {
        await updateDoc(doc(db, 'users', targetUid), {
          isBanned: nextBan,
          updatedAt: serverTimestamp(),
        });
        showToast(nextBan ? 'Player suspended.' : 'Player reinstated.', 'info');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${targetUid}`);
      }
    },
    [isAdmin, showToast],
  );

  const setUserAdminAccess = useCallback(
    async (targetUid: string, grant: boolean, targetEmail?: string) => {
      if (!user || !isAdmin) throw new Error('Admin authorization required.');
      const adminRef = doc(db, 'admins', targetUid);
      try {
        if (grant) {
          let emailStr = clampStr(targetEmail || '', 160);
          if (emailStr.length < 3) {
            try {
              const contactSnap = await getDoc(doc(db, 'users', targetUid, 'private', 'contact'));
              const fetched = contactSnap.exists() ? (contactSnap.data()?.email as string | undefined) : undefined;
              if (fetched && fetched.trim().length >= 3) {
                emailStr = clampStr(fetched, 160);
              }
            } catch {
              // Ignore lookup failure
            }
          }
          if (emailStr.length < 3) {
            emailStr = `${clampStr(targetUid, 40)}@admin.deenex`;
          }
          await setDoc(adminRef, {
            uid: targetUid,
            email: emailStr,
            grantedBy: user.uid,
            createdAt: serverTimestamp(),
          });
          showToast('Admin Panel access granted.', 'success');
        } else {
          if (targetUid === user.uid) {
            throw new Error('You cannot remove your own admin access.');
          }
          await deleteDoc(adminRef);
          showToast('Admin Panel access revoked.', 'info');
        }
      } catch (err) {
        handleFirestoreError(err, grant ? OperationType.WRITE : OperationType.DELETE, `admins/${targetUid}`);
      }
    },
    [user, isAdmin, showToast],
  );

  return (
    <ArenaContext.Provider
      value={{
        user,
        authReady,
        isAdmin,
        userProfile,
        walletBalance,
        walletTransactions,
        adminWalletLogs,
        userContact,
        notificationPref,
        matchReminders,
        activeMatchAlert,
        activeBroadcastAlert,
        pushPermission,
        tournaments,
        myRegistrations,
        roomCredentialsByTournament,
        results,
        announcements,
        allRegistrations,
        allUsers,
        adminUids,
        dataLoading,
        authBusy,
        toast,
        showToast,
        signInWithGoogle,
        logout,
        enablePushReminders,
        disablePushReminders,
        sendTestPushReminder,
        dismissMatchReminder,
        dismissBroadcastAlert,
        adminUpdatePlayerCoins,
        deletePlayerAccount,
        registerForTournament,
        updateUserProfile,
        fetchRoomCredentials,
        saveTournament,
        deleteTournament,
        deleteAllRunningTournaments,
        setTournamentStatus,
        saveRoomCredentials,
        toggleRoomVisibility,
        updateRegistrationStatus,
        sendAnnouncement,
        deleteAnnouncement,
        declareTournamentResult,
        updateWinnerPayoutStatus,
        toggleUserBan,
        setUserAdminAccess,
        seedStarterData,
      }}
    >
      {children}
    </ArenaContext.Provider>
  );
};
