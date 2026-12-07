import {
  PlayerDirectoryEntry,
  RankProfile,
  Registration,
  UserProfile,
  WalletAccount,
} from '../types';
import { getDeeNexPlayerCode } from './rivalEngine';

export type AdminUserFilter = 'ALL' | 'ACTIVE' | 'ADMIN' | 'BANNED';
export type AdminUserSortOrder = 'newest' | 'oldest';

export function toTimestampMillis(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'number' && Number.isFinite(ts)) return ts;
  if (typeof ts === 'object') {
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
}

export function mergeAdminUserRecords(params: {
  rawUsers: UserProfile[];
  directoryUsers: PlayerDirectoryEntry[];
  wallets: WalletAccount[];
  rankProfiles: RankProfile[];
  registrations: Registration[];
  defaultAvatar: string;
}): UserProfile[] {
  const {
    rawUsers,
    directoryUsers,
    wallets,
    rankProfiles,
    registrations,
    defaultAvatar,
  } = params;

  const merged = new Map<string, UserProfile>();

  const dirByUid = new Map<string, PlayerDirectoryEntry>();
  for (const d of directoryUsers) {
    if (d.uid) dirByUid.set(d.uid, d);
  }

  const walletByUid = new Map<string, WalletAccount>();
  for (const w of wallets) {
    if (w.userId) walletByUid.set(w.userId, w);
  }

  const rankByUid = new Map<string, RankProfile>();
  for (const r of rankProfiles) {
    if (r.uid) rankByUid.set(r.uid, r);
  }

  const regByUid = new Map<string, Registration>();
  for (const reg of registrations) {
    if (reg.userId && !regByUid.has(reg.userId)) {
      regByUid.set(reg.userId, reg);
    }
  }

  for (const u of rawUsers) {
    if (!u.uid) continue;
    const w = walletByUid.get(u.uid);
    const d = dirByUid.get(u.uid);
    const rp = rankByUid.get(u.uid);
    merged.set(u.uid, {
      ...u,
      displayName: u.displayName || d?.displayName || rp?.displayName || 'Arena Player',
      username: u.username || d?.username || rp?.username || '',
      ign: u.ign || d?.ign || rp?.ign || '',
      ffUid: u.ffUid || '',
      photoURL: u.photoURL || d?.photoURL || rp?.photoURL || defaultAvatar,
      walletBalance: typeof w?.balance === 'number' ? w.balance : u.walletBalance ?? 0,
      isBanned: Boolean(u.isBanned || d?.isBanned || rp?.isBanned),
    });
  }

  const candidateUids = new Set<string>([
    ...dirByUid.keys(),
    ...walletByUid.keys(),
    ...rankByUid.keys(),
    ...regByUid.keys(),
  ]);

  for (const uid of candidateUids) {
    if (!uid || merged.has(uid)) continue;
    const d = dirByUid.get(uid);
    const w = walletByUid.get(uid);
    const rp = rankByUid.get(uid);
    const reg = regByUid.get(uid);
    merged.set(uid, {
      uid,
      displayName: d?.displayName || rp?.displayName || reg?.playerName || 'Arena Player',
      username: d?.username || rp?.username || '',
      ign: d?.ign || rp?.ign || reg?.ign || '',
      ffUid: reg?.ffUid || '',
      photoURL: d?.photoURL || rp?.photoURL || defaultAvatar,
      walletBalance: typeof w?.balance === 'number' ? w.balance : 0,
      totalJoined: 0,
      totalWins: rp?.lifetimeWins || 0,
      totalEarnings: 0,
      isBanned: Boolean(d?.isBanned || rp?.isBanned),
      createdAt: rp?.createdAt || w?.createdAt || reg?.createdAt || d?.updatedAt,
      updatedAt: d?.updatedAt || w?.updatedAt || rp?.updatedAt,
    });
  }

  return Array.from(merged.values()).sort((a, b) => {
    const timeDiff =
      (toTimestampMillis(b.createdAt) || toTimestampMillis(b.updatedAt)) -
      (toTimestampMillis(a.createdAt) || toTimestampMillis(a.updatedAt));
    if (timeDiff !== 0) return timeDiff;
    return (a.displayName || '').localeCompare(b.displayName || '');
  });
}

export function filterAndSortAdminUsers(params: {
  users: UserProfile[];
  adminUids: string[];
  currentUserUid?: string;
  userEmailsByUid: Record<string, string>;
  filter: AdminUserFilter;
  search: string;
  sortOrder: AdminUserSortOrder;
}): UserProfile[] {
  const { users, adminUids, currentUserUid, userEmailsByUid, filter, search, sortOrder } = params;
  const q = search.trim().toLowerCase();

  const filtered = users.filter((u) => {
    const isUserAdmin = adminUids.includes(u.uid) || (Boolean(currentUserUid) && u.uid === currentUserUid);
    if (filter === 'ACTIVE' && u.isBanned) return false;
    if (filter === 'BANNED' && !u.isBanned) return false;
    if (filter === 'ADMIN' && !isUserAdmin) return false;
    if (!q) return true;

    const legacyShortCode = (u.uid || '').slice(0, 10).toLowerCase();
    const playerCode = getDeeNexPlayerCode(u.uid || '').toLowerCase();
    const email = (userEmailsByUid[u.uid] || '').toLowerCase();

    return (
      (u.displayName || '').toLowerCase().includes(q) ||
      (u.ign || '').toLowerCase().includes(q) ||
      (u.username || '').toLowerCase().includes(q) ||
      (u.ffUid || '').toLowerCase().includes(q) ||
      (u.uid || '').toLowerCase().includes(q) ||
      legacyShortCode.includes(q) ||
      playerCode.includes(q) ||
      email.includes(q) ||
      (u.referralCode || '').toLowerCase().includes(q)
    );
  });

  return [...filtered].sort((a, b) => {
    const tA = toTimestampMillis(a.createdAt) || toTimestampMillis(a.updatedAt);
    const tB = toTimestampMillis(b.createdAt) || toTimestampMillis(b.updatedAt);
    const diff = sortOrder === 'oldest' ? tA - tB : tB - tA;
    if (diff !== 0) return diff;
    return (a.displayName || '').localeCompare(b.displayName || '');
  });
}

export function paginateAdminUsers<T>(
  items: T[],
  page: number,
  pageSize: number,
): {
  pageItems: T[];
  safePage: number;
  totalPages: number;
  startIndex: number;
  endIndex: number;
  totalCount: number;
} {
  const totalCount = items.length;
  const safeSize = Math.max(1, Math.floor(pageSize) || 10);
  const totalPages = Math.max(1, Math.ceil(totalCount / safeSize));
  const safePage = Math.min(Math.max(1, Math.floor(page) || 1), totalPages);
  const startIndex = totalCount === 0 ? 0 : (safePage - 1) * safeSize;
  const endIndex = Math.min(startIndex + safeSize, totalCount);
  return {
    pageItems: items.slice(startIndex, endIndex),
    safePage,
    totalPages,
    startIndex,
    endIndex,
    totalCount,
  };
}
