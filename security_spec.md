# DEENEX ESPORTS Security Specification & Payload TDD

## 1. Data Invariants
1. **Tournament & Room Credential Isolation & Release Control**: Public tournament listings never contain Custom Room ID or Room Password. Credentials live under `/tournaments/{tournamentId}/roomCredentials/secret` and are strictly readable only by approved participants (`registrations/{tournamentId}_{uid}.status == 'Approved'`) when the admin marks them visible (`isVisible == true` and `revealAt == 0 || request.time.toMillis() >= revealAt`), or by verified admins.
2. **Duplicate Registration & Deduction Prevention**: Registrations use deterministic document IDs (`{tournamentId}_{userId}`), and creation enforces `registrationId == incoming().tournamentId + '_' + request.auth.uid`. Entry coin deductions write deterministic ledger IDs (`entry_{tournamentId}_{userId}`) atomically and verify `!exists(...)` so coins can never be deducted twice for the same tournament.
3. **Zero Self-Approval & Zero Self-Promotion**: Players can only create registrations with `status == 'Pending'` and cannot update `status`, `isBanned`, `totalWins`, or `totalEarnings`.
4. **PII Isolation**: Player email and optional mobile phone reside in `/users/{userId}/private/contact`, readable only by the owner or an admin.
5. **Atomic Slot Accounting & Virtual Coin Deduction**: Incrementing `tournaments/{tournamentId}.registeredCount` and registering for a tournament requires an atomic transaction with `existsAfter` / `getAfter` verifying `userBefore.walletBalance >= tournament.entryFee` and `userAfter.walletBalance == userBefore.walletBalance - tournament.entryFee` with `userAfter.walletBalance >= 0`.
6. **Zero Self-Crediting & Free Platform Enforcement**: Players can never increase their own `walletBalance`. Real-money deposits and bank withdrawals are disabled at the rule layer (default-deny). Only verified admins can credit or correct player virtual coin balances and declare winner rewards.
7. **Immutable Player & Admin Transaction Ledgers**: Both `/users/{userId}/walletTransactions/{txId}` and `/adminWalletLogs/{logId}` are append-only (`allow update, delete: if false;`), preserving an unalterable record of every entry deduction, refund, winner reward, and admin credit/correction.
8. **Verified Admin Boundary**: Admin privileges require `request.auth.token.email_verified == true` matching the primary admin email or an entry in `/admins/{uid}`. Only verified admins can declare match results (`results/{resultId}`), award winner virtual coins (`prize_{tournamentId}_{uid}`), or write `/adminWalletLogs/{logId}`.

## 2. Dirty Dozen Adversarial Payloads
1. Unapproved user reading `/tournaments/t1/roomCredentials/secret` -> `PERMISSION_DENIED`
2. Pending user updating own `/registrations/t1_u1` `status` to `'Approved'` -> `PERMISSION_DENIED`
3. User creating registration with `userId` belonging to another user -> `PERMISSION_DENIED`
4. User creating registration with arbitrary ID (bypassing `{tournamentId}_{uid}`) -> `PERMISSION_DENIED`
5. User increasing own `walletBalance`, `totalWins`, or `totalEarnings` on `/users/{uid}` update -> `PERMISSION_DENIED`
6. User joining a 50-Coin tournament with `walletBalance < 50` or without deducting `entryFee` -> `PERMISSION_DENIED`
7. User attempting to create a duplicate `entry_{tournamentId}_{uid}` deduction or write `MatchReward` / `AdminCredit` in `/users/{uid}/walletTransactions` -> `PERMISSION_DENIED`
8. Non-owner reading another user's `/users/{otherUid}/private/contact` or `/users/{otherUid}/walletTransactions/{txId}` -> `PERMISSION_DENIED`
9. Normal player attempting to read or create `/adminWalletLogs/{logId}` -> `PERMISSION_DENIED`
10. Shadow field injection (`isAdmin: true`, `extraField: 1`) or negative `walletBalance` on `/users/{uid}` -> `PERMISSION_DENIED`
11. Client-spoofed `createdAt` timestamp not equal to `request.time` -> `PERMISSION_DENIED`
12. Unverified email admin token spoofing or non-admin declaring match rewards in `/results/{id}` -> `PERMISSION_DENIED`
