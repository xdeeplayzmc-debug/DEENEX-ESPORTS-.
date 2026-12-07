import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  filterAndSortAdminUsers,
  mergeAdminUserRecords,
  paginateAdminUsers,
  toTimestampMillis,
} from '../src/utils/adminUsers';
import { getDeeNexPlayerCode } from '../src/utils/rivalEngine';
import {
  PlayerDirectoryEntry,
  RankProfile,
  Registration,
  UserProfile,
  WalletAccount,
} from '../src/types';
import { buildInitialRankProfile } from '../src/utils/rankEngine';

function makeUser(uid: string, idx: number, createdMs?: number, overrides: Partial<UserProfile> = {}): UserProfile {
  return {
    uid,
    displayName: `Player ${idx}`,
    username: `player_${idx}`,
    ign: `DNX_IGN_${idx}`,
    ffUid: `1000000${String(idx).padStart(3, '0')}`,
    photoURL: '/assets/aistudio/file_000000008d5081f4b483e6962881d2d0_88fd1279.png',
    walletBalance: idx * 25,
    totalJoined: idx,
    totalWins: Math.floor(idx / 3),
    totalEarnings: idx * 100,
    isBanned: false,
    referralCode: `REF${String(idx).padStart(5, '0')}`,
    ...(createdMs ? { createdAt: createdMs, updatedAt: createdMs } : {}),
    ...overrides,
  };
}

test('1. Admin user merge returns all >4 users across collections without truncation or duplicates', () => {
  const rawUsers: UserProfile[] = Array.from({ length: 10 }, (_, i) =>
    makeUser(`uid_user_${i + 1}`, i + 1, 1_700_000_000_000 + (i + 1) * 10_000),
  );
  // Simulate legacy doc without createdAt (must NOT be dropped)
  rawUsers.push(
    makeUser('uid_legacy_no_created', 11, undefined, {
      updatedAt: 1_700_000_005_000,
    }),
  );

  const directoryUsers: PlayerDirectoryEntry[] = [
    // Duplicate of uid_user_1 (should merge cleanly without duplicate)
    {
      uid: 'uid_user_1',
      playerCode: getDeeNexPlayerCode('uid_user_1'),
      username: 'player_1',
      ign: 'DNX_IGN_1',
      displayName: 'Player 1',
      photoURL: '/avatar.png',
      isBanned: false,
      updatedAt: 1_700_000_099_000,
    },
    // User present only in directory/wallet (auto-healed into admin visibility)
    {
      uid: 'uid_dir_only_12',
      playerCode: getDeeNexPlayerCode('uid_dir_only_12'),
      username: 'ghost_runner',
      ign: 'GHOST12',
      displayName: 'Ghost Runner',
      photoURL: '/avatar.png',
      isBanned: false,
      updatedAt: 1_700_000_120_000,
    },
  ];

  const wallets: WalletAccount[] = [
    {
      userId: 'uid_user_2',
      currency: 'DNex Coins',
      balance: 999,
      totalCreditsReceived: 999,
      totalCreditsSpent: 0,
      status: 'Active',
    },
    {
      userId: 'uid_wallet_only_13',
      currency: 'DNex Coins',
      balance: 250,
      totalCreditsReceived: 250,
      totalCreditsSpent: 0,
      status: 'Active',
      createdAt: 1_700_000_130_000,
    },
  ];

  const rankProfiles: RankProfile[] = [
    buildInitialRankProfile({
      uid: 'uid_user_1',
      displayName: 'Player 1',
      ign: 'DNX_IGN_1',
      username: 'player_1',
      photoURL: '/avatar.png',
      seasonId: 'season_1',
      nowMs: 1_700_000_010_000,
    }),
  ];

  const registrations: Registration[] = [
    {
      id: 'reg_14',
      registrationCode: 'DNX-REG-014',
      tournamentId: 't_1',
      tournamentTitle: 'Clash Cup',
      mode: 'SOLO',
      userId: 'uid_reg_only_14',
      playerName: 'Roster Only 14',
      ffUid: '8888777766',
      ign: 'ROSTER14',
      mobileNumber: '9876543210',
      teamName: 'ROSTER14',
      teammateUids: [],
      entryFeePaid: 0,
      status: 'Approved',
      createdAt: 1_700_000_140_000,
    },
  ];

  const merged = mergeAdminUserRecords({
    rawUsers,
    directoryUsers,
    wallets,
    rankProfiles,
    registrations,
    defaultAvatar: '/default.png',
  });

  assert.equal(merged.length, 14);
  const uids = new Set(merged.map((u) => u.uid));
  assert.equal(uids.size, 14);

  const user2 = merged.find((u) => u.uid === 'uid_user_2');
  assert.equal(user2?.walletBalance, 999, 'Wallet balance comes from authoritative wallets record');

  const legacy = merged.find((u) => u.uid === 'uid_legacy_no_created');
  assert.ok(legacy, 'Legacy user without createdAt must still be visible');
});

test('2. Search supports username, email, Free Fire UID, DeeNex Player ID, and Auth UID', () => {
  const users = [
    makeUser('alphaUid000111222', 1, 1_700_000_010_000, {
      displayName: 'Alpha Striker',
      username: 'alpha_s',
      ign: 'ALPHA99',
      ffUid: '5511223344',
    }),
    makeUser('betaUid999888777', 2, 1_700_000_020_000, {
      displayName: 'Beta Sniper',
      username: 'beta_s',
      ign: 'BETA77',
      ffUid: '9988776655',
      isBanned: true,
    }),
  ];
  const emails: Record<string, string> = {
    alphaUid000111222: 'alpha.pro@example.com',
    betaUid999888777: 'beta.sniper@example.com',
  };

  const byEmail = filterAndSortAdminUsers({
    users,
    adminUids: [],
    userEmailsByUid: emails,
    filter: 'ALL',
    search: 'beta.sniper@example.com',
    sortOrder: 'newest',
  });
  assert.equal(byEmail.length, 1);
  assert.equal(byEmail[0].uid, 'betaUid999888777');

  const byPlayerCode = filterAndSortAdminUsers({
    users,
    adminUids: [],
    userEmailsByUid: emails,
    filter: 'ALL',
    search: getDeeNexPlayerCode('alphaUid000111222'),
    sortOrder: 'newest',
  });
  assert.equal(byPlayerCode.length, 1);
  assert.equal(byPlayerCode[0].uid, 'alphaUid000111222');

  const byFfUid = filterAndSortAdminUsers({
    users,
    adminUids: [],
    userEmailsByUid: emails,
    filter: 'ALL',
    search: '5511223344',
    sortOrder: 'newest',
  });
  assert.equal(byFfUid.length, 1);
  assert.equal(byFfUid[0].uid, 'alphaUid000111222');

  const byUsername = filterAndSortAdminUsers({
    users,
    adminUids: [],
    userEmailsByUid: emails,
    filter: 'BANNED',
    search: 'beta_s',
    sortOrder: 'newest',
  });
  assert.equal(byUsername.length, 1);
  assert.equal(byUsername[0].uid, 'betaUid999888777');
});

test('3. Sorting (newest vs oldest) and pagination work cleanly across 14+ users', () => {
  const users = Array.from({ length: 14 }, (_, i) =>
    makeUser(`uid_${String(i + 1).padStart(2, '0')}`, i + 1, 1_700_000_000_000 + (i + 1) * 1000),
  );

  const newestFirst = filterAndSortAdminUsers({
    users,
    adminUids: [],
    userEmailsByUid: {},
    filter: 'ALL',
    search: '',
    sortOrder: 'newest',
  });
  assert.equal(newestFirst[0].uid, 'uid_14');
  assert.equal(newestFirst[13].uid, 'uid_01');

  const oldestFirst = filterAndSortAdminUsers({
    users,
    adminUids: [],
    userEmailsByUid: {},
    filter: 'ALL',
    search: '',
    sortOrder: 'oldest',
  });
  assert.equal(oldestFirst[0].uid, 'uid_01');
  assert.equal(oldestFirst[13].uid, 'uid_14');

  const page1 = paginateAdminUsers(newestFirst, 1, 10);
  assert.equal(page1.totalCount, 14);
  assert.equal(page1.totalPages, 2);
  assert.equal(page1.pageItems.length, 10);
  assert.equal(page1.startIndex, 0);
  assert.equal(page1.endIndex, 10);

  const page2 = paginateAdminUsers(newestFirst, 2, 10);
  assert.equal(page2.safePage, 2);
  assert.equal(page2.pageItems.length, 4);
  assert.equal(page2.startIndex, 10);
  assert.equal(page2.endIndex, 14);

  const clampedPage = paginateAdminUsers(newestFirst, 99, 10);
  assert.equal(clampedPage.safePage, 2);
  assert.equal(clampedPage.pageItems.length, 4);

  assert.equal(toTimestampMillis({ seconds: 1700000000 }), 1700000000000);
});

test('4. Security & architecture audit: ArenaContext, AdminDashboardView, and firestore.rules invariants', () => {
  const arenaPath = path.resolve('src/context/ArenaContext.tsx');
  const adminPath = path.resolve('src/components/AdminDashboardView.tsx');
  const rulesPath = path.resolve('firestore.rules');

  const arenaSrc = fs.readFileSync(arenaPath, 'utf8');
  const adminSrc = fs.readFileSync(adminPath, 'utf8');
  const rulesSrc = fs.readFileSync(rulesPath, 'utf8');

  // Firestore rules keep users and private contact protected by isAdmin / isOwner
  assert.match(rulesSrc, /match \/users\/\{userId\}[\s\S]*allow list: if isAdmin\(\);/);
  assert.match(
    rulesSrc,
    /match \/private\/\{docId\}[\s\S]*allow get: if isValidId\(userId\) && isValidId\(docId\) && \(isOwner\(userId\) \|\| isAdmin\(\)\);/,
  );

  // ArenaContext fetches unbounded users + wallets, syncs private/contact, and exposes refresh/loading/error
  assert.match(arenaSrc, /onSnapshot\(\s*collection\(db, 'users'\)/);
  assert.match(arenaSrc, /onSnapshot\(\s*collection\(db, 'wallets'\)/);
  assert.match(arenaSrc, /getDocs\(collection\(db, 'users'\)\)/);
  assert.match(arenaSrc, /doc\(db, 'users', uid, 'private', 'contact'\)/);
  assert.match(arenaSrc, /refreshAdminUsers/);
  assert.match(arenaSrc, /usersLoading/);
  assert.match(arenaSrc, /usersError/);

  // AdminDashboardView provides refresh, sort, search, rank/email display, and pagination
  assert.match(adminSrc, /section === 'users' && isAdmin/);
  assert.match(adminSrc, /refreshAdminUsers/);
  assert.match(adminSrc, /Newest First/);
  assert.match(adminSrc, /Oldest First/);
  assert.match(adminSrc, /paginateAdminUsers/);
  assert.match(adminSrc, /formatRankName/);
});
