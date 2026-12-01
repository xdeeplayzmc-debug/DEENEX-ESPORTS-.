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
