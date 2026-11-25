import { useMemo } from 'react';
import { EfficiencyProfile, EMPTY_CATEGORY_EFFICIENCY, User } from '@/types';
import { listUserFeedbackAudit } from '@/services/feedback.service';
import { getTeamEfficiency } from '@/services/processes.service';
import { useAsyncData } from '@/hooks/useApi';

/**
 * Perfil de eficiência de um colaborador, montado a partir dos endpoints que
 * ele mantém mesmo desligado (eficiência e histórico de avaliações).
 */
export function useEfficiencyProfile(user: User | null | undefined, version: unknown) {
  const { data: efficiency = EMPTY_CATEGORY_EFFICIENCY } = useAsyncData(
    () => (user ? getTeamEfficiency(user.id) : Promise.resolve(EMPTY_CATEGORY_EFFICIENCY)),
    [user?.id, version],
  );
  const { data: auditRecords = [] } = useAsyncData(
    () => (user ? listUserFeedbackAudit(user.id) : Promise.resolve([])),
    [user?.id, version],
  );
  const profile: EfficiencyProfile | null = useMemo(() => {
    if (!user) return null;
    const auditCount = auditRecords.length;
    return {
      userId: user.id,
      activeEfficiency: efficiency.active,
      reactiveEfficiency: efficiency.reactive,
      preventiveEfficiency: efficiency.preventive,
      totalCompletedTasks: auditCount,
      isAvailable: auditCount >= 10,
      tasksRemaining: Math.max(0, 10 - auditCount),
      periodStart: 'Jan/2026',
      periodEnd: 'Jun/2026',
      updatedAt: new Date().toISOString(),
    };
  }, [user, efficiency, auditRecords]);

  return { profile, efficiency, auditRecords };
}
