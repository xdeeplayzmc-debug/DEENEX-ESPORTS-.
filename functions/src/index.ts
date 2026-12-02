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

