import { Step, User } from '../types';
import { formatEffortValue } from './effort-unit';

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

/** Indica se a etapa tem estimativa numérica (ausente = sim, para dados antigos). */
export function hasStepTimeEstimate(step: { hasTimeEstimate?: boolean }): boolean {
  return step.hasTimeEstimate !== false;
}

/** Esforço atribuído a cada pessoa quando há divisão na mesma etapa. */
export function getStepHoursPerAssignee(step: Step): number {
  if (!hasStepTimeEstimate(step) || step.estimatedHours <= 0) return 0;
  const count = getStepAssigneeIds(step).length;
  if (count === 0) return step.estimatedHours;
  return Number((step.estimatedHours / count).toFixed(2));
}

export function formatStepHoursLabel(step: Step, unitLabel?: string | null): string {
  if (!hasStepTimeEstimate(step)) return 'Sem estimativa';
  return `${formatEffortValue(step.estimatedHours, unitLabel)} estimados`;
}

export function formatAssigneeNames(ids: string[], teamById: Record<string, string>): string {
  if (ids.length === 0) return 'Não atribuído';
  return ids.map((id) => teamById[id] ?? id).join(', ');
}

/** Filtra membros da equipe por qualquer parte do nome ou do cargo. */
export function filterTeamBySearch(team: User[], query: string): User[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return team;

  return team.filter((member) => {
    const name = member.name.toLowerCase();
    const jobTitle = (member.jobTitle ?? '').toLowerCase();
    return name.includes(normalized) || jobTitle.includes(normalized);
  });
}

/** Você primeiro, depois gestores, depois colaboradores (nome). */
export function sortAssignableMembers(team: User[], currentUserId?: string): User[] {
  return [...team].sort((a, b) => {
    if (currentUserId) {
      if (a.id === currentUserId) return -1;
      if (b.id === currentUserId) return 1;
    }
    if (a.role !== b.role) return a.role === 'manager' ? -1 : 1;
    return a.name.localeCompare(b.name, 'pt-BR');
  });
}

export function formatAssignableMemberName(member: User, currentUserId?: string): string {
  return currentUserId && member.id === currentUserId ? `${member.name} (você)` : member.name;
}

/** Índice estável no avatar com base na posição original da equipe. */
export function getTeamMemberColorIndex(team: User[], memberId: string): number {
  const index = team.findIndex((member) => member.id === memberId);
  return index >= 0 ? index : 0;
}

/** Pessoas com pelo menos uma etapa atribuída no processo. */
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
