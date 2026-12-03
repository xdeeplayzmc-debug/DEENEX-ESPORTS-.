import {
  ReferralConfig,
  ReferralRecord,
  ReferralStatus,
  UserProfile,
} from '../types';

export const DEFAULT_REFERRAL_CONFIG: ReferralConfig = {
  id: 'default',
  rewardCoins: 50,
  rewardXp: 100,
  requireEmailVerified: true,
  requireProfileComplete: true,
  requireTournamentJoin: false,
  expiryWindowDays: 14,
  maxDailyReferralsPerUser: 10,
  isActive: true,
  updatedBy: 'system',
};

export const REFERRAL_STORAGE_KEY = 'deenex_pending_referral';
export const REFERRAL_CODE_REGEX = /^[A-Z0-9]{6,16}$/;

/**
 * Deterministically derives a clean uppercase referral code from a Firebase UID
 * so every account receives a permanent unique handle.
 */
export function generateDeterministicReferralCode(uid: string): string {
  const clean = (uid || '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  if (!clean) return 'DNX000000';
  // Simple FNV-1a mix for uniqueness across similar UID prefixes
  let hash = 2166136261;
  for (let i = 0; i < clean.length; i += 1) {
    hash ^= clean.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const suffix = (hash >>> 0).toString(36).toUpperCase().padStart(5, '0').slice(-5);
  const head = clean.slice(0, 3).padEnd(3, 'X');
  return `DNX${head}${suffix}`.slice(0, 11);
}

export function normalizeReferralCode(raw: string): string {
  return (raw || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16);
}

export function buildReferralShareLink(code: string, origin?: string): string {
  const cleanCode = normalizeReferralCode(code);
  const baseOrigin =
    origin ||
    (typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://deenex-esports.vercel.app');
  const url = new URL(baseOrigin);
  if (cleanCode) {
    url.searchParams.set('ref', cleanCode);
  }
  return url.toString();
}

export function extractReferralCodeFromSearch(search: string): string {
  try {
    const params = new URLSearchParams(search.startsWith('?') ? search : `?${search}`);
    const raw = params.get('ref') || params.get('referral') || params.get('invite') || '';
    const norm = normalizeReferralCode(raw);
    return REFERRAL_CODE_REGEX.test(norm) ? norm : '';
  } catch {
    return '';
  }
}

export function computeDeviceHeuristicHash(): string {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return 'srv_env';
  }
  const raw = [
    navigator.userAgent || '',
    navigator.language || '',
    String(window.screen?.width || 0),
    String(window.screen?.height || 0),
    Intl.DateTimeFormat().resolvedOptions().timeZone || '',
  ].join('|');
  let hash = 5381;
  for (let i = 0; i < raw.length; i += 1) {
    hash = (hash * 33) ^ raw.charCodeAt(i);
  }
  return `dev_${(hash >>> 0).toString(36)}`;
}

/**
 * Checks whether Google Play Install Referrer bridge is exposed inside an Android APK/TWA wrapper,
 * cleanly distinguishing Web/PWA link attribution from native Play Install Referrer.
 */
export function detectReferralAttributionSource(): {
  source: 'web_link' | 'pwa_link' | 'play_install_referrer';
  label: string;
} {
  if (typeof window === 'undefined') {
    return { source: 'web_link', label: 'Web Referral Link' };
  }
  const win = window as unknown as {
    AndroidInstallReferrer?: { getReferrer?: () => string };
  };
  if (win.AndroidInstallReferrer && typeof win.AndroidInstallReferrer.getReferrer === 'function') {
    return { source: 'play_install_referrer', label: 'Play Store Install Referrer' };
  }
  const isStandalone =
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as unknown as { standalone?: boolean }).standalone === true;
  if (isStandalone) {
    return { source: 'pwa_link', label: 'Installed PWA Attribution' };
  }
  return { source: 'web_link', label: 'Web Browser Referral Link' };
}

export interface ReferralEligibilityResult {
  eligible: boolean;
  emailVerified: boolean;
  profileCompleted: boolean;
  tournamentJoined: boolean;
  expired: boolean;
  fraudRisk: boolean;
  reason: string;
}

/**
 * Evaluates whether a Pending referral satisfies all configured verification conditions
 * and anti-abuse rules before issuing coins or XP.
 */
export function evaluateReferralEligibility(params: {
  referral: ReferralRecord;
  referredUser: UserProfile | null;
  referrerUser: UserProfile | null;
  referredEmailVerified: boolean;
  referredJoinCount: number;
  config: ReferralConfig;
  referrerDailySuccessCount: number;
  nowMs?: number;
}): ReferralEligibilityResult {
  const nowMs = params.nowMs ?? Date.now();
  const { referral, referredUser, referrerUser, config } = params;

  if (!config.isActive) {
    return {
      eligible: false,
      emailVerified: params.referredEmailVerified,
      profileCompleted: false,
      tournamentJoined: params.referredJoinCount > 0,
      expired: false,
      fraudRisk: false,
      reason: 'Referral program is currently paused by administrator.',
    };
  }

  if (referral.referrerUid === referral.referredUid) {
    return {
      eligible: false,
      emailVerified: params.referredEmailVerified,
      profileCompleted: false,
      tournamentJoined: false,
      expired: false,
      fraudRisk: true,
      reason: 'Self-referral is strictly prohibited.',
    };
  }

  if (referral.status === 'Successful') {
    return {
      eligible: false,
      emailVerified: true,
      profileCompleted: true,
      tournamentJoined: true,
      expired: false,
      fraudRisk: false,
      reason: 'Referral reward already credited (duplicate blocked).',
    };
  }

  if (referral.status === 'Rejected') {
    return {
      eligible: false,
      emailVerified: params.referredEmailVerified,
      profileCompleted: false,
      tournamentJoined: false,
      expired: false,
      fraudRisk: true,
      reason: referral.fraudReason || 'Referral was rejected during moderation.',
    };
  }

  if (nowMs > referral.expiresAtMs || referral.status === 'Expired') {
    return {
      eligible: false,
      emailVerified: params.referredEmailVerified,
      profileCompleted: false,
      tournamentJoined: false,
      expired: true,
      fraudRisk: false,
      reason: 'Referral verification window expired.',
    };
  }

  if (!referredUser || referredUser.isBanned || !referrerUser || referrerUser.isBanned) {
    return {
      eligible: false,
      emailVerified: params.referredEmailVerified,
      profileCompleted: false,
      tournamentJoined: false,
      expired: false,
      fraudRisk: true,
      reason: 'Referred or referrer account is suspended or missing.',
    };
  }

  if (params.referrerDailySuccessCount >= config.maxDailyReferralsPerUser) {
    return {
      eligible: false,
      emailVerified: params.referredEmailVerified,
      profileCompleted: Boolean(referredUser.ign && referredUser.ffUid),
      tournamentJoined: params.referredJoinCount > 0,
      expired: false,
      fraudRisk: true,
      reason: `Daily referral cap (${config.maxDailyReferralsPerUser}) reached for referrer.`,
    };
  }

  const emailVerified = Boolean(params.referredEmailVerified);
  const profileCompleted = Boolean(
    referredUser.ign.trim().length >= 2 && /^[0-9]{8,12}$/.test((referredUser.ffUid || '').trim()),
  );
  const tournamentJoined = params.referredJoinCount > 0 || (referredUser.totalJoined || 0) > 0;

  if (config.requireEmailVerified && !emailVerified) {
    return {
      eligible: false,
      emailVerified,
      profileCompleted,
      tournamentJoined,
      expired: false,
      fraudRisk: false,
      reason: 'Invited player must verify their email first.',
    };
  }
  if (config.requireProfileComplete && !profileCompleted) {
    return {
      eligible: false,
      emailVerified,
      profileCompleted,
      tournamentJoined,
      expired: false,
      fraudRisk: false,
      reason: 'Invited player must complete Free Fire IGN and 8–12 digit UID.',
    };
  }
  if (config.requireTournamentJoin && !tournamentJoined) {
    return {
      eligible: false,
      emailVerified,
      profileCompleted,
      tournamentJoined,
      expired: false,
      fraudRisk: false,
      reason: 'Invited player must join at least 1 tournament.',
    };
  }

  return {
    eligible: true,
    emailVerified,
    profileCompleted,
    tournamentJoined,
    expired: false,
    fraudRisk: false,
    reason: 'All referral verification conditions satisfied.',
  };
}

export function validateNewReferralAttribution(params: {
  referrerUid: string;
  referredUid: string;
  referredUserAlreadyExisted: boolean;
  existingReferralForReferredUser: boolean;
  referredUserTotalJoined: number;
  config: ReferralConfig;
}): { ok: boolean; status: ReferralStatus; reason: string } {
  if (!params.config.isActive) {
    return { ok: false, status: 'Rejected', reason: 'Referral program is currently disabled.' };
  }
  if (!params.referrerUid || !params.referredUid) {
    return { ok: false, status: 'Rejected', reason: 'Invalid referral participant ID.' };
  }
  if (params.referrerUid === params.referredUid) {
    return { ok: false, status: 'Rejected', reason: 'You cannot refer your own account.' };
  }
  if (params.existingReferralForReferredUser) {
    return { ok: false, status: 'Rejected', reason: 'Account already has a referral owner.' };
  }
  if (params.referredUserAlreadyExisted || params.referredUserTotalJoined > 0) {
    return {
      ok: false,
      status: 'Rejected',
      reason: 'Only brand-new DeeNex registrations are eligible for referrals.',
    };
  }
  return { ok: true, status: 'Pending', reason: 'Referral attribution recorded as Pending.' };
}

export function summarizePlayerReferrals(records: ReferralRecord[]) {
  let totalInvited = 0;
  let successful = 0;
  let pending = 0;
  let rejectedOrExpired = 0;
  let coinsEarned = 0;

  for (const r of records) {
    totalInvited += 1;
    if (r.status === 'Successful') {
      successful += 1;
      coinsEarned += r.rewardCoins || 0;
    } else if (r.status === 'Pending') {
      pending += 1;
    } else {
      rejectedOrExpired += 1;
    }
  }

  return {
    totalInvited,
    successful,
    pending,
    rejectedOrExpired,
    coinsEarned,
  };
}
