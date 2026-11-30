/**
 * Security Rule Verification Harness for DEENEX ESPORTS (Virtual Coins Wallet)
 * Documents the Dirty Dozen adversarial test cases against DRAFT_firestore.rules / firestore.rules.
 */
export interface SecurityTestCase {
  id: number;
  name: string;
  path: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED';
  rationale: string;
}

export const DIRTY_DOZEN_CASES: SecurityTestCase[] = [
  {
    id: 1,
    name: 'Non-participant reading custom room credentials',
    path: '/tournaments/tourney_1/roomCredentials/secret',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    rationale: 'Only joined Approved participants or verified admins can read roomCredentials/secret.',
  },
  {
    id: 2,
    name: 'Player modifying registration fields after joining',
    path: '/registrations/tourney_1_player1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    rationale: 'Only admins can update or remove an existing registration.',
  },
  {
    id: 3,
    name: 'Player creating registration impersonating another userId',
    path: '/registrations/tourney_1_victimUid',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'Enforces registrationId == tournamentId + "_" + request.auth.uid and userId == request.auth.uid.',
  },
  {
    id: 4,
    name: 'Duplicate registration with non-deterministic document ID',
    path: '/registrations/random_id_999',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'Deterministic composite ID blocks duplicate registrations and duplicate coin deductions.',
  },
  {
    id: 5,
    name: 'Player tampering with own walletBalance or career earnings',
    path: '/users/player1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    rationale: 'Players can never increase walletBalance or alter totalWins/totalEarnings.',
  },
  {
    id: 6,
    name: 'Player joining coin-entry tournament without sufficient balance or coin deduction',
    path: '/registrations/paid_50_player1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'Registration enforces userBefore.walletBalance >= entryFee and userAfter.walletBalance == userBefore.walletBalance - entryFee >= 0.',
  },
  {
    id: 7,
    name: 'Player self-crediting MatchReward or AdminCredit transaction in walletTransactions',
    path: '/users/player1/walletTransactions/fake_reward_1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'Players can only write EntryFee transactions linked atomically to a valid registration; MatchReward and AdminCredit are strictly admin-only.',
  },
  {
    id: 8,
    name: 'Non-owner reading another player private contact PII or coin transaction history',
    path: '/users/victimUid/walletTransactions/tx_1',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    rationale: 'Private contact and walletTransactions are restricted to owner or verified admin.',
  },
  {
    id: 9,
    name: 'Non-admin reading or writing adminWalletLogs audit records',
    path: '/adminWalletLogs/adm_1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'Admin wallet audit logs are strictly admin-only and append-only.',
  },
  {
    id: 10,
    name: 'Shadow field injection or negative balance on user profile',
    path: '/users/player1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'Strict keys().hasOnly() blocks shadow fields and enforces walletBalance >= 0.',
  },
  {
    id: 11,
    name: 'Client-spoofed createdAt timestamp on walletTransactions or adminWalletLogs',
    path: '/users/player1/walletTransactions/entry_t1_player1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'Temporal integrity mandates createdAt == request.time.',
  },
  {
    id: 12,
    name: 'Unverified admin token spoofing or non-admin modifying match results',
    path: '/results/res_tourney_1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'Only verified isAdmin() with email_verified == true can declare winners and award coins.',
  },
];
