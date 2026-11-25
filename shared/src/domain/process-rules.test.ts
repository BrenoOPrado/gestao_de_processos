import { describe, expect, it } from 'vitest';
import { Process } from '../types';
import { createEmptyForm, ProcessFormValues, validateProcessForm, validateReactiveActivationInput } from './process-form';
import { validateUniqueInstanceDescription } from './process-instance';
import {
  computeRestoreUntil,
  isRestoreWindowOpen,
  remainingRestoreDays,
  resolveDeletionMode,
} from './process-deletion';
import { validateOverloadConsentMessage } from './overload-consent';
import { isValidDate, parseDate, formatDate } from './date-format';

type ProcessLike = Partial<Process> & { templateId?: string; instanceDescription?: string };

function validForm(overrides: Partial<ProcessFormValues> = {}): ProcessFormValues {
  return {
    ...createEmptyForm(),
    title: 'Migração de cadastro',
    description: 'Migrar cadastro de lojas para o novo ERP.',
    category: 'active',
    scheduleMode: 'occasional',
    recurrence: '',
    deadline: '15-08-2027',
    hasRelativeDeadline: false,
    deadlineRelativeValue: '',
    deadlineRelativeUnit: 'days',
    steps: [
      { key: 'a', title: 'Mapear', description: 'Levantar tabelas legadas.', estimatedHours: '4', hasTimeEstimate: true, assigneeIds: [] },
    ],
    ...overrides,
  };
}

describe('validação do formulário de processo', () => {
  it('aceita um processo ativo completo', () => {
    expect(validateProcessForm(validForm())).toEqual([]);
  });

  it('exige prazo final em processos ativos', () => {
    const errors = validateProcessForm(validForm({ deadline: '' }));
    expect(errors.some((message) => message.includes('prazo final'))).toBe(true);
  });

  it('rejeita data inexistente', () => {
    const errors = validateProcessForm(validForm({ deadline: '31-02-2027' }));
    expect(errors.some((message) => message.includes('data válida'))).toBe(true);
  });

  it('exige ao menos uma etapa', () => {
    expect(validateProcessForm(validForm({ steps: [] }))).toContain('Adicione pelo menos uma etapa ao processo.');
  });

  it('exige estimativa maior que zero quando a etapa tem estimativa', () => {
    const errors = validateProcessForm(
      validForm({ steps: [{ key: 'a', title: 'Mapear', description: 'Descrição.', estimatedHours: '0', hasTimeEstimate: true, assigneeIds: [] }] }),
    );
    expect(errors.some((message) => message.includes('estimativa válida'))).toBe(true);
  });

  it('aceita etapa sem estimativa de tempo', () => {
    const errors = validateProcessForm(
      validForm({ steps: [{ key: 'a', title: 'Mapear', description: 'Descrição.', estimatedHours: '', hasTimeEstimate: false, assigneeIds: [] }] }),
    );
    expect(errors).toEqual([]);
  });

  it('exige frequência quando o processo é recorrente', () => {
    const errors = validateProcessForm(validForm({ scheduleMode: 'recurring', recurrence: '' }));
    expect(errors.some((message) => message.includes('frequência'))).toBe(true);
  });
});

describe('ativação de processo reativo', () => {
  it('exige descrição com pelo menos 50 caracteres', () => {
    const curta = 'x'.repeat(49);
    const minima = 'x'.repeat(50);
    expect(validateReactiveActivationInput({ title: 'Reclamação', description: curta }).length).toBe(1);
    expect(validateReactiveActivationInput({ title: 'Reclamação', description: minima })).toEqual([]);
  });

  it('não aceita duas ocorrências ativas com a mesma descrição (sem diferenciar maiúsculas)', () => {
    const existing: ProcessLike[] = [
      {
        templateId: 'tpl-1',
        activationStatus: 'active',
        instanceDescription: 'Cliente reclamou da entrega atrasada da loja 12',
      },
    ];
    const repetida = validateUniqueInstanceDescription(
      'tpl-1',
      '  cliente RECLAMOU da entrega atrasada da loja 12 ',
      existing as Process[],
    );
    expect(repetida).not.toBeNull();
  });

  it('permite descrição diferente ou outro modelo', () => {
    const existing: ProcessLike[] = [
      { templateId: 'tpl-1', activationStatus: 'active', instanceDescription: 'Primeira ocorrência registrada' },
    ];
    expect(validateUniqueInstanceDescription('tpl-1', 'Segunda ocorrência diferente', existing as Process[])).toBeNull();
    expect(validateUniqueInstanceDescription('tpl-2', 'Primeira ocorrência registrada', existing as Process[])).toBeNull();
  });
});

describe('exclusão com restauração', () => {
  it('sem etapa concluída a exclusão é imediata', () => {
    expect(resolveDeletionMode(false)).toBe('immediate');
  });

  it('com etapa concluída é obrigatório escolher avaliar ou desconsiderar', () => {
    expect(() => resolveDeletionMode(true)).toThrow();
    expect(resolveDeletionMode(true, 'evaluate')).toBe('evaluate');
    expect(resolveDeletionMode(true, 'disregard')).toBe('disregard');
  });

  it('a janela de restauração dura 7 dias', () => {
    const from = new Date('2026-03-01T10:00:00Z');
    const until = computeRestoreUntil(from);
    expect(new Date(until).getTime() - from.getTime()).toBe(7 * 24 * 60 * 60 * 1000);
    expect(isRestoreWindowOpen(until, from)).toBe(true);
    expect(isRestoreWindowOpen(until, new Date('2026-03-09T10:00:00Z'))).toBe(false);
    expect(remainingRestoreDays(until, from)).toBe(7);
  });
});

describe('consentimento de sobrecarga', () => {
  it('exige mensagem de pelo menos 10 caracteres quando obrigatória', () => {
    expect(validateOverloadConsentMessage('curta')).not.toBeNull();
    expect(validateOverloadConsentMessage('dez caracteres!')).toBeNull();
    expect(validateOverloadConsentMessage('', false)).toBeNull();
  });
});

describe('datas no formato DD-MM-AAAA', () => {
  it('aceita DD-MM-AAAA e DD/MM/AAAA e rejeita datas inexistentes', () => {
    expect(isValidDate('15-08-2026')).toBe(true);
    expect(isValidDate('15/08/2026')).toBe(true);
    expect(isValidDate('31-02-2026')).toBe(false);
    expect(isValidDate('2026-08-15')).toBe(false);
  });

  it('formata de volta no mesmo padrão', () => {
    const date = parseDate('05-01-2026');
    expect(date).toBeDefined();
    expect(formatDate(date!)).toBe('05-01-2026');
  });
});
