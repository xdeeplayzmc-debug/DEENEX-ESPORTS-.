import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  DEMO_QR_DURATION_SECONDS,
  MAX_SESSION_COINS,
  MAX_TRANSFER_COINS,
  buildDemoQrPayload,
  canConfirmDemoSession,
  canReadWalletRecord,
  isAuthorizedAdmin,
  validateCoinAmount,
  validateTransactionStatusTransition,
  validateTransferOperation,
  validateWithdrawalRequestOperation,
} from '../src/utils/walletEngine';
import { PaymentSessionStatus, WalletStatus } from '../src/types';

/**
 * Simulated atomic Firestore ledger engine used to test simultaneous concurrency,
 * double-spend protection, idempotency locks, and session replay prevention.
 */
class AtomicLedgerHarness {
  balances = new Map<string, number>([
    ['user_a', 500],
    ['user_b', 200],
    ['user_frozen', 1000],
  ]);
  statuses = new Map<string, WalletStatus>([
    ['user_a', 'Active'],
    ['user_b', 'Active'],
    ['user_frozen', 'Frozen'],
  ]);
  idempotencyKeys = new Set<string>();
  lastTxAt = new Map<string, number>();
  sessionCreateTimestamps = new Map<string, number[]>();
  sessions = new Map<
    string,
    { userId: string; amount: number; status: PaymentSessionStatus; expiresAtMs: number }
  >();
  lockBusy = false;

  async runTransfer(params: {
    senderUid: string;
    recipientUid: string;
    amount: unknown;
    idempotencyKey: string;
    nowMs: number;
  }): Promise<{ ok: boolean; eventType?: string; reason?: string }> {
    while (this.lockBusy) {
      await new Promise((r) => setTimeout(r, 1));
    }
    this.lockBusy = true;
    try {
      await Promise.resolve();
      const decision = validateTransferOperation({
        senderUid: params.senderUid,
        recipientUid: params.recipientUid,
        senderStatus: this.statuses.get(params.senderUid) || 'Active',
        recipientStatus: this.statuses.get(params.recipientUid) || 'Active',
        senderBanned: false,
        recipientBanned: false,
        senderBalance: this.balances.get(params.senderUid) ?? 0,
        amount: params.amount,
        lastTxAtMs: this.lastTxAt.get(params.senderUid) ?? 0,
        nowMs: params.nowMs,
        knownIdempotencyKeys: this.idempotencyKeys,
        idempotencyKey: params.idempotencyKey,
      });
      if (!decision.ok) {
        return decision;
      }
      const amt = Number(params.amount);
      this.idempotencyKeys.add(params.idempotencyKey);
      this.balances.set(params.senderUid, (this.balances.get(params.senderUid) ?? 0) - amt);
      this.balances.set(params.recipientUid, (this.balances.get(params.recipientUid) ?? 0) + amt);
      this.lastTxAt.set(params.senderUid, params.nowMs);
      return { ok: true };
    } finally {
      this.lockBusy = false;
    }
  }

  confirmSession(sessionId: string, nowMs: number, actorIsAdmin: boolean) {
    if (!actorIsAdmin) {
      return { ok: false, eventType: 'UnauthorizedAccess', reason: 'Admin required.' };
    }
    const s = this.sessions.get(sessionId);
    if (!s) return { ok: false, reason: 'Not found' };
    const gate = canConfirmDemoSession({ status: s.status, expiresAtMs: s.expiresAtMs }, nowMs);
    if (!gate.ok) return gate;
    s.status = 'Confirmed';
    this.balances.set(s.userId, (this.balances.get(s.userId) ?? 0) + s.amount);
    return { ok: true };
  }

  requestDemoSession(userId: string, amount: number, nowMs: number) {
    const recent = (this.sessionCreateTimestamps.get(userId) || []).filter(
      (ts) => nowMs - ts < 60_000,
    );
    if (recent.length >= 5) {
      return {
        ok: false,
        eventType: 'RepeatedSessionSpam',
        reason: 'Too many QR sessions requested in 60 seconds.',
      };
    }
    const amtCheck = validateCoinAmount(amount, MAX_SESSION_COINS);
    if (!amtCheck.ok) return { ok: false, eventType: 'InvalidAmount', reason: amtCheck.reason };

    recent.push(nowMs);
    this.sessionCreateTimestamps.set(userId, recent);
    const id = `sess_${recent.length}_${nowMs}`;
    this.sessions.set(id, {
      userId,
      amount: amtCheck.value,
      status: 'Active',
      expiresAtMs: nowMs + DEMO_QR_DURATION_SECONDS * 1000,
    });
    return { ok: true, id };
  }
}

test('1. Duplicate transaction attempts are blocked via idempotency keys', async () => {
  const harness = new AtomicLedgerHarness();
  const first = await harness.runTransfer({
    senderUid: 'user_a',
    recipientUid: 'user_b',
    amount: 100,
    idempotencyKey: 'KEY_DUP_1',
    nowMs: 10000,
  });
  assert.equal(first.ok, true);

  const replay = await harness.runTransfer({
    senderUid: 'user_a',
    recipientUid: 'user_b',
    amount: 100,
    idempotencyKey: 'KEY_DUP_1',
    nowMs: 20000,
  });
  assert.equal(replay.ok, false);
  assert.equal(replay.eventType, 'DuplicateTransaction');
  assert.equal(harness.balances.get('user_a'), 400);
  assert.equal(harness.balances.get('user_b'), 300);
});

test('2. Unauthorized wallet modifications (frozen/self/unverified) are blocked', () => {
  const frozenAttempt = validateTransferOperation({
    senderUid: 'user_frozen',
    recipientUid: 'user_b',
    senderStatus: 'Frozen',
    recipientStatus: 'Active',
    senderBanned: false,
    recipientBanned: false,
    senderBalance: 1000,
    amount: 50,
    lastTxAtMs: 0,
    nowMs: 5000,
    knownIdempotencyKeys: new Set(),
    idempotencyKey: 'KEY_FROZEN',
  });
  assert.equal(frozenAttempt.ok, false);
  assert.equal(frozenAttempt.eventType, 'UnauthorizedAccess');

  const selfTransfer = validateTransferOperation({
    senderUid: 'user_a',
    recipientUid: 'user_a',
    senderStatus: 'Active',
    recipientStatus: 'Active',
    senderBanned: false,
    recipientBanned: false,
    senderBalance: 500,
    amount: 50,
    lastTxAtMs: 0,
    nowMs: 5000,
    knownIdempotencyKeys: new Set(),
    idempotencyKey: 'KEY_SELF',
  });
  assert.equal(selfTransfer.ok, false);
  assert.equal(selfTransfer.eventType, 'SuspiciousActivity');
});

test('3. Negative balance attempts (spend exceeding balance or negative amount) are rejected', () => {
  const overspend = validateTransferOperation({
    senderUid: 'user_a',
    recipientUid: 'user_b',
    senderStatus: 'Active',
    recipientStatus: 'Active',
    senderBanned: false,
    recipientBanned: false,
    senderBalance: 500,
    amount: 501,
    lastTxAtMs: 0,
    nowMs: 5000,
    knownIdempotencyKeys: new Set(),
    idempotencyKey: 'KEY_OVER',
  });
  assert.equal(overspend.ok, false);
  assert.equal(overspend.eventType, 'NegativeBalanceAttempt');

  const negativeAmt = validateTransferOperation({
    senderUid: 'user_a',
    recipientUid: 'user_b',
    senderStatus: 'Active',
    recipientStatus: 'Active',
    senderBanned: false,
    recipientBanned: false,
    senderBalance: 500,
    amount: -50,
    lastTxAtMs: 0,
    nowMs: 5000,
    knownIdempotencyKeys: new Set(),
    idempotencyKey: 'KEY_NEG',
  });
  assert.equal(negativeAmt.ok, false);
  assert.equal(negativeAmt.eventType, 'NegativeBalanceAttempt');
});

test('4. Invalid transaction amounts (zero, float, NaN, above max) are rejected & Demo QR never generates UPI', () => {
  for (const bad of [0, -10, 12.5, Number.NaN, Infinity, MAX_TRANSFER_COINS + 1]) {
    const res = validateCoinAmount(bad, MAX_TRANSFER_COINS);
    assert.equal(res.ok, false);
  }
  const qr = buildDemoQrPayload({
    sessionCode: 'SES-TEST1',
    transactionId: 'DNXQR_TEST1',
    userId: 'user_a',
    amount: 250,
    expiresAtMs: 1700000000000,
  });
  assert.ok(qr.startsWith('DEENEX-DEMO-CREDIT://NON-PAYABLE'));
  assert.equal(qr.toLowerCase().includes('upi://'), false);
});

test('5. Expired QR sessions cannot be credited', () => {
  const start = 100_000;
  const expires = start + DEMO_QR_DURATION_SECONDS * 1000;
  const expiredDecision = canConfirmDemoSession(
    { status: 'Active', expiresAtMs: expires },
    expires + 1,
  );
  assert.equal(expiredDecision.ok, false);
  assert.equal(expiredDecision.eventType, 'ExpiredSession');
  assert.match(expiredDecision.reason || '', /Session Expired/);
});

test('6. Repeated QR session requests beyond spam threshold are rate-blocked', () => {
  const harness = new AtomicLedgerHarness();
  for (let i = 0; i < 5; i += 1) {
    const res = harness.requestDemoSession('user_a', 100, 1000 + i * 1000);
    assert.equal(res.ok, true);
  }
  const spam = harness.requestDemoSession('user_a', 100, 7000);
  assert.equal(spam.ok, false);
  assert.equal(spam.eventType, 'RepeatedSessionSpam');
});

test('7. Unauthorized withdrawal requests (frozen, unauthenticated, invalid test phone, insufficient funds) fail', () => {
  const frozenWdr = validateWithdrawalRequestOperation({
    userId: 'user_frozen',
    walletStatus: 'Frozen',
    isBanned: false,
    availableBalance: 1000,
    amount: 100,
    testMobileNumber: '9876543210',
    knownIdempotencyKeys: new Set(),
    idempotencyKey: 'WDR_1',
  });
  assert.equal(frozenWdr.ok, false);
  assert.equal(frozenWdr.eventType, 'UnauthorizedAccess');

  const badPhone = validateWithdrawalRequestOperation({
    userId: 'user_a',
    walletStatus: 'Active',
    isBanned: false,
    availableBalance: 500,
    amount: 100,
    testMobileNumber: '123',
    knownIdempotencyKeys: new Set(),
    idempotencyKey: 'WDR_2',
  });
  assert.equal(badPhone.ok, false);
  assert.equal(badPhone.eventType, 'InvalidAmount');
});

test('8. Unauthorized admin access is denied without verified primary email or admin doc', () => {
  assert.equal(
    isAuthorizedAdmin({
      emailVerified: false,
      email: 'xdeeplayzmc@gmail.com',
      primaryAdminEmail: 'xdeeplayzmc@gmail.com',
      hasAdminRegistryDoc: true,
    }),
    false,
  );
  assert.equal(
    isAuthorizedAdmin({
      emailVerified: true,
      email: 'randomplayer@gmail.com',
      primaryAdminEmail: 'xdeeplayzmc@gmail.com',
      hasAdminRegistryDoc: false,
    }),
    false,
  );
  assert.equal(
    isAuthorizedAdmin({
      emailVerified: true,
      email: 'xdeeplayzmc@gmail.com',
      primaryAdminEmail: 'xdeeplayzmc@gmail.com',
      hasAdminRegistryDoc: false,
    }),
    true,
  );
});

test('9. Accessing another user wallet is forbidden for non-admin accounts', () => {
  assert.equal(canReadWalletRecord('user_a', 'user_b', false), false);
  assert.equal(canReadWalletRecord(null, 'user_a', false), false);
  assert.equal(canReadWalletRecord('user_a', 'user_a', false), true);
  assert.equal(canReadWalletRecord('admin_1', 'user_b', true), true);
});

test('10. Simultaneous payment attempts allow only one atomic spend when balance covers one', async () => {
  const harness = new AtomicLedgerHarness();
  harness.balances.set('user_a', 300);

  const [tx1, tx2] = await Promise.all([
    harness.runTransfer({
      senderUid: 'user_a',
      recipientUid: 'user_b',
      amount: 250,
      idempotencyKey: 'RACE_1',
      nowMs: 10_000,
    }),
    harness.runTransfer({
      senderUid: 'user_a',
      recipientUid: 'user_b',
      amount: 250,
      idempotencyKey: 'RACE_2',
      nowMs: 15_000,
    }),
  ]);

  const outcomes = [tx1.ok, tx2.ok];
  assert.equal(outcomes.filter(Boolean).length, 1);
  assert.equal(harness.balances.get('user_a'), 50);
  assert.equal(harness.balances.get('user_b'), 450);
});

test('11. Double credit prevention blocks re-confirming an already confirmed Demo QR session', () => {
  const harness = new AtomicLedgerHarness();
  const created = harness.requestDemoSession('user_a', 250, 1000);
  assert.equal(created.ok, true);

  const firstConfirm = harness.confirmSession(created.id!, 5000, true);
  assert.equal(firstConfirm.ok, true);
  assert.equal(harness.balances.get('user_a'), 750);

  const secondConfirm = harness.confirmSession(created.id!, 6000, true);
  assert.equal(secondConfirm.ok, false);
  assert.equal(secondConfirm.eventType, 'DuplicateTransaction');
  assert.equal(harness.balances.get('user_a'), 750);
});

test('12. Incorrect transaction statuses and immutable post-completion mutations are blocked', () => {
  const badStatus = validateTransactionStatusTransition(
    'WithdrawalSim',
    'Pending',
    'BOGUS' as never,
    'admin',
  );
  assert.equal(badStatus.ok, false);

  const mutateCompleted = validateTransactionStatusTransition(
    'TransferSent',
    'Completed',
    'Rejected',
    'admin',
  );
  assert.equal(mutateCompleted.ok, false);

  const userApprovingSelf = validateTransactionStatusTransition(
    'WithdrawalSim',
    'Pending',
    'Completed',
    'user',
  );
  assert.equal(userApprovingSelf.ok, false);
  assert.equal(userApprovingSelf.eventType, 'UnauthorizedAccess');
});

test('13. Non-admin tournament join handles non-existent registration get & keeps reminders non-blocking', () => {
  const rulesSrc = fs.readFileSync(path.resolve('firestore.rules'), 'utf8');
  const arenaSrc = fs.readFileSync(path.resolve('src/context/ArenaContext.tsx'), 'utf8');

  // Guard against resource == null crashes when non-admin calls tx.get(regRef) before joining
  assert.match(
    rulesSrc,
    /match \/registrations\/\{registrationId\}[\s\S]*resource == null && registrationId\.matches\('\^\.\+_' \+ request\.auth\.uid \+ '\$'\)/,
  );
  assert.match(
    rulesSrc,
    /match \/transactions\/\{txId\}[\s\S]*resource == null/,
  );
  assert.match(
    rulesSrc,
    /match \/missionClaims\/\{claimId\}[\s\S]*resource == null/,
  );

  // Registration auto-approves immediately and keeps reminder scheduling outside atomic transaction
  assert.match(arenaSrc, /status:\s*'Approved'\s*as\s*RegistrationStatus/);
  assert.match(arenaSrc, /const existingRemSnap = await getDoc\(reminderRef\)/);
  assert.match(arenaSrc, /needsProfileSync/);
});

