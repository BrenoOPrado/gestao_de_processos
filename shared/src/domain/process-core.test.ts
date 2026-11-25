import { describe, expect, it } from 'vitest';
import { Process, Step, StepAssigneeCompletion, User } from '../types';
import {
  analyzeProcessSteps,
  applyAssigneesToStep,
  canRunInParallel,
  computeChainIds,
  computeStepLevels,
  getProcessAssigneeSummary,
  validateDistribution,
} from './process-distribution';
import {
  averageActualHours,
  canStartOrCompleteStep,
  getIncompletePrerequisites,
  getPreviousStepCandidates,
  getStepCompletions,
  hasAssigneeCompletedStep,
  isStepCurrentlyActionable,
  isStepDone,
  isStepFullyCompletedByAssignees,
  remainingAssigneesForStep,
  upsertStepCompletion,
} from './step-completion';
import {
  countUnassignedActiveSteps,
  filterTeamBySearch,
  getProcessCollaborators,
  getProcessCollaboratorIds,
  getStepHoursPerAssignee,
  getTeamMemberColorIndex,
  hasStepTimeEstimate,
  sortAssignableMembers,
} from './step-assignees';
import {
  cloneStepsForProcess,
  canUserActivateReactiveTemplate,
  computeDeadlineFromRelative,
  getInitialActivationForCategory,
  isCompletedProcess,
  isProcessInWorkload,
  isReactiveTemplate,
  processMatchesFilters,
  resolveProcessDeadline,
} from './process-instance';

function step(id: string, overrides: Partial<Step> = {}): Step {
  return {
    id,
    processId: 'p1',
    title: `Etapa ${id}`,
    estimatedHours: 4,
    weight: 0,
    status: 'pending',
    dependsOn: [],
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    ...overrides,
  } as Step;
}

function user(id: string, overrides: Partial<User> = {}): User {
  return {
    id,
    email: `${id}@teste.dev`,
    name: `Pessoa ${id}`,
    role: 'employee',
    organizationId: 'org',
    maxCapacityHours: 40,
    currentLoadHours: 0,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    ...overrides,
  } as User;
}

describe('distribuição de etapas', () => {
  // 1 → (2a, 2b) → 3ab depende de 2a e 2b
  const flow = [
    step('1'),
    step('2a', { dependsOn: ['1'] }),
    step('2b', { dependsOn: ['1'] }),
    step('3ab', { dependsOn: ['2a', '2b'] }),
  ];

  it('calcula níveis e cadeias de execução', () => {
    const levels = computeStepLevels(flow);
    expect(levels.get('1')).toBe(0);
    expect(levels.get('2a')).toBe(1);
    expect(levels.get('3ab')).toBe(2);
    const chains = computeChainIds(flow);
    expect(chains.get('1')).toBeDefined();
  });

  it('identifica etapas que podem rodar em paralelo', () => {
    expect(canRunInParallel(flow[1], flow[2], flow)).toBe(true);
    expect(canRunInParallel(flow[0], flow[1], flow)).toBe(false);
    expect(canRunInParallel(flow[1], flow[1], flow)).toBe(false);
  });

  it('marca o modo de execução de cada etapa', () => {
    const nodes = analyzeProcessSteps(flow);
    expect(nodes.find((node) => node.step.id === '2a')?.mode).toBe('parallel');
    expect(nodes.find((node) => node.step.id === '1')?.mode).toBe('sequential');
    expect(nodes.find((node) => node.step.id === '2a')?.parallelWith).toContain('2b');
  });

  it('acusa sobrecarga de colaborador, mas não de gestor', () => {
    const team = [user('ana', { currentLoadHours: 38 }), user('gestor', { role: 'manager', currentLoadHours: 100 })];
    const result = validateDistribution(
      [step('a', { assigneeIds: [] }), step('b', { assigneeIds: [] })],
      { a: ['ana'], b: ['gestor'] },
      team,
      0,
      false,
    );
    expect(result.valid).toBe(false);
    expect(result.issues.map((issue) => issue.userId)).toEqual(['ana']);
  });

  it('considera válida a distribuição dentro da capacidade', () => {
    const team = [user('bruno', { currentLoadHours: 0 })];
    const result = validateDistribution([step('a')], { a: ['bruno'] }, team, 0, false);
    expect(result.valid).toBe(true);
  });

  it('resume quem está atribuído ao processo', () => {
    const steps = [step('a'), step('b')];
    expect(getProcessAssigneeSummary(steps, {}, {})).toBe('Não atribuído');
    expect(getProcessAssigneeSummary(steps, { a: ['ana'] }, { ana: 'Ana' })).toBe('Ana');
    expect(getProcessAssigneeSummary(steps, { a: ['ana'] }, {})).toBe('1 pessoa');
    expect(getProcessAssigneeSummary(steps, { a: ['ana'], b: ['bruno'] }, {})).toBe('2 pessoas');
  });

  it('aplica responsáveis sem duplicar e marca a etapa como atribuída', () => {
    const applied = applyAssigneesToStep(step('a'), ['ana', 'ana', 'bruno']);
    expect(applied.assigneeIds).toEqual(['ana', 'bruno']);
    expect(applied.assigneeId).toBe('ana');
    expect(applied.status).toBe('assigned');
    const cleared = applyAssigneesToStep(step('a', { status: 'in_progress' }), []);
    expect(cleared.status).toBe('in_progress');
  });
});

describe('conclusão de etapas', () => {
  it('trata etapa concluída e etapa aguardando validação', () => {
    expect(isStepDone('completed')).toBe(true);
    expect(isStepDone('pending')).toBe(false);
    expect(canStartOrCompleteStep(step('a', { status: 'completed' }), [])).toMatchObject({ allowed: false });
    expect(canStartOrCompleteStep(step('a', { status: 'completed_with_caveat' }), [])).toMatchObject({ allowed: false });
  });

  it('bloqueia etapa com dependência não concluída e libera quando concluída', () => {
    const dep = step('d', { status: 'pending' });
    const target = step('t', { dependsOn: ['d'] });
    expect(canStartOrCompleteStep(target, [dep, target]).allowed).toBe(false);
    const doneDep = step('d', { status: 'completed' });
    expect(canStartOrCompleteStep(target, [doneDep, target]).allowed).toBe(true);
    expect(canStartOrCompleteStep(target, [target]).allowed).toBe(false);
  });

  it('lista predecessoras e as pendentes em ordem', () => {
    const a = step('a', { status: 'completed' });
    const b = step('b', { dependsOn: ['a'], status: 'pending' });
    const c = step('c', { dependsOn: ['b'], status: 'pending' });
    const target = step('t', { dependsOn: ['c'] });
    expect(getPreviousStepCandidates(target, [a, b, c, target]).map((item) => item.id)).toEqual(['c']);
    expect(getIncompletePrerequisites(target, [a, b, c, target]).map((item) => item.id)).toEqual(['b', 'c']);
    expect(getIncompletePrerequisites(step('x'), [])).toEqual([]);
  });

  it('considera acionável quando as dependências estão concluídas', () => {
    const a = step('a', { status: 'completed' });
    const b = step('b', { dependsOn: ['a'] });
    expect(isStepCurrentlyActionable(b, [a, b])).toBe(true);
    expect(isStepCurrentlyActionable(step('c', { status: 'completed_with_caveat' }), [])).toBe(false);
    expect(isStepCurrentlyActionable(step('d', { dependsOn: ['ausente'] }), [])).toBe(true);
  });

  it('controla conclusões por responsável', () => {
    const completion: StepAssigneeCompletion = { userId: 'ana', actualHours: 3, completedAt: '2026-01-02T00:00:00Z', completedBy: 'ana' };
    const withCompletion = step('a', { assigneeIds: ['ana', 'bruno'], completions: [completion] });
    expect(getStepCompletions(withCompletion)).toHaveLength(1);
    expect(hasAssigneeCompletedStep(withCompletion, 'ana')).toBe(true);
    expect(remainingAssigneesForStep(withCompletion)).toEqual(['bruno']);
    expect(isStepFullyCompletedByAssignees(withCompletion)).toBe(false);
    const both = upsertStepCompletion(withCompletion, { ...completion, userId: 'bruno', actualHours: 5 });
    expect(both).toHaveLength(2);
    expect(averageActualHours(both)).toBe(4);
    expect(averageActualHours([])).toBe(0);
  });
});

describe('responsáveis e equipe', () => {
  it('calcula horas por responsável e a cor da pessoa na equipe', () => {
    expect(hasStepTimeEstimate({ hasTimeEstimate: false })).toBe(false);
    expect(hasStepTimeEstimate({})).toBe(true);
    expect(getStepHoursPerAssignee(step('a', { estimatedHours: 8, assigneeIds: ['ana', 'bruno'] }))).toBe(4);
    expect(getStepHoursPerAssignee(step('a', { estimatedHours: 8, hasTimeEstimate: false }))).toBe(0);
    expect(getTeamMemberColorIndex([user('ana'), user('bruno')], 'bruno')).toBe(1);
    expect(getTeamMemberColorIndex([user('ana')], 'fora')).toBeGreaterThanOrEqual(0);
  });

  it('filtra por nome, ordena com o usuário atual primeiro e lista colaboradores do processo', () => {
    const team = [user('ana', { name: 'Ana Souza' }), user('bruno', { name: 'Bruno Lima' }), user('carla', { name: 'Carla Dias', role: 'manager' })];
    expect(filterTeamBySearch(team, 'lima').map((item) => item.id)).toEqual(['bruno']);
    expect(filterTeamBySearch(team, '  ').length).toBe(3);
    expect(sortAssignableMembers(team, 'bruno')[0].id).toBe('bruno');
    const steps = [step('a', { assigneeIds: ['ana'] }), step('b', { assigneeId: 'bruno' }), step('c')];
    expect(getProcessCollaboratorIds(steps).sort()).toEqual(['ana', 'bruno']);
    expect(getProcessCollaborators(team, steps).map((item) => item.id).sort()).toEqual(['ana', 'bruno']);
    expect(countUnassignedActiveSteps(steps)).toBe(1);
  });
});

describe('instância e modelo de processo', () => {
  function process(overrides: Partial<Process> = {}): Process {
    return {
      id: 'p',
      organizationId: 'org',
      title: 'Processo',
      category: 'active',
      scheduleMode: 'occasional',
      status: 'in_progress',
      managerId: 'g',
      urgency: 0,
      totalEstimatedHours: 0,
      activationStatus: 'active',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
      ...overrides,
    } as Process;
  }

  it('identifica modelo reativo, processo concluído e carga', () => {
    expect(isReactiveTemplate(process({ category: 'reactive', isReactiveTemplate: true }))).toBe(true);
    expect(isCompletedProcess({ status: 'completed' })).toBe(true);
    expect(isCompletedProcess({ status: 'completed', isReactiveTemplate: true })).toBe(false);
    expect(isProcessInWorkload(process({ activationStatus: 'dormant' }))).toBe(false);
    expect(isProcessInWorkload(process({ status: 'cancelled' }))).toBe(false);
    expect(isProcessInWorkload(process())).toBe(true);
  });

  it('filtra por categoria e frequência, e controla quem ativa modelos reativos', () => {
    expect(processMatchesFilters({ category: 'active', scheduleMode: 'recurring' }, 'active', 'recurring')).toBe(true);
    expect(processMatchesFilters({ category: 'active', scheduleMode: 'recurring' }, 'reactive', 'all')).toBe(false);
    expect(processMatchesFilters({ category: 'active', scheduleMode: 'occasional' }, 'all', 'recurring')).toBe(false);
    const template = process({ category: 'reactive', isReactiveTemplate: true, activatorIds: ['ana'] });
    expect(canUserActivateReactiveTemplate({ id: 'g', role: 'manager' }, template)).toBe(true);
    expect(canUserActivateReactiveTemplate({ id: 'ana', role: 'employee' }, template)).toBe(true);
    expect(canUserActivateReactiveTemplate({ id: 'bruno', role: 'employee' }, template)).toBe(false);
    expect(canUserActivateReactiveTemplate({ id: 'ana', role: 'employee' }, process())).toBe(false);
  });

  it('resolve prazo absoluto, relativo ou inexistente', () => {
    expect(resolveProcessDeadline(process({ deadline: ' 10-03-2027 ' }))).toBe('10-03-2027');
    const relative = process({
      activatedAt: '2026-01-01T12:00:00.000Z',
      deadlineRelativeValue: 10,
      deadlineRelativeUnit: 'days',
    });
    expect(resolveProcessDeadline(relative)).toBe('11-01-2026');
    expect(computeDeadlineFromRelative('2026-01-31T12:00:00.000Z', 1, 'months')).toMatch(/^\d{2}-\d{2}-2026$/);
    expect(resolveProcessDeadline(process())).toBeUndefined();
  });

  it('define a ativação inicial de cada categoria', () => {
    expect(getInitialActivationForCategory('reactive')).toMatchObject({ activationStatus: 'dormant', isReactiveTemplate: true });
    expect(getInitialActivationForCategory('active')).toMatchObject({ status: 'in_progress', activationStatus: 'active' });
    expect(getInitialActivationForCategory('active').activatedAt).toBeDefined();
    expect(getInitialActivationForCategory('preventive').activatedAt).toBeUndefined();
  });

  it('clona as etapas com novo id e herda os responsáveis do modelo', () => {
    const source = [step('a', { status: 'completed', assigneeIds: ['ana'], completions: [], processId: 'velho' })];
    const cloned = cloneStepsForProcess(source, 'novo', [], '01-01-2027');
    expect(cloned[0].deadline).toBe('01-01-2027');
    expect(cloned[0].processId).toBe('novo');
    expect(cloned[0].status).toBe('assigned');
    expect(cloned[0].assigneeIds).toEqual(['ana']);
    expect(cloned[0].id).not.toBe('a');
  });
});
