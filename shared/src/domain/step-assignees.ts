import { Step, User } from '../types';

/** Retorna todos os responsáveis da etapa (suporta múltiplos). */
export function getStepAssigneeIds(step: Step): string[] {
  if (step.assigneeIds && step.assigneeIds.length > 0) {
    return [...new Set(step.assigneeIds)];
  }
  return step.assigneeId ? [step.assigneeId] : [];
}

export function isUserAssignedToStep(step: Step, userId: string): boolean {
  return getStepAssigneeIds(step).includes(userId);
}

/** Indica se a etapa tem horas estimadas (ausente = sim, para dados antigos). */
export function hasStepTimeEstimate(step: { hasTimeEstimate?: boolean }): boolean {
  return step.hasTimeEstimate !== false;
}

/** Horas atribuídas a cada colaborador quando há divisão na mesma etapa. */
export function getStepHoursPerAssignee(step: Step): number {
  if (!hasStepTimeEstimate(step) || step.estimatedHours <= 0) return 0;
  const count = getStepAssigneeIds(step).length;
  if (count === 0) return step.estimatedHours;
  return Number((step.estimatedHours / count).toFixed(2));
}

export function formatStepHoursLabel(step: Step): string {
  if (!hasStepTimeEstimate(step)) return 'Sem estimativa de tempo';
  return `${step.estimatedHours}h estimadas`;
}

export function formatAssigneeNames(ids: string[], teamById: Record<string, string>): string {
  if (ids.length === 0) return 'Não atribuído';
  return ids.map((id) => teamById[id] ?? id).join(', ');
}

/** Filtra colaboradores por qualquer parte do nome ou do cargo. */
export function filterTeamBySearch(team: User[], query: string): User[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return team;

  return team.filter((member) => {
    const name = member.name.toLowerCase();
    const jobTitle = (member.jobTitle ?? '').toLowerCase();
    return name.includes(normalized) || jobTitle.includes(normalized);
  });
}

/** Índice estável no avatar com base na posição original da equipe. */
export function getTeamMemberColorIndex(team: User[], memberId: string): number {
  const index = team.findIndex((member) => member.id === memberId);
  return index >= 0 ? index : 0;
}

/** Colaboradores com pelo menos uma etapa atribuída no processo. */
export function getProcessCollaboratorIds(steps: Step[]): string[] {
  const ids = new Set<string>();
  steps.forEach((step) => {
    getStepAssigneeIds(step).forEach((id) => ids.add(id));
  });
  return [...ids];
}

export function getProcessCollaborators(team: User[], steps: Step[]): User[] {
  const linkedIds = new Set(getProcessCollaboratorIds(steps));
  return team.filter((member) => linkedIds.has(member.id));
}

/** Etapas ativas (não concluídas) sem nenhum responsável. */
export function countUnassignedActiveSteps(steps: Step[]): number {
  return steps.filter(
    (step) =>
      step.status !== 'completed' &&
      step.status !== 'completed_with_caveat' &&
      getStepAssigneeIds(step).length === 0,
  ).length;
}
