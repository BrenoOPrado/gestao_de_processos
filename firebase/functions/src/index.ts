import * as functions from 'firebase-functions';
import * as admin from 'firebase-admin';

admin.initializeApp();

const CONFLICT_WINDOW_MS = 60_000;

/**
 * Detecta edições simultâneas em etapas e registra conflito para notificação FCM.
 */
export const onStepWrite = functions.firestore
  .document('steps/{stepId}')
  .onWrite(async (change, context) => {
    if (!change.after.exists) return;

    const data = change.after.data();
    const previousEditors = (data?.recentEditors ?? []) as Array<{ userId: string; at: number }>;
    const now = Date.now();
    const recent = previousEditors.filter((entry) => now - entry.at < CONFLICT_WINDOW_MS);

    if (recent.length >= 2) {
      await admin.firestore().collection('conflictNotifications').add({
        entityType: 'step',
        entityId: context.params.stepId,
        involvedUserIds: recent.map((entry) => entry.userId),
        detectedAt: admin.firestore.FieldValue.serverTimestamp(),
        resolved: false,
      });
    }
  });

/**
 * Gera snapshot mensal imutável de histórico por colaborador.
 */
export const generateMonthlyHistory = functions.pubsub
  .schedule('0 0 1 * *')
  .timeZone('America/Sao_Paulo')
  .onRun(async () => {
    const users = await admin.firestore().collection('users').where('role', '==', 'employee').get();

    const batch = admin.firestore().batch();
    const month = new Date().toISOString().slice(0, 7);

    users.docs.forEach((userDoc) => {
      const ref = admin.firestore().collection('monthlyHistory').doc(`${userDoc.id}_${month}`);
      batch.set(ref, {
        userId: userDoc.id,
        month,
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
        assignmentsCount: 0,
        completedSteps: [],
      });
    });

    await batch.commit();
  });
