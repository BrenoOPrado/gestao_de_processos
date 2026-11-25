import { describe, expect, it } from 'vitest';
import { Organization, Process, Step } from '../types';
import {
  EFFICIENCY_BAND_COLORS,
  averageCategoryEfficiency,
  getEfficiencyBand,
  getEfficiencyPresentation,
} from './efficiency-display';
import {
  canEditOrganizationEffortUnit,
  effortVariancePercent,
  effortVariesFromEstimate,
  formatEffortValue,
  normalizeEffortMetricKind,
  normalizeEffortUnitLabel,
  usesTimeEffortMetric,
  validateCapacityPeriod,
  validateEffortUnitLabel,
  validateJobTitle,
  validateWeeklyCapacity,
} from './effort-unit';
import { fontSizeScale, normalizeFontSizePreference } from './app-font-size';
import { languageCodeFromDevice, normalizeLanguagePreference, resolveLanguageCode } from './app-language';
import {
  canEditOrganizationTheme,
  hasOrganizationBrandColors,
  isHexColor,
  normalizeHexColor,
  normalizeThemePreference,
  validateBrandColors,
  validateHexColor,
} from './app-theme';
import { formatCompletedOn, formatDateTime, formatDeadline, formatDate, isValidDate, monthShort } from './date-format';
import {
  computeRestoreUntil,
  isCompletedStepStatus,
  isDisregardCancellation,
  isPendingDeletion,
  isRestoreWindowOpen,
  isStartedStepStatus,
  processHasCompletedSteps,
  remainingRestoreDays,
  stepsEligibleForDeletionEvaluation,
  uniqueAssigneesOfCompletedSteps,
} from './process-deletion';
import { buildActivityFeedback, computeWeightedEfficiency, stepsToFeedbackInput } from './feedback-engine';
import { applyProcessAssigneesToSteps, createEmptyForm, createEmptyStep, shouldWarnLongProcess, validateReactiveActivationInput } from './process-form';
import {
  buildAnonymousTopicResults,
  defaultManagementReviewPrompt,
  isManagementReviewFrequency,
  nextScheduledOpenAt,
  shouldOpenScheduledCycle,
} from './management-review';
import { calculateAvailableHoursUntilDeadline, calculateStepWeight, capacityHoursPerDay, tasksRemainingForProfile } from './workload-engine';

describe('eficiência exibida', () => {
  it('classifica por faixa, sem dados para zero ou inválido', () => {
    expect(getEfficiencyBand(0)).toBe('none');
    expect(getEfficiencyBand(Number.NaN)).toBe('none');
    expect(getEfficiencyBand(50)).toBe('poor');
    expect(getEfficiencyBand(70)).toBe('average');
    expect(getEfficiencyBand(90)).toBe('good');
    expect(getEfficiencyBand(99)).toBe('excellent');
    expect(getEfficiencyPresentation(90)).toMatchObject({ band: 'good', label: 'Bom', color: EFFICIENCY_BAND_COLORS.good });
  });

  it('média as categorias que têm dados', () => {
    expect(averageCategoryEfficiency({ active: 80, reactive: 0, preventive: 60 })).toBe(70);
    expect(averageCategoryEfficiency({ active: 0, reactive: 0, preventive: 0 })).toBe(0);
  });
});

describe('unidade de esforço', () => {
  it('normaliza o rótulo e valida limites', () => {
    expect(normalizeEffortUnitLabel('  ')).toBe('h');
    expect(normalizeEffortUnitLabel('  cliques   totais ')).toBe('cliques totais');
    expect(() => validateEffortUnitLabel('   ')).toThrow();
    expect(() => validateEffortUnitLabel('x'.repeat(30))).toThrow();
    expect(validateEffortUnitLabel(' min ')).toBe('min');
  });

  it('formata valores inteiros e fracionados com a unidade', () => {
    expect(formatEffortValue(20, 'min')).toBe('20 min');
    expect(formatEffortValue(2.5, 'h')).toBe('2.5 h');
    expect(formatEffortValue(Number.NaN)).toBe('0 h');
  });

  it('usa métrica por tempo apenas quando definida assim', () => {
    expect(normalizeEffortMetricKind('other')).toBe('other');
    expect(normalizeEffortMetricKind('qualquer')).toBe('time');
    expect(usesTimeEffortMetric({ effortMetricKind: 'other' } as Organization)).toBe(false);
    expect(usesTimeEffortMetric(null)).toBe(true);
  });

  it('valida cargo, capacidade e período do convite', () => {
    expect(validateJobTitle('  Analista   Pleno ')).toBe('Analista Pleno');
    expect(() => validateJobTitle('A')).toThrow();
    expect(() => validateJobTitle('x'.repeat(81))).toThrow();
    expect(validateWeeklyCapacity('37,5')).toBe(37.5);
    expect(() => validateWeeklyCapacity(0)).toThrow();
    expect(() => validateWeeklyCapacity(1000)).toThrow();
    expect(validateCapacityPeriod('month')).toBe('month');
    expect(() => validateCapacityPeriod('ano')).toThrow();
  });

  it('mede o desvio do realizado em relação ao esperado', () => {
    expect(effortVariancePercent(10, 13)).toBe(30);
    expect(effortVariesFromEstimate(10, 12.9)).toBe(false);
    expect(effortVariesFromEstimate(10, 7)).toBe(true);
    expect(effortVariesFromEstimate(0, 7)).toBe(false);
    expect(effortVariancePercent(10, 0)).toBe(0);
  });

  it('só o gestor criador edita a unidade', () => {
    const organization = { createdBy: 'g1' } as Organization;
    expect(canEditOrganizationEffortUnit({ id: 'g1', role: 'manager' }, organization)).toBe(true);
    expect(canEditOrganizationEffortUnit({ id: 'g2', role: 'manager' }, organization)).toBe(false);
    expect(canEditOrganizationEffortUnit({ id: 'g1', role: 'employee' }, organization)).toBe(false);
  });
});

describe('tema e cores da marca', () => {
  it('valida e normaliza cores hexadecimais', () => {
    expect(normalizeHexColor(' 3f51b5 ')).toBe('#3F51B5');
    expect(isHexColor('#3F51B5')).toBe(true);
    expect(isHexColor('azul')).toBe(false);
    expect(validateHexColor('#c9992a', 'destaque')).toBe('#C9992A');
    expect(() => validateHexColor('nao', 'principal')).toThrow();
    expect(validateBrandColors({ primary: '#3F51B5', secondary: '#6C4CE8', accent: '#C9992A' }).accent).toBe('#C9992A');
    expect(() => validateBrandColors({ primary: '#3F51B5' })).toThrow();
  });

  it('reconhece organização com marca completa e tema válido', () => {
    expect(hasOrganizationBrandColors({ brandColors: { primary: '#3F51B5', secondary: '#6C4CE8', accent: '#C9992A' } })).toBe(true);
    expect(hasOrganizationBrandColors({ brandColors: undefined })).toBe(false);
    expect(hasOrganizationBrandColors(null)).toBe(false);
    expect(normalizeThemePreference('dark')).toBe('dark');
    expect(normalizeThemePreference('neon')).toBe('light');
    expect(canEditOrganizationTheme({ id: 'g', role: 'manager' }, { createdBy: 'g' })).toBe(true);
  });
});

describe('tamanho de fonte e idioma', () => {
  it('escala de fonte com padrão normal', () => {
    expect(normalizeFontSizePreference('large')).toBe('large');
    expect(normalizeFontSizePreference('gigante')).toBe('normal');
    expect(fontSizeScale('medium')).toBeGreaterThan(1);
    expect(fontSizeScale('normal')).toBe(1);
  });

  it('identifica o idioma do aparelho e resolve a preferência', () => {
    expect(normalizeLanguagePreference('en')).toBe('en');
    expect(normalizeLanguagePreference('fr')).toBe('system');
    expect(languageCodeFromDevice('en', null)).toBe('en');
    expect(languageCodeFromDevice('pt_BR', null)).toBe('pt');
    expect(languageCodeFromDevice(null, 'en-US')).toBe('en');
    expect(languageCodeFromDevice('fr', 'de-DE')).toBe('pt');
    expect(resolveLanguageCode('en', 'pt', 'pt-BR')).toBe('en');
    expect(resolveLanguageCode('system', 'en', null)).toBe('en');
  });
});

describe('datas', () => {
  it('formata datas, prazos e horários no padrão do projeto', () => {
    expect(formatDate(new Date(2026, 0, 5))).toBe('05-01-2026');
    expect(isValidDate('29-02-2027')).toBe(false);
    expect(formatDeadline('')).toBe('Sem prazo');
    expect(formatDeadline('10-03-2027')).toBe('10-03-2027');
    expect(formatCompletedOn(undefined)).toBe('');
    expect(formatCompletedOn('não é data')).toBe('');
    expect(formatCompletedOn(new Date(2026, 4, 9).toISOString())).toBe('09-05-2026');
    expect(formatDateTime(new Date(2026, 4, 9, 14, 7).toISOString())).toBe('09-05-2026 14:07');
    expect(formatDateTime('x')).toBe('');
    expect(monthShort('2026-03')).toBe('mar');
    expect(monthShort('2026-99')).toBe('2026-99');
  });
});

describe('exclusão com restauração', () => {
  it('classifica etapas iniciadas e concluídas e as elegíveis para avaliação', () => {
    expect(isCompletedStepStatus('completed_with_caveat')).toBe(true);
    expect(isStartedStepStatus('in_progress')).toBe(true);
    expect(isStartedStepStatus('pending')).toBe(false);
    const steps = [
      { status: 'completed', assigneeIds: ['ana'] },
      { status: 'in_progress', assigneeIds: ['bruno'] },
      { status: 'pending', assigneeIds: ['carla'] },
    ] as unknown as Step[];
    expect(processHasCompletedSteps(steps)).toBe(true);
    expect(stepsEligibleForDeletionEvaluation(steps).map((step) => step.status)).toEqual(['completed', 'in_progress']);
    expect(uniqueAssigneesOfCompletedSteps(steps)).toEqual(['ana']);
  });

  it('controla a janela de restauração e o consentimento de desconsideração', () => {
    const from = new Date('2026-03-01T10:00:00Z');
    const until = computeRestoreUntil(from);
    expect(isRestoreWindowOpen(undefined, from)).toBe(false);
    expect(remainingRestoreDays(undefined, from)).toBe(0);
    expect(isPendingDeletion({ deletedAt: 'x', restoreUntil: until } as Process, from)).toBe(true);
    expect(isPendingDeletion({ restoreUntil: until } as Process, from)).toBe(false);
    expect(isDisregardCancellation({ status: 'cancelled', deletionMode: 'disregard' })).toBe(true);
    expect(isDisregardCancellation({ status: 'in_progress', deletionMode: 'disregard' })).toBe(false);
  });
});

describe('avaliação de atividade', () => {
  const steps = [
    { stepId: 's1', estimatedHours: 10, actualHours: 8, assigneeIds: ['ana'], hasTimeEstimate: true },
    { stepId: 's2', estimatedHours: 30, assigneeIds: ['bruno', 'ana'], hasTimeEstimate: true },
  ];

  it('monta o feedback da atividade com notas por etapa e comentário', () => {
    const feedback = buildActivityFeedback({
      processId: 'p',
      managerId: 'g',
      category: 'active',
      overallScore: 8,
      steps,
      attributions: [{ stepId: 's2', impact: 'negative', comment: 'Demora na validação.' }],
      optionalNotes: 'Bom trabalho.',
    });
    expect(feedback.processId).toBe('p');
    expect(feedback.derivedStepScores).toHaveLength(2);
    expect(feedback.derivedStepScores[1].comment).toBe('Demora na validação.');
    expect(feedback.optionalNotes).toBe('Bom trabalho.');
    expect(feedback.id).toMatch(/^feedback-/);
  });

  it('converte etapas e remove responsáveis repetidos', () => {
    const converted = stepsToFeedbackInput([
      { id: 'a', estimatedHours: 5, assigneeIds: ['ana', 'ana'] },
      { id: 'b', estimatedHours: 3, assigneeId: 'bruno' },
      { id: 'c', estimatedHours: 2 },
    ]);
    expect(converted[0].assigneeIds).toEqual(['ana']);
    expect(converted[1].assigneeIds).toEqual(['bruno']);
    expect(converted[2].assigneeIds).toEqual([]);
    expect(computeWeightedEfficiency([])).toBe(0);
  });
});

describe('formulário de processo', () => {
  it('cria etapa e formulário vazios e aplica responsáveis do processo', () => {
    expect(createEmptyStep().title).toBe('');
    expect(createEmptyForm().steps.length).toBeGreaterThanOrEqual(0);
    const applied = applyProcessAssigneesToSteps([createEmptyStep()], ['ana']);
    expect(applied[0].assigneeIds).toEqual(['ana']);
    expect(applyProcessAssigneesToSteps([createEmptyStep()], [])[0].assigneeIds).toEqual([]);
    expect(shouldWarnLongProcess(5)).toBe(false);
    expect(shouldWarnLongProcess(6)).toBe(true);
  });

  it('valida a ativação reativa: título, descrição mínima e prazo', () => {
    expect(validateReactiveActivationInput({ title: '', description: 'x'.repeat(50) })).toEqual(['Informe o título do processo.']);
    expect(validateReactiveActivationInput({ title: 'T', description: 'curta' })).toHaveLength(1);
    expect(validateReactiveActivationInput({ title: 'T', description: 'x'.repeat(50), deadline: '31-02-2030' })).toHaveLength(1);
    expect(validateReactiveActivationInput({ title: 'T', description: 'x'.repeat(50), deadline: '15-08-2030' })).toEqual([]);
  });
});

describe('avaliação coletiva da gestão', () => {
  it('monta o tópico padrão, valida a frequência e calcula a próxima abertura', () => {
    expect(defaultManagementReviewPrompt('Carla')).toContain("'Carla'");
    expect(isManagementReviewFrequency('weekly')).toBe(true);
    expect(isManagementReviewFrequency('diaria')).toBe(false);
    const last = '2026-01-01T00:00:00.000Z';
    expect(nextScheduledOpenAt(last, 'weekly')?.getTime()).toBe(new Date(last).getTime() + 7 * 24 * 60 * 60 * 1000);
    expect(nextScheduledOpenAt(last, 'quarterly')?.toISOString()).toBe(next(last, 3));
    expect(nextScheduledOpenAt(last, 'semiannual')).not.toBeNull();
    expect(nextScheduledOpenAt(last, 'annual')?.getFullYear()).toBe(new Date(last).getFullYear() + 1);
    expect(nextScheduledOpenAt(last, 'manual')).toBeNull();
    expect(nextScheduledOpenAt('não é data', 'weekly')).toBeNull();
    expect(shouldOpenScheduledCycle(undefined, 'weekly')).toBe(false);
  });

  it('mostra justificativas quando há duas respostas, sem autoria', () => {
    const snapshots = [{ id: 't1', prompt: 'Como avalia?', isDefault: true }];
    const answers = [
      { topicId: 't1', score: 7, justification: 'Primeira justificativa válida.' },
      { topicId: 't1', score: 9, justification: 'Segunda justificativa válida.' },
    ];
    const [result] = buildAnonymousTopicResults(snapshots, answers as never);
    expect(result.justificationsHidden).toBe(false);
    expect(result.justifications).toHaveLength(2);
    expect(result.averageScore).toBe(8);
    expect(result.responseCount).toBe(2);
  });
});

function next(last: string, months: number): string {
  const date = new Date(last);
  date.setMonth(date.getMonth() + months);
  return date.toISOString();
}

describe('carga e capacidade', () => {
  it('usa a capacidade padrão quando inválida e calcula disponibilidade sem prazo', () => {
    expect(capacityHoursPerDay(0, 'week')).toBeCloseTo(40 / 7, 6);
    expect(calculateAvailableHoursUntilDeadline('nao-e-data', new Date(), 40, 'week')).toBe(40);
  });

  it('pondera o peso da etapa e ignora etapa sem prazo ou sem horas', () => {
    expect(calculateStepWeight({ estimatedHours: 4, status: 'pending', processRemainingHours: 10, processDeadline: undefined })).toBe(0);
    expect(calculateStepWeight({ estimatedHours: 4, status: 'completed', processRemainingHours: 10, processDeadline: '01-01-2030' })).toBe(0);
    expect(calculateStepWeight({ estimatedHours: 4, status: 'pending', processRemainingHours: 10, processDeadline: '01-01-2030', referenceDate: new Date('2029-12-30T12:00:00') })).toBeGreaterThan(0);
  });

  it('calcula as tarefas que faltam para liberar o perfil', () => {
    expect(tasksRemainingForProfile(4)).toBe(6);
    expect(tasksRemainingForProfile(12)).toBe(0);
  });
});

