import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_REFERRAL_CONFIG,
  buildReferralShareLink,
  evaluateReferralEligibility,
  extractReferralCodeFromSearch,
  generateDeterministicReferralCode,
  summarizePlayerReferrals,
  validateNewReferralAttribution,
} from '../src/utils/referralEngine';
import {
  DEFAULT_MISSIONS,
  computePlayerLevel,
  evaluateMissionStatus,
  formatResetCountdown,
  getMissionPeriodEpoch,
  getMissionPeriodKey,
  getMsUntilNextReset,
  validateMissionClaimAttempt,
} from '../src/utils/missionEngine';
import {
  MissionClaim,
  MissionDefinition,
  MissionProgress,
  ReferralRecord,
  Registration,
  UserProfile,
} from '../src/types';

function makeUser(uid: string, overrides?: Partial<UserProfile>): UserProfile {
  return {
    uid,
    displayName: `Player ${uid}`,
    username: `player_${uid}`,
    ign: `IGN_${uid}`,
    ffUid: '2148905512',
    photoURL: '',
    walletBalance: 100,
    totalJoined: 0,
    totalWins: 0,
    totalEarnings: 0,
    xp: 0,
    level: 1,
    referralCode: generateDeterministicReferralCode(uid),
    isBanned: false,
    ...overrides,
  };
}

test('1. Referral URL capture & deterministic code generation works cleanly', () => {
  const codeA = generateDeterministicReferralCode('user_alpha_123');
  const codeB = generateDeterministicReferralCode('user_beta_456');
  assert.notEqual(codeA, codeB);
  assert.match(codeA, /^[A-Z0-9]{6,16}$/);

  const link = buildReferralShareLink(codeA, 'https://deenex-esports.vercel.app');
  assert.equal(link, `https://deenex-esports.vercel.app/?ref=${codeA}`);
  assert.equal(extractReferralCodeFromSearch(`?ref=${codeA.toLowerCase()}`), codeA);
});

test('2. Two-account referral flow credits only verified new signups and prevents duplicates', () => {
  const playerA = makeUser('uid_player_a');
  const playerB = makeUser('uid_player_b', {
    referredByUid: playerA.uid,
    referredByCode: playerA.referralCode,
  });

  const attr = validateNewReferralAttribution({
    referrerUid: playerA.uid,
    referredUid: playerB.uid,
    referredUserAlreadyExisted: false,
    existingReferralForReferredUser: false,
    referredUserTotalJoined: 0,
    config: DEFAULT_REFERRAL_CONFIG,
  });
  assert.equal(attr.ok, true);
  assert.equal(attr.status, 'Pending');

  const nowMs = Date.UTC(2026, 11, 3, 10, 0, 0);
  const referralDoc: ReferralRecord = {
    id: playerB.uid,
    referrerUid: playerA.uid,
    referrerName: playerA.displayName,
    referrerCode: playerA.referralCode || '',
    referredUid: playerB.uid,
    referredName: playerB.displayName,
    referredIgn: playerB.ign,
    status: 'Pending',
    attributionSource: 'web_link',
    deviceFingerprintHash: 'dev_123',
    eligibilityChecks: {
      emailVerified: false,
      profileCompleted: false,
      tournamentJoined: false,
    },
    rewardCoins: DEFAULT_REFERRAL_CONFIG.rewardCoins,
    rewardXp: DEFAULT_REFERRAL_CONFIG.rewardXp,
    fraudFlag: false,
    fraudReason: '',
    expiresAtMs: nowMs + 14 * 86400 * 1000,
    verifiedBy: '',
    processedAtMs: 0,
  };

  // Blocked while email is unverified
  const unverifiedCheck = evaluateReferralEligibility({
    referral: referralDoc,
    referredUser: playerB,
    referrerUser: playerA,
    referredEmailVerified: false,
    referredJoinCount: 0,
    config: DEFAULT_REFERRAL_CONFIG,
    referrerDailySuccessCount: 0,
    nowMs,
  });
  assert.equal(unverifiedCheck.eligible, false);
  assert.equal(unverifiedCheck.emailVerified, false);

  // Eligible once email is verified and profile (IGN + UID) is complete
  const eligibleCheck = evaluateReferralEligibility({
    referral: referralDoc,
    referredUser: playerB,
    referrerUser: playerA,
    referredEmailVerified: true,
    referredJoinCount: 0,
    config: DEFAULT_REFERRAL_CONFIG,
    referrerDailySuccessCount: 0,
    nowMs,
  });
  assert.equal(eligibleCheck.eligible, true);

  // Duplicate payout after Successful status is blocked
  const duplicateCheck = evaluateReferralEligibility({
    referral: { ...referralDoc, status: 'Successful' },
    referredUser: playerB,
    referrerUser: playerA,
    referredEmailVerified: true,
    referredJoinCount: 0,
    config: DEFAULT_REFERRAL_CONFIG,
    referrerDailySuccessCount: 1,
    nowMs,
  });
  assert.equal(duplicateCheck.eligible, false);
  assert.ok(duplicateCheck.reason.toLowerCase().includes('duplicate'));
});

test('3. Self-referral, existing accounts, multi-owner, and expired referrals are blocked', () => {
  const selfAttr = validateNewReferralAttribution({
    referrerUid: 'same_uid',
    referredUid: 'same_uid',
    referredUserAlreadyExisted: false,
    existingReferralForReferredUser: false,
    referredUserTotalJoined: 0,
    config: DEFAULT_REFERRAL_CONFIG,
  });
  assert.equal(selfAttr.ok, false);

  const existingAcctAttr = validateNewReferralAttribution({
    referrerUid: 'uid_a',
    referredUid: 'uid_existing',
    referredUserAlreadyExisted: true,
    existingReferralForReferredUser: false,
    referredUserTotalJoined: 2,
    config: DEFAULT_REFERRAL_CONFIG,
  });
  assert.equal(existingAcctAttr.ok, false);

  const multiOwnerAttr = validateNewReferralAttribution({
    referrerUid: 'uid_c',
    referredUid: 'uid_b',
    referredUserAlreadyExisted: false,
    existingReferralForReferredUser: true,
    referredUserTotalJoined: 0,
    config: DEFAULT_REFERRAL_CONFIG,
  });
  assert.equal(multiOwnerAttr.ok, false);

  const nowMs = Date.UTC(2026, 11, 20, 10, 0, 0);
  const expiredReferral: ReferralRecord = {
    id: 'uid_b',
    referrerUid: 'uid_a',
    referrerName: 'Player A',
    referrerCode: 'DNXAAA11111',
    referredUid: 'uid_b',
    referredName: 'Player B',
    referredIgn: 'IGN_B',
    status: 'Pending',
    attributionSource: 'web_link',
    deviceFingerprintHash: 'dev_999',
    eligibilityChecks: { emailVerified: true, profileCompleted: true, tournamentJoined: false },
    rewardCoins: 50,
    rewardXp: 100,
    fraudFlag: false,
    fraudReason: '',
    expiresAtMs: nowMs - 1000,
    verifiedBy: '',
    processedAtMs: 0,
  };
  const expiredEval = evaluateReferralEligibility({
    referral: expiredReferral,
    referredUser: makeUser('uid_b'),
    referrerUser: makeUser('uid_a'),
    referredEmailVerified: true,
    referredJoinCount: 0,
    config: DEFAULT_REFERRAL_CONFIG,
    referrerDailySuccessCount: 0,
    nowMs,
  });
  assert.equal(expiredEval.eligible, false);
  assert.equal(expiredEval.expired, true);

  const summary = summarizePlayerReferrals([
    { ...expiredReferral, status: 'Successful', rewardCoins: 50 },
    { ...expiredReferral, id: 'u2', status: 'Pending', rewardCoins: 50 },
    { ...expiredReferral, id: 'u3', status: 'Expired', rewardCoins: 50 },
  ]);
  assert.equal(summary.totalInvited, 3);
  assert.equal(summary.successful, 1);
  assert.equal(summary.pending, 1);
  assert.equal(summary.rejectedOrExpired, 1);
  assert.equal(summary.coinsEarned, 50);
});

test('4. IST Daily & Weekly mission reset periods and countdown timers behave accurately', () => {
  // 2026-12-03 18:29:59 UTC == 2026-12-03 23:59:59 IST
  const beforeIstMidnight = Date.UTC(2026, 11, 3, 18, 29, 59);
  // 2026-12-03 18:30:01 UTC == 2026-12-04 00:00:01 IST
  const afterIstMidnight = Date.UTC(2026, 11, 3, 18, 30, 1);

  assert.equal(getMissionPeriodKey('daily', beforeIstMidnight), '2026-12-03');
  assert.equal(getMissionPeriodKey('daily', afterIstMidnight), '2026-12-04');
  assert.equal(
    getMissionPeriodEpoch('daily', afterIstMidnight) - getMissionPeriodEpoch('daily', beforeIstMidnight),
    1,
  );
  assert.equal(getMsUntilNextReset('daily', beforeIstMidnight), 1000);
  assert.equal(formatResetCountdown(65_000), '00h 01m 05s');

  // Sunday 2026-12-06 23:59:59 IST -> Monday 2026-12-07 00:00:01 IST
  const sundayLateIst = Date.UTC(2026, 11, 6, 18, 29, 59);
  const mondayEarlyIst = Date.UTC(2026, 11, 6, 18, 30, 1);
  assert.notEqual(
    getMissionPeriodKey('weekly', sundayLateIst),
    getMissionPeriodKey('weekly', mondayEarlyIst),
  );
  assert.equal(
    getMissionPeriodEpoch('weekly', mondayEarlyIst) - getMissionPeriodEpoch('weekly', sundayLateIst),
    1,
  );
});

test('5. Mission completion, one-time claim enforcement, expired-period blocking, and XP leveling', () => {
  const joinMission: MissionDefinition = {
    ...DEFAULT_MISSIONS[1],
    createdBy: 'system',
  };
  const nowMs = Date.UTC(2026, 11, 3, 12, 0, 0);
  const periodKey = getMissionPeriodKey('daily', nowMs);
  const periodEpoch = getMissionPeriodEpoch('daily', nowMs);

  const user = makeUser('uid_1');
  const reg: Registration = {
    id: 'reg_1',
    registrationCode: 'DNX-001',
    tournamentId: 'tour_1',
    tournamentTitle: 'Bermuda Cup',
    userId: user.uid,
    playerName: user.displayName,
    ffUid: user.ffUid,
    ign: user.ign,
    mobileNumber: '',
    mode: 'SQUAD',
    teamName: 'Alpha',
    teammateUids: [],
    entryFeePaid: 0,
    status: 'Approved',
    createdAt: nowMs - 10_000,
  };

  // Uncompleted before joining
  const notDone = evaluateMissionStatus({
    mission: joinMission,
    userId: user.uid,
    userProfile: user,
    registrations: [],
    verifications: [],
    results: [],
    referrals: [],
    serverProgress: [],
    claims: [],
    nowMs,
  });
  assert.equal(notDone.isCompleted, false);
  const blockUncompleted = validateMissionClaimAttempt({
    mission: joinMission,
    evaluation: notDone,
    existingClaim: null,
    userBanned: false,
    walletFrozen: false,
    nowMs,
  });
  assert.equal(blockUncompleted.ok, false);

  // Completed once tournament joined in current IST period
  const doneEval = evaluateMissionStatus({
    mission: joinMission,
    userId: user.uid,
    userProfile: user,
    registrations: [reg],
    verifications: [],
    results: [],
    referrals: [],
    serverProgress: [],
    claims: [],
    nowMs,
  });
  assert.equal(doneEval.isCompleted, true);
  assert.equal(doneEval.isClaimed, false);

  const allowClaim = validateMissionClaimAttempt({
    mission: joinMission,
    evaluation: doneEval,
    existingClaim: null,
    userBanned: false,
    walletFrozen: false,
    nowMs,
  });
  assert.equal(allowClaim.ok, true);

  // Expired period blocked if claiming next IST day
  const nextDayMs = nowMs + 86400 * 1000;
  const expiredClaim = validateMissionClaimAttempt({
    mission: joinMission,
    evaluation: doneEval,
    existingClaim: null,
    userBanned: false,
    walletFrozen: false,
    nowMs: nextDayMs,
  });
  assert.equal(expiredClaim.ok, false);
  assert.ok(expiredClaim.reason.toLowerCase().includes('expired'));

  // Duplicate claim blocked
  const claimDoc: MissionClaim = {
    id: `mc_${user.uid}_${joinMission.id}_${periodKey}`,
    idempotencyKey: `mc_${user.uid}_${joinMission.id}_${periodKey}`,
    userId: user.uid,
    userName: user.displayName,
    missionId: joinMission.id,
    missionTitle: joinMission.title,
    frequency: 'daily',
    conditionType: joinMission.conditionType,
    periodKey,
    periodEpoch,
    proofRefId: 'tour_1',
    rewardCoins: joinMission.rewardCoins,
    rewardXp: joinMission.rewardXp,
    rewardCosmeticId: '',
    rewardCosmeticLabel: '',
    claimedBy: user.uid,
  };
  const alreadyClaimedEval = evaluateMissionStatus({
    mission: joinMission,
    userId: user.uid,
    userProfile: user,
    registrations: [reg],
    verifications: [],
    results: [],
    referrals: [],
    serverProgress: [],
    claims: [claimDoc],
    nowMs,
  });
  assert.equal(alreadyClaimedEval.isClaimed, true);
  const dupAttempt = validateMissionClaimAttempt({
    mission: joinMission,
    evaluation: alreadyClaimedEval,
    existingClaim: claimDoc,
    userBanned: false,
    walletFrozen: false,
    nowMs,
  });
  assert.equal(dupAttempt.ok, false);

  // Admin manual progress fallback works cleanly
  const adminProg: MissionProgress = {
    id: `${user.uid}_${joinMission.id}_${periodKey}`,
    userId: user.uid,
    missionId: joinMission.id,
    frequency: 'daily',
    periodKey,
    periodEpoch,
    progressCount: 1,
    targetCount: 1,
    completed: true,
    proofRefId: 'admin_override',
  };
  const progEval = evaluateMissionStatus({
    mission: joinMission,
    userId: user.uid,
    userProfile: user,
    registrations: [],
    verifications: [],
    results: [],
    referrals: [],
    serverProgress: [adminProg],
    claims: [],
    nowMs,
  });
  assert.equal(progEval.isCompleted, true);

  // XP & Level math
  const lvl = computePlayerLevel(550);
  assert.equal(lvl.level, 3);
  assert.equal(lvl.currentLevelXp, 50);
  assert.equal(lvl.nextLevelXp, 250);
});

test('6. Firestore security rules harden referrals, mission claims, XP, and wallet balances', () => {
  const rules = fs.readFileSync(path.join(process.cwd(), 'firestore.rules'), 'utf8');
  assert.ok(rules.includes('match /referrals/{referralId}'));
  assert.ok(rules.includes('match /referralTransactions/{txId}'));
  assert.ok(rules.includes('match /missionProgress/{progressId}'));
  assert.ok(rules.includes('match /missionClaims/{claimId}'));
  assert.ok(rules.includes('isValidVerifiedMissionProof'));
  assert.ok(rules.includes('allow update, delete: if false'));
  assert.ok(rules.includes('allow create: if isAdmin() &&'));
  assert.ok(rules.includes('allow create, update: if isAdmin() &&'));
  assert.ok(rules.includes("incoming().status == 'Pending'"));

  // Check Profile 8 essential menu items cleanly exist in ProfileView
  const profileSrc = fs.readFileSync(
    path.join(process.cwd(), 'src/components/ProfileView.tsx'),
    'utf8',
  );
  for (const label of [
    'Edit Profile',
    'My Wallet',
    'Transaction History',
    'My Referrals',
    'My Achievements',
    'Customer Support',
    'Settings',
    'Logout',
  ]) {
    assert.ok(profileSrc.includes(label), `ProfileView missing essential menu item: ${label}`);
  }
  assert.equal(profileSrc.includes('Get Help'), false, 'ProfileView must not render Get Help');
});
