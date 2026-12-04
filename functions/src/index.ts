/**
 * Deployable Firebase Cloud Functions (2nd Gen) for DEENEX ESPORTS — DNex Coins Virtual Wallet.
 *
 * Designed for future Firebase Blaze Tier deployment without affecting Starter Tier Vite/Express runtime.
 * Target Firestore Database ID: ai-studio-84b3c218-88f0-46b8-9a6e-0e580e9ba54b
 */

import { initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';

initializeApp();

const DATABASE_ID = process.env.DEENEX_FIRESTORE_DB || 'ai-studio-84b3c218-88f0-46b8-9a6e-0e580e9ba54b';
const PRIMARY_ADMIN_EMAIL = 'xdeeplayzmc@gmail.com';
const db = getFirestore(DATABASE_ID);

const DEMO_QR_DURATION_MS = 120 * 1000;
const RATE_LIMIT_MS = 3000;
const MAX_COINS_PER_TX = 100000;

async function assertVerifiedAdmin(uid: string | undefined, email: string | undefined, emailVerified: boolean | undefined): Promise<void> {
  if (!uid || !emailVerified) {
    throw new HttpsError('unauthenticated', 'Verified authentication is required.');
  }
  if (email === PRIMARY_ADMIN_EMAIL) return;
  const adminSnap = await db.doc(`admins/${uid}`).get();
  if (!adminSnap.exists) {
    throw new HttpsError('permission-denied', 'Administrator privileges required.');
  }
}

function assertWholeCoinAmount(raw: unknown, max = MAX_COINS_PER_TX): number {
  const num = Number(raw);
  if (!Number.isInteger(num) || num < 1 || num > max) {
    throw new HttpsError('invalid-argument', `Amount must be a whole integer between 1 and ${max}.`);
  }
  return num;
}

export const createDemoPaymentSession = onCall(async (request) => {
  const auth = request.auth;
  if (!auth?.uid) {
    throw new HttpsError('unauthenticated', 'Sign in required.');
  }
  const amount = assertWholeCoinAmount(request.data?.amount, MAX_COINS_PER_TX);
  const nowMs = Date.now();
  const expiresAtMs = nowMs + DEMO_QR_DURATION_MS;
  const sessionCode = `SES-${nowMs.toString(36).toUpperCase().slice(-5)}${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  const transactionId = `DNXQR_${nowMs}_${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
  const qrPayload = `DEENEX-DEMO-CREDIT://NON-PAYABLE?sid=${encodeURIComponent(sessionCode)}&tx=${encodeURIComponent(transactionId)}&uid=${encodeURIComponent(auth.uid)}&amt=${amount}&exp=${expiresAtMs}&mode=DEMO_ONLY`;

  const sessionRef = db.collection('payment_sessions').doc();
  await sessionRef.set({
    sessionCode,
    transactionId,
    userId: auth.uid,
    userName: auth.token.name || 'Player',
    amount,
    qrPayload,
    status: 'Active',
    expiresAtMs,
    durationSeconds: 120,
    confirmedBy: '',
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });

  return {
    id: sessionRef.id,
    sessionCode,
    transactionId,
    qrPayload,
    expiresAtMs,
  };
});

export const confirmDemoPaymentSession = onCall(async (request) => {
  await assertVerifiedAdmin(request.auth?.uid, request.auth?.token.email, request.auth?.token.email_verified);
  const sessionId = String(request.data?.sessionId || '').trim();
  const note = String(request.data?.note || '').trim().slice(0, 160);
  if (!sessionId) {
    throw new HttpsError('invalid-argument', 'sessionId is required.');
  }

  const nowMs = Date.now();
  await db.runTransaction(async (tx) => {
    const sessionRef = db.doc(`payment_sessions/${sessionId}`);
    const sessionSnap = await tx.get(sessionRef);
    if (!sessionSnap.exists) {
      throw new HttpsError('not-found', 'Demo payment session not found.');
    }
    const sess = sessionSnap.data()!;
    if (sess.status === 'Confirmed') {
      throw new HttpsError('already-exists', 'Double credit blocked: session already confirmed.');
    }
    if (sess.status === 'Rejected') {
      throw new HttpsError('failed-precondition', 'Rejected session cannot be confirmed.');
    }
    if (sess.status === 'Expired' || nowMs > Number(sess.expiresAtMs || 0)) {
      tx.update(sessionRef, { status: 'Expired', updatedAt: FieldValue.serverTimestamp() });
      throw new HttpsError('deadline-exceeded', 'Session Expired — Try Again.');
    }

    const walletRef = db.doc(`wallets/${sess.userId}`);
    const userRef = db.doc(`users/${sess.userId}`);
    const walletSnap = await tx.get(walletRef);
    const userSnap = await tx.get(userRef);

    const amount = assertWholeCoinAmount(sess.amount, MAX_COINS_PER_TX);
    const currentBal = walletSnap.exists
      ? Number(walletSnap.data()?.balance || 0)
      : Number(userSnap.data()?.walletBalance || 0);
    const nextBal = currentBal + amount;
    const txDocId = sess.transactionId || `DNXQR_${sessionId}`;

    tx.update(sessionRef, {
      status: 'Confirmed',
      confirmedBy: request.auth!.uid,
      confirmedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });

    tx.set(
      walletRef,
      {
        userId: sess.userId,
        currency: 'DNex Coins',
        balance: nextBal,
        totalCreditsReceived: Number(walletSnap.data()?.totalCreditsReceived || 0) + amount,
        totalCreditsSpent: Number(walletSnap.data()?.totalCreditsSpent || 0),
        status: walletSnap.data()?.status || 'Active',
        lastTxId: txDocId,
        lastTxAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );

    if (userSnap.exists) {
      tx.update(userRef, { walletBalance: nextBal, updatedAt: FieldValue.serverTimestamp() });
    }

    tx.set(db.doc(`transactions/${txDocId}`), {
      txGroupId: txDocId,
      idempotencyKey: `DEMO_${sessionId}`,
      userId: sess.userId,
      userName: sess.userName || 'Player',
      counterpartyId: request.auth!.uid,
      counterpartyName: 'DEENEX Admin Verification',
      type: 'DemoCredit',
      direction: 'credit',
      amount,
      balanceBefore: currentBal,
      balanceAfter: nextBal,
      status: 'Completed',
      description: note || `Demo QR verified credit (${sess.sessionCode})`,
      sessionId,
      referenceId: sess.sessionCode,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });

    tx.set(db.collection('admin_logs').doc(), {
      adminUid: request.auth!.uid,
      adminName: request.auth!.token.name || 'Admin',
      targetUserId: sess.userId,
      targetUserName: sess.userName || 'Player',
      action: 'ConfirmDemoPaymentSession',
      category: 'DemoCredit',
      amount,
      balanceBefore: currentBal,
      balanceAfter: nextBal,
      referenceId: sessionId,
      note: note || `Confirmed Demo QR ${sess.sessionCode}`,
      createdAt: FieldValue.serverTimestamp(),
    });
  });

  return { ok: true };
});

export const transferDnexCoins = onCall(async (request) => {
  const senderUid = request.auth?.uid;
  if (!senderUid) {
    throw new HttpsError('unauthenticated', 'Sign in required.');
  }
  const recipientUid = String(request.data?.recipientUid || '').trim();
  const description = String(request.data?.description || '').trim().slice(0, 120);
  const idempotencyKey = String(request.data?.idempotencyKey || '').trim().slice(0, 80);
  const amount = assertWholeCoinAmount(request.data?.amount, MAX_COINS_PER_TX);

  if (!recipientUid || recipientUid === senderUid) {
    throw new HttpsError('invalid-argument', 'Valid other recipientUid required.');
  }

  const txGroupId = idempotencyKey || `DNXTX_${Date.now()}_${Math.random().toString(36).slice(2, 7).toUpperCase()}`;

  await db.runTransaction(async (tx) => {
    const senderOutRef = db.doc(`transactions/${txGroupId}_OUT`);
    const existingOut = await tx.get(senderOutRef);
    if (existingOut.exists) {
      throw new HttpsError('already-exists', 'Duplicate transaction blocked.');
    }

    const senderWalletRef = db.doc(`wallets/${senderUid}`);
    const recipWalletRef = db.doc(`wallets/${recipientUid}`);
    const senderUserRef = db.doc(`users/${senderUid}`);
    const recipUserRef = db.doc(`users/${recipientUid}`);

    const [swSnap, rwSnap, suSnap, ruSnap] = await Promise.all([
      tx.get(senderWalletRef),
      tx.get(recipWalletRef),
      tx.get(senderUserRef),
      tx.get(recipUserRef),
    ]);

    if (!suSnap.exists || !ruSnap.exists) {
      throw new HttpsError('not-found', 'Sender or recipient account not found.');
    }
    if (swSnap.data()?.status === 'Frozen' || rwSnap.data()?.status === 'Frozen') {
      throw new HttpsError('failed-precondition', 'One of the wallets is frozen.');
    }

    const lastTxAtMs = typeof swSnap.data()?.lastTxAt?.toMillis === 'function' ? swSnap.data()!.lastTxAt.toMillis() : 0;
    if (lastTxAtMs > 0 && Date.now() - lastTxAtMs < RATE_LIMIT_MS) {
      throw new HttpsError('resource-exhausted', 'Rate limit exceeded. Wait 3 seconds.');
    }

    const senderBefore = Number(swSnap.data()?.balance ?? suSnap.data()?.walletBalance ?? 0);
    if (senderBefore < amount) {
      throw new HttpsError('failed-precondition', 'Insufficient DNex Coins balance.');
    }
    const recipBefore = Number(rwSnap.data()?.balance ?? ruSnap.data()?.walletBalance ?? 0);
    const senderAfter = senderBefore - amount;
    const recipAfter = recipBefore + amount;

    tx.set(
      senderWalletRef,
      {
        userId: senderUid,
        currency: 'DNex Coins',
        balance: senderAfter,
        totalCreditsSpent: Number(swSnap.data()?.totalCreditsSpent || 0) + amount,
        status: 'Active',
        lastTxId: `${txGroupId}_OUT`,
        lastTxAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );

    tx.set(
      recipWalletRef,
      {
        userId: recipientUid,
        currency: 'DNex Coins',
        balance: recipAfter,
        totalCreditsReceived: Number(rwSnap.data()?.totalCreditsReceived || 0) + amount,
        status: 'Active',
        lastTxId: `${txGroupId}_IN`,
        lastTxAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );

    tx.update(senderUserRef, { walletBalance: senderAfter, updatedAt: FieldValue.serverTimestamp() });
    tx.update(recipUserRef, { walletBalance: recipAfter, updatedAt: FieldValue.serverTimestamp() });

    const senderName = String(suSnap.data()?.ign || suSnap.data()?.displayName || 'Player');
    const recipName = String(ruSnap.data()?.ign || ruSnap.data()?.displayName || 'Player');

    tx.set(senderOutRef, {
      txGroupId,
      idempotencyKey: txGroupId,
      userId: senderUid,
      userName: senderName,
      counterpartyId: recipientUid,
      counterpartyName: recipName,
      type: 'TransferSent',
      direction: 'debit',
      amount,
      balanceBefore: senderBefore,
      balanceAfter: senderAfter,
      status: 'Completed',
      description: description || `Sent DNex Coins to ${recipName}`,
      sessionId: '',
      referenceId: txGroupId,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });

    tx.set(db.doc(`transactions/${txGroupId}_IN`), {
      txGroupId,
      idempotencyKey: txGroupId,
      userId: recipientUid,
      userName: recipName,
      counterpartyId: senderUid,
      counterpartyName: senderName,
      type: 'TransferReceived',
      direction: 'credit',
      amount,
      balanceBefore: recipBefore,
      balanceAfter: recipAfter,
      status: 'Completed',
      description: description || `Received DNex Coins from ${senderName}`,
      sessionId: '',
      referenceId: txGroupId,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
  });

  return { txGroupId };
});

export const toggleWalletFreeze = onCall(async (request) => {
  await assertVerifiedAdmin(request.auth?.uid, request.auth?.token.email, request.auth?.token.email_verified);
  const targetUid = String(request.data?.targetUid || '').trim();
  const nextStatus = request.data?.nextStatus === 'Frozen' ? 'Frozen' : 'Active';
  if (!targetUid) {
    throw new HttpsError('invalid-argument', 'targetUid is required.');
  }

  await db.doc(`wallets/${targetUid}`).set(
    {
      userId: targetUid,
      currency: 'DNex Coins',
      status: nextStatus,
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true },
  );

  await db.collection('admin_logs').add({
    adminUid: request.auth!.uid,
    adminName: request.auth!.token.name || 'Admin',
    targetUserId: targetUid,
    targetUserName: targetUid,
    action: nextStatus === 'Frozen' ? 'FreezeWallet' : 'UnfreezeWallet',
    category: 'WalletStatus',
    amount: 0,
    balanceBefore: 0,
    balanceAfter: 0,
    referenceId: targetUid,
    note: `Wallet status set to ${nextStatus}`,
    createdAt: FieldValue.serverTimestamp(),
  });

  return { ok: true, status: nextStatus };
});

export const expireStalePaymentSessions = onSchedule('every 5 minutes', async () => {
  const nowMs = Date.now();
  const snap = await db
    .collection('payment_sessions')
    .where('status', 'in', ['Active', 'PendingVerification'])
    .where('expiresAtMs', '<=', nowMs)
    .limit(200)
    .get();

  if (snap.empty) return;
  const batch = db.batch();
  for (const docSnap of snap.docs) {
    batch.update(docSnap.ref, {
      status: 'Expired',
      updatedAt: FieldValue.serverTimestamp(),
    });
  }
  await batch.commit();
});

// =========================================================================
// COMPETITIVE RANK SYSTEM — BLAZE-READY CLOUD FUNCTIONS (2ND GEN)
// =========================================================================

type FunctionRankTier =
  | 'IRON'
  | 'BRONZE'
  | 'SILVER'
  | 'GOLD'
  | 'PLATINUM'
  | 'DIAMOND'
  | 'MASTER'
  | 'GRANDMASTER'
  | 'CHALLENGER'
  | 'DEENEX_LEGEND';

const FUNC_DIVISIONS = ['V', 'IV', 'III', 'II', 'I'] as const;
const FUNC_TIERS: FunctionRankTier[] = [
  'IRON',
  'BRONZE',
  'SILVER',
  'GOLD',
  'PLATINUM',
  'DIAMOND',
  'MASTER',
  'GRANDMASTER',
  'CHALLENGER',
];

function resolveTierFromDrFn(dr: number, qualifyForLegend = false, legendMinDr = 4500) {
  const clean = Math.max(0, Math.round(dr));
  if (qualifyForLegend && clean >= legendMinDr) {
    return { tier: 'DEENEX_LEGEND' as FunctionRankTier, division: '' };
  }
  if (clean >= 4000) {
    const divIdx = Math.min(4, Math.floor(Math.min(499, clean - 4000) / 100));
    return { tier: 'CHALLENGER' as FunctionRankTier, division: FUNC_DIVISIONS[divIdx] };
  }
  const tierIdx = Math.min(8, Math.floor(clean / 500));
  const divIdx = Math.min(4, Math.floor((clean - tierIdx * 500) / 100));
  return { tier: FUNC_TIERS[tierIdx], division: FUNC_DIVISIONS[divIdx] };
}

export const processVerifiedTournamentRating = onCall(async (request) => {
  await assertVerifiedAdmin(
    request.auth?.uid,
    request.auth?.token.email,
    request.auth?.token.email_verified,
  );
  const tournamentId = String(request.data?.tournamentId || '').trim();
  const seasonId = String(request.data?.seasonId || 'season_1').trim();
  const participants = Array.isArray(request.data?.participants) ? request.data.participants : [];

  if (!tournamentId || participants.length === 0) {
    throw new HttpsError('invalid-argument', 'tournamentId and participants are required.');
  }

  await db.runTransaction(async (tx) => {
    const verificationRef = db.doc(`match_verifications/${tournamentId}`);
    const verificationSnap = await tx.get(verificationRef);
    if (verificationSnap.exists) {
      const status = String(verificationSnap.data()?.status || '');
      if (status === 'Disputed' || status === 'Invalidated') {
        throw new HttpsError('failed-precondition', `Match is ${status}; resolve before awarding DR.`);
      }
      if (status === 'Verified') {
        throw new HttpsError('already-exists', 'Tournament ratings already verified and processed.');
      }
    }

    const configSnap = await tx.get(db.doc('rank_config/default'));
    const legendMinDr = Number(configSnap.data()?.legendMinDr || 4500);

    for (const p of participants) {
      const uid = String(p.userId || '').trim();
      if (!uid) continue;

      const ledgerId = `rt_${tournamentId}_${seasonId}_${uid}`;
      const ledgerRef = db.doc(`rating_history/${ledgerId}`);
      const ledgerSnap = await tx.get(ledgerRef);
      if (ledgerSnap.exists) {
        throw new HttpsError('already-exists', `Duplicate rating entry blocked for ${uid}.`);
      }

      const rankRef = db.doc(`rank_profiles/${uid}`);
      const rankSnap = await tx.get(rankRef);
      const prevDr = rankSnap.exists ? Number(rankSnap.data()?.dr || 0) : 0;
      const delta = Math.trunc(Number(p.drDelta || 0));
      const nextDr = Math.max(0, prevDr + delta);
      const prevTier = resolveTierFromDrFn(prevDr, false, legendMinDr);
      const nextTier = resolveTierFromDrFn(nextDr, false, legendMinDr);

      tx.set(
        rankRef,
        {
          uid,
          dr: nextDr,
          seasonDr: Math.max(0, (rankSnap.data()?.seasonDr || 0) + delta),
          tier: nextTier.tier,
          division: nextTier.division,
          highestDr: Math.max(rankSnap.data()?.highestDr || 0, nextDr),
          verifiedTournaments: Number(rankSnap.data()?.verifiedTournaments || 0) + 1,
          verifiedWins: Number(rankSnap.data()?.verifiedWins || 0) + (p.placement === 1 || p.wonMatch ? 1 : 0),
          verifiedMvps: Number(rankSnap.data()?.verifiedMvps || 0) + (p.isMvp ? 1 : 0),
          lifetimeTournaments: Number(rankSnap.data()?.lifetimeTournaments || 0) + 1,
          lifetimeWins: Number(rankSnap.data()?.lifetimeWins || 0) + (p.placement === 1 || p.wonMatch ? 1 : 0),
          lifetimeMvps: Number(rankSnap.data()?.lifetimeMvps || 0) + (p.isMvp ? 1 : 0),
          lastMatchVerifiedAtMs: Date.now(),
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );

      tx.set(ledgerRef, {
        id: ledgerId,
        idempotencyKey: ledgerId,
        userId: uid,
        userName: String(p.ign || 'Player').slice(0, 80),
        tournamentId,
        tournamentTitle: String(request.data?.tournamentTitle || tournamentId).slice(0, 120),
        seasonId,
        eventType: p.isMvp ? 'MvpBonus' : p.placement > 0 ? 'TournamentPlacement' : p.lostMatch ? 'VerifiedLoss' : 'MatchWin',
        drBefore: prevDr,
        drDelta: delta,
        drAfter: nextDr,
        tierBefore: prevTier.tier,
        divisionBefore: prevTier.division,
        tierAfter: nextTier.tier,
        divisionAfter: nextTier.division,
        placementRank: Math.trunc(Number(p.placement || 0)),
        isMvp: Boolean(p.isMvp),
        kills: Math.trunc(Number(p.kills || 0)),
        verifiedBy: request.auth!.uid,
        note: `Verified match placement #${p.placement || '-'}`,
        createdAt: FieldValue.serverTimestamp(),
      });
    }

    tx.set(
      verificationRef,
      {
        id: tournamentId,
        tournamentId,
        tournamentTitle: String(request.data?.tournamentTitle || tournamentId).slice(0, 120),
        seasonId,
        status: 'Verified',
        mvpUserId: String(request.data?.mvpUserId || ''),
        mvpIgn: String(request.data?.mvpIgn || ''),
        disputeReason: '',
        participants,
        processedBy: request.auth!.uid,
        processedAtMs: Date.now(),
        createdAt: verificationSnap.exists ? verificationSnap.data()?.createdAt : FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );
  });

  return { ok: true };
});

export const adminAdjustPlayerRating = onCall(async (request) => {
  await assertVerifiedAdmin(
    request.auth?.uid,
    request.auth?.token.email,
    request.auth?.token.email_verified,
  );
  const targetUid = String(request.data?.targetUid || '').trim();
  const drDelta = Math.trunc(Number(request.data?.drDelta || 0));
  const reason = String(request.data?.reason || '').trim().slice(0, 240);
  if (!targetUid || reason.length < 4 || drDelta === 0) {
    throw new HttpsError('invalid-argument', 'targetUid, non-zero drDelta, and audit reason required.');
  }

  await db.runTransaction(async (tx) => {
    const rankRef = db.doc(`rank_profiles/${targetUid}`);
    const snap = await tx.get(rankRef);
    if (!snap.exists) {
      throw new HttpsError('not-found', 'Rank profile not found.');
    }
    const prevDr = Number(snap.data()?.dr || 0);
    const nextDr = Math.max(0, prevDr + drDelta);
    const nextTier = resolveTierFromDrFn(nextDr);

    tx.update(rankRef, {
      dr: nextDr,
      tier: nextTier.tier,
      division: nextTier.division,
      highestDr: Math.max(Number(snap.data()?.highestDr || 0), nextDr),
      updatedAt: FieldValue.serverTimestamp(),
    });

    tx.set(db.collection('rank_audit_logs').doc(), {
      adminUid: request.auth!.uid,
      adminName: request.auth!.token.name || 'Admin',
      targetUserId: targetUid,
      targetUserName: String(snap.data()?.ign || snap.data()?.displayName || 'Player'),
      action: 'AdminRatingAdjustment',
      reason,
      drBefore: prevDr,
      drAfter: nextDr,
      tierBefore: snap.data()?.tier || 'IRON',
      tierAfter: nextTier.tier,
      referenceId: targetUid,
      createdAt: FieldValue.serverTimestamp(),
    });
  });

  return { ok: true };
});

export const closeCompetitiveSeason = onCall(async (request) => {
  await assertVerifiedAdmin(
    request.auth?.uid,
    request.auth?.token.email,
    request.auth?.token.email_verified,
  );
  const endingSeasonId = String(request.data?.endingSeasonId || '').trim();
  const nextSeasonId = String(request.data?.nextSeasonId || '').trim();
  if (!endingSeasonId || !nextSeasonId) {
    throw new HttpsError('invalid-argument', 'endingSeasonId and nextSeasonId are required.');
  }

  const configSnap = await db.doc('rank_config/default').get();
  const keepRatio = Number(configSnap.data()?.softResetKeepRatio ?? 0.55);
  const baseDr = Number(configSnap.data()?.softResetBaseDr ?? 450);

  const profilesSnap = await db.collection('rank_profiles').orderBy('dr', 'desc').get();
  const batch = db.batch();
  let pos = 0;

  for (const docSnap of profilesSnap.docs) {
    pos += 1;
    const p = docSnap.data();
    const currentDr = Number(p.dr || 0);
    const resetDr = currentDr <= baseDr ? currentDr : Math.round(baseDr + (currentDr - baseDr) * keepRatio);
    const resolved = resolveTierFromDrFn(resetDr);

    batch.set(db.doc(`season_snapshots/${endingSeasonId}_${docSnap.id}`), {
      id: `${endingSeasonId}_${docSnap.id}`,
      seasonId: endingSeasonId,
      seasonName: endingSeasonId,
      userId: docSnap.id,
      displayName: p.displayName || 'Player',
      ign: p.ign || '',
      finalDr: currentDr,
      finalTier: p.tier || 'IRON',
      finalDivision: p.division || 'V',
      finalRankPosition: pos,
      verifiedTournaments: Number(p.verifiedTournaments || 0),
      verifiedWins: Number(p.verifiedWins || 0),
      badgeAwarded: `badge_${endingSeasonId}`,
      createdAt: FieldValue.serverTimestamp(),
    });

    batch.update(docSnap.ref, {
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
      updatedAt: FieldValue.serverTimestamp(),
    });
  }

  await batch.commit();
  return { ok: true, count: profilesSnap.size };
});

// ==========================================
// REFERRAL SYSTEM CLOUD FUNCTIONS (2ND GEN)
// ==========================================

const IST_OFFSET_MS_FN = 19800 * 1000;
const DAY_MS_FN = 86400 * 1000;

function getIstDayEpochFn(nowMs = Date.now()): number {
  return Math.floor((nowMs + IST_OFFSET_MS_FN) / DAY_MS_FN);
}

function getIstWeekEpochFn(nowMs = Date.now()): number {
  return Math.floor((getIstDayEpochFn(nowMs) + 3) / 7);
}

function getPeriodKeyFn(freq: 'daily' | 'weekly', nowMs = Date.now()): string {
  const shifted = new Date(nowMs + IST_OFFSET_MS_FN);
  if (freq === 'daily') {
    const y = shifted.getUTCFullYear();
    const m = String(shifted.getUTCMonth() + 1).padStart(2, '0');
    const d = String(shifted.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  const temp = new Date(Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate()));
  const dayNum = temp.getUTCDay() || 7;
  temp.setUTCDate(temp.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(temp.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((temp.getTime() - yearStart.getTime()) / DAY_MS_FN + 1) / 7);
  return `${temp.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export const attributeReferralSignup = onCall(async (request) => {
  const auth = request.auth;
  if (!auth?.uid || !auth.token.email_verified) {
    throw new HttpsError('unauthenticated', 'Verified email sign-in is required.');
  }
  const referralCode = String(request.data?.referralCode || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  const attributionSource = String(request.data?.attributionSource || 'web_link');
  const deviceHash = String(request.data?.deviceFingerprintHash || 'srv_env').slice(0, 64);

  if (!/^[A-Z0-9]{6,16}$/.test(referralCode)) {
    throw new HttpsError('invalid-argument', 'Invalid referral code format.');
  }

  return db.runTransaction(async (tx) => {
    const codeRef = db.doc(`referralCodes/${referralCode}`);
    const refDocRef = db.doc(`referrals/${auth.uid}`);
    const userRef = db.doc(`users/${auth.uid}`);
    const cfgRef = db.doc('referral_config/default');

    const [codeSnap, existingRefSnap, userSnap, cfgSnap] = await Promise.all([
      tx.get(codeRef),
      tx.get(refDocRef),
      tx.get(userRef),
      tx.get(cfgRef),
    ]);

    if (!codeSnap.exists || !codeSnap.data()?.active) {
      throw new HttpsError('not-found', 'Referral code not found or inactive.');
    }
    const codeData = codeSnap.data()!;
    if (codeData.ownerUid === auth.uid) {
      throw new HttpsError('failed-precondition', 'Self-referral is prohibited.');
    }
    if (existingRefSnap.exists) {
      throw new HttpsError('already-exists', 'Account already has a referral owner.');
    }

    const userData = userSnap.data();
    if (userData && (Number(userData.totalJoined || 0) > 0)) {
      throw new HttpsError('failed-precondition', 'Existing accounts are not eligible for referral attribution.');
    }

    const expiryDays = Number(cfgSnap.data()?.expiryWindowDays || 14);
    const nowMs = Date.now();

    const record = {
      id: auth.uid,
      referrerUid: codeData.ownerUid,
      referrerName: String(codeData.ownerName || 'Player').slice(0, 80),
      referrerCode: referralCode,
      referredUid: auth.uid,
      referredName: String(userData?.displayName || auth.token.name || 'New Player').slice(0, 80),
      referredIgn: String(userData?.ign || '').slice(0, 40),
      status: 'Pending',
      attributionSource: ['web_link', 'pwa_link', 'play_install_referrer'].includes(attributionSource)
        ? attributionSource
        : 'web_link',
      deviceFingerprintHash: deviceHash,
      eligibilityChecks: {
        emailVerified: Boolean(auth.token.email_verified),
        profileCompleted: Boolean(userData?.ign && /^[0-9]{8,12}$/.test(String(userData?.ffUid || ''))),
        tournamentJoined: false,
      },
      rewardCoins: 0,
      rewardXp: 0,
      fraudFlag: false,
      fraudReason: '',
      expiresAtMs: nowMs + expiryDays * DAY_MS_FN,
      verifiedBy: '',
      processedAtMs: 0,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    };

    tx.set(refDocRef, record);
    if (userSnap.exists) {
      tx.update(userRef, {
        referredByUid: codeData.ownerUid,
        referredByCode: referralCode,
        updatedAt: FieldValue.serverTimestamp(),
      });
    }
    return { ok: true, referralId: auth.uid, status: 'Pending' };
  });
});

export const verifyAndProcessReferral = onCall(async (request) => {
  await assertVerifiedAdmin(
    request.auth?.uid,
    request.auth?.token.email,
    request.auth?.token.email_verified,
  );
  const referredUid = String(request.data?.referredUid || '').trim();
  if (!referredUid) {
    throw new HttpsError('invalid-argument', 'referredUid is required.');
  }

  return db.runTransaction(async (tx) => {
    const refDocRef = db.doc(`referrals/${referredUid}`);
    const txDocId = `ref_tx_${referredUid}`;
    const refTxRef = db.doc(`referralTransactions/${txDocId}`);
    const cfgRef = db.doc('referral_config/default');
    const referredUserRef = db.doc(`users/${referredUid}`);

    const [refSnap, existingTxSnap, cfgSnap, referredUserSnap] = await Promise.all([
      tx.get(refDocRef),
      tx.get(refTxRef),
      tx.get(cfgRef),
      tx.get(referredUserRef),
    ]);

    if (!refSnap.exists) throw new HttpsError('not-found', 'Referral record not found.');
    const referral = refSnap.data()!;
    if (referral.status === 'Successful' || existingTxSnap.exists) {
      throw new HttpsError('already-exists', 'Duplicate referral reward blocked.');
    }
    if (referral.status === 'Rejected') {
      throw new HttpsError('failed-precondition', 'Rejected referral cannot be credited.');
    }

    const nowMs = Date.now();
    if (nowMs > Number(referral.expiresAtMs || 0) || referral.status === 'Expired') {
      tx.update(refDocRef, { status: 'Expired', updatedAt: FieldValue.serverTimestamp() });
      throw new HttpsError('deadline-exceeded', 'Referral window expired.');
    }

    const cfg = cfgSnap.exists ? cfgSnap.data()! : { rewardCoins: 50, rewardXp: 100, isActive: true, requireProfileComplete: true, requireTournamentJoin: false };
    if (!cfg.isActive) {
      throw new HttpsError('failed-precondition', 'Referral program is paused.');
    }

    const referredUser = referredUserSnap.data();
    const profileOk = Boolean(referredUser?.ign && /^[0-9]{8,12}$/.test(String(referredUser?.ffUid || '')));
    const joinedOk = Number(referredUser?.totalJoined || 0) > 0;
    if (cfg.requireProfileComplete && !profileOk) {
      throw new HttpsError('failed-precondition', 'Invited player has not completed IGN & Free Fire UID.');
    }
    if (cfg.requireTournamentJoin && !joinedOk) {
      throw new HttpsError('failed-precondition', 'Invited player has not joined a tournament yet.');
    }

    const rewardCoins = Math.max(0, Math.trunc(Number(cfg.rewardCoins || 50)));
    const rewardXp = Math.max(0, Math.trunc(Number(cfg.rewardXp || 100)));

    const referrerUid = String(referral.referrerUid);
    const referrerUserRef = db.doc(`users/${referrerUid}`);
    const referrerWalletRef = db.doc(`wallets/${referrerUid}`);
    const [referrerUserSnap, referrerWalletSnap] = await Promise.all([
      tx.get(referrerUserRef),
      tx.get(referrerWalletRef),
    ]);

    if (!referrerUserSnap.exists) {
      throw new HttpsError('not-found', 'Referrer account missing.');
    }
    const rUserData = referrerUserSnap.data()!;
    const currentBal = referrerWalletSnap.exists
      ? Number(referrerWalletSnap.data()?.balance || 0)
      : Number(rUserData.walletBalance || 0);
    const nextBal = currentBal + rewardCoins;
    const nextXp = Number(rUserData.xp || 0) + rewardXp;
    const nextLevel = Math.floor(nextXp / 250) + 1;

    tx.update(refDocRef, {
      status: 'Successful',
      eligibilityChecks: {
        emailVerified: true,
        profileCompleted: profileOk,
        tournamentJoined: joinedOk,
      },
      rewardCoins,
      rewardXp,
      verifiedBy: request.auth!.uid,
      processedAtMs: nowMs,
      updatedAt: FieldValue.serverTimestamp(),
    });

    tx.set(refTxRef, {
      id: txDocId,
      idempotencyKey: txDocId,
      referralId: referredUid,
      referrerUid,
      referrerName: String(referral.referrerName || 'Player').slice(0, 80),
      referredUid,
      referredName: String(referral.referredName || 'Invited Player').slice(0, 80),
      coinsCredited: rewardCoins,
      xpCredited: rewardXp,
      status: 'Completed',
      processedBy: request.auth!.uid,
      note: `Verified referral bonus for inviting ${referral.referredName || referredUid}`,
      createdAt: FieldValue.serverTimestamp(),
    });

    tx.update(referrerUserRef, {
      walletBalance: nextBal,
      xp: nextXp,
      level: nextLevel,
      updatedAt: FieldValue.serverTimestamp(),
    });

    if (referrerWalletSnap.exists) {
      tx.update(referrerWalletRef, {
        balance: nextBal,
        totalCreditsReceived: Number(referrerWalletSnap.data()?.totalCreditsReceived || 0) + rewardCoins,
        lastTxId: txDocId,
        lastTxAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
    }

    if (rewardCoins > 0) {
      tx.set(db.doc(`transactions/${txDocId}`), {
        id: txDocId,
        txGroupId: txDocId,
        idempotencyKey: txDocId,
        userId: referrerUid,
        userName: String(referral.referrerName || 'Player').slice(0, 80),
        counterpartyId: referredUid,
        counterpartyName: String(referral.referredName || 'Invited Player').slice(0, 80),
        type: 'ReferralReward',
        direction: 'credit',
        amount: rewardCoins,
        balanceBefore: currentBal,
        balanceAfter: nextBal,
        status: 'Completed',
        description: `Referral reward for ${referral.referredName || referredUid}`,
        sessionId: '',
        referenceId: txDocId,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
    }

    return { ok: true, txId: txDocId, rewardCoins, rewardXp };
  });
});

// ==========================================
// DAILY & WEEKLY MISSIONS CLOUD FUNCTIONS
// ==========================================

export const claimMissionRewardFn = onCall(async (request) => {
  const auth = request.auth;
  if (!auth?.uid || !auth.token.email_verified) {
    throw new HttpsError('unauthenticated', 'Verified email sign-in is required.');
  }
  const missionId = String(request.data?.missionId || '').trim();
  const proofRefId = String(request.data?.proofRefId || auth.uid).trim();
  if (!missionId || !proofRefId) {
    throw new HttpsError('invalid-argument', 'missionId and proofRefId are required.');
  }

  const nowMs = Date.now();
  return db.runTransaction(async (tx) => {
    const missionSnap = await tx.get(db.doc(`missions/${missionId}`));
    if (!missionSnap.exists) {
      throw new HttpsError('not-found', 'Mission not found.');
    }
    const mission = missionSnap.data()!;
    if (!mission.isActive) {
      throw new HttpsError('failed-precondition', 'Mission is inactive.');
    }

    const freq = mission.frequency === 'weekly' ? 'weekly' : 'daily';
    const periodKey = getPeriodKeyFn(freq, nowMs);
    const periodEpoch = freq === 'daily' ? getIstDayEpochFn(nowMs) : getIstWeekEpochFn(nowMs);
    const claimId = `mc_${auth.uid}_${missionId}_${periodKey}`;
    const claimRef = db.doc(`missionClaims/${claimId}`);
    const progressRef = db.doc(`missionProgress/${auth.uid}_${missionId}_${periodKey}`);
    const userRef = db.doc(`users/${auth.uid}`);
    const walletRef = db.doc(`wallets/${auth.uid}`);

    const [claimSnap, progressSnap, userSnap, walletSnap] = await Promise.all([
      tx.get(claimRef),
      tx.get(progressRef),
      tx.get(userRef),
      tx.get(walletRef),
    ]);

    if (claimSnap.exists) {
      throw new HttpsError('already-exists', 'Mission reward already claimed for this period.');
    }
    if (!userSnap.exists || userSnap.data()?.isBanned) {
      throw new HttpsError('permission-denied', 'Account missing or suspended.');
    }
    if (walletSnap.exists && walletSnap.data()?.status === 'Frozen') {
      throw new HttpsError('failed-precondition', 'Wallet is frozen.');
    }

    // Server-side condition check
    const uData = userSnap.data()!;
    let conditionMet = Boolean(progressSnap.exists && progressSnap.data()?.completed === true);
    if (!conditionMet) {
      if (mission.conditionType === 'complete_profile') {
        conditionMet = Boolean(uData.ign && /^[0-9]{8,12}$/.test(String(uData.ffUid || '')));
      } else if (mission.conditionType === 'join_tournament') {
        const regSnap = await tx.get(db.doc(`registrations/${proofRefId}_${auth.uid}`));
        conditionMet = Boolean(regSnap.exists && regSnap.data()?.status !== 'Rejected');
      } else if (mission.conditionType === 'complete_verified_tournament') {
        const verSnap = await tx.get(db.doc(`match_verifications/${proofRefId}`));
        const regSnap = await tx.get(db.doc(`registrations/${proofRefId}_${auth.uid}`));
        conditionMet = Boolean(verSnap.exists && verSnap.data()?.status === 'Verified' && regSnap.exists);
      } else if (mission.conditionType === 'win_verified_match') {
        const verSnap = await tx.get(db.doc(`match_verifications/${proofRefId}`));
        const resSnap = await tx.get(db.doc(`results/${proofRefId}`));
        conditionMet = Boolean(
          verSnap.exists &&
            verSnap.data()?.status === 'Verified' &&
            resSnap.exists &&
            resSnap.data()?.firstPlace?.userId === auth.uid,
        );
      } else if (mission.conditionType === 'refer_new_player') {
        const rSnap = await tx.get(db.doc(`referrals/${proofRefId}`));
        conditionMet = Boolean(
          rSnap.exists &&
            rSnap.data()?.referrerUid === auth.uid &&
            rSnap.data()?.status === 'Successful',
        );
      }
    }

    if (!conditionMet) {
      throw new HttpsError('failed-precondition', 'Mission completion requirements are not verified yet.');
    }

    const rewardCoins = Math.max(0, Math.trunc(Number(mission.rewardCoins || 0)));
    const rewardXp = Math.max(0, Math.trunc(Number(mission.rewardXp || 0)));
    const currentBal = walletSnap.exists
      ? Number(walletSnap.data()?.balance || 0)
      : Number(uData.walletBalance || 0);
    const nextBal = currentBal + rewardCoins;
    const nextXp = Number(uData.xp || 0) + rewardXp;
    const nextLevel = Math.floor(nextXp / 250) + 1;

    tx.set(claimRef, {
      id: claimId,
      idempotencyKey: claimId,
      userId: auth.uid,
      userName: String(uData.ign || uData.displayName || 'Player').slice(0, 80),
      missionId,
      missionTitle: String(mission.title || 'Mission').slice(0, 100),
      frequency: freq,
      conditionType: mission.conditionType,
      periodKey,
      periodEpoch,
      proofRefId,
      rewardCoins,
      rewardXp,
      rewardCosmeticId: String(mission.rewardCosmeticId || ''),
      rewardCosmeticLabel: String(mission.rewardCosmeticLabel || ''),
      claimedBy: auth.uid,
      createdAt: FieldValue.serverTimestamp(),
    });

    tx.update(userRef, {
      walletBalance: nextBal,
      xp: nextXp,
      level: nextLevel,
      updatedAt: FieldValue.serverTimestamp(),
    });

    if (rewardCoins > 0) {
      if (walletSnap.exists) {
        tx.update(walletRef, {
          balance: nextBal,
          totalCreditsReceived: Number(walletSnap.data()?.totalCreditsReceived || 0) + rewardCoins,
          lastTxId: claimId,
          lastTxAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        });
      }
      tx.set(db.doc(`transactions/${claimId}`), {
        id: claimId,
        txGroupId: claimId,
        idempotencyKey: claimId,
        userId: auth.uid,
        userName: String(uData.ign || uData.displayName || 'Player').slice(0, 80),
        counterpartyId: missionId,
        counterpartyName: 'DeeNex Missions',
        type: 'MissionReward',
        direction: 'credit',
        amount: rewardCoins,
        balanceBefore: currentBal,
        balanceAfter: nextBal,
        status: 'Completed',
        description: `Mission Reward: ${mission.title}`,
        sessionId: '',
        referenceId: claimId,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
    }

    return { ok: true, claimId, rewardCoins, rewardXp };
  });
});

export const expirePendingReferralsScheduled = onSchedule('every 6 hours', async () => {
  const nowMs = Date.now();
  const snap = await db
    .collection('referrals')
    .where('status', '==', 'Pending')
    .where('expiresAtMs', '<', nowMs)
    .limit(200)
    .get();

  if (snap.empty) return;
  const batch = db.batch();
  for (const docSnap of snap.docs) {
    batch.update(docSnap.ref, {
      status: 'Expired',
      updatedAt: FieldValue.serverTimestamp(),
    });
  }
  await batch.commit();
});

// ==========================================
// DEENEX RIVAL SYSTEM CLOUD FUNCTIONS
// ==========================================

const MAX_ACTIVE_RIVALS_FN = 3;

function sortedPairFn(uid1: string, uid2: string): { userA: string; userB: string; pairId: string } {
  const userA = uid1 < uid2 ? uid1 : uid2;
  const userB = uid1 < uid2 ? uid2 : uid1;
  return { userA, userB, pairId: `${userA}__${userB}` };
}

export const sendRivalRequestFn = onCall(async (request) => {
  const auth = request.auth;
  if (!auth?.uid || !auth.token.email_verified) {
    throw new HttpsError('unauthenticated', 'Verified authentication is required.');
  }
  const receiverUid = String(request.data?.receiverUid || '').trim();
  if (!receiverUid || receiverUid === auth.uid) {
    throw new HttpsError('invalid-argument', 'Valid other receiverUid is required.');
  }

  const { pairId } = sortedPairFn(auth.uid, receiverUid);
  return db.runTransaction(async (tx) => {
    const [
      senderDirSnap,
      receiverDirSnap,
      senderRosterSnap,
      receiverRosterSnap,
      rivalrySnap,
      reqSnap,
      block1Snap,
      block2Snap,
    ] = await Promise.all([
      tx.get(db.doc(`player_directory/${auth.uid}`)),
      tx.get(db.doc(`player_directory/${receiverUid}`)),
      tx.get(db.doc(`rival_rosters/${auth.uid}`)),
      tx.get(db.doc(`rival_rosters/${receiverUid}`)),
      tx.get(db.doc(`rivalries/${pairId}`)),
      tx.get(db.doc(`rival_requests/${pairId}`)),
      tx.get(db.doc(`rival_blocks/${auth.uid}__${receiverUid}`)),
      tx.get(db.doc(`rival_blocks/${receiverUid}__${auth.uid}`)),
    ]);

    if (!receiverDirSnap.exists || receiverDirSnap.data()?.isBanned) {
      throw new HttpsError('failed-precondition', 'Target player not found or suspended.');
    }
    if (senderDirSnap.exists && senderDirSnap.data()?.isBanned) {
      throw new HttpsError('permission-denied', 'Suspended accounts cannot send rival requests.');
    }
    if (block1Snap.exists || block2Snap.exists) {
      throw new HttpsError('permission-denied', 'Rival request blocked by user settings.');
    }
    if (rivalrySnap.exists) {
      throw new HttpsError('already-exists', 'Active rivalry already exists.');
    }
    if (reqSnap.exists && reqSnap.data()?.status === 'Pending') {
      throw new HttpsError('already-exists', 'A pending rival request already exists.');
    }

    const sCount = senderRosterSnap.exists ? Number(senderRosterSnap.data()?.activeCount || 0) : 0;
    const rCount = receiverRosterSnap.exists ? Number(receiverRosterSnap.data()?.activeCount || 0) : 0;
    if (sCount >= MAX_ACTIVE_RIVALS_FN || rCount >= MAX_ACTIVE_RIVALS_FN) {
      throw new HttpsError('resource-exhausted', `Maximum ${MAX_ACTIVE_RIVALS_FN} active rivals limit reached.`);
    }

    const sDir = senderDirSnap.data() || {};
    const rDir = receiverDirSnap.data()!;
    tx.set(db.doc(`rival_requests/${pairId}`), {
      id: pairId,
      senderUid: auth.uid,
      receiverUid,
      participants: [auth.uid, receiverUid].sort(),
      senderName: String(sDir.ign || sDir.displayName || auth.token.name || 'Player').slice(0, 80),
      senderUsername: String(sDir.username || '').slice(0, 40),
      senderPhoto: String(sDir.photoURL || '').slice(0, 500),
      receiverName: String(rDir.ign || rDir.displayName || 'Player').slice(0, 80),
      receiverUsername: String(rDir.username || '').slice(0, 40),
      receiverPhoto: String(rDir.photoURL || '').slice(0, 500),
      status: 'Pending',
      createdAt: reqSnap.exists ? reqSnap.data()?.createdAt || FieldValue.serverTimestamp() : FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });

    return { ok: true, requestId: pairId };
  });
});

export const respondRivalRequestFn = onCall(async (request) => {
  const auth = request.auth;
  if (!auth?.uid || !auth.token.email_verified) {
    throw new HttpsError('unauthenticated', 'Verified authentication is required.');
  }
  const requestId = String(request.data?.requestId || '').trim();
  const action = String(request.data?.action || '').trim();
  if (!requestId || !['accept', 'reject', 'cancel'].includes(action)) {
    throw new HttpsError('invalid-argument', 'Valid requestId and action required.');
  }

  return db.runTransaction(async (tx) => {
    const reqRef = db.doc(`rival_requests/${requestId}`);
    const reqSnap = await tx.get(reqRef);
    if (!reqSnap.exists) {
      throw new HttpsError('not-found', 'Rival request not found.');
    }
    const req = reqSnap.data()!;
    if (req.status !== 'Pending') {
      throw new HttpsError('failed-precondition', 'Rival request is no longer pending.');
    }

    if (action === 'cancel') {
      if (req.senderUid !== auth.uid) {
        throw new HttpsError('permission-denied', 'Only sender can cancel.');
      }
      tx.update(reqRef, { status: 'Cancelled', updatedAt: FieldValue.serverTimestamp() });
      return { ok: true, status: 'Cancelled' };
    }

    if (action === 'reject') {
      if (req.receiverUid !== auth.uid) {
        throw new HttpsError('permission-denied', 'Only receiver can reject.');
      }
      tx.update(reqRef, { status: 'Rejected', updatedAt: FieldValue.serverTimestamp() });
      return { ok: true, status: 'Rejected' };
    }

    if (req.receiverUid !== auth.uid) {
      throw new HttpsError('permission-denied', 'Only receiver can accept.');
    }

    const { userA, userB, pairId } = sortedPairFn(req.senderUid, req.receiverUid);
    const [rivalrySnap, rosterASnap, rosterBSnap] = await Promise.all([
      tx.get(db.doc(`rivalries/${pairId}`)),
      tx.get(db.doc(`rival_rosters/${userA}`)),
      tx.get(db.doc(`rival_rosters/${userB}`)),
    ]);
    if (rivalrySnap.exists) {
      throw new HttpsError('already-exists', 'Rivalry already active.');
    }

    const listA: string[] = rosterASnap.exists ? rosterASnap.data()?.activeRivalUids || [] : [];
    const listB: string[] = rosterBSnap.exists ? rosterBSnap.data()?.activeRivalUids || [] : [];
    const nextA = Array.from(new Set([...listA, userB]));
    const nextB = Array.from(new Set([...listB, userA]));
    if (nextA.length > MAX_ACTIVE_RIVALS_FN || nextB.length > MAX_ACTIVE_RIVALS_FN) {
      throw new HttpsError('resource-exhausted', `Maximum ${MAX_ACTIVE_RIVALS_FN} active rivals limit reached.`);
    }

    const userAName = userA === req.senderUid ? req.senderName : req.receiverName;
    const userBName = userB === req.senderUid ? req.senderName : req.receiverName;

    tx.update(reqRef, { status: 'Accepted', updatedAt: FieldValue.serverTimestamp() });
    tx.set(db.doc(`rivalries/${pairId}`), {
      id: pairId,
      userA,
      userB,
      participants: [userA, userB],
      userAName,
      userBName,
      winsA: 0,
      winsB: 0,
      draws: 0,
      totalMatches: 0,
      lastMatchAtMs: 0,
      status: 'Active',
      createdByRequestId: requestId,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
    tx.set(db.doc(`rival_rosters/${userA}`), {
      uid: userA,
      activeRivalUids: nextA,
      activeCount: nextA.length,
      lastAction: 'accept',
      lastPairId: pairId,
      updatedAt: FieldValue.serverTimestamp(),
    });
    tx.set(db.doc(`rival_rosters/${userB}`), {
      uid: userB,
      activeRivalUids: nextB,
      activeCount: nextB.length,
      lastAction: 'accept',
      lastPairId: pairId,
      updatedAt: FieldValue.serverTimestamp(),
    });

    return { ok: true, status: 'Accepted', pairId };
  });
});

export const removeRivalryFn = onCall(async (request) => {
  const auth = request.auth;
  if (!auth?.uid || !auth.token.email_verified) {
    throw new HttpsError('unauthenticated', 'Verified authentication is required.');
  }
  const pairId = String(request.data?.pairId || '').trim();
  if (!pairId) {
    throw new HttpsError('invalid-argument', 'pairId is required.');
  }

  return db.runTransaction(async (tx) => {
    const rivalryRef = db.doc(`rivalries/${pairId}`);
    const rivalrySnap = await tx.get(rivalryRef);
    if (!rivalrySnap.exists) {
      throw new HttpsError('not-found', 'Rivalry not found.');
    }
    const r = rivalrySnap.data()!;
    if (!Array.isArray(r.participants) || !r.participants.includes(auth.uid)) {
      throw new HttpsError('permission-denied', 'Unauthorized to remove this rivalry.');
    }
    const [rosterASnap, rosterBSnap, reqSnap] = await Promise.all([
      tx.get(db.doc(`rival_rosters/${r.userA}`)),
      tx.get(db.doc(`rival_rosters/${r.userB}`)),
      tx.get(db.doc(`rival_requests/${pairId}`)),
    ]);

    tx.delete(rivalryRef);
    if (reqSnap.exists) {
      tx.update(reqSnap.ref, { status: 'Removed', updatedAt: FieldValue.serverTimestamp() });
    }
    if (rosterASnap.exists) {
      const nextA = (rosterASnap.data()?.activeRivalUids || []).filter((u: string) => u !== r.userB);
      tx.update(rosterASnap.ref, {
        activeRivalUids: nextA,
        activeCount: nextA.length,
        lastAction: 'remove',
        lastPairId: pairId,
        updatedAt: FieldValue.serverTimestamp(),
      });
    }
    if (rosterBSnap.exists) {
      const nextB = (rosterBSnap.data()?.activeRivalUids || []).filter((u: string) => u !== r.userA);
      tx.update(rosterBSnap.ref, {
        activeRivalUids: nextB,
        activeCount: nextB.length,
        lastAction: 'remove',
        lastPairId: pairId,
        updatedAt: FieldValue.serverTimestamp(),
      });
    }
    return { ok: true };
  });
});



