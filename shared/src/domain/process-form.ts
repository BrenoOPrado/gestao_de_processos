import {
  ProcessRecurrence,
  ProcessScheduleMode,
  ProcessStatus,
  StepStatus,
  TaskCategory,
  REACTIVE_INSTANCE_MIN_DESCRIPTION,
} from '../types';
import { DATE_FORMAT_LABEL, isValidDate } from './date-format';

export interface ProcessFormStep {
  key: string;
  id?: string;
  title: string;
  description: string;
  estimatedHours: string;
  /** `false` quando o gestor marca que não há estimativa de tempo. */
  hasTimeEstimate: boolean;
  assigneeIds: string[];
  status?: StepStatus;
}

export interface ProcessFormValues {
  title: string;
  description: string;
  category: TaskCategory;
  scheduleMode: ProcessScheduleMode;
  recurrence: ProcessRecurrence | '';
  /** Prazo absoluto no formato DD-MM-AAAA */
  deadline: string;
  hasRelativeDeadline: boolean;
  deadlineRelativeValue: string;
  deadlineRelativeUnit: 'days' | 'months';
  status: ProcessStatus;
  steps: ProcessFormStep[];
  processAssigneeIds: string[];
  /** Colaboradores que podem ativar o modelo (somente categoria reativa). */
  activatorIds: string[];
}

export const LONG_PROCESS_STEP_THRESHOLD = 5;

export function createEmptyStep(): ProcessFormStep {
  return {
    key: `step-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title: '',
    description: '',
    estimatedHours: '',
    hasTimeEstimate: true,
    assigneeIds: [],
  };
}

export function createEmptyForm(): ProcessFormValues {
  return {
    title: '',
    description: '',
    category: 'active',
    scheduleMode: 'occasional',
    recurrence: '',
    deadline: '',
    hasRelativeDeadline: false,
    deadlineRelativeValue: '',
    deadlineRelativeUnit: 'days',
    status: 'pending',
    steps: [createEmptyStep()],
    processAssigneeIds: [],
    activatorIds: [],
  };
}

export function parseEstimatedHours(value: string): number {
  return Number(text(value).replace(',', '.'));
}

/** Texto seguro: entradas de outro tipo (número, nulo) viram texto vazio e caem na validação. */
function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

export function shouldWarnLongProcess(stepCount: number): boolean {
  return stepCount > LONG_PROCESS_STEP_THRESHOLD;
}

export function applyProcessAssigneesToSteps(
  steps: ProcessFormStep[],
  processAssigneeIds: string[],
): ProcessFormStep[] {
  if (processAssigneeIds.length === 0) return steps;
  return steps.map((step) => ({
    ...step,
    assigneeIds: [...processAssigneeIds],
  }));
}

/** Tipos inesperados vindos da API viram campos vazios, para a validação responder com mensagens e não falhar. */
function normalizeFormValues(input: ProcessFormValues): ProcessFormValues {
  const steps = Array.isArray(input.steps) ? input.steps : [];
  return {
    ...input,
    title: text(input.title),
    description: text(input.description),
    recurrence: input.recurrence,
    deadline: text(input.deadline),
    deadlineRelativeValue: text(input.deadlineRelativeValue),
    steps: steps.map((step) => ({
      ...step,
      title: text(step?.title),
      description: text(step?.description),
      estimatedHours: text(step?.estimatedHours),
    })),
  };
}

export function validateProcessForm(input: ProcessFormValues): string[] {
  const values = normalizeFormValues(input);
  const errors: string[] = [];

  if (!values.title.trim()) errors.push('Informe o nome do processo.');
  if (!values.description.trim()) errors.push('Informe a descrição do processo.');

  if (values.scheduleMode === 'recurring' && !values.recurrence) {
    errors.push('Selecione a frequência (diário, semanal, mensal, etc.).');
  }

  if (values.category === 'active') {
    if (!values.deadline.trim()) {
      errors.push(`Processos ativos exigem prazo final (${DATE_FORMAT_LABEL}).`);
    } else if (!isValidDate(values.deadline)) {
      errors.push(`Informe uma data válida no formato ${DATE_FORMAT_LABEL}.`);
    }
  }

  if (values.category === 'reactive' || values.category === 'preventive') {
    const hasAbsolute = Boolean(values.deadline.trim());
    if (hasAbsolute && !isValidDate(values.deadline)) {
      errors.push(`Informe uma data válida no formato ${DATE_FORMAT_LABEL}.`);
    }
    const relativeValue = Number(values.deadlineRelativeValue);
    const hasRelative =
      values.hasRelativeDeadline &&
      values.deadlineRelativeValue.trim() !== '' &&
      !Number.isNaN(relativeValue) &&
      relativeValue > 0;

    if (values.category === 'reactive' && hasAbsolute && hasRelative) {
      errors.push('Use prazo absoluto ou relativo, não ambos.');
    }
    if (values.hasRelativeDeadline && !hasRelative) {
      errors.push('Informe um prazo relativo válido (número de dias ou meses).');
    }
  }

  if (values.steps.length === 0) {
    errors.push('Adicione pelo menos uma etapa ao processo.');
    return errors;
  }

  values.steps.forEach((step, index) => {
    const label = `Etapa ${index + 1}`;
    if (!step.title.trim()) errors.push(`${label}: informe o título.`);
    if (!step.description.trim()) errors.push(`${label}: informe como realizar.`);
    if (step.hasTimeEstimate === false) return;
    const hours = parseEstimatedHours(step.estimatedHours);
    if (!step.estimatedHours.trim() || Number.isNaN(hours) || hours <= 0) {
      errors.push(`${label}: informe uma estimativa válida (maior que 0) ou marque que não há estimativa.`);
    }
  });

  return errors;
}

export function validateReactiveActivationInput(input: {
  title: string;
  description: string;
  deadline?: string;
}): string[] {
  const errors: string[] = [];
  if (!input.title.trim()) {
    errors.push('Informe o título do processo.');
  }
  if (input.description.trim().length < REACTIVE_INSTANCE_MIN_DESCRIPTION) {
    errors.push(
      `A descrição da ocorrência deve ter pelo menos ${REACTIVE_INSTANCE_MIN_DESCRIPTION} caracteres.`,
    );
  }
  if (input.deadline?.trim() && !isValidDate(input.deadline)) {
    errors.push(`Informe uma data válida no formato ${DATE_FORMAT_LABEL}.`);
  }
  return errors;
}
