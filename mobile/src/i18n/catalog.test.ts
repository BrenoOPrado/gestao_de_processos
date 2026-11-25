import { describe, expect, it } from 'vitest';
import { createTranslator, applyI18nLanguage, readDeviceLocale, translate, translateSchedule, countLabel, isNoDeadline, formatDeadlineLabel, monthShortLabel, formatMonthYearLabel, formatDashboardStamp, greetingKey, describeGrantedAccess, formatStepLabel, formatStepDependencyHintI18n, formatAssigneeNamesI18n, formatMemberYou, formatPeopleCount, formatRestoreCountdownI18n, statusLabel, formatStepExecutionModeI18n, translateAssigneeSummary, translateReviewPrompt, NO_DEADLINE_SENTINEL } from './catalog';

const pt = createTranslator('pt');
const en = createTranslator('en');

describe('traduções', () => {
  it('traduz nos dois idiomas e devolve a chave quando falta texto', () => {
    expect(pt('common.cancel')).toBe('Cancelar');
    expect(en('common.cancel')).toBe('Cancel');
    expect(pt('chave.inexistente.xyz')).toBe('chave.inexistente.xyz');
    expect(translate('chave.inexistente.xyz')).toBe('chave.inexistente.xyz');
  });

  it('aplica o idioma global escolhido', () => {
    const t = applyI18nLanguage('en');
    expect(t('common.cancel')).toBe('Cancel');
    applyI18nLanguage('pt');
  });

  it('lê o idioma do aparelho e tolera falha ao consultá-lo', () => {
    expect(readDeviceLocale()).toEqual({ languageCode: 'pt', languageTag: 'pt-BR' });
  });
});

describe('textos de domínio', () => {
  it('descreve recorrência e prazo', () => {
    expect(translateSchedule(pt, { scheduleMode: 'occasional' })).toBe(pt('domain.schedule.occasional'));
    expect(translateSchedule(pt, { scheduleMode: 'recurring', recurrence: 'monthly' })).toBe(pt('domain.recurrence.monthly'));
    expect(countLabel(pt, 'common.cancel', 'common.cancel', 1)).toBe('Cancelar');
    expect(isNoDeadline(undefined)).toBe(true);
    expect(isNoDeadline(NO_DEADLINE_SENTINEL)).toBe(true);
    expect(isNoDeadline('10-03-2027')).toBe(false);
    expect(formatDeadlineLabel(en, '')).toBe(en('dates.noDeadline'));
    expect(formatDeadlineLabel(pt, ' 10-03-2027 ')).toBe('10-03-2027');
  });

  it('formata meses e data de mês/ano', () => {
    expect(monthShortLabel(pt, '2026-03')).toBe(pt('dates.monthShortLower.3'));
    expect(monthShortLabel(pt, '2026-13')).toBe('2026-13');
    expect(formatMonthYearLabel(pt, '2026-03')).toBe(`${pt('dates.monthShortLower.3')}/2026`);
    expect(formatMonthYearLabel(pt, 'não é data')).toBe('não é data');
  });

  it('monta o cabeçalho do dia e a saudação conforme a hora', () => {
    const stamp = formatDashboardStamp(pt, new Date(2026, 4, 9, 7, 5));
    expect(stamp).toContain('9 ');
    expect(stamp).toContain('07:05');
    expect(greetingKey(new Date(2026, 0, 1, 9))).toBe('dashboard.greetingMorning');
    expect(greetingKey(new Date(2026, 0, 1, 14))).toBe('dashboard.greetingAfternoon');
    expect(greetingKey(new Date(2026, 0, 1, 20))).toBe('dashboard.greetingEvening');
  });

  it('descreve os acessos liberados ao colaborador', () => {
    expect(describeGrantedAccess(pt, { createProcesses: false, editOwnProcesses: true, deleteOwnProcesses: true })).toBe(pt('access.editDistributeDelete'));
    expect(describeGrantedAccess(pt, { createProcesses: false, editOwnProcesses: true, deleteOwnProcesses: false })).toBe(pt('access.editDistribute'));
    expect(describeGrantedAccess(pt, { createProcesses: false, editOwnProcesses: false, deleteOwnProcesses: true })).toBe(pt('access.deleteOnly'));
    expect(describeGrantedAccess(pt, { createProcesses: false, editOwnProcesses: false, deleteOwnProcesses: false })).toBeNull();
  });

  it('formata etapas, dependências e responsáveis', () => {
    expect(formatStepLabel(pt, '2-A')).toContain('2-A');
    expect(formatStepLabel(pt, null)).toContain('?');
    expect(formatStepDependencyHintI18n(pt, { displayLabel: '', shortLabel: '', dependsOnLabels: [] })).toBeNull();
    expect(formatStepDependencyHintI18n(pt, { displayLabel: '', shortLabel: '', dependsOnLabels: ['1'] })).toContain('1');
    expect(formatStepDependencyHintI18n(en, { displayLabel: '', shortLabel: '', dependsOnLabels: ['2-A', '2-B'] })).toContain('2-A');
    expect(formatAssigneeNamesI18n(pt, [], {})).toBe(pt('assignees.unassigned'));
    expect(formatAssigneeNamesI18n(pt, ['ana', 'x'], { ana: 'Ana' })).toBe('Ana, x');
    expect(formatMemberYou(pt, { id: 'ana', name: 'Ana' } as never, 'ana')).toContain('Ana');
    expect(formatMemberYou(pt, { id: 'bruno', name: 'Bruno' } as never, 'ana')).toBe('Bruno');
    expect(formatPeopleCount(pt, 0)).toBe(pt('form.noneAssignee'));
    expect(formatPeopleCount(pt, 1, 'Ana')).toBe('Ana');
    expect(formatPeopleCount(pt, 1)).toBe(pt('process.onePerson'));
    expect(formatPeopleCount(pt, 3)).toContain('3');
  });

  it('rotula status, modo de execução, resumo de responsáveis e pergunta de avaliação', () => {
    expect(statusLabel(pt, 'completed')).toBeTruthy();
    expect(statusLabel(pt, 'pending', true)).toBeTruthy();
    expect(formatStepExecutionModeI18n(en, 'parallel')).toBeTruthy();
    expect(formatStepExecutionModeI18n(en, 'sequential')).toBeTruthy();
    expect(translateAssigneeSummary(pt, 'Não atribuído')).toBeTruthy();
    expect(translateReviewPrompt(pt, 'Como avalia a gestão?')).toBeTruthy();
  });

  it('calcula a contagem regressiva de restauração', () => {
    const until = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString();
    expect(formatRestoreCountdownI18n(pt, until)).toBeTruthy();
    expect(formatRestoreCountdownI18n(pt, undefined)).toBeTruthy();
  });
});
