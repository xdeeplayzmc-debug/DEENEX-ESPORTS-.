import {
  MatchResultVerification,
  MissionClaim,
  MissionConditionType,
  MissionDefinition,
  MissionFrequency,
  MissionProgress,
  ReferralRecord,
  Registration,
  TournamentResult,
  UserProfile,
} from '../types';

// Consistent esports reset timezone: IST (UTC+05:30)
export const MISSION_TIMEZONE_LABEL = 'IST (UTC+5:30)';
export const IST_OFFSET_MS = 19800 * 1000; // 5h 30m
export const DAY_MS = 86400 * 1000;
export const WEEK_MS = 7 * DAY_MS;

export function getIstDayEpoch(nowMs = Date.now()): number {
  return Math.floor((nowMs + IST_OFFSET_MS) / DAY_MS);
}

/**
 * Monday-aligned ISO week epoch in IST (1970-01-01 was Thursday = offset +3).
 */
export function getIstWeekEpoch(nowMs = Date.now()): number {
  return Math.floor((getIstDayEpoch(nowMs) + 3) / 7);
}

export function getMissionPeriodEpoch(frequency: MissionFrequency, nowMs = Date.now()): number {
  return frequency === 'daily' ? getIstDayEpoch(nowMs) : getIstWeekEpoch(nowMs);
}

export function getMissionPeriodKey(frequency: MissionFrequency, nowMs = Date.now()): string {
  const shifted = new Date(nowMs + IST_OFFSET_MS);
  if (frequency === 'daily') {
    const y = shifted.getUTCFullYear();
    const m = String(shifted.getUTCMonth() + 1).padStart(2, '0');
    const d = String(shifted.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  // ISO week calculation in UTC on the shifted IST clock
  const temp = new Date(Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate()));
  const dayNum = temp.getUTCDay() || 7;
  temp.setUTCDate(temp.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(temp.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((temp.getTime() - yearStart.getTime()) / DAY_MS + 1) / 7);
  return `${temp.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function getMsUntilNextReset(frequency: MissionFrequency, nowMs = Date.now()): number {
  if (frequency === 'daily') {
    const nextDayEpoch = getIstDayEpoch(nowMs) + 1;
    const nextResetUtcMs = nextDayEpoch * DAY_MS - IST_OFFSET_MS;
    return Math.max(0, nextResetUtcMs - nowMs);
  }
  const currentWeekEpoch = getIstWeekEpoch(nowMs);
  const nextMondayDayEpoch = (currentWeekEpoch + 1) * 7 - 3;
  const nextResetUtcMs = nextMondayDayEpoch * DAY_MS - IST_OFFSET_MS;
  return Math.max(0, nextResetUtcMs - nowMs);
}

export function formatResetCountdown(ms: number): string {
  const totalSecs = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(totalSecs / 86400);
  const hours = Math.floor((totalSecs % 86400) / 3600);
  const mins = Math.floor((totalSecs % 3600) / 60);
  const secs = totalSecs % 60;
  if (days > 0) {
    return `${days}d ${String(hours).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m`;
  }
  return `${String(hours).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
}

export function computePlayerLevel(xp = 0): {
  level: number;
  currentLevelXp: number;
  nextLevelXp: number;
  progressPct: number;
} {
  const safeXp = Math.max(0, Math.trunc(xp));
  const XP_PER_LEVEL = 250;
  const level = Math.floor(safeXp / XP_PER_LEVEL) + 1;
  const currentLevelXp = safeXp % XP_PER_LEVEL;
  const progressPct = Math.min(100, Math.round((currentLevelXp / XP_PER_LEVEL) * 100));
  return {
    level,
    currentLevelXp,
    nextLevelXp: XP_PER_LEVEL,
    progressPct,
  };
}

export const DEFAULT_MISSIONS: Array<Omit<MissionDefinition, 'createdBy' | 'createdAt' | 'updatedAt'>> = [
  {
    id: 'daily_complete_profile',
    title: 'Squad Ready Identity',
    description: 'Link your Free Fire IGN and 8–12 digit UID in your player profile.',
    frequency: 'daily',
    conditionType: 'complete_profile',
    targetCount: 1,
    rewardCoins: 20,
    rewardXp: 50,
    rewardCosmeticId: '',
    rewardCosmeticLabel: '',
    iconKey: 'user_check',
    isActive: true,
    sortOrder: 1,
  },
  {
    id: 'daily_join_tournament',
    title: 'Arena Contender',
    description: 'Join at least 1 tournament lobby today to lock in your competitive slot.',
    frequency: 'daily',
    conditionType: 'join_tournament',
    targetCount: 1,
    rewardCoins: 35,
    rewardXp: 75,
    rewardCosmeticId: '',
    rewardCosmeticLabel: '',
    iconKey: 'swords',
    isActive: true,
    sortOrder: 2,
  },
  {
    id: 'daily_refer_friend',
    title: 'Recruit a Teammate',
    description: 'Invite a brand-new player who completes signup & verification.',
    frequency: 'daily',
    conditionType: 'refer_new_player',
    targetCount: 1,
    rewardCoins: 40,
    rewardXp: 80,
    rewardCosmeticId: '',
    rewardCosmeticLabel: '',
    iconKey: 'users',
    isActive: true,
    sortOrder: 3,
  },
  {
    id: 'weekly_verified_match',
    title: 'Weekly Verified Competitor',
    description: 'Complete an admin-verified tournament match this week.',
    frequency: 'weekly',
    conditionType: 'complete_verified_tournament',
    targetCount: 1,
    rewardCoins: 100,
    rewardXp: 200,
    rewardCosmeticId: 'badge_iron_recruit',
    rewardCosmeticLabel: 'Verified Competitor Badge',
    iconKey: 'shield_check',
    isActive: true,
    sortOrder: 4,
  },
  {
    id: 'weekly_win_match',
    title: 'Booyah Champion',
    description: 'Achieve #1 Verified Placement in any tournament this week.',
    frequency: 'weekly',
    conditionType: 'win_verified_match',
    targetCount: 1,
    rewardCoins: 200,
    rewardXp: 350,
    rewardCosmeticId: 'badge_gold_sovereign',
    rewardCosmeticLabel: 'Booyah Champion Crest',
    iconKey: 'trophy',
    isActive: true,
    sortOrder: 5,
  },
];

export interface EvaluatedMissionStatus {
  mission: MissionDefinition;
  periodKey: string;
  periodEpoch: number;
  currentCount: number;
  targetCount: number;
  isCompleted: boolean;
  isClaimed: boolean;
  claimRecord: MissionClaim | null;
  proofRefId: string;
  progressPct: number;
}

function getTsMillisSafe(ts: unknown): number {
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

/**
 * Computes live, period-scoped mission completion from trusted player/match/referral docs.
 * Note: Final claim enforcement happens transactionally via Cloud Functions / Firestore Rules.
 */
export function evaluateMissionStatus(params: {
  mission: MissionDefinition;
  userId: string;
  userProfile: UserProfile | null;
  registrations: Registration[];
  verifications: MatchResultVerification[];
  results: TournamentResult[];
  referrals: ReferralRecord[];
  serverProgress: MissionProgress[];
  claims: MissionClaim[];
  nowMs?: number;
}): EvaluatedMissionStatus {
  const nowMs = params.nowMs ?? Date.now();
  const { mission, userId } = params;
  const periodKey = getMissionPeriodKey(mission.frequency, nowMs);
  const periodEpoch = getMissionPeriodEpoch(mission.frequency, nowMs);

  const claimId = `mc_${userId}_${mission.id}_${periodKey}`;
  const claimRecord =
    params.claims.find(
      (c) =>
        c.id === claimId ||
        (c.userId === userId && c.missionId === mission.id && c.periodKey === periodKey),
    ) || null;

  const matchingProgress =
    params.serverProgress.find(
      (p) =>
        p.userId === userId && p.missionId === mission.id && p.periodKey === periodKey,
    ) || null;

  let currentCount = 0;
  let proofRefId = '';

  const isInActivePeriod = (tsMs: number): boolean => {
    if (!tsMs) return false;
    return getMissionPeriodEpoch(mission.frequency, tsMs) === periodEpoch;
  };

  switch (mission.conditionType) {
    case 'complete_profile': {
      const hasIgn = Boolean(params.userProfile?.ign && params.userProfile.ign.trim().length >= 2);
      const hasUid = /^[0-9]{8,12}$/.test((params.userProfile?.ffUid || '').trim());
      if (hasIgn && hasUid) {
        currentCount = 1;
        proofRefId = userId;
      }
      break;
    }
    case 'join_tournament': {
      const eligibleRegs = params.registrations.filter(
        (r) =>
          r.userId === userId &&
          r.status !== 'Rejected' &&
          isInActivePeriod(getTsMillisSafe(r.createdAt)),
      );
      currentCount = eligibleRegs.length;
      if (eligibleRegs[0]) {
        proofRefId = eligibleRegs[0].tournamentId;
      }
      break;
    }
    case 'complete_verified_tournament': {
      const verifiedTourneys = params.verifications.filter(
        (v) =>
          v.status === 'Verified' &&
          isInActivePeriod(v.processedAtMs) &&
          (v.participants.some((p) => p.userId === userId) ||
            params.registrations.some(
              (r) => r.userId === userId && r.tournamentId === v.tournamentId && r.status === 'Approved',
            )),
      );
      currentCount = verifiedTourneys.length;
      if (verifiedTourneys[0]) {
        proofRefId = verifiedTourneys[0].tournamentId;
      }
      break;
    }
    case 'win_verified_match': {
      const verifiedWins = params.results.filter((res) => {
        if (res.firstPlace?.userId !== userId) return false;
        const ver = params.verifications.find((v) => v.tournamentId === res.tournamentId);
        if (!ver || ver.status !== 'Verified') return false;
        return isInActivePeriod(ver.processedAtMs);
      });
      currentCount = verifiedWins.length;
      if (verifiedWins[0]) {
        proofRefId = verifiedWins[0].tournamentId;
      }
      break;
    }
    case 'refer_new_player': {
      const successfulRefs = params.referrals.filter(
        (r) =>
          r.referrerUid === userId &&
          r.status === 'Successful' &&
          isInActivePeriod(r.processedAtMs || getTsMillisSafe(r.updatedAt)),
      );
      currentCount = successfulRefs.length;
      if (successfulRefs[0]) {
        proofRefId = successfulRefs[0].referredUid;
      }
      break;
    }
  }

  // Respect server-side / admin-verified progress if higher (e.g., admin manual verification or Cloud Function)
  if (matchingProgress) {
    if (matchingProgress.progressCount > currentCount) {
      currentCount = matchingProgress.progressCount;
    }
    if (matchingProgress.proofRefId && !proofRefId) {
      proofRefId = matchingProgress.proofRefId;
    }
  }

  const targetCount = Math.max(1, Math.trunc(mission.targetCount || 1));
  const clampedCount = Math.min(targetCount, currentCount);
  const isCompleted =
    Boolean(matchingProgress?.completed) || currentCount >= targetCount;

  return {
    mission,
    periodKey,
    periodEpoch,
    currentCount: clampedCount,
    targetCount,
    isCompleted,
    isClaimed: Boolean(claimRecord),
    claimRecord,
    proofRefId,
    progressPct: Math.min(100, Math.round((clampedCount / targetCount) * 100)),
  };
}

export function validateMissionClaimAttempt(params: {
  mission: MissionDefinition | null;
  evaluation: EvaluatedMissionStatus | null;
  existingClaim: MissionClaim | null;
  userBanned: boolean;
  walletFrozen: boolean;
  nowMs?: number;
}): { ok: boolean; reason: string } {
  const nowMs = params.nowMs ?? Date.now();
  if (params.userBanned) {
    return { ok: false, reason: 'Suspended accounts cannot claim mission rewards.' };
  }
  if (params.walletFrozen) {
    return { ok: false, reason: 'Your DNex Coins wallet is frozen.' };
  }
  if (!params.mission || !params.mission.isActive) {
    return { ok: false, reason: 'This mission is inactive or no longer available.' };
  }
  if (!params.evaluation) {
    return { ok: false, reason: 'Mission evaluation could not be resolved.' };
  }
  const currentEpoch = getMissionPeriodEpoch(params.mission.frequency, nowMs);
  if (params.evaluation.periodEpoch !== currentEpoch) {
    return { ok: false, reason: 'Mission period has expired and reset for the new cycle.' };
  }
  if (params.existingClaim || params.evaluation.isClaimed) {
    return { ok: false, reason: 'Reward already claimed for this mission period.' };
  }
  if (!params.evaluation.isCompleted) {
    return { ok: false, reason: 'Mission requirements have not been completed yet.' };
  }
  return { ok: true, reason: 'Mission claim verified.' };
}

export const CONDITION_LABELS: Record<MissionConditionType, string> = {
  complete_profile: 'Complete Profile (IGN + UID)',
  join_tournament: 'Join a Tournament',
  complete_verified_tournament: 'Complete Verified Match',
  win_verified_match: 'Win #1 Verified Match',
  refer_new_player: 'Successful Player Referral',
};
