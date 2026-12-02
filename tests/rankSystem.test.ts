import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_RANK_CONFIG,
  RANK_TIERS,
  applySeasonSoftResetToProfile,
  buildInitialRankProfile,
  calculateParticipantDrDelta,
  calculateSeasonSoftResetDr,
  canGrantLegendException,
  canModifyCompetitiveRating,
  computeStandingsWithLegendCap,
  formatRankName,
  getDivisionProgress,
  getMonthKey,
  getUnlockedCosmeticsForTier,
  getWeekKey,
  isDuplicateRatingKey,
  resolveRankFromDr,
  sortLeaderboardProfiles,
} from '../src/utils/rankEngine';
import { RankProfile } from '../src/types';

function makePlayer(
  uid: string,
  dr: number,
  overrides: Partial<RankProfile> = {},
): RankProfile {
  const base = buildInitialRankProfile({
    uid,
    displayName: `Player ${uid}`,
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

test('1. All 10 rank tiers and V-IV-III-II-I divisions resolve accurately across thresholds', () => {
  assert.equal(RANK_TIERS.length, 10);

  const cases: Array<[number, boolean, string]> = [
    [0, false, 'IRON V'],
    [99, false, 'IRON V'],
    [100, false, 'IRON IV'],
    [250, false, 'IRON III'],
    [350, false, 'IRON II'],
    [499, false, 'IRON I'],
    [500, false, 'BRONZE V'],
    [1000, false, 'SILVER V'],
    [1500, false, 'GOLD V'],
    [2000, false, 'PLATINUM V'],
    [2500, false, 'DIAMOND V'],
    [3000, false, 'MASTER V'],
    [3500, false, 'GRANDMASTER V'],
    [4000, false, 'CHALLENGER V'],
    [4499, false, 'CHALLENGER I'],
    // Above 4499 without Top-100 active eligibility stays CHALLENGER I
    [4600, false, 'CHALLENGER I'],
    // Eligible Top-100 resolves to DEENEX LEGEND
    [4500, true, 'DEENEX LEGEND'],
  ];

  for (const [dr, qualifyForLegend, expected] of cases) {
    const resolved = resolveRankFromDr(dr, { qualifyForLegend });
    assert.equal(formatRankName(resolved.tier, resolved.division), expected);
  }

  const prog = getDivisionProgress(1640, 'GOLD', 'IV');
  assert.equal(prog.currentBandMin, 1600);
  assert.equal(prog.nextMilestoneDr, 1700);
  assert.equal(prog.drToNext, 60);
  assert.equal(prog.nextLabel, 'GOLD III');
});

test('2. DEENEX LEGEND is strictly capped to Top 100 eligible active players and blocks unauthorized exceptions', () => {
  const nowMs = 1_700_000_000_000;
  const players: RankProfile[] = [];

  // 105 eligible players with DR >= 4500
  for (let i = 1; i <= 105; i += 1) {
    players.push(
      makePlayer(`p_${String(i).padStart(3, '0')}`, 5000 - i, {
        verifiedTournaments: 5,
        verifiedWins: 2,
        lastMatchVerifiedAtMs: nowMs - 60_000,
      }),
    );
  }

  // High-DR inactive/ineligible player (< min tournaments & stale activity)
  players.push(
    makePlayer('p_ineligible', 6000, {
      verifiedTournaments: 1,
      lastMatchVerifiedAtMs: nowMs - 90 * 24 * 60 * 60 * 1000,
    }),
  );

  // High-DR banned player
  players.push(
    makePlayer('p_banned', 6500, {
      verifiedTournaments: 10,
      isBanned: true,
      lastMatchVerifiedAtMs: nowMs - 10_000,
    }),
  );

  const ranked = computeStandingsWithLegendCap(players, DEFAULT_RANK_CONFIG, nowMs);
  const legends = ranked.filter((p) => p.tier === 'DEENEX_LEGEND');
  assert.equal(legends.length, 100);
  assert.equal(ranked.find((p) => p.uid === 'p_001')?.legendRankPosition, 1);
  assert.equal(ranked.find((p) => p.uid === 'p_100')?.legendRankPosition, 100);
  assert.equal(ranked.find((p) => p.uid === 'p_101')?.tier, 'CHALLENGER');
  assert.equal(ranked.find((p) => p.uid === 'p_101')?.legendRankPosition, 0);
  assert.equal(ranked.find((p) => p.uid === 'p_ineligible')?.tier, 'CHALLENGER');
  assert.equal(ranked.find((p) => p.uid === 'p_banned')?.tier, 'CHALLENGER');

  // Cannot grant Legend exception without meeting DR, min tournaments, admin authority, and audit reason
  const lowDrDenied = canGrantLegendException({
    actorIsAdmin: true,
    profile: { dr: 4100, verifiedTournaments: 5, isBanned: false },
    auditReason: 'Returning tournament champion exception',
  });
  assert.equal(lowDrDenied.ok, false);

  const playerDenied = canGrantLegendException({
    actorIsAdmin: false,
    profile: { dr: 4600, verifiedTournaments: 5, isBanned: false },
    auditReason: 'Self promote attempt',
  });
  assert.equal(playerDenied.ok, false);

  const shortReasonDenied = canGrantLegendException({
    actorIsAdmin: true,
    profile: { dr: 4600, verifiedTournaments: 5, isBanned: false },
    auditReason: 'ok',
  });
  assert.equal(shortReasonDenied.ok, false);

  const validException = canGrantLegendException({
    actorIsAdmin: true,
    profile: { dr: 4600, verifiedTournaments: 5, isBanned: false },
    auditReason: 'Verified scrim activity recovery within season window',
  });
  assert.equal(validException.ok, true);
});

test('3. Rating engine blocks non-admin writes, disputed/invalidated matches, and duplicate processing', () => {
  assert.equal(
    canModifyCompetitiveRating({ actorIsAdmin: false, verificationStatus: 'Verified' }).ok,
    false,
  );
  assert.equal(
    canModifyCompetitiveRating({ actorIsAdmin: true, verificationStatus: 'Disputed' }).ok,
    false,
  );
  assert.equal(
    canModifyCompetitiveRating({ actorIsAdmin: true, verificationStatus: 'Invalidated' }).ok,
    false,
  );
  assert.equal(
    canModifyCompetitiveRating({ actorIsAdmin: true, verificationStatus: 'Verified' }).ok,
    true,
  );

  const processedKeys = new Set<string>(['RANK_TOURN_101_USER_A']);
  assert.equal(isDuplicateRatingKey(processedKeys, 'RANK_TOURN_101_USER_A'), true);
  assert.equal(isDuplicateRatingKey(processedKeys, 'RANK_TOURN_101_USER_B'), false);
  assert.equal(isDuplicateRatingKey(processedKeys, ''), true);

  const mvpChampionDelta = calculateParticipantDrDelta({
    placement: 1,
    wonMatch: true,
    lostMatch: false,
    kills: 8,
    isMvp: true,
  });
  // 85 (1st) + 20 (win) + 16 (8*2 kills) + 15 (MVP) = 136
  assert.equal(mvpChampionDelta, 136);

  const lossDelta = calculateParticipantDrDelta({
    placement: 0,
    wonMatch: false,
    lostMatch: true,
    kills: 0,
    isMvp: false,
  });
  assert.equal(lossDelta, DEFAULT_RANK_CONFIG.verifiedLossDelta);
});

test('4. Cosmetics unlock strictly by tier order and Season Soft Reset preserves lifetime history', () => {
  const goldCosmetics = getUnlockedCosmeticsForTier('GOLD');
  assert.ok(goldCosmetics.unlockedFrames.includes('frame_gold_aureole'));
  assert.equal(goldCosmetics.unlockedFrames.includes('frame_legend_imperial'), false);

  const apexPlayer = makePlayer('p_apex', 4200, {
    verifiedTournaments: 12,
    verifiedWins: 4,
    verifiedMvps: 2,
    lifetimeTournaments: 25,
    lifetimeWins: 9,
    lifetimeMvps: 5,
    highestDr: 4620,
    highestTier: 'DEENEX_LEGEND',
    highestDivision: '',
  });

  const expectedResetDr = calculateSeasonSoftResetDr(4200, DEFAULT_RANK_CONFIG);
  assert.equal(expectedResetDr, Math.round(450 + (4200 - 450) * 0.55));

  const nextSeason = applySeasonSoftResetToProfile(
    apexPlayer,
    'season_2',
    'season_season_1_challenger',
    DEFAULT_RANK_CONFIG,
  );
  assert.equal(nextSeason.dr, expectedResetDr);
  assert.equal(nextSeason.seasonId, 'season_2');
  assert.equal(nextSeason.verifiedTournaments, 0);
  assert.equal(nextSeason.lifetimeTournaments, 25);
  assert.equal(nextSeason.lifetimeWins, 9);
  assert.equal(nextSeason.highestTier, 'DEENEX_LEGEND');
  assert.ok(nextSeason.seasonalBadges.includes('season_season_1_challenger'));
});

test('5. Global, Weekly, Monthly, and Seasonal leaderboards sort deterministically and exclude banned accounts', () => {
  const nowMs = 1_700_000_000_000;
  const wk = getWeekKey(nowMs);
  const mk = getMonthKey(nowMs);

  const a = makePlayer('a', 1800, { weeklyKey: wk, weeklyDrDelta: 220, monthlyKey: mk, monthlyDrDelta: 300, seasonDr: 1800 });
  const b = makePlayer('b', 2400, { weeklyKey: wk, weeklyDrDelta: 80, monthlyKey: mk, monthlyDrDelta: 510, seasonDr: 2400 });
  const c = makePlayer('c', 3100, { isBanned: true, weeklyKey: wk, weeklyDrDelta: 999, monthlyKey: mk, monthlyDrDelta: 999, seasonDr: 3100 });

  const globalSorted = sortLeaderboardProfiles([a, b, c], 'Global', nowMs);
  assert.deepEqual(globalSorted.map((p) => p.uid), ['b', 'a']);

  const weeklySorted = sortLeaderboardProfiles([a, b, c], 'Weekly', nowMs);
  assert.deepEqual(weeklySorted.map((p) => p.uid), ['a', 'b']);

  const monthlySorted = sortLeaderboardProfiles([a, b, c], 'Monthly', nowMs);
  assert.deepEqual(monthlySorted.map((p) => p.uid), ['b', 'a']);

  const seasonalSorted = sortLeaderboardProfiles([a, b, c], 'Seasonal', nowMs);
  assert.deepEqual(seasonalSorted.map((p) => p.uid), ['b', 'a']);
});
