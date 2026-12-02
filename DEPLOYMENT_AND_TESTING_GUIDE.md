# DEENEX ESPORTS — DNex Coins Virtual Wallet Architecture & Deployment Guide

## 1. Starter Tier Live Architecture (`potent-list-47cvm`)

This application is configured specifically for the Firebase **Starter Tier** (no Cloud Billing / IAM service-account admin dependencies in `server.ts`), while enforcing bank-style ledger integrity and strict non-monetary compliance:

- **Currency**: **DeeNex Coins (`DNex Coins`)** — strictly virtual demo credits only. Not pegged to INR/fiat, not purchasable with real money, never real UPI QRs, and never real bank/cash payouts.
- **Database**: Cloud Firestore database `ai-studio-84b3c218-88f0-46b8-9a6e-0e580e9ba54b`.
- **Collections**:
  - `users` & `users/{uid}/notifications`: Player account & per-user wallet/security alerts.
  - `wallets`: Authoritative user wallet balance, `totalCreditsReceived`, `totalCreditsSpent`, `status` (`Active` / `Frozen`), and `lastTxId` / `lastTxAt`.
  - `transactions`: Immutable double-entry & tournament ledger (`DemoCredit`, `TransferSent`, `TransferReceived`, `WithdrawalSim`, `WithdrawalRefund`, `EntryFee`, `MatchReward`, `Refund`, `AdminCredit`, `AdminCorrection`).
  - `payment_sessions`: Demo QR verification sessions (`Active`, `PendingVerification`, `Confirmed`, `Expired`, `Rejected`) with strict 2-minute `expiresAtMs`.
  - `withdrawal_requests`: Simulation-only withdrawal requests (`Pending`, `Approved`, `Rejected`, `Cancelled`) using `TEST` mobile numbers.
  - `admin_logs`: Complete administrative audit trail.
  - `security_events`: Recorded blocked attempts (`DuplicateTransaction`, `NegativeBalanceAttempt`, `ExpiredSession`, `RateLimitExceeded`, `InvalidAmount`, `UnauthorizedAccess`, `RepeatedSessionSpam`, `SuspiciousActivity`).
  - `player_directory` & `usernames`: Safe public-facing recipient lookup directory without exposing private user balances or emails.

## 2. Security Rules Enforcement (`firestore.rules`)

- Default deny on all unmatched paths.
- Users can only read their own `wallets`, `transactions`, `payment_sessions`, `withdrawal_requests`, and `users/{uid}/notifications`.
- Only `isAdmin()` (verified admin email or `/admins/{uid}` registry) can confirm demo QR credits, adjust balances, freeze/unfreeze wallets, approve/reject withdrawal simulations, or view `admin_logs` / `security_events`.
- P2P transfers validate positive integer balances, prevent negative balances (`resource.data.balance >= amount`), preserve `sender < recipient` privacy (sender cannot read recipient balance), and enforce whole-coin invariants.

## 3. Deploying Firestore Rules

```bash
npx eslint firestore.rules
firebase deploy --only firestore:rules
```

## 4. Upgrading to Firebase Cloud Functions (Blaze Tier Ready)

Deployable 2nd Gen Cloud Functions source code is provided separately in `/functions/src/index.ts` (`createDemoPaymentSession`, `confirmDemoPaymentSession`, `transferDnexCoins`, `toggleWalletFreeze`, `expireStalePaymentSessions`):

```bash
cd functions
npm install
npm run build
firebase deploy --only functions
```

## 5. Running Automated Security, Wallet & Rank Tests

The automated wallet security and competitive Rank System suites (`walletSecurity.test.ts` + `rankSystem.test.ts` covering all 10 rank thresholds, `V..I` divisions, Top-100 `DEENEX LEGEND` cap & eligibility, idempotency anti-duplication, disputed/invalidated locks, non-admin write blocks, and season soft resets) run via:

```bash
npm test
```

## 6. Competitive Rank System (`DeeNex Rating / DR`)

- **10 Tiers**: `IRON` (0–499), `BRONZE` (500–999), `SILVER` (1000–1499), `GOLD` (1500–1999), `PLATINUM` (2000–2499), `DIAMOND` (2500–2999), `MASTER` (3000–3499), `GRANDMASTER` (3500–3999), `CHALLENGER` (4000–4499) with divisions `V, IV, III, II, I`, plus `DEENEX_LEGEND` strictly capped to the Top 100 eligible active players (`>= 4500 DR`, `>= 3` verified tournaments, recent match activity).
- **Rank Collections**:
  - `rank_config`: Global configurable DR deltas, Legend eligibility criteria, and soft-reset ratio.
  - `rank_profiles`: Player competitive ratings, lifetime/seasonal records, highest rank, Top-100 standing, and unlocked cosmetic frames/nameplates/badges.
  - `rating_history` & `rank_history`: Immutable verified DR ledger with deterministic `idempotencyKey` and rank-promotion milestones.
  - `match_verifications`: Per-tournament verification status (`Pending`, `Verified`, `Disputed`, `Invalidated`) preventing DR issuance until resolved.
  - `seasons` & `season_snapshots`: Seasonal definitions and historical Top-100 archives before soft resets.
  - `rank_audit_logs`: Immutable audit log for admin adjustments, `DEENEX LEGEND` audited exceptions, rule updates, and season transitions.
- **Starter Tier vs Blaze Cloud Functions**:
  - On Starter Tier, players can only initialize their own baseline `0 DR / IRON V` profile and equip unlocked cosmetics; DR, tiers, verified stats, disputes, and seasons are restricted to `isAdmin()` via atomic Firestore transactions in `firestore.rules`.
  - When upgrading to Blaze, deploy `/functions/src/index.ts` including `processVerifiedTournamentRating`, `adminAdjustPlayerRating`, and `closeCompetitiveSeason`.

