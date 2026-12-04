import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  MAX_ACTIVE_RIVALS,
  buildRivalComparison,
  buildRivalLeaderboard,
  computeRivalryScore,
  evaluateHeadToHeadFromMatch,
  getCanonicalRivalPairId,
  getDeeNexPlayerCode,
  getRivalBlockId,
  getSortedRivalPair,
  isPlayerBlocked,
  matchPlayerSearchQuery,
  validateAcceptRivalRequest,
  validateRejectOrCancelRivalRequest,
  validateRemoveRivalry,
  validateSendRivalRequest,
} from '../src/utils/rivalEngine';
import {
  MatchResultVerification,
  RankProfile,
  RivalBlockRecord,
  RivalMatchRecord,
  RivalRelationship,
  RivalRequest,
} from '../src/types';
import { buildInitialRankProfile, resolveRankFromDr } from '../src/utils/rankEngine';

function makeRankProfile(
  uid: string,
  dr: number,
  overrides: Partial<RankProfile> = {},
): RankProfile {
  const base = buildInitialRankProfile({
    uid,
    displayName: `Player_${uid}`,
    ign: `IGN_${uid}`,
    username: `user_${uid}`,
    photoURL: '/assets/aistudio/file_000000008d5081f4b483e6962881d2d0_88fd1279.png',
    seasonId: 'season_1',
    nowMs: 1_700_000_000_000,
  });
  const resolved = resolveRankFromDr(dr);
  return {
    ...base,
    dr,
    seasonDr: dr,
    tier: resolved.tier,
    division: resolved.division,
    highestDr: dr,
    highestTier: resolved.tier,
    highestDivision: resolved.division,
    ...overrides,
  };
}

function makeRequest(senderUid: string, receiverUid: string, status: RivalRequest['status'] = 'Pending'): RivalRequest {
  const { userA, userB, pairId } = getSortedRivalPair(senderUid, receiverUid);
  return {
    id: pairId,
    senderUid,
    receiverUid,
    participants: [userA, userB],
    senderName: `Name_${senderUid}`,
    senderUsername: `u_${senderUid}`,
    senderPhoto: '',
    receiverName: `Name_${receiverUid}`,
    receiverUsername: `u_${receiverUid}`,
    receiverPhoto: '',
    status,
  };
}

test('1. Two-account workflow: canonical pair IDs, send validation, and accept transition', () => {
  const uidA = 'uidPlayerAlpha001122334455';
  const uidB = 'uidPlayerBeta9988776655443';

  assert.equal(getCanonicalRivalPairId(uidA, uidB), getCanonicalRivalPairId(uidB, uidA));
  assert.equal(getDeeNexPlayerCode(uidA), 'UIDPLAYERA');

  const sendCheck = validateSendRivalRequest({
    senderUid: uidA,
    receiverUid: uidB,
    senderEmailVerified: true,
    senderBanned: false,
    receiverExists: true,
    receiverBanned: false,
    senderActiveRivalCount: 0,
    receiverActiveRivalCount: 0,
    existingRivalryActive: false,
    existingRequestStatus: null,
    blockedBySender: false,
    blockedByReceiver: false,
  });
  assert.equal(sendCheck.ok, true);

  const req = makeRequest(uidA, uidB, 'Pending');

  // Sender cannot accept their own sent request
  const senderAcceptAttempt = validateAcceptRivalRequest({
    actorUid: uidA,
    request: req,
    actorBanned: false,
    senderBanned: false,
    actorActiveRivalCount: 0,
    senderActiveRivalCount: 0,
    existingRivalryActive: false,
    blockedEitherWay: false,
  });
  assert.equal(senderAcceptAttempt.ok, false);

  // Recipient can accept valid Pending request
  const receiverAccept = validateAcceptRivalRequest({
    actorUid: uidB,
    request: req,
    actorBanned: false,
    senderBanned: false,
    actorActiveRivalCount: 0,
    senderActiveRivalCount: 0,
    existingRivalryActive: false,
    blockedEitherWay: false,
  });
  assert.equal(receiverAccept.ok, true);
});

test('2. Reject and Cancel checks enforce roles and prevent unauthorized or duplicate actions', () => {
  const uidA = 'uidAlpha00001';
  const uidB = 'uidBeta00002';
  const req = makeRequest(uidA, uidB, 'Pending');

  // Sender cannot reject incoming; Recipient cannot cancel outgoing
  assert.equal(
    validateRejectOrCancelRivalRequest({ actorUid: uidA, request: req, action: 'reject' }).ok,
    false,
  );
  assert.equal(
    validateRejectOrCancelRivalRequest({ actorUid: uidB, request: req, action: 'cancel' }).ok,
    false,
  );

  assert.equal(
    validateRejectOrCancelRivalRequest({ actorUid: uidB, request: req, action: 'reject' }).ok,
    true,
  );
  assert.equal(
    validateRejectOrCancelRivalRequest({ actorUid: uidA, request: req, action: 'cancel' }).ok,
    true,
  );

  // Re-inviting after Rejected is permitted, whereas Pending/Active is blocked
  assert.equal(
    validateSendRivalRequest({
      senderUid: uidA,
      receiverUid: uidB,
      senderEmailVerified: true,
      senderBanned: false,
      receiverExists: true,
      receiverBanned: false,
      senderActiveRivalCount: 0,
      receiverActiveRivalCount: 0,
      existingRivalryActive: false,
      existingRequestStatus: 'Pending',
      blockedBySender: false,
      blockedByReceiver: false,
    }).ok,
    false,
  );

  assert.equal(
    validateSendRivalRequest({
      senderUid: uidA,
      receiverUid: uidB,
      senderEmailVerified: true,
      senderBanned: false,
      receiverExists: true,
      receiverBanned: false,
      senderActiveRivalCount: 0,
      receiverActiveRivalCount: 0,
      existingRivalryActive: false,
      existingRequestStatus: 'Rejected',
      blockedBySender: false,
      blockedByReceiver: false,
    }).ok,
    true,
  );
});

test('3. Hard 3-rival limit, self-rival, duplicate, banned, and block protections', () => {
  const uidA = 'uidAlpha00001';
  const uidB = 'uidBeta00002';

  // Self-rival blocked
  assert.equal(
    validateSendRivalRequest({
      senderUid: uidA,
      receiverUid: uidA,
      senderEmailVerified: true,
      senderBanned: false,
      receiverExists: true,
      receiverBanned: false,
      senderActiveRivalCount: 0,
      receiverActiveRivalCount: 0,
      existingRivalryActive: false,
      blockedBySender: false,
      blockedByReceiver: false,
    }).ok,
    false,
  );

  // Sender at MAX_ACTIVE_RIVALS (3) blocked from 4th request
  assert.equal(MAX_ACTIVE_RIVALS, 3);
  assert.equal(
    validateSendRivalRequest({
      senderUid: uidA,
      receiverUid: uidB,
      senderEmailVerified: true,
      senderBanned: false,
      receiverExists: true,
      receiverBanned: false,
      senderActiveRivalCount: 3,
      receiverActiveRivalCount: 0,
      existingRivalryActive: false,
      blockedBySender: false,
      blockedByReceiver: false,
    }).ok,
    false,
  );

  // Receiver at 3 rivals blocked on both send and accept
  assert.equal(
    validateSendRivalRequest({
      senderUid: uidA,
      receiverUid: uidB,
      senderEmailVerified: true,
      senderBanned: false,
      receiverExists: true,
      receiverBanned: false,
      senderActiveRivalCount: 1,
      receiverActiveRivalCount: 3,
      existingRivalryActive: false,
      blockedBySender: false,
      blockedByReceiver: false,
    }).ok,
    false,
  );

  const req = makeRequest(uidA, uidB, 'Pending');
  assert.equal(
    validateAcceptRivalRequest({
      actorUid: uidB,
      request: req,
      actorBanned: false,
      senderBanned: false,
      actorActiveRivalCount: 3,
      senderActiveRivalCount: 1,
      existingRivalryActive: false,
      blockedEitherWay: false,
    }).ok,
    false,
  );

  // Banned or blocked players cannot create rivalries
  assert.equal(
    validateSendRivalRequest({
      senderUid: uidA,
      receiverUid: uidB,
      senderEmailVerified: true,
      senderBanned: false,
      receiverExists: true,
      receiverBanned: true,
      senderActiveRivalCount: 0,
      receiverActiveRivalCount: 0,
      existingRivalryActive: false,
      blockedBySender: false,
      blockedByReceiver: false,
    }).ok,
    false,
  );

  const blocks: RivalBlockRecord[] = [
    { id: getRivalBlockId(uidB, uidA), blockerUid: uidB, blockedUid: uidA, blockedName: 'Alpha', reason: 'spam' },
  ];
  assert.equal(isPlayerBlocked(blocks, uidA, uidB).anyBlocked, true);
  assert.equal(
    validateAcceptRivalRequest({
      actorUid: uidB,
      request: req,
      actorBanned: false,
      senderBanned: false,
      actorActiveRivalCount: 0,
      senderActiveRivalCount: 0,
      existingRivalryActive: false,
      blockedEitherWay: true,
    }).ok,
    false,
  );

  // Remove authorization check
  const rivalry: RivalRelationship = {
    id: getCanonicalRivalPairId(uidA, uidB),
    userA: uidA,
    userB: uidB,
    participants: [uidA, uidB],
    userAName: 'A',
    userBName: 'B',
    winsA: 1,
    winsB: 0,
    draws: 0,
    totalMatches: 1,
    lastMatchAtMs: 1000,
    status: 'Active',
    createdByRequestId: getCanonicalRivalPairId(uidA, uidB),
  };
  assert.equal(validateRemoveRivalry({ actorUid: 'strangerUid', actorIsAdmin: false, rivalry }).ok, false);
  assert.equal(validateRemoveRivalry({ actorUid: 'strangerUid', actorIsAdmin: true, rivalry }).ok, true);
  assert.equal(validateRemoveRivalry({ actorUid: uidA, actorIsAdmin: false, rivalry }).ok, true);
});

test('4. Strictly verified H2H outcome only derives from Verified shared tournament records', () => {
  const uidA = 'alphaUid01';
  const uidB = 'betaUid02';

  const unverifiedMatch: MatchResultVerification = {
    id: 'tourney_1',
    tournamentId: 'tourney_1',
    tournamentTitle: 'Sunday Scrim',
    seasonId: 'season_1',
    status: 'Pending',
    mvpUserId: uidA,
    mvpIgn: 'Alpha',
    disputeReason: '',
    participants: [
      { userId: uidA, ign: 'Alpha', ffUid: '11111111', placement: 1, wonMatch: true, lostMatch: false, kills: 7, isMvp: true, drDelta: 65 },
      { userId: uidB, ign: 'Beta', ffUid: '22222222', placement: 2, wonMatch: false, lostMatch: false, kills: 4, isMvp: false, drDelta: 40 },
    ],
    processedBy: 'admin_1',
    processedAtMs: 1_700_000_000_000,
  };

  assert.equal(
    evaluateHeadToHeadFromMatch({
      verification: unverifiedMatch,
      userA: uidA,
      userB: uidB,
      userAName: 'Alpha',
      userBName: 'Beta',
    }),
    null,
  );

  const verifiedMatch: MatchResultVerification = { ...unverifiedMatch, status: 'Verified' };
  const h2h = evaluateHeadToHeadFromMatch({
    verification: verifiedMatch,
    userA: uidA,
    userB: uidB,
    userAName: 'Alpha',
    userBName: 'Beta',
  });
  assert.ok(h2h);
  assert.equal(h2h.winnerUid, uidA);
  assert.equal(h2h.outcome, 'A_WIN');
  assert.equal(h2h.placementA, 1);
  assert.equal(h2h.placementB, 2);

  // Tie-break on non-podium placement using kills vs draw
  const tieKillsMatch: MatchResultVerification = {
    ...verifiedMatch,
    id: 'tourney_2',
    tournamentId: 'tourney_2',
    participants: [
      { userId: uidA, ign: 'Alpha', ffUid: '11111111', placement: 0, wonMatch: false, lostMatch: true, kills: 2, isMvp: false, drDelta: 10 },
      { userId: uidB, ign: 'Beta', ffUid: '22222222', placement: 0, wonMatch: false, lostMatch: true, kills: 5, isMvp: false, drDelta: 10 },
    ],
  };
  const h2hKills = evaluateHeadToHeadFromMatch({
    verification: tieKillsMatch,
    userA: uidA,
    userB: uidB,
    userAName: 'Alpha',
    userBName: 'Beta',
  });
  assert.ok(h2hKills);
  assert.equal(h2hKills.winnerUid, uidB);
  assert.equal(h2hKills.outcome, 'B_WIN');

  const drawMatch: MatchResultVerification = {
    ...tieKillsMatch,
    participants: [
      { userId: uidA, ign: 'Alpha', ffUid: '11111111', placement: 0, wonMatch: false, lostMatch: true, kills: 3, isMvp: false, drDelta: 10 },
      { userId: uidB, ign: 'Beta', ffUid: '22222222', placement: 0, wonMatch: false, lostMatch: true, kills: 3, isMvp: false, drDelta: 10 },
    ],
  };
  const h2hDraw = evaluateHeadToHeadFromMatch({
    verification: drawMatch,
    userA: uidA,
    userB: uidB,
    userAName: 'Alpha',
    userBName: 'Beta',
  });
  assert.ok(h2hDraw);
  assert.equal(h2hDraw.winnerUid, 'DRAW');
  assert.equal(h2hDraw.outcome, 'DRAW');
});

test('5. Rival comparison distinguishes Unavailable stats cleanly from real 0', () => {
  const selfZero = makeRankProfile('uidSelf', 0, {
    verifiedWins: 0,
    verifiedTournaments: 0,
    seasonDr: 0,
  });

  const rowsVsUnavailable = buildRivalComparison(selfZero, null);
  const drRow = rowsVsUnavailable.find((r) => r.key === 'dr');
  const winsRow = rowsVsUnavailable.find((r) => r.key === 'verifiedWins');
  const winRateRow = rowsVsUnavailable.find((r) => r.key === 'winRate');

  assert.equal(drRow?.selfDisplay, '0 DR');
  assert.equal(drRow?.selfUnavailable, false);
  assert.equal(drRow?.rivalDisplay, 'Unavailable');
  assert.equal(drRow?.rivalUnavailable, true);
  assert.equal(drRow?.advantage, 'unavailable');

  assert.equal(winsRow?.selfDisplay, '0');
  assert.equal(winsRow?.selfUnavailable, false);
  assert.equal(winsRow?.rivalDisplay, 'Unavailable');
  assert.equal(winsRow?.rivalUnavailable, true);

  // 0 tournaments -> Win rate is Unavailable rather than misleading 0%
  assert.equal(winRateRow?.selfDisplay, 'Unavailable');
  assert.equal(winRateRow?.selfUnavailable, true);
});

test('6. Rival leaderboard ranking, player search matching, and exclusion of banned/blocked players', () => {
  const pA = makeRankProfile('alphaUid01', 2600);
  const pB = makeRankProfile('betaUid02', 1800);
  const pC = makeRankProfile('bannedUid03', 3500, { isBanned: true });
  const pD = makeRankProfile('blockedUid04', 2200);

  const rivalries: RivalRelationship[] = [
    {
      id: getCanonicalRivalPairId(pA.uid, pB.uid),
      userA: pA.uid,
      userB: pB.uid,
      participants: [pA.uid, pB.uid],
      userAName: 'Alpha',
      userBName: 'Beta',
      winsA: 2,
      winsB: 0,
      draws: 0,
      totalMatches: 2,
      lastMatchAtMs: 2000,
      status: 'Active',
      createdByRequestId: getCanonicalRivalPairId(pA.uid, pB.uid),
    },
    {
      id: getCanonicalRivalPairId(pC.uid, pD.uid),
      userA: pC.uid,
      userB: pD.uid,
      participants: [pC.uid, pD.uid],
      userAName: 'Banned',
      userBName: 'Blocked',
      winsA: 5,
      winsB: 0,
      draws: 0,
      totalMatches: 5,
      lastMatchAtMs: 2500,
      status: 'Active',
      createdByRequestId: getCanonicalRivalPairId(pC.uid, pD.uid),
    },
  ];

  const matchRecords: RivalMatchRecord[] = [
    {
      id: 'm1',
      tournamentId: 't1',
      tournamentTitle: 'Clash 1',
      seasonId: 'season_1',
      pairId: rivalries[0].id,
      userA: pA.uid,
      userB: pB.uid,
      participants: [pA.uid, pB.uid],
      userAName: 'Alpha',
      userBName: 'Beta',
      placementA: 1,
      placementB: 3,
      killsA: 6,
      killsB: 2,
      winnerUid: pA.uid,
      outcome: 'A_WIN',
      status: 'Verified',
      verifiedBy: 'admin_1',
      processedAtMs: 1500,
    },
  ];

  const leaderboard = buildRivalLeaderboard({
    rankProfiles: [pA, pB, pC, pD],
    rivalries,
    matchRecords,
    blockedUids: new Set([pD.uid]),
  });

  assert.equal(leaderboard.some((e) => e.uid === pC.uid), false);
  assert.equal(leaderboard.some((e) => e.uid === pD.uid), false);
  assert.equal(leaderboard[0]?.uid, pA.uid);
  assert.equal(
    leaderboard[0]?.rivalryScore,
    computeRivalryScore({ verifiedH2hWins: 1, verifiedH2hDraws: 0, dr: 2600, activeRivalCount: 1 }),
  );

  // Player search by @username, IGN, and DeeNex Player Code
  const dir = {
    uid: 'uidPlayerAlpha001122334455',
    username: 'ghostsniper',
    ign: 'DNX_Ghost',
    displayName: 'Ghost Gamer',
    playerCode: getDeeNexPlayerCode('uidPlayerAlpha001122334455'),
  };
  assert.equal(matchPlayerSearchQuery('@ghostsniper', dir), true);
  assert.equal(matchPlayerSearchQuery('UIDPLAYERA', dir), true);
  assert.equal(matchPlayerSearchQuery('dnx_ghost', dir), true);
  assert.equal(matchPlayerSearchQuery('nonexistent', dir), false);
});

test('7. Firestore security rules enforce rival limits, H2H write protection, blocks, and reports', () => {
  const rules = fs.readFileSync(path.join(process.cwd(), 'firestore.rules'), 'utf8');

  for (const coll of [
    'match /rival_rosters/{userId}',
    'match /rival_requests/{requestId}',
    'match /rivalries/{pairId}',
    'match /rival_match_records/{recordId}',
    'match /rival_blocks/{blockId}',
    'match /rival_reports/{reportId}',
  ]) {
    assert.ok(rules.includes(coll), `Missing security rule block: ${coll}`);
  }

  // Hard 3 active rival limit enforced in rules
  assert.ok(rules.includes('activeCount <= 3'));
  assert.ok(rules.includes('activeCount < 3'));

  // Rivalries H2H counters strictly initialized to 0 and only admin can update H2H counters
  assert.ok(rules.includes('incoming().winsA == 0'));
  assert.ok(rules.includes('incoming().winsB == 0'));
  assert.ok(rules.includes('incoming().totalMatches == 0'));
  assert.ok(rules.includes('allow update: if isAdmin() &&'));

  // Verified H2H match records strictly Admin/Server-created and backed by match_verifications
  assert.ok(rules.includes('exists(/databases/$(database)/documents/match_verifications/$(incoming().tournamentId))'));

  // Block rules disallow update and check pair blocking before requests/accepts
  assert.ok(rules.includes('isBlockedPair('));
});
