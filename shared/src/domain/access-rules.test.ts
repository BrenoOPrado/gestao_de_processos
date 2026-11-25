import { describe, expect, it } from 'vitest';
import { ManagementReviewTopicSnapshot } from '../types';
import { canDeleteProcess, canEditProcess, canCreateProcesses, resolveUserPermissions } from './permissions';
import {
  buildAnonymousTopicResults,
  averageScore,
  scoresToManagementEfficiency,
  shouldOpenScheduledCycle,
  validateManagementReviewAnswers,
  validateManagementReviewPrompt,
} from './management-review';

const manager = { id: 'g1', role: 'manager' as const, permissions: undefined };
const employee = { id: 'e1', role: 'employee' as const, permissions: undefined };
const grantedEmployee = {
  id: 'e2',
  role: 'employee' as const,
  permissions: { createProcesses: true, editOwnProcesses: true, deleteOwnProcesses: false },
};

describe('permissões de processo', () => {
  it('gestor tem acesso completo', () => {
    expect(resolveUserPermissions(manager)).toEqual({
      createProcesses: true,
      editOwnProcesses: true,
      deleteOwnProcesses: true,
    });
  });

  it('colaborador começa sem nenhuma permissão', () => {
    expect(canCreateProcesses(employee)).toBe(false);
    expect(canEditProcess(employee, { createdBy: 'e1', managerId: 'g1' })).toBe(false);
  });

  it('colaborador só edita e exclui processos que ele mesmo criou', () => {
    const own = { createdBy: 'e2', managerId: 'g1' };
    const alheio = { createdBy: 'g1', managerId: 'g1' };
    expect(canEditProcess(grantedEmployee, own)).toBe(true);
    expect(canEditProcess(grantedEmployee, alheio)).toBe(false);
    expect(canDeleteProcess(grantedEmployee, own)).toBe(false);
  });

  it('gestor edita e exclui qualquer processo', () => {
    expect(canEditProcess(manager, { createdBy: 'e1', managerId: 'g1' })).toBe(true);
    expect(canDeleteProcess(manager, { createdBy: 'e1', managerId: 'g1' })).toBe(true);
  });
});

const topics: ManagementReviewTopicSnapshot[] = [
  { id: 't1', prompt: "Como avalia a gestão de 'Breno Prado'?", isDefault: true },
  { id: 't2', prompt: 'A comunicação das prioridades está clara?', isDefault: false },
];

describe('avaliação coletiva da gestão', () => {
  it('exige resposta para todos os tópicos', () => {
    expect(() => validateManagementReviewAnswers(topics, [{ topicId: 't1', score: 8, justification: 'Clara e objetiva.' }])).toThrow();
  });

  it('aceita nota inteira de 0 a 10 e rejeita valores fora da escala', () => {
    const base = [
      { topicId: 't1', score: 11, justification: 'Justificativa válida.' },
      { topicId: 't2', score: 8, justification: 'Justificativa válida.' },
    ];
    expect(() => validateManagementReviewAnswers(topics, base)).toThrow();
    expect(() =>
      validateManagementReviewAnswers(topics, [
        { topicId: 't1', score: 7.5, justification: 'Justificativa válida.' },
        { topicId: 't2', score: 8, justification: 'Justificativa válida.' },
      ]),
    ).toThrow();
  });

  it('exige justificativa com pelo menos 10 caracteres', () => {
    expect(() =>
      validateManagementReviewAnswers(topics, [
        { topicId: 't1', score: 8, justification: 'curta' },
        { topicId: 't2', score: 8, justification: 'Justificativa válida.' },
      ]),
    ).toThrow();
  });

  it('valida o tópico entre 8 e 180 caracteres', () => {
    expect(() => validateManagementReviewPrompt('curto')).toThrow();
    expect(validateManagementReviewPrompt('  Como avalia  a  gestão?  ')).toBe('Como avalia a gestão?');
  });

  it('converte a média das notas em eficiência de gestão (0 a 100)', () => {
    expect(scoresToManagementEfficiency([8, 9])).toBe(85);
    expect(scoresToManagementEfficiency([])).toBe(0);
    expect(averageScore([])).toBeNull();
  });

  it('abre o ciclo agendado somente quando a frequência venceu', () => {
    expect(shouldOpenScheduledCycle('2026-01-01T00:00:00Z', 'monthly', new Date('2026-01-31T00:00:00Z'))).toBe(false);
    expect(shouldOpenScheduledCycle('2026-01-01T00:00:00Z', 'monthly', new Date('2026-02-02T00:00:00Z'))).toBe(true);
    expect(shouldOpenScheduledCycle('2026-01-01T00:00:00Z', 'manual', new Date('2027-01-01T00:00:00Z'))).toBe(false);
  });

  it('não expõe autoria e só mostra justificativas com 2 respostas ou mais', () => {
    const answers = [{ topicId: 't1', score: 8, justification: 'Justificativa de uma pessoa.' }];
    const [result] = buildAnonymousTopicResults([topics[0]], answers as never);
    expect(result).toBeDefined();
    expect(result).not.toHaveProperty('respondentId');
    expect(result.justificationsHidden).toBe(true);
    expect(result.justifications).toEqual([]);
  });
});
