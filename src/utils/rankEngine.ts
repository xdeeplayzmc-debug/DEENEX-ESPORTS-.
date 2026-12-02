import {
  LeaderboardPeriod,
  RankConfig,
  RankDivision,
  RankProfile,
  RankTier,
  VerificationStatus,
} from '../types';

export interface RankTierDefinition {
  order: number;
  tier: RankTier;
  label: string;
  shortLabel: string;
  minDr: number;
  maxDr: number | null;
  hasDivisions: boolean;
  primaryHex: string;
  secondaryHex: string;
  glowClass: string;
  textClass: string;
  borderClass: string;
  badgeGradient: string;
}

export const RANK_TIERS: RankTierDefinition[] = [
  {
    order: 1,
    tier: 'IRON',
    label: 'Iron',
    shortLabel: 'IRN',
    minDr: 0,
    maxDr: 499,
    hasDivisions: true,
    primaryHex: '#64748B',
    secondaryHex: '#94A3B8',
    glowClass: 'shadow-slate-500/20',
    textClass: 'text-slate-300',
    borderClass: 'border-slate-500/40',
    badgeGradient: 'from-slate-600 to-slate-400',
  },
  {
    order: 2,
    tier: 'BRONZE',
    label: 'Bronze',
    shortLabel: 'BRZ',
    minDr: 500,
    maxDr: 999,
    hasDivisions: true,
    primaryHex: '#B45309',
    secondaryHex: '#F59E0B',
    glowClass: 'shadow-amber-700/25',
    textClass: 'text-amber-400',
    borderClass: 'border-amber-700/50',
    badgeGradient: 'from-amber-800 to-orange-500',
  },
  {
    order: 3,
    tier: 'SILVER',
    label: 'Silver',
    shortLabel: 'SLV',
    minDr: 1000,
    maxDr: 1499,
    hasDivisions: true,
    primaryHex: '#94A3B8',
    secondaryHex: '#E2E8F0',
    glowClass: 'shadow-slate-300/25',
    textClass: 'text-slate-200',
    borderClass: 'border-slate-300/45',
    badgeGradient: 'from-slate-400 to-slate-200',
  },
  {
    order: 4,
    tier: 'GOLD',
    label: 'Gold',
    shortLabel: 'GLD',
    minDr: 1500,
    maxDr: 1999,
    hasDivisions: true,
    primaryHex: '#D97706',
    secondaryHex: '#FCD34D',
    glowClass: 'shadow-amber-400/30',
    textClass: 'text-amber-300',
    borderClass: 'border-amber-400/50',
    badgeGradient: 'from-amber-500 to-yellow-300',
  },
  {
    order: 5,
    tier: 'PLATINUM',
    label: 'Platinum',
    shortLabel: 'PLT',
    minDr: 2000,
    maxDr: 2499,
    hasDivisions: true,
    primaryHex: '#06B6D4',
    secondaryHex: '#67E8F9',
    glowClass: 'shadow-cyan-400/30',
    textClass: 'text-cyan-300',
    borderClass: 'border-cyan-400/50',
    badgeGradient: 'from-cyan-500 to-teal-300',
  },
  {
    order: 6,
    tier: 'DIAMOND',
    label: 'Diamond',
    shortLabel: 'DIA',
    minDr: 2500,
    maxDr: 2999,
    hasDivisions: true,
    primaryHex: '#3B82F6',
    secondaryHex: '#60A5FA',
    glowClass: 'shadow-blue-500/35',
    textClass: 'text-blue-300',
    borderClass: 'border-blue-500/55',
    badgeGradient: 'from-blue-600 to-sky-400',
  },
  {
    order: 7,
    tier: 'MASTER',
    label: 'Master',
    shortLabel: 'MST',
    minDr: 3000,
    maxDr: 3499,
    hasDivisions: true,
    primaryHex: '#8B5CF6',
    secondaryHex: '#C084FC',
    glowClass: 'shadow-violet-500/40',
    textClass: 'text-violet-300',
    borderClass: 'border-violet-500/60',
    badgeGradient: 'from-violet-600 to-fuchsia-400',
  },
  {
    order: 8,
    tier: 'GRANDMASTER',
    label: 'Grandmaster',
    shortLabel: 'GM',
    minDr: 3500,
    maxDr: 3999,
    hasDivisions: true,
    primaryHex: '#EC4899',
    secondaryHex: '#FB7185',
    glowClass: 'shadow-pink-500/40',
    textClass: 'text-pink-300',
    borderClass: 'border-pink-500/60',
    badgeGradient: 'from-rose-600 via-fuchsia-500 to-violet-500',
  },
  {
    order: 9,
    tier: 'CHALLENGER',
    label: 'Challenger',
    shortLabel: 'CHL',
    minDr: 4000,
    maxDr: 4499,
    hasDivisions: true,
    primaryHex: '#2563EB',
    secondaryHex: '#A855F7',
    glowClass: 'shadow-blue-500/45',
    textClass: 'text-blue-200',
    borderClass: 'border-blue-400/70',
    badgeGradient: 'from-blue-500 via-violet-500 to-cyan-300',
  },
  {
    order: 10,
    tier: 'DEENEX_LEGEND',
    label: 'DeeNex Legend',
    shortLabel: 'LEGEND',
    minDr: 4500,
    maxDr: null,
    hasDivisions: false,
    primaryHex: '#F59E0B',
    secondaryHex: '#FDE68A',
    glowClass: 'shadow-amber-400/50',
    textClass: 'text-amber-300',
    borderClass: 'border-amber-400/80',
    badgeGradient: 'from-amber-400 via-yellow-200 to-amber-500',
  },
];

export const DIVISIONS_ASC: Exclude<RankDivision, ''>[] = ['V', 'IV', 'III', 'II', 'I'];

export const DEFAULT_RANK_CONFIG: RankConfig = {
  id: 'default',
  firstPlaceDelta: 85,
  secondPlaceDelta: 55,
  thirdPlaceDelta: 35,
  participationDelta: 10,
  matchWinBonus: 20,
  verifiedLossDelta: -12,
  mvpBonus: 15,
  killPointDelta: 2,
  maxKillBonusPerMatch: 20,
  legendMinDr: 4500,
  legendMinTournaments: 3,
  legendActiveWindowDays: 30,
  legendMaxSlots: 100,
  softResetKeepRatio: 0.55,
  softResetBaseDr: 450,
  updatedBy: 'system',
};

export interface CosmeticItem {
  id: string;
  kind: 'frame' | 'nameplate' | 'badge';
  name: string;
  description: string;
  requiredTier: RankTier;
  accentClass: string;
  ringClass?: string;
  nameplateClass?: string;
}

export const COSMETIC_CATALOG: CosmeticItem[] = [
  // Profile Frames (Purely cosmetic)
  {
    id: 'frame_default',
    kind: 'frame',
    name: 'Tactical Slate Frame',
    description: 'Standard DeeNex arena avatar border.',
    requiredTier: 'IRON',
    accentClass: 'text-slate-300',
    ringClass: 'ring-2 ring-slate-600/80',
  },
  {
    id: 'frame_silver_pulse',
    kind: 'frame',
    name: 'Silver Sentinel Frame',
    description: 'Clean metallic silver trim unlocked at Silver rank.',
    requiredTier: 'SILVER',
    accentClass: 'text-slate-200',
    ringClass: 'ring-2 ring-slate-300/80 shadow-[0_0_16px_rgba(203,213,225,0.28)]',
  },
  {
    id: 'frame_gold_aureole',
    kind: 'frame',
    name: 'Gold Sovereign Aureole',
    description: 'Warm forged gold border unlocked at Gold rank.',
    requiredTier: 'GOLD',
    accentClass: 'text-amber-300',
    ringClass: 'ring-2 ring-amber-400/85 shadow-[0_0_18px_rgba(251,191,36,0.35)]',
  },
  {
    id: 'frame_diamond_prism',
    kind: 'frame',
    name: 'Diamond Neon Prism',
    description: 'Electric neon-blue border unlocked at Diamond rank.',
    requiredTier: 'DIAMOND',
    accentClass: 'text-blue-300',
    ringClass: 'ring-2 ring-blue-400/90 shadow-[0_0_22px_rgba(59,130,246,0.45)]',
  },
  {
    id: 'frame_master_arcane',
    kind: 'frame',
    name: 'Master Arcane Circuit',
    description: 'Electric violet glow frame unlocked at Master rank.',
    requiredTier: 'MASTER',
    accentClass: 'text-violet-300',
    ringClass: 'ring-2 ring-violet-400/95 shadow-[0_0_24px_rgba(139,92,246,0.55)]',
  },
  {
    id: 'frame_challenger_apex',
    kind: 'frame',
    name: 'Challenger Dual-Core',
    description: 'Hyper-blue & purple dual-glow frame unlocked at Challenger rank.',
    requiredTier: 'CHALLENGER',
    accentClass: 'text-blue-200',
    ringClass: 'ring-[3px] ring-blue-400 shadow-[0_0_26px_rgba(96,165,250,0.65)]',
  },
  {
    id: 'frame_legend_imperial',
    kind: 'frame',
    name: 'DeeNex Legend Crown Frame',
    description: 'Exclusive radiant gold filigree frame reserved for Top 100 Legends.',
    requiredTier: 'DEENEX_LEGEND',
    accentClass: 'text-amber-300',
    ringClass: 'ring-[3px] ring-amber-300 shadow-[0_0_30px_rgba(251,191,36,0.72)]',
  },

  // Special Nameplates (Purely cosmetic)
  {
    id: 'plate_standard',
    kind: 'nameplate',
    name: 'Arena Competitor',
    description: 'Clean dark tactical nameplate.',
    requiredTier: 'IRON',
    accentClass: 'text-slate-200',
    nameplateClass: 'bg-[#090D18] border-slate-700/80 text-white',
  },
  {
    id: 'plate_gold_vanguard',
    kind: 'nameplate',
    name: 'Gold Vanguard Plate',
    description: 'Brushed gold accent nameplate unlocked at Gold rank.',
    requiredTier: 'GOLD',
    accentClass: 'text-amber-300',
    nameplateClass: 'bg-gradient-to-r from-amber-950/80 to-[#111524] border-amber-400/45 text-amber-100',
  },
  {
    id: 'plate_neon_surge',
    kind: 'nameplate',
    name: 'Neon Surge Plate',
    description: 'High-voltage blue gradient nameplate unlocked at Platinum.',
    requiredTier: 'PLATINUM',
    accentClass: 'text-cyan-300',
    nameplateClass: 'bg-gradient-to-r from-cyan-950/75 via-blue-950/75 to-[#0D101B] border-cyan-400/50 text-cyan-100',
  },
  {
    id: 'plate_master_violet',
    kind: 'nameplate',
    name: 'Master Electric Violet',
    description: 'Prestigious electric-purple nameplate unlocked at Master rank.',
    requiredTier: 'MASTER',
    accentClass: 'text-violet-300',
    nameplateClass: 'bg-gradient-to-r from-violet-950/90 via-purple-950/80 to-[#0D101B] border-violet-400/55 text-violet-100',
  },
  {
    id: 'plate_challenger_crest',
    kind: 'nameplate',
    name: 'Challenger Hyperwave',
    description: 'Blue-to-violet gradient banner unlocked at Challenger rank.',
    requiredTier: 'CHALLENGER',
    accentClass: 'text-blue-200',
    nameplateClass: 'bg-gradient-to-r from-blue-950/95 via-violet-950/90 to-indigo-950/95 border-blue-400/65 text-white',
  },
  {
    id: 'plate_legend_imperial',
    kind: 'nameplate',
    name: 'Imperial Legend Banner',
    description: 'Top 100 DeeNex Legend signature gold nameplate.',
    requiredTier: 'DEENEX_LEGEND',
    accentClass: 'text-amber-200',
    nameplateClass: 'bg-gradient-to-r from-amber-950/90 via-[#1D150A] to-violet-950/75 border-amber-300/75 text-amber-100',
  },

  // Rank Badges (Purely cosmetic)
  {
    id: 'badge_iron',
    kind: 'badge',
    name: 'Iron Initiate Crest',
    description: 'Awarded upon entering the ranked ladder.',
    requiredTier: 'IRON',
    accentClass: 'text-slate-300',
  },
  {
    id: 'badge_gold',
    kind: 'badge',
    name: 'Gold Sovereign Seal',
    description: 'Awarded for reaching 1,500+ DeeNex Rating.',
    requiredTier: 'GOLD',
    accentClass: 'text-amber-300',
  },
  {
    id: 'badge_diamond',
    kind: 'badge',
    name: 'Diamond Tactician Sigil',
    description: 'Awarded for reaching 2,500+ DeeNex Rating.',
    requiredTier: 'DIAMOND',
    accentClass: 'text-blue-300',
  },
  {
    id: 'badge_master',
    kind: 'badge',
    name: 'Master Arcane Emblem',
    description: 'Awarded for reaching 3,000+ DeeNex Rating.',
    requiredTier: 'MASTER',
    accentClass: 'text-violet-300',
  },
  {
    id: 'badge_challenger',
    kind: 'badge',
    name: 'Challenger Apex Wings',
    description: 'Awarded for reaching 4,000+ DeeNex Rating.',
    requiredTier: 'CHALLENGER',
    accentClass: 'text-blue-200',
  },
  {
    id: 'badge_legend',
    kind: 'badge',
    name: 'DeeNex Legend Crown',
    description: 'Exclusive Top 100 verified active player badge.',
    requiredTier: 'DEENEX_LEGEND',
    accentClass: 'text-amber-300',
  },
];

export function getTierOrder(tier: RankTier): number {
  return RANK_TIERS.find((t) => t.tier === tier)?.order ?? 1;
}

export function getTierDefinition(tier: RankTier): RankTierDefinition {
  return RANK_TIERS.find((t) => t.tier === tier) || RANK_TIERS[0];
}

export function getDivisionIndex(division: RankDivision): number {
  const idx = DIVISIONS_ASC.indexOf(division as Exclude<RankDivision, ''>);
  return idx >= 0 ? idx : 5; // '' (Legend) ranks above all divisions
}

export function compareRanks(
  a: { tier: RankTier; division: RankDivision; dr?: number },
  b: { tier: RankTier; division: RankDivision; dr?: number },
): number {
  const tierDiff = getTierOrder(a.tier) - getTierOrder(b.tier);
  if (tierDiff !== 0) return tierDiff;
  const divDiff = getDivisionIndex(a.division) - getDivisionIndex(b.division);
  if (divDiff !== 0) return divDiff;
  return (a.dr ?? 0) - (b.dr ?? 0);
}

/**
 * Resolves base RankTier + Division solely from numerical DR.
 * NOTE: DEENEX_LEGEND additionally requires Top-100 & active eligibility unless granted via audited exception.
 * Players above 4499 DR who are not in Top 100 or lack eligibility resolve to CHALLENGER I until promoted.
 */
export function resolveRankFromDr(
  rawDr: number,
  options?: { qualifyForLegend?: boolean; legendMinDr?: number },
): { tier: RankTier; division: RankDivision; clampedDr: number } {
  const clampedDr = Math.max(0, Math.round(Number.isFinite(rawDr) ? rawDr : 0));
  const legendThreshold = options?.legendMinDr ?? DEFAULT_RANK_CONFIG.legendMinDr;

  if (options?.qualifyForLegend && clampedDr >= legendThreshold) {
    return { tier: 'DEENEX_LEGEND', division: '', clampedDr };
  }

  if (clampedDr >= 4000) {
    const offset = Math.min(499, clampedDr - 4000);
    const divIdx = Math.min(4, Math.floor(offset / 100));
    return { tier: 'CHALLENGER', division: DIVISIONS_ASC[divIdx], clampedDr };
  }

  const tierIndex = Math.min(8, Math.floor(clampedDr / 500));
  const tierDef = RANK_TIERS[tierIndex];
  const offset = clampedDr - tierDef.minDr;
  const divIdx = Math.min(4, Math.floor(offset / 100));
  return {
    tier: tierDef.tier,
    division: DIVISIONS_ASC[divIdx],
    clampedDr,
  };
}

export function formatRankName(tier: RankTier, division: RankDivision, legendPos?: number): string {
  const def = getTierDefinition(tier);
  if (tier === 'DEENEX_LEGEND') {
    return legendPos && legendPos > 0 ? `DEENEX LEGEND #${legendPos}` : 'DEENEX LEGEND';
  }
  return division ? `${def.label.toUpperCase()} ${division}` : def.label.toUpperCase();
}

export function getDivisionProgress(
  dr: number,
  tier: RankTier,
  division: RankDivision,
  config: RankConfig = DEFAULT_RANK_CONFIG,
): {
  currentBandMin: number;
  nextMilestoneDr: number;
  progressPercent: number;
  drToNext: number;
  nextLabel: string;
} {
  const cleanDr = Math.max(0, Math.round(dr));
  if (tier === 'DEENEX_LEGEND') {
    return {
      currentBandMin: config.legendMinDr,
      nextMilestoneDr: config.legendMinDr,
      progressPercent: 100,
      drToNext: 0,
      nextLabel: 'Apex Top 100 Tier',
    };
  }

  const def = getTierDefinition(tier);
  const divIdx = Math.max(0, DIVISIONS_ASC.indexOf((division || 'V') as Exclude<RankDivision, ''>));
  const divMin = def.minDr + divIdx * 100;
  const divNext = def.minDr + (divIdx + 1) * 100;

  if (tier === 'CHALLENGER' && division === 'I') {
    const target = Math.max(4500, config.legendMinDr);
    const pct = Math.max(0, Math.min(100, Math.round(((cleanDr - 4400) / Math.max(100, target - 4400)) * 100)));
    return {
      currentBandMin: 4400,
      nextMilestoneDr: target,
      progressPercent: pct,
      drToNext: Math.max(0, target - cleanDr),
      nextLabel: `Top ${config.legendMaxSlots} DEENEX LEGEND`,
    };
  }

  const pct = Math.max(0, Math.min(100, Math.round(((cleanDr - divMin) / 100) * 100)));
  const nextRank =
    divIdx < 4
      ? `${def.label.toUpperCase()} ${DIVISIONS_ASC[divIdx + 1]}`
      : `${RANK_TIERS[Math.min(9, def.order)].label.toUpperCase()} V`;

  return {
    currentBandMin: divMin,
    nextMilestoneDr: divNext,
    progressPercent: pct,
    drToNext: Math.max(0, divNext - cleanDr),
    nextLabel: nextRank,
  };
}

export function getUnlockedCosmeticsForTier(
  highestTier: RankTier,
  existing?: { frames?: string[]; nameplates?: string[]; badges?: string[] },
): {
  unlockedFrames: string[];
  unlockedNameplates: string[];
  unlockedBadges: string[];
} {
  const maxOrder = getTierOrder(highestTier);
  const frames = new Set(existing?.frames || ['frame_default']);
  const plates = new Set(existing?.nameplates || ['plate_standard']);
  const badges = new Set(existing?.badges || ['badge_iron']);

  for (const item of COSMETIC_CATALOG) {
    if (getTierOrder(item.requiredTier) <= maxOrder) {
      if (item.kind === 'frame') frames.add(item.id);
      if (item.kind === 'nameplate') plates.add(item.id);
      if (item.kind === 'badge') badges.add(item.id);
    }
  }

  return {
    unlockedFrames: Array.from(frames),
    unlockedNameplates: Array.from(plates),
    unlockedBadges: Array.from(badges),
  };
}

export function getWeekKey(nowMs: number = Date.now()): string {
  const d = new Date(nowMs);
  const utc = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const dayNum = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((utc.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${utc.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function getMonthKey(nowMs: number = Date.now()): string {
  const d = new Date(nowMs);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function isEligibleForDeeNexLegend(
  profile: Pick<
    RankProfile,
    'dr' | 'verifiedTournaments' | 'isBanned' | 'lastMatchVerifiedAtMs' | 'legendExceptionGranted'
  >,
  config: RankConfig = DEFAULT_RANK_CONFIG,
  nowMs: number = Date.now(),
): boolean {
  if (profile.isBanned) return false;
  if (profile.dr < config.legendMinDr) return false;
  if (profile.verifiedTournaments < config.legendMinTournaments) return false;
  const maxAgeMs = config.legendActiveWindowDays * 24 * 60 * 60 * 1000;
  if (profile.lastMatchVerifiedAtMs <= 0 || nowMs - profile.lastMatchVerifiedAtMs > maxAgeMs) {
    return Boolean(profile.legendExceptionGranted);
  }
  return true;
}

/**
 * Evaluates all profiles and assigns DEENEX_LEGEND strictly to Top 100 eligible active players.
 * Eligible players outside the Top 100 remain CHALLENGER I (up to 4499 display progress / Challenger ladder).
 */
export function computeStandingsWithLegendCap(
  profiles: RankProfile[],
  config: RankConfig = DEFAULT_RANK_CONFIG,
  nowMs: number = Date.now(),
): RankProfile[] {
  const eligible = profiles
    .filter((p) => isEligibleForDeeNexLegend(p, config, nowMs))
    .sort((a, b) => {
      if (b.dr !== a.dr) return b.dr - a.dr;
      if (b.verifiedWins !== a.verifiedWins) return b.verifiedWins - a.verifiedWins;
      if (b.verifiedTournaments !== a.verifiedTournaments) {
        return b.verifiedTournaments - a.verifiedTournaments;
      }
      return a.uid.localeCompare(b.uid);
    });

  const legendMap = new Map<string, number>();
  eligible.slice(0, config.legendMaxSlots).forEach((p, index) => {
    legendMap.set(p.uid, index + 1);
  });

  return profiles.map((p) => {
    const legendPos = legendMap.get(p.uid) || 0;
    const isTop100Legend = legendPos > 0;
    const isEligible = isEligibleForDeeNexLegend(p, config, nowMs);
    const resolved = resolveRankFromDr(p.dr, {
      qualifyForLegend: isTop100Legend,
      legendMinDr: config.legendMinDr,
    });
    const highestBetter =
      compareRanks(
        { tier: resolved.tier, division: resolved.division, dr: p.dr },
        { tier: p.highestTier, division: p.highestDivision, dr: p.highestDr },
      ) > 0;
    const nextHighestTier = highestBetter ? resolved.tier : p.highestTier;
    const nextHighestDivision = highestBetter ? resolved.division : p.highestDivision;
    const nextHighestDr = Math.max(p.highestDr, p.dr);

    return {
      ...p,
      tier: resolved.tier,
      division: resolved.division,
      highestTier: nextHighestTier,
      highestDivision: nextHighestDivision,
      highestDr: nextHighestDr,
      isLegendEligible: isEligible,
      legendRankPosition: legendPos,
    };
  });
}

export function sortLeaderboardProfiles(
  profiles: RankProfile[],
  period: LeaderboardPeriod,
  nowMs: number = Date.now(),
): RankProfile[] {
  const currentWeek = getWeekKey(nowMs);
  const currentMonth = getMonthKey(nowMs);
  const active = profiles.filter((p) => !p.isBanned);

  return [...active].sort((a, b) => {
    if (period === 'Weekly') {
      const aScore = a.weeklyKey === currentWeek ? a.weeklyDrDelta : 0;
      const bScore = b.weeklyKey === currentWeek ? b.weeklyDrDelta : 0;
      if (bScore !== aScore) return bScore - aScore;
    } else if (period === 'Monthly') {
      const aScore = a.monthlyKey === currentMonth ? a.monthlyDrDelta : 0;
      const bScore = b.monthlyKey === currentMonth ? b.monthlyDrDelta : 0;
      if (bScore !== aScore) return bScore - aScore;
    } else if (period === 'Seasonal') {
      if (b.seasonDr !== a.seasonDr) return b.seasonDr - a.seasonDr;
    }

    if (b.dr !== a.dr) return b.dr - a.dr;
    if (b.verifiedWins !== a.verifiedWins) return b.verifiedWins - a.verifiedWins;
    return b.verifiedTournaments - a.verifiedTournaments;
  });
}

export function calculateParticipantDrDelta(
  params: {
    placement: number; // 1, 2, 3, or 0
    wonMatch: boolean;
    lostMatch: boolean;
    kills: number;
    isMvp: boolean;
  },
  config: RankConfig = DEFAULT_RANK_CONFIG,
): number {
  let delta = 0;

  if (params.placement === 1) {
    delta += config.firstPlaceDelta;
  } else if (params.placement === 2) {
    delta += config.secondPlaceDelta;
  } else if (params.placement === 3) {
    delta += config.thirdPlaceDelta;
  } else if (params.lostMatch) {
    delta += config.verifiedLossDelta;
  } else {
    delta += config.participationDelta;
  }

  if (params.wonMatch) {
    delta += config.matchWinBonus;
  }

  if (params.kills > 0 && config.killPointDelta > 0) {
    const killBonus = Math.min(
      config.maxKillBonusPerMatch,
      Math.max(0, Math.trunc(params.kills)) * config.killPointDelta,
    );
    delta += killBonus;
  }

  if (params.isMvp) {
    delta += config.mvpBonus;
  }

  return Math.round(delta);
}

export function calculateSeasonSoftResetDr(
  currentDr: number,
  config: RankConfig = DEFAULT_RANK_CONFIG,
): number {
  const cleanCurrent = Math.max(0, Math.round(currentDr));
  const ratio = Math.min(0.95, Math.max(0.1, config.softResetKeepRatio));
  const base = Math.max(0, Math.round(config.softResetBaseDr));
  if (cleanCurrent <= base) {
    return cleanCurrent;
  }
  return Math.max(0, Math.round(base + (cleanCurrent - base) * ratio));
}

export function applySeasonSoftResetToProfile(
  profile: RankProfile,
  nextSeasonId: string,
  endedSeasonBadgeId: string,
  config: RankConfig = DEFAULT_RANK_CONFIG,
): RankProfile {
  const resetDr = calculateSeasonSoftResetDr(profile.dr, config);
  const resolved = resolveRankFromDr(resetDr, { qualifyForLegend: false });
  const seasonalBadges = Array.from(
    new Set([...(profile.seasonalBadges || []), ...(endedSeasonBadgeId ? [endedSeasonBadgeId] : [])]),
  );

  // Preserve lifetime statistics & highest rank
  return {
    ...profile,
    dr: resetDr,
    seasonDr: resetDr,
    weeklyDrDelta: 0,
    monthlyDrDelta: 0,
    seasonId: nextSeasonId,
    tier: resolved.tier,
    division: resolved.division,
    legendRankPosition: 0,
    legendExceptionGranted: false,
    isLegendEligible: false,
    verifiedTournaments: 0,
    verifiedWins: 0,
    verifiedMvps: 0,
    lifetimeTournaments: profile.lifetimeTournaments,
    lifetimeWins: profile.lifetimeWins,
    lifetimeMvps: profile.lifetimeMvps,
    highestDr: profile.highestDr,
    highestTier: profile.highestTier,
    highestDivision: profile.highestDivision,
    seasonalBadges,
  };
}

export function canModifyCompetitiveRating(params: {
  actorIsAdmin: boolean;
  verificationStatus?: VerificationStatus;
}): { ok: boolean; reason?: string } {
  if (!params.actorIsAdmin) {
    return { ok: false, reason: 'Unauthorized: players cannot modify DR, ranks, or verified results.' };
  }
  if (params.verificationStatus === 'Disputed' || params.verificationStatus === 'Invalidated') {
    return {
      ok: false,
      reason: `Cannot award DR while match result is ${params.verificationStatus}. Resolve dispute first.`,
    };
  }
  return { ok: true };
}

export function isDuplicateRatingKey(
  knownKeys: Set<string>,
  idempotencyKey: string,
): boolean {
  return !idempotencyKey || knownKeys.has(idempotencyKey);
}

export function canGrantLegendException(params: {
  actorIsAdmin: boolean;
  profile: Pick<RankProfile, 'dr' | 'verifiedTournaments' | 'isBanned'>;
  auditReason: string;
  config?: RankConfig;
}): { ok: boolean; reason?: string } {
  const cfg = params.config || DEFAULT_RANK_CONFIG;
  if (!params.actorIsAdmin) {
    return { ok: false, reason: 'Only authorized administrators can record a DeeNex Legend exception.' };
  }
  if (params.profile.isBanned) {
    return { ok: false, reason: 'Suspended players cannot receive DeeNex Legend.' };
  }
  if (params.profile.dr < cfg.legendMinDr) {
    return {
      ok: false,
      reason: `Minimum ${cfg.legendMinDr} DR required before DeeNex Legend exception eligibility.`,
    };
  }
  if (params.profile.verifiedTournaments < cfg.legendMinTournaments) {
    return {
      ok: false,
      reason: `Minimum ${cfg.legendMinTournaments} verified tournaments required for DeeNex Legend.`,
    };
  }
  if (!params.auditReason || params.auditReason.trim().length < 8) {
    return {
      ok: false,
      reason: 'An explicit audit reason (min 8 characters) is mandatory for DeeNex Legend exceptions.',
    };
  }
  return { ok: true };
}

export function buildInitialRankProfile(params: {
  uid: string;
  displayName: string;
  ign: string;
  username: string;
  photoURL: string;
  seasonId: string;
  nowMs?: number;
}): RankProfile {
  const nowMs = params.nowMs ?? Date.now();
  return {
    uid: params.uid,
    displayName: params.displayName,
    ign: params.ign,
    username: params.username,
    photoURL: params.photoURL,
    dr: 0,
    tier: 'IRON',
    division: 'V',
    highestDr: 0,
    highestTier: 'IRON',
    highestDivision: 'V',
    seasonId: params.seasonId,
    weeklyDrDelta: 0,
    weeklyKey: getWeekKey(nowMs),
    monthlyDrDelta: 0,
    monthlyKey: getMonthKey(nowMs),
    seasonDr: 0,
    verifiedTournaments: 0,
    verifiedWins: 0,
    verifiedMvps: 0,
    lifetimeTournaments: 0,
    lifetimeWins: 0,
    lifetimeMvps: 0,
    isLegendEligible: false,
    legendRankPosition: 0,
    legendExceptionGranted: false,
    equippedFrame: 'frame_default',
    equippedNameplate: 'plate_standard',
    equippedBadge: 'badge_iron',
    unlockedFrames: ['frame_default'],
    unlockedNameplates: ['plate_standard'],
    unlockedBadges: ['badge_iron'],
    seasonalBadges: [],
    isBanned: false,
    lastMatchVerifiedAtMs: 0,
  };
}
