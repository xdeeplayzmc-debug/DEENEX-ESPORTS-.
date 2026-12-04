import {
  MatchParticipantRatingPayload,
  MatchResultVerification,
  PlayerDirectoryEntry,
  RankDivision,
  RankProfile,
  RankTier,
  RivalBlockRecord,
  RivalComparisonRow,
  RivalLeaderboardEntry,
  RivalMatchOutcome,
  RivalMatchRecord,
  RivalRelationship,
  RivalRequest,
} from '../types';
import { compareRanks, formatRankName, getTierOrder } from './rankEngine';

export const MAX_ACTIVE_RIVALS = 3;

export function getDeeNexPlayerCode(uid: string): string {
  return (uid || '').trim().slice(0, 10).toUpperCase();
}

export function getCanonicalRivalPairId(uid1: string, uid2: string): string {
  const a = (uid1 || '').trim();
  const b = (uid2 || '').trim();
  if (!a || !b) return '';
  return a < b ? `${a}__${b}` : `${b}__${a}`;
}

export function getSortedRivalPair(uid1: string, uid2: string): { userA: string; userB: string; pairId: string } {
  const a = (uid1 || '').trim();
  const b = (uid2 || '').trim();
  const userA = a < b ? a : b;
  const userB = a < b ? b : a;
  return { userA, userB, pairId: userA && userB ? `${userA}__${userB}` : '' };
}

export function getRivalBlockId(blockerUid: string, blockedUid: string): string {
  const blocker = (blockerUid || '').trim();
  const blocked = (blockedUid || '').trim();
  if (!blocker || !blocked) return '';
  return `${blocker}__${blocked}`;
}

export interface RivalValidationResult {
  ok: boolean;
  reason?: string;
}

export function validateSendRivalRequest(params: {
  senderUid: string;
  receiverUid: string;
  senderEmailVerified: boolean;
  senderBanned: boolean;
  receiverExists: boolean;
  receiverBanned: boolean;
  senderActiveRivalCount: number;
  receiverActiveRivalCount: number;
  existingRivalryActive: boolean;
  existingRequestStatus?: RivalRequest['status'] | null;
  blockedBySender: boolean;
  blockedByReceiver: boolean;
}): RivalValidationResult {
  if (!params.senderUid || !params.senderEmailVerified) {
    return { ok: false, reason: 'Verified DeeNex sign-in is required to send rival requests.' };
  }
  if (!params.receiverUid || params.senderUid === params.receiverUid) {
    return { ok: false, reason: 'You cannot add yourself as a rival.' };
  }
  if (params.senderBanned) {
    return { ok: false, reason: 'Suspended accounts cannot initiate rival requests.' };
  }
  if (!params.receiverExists) {
    return { ok: false, reason: 'Target player account was not found.' };
  }
  if (params.receiverBanned) {
    return { ok: false, reason: 'This player account is currently suspended and ineligible for rivalries.' };
  }
  if (params.blockedBySender) {
    return { ok: false, reason: 'You have blocked this player. Unblock them first to send a request.' };
  }
  if (params.blockedByReceiver) {
    return { ok: false, reason: 'Unable to send rival request because of privacy/block settings.' };
  }
  if (params.existingRivalryActive) {
    return { ok: false, reason: 'You are already active rivals with this player.' };
  }
  if (params.existingRequestStatus === 'Pending') {
    return { ok: false, reason: 'A rival request between you and this player is already pending.' };
  }
  if (params.senderActiveRivalCount >= MAX_ACTIVE_RIVALS) {
    return {
      ok: false,
      reason: `You already have the maximum of ${MAX_ACTIVE_RIVALS} active rivals. Remove one before sending a new request.`,
    };
  }
  if (params.receiverActiveRivalCount >= MAX_ACTIVE_RIVALS) {
    return {
      ok: false,
      reason: `This player already has ${MAX_ACTIVE_RIVALS}/${MAX_ACTIVE_RIVALS} active rivals.`,
    };
  }
  return { ok: true };
}

export function validateAcceptRivalRequest(params: {
  actorUid: string;
  request: RivalRequest | null;
  actorBanned: boolean;
  senderBanned: boolean;
  actorActiveRivalCount: number;
  senderActiveRivalCount: number;
  existingRivalryActive: boolean;
  blockedEitherWay: boolean;
}): RivalValidationResult {
  if (!params.actorUid || !params.request) {
    return { ok: false, reason: 'Rival request not found.' };
  }
  if (params.request.receiverUid !== params.actorUid) {
    return { ok: false, reason: 'Only the recipient of a rival request can accept it.' };
  }
  if (params.request.status !== 'Pending') {
    return { ok: false, reason: `This rival request is already ${params.request.status.toLowerCase()}.` };
  }
  if (params.actorBanned || params.senderBanned) {
    return { ok: false, reason: 'Suspended accounts cannot form active rivalries.' };
  }
  if (params.blockedEitherWay) {
    return { ok: false, reason: 'Rival request cannot be accepted while a block is active.' };
  }
  if (params.existingRivalryActive) {
    return { ok: false, reason: 'Duplicate rivalry blocked: you are already active rivals.' };
  }
  if (params.actorActiveRivalCount >= MAX_ACTIVE_RIVALS) {
    return {
      ok: false,
      reason: `You already have ${MAX_ACTIVE_RIVALS}/${MAX_ACTIVE_RIVALS} active rivals. Remove one to accept.`,
    };
  }
  if (params.senderActiveRivalCount >= MAX_ACTIVE_RIVALS) {
    return {
      ok: false,
      reason: `Sender already reached the maximum of ${MAX_ACTIVE_RIVALS} active rivals.`,
    };
  }
  return { ok: true };
}

export function validateRejectOrCancelRivalRequest(params: {
  actorUid: string;
  request: RivalRequest | null;
  action: 'reject' | 'cancel';
}): RivalValidationResult {
  if (!params.actorUid || !params.request) {
    return { ok: false, reason: 'Rival request not found.' };
  }
  if (params.request.status !== 'Pending') {
    return { ok: false, reason: `Request is already ${params.request.status.toLowerCase()}.` };
  }
  if (params.action === 'reject' && params.request.receiverUid !== params.actorUid) {
    return { ok: false, reason: 'Only the recipient can reject an incoming rival request.' };
  }
  if (params.action === 'cancel' && params.request.senderUid !== params.actorUid) {
    return { ok: false, reason: 'Only the sender can cancel a pending rival request.' };
  }
  return { ok: true };
}

export function validateRemoveRivalry(params: {
  actorUid: string;
  actorIsAdmin?: boolean;
  rivalry: RivalRelationship | null;
}): RivalValidationResult {
  if (!params.actorUid || !params.rivalry) {
    return { ok: false, reason: 'Rivalry relationship not found.' };
  }
  if (!params.actorIsAdmin && !params.rivalry.participants.includes(params.actorUid)) {
    return { ok: false, reason: 'Unauthorized: you are not part of this rivalry.' };
  }
  return { ok: true };
}

export function isPlayerBlocked(
  blocks: RivalBlockRecord[],
  uid1: string,
  uid2: string,
): { blockedBy1: boolean; blockedBy2: boolean; anyBlocked: boolean } {
  const blockedBy1 = blocks.some((b) => b.blockerUid === uid1 && b.blockedUid === uid2);
  const blockedBy2 = blocks.some((b) => b.blockerUid === uid2 && b.blockedUid === uid1);
  return {
    blockedBy1,
    blockedBy2,
    anyBlocked: blockedBy1 || blockedBy2,
  };
}

/**
 * Computes deterministic, verified Head-to-Head match outcome ONLY from an admin-verified tournament record
 * where both rivals genuinely participated. Never generates synthetic matches.
 */
export function evaluateHeadToHeadFromMatch(params: {
  verification: MatchResultVerification;
  userA: string;
  userB: string;
  userAName: string;
  userBName: string;
}): RivalMatchRecord | null {
  const { verification, userA, userB, userAName, userBName } = params;
  if (verification.status !== 'Verified') return null;
  if (!userA || !userB || userA === userB) return null;

  const partA = verification.participants.find((p) => p.userId === userA);
  const partB = verification.participants.find((p) => p.userId === userB);
  if (!partA || !partB) return null;

  const { userA: sortedA, userB: sortedB, pairId } = getSortedRivalPair(userA, userB);
  const recordA = sortedA === userA ? partA : partB;
  const recordB = sortedA === userA ? partB : partA;
  const nameA = sortedA === userA ? userAName : userBName;
  const nameB = sortedA === userA ? userBName : userAName;

  const rankScore = (p: MatchParticipantRatingPayload): number => {
    if (p.placement === 1) return 1;
    if (p.placement === 2) return 2;
    if (p.placement === 3) return 3;
    if (p.placement > 3) return p.placement;
    if (p.wonMatch && !p.lostMatch) return 4;
    if (!p.lostMatch) return 10;
    return 50;
  };

  const scoreA = rankScore(recordA);
  const scoreB = rankScore(recordB);

  let outcome: RivalMatchOutcome = 'DRAW';
  let winnerUid = 'DRAW';

  if (scoreA < scoreB) {
    outcome = 'A_WIN';
    winnerUid = sortedA;
  } else if (scoreB < scoreA) {
    outcome = 'B_WIN';
    winnerUid = sortedB;
  } else if (scoreA === scoreB) {
    // Same non-podium participation tier: compare kills if both recorded verified kills, else Draw
    const killsA = Math.max(0, Math.trunc(recordA.kills || 0));
    const killsB = Math.max(0, Math.trunc(recordB.kills || 0));
    if (killsA > killsB) {
      outcome = 'A_WIN';
      winnerUid = sortedA;
    } else if (killsB > killsA) {
      outcome = 'B_WIN';
      winnerUid = sortedB;
    } else {
      outcome = 'DRAW';
      winnerUid = 'DRAW';
    }
  }

  return {
    id: `${verification.tournamentId}__${pairId}`.slice(0, 128),
    tournamentId: verification.tournamentId,
    tournamentTitle: verification.tournamentTitle,
    seasonId: verification.seasonId,
    pairId,
    userA: sortedA,
    userB: sortedB,
    participants: [sortedA, sortedB],
    userAName: nameA,
    userBName: nameB,
    placementA: Math.max(0, Math.trunc(recordA.placement || 0)),
    placementB: Math.max(0, Math.trunc(recordB.placement || 0)),
    killsA: Math.max(0, Math.trunc(recordA.kills || 0)),
    killsB: Math.max(0, Math.trunc(recordB.kills || 0)),
    winnerUid,
    outcome,
    status: 'Verified',
    verifiedBy: verification.processedBy,
    processedAtMs: verification.processedAtMs || Date.now(),
  };
}

export function computeRankScoreForCompare(profile: RankProfile | null | undefined): number | null {
  if (!profile) return null;
  const tierIdx = getTierOrder(profile.tier);
  const divOrder: Record<RankDivision, number> = { '': 6, I: 5, II: 4, III: 3, IV: 2, V: 1 };
  return tierIdx * 100000 + (divOrder[profile.division] || 0) * 10000 + Math.max(0, profile.dr || 0);
}

/**
 * Compares two competitive profiles cleanly while explicitly distinguishing unavailable stats from zero (0).
 */
export function buildRivalComparison(
  selfRank: RankProfile | null | undefined,
  rivalRank: RankProfile | null | undefined,
): RivalComparisonRow[] {
  const numAdvantage = (a: number | null, b: number | null): RivalComparisonRow['advantage'] => {
    if (a === null || b === null) return 'unavailable';
    if (a > b) return 'self';
    if (b > a) return 'rival';
    return 'tie';
  };

  const selfTierDisp = selfRank
    ? formatRankName(selfRank.tier, selfRank.division, selfRank.legendRankPosition)
    : 'Unavailable';
  const rivalTierDisp = rivalRank
    ? formatRankName(rivalRank.tier, rivalRank.division, rivalRank.legendRankPosition)
    : 'Unavailable';

  let rankAdv: RivalComparisonRow['advantage'] = 'unavailable';
  if (selfRank && rivalRank) {
    const cmp = compareRanks(
      { tier: selfRank.tier, division: selfRank.division, dr: selfRank.dr },
      { tier: rivalRank.tier, division: rivalRank.division, dr: rivalRank.dr },
    );
    rankAdv = cmp > 0 ? 'self' : cmp < 0 ? 'rival' : 'tie';
  }

  const selfDr = selfRank ? selfRank.dr : null;
  const rivalDr = rivalRank ? rivalRank.dr : null;

  const selfWins = selfRank ? selfRank.verifiedWins : null;
  const rivalWins = rivalRank ? rivalRank.verifiedWins : null;

  const selfMatches = selfRank ? selfRank.verifiedTournaments : null;
  const rivalMatches = rivalRank ? rivalRank.verifiedTournaments : null;

  const selfWinPct =
    selfRank && selfRank.verifiedTournaments > 0
      ? Math.round((selfRank.verifiedWins / selfRank.verifiedTournaments) * 1000) / 10
      : null;
  const rivalWinPct =
    rivalRank && rivalRank.verifiedTournaments > 0
      ? Math.round((rivalRank.verifiedWins / rivalRank.verifiedTournaments) * 1000) / 10
      : null;

  const selfSeasonDr = selfRank && typeof selfRank.seasonDr === 'number' ? selfRank.seasonDr : null;
  const rivalSeasonDr = rivalRank && typeof rivalRank.seasonDr === 'number' ? rivalRank.seasonDr : null;

  const selfHighestScore =
    selfRank && selfRank.highestTier
      ? compareRanks(
          { tier: selfRank.highestTier, division: selfRank.highestDivision, dr: selfRank.highestDr },
          { tier: 'IRON', division: 'V', dr: 0 },
        )
      : null;
  const rivalHighestScore =
    rivalRank && rivalRank.highestTier
      ? compareRanks(
          { tier: rivalRank.highestTier, division: rivalRank.highestDivision, dr: rivalRank.highestDr },
          { tier: 'IRON', division: 'V', dr: 0 },
        )
      : null;

  let peakAdv: RivalComparisonRow['advantage'] = 'unavailable';
  if (selfRank && rivalRank && selfHighestScore !== null && rivalHighestScore !== null) {
    const cmp = compareRanks(
      { tier: selfRank.highestTier, division: selfRank.highestDivision, dr: selfRank.highestDr },
      { tier: rivalRank.highestTier, division: rivalRank.highestDivision, dr: rivalRank.highestDr },
    );
    peakAdv = cmp > 0 ? 'self' : cmp < 0 ? 'rival' : 'tie';
  }

  return [
    {
      key: 'currentRank',
      label: 'Current Rank',
      selfDisplay: selfTierDisp,
      rivalDisplay: rivalTierDisp,
      selfUnavailable: !selfRank,
      rivalUnavailable: !rivalRank,
      advantage: rankAdv,
    },
    {
      key: 'dr',
      label: 'DeeNex Rating (DR)',
      selfDisplay: selfDr !== null ? `${selfDr.toLocaleString()} DR` : 'Unavailable',
      rivalDisplay: rivalDr !== null ? `${rivalDr.toLocaleString()} DR` : 'Unavailable',
      selfUnavailable: selfDr === null,
      rivalUnavailable: rivalDr === null,
      advantage: numAdvantage(selfDr, rivalDr),
    },
    {
      key: 'verifiedWins',
      label: 'Total Verified Wins',
      selfDisplay: selfWins !== null ? `${selfWins}` : 'Unavailable',
      rivalDisplay: rivalWins !== null ? `${rivalWins}` : 'Unavailable',
      selfUnavailable: selfWins === null,
      rivalUnavailable: rivalWins === null,
      advantage: numAdvantage(selfWins, rivalWins),
    },
    {
      key: 'verifiedTournaments',
      label: 'Completed Verified Matches',
      selfDisplay: selfMatches !== null ? `${selfMatches}` : 'Unavailable',
      rivalDisplay: rivalMatches !== null ? `${rivalMatches}` : 'Unavailable',
      selfUnavailable: selfMatches === null,
      rivalUnavailable: rivalMatches === null,
      advantage: numAdvantage(selfMatches, rivalMatches),
    },
    {
      key: 'winRate',
      label: 'Tournament Win Rate',
      selfDisplay: selfWinPct !== null ? `${selfWinPct}%` : 'Unavailable',
      rivalDisplay: rivalWinPct !== null ? `${rivalWinPct}%` : 'Unavailable',
      selfUnavailable: selfWinPct === null,
      rivalUnavailable: rivalWinPct === null,
      advantage: numAdvantage(selfWinPct, rivalWinPct),
    },
    {
      key: 'seasonPerformance',
      label: 'Current Season DR',
      selfDisplay: selfSeasonDr !== null ? `${selfSeasonDr.toLocaleString()} DR` : 'Unavailable',
      rivalDisplay: rivalSeasonDr !== null ? `${rivalSeasonDr.toLocaleString()} DR` : 'Unavailable',
      selfUnavailable: selfSeasonDr === null,
      rivalUnavailable: rivalSeasonDr === null,
      advantage: numAdvantage(selfSeasonDr, rivalSeasonDr),
    },
    {
      key: 'highestRank',
      label: 'Highest Achieved Rank',
      selfDisplay: selfRank
        ? `${formatRankName(selfRank.highestTier, selfRank.highestDivision)} (${selfRank.highestDr.toLocaleString()} DR)`
        : 'Unavailable',
      rivalDisplay: rivalRank
        ? `${formatRankName(rivalRank.highestTier, rivalRank.highestDivision)} (${rivalRank.highestDr.toLocaleString()} DR)`
        : 'Unavailable',
      selfUnavailable: !selfRank,
      rivalUnavailable: !rivalRank,
      advantage: peakAdv,
    },
  ];
}

export function computeRivalryScore(params: {
  verifiedH2hWins: number;
  verifiedH2hDraws: number;
  dr: number;
  activeRivalCount: number;
}): number {
  const wins = Math.max(0, Math.trunc(params.verifiedH2hWins || 0));
  const draws = Math.max(0, Math.trunc(params.verifiedH2hDraws || 0));
  const dr = Math.max(0, Math.trunc(params.dr || 0));
  const activeBonus = params.activeRivalCount > 0 ? 50 : 0;
  return wins * 250 + draws * 75 + Math.round(dr * 0.25) + activeBonus;
}

export function buildRivalLeaderboard(params: {
  rankProfiles: RankProfile[];
  rivalries: RivalRelationship[];
  matchRecords: RivalMatchRecord[];
  blockedUids?: Set<string>;
}): RivalLeaderboardEntry[] {
  const { rankProfiles, rivalries, matchRecords, blockedUids } = params;
  const activeCountByUid = new Map<string, number>();
  const h2hWinsByUid = new Map<string, number>();
  const h2hDrawsByUid = new Map<string, number>();
  const h2hTotalByUid = new Map<string, number>();
  const directoryNames = new Map<string, string>();

  for (const r of rivalries) {
    if (r.status !== 'Active') continue;
    activeCountByUid.set(r.userA, (activeCountByUid.get(r.userA) || 0) + 1);
    activeCountByUid.set(r.userB, (activeCountByUid.get(r.userB) || 0) + 1);
    directoryNames.set(r.userA, r.userAName);
    directoryNames.set(r.userB, r.userBName);
  }

  for (const m of matchRecords) {
    if (m.status !== 'Verified') continue;
    h2hTotalByUid.set(m.userA, (h2hTotalByUid.get(m.userA) || 0) + 1);
    h2hTotalByUid.set(m.userB, (h2hTotalByUid.get(m.userB) || 0) + 1);
    if (m.outcome === 'A_WIN') {
      h2hWinsByUid.set(m.userA, (h2hWinsByUid.get(m.userA) || 0) + 1);
    } else if (m.outcome === 'B_WIN') {
      h2hWinsByUid.set(m.userB, (h2hWinsByUid.get(m.userB) || 0) + 1);
    } else if (m.outcome === 'DRAW') {
      h2hDrawsByUid.set(m.userA, (h2hDrawsByUid.get(m.userA) || 0) + 1);
      h2hDrawsByUid.set(m.userB, (h2hDrawsByUid.get(m.userB) || 0) + 1);
    }
  }

  const profileByUid = new Map<string, RankProfile>();
  for (const rp of rankProfiles) {
    profileByUid.set(rp.uid, rp);
  }

  const candidateUids = new Set<string>();
  for (const uid of activeCountByUid.keys()) candidateUids.add(uid);
  for (const uid of h2hTotalByUid.keys()) candidateUids.add(uid);

  const entries: RivalLeaderboardEntry[] = [];
  for (const uid of candidateUids) {
    if (blockedUids?.has(uid)) continue;
    const rp = profileByUid.get(uid);
    if (rp?.isBanned) continue;

    const activeCount = activeCountByUid.get(uid) || 0;
    const verifiedH2hWins = h2hWinsByUid.get(uid) || 0;
    const verifiedH2hDraws = h2hDrawsByUid.get(uid) || 0;
    const verifiedH2hMatches = h2hTotalByUid.get(uid) || 0;
    const dr = rp ? rp.dr : null;

    const score = computeRivalryScore({
      verifiedH2hWins,
      verifiedH2hDraws,
      dr: dr || 0,
      activeRivalCount: activeCount,
    });

    entries.push({
      uid,
      displayName: rp?.displayName || directoryNames.get(uid) || 'Arena Player',
      ign: rp?.ign || '',
      username: rp?.username || '',
      photoURL: rp?.photoURL || '',
      playerCode: getDeeNexPlayerCode(uid),
      tier: rp ? rp.tier : null,
      division: rp ? rp.division : '',
      dr,
      rivalryScore: score,
      verifiedH2hWins,
      verifiedH2hMatches,
      activeRivalCount: activeCount,
      activeRivalryStatus: activeCount > 0 ? 'Active' : 'Available',
    });
  }

  return entries.sort((a, b) => {
    if (b.rivalryScore !== a.rivalryScore) return b.rivalryScore - a.rivalryScore;
    if (b.verifiedH2hWins !== a.verifiedH2hWins) return b.verifiedH2hWins - a.verifiedH2hWins;
    return (b.dr ?? -1) - (a.dr ?? -1);
  });
}

export function matchPlayerSearchQuery(
  queryRaw: string,
  candidate: Pick<PlayerDirectoryEntry, 'uid' | 'username' | 'ign' | 'displayName' | 'playerCode'>,
): boolean {
  const q = (queryRaw || '').trim().replace(/^@+/, '').toLowerCase();
  if (!q) return false;
  const code = (candidate.playerCode || getDeeNexPlayerCode(candidate.uid)).toLowerCase();
  return (
    candidate.uid.toLowerCase() === q ||
    code === q ||
    code.startsWith(q) ||
    (candidate.username || '').toLowerCase() === q ||
    (candidate.username || '').toLowerCase().includes(q) ||
    (candidate.ign || '').toLowerCase().includes(q) ||
    (candidate.displayName || '').toLowerCase().includes(q)
  );
}
