import { IndividualProcessRecord, TaskCategory, canReceiveActivityEvaluation, computeNormalizedEfficiency, computeWeightedEfficiency } from '@ascendra/shared';
import * as db from '../db';
import { verifyRecordIntegrity } from '../security/integrity';

export function listVerifiedRecords(userId?: string): IndividualProcessRecord[] {
  const source = userId ? db.listIndividualRecords(userId) : db.listAllIndividualRecords();
  return source.filter((record) => !record.disregarded && verifyRecordIntegrity(record));
}

export function listVerifiedRecordsForUser(userId: string): IndividualProcessRecord[] {
  return listVerifiedRecords(userId);
}

export function efficiencyFromVerifiedRecords(userId: string): Record<TaskCategory, number> {
  const user = db.findUserById(userId);
  if (user && !canReceiveActivityEvaluation(user)) {
    return { active: 0, reactive: 0, preventive: 0 };
  }
  const orgId = user?.organizationId;
  const all = listVerifiedRecords().filter((record) => {
    const owner = db.findUserById(record.userId);
    return Boolean(orgId) && owner?.organizationId === orgId;
  });
  const records = all.filter((record) => record.userId === userId);

  const categoryAvgWeight = (category: TaskCategory) => {
    const weights = all.filter((record) => record.category === category).map((record) => record.estimatedHours);
    if (weights.length === 0) return 1;
    return weights.reduce((sum, weight) => sum + weight, 0) / weights.length;
  };

  const buildForCategory = (category: TaskCategory): number => {
    const categoryRecords = records.filter((record) => record.category === category);
    if (categoryRecords.length === 0) return 0;

    const raw = computeWeightedEfficiency(
      categoryRecords.map((record) => ({
        score: record.evaluationScore,
        weightHours: record.estimatedHours,
      })),
    );

    const userAvgWeight =
      categoryRecords.reduce((sum, record) => sum + record.estimatedHours, 0) / categoryRecords.length;

    return computeNormalizedEfficiency(raw, userAvgWeight, categoryAvgWeight(category));
  };

  return {
    active: buildForCategory('active'),
    reactive: buildForCategory('reactive'),
    preventive: buildForCategory('preventive'),
  };
}
