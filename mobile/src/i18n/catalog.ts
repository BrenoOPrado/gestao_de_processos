import { I18n } from 'i18n-js';
import { getLocales } from 'expo-localization';
import {
  AppLanguageCode,
  AppLanguagePreference,
  ProcessRecurrence,
  ProcessScheduleMode,
  REACTIVE_INSTANCE_MIN_DESCRIPTION,
  User,
  UserPermissions,
  resolveLanguageCode,
} from '@/types';
import { remainingRestoreDays } from '@/domain/process-deletion';
import { DATE_FORMAT_LABEL } from '@/domain/date-format';
import type { StepLabelInfo } from '@/domain/step-labels';
import { en } from '@/i18n/locales/en';
import { pt } from '@/i18n/locales/pt';

export type TranslateOptions = Record<string, string | number>;
export type Translate = (key: string, options?: TranslateOptions) => string;

export const NO_DEADLINE_SENTINEL = 'Sem prazo';

const i18n = new I18n({ pt, en });
i18n.defaultLocale = 'pt';
i18n.enableFallback = true;

export function readDeviceLocale(): { languageCode: string | null; languageTag: string | null } {
  try {
    const locale = getLocales()[0];
    return {
      languageCode: locale?.languageCode ?? null,
      languageTag: locale?.languageTag ?? null,
    };
  } catch {
    return { languageCode: null, languageTag: null };
  }
}

export function resolveAppLanguage(preference?: AppLanguagePreference | string | null): AppLanguageCode {
  const device = readDeviceLocale();
  return resolveLanguageCode(preference, device.languageCode, device.languageTag);
}

export function applyI18nLanguage(language: AppLanguageCode): Translate {
  i18n.locale = language;
  return translate;
}

export function createTranslator(language: AppLanguageCode): Translate {
  const local = new I18n({ pt, en });
  local.defaultLocale = 'pt';
  local.enableFallback = true;
  local.locale = language;
  return (key: string, options?: TranslateOptions) => {
    const result = local.t(key, options);
    return typeof result === 'string' && result.length > 0 ? result : key;
  };
}

export function translate(key: string, options?: TranslateOptions): string {
  const result = i18n.t(key, options);
  return typeof result === 'string' && result.length > 0 ? result : key;
}

export function translateSchedule(
  t: Translate,
  process: { scheduleMode: ProcessScheduleMode; recurrence?: ProcessRecurrence },
): string {
  if (process.scheduleMode === 'recurring' && process.recurrence) {
    return t(`domain.recurrence.${process.recurrence}`);
  }
  return t('domain.schedule.occasional');
}

export function countLabel(
  t: Translate,
  oneKey: string,
  manyKey: string,
  count: number,
): string {
  return count === 1 ? t(oneKey) : t(manyKey, { count });
}

export function isNoDeadline(value?: string | null): boolean {
  return !value?.trim() || value === NO_DEADLINE_SENTINEL;
}

export function formatDeadlineLabel(t: Translate, value?: string | null): string {
  if (isNoDeadline(value)) return t('dates.noDeadline');
  return value!.trim();
}

export function monthShortLabel(t: Translate, month: string): string {
  const [, part] = month.split('-');
  const index = Number(part);
  if (index >= 1 && index <= 12) return t(`dates.monthShortLower.${index}`);
  return month;
}

export function formatMonthYearLabel(t: Translate, value: string): string {
  const datePart = value.length <= 7 ? `${value}-01` : value;
  const date = new Date(datePart);
  if (Number.isNaN(date.getTime())) return value;
  const month = t(`dates.monthShortLower.${date.getUTCMonth() + 1}`);
  return `${month}/${date.getUTCFullYear()}`;
}

export function formatDashboardStamp(t: Translate, date = new Date()): string {
  const weekday = t(`dates.weekday.${date.getDay()}`);
  const month = t(`dates.monthShort.${date.getMonth() + 1}`);
  const time = `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
  return t('dashboard.stamp', {
    weekday,
    day: date.getDate(),
    month,
    year: date.getFullYear(),
    time,
  });
}

export function greetingKey(date = new Date()): string {
  const hour = date.getHours();
  if (hour < 12) return 'dashboard.greetingMorning';
  if (hour < 18) return 'dashboard.greetingAfternoon';
  return 'dashboard.greetingEvening';
}

export function describeGrantedAccess(t: Translate, permissions: UserPermissions): string | null {
  if (permissions.editOwnProcesses && permissions.deleteOwnProcesses) {
    return t('access.editDistributeDelete');
  }
  if (permissions.editOwnProcesses) return t('access.editDistribute');
  if (permissions.deleteOwnProcesses) return t('access.deleteOnly');
  return null;
}

export function formatStepLabel(t: Translate, shortLabel?: string | null): string {
  return t('step.label', { label: shortLabel || '?' });
}

export function formatStepDependencyHintI18n(t: Translate, info: StepLabelInfo): string | null {
  if (info.dependsOnLabels.length === 0) return null;
  if (info.dependsOnLabels.length === 1) {
    return t('step.dependsOnOne', { label: info.dependsOnLabels[0] });
  }
  const labels = info.dependsOnLabels.join(` ${t('common.and')} `);
  return t('step.dependsOnMany', { labels });
}

export function formatAssigneeNamesI18n(
  t: Translate,
  ids: string[],
  teamById: Record<string, string>,
): string {
  if (ids.length === 0) return t('assignees.unassigned');
  return ids.map((id) => teamById[id] ?? id).join(', ');
}

export function formatMemberYou(t: Translate, member: User, currentUserId?: string): string {
  if (currentUserId && member.id === currentUserId) {
    return t('assignees.youSuffix', { name: member.name });
  }
  return member.name;
}

export function formatPeopleCount(t: Translate, count: number, fallbackName?: string): string {
  if (count === 0) return t('form.noneAssignee');
  if (count === 1) return fallbackName ?? t('process.onePerson');
  return t('process.peopleCount', { count });
}

export function formatRestoreCountdownI18n(t: Translate, until?: string, now = new Date()): string {
  const days = remainingRestoreDays(until, now);
  if (!until || days <= 0) return t('dates.deadlineClosed');
  return days === 1 ? t('dates.remainingOne') : t('dates.remainingMany', { count: days });
}

export function statusLabel(t: Translate, status: string, waitingStart = false): string {
  if (waitingStart && status === 'assigned') return t('domain.status.assignedWaiting');
  return t(`domain.status.${status}`);
}

export function formatStepExecutionModeI18n(t: Translate, mode: 'parallel' | 'sequential'): string {
  return mode === 'parallel' ? t('distribution.parallelMode') : t('distribution.sequentialMode');
}

export function translateAssigneeSummary(t: Translate, label: string): string {
  if (label === 'Não atribuído') return t('assignees.unassigned');
  if (label === '1 pessoa') return t('process.onePerson');
  const many = /^(\d+) pessoas$/.exec(label);
  if (many) return t('process.peopleCount', { count: Number(many[1]) });
  return label;
}

const DEFAULT_REVIEW_PROMPT = /^Como avalia a gestão de '(.+)'\?$/;

export function translateReviewPrompt(t: Translate, prompt: string): string {
  const match = DEFAULT_REVIEW_PROMPT.exec(prompt.trim());
  if (match) return t('tasks.reviewFallback', { name: match[1] });
  return prompt;
}

function translateColorRole(t: Translate, label: string): string {
  if (label === 'principal') return t('settings.previewPrimary').toLowerCase();
  if (label === 'secundária') return t('settings.previewSecondary').toLowerCase();
  if (label === 'de destaque') return t('settings.previewAccent').toLowerCase();
  return label;
}

const KNOWN_ERROR_KEYS: Record<string, string> = {
  'Informe o nome do processo.': 'form.errTitle',
  'Informe a descrição do processo.': 'form.errDescription',
  'Selecione a frequência (diário, semanal, mensal, etc.).': 'form.errRecurrence',
  'Use prazo absoluto ou relativo, não ambos.': 'form.errBothDeadlines',
  'Informe um prazo relativo válido (número de dias ou meses).': 'form.errRelative',
  'Adicione pelo menos uma etapa ao processo.': 'form.errNeedStep',
  'Informe o título do processo.': 'form.errInstanceTitle',
  'E-mail ou senha inválidos.': 'errors.invalidCredentials',
  'Usuário não encontrado.': 'errors.userMissing',
  'Não encontrado.': 'errors.notFound',
  'O gestor já possui acesso completo à gestão de processos.': 'errors.managerHasFullAccess',
  'Token inválido.': 'errors.invalidToken',
  'Sessão expirada. Entre novamente.': 'errors.sessionExpired',
  'Sessão inválida.': 'errors.invalidSession',
  'Faça login para continuar.': 'errors.loginRequired',
  'Acesso restrito ao gestor.': 'errors.managerOnly',
  'Acesso restrito ao colaborador.': 'errors.employeeOnly',
  'Você não pode acessar dados de outro colaborador.': 'errors.otherEmployee',
  'Processo não encontrado.': 'errors.processMissing',
  'Colaborador não encontrado.': 'errors.collaboratorMissing',
  'Modelo reativo não encontrado.': 'errors.templateMissing',
  'Você não tem permissão para ativar este processo reativo.': 'errors.activateForbidden',
  'Etapa não encontrada.': 'errors.stepMissing',
  'Você não é responsável por esta etapa.': 'errors.notStepOwner',
  'Aceite ou recuse esta atribuição em Tarefas, com uma mensagem, antes de concluir a etapa.':
    'errors.acceptBeforeComplete',
  'Não é possível concluir esta etapa.': 'errors.cannotComplete',
  'Informe a quantidade realizada (maior que 0).': 'errors.actualRequired',
  'Este processo foi cancelado e não aceita novas conclusões.': 'errors.cancelledNoComplete',
  'Descreva o problema encontrado na etapa anterior.': 'errors.describePrevious',
  'Este processo já está em exclusão.': 'errors.alreadyDeleting',
  'Informe o modo de exclusão.': 'errors.deletionModeRequired',
  'Informe se deseja avaliar o que foi feito ou desconsiderar.': 'errors.deletionChoice',
  'Gestores não pedem nem recebem avaliação de eficiência.': 'errors.managersNoEval',
  'Este processo foi restaurado pelo gestor.': 'errors.restoredByManager',
  'Não é permitido concluir etapa em nome de outro usuário.': 'errors.completeForOther',
  'Você já concluiu esta etapa.': 'errors.alreadyCompleted',
  'Esta pessoa não é responsável pela etapa.': 'errors.notAssignee',
  'Esta pessoa já concluiu esta etapa.': 'errors.alreadyCompletedOther',
  'Somente o gestor pode concluir a etapa no lugar de um colaborador.': 'errors.managerProxyOnly',
  'Escreva um comentário.': 'errors.commentRequired',
  'Este comentário não pode mais ser editado.': 'errors.commentLocked',
  'Este comentário não pode mais ser apagado.': 'errors.commentDeleteLocked',
  'Este item foi editado. Verifique as mudanças antes de outra edição.': 'errors.editConflict',
  'Sem conexão. Você pode consultar, mas não alterar nada.': 'errors.offlineBlocked',
  'Só é possível atribuir pessoas da mesma organização.': 'errors.sameOrgOnly',
  'O gestor não liberou a criação de processos para você.': 'errors.createForbidden',
  'Você não pode editar este processo.': 'errors.editForbidden',
  'Você não pode excluir este processo.': 'errors.deleteForbidden',
  'Organização não encontrada.': 'errors.orgMissing',
  'Somente o gestor que criou a organização pode alterar a unidade de esforço.': 'errors.effortOnlyCreator',
  'Unidade inválida.': 'errors.invalidUnit',
  'Informe o cargo do convidado.': 'errors.inviteJobTitleRequired',
  'Informe a carga semanal (1 a 999).': 'errors.inviteWeeklyRequired',
  'Somente o gestor que criou a organização pode alterar o tema.': 'errors.themeOnlyCreator',
  'Cores inválidas.': 'errors.invalidColors',
  'Convite não encontrado.': 'errors.inviteMissing',
  'Este convite já foi usado ou expirou. Peça ao gestor que envie novamente.': 'auth.inviteUsed',
  'As senhas não coincidem.': 'errors.passwordsMismatch',
  'Senha atual incorreta.': 'errors.currentPasswordWrong',
  'Código inválido ou expirado.': 'errors.resetCodeInvalid',
  'Muitas tentativas com este código. Peça um novo.': 'errors.resetCodeUsedUp',
  'Informe um e-mail válido.': 'errors.invalidEmail',
  'Não existe uma conta com este e-mail.': 'errors.noAccountForEmail',
  'Este e-mail já faz parte da organização.': 'errors.emailInOrg',
  'Este e-mail já está cadastrado.': 'errors.emailTaken',
  'Este convite já foi utilizado. Envie um novo se a pessoa precisar entrar de novo.': 'errors.inviteAlreadyUsed',
  'Informe o nome completo.': 'errors.fullNameRequired',
  'Informe o nome da organização.': 'errors.orgNameRequired',
  'Dados inválidos.': 'errors.invalidData',
  'Gestor não encontrado.': 'errors.managerMissing',
  'Já existe uma avaliação em andamento. Aguarde as respostas ou a conclusão do ciclo.': 'errors.reviewOpen',
  'Configure ao menos um tópico antes de solicitar a avaliação.': 'errors.needTopic',
  'Não há colaboradores para avaliar a gestão.': 'errors.noReviewers',
  'Frequência inválida.': 'errors.invalidFrequency',
  'Tópico não encontrado.': 'errors.topicMissing',
  'O tópico padrão não pode ser alterado.': 'errors.defaultTopicLocked',
  'O tópico padrão não pode ser excluído.': 'errors.defaultTopicDelete',
  'Apenas colaboradores respondem a avaliação coletiva da gestão.': 'errors.employeesOnlyReview',
  'Avaliação não encontrada.': 'errors.reviewMissing',
  'Esta avaliação já foi encerrada.': 'errors.reviewClosed',
  'Você já enviou esta avaliação.': 'errors.reviewAlreadySent',
  'Responda todos os tópicos da avaliação.': 'errors.answerAllTopics',
  'Registro de impedimento não encontrado.': 'errors.claimMissing',
  'Comentário obrigatório para etapas com impacto negativo.': 'errors.negativeComment',
  'Não foi possível enviar o e-mail para este endereço. Confira o SMTP e tente novamente.': 'errors.mailFailed',
  'O servidor de e-mail recusou o login. Conta Hotmail/Outlook pessoal não aceita senha no SMTP. Use Gmail com senha de app em SMTP_USER e SMTP_PASS.':
    'errors.mailAuthFailed',
  'O Gmail recusou o login. Use uma senha de app (não a senha da conta) em SMTP_PASS, com verificação em duas etapas ligada.':
    'errors.mailGmailAuthFailed',
  'O envio de e-mail não está configurado. Defina SMTP_HOST, SMTP_USER e SMTP_PASS em backend/.env e reinicie a API.':
    'errors.mailUnconfigured',
  'Esta etapa já foi concluída.': 'errors.stepAlreadyDone',
  'Aguardando validação do gestor.': 'errors.waitingValidation',
  'Conclua as etapas anteriores antes de finalizar esta.': 'errors.completePrereqs',
  'Já existe uma ocorrência ativa com esta descrição. Use uma descrição diferente.': 'errors.duplicateInstance',
  'Informe como chamar o número (ex.: h, min, cliques, atendimentos).': 'errors.effortLabelRequired',
  'Falha ao carregar dados.': 'errors.load',
};

const KNOWN_ERROR_FORMAT_KEYS: Record<string, string> = {
  [`Processos ativos exigem prazo final (${DATE_FORMAT_LABEL}).`]: 'form.errActiveDeadline',
  [`Informe uma data válida no formato ${DATE_FORMAT_LABEL}.`]: 'form.errDate',
};

const INSTANCE_DESCRIPTION_ERROR =
  `A descrição da ocorrência deve ter pelo menos ${REACTIVE_INSTANCE_MIN_DESCRIPTION} caracteres.`;

const ERROR_STEP_TITLE = /^Etapa (\d+): informe o título\.$/;
const ERROR_STEP_HOW = /^Etapa (\d+): informe como realizar\.$/;
const ERROR_STEP_ESTIMATE =
  /^Etapa (\d+): informe uma estimativa válida \(maior que 0\) ou marque que não há estimativa\.$/;
const ERROR_OVERLOAD_MIN = /^A mensagem deve ter pelo menos (\d+) caracteres\.$/;
const ERROR_HEX = /^Informe a cor (.+) em hexadecimal, por exemplo #3F51B5\.$/;
const ERROR_MIN_PASSWORD = /^A senha deve ter no mínimo (\d+) caracteres\.$/;
const ERROR_MAX_CHARS = /^Use no máximo (\d+) caracteres\.$/;
const ERROR_TOPIC_MIN = /^O tópico precisa ter pelo menos (\d+) caracteres\.$/;
const ERROR_TOPIC_MAX = /^O tópico pode ter no máximo (\d+) caracteres\.$/;
const ERROR_MISSING_SCORE = /^Falta a nota do tópico "(.+)"\.$/;
const ERROR_SCORE_RANGE = /^A nota de "(.+)" deve ser um inteiro de (\d+) a (\d+)\.$/;
const ERROR_TOPIC_JUST = /^A justificativa de "(.+)" precisa ter pelo menos (\d+) caracteres\.$/;
const ERROR_PROJECTED =
  /^(.+) ficaria com (\d+(?:\.\d+)?)% de capacidade\. A atribuição só vale se a pessoa aceitar ou recusar, com uma mensagem\.$/;
const ERROR_RATE_LIMIT = /^Muitas tentativas\. Tente de novo em (\d+) min\.$/;
const ERROR_RESET_WAIT = /^Aguarde (\d+) segundos para pedir outro código\.$/;
const ERROR_DB_VERSION = /^Banco de dados na versão (\d+), mas a API espera (\d+)\. Atualize o back-end\.$/;

export function translateKnownError(t: Translate, message: string): string {
  const exactKey = KNOWN_ERROR_KEYS[message];
  if (exactKey) return t(exactKey);

  const formatKey = KNOWN_ERROR_FORMAT_KEYS[message];
  if (formatKey) return t(formatKey, { format: t('dates.formatLabel') });

  if (message === INSTANCE_DESCRIPTION_ERROR) {
    return t('form.errInstanceDescription', { count: REACTIVE_INSTANCE_MIN_DESCRIPTION });
  }

  const stepTitle = ERROR_STEP_TITLE.exec(message);
  if (stepTitle) return t('form.errStepTitle', { n: stepTitle[1] });
  const stepHow = ERROR_STEP_HOW.exec(message);
  if (stepHow) return t('form.errStepHow', { n: stepHow[1] });
  const stepEstimate = ERROR_STEP_ESTIMATE.exec(message);
  if (stepEstimate) return t('form.errStepEstimate', { n: stepEstimate[1] });

  const overload = ERROR_OVERLOAD_MIN.exec(message);
  if (overload) return t('errors.overloadMin', { count: Number(overload[1]) });

  const hex = ERROR_HEX.exec(message);
  if (hex) return t('errors.hexColor', { label: translateColorRole(t, hex[1]) });

  const minPassword = ERROR_MIN_PASSWORD.exec(message);
  if (minPassword) return t('errors.minPassword', { count: Number(minPassword[1]) });

  const maxChars = ERROR_MAX_CHARS.exec(message);
  if (maxChars) return t('errors.maxChars', { count: Number(maxChars[1]) });

  const topicMin = ERROR_TOPIC_MIN.exec(message);
  if (topicMin) return t('errors.topicMin', { count: Number(topicMin[1]) });
  const topicMax = ERROR_TOPIC_MAX.exec(message);
  if (topicMax) return t('errors.topicMax', { count: Number(topicMax[1]) });

  const missingScore = ERROR_MISSING_SCORE.exec(message);
  if (missingScore) return t('errors.missingTopicScore', { prompt: translateReviewPrompt(t, missingScore[1]) });
  const scoreRange = ERROR_SCORE_RANGE.exec(message);
  if (scoreRange) {
    return t('errors.topicScoreRange', {
      prompt: translateReviewPrompt(t, scoreRange[1]),
      min: scoreRange[2],
      max: scoreRange[3],
    });
  }
  const topicJust = ERROR_TOPIC_JUST.exec(message);
  if (topicJust) {
    return t('errors.topicJustification', {
      prompt: translateReviewPrompt(t, topicJust[1]),
      count: Number(topicJust[2]),
    });
  }

  const projected = ERROR_PROJECTED.exec(message);
  if (projected) return t('errors.overloadProjected', { name: projected[1], pct: projected[2] });

  const rateLimit = ERROR_RATE_LIMIT.exec(message);
  if (rateLimit) return t('errors.rateLimit', { count: Number(rateLimit[1]) });

  const resetWait = ERROR_RESET_WAIT.exec(message);
  if (resetWait) return t('errors.resetCodeWait', { count: Number(resetWait[1]) });

  const dbVersion = ERROR_DB_VERSION.exec(message);
  if (dbVersion) return t('errors.dbVersion', { version: dbVersion[1], expected: dbVersion[2] });

  return message;
}

const NOTIFICATION_TITLES: Record<string, string> = {
  'Acessos atualizados': 'notifications.inbox.accessUpdated',
  'Você foi designado': 'notifications.inbox.assigned',
  'Atribuição acima da capacidade': 'notifications.inbox.overload',
  'Atribuição atualizada': 'notifications.inbox.assignmentUpdated',
  'Processo reativo ativado': 'notifications.inbox.reactiveActivated',
  'Impedimento reportado': 'notifications.inbox.blockerReported',
  'Problema reportado em etapa anterior': 'notifications.inbox.previousStepIssue',
  'Etapa concluída': 'notifications.inbox.stepCompleted',
  'Processo concluído': 'notifications.inbox.processCompleted',
  'Processo excluído': 'notifications.inbox.processDeleted',
  'Processo cancelado': 'notifications.inbox.processCancelled',
  'Avaliação parcial pendente': 'notifications.inbox.partialReview',
  'Processo encerrado': 'notifications.inbox.processClosed',
  'Processo restaurado': 'notifications.inbox.processRestored',
  'Avaliação da gestão': 'notifications.inbox.managementReview',
  'Avaliação registrada': 'notifications.inbox.feedbackSaved',
  'Impedimento confirmado': 'notifications.inbox.blockerConfirmed',
  'Impedimento rejeitado': 'notifications.inbox.blockerRejected',
  'Processo atualizado': 'notifications.inbox.processUpdated',
  'Novo processo': 'notifications.inbox.newProcess',
  'Atribuição aceita': 'notifications.inbox.assignmentAccepted',
  'Atribuição recusada': 'notifications.inbox.assignmentDeclined',
  'Avaliação solicitada': 'notifications.inbox.reviewRequested',
  'Desconsideração aceita': 'notifications.inbox.disregardAccepted',
  'Edição simultânea detectada': 'notifications.inbox.simultaneousEdit',
  'Perfil de eficiência disponível': 'notifications.inbox.profileReady',
  'Novo comentário': 'notifications.inbox.newComment',
  'Etapa concluída em seu nome': 'notifications.inbox.proxyCompletion',
  'Conclusão em seu nome aceita': 'notifications.inbox.proxyAgreed',
  'Conclusão em seu nome recusada': 'notifications.inbox.proxyDisagreed',
  'Desvio de esforço': 'notifications.inbox.effortVariance',
};

function titleOrProcess(t: Translate, value: string): string {
  return value === 'um processo' ? t('errors.aProcess') : value;
}

const OVERLOAD_TITLE_RE = /^Sobrecarga crítica — (.+)$/;
const STEP_DONE_TITLE_RE = /^Etapa concluída — (.+)$/;
const REVIEW_BODY_RE = /^Como avalia a gestão de '(.+)'\? Sua resposta é anônima\.$/;

type NotificationBodyBuilder = (t: Translate, match: RegExpExecArray) => string;

const NOTIFICATION_BODY_PATTERNS: Array<[RegExp, NotificationBodyBuilder]> = [
  [/^O gestor alterou suas permissões de criação, edição ou exclusão de processos\.$/, (t) => t('notifications.inbox.accessBody')],
  [/^Você passou a ser responsável por etapa\(s\) em "(.+)"\.$/, (t, m) => t('notifications.inbox.assignedBody', { title: m[1] })],
  [
    /^Você foi indicado em "(.+)" acima da sua capacidade\. Aceite ou recuse em Tarefas, com uma mensagem\.$/,
    (t, m) => t('notifications.inbox.overloadBody', { title: m[1] }),
  ],
  [/^Sua responsabilidade em "(.+)" foi alterada\.$/, (t, m) => t('notifications.inbox.assignmentUpdatedBody', { title: m[1] })],
  [/^"(.+)" foi atualizado\.$/, (t, m) => t('notifications.inbox.processUpdatedBody', { title: m[1] })],
  [/^Você foi incluído no processo "(.+)"\.$/, (t, m) => t('notifications.inbox.includedBody', { title: m[1] })],
  [/^(.+) ativou "(.+)"\.$/, (t, m) => t('notifications.inbox.activatedBody', { name: m[1], title: m[2] })],
  [
    /^(.+) reportou problema na etapa anterior em "(.+)"\.$/,
    (t, m) => t('notifications.inbox.reportedBody', { name: m[1] === 'Colaborador' ? t('domain.role.employee') : m[1], title: m[2] }),
  ],
  [
    /^Um impedimento foi reportado relacionado à sua etapa em "(.+)"\.$/,
    (t, m) => t('notifications.inbox.relatedBlockerBody', { title: m[1] }),
  ],
  [/^(.+) concluiu "(.+)" em "(.+)"\.$/, (t, m) => t('notifications.inbox.completedStepBody', { name: m[1], step: m[2], title: m[3] })],
  [/^"(.+)" foi concluído e aguarda avaliação\.$/, (t, m) => t('notifications.inbox.awaitingReviewBody', { title: m[1] })],
  [/^"(.+)" foi excluído\.$/, (t, m) => t('notifications.inbox.deletedBody', { title: m[1] })],
  [
    /^"(.+)" foi cancelado\. As etapas feitas serão desconsideradas, salvo se você solicitar avaliação em até 7 dias\.$/,
    (t, m) => t('notifications.inbox.cancelledBody', { title: m[1] }),
  ],
  [/^"(.+)" foi encerrado\. Avalie apenas as etapas já iniciadas\.$/, (t, m) => t('notifications.inbox.closedEvaluateBody', { title: m[1] })],
  [
    /^"(.+)" foi encerrado\. O gestor avaliará as etapas já iniciadas\.$/,
    (t, m) => t('notifications.inbox.closedManagerBody', { title: m[1] }),
  ],
  [/^"(.+)" voltou a ficar ativo\.$/, (t, m) => t('notifications.inbox.restoredBody', { title: m[1] })],
  [/^Sua atuação em "(.+)" foi avaliada\.$/, (t, m) => t('notifications.inbox.feedbackBody', { title: m[1] })],
  [
    /^O gestor confirmou o impedimento em "(.+)"\.$/,
    (t, m) => t('notifications.inbox.blockerConfirmedBody', { title: titleOrProcess(t, m[1]) }),
  ],
  [
    /^O gestor rejeitou o impedimento reportado em "(.+)"\.$/,
    (t, m) => t('notifications.inbox.blockerRejectedBody', { title: titleOrProcess(t, m[1]) }),
  ],
  [
    /^(.+) aceitou a etapa "(.+)" em "(.+)": (.+)$/,
    (t, m) => t('notifications.inbox.acceptedBody', { name: m[1], step: m[2], title: m[3], message: m[4] }),
  ],
  [
    /^(.+) recusou a etapa "(.+)" em "(.+)": (.+)$/,
    (t, m) => t('notifications.inbox.declinedBody', { name: m[1], step: m[2], title: m[3], message: m[4] }),
  ],
  [/^(.+) pediu avaliação das etapas feitas em "(.+)"\.$/, (t, m) => t('notifications.inbox.requestedEvalBody', { name: m[1], title: m[2] })],
  [
    /^(.+) concordou em desconsiderar as etapas de "(.+)"\.$/,
    (t, m) => t('notifications.inbox.agreedDisregardBody', { name: m[1], title: m[2] }),
  ],
  [
    /^(.+) editando '(.+)' agora\. Última edição: (.+) atrás\.$/,
    (t, m) => t('notifications.inbox.editingNowBody', { name: m[1], title: m[2], ago: m[3] }),
  ],
  [
    /^Capacidade efetiva acima de 95% \(considerando urgência\)\. Novas atribuições exigem aceite do colaborador, com mensagem\.$/,
    (t) => t('notifications.inbox.overloadCapacityBody'),
  ],
  [
    /^Concluiu '(.+)' em (.+) \(estimado: (.+)\)\. Eficiência: (.+)%\.$/,
    (t, m) => t('notifications.inbox.completedStatsBody', { title: m[1], actual: m[2], estimate: m[3], score: m[4] }),
  ],
  [/^Você completou 10\+ tarefas\. Perfil disponível para exportação\.$/, (t) => t('notifications.inbox.profileReadyBody')],
  [/^(.+) comentou em "(.+)" de "(.+)"\.$/, (t, m) => t('notifications.inbox.commentBody', { name: m[1], step: m[2], title: m[3] })],
  [
    /^(.+) concluiu "(.+)" em "(.+)" em seu nome\. Concordar ou discordar\.$/,
    (t, m) => t('notifications.inbox.proxyBody', { name: m[1], step: m[2], title: m[3] }),
  ],
  [
    /^(.+) concordou com a conclusão em seu nome em "(.+)"\.$/,
    (t, m) => t('notifications.inbox.proxyAgreedBody', { name: m[1], title: m[2] }),
  ],
  [
    /^(.+) discordou da conclusão em seu nome em "(.+)"\. Essa etapa não terá impacto na avaliação\.$/,
    (t, m) => t('notifications.inbox.proxyDisagreedBody', { name: m[1], title: m[2] }),
  ],
  [
    /^(.+) informou (.+) em "(.+)" de "(.+)" \(esperado: (.+), (\d+)% (acima|abaixo)\)\.$/,
    (t, m) =>
      t('notifications.inbox.effortVarianceBody', {
        name: m[1],
        actual: m[2],
        step: m[3],
        title: m[4],
        expected: m[5],
        percent: m[6],
        direction: m[7] === 'acima' ? t('notifications.inbox.effortAbove') : t('notifications.inbox.effortBelow'),
      }),
  ],
];

export function translateNotificationTitle(t: Translate, title: string): string {
  const key = NOTIFICATION_TITLES[title];
  if (key) return t(key);
  const overload = OVERLOAD_TITLE_RE.exec(title);
  if (overload) return t('notifications.inbox.overloadCritical', { name: overload[1] });
  const stepDone = STEP_DONE_TITLE_RE.exec(title);
  if (stepDone) return t('notifications.inbox.stepCompletedBy', { name: stepDone[1] });
  return title;
}

export function translateNotificationBody(t: Translate, body: string): string {
  const review = REVIEW_BODY_RE.exec(body);
  if (review) {
    return t('tasks.reviewHint', { prompt: t('tasks.reviewFallback', { name: review[1] }) });
  }

  for (const [regex, build] of NOTIFICATION_BODY_PATTERNS) {
    const match = regex.exec(body);
    if (match) return build(t, match);
  }
  return body;
}

export function translateNotification(
  t: Translate,
  notification: { title: string; body: string },
): { title: string; body: string } {
  return {
    title: translateNotificationTitle(t, notification.title),
    body: translateNotificationBody(t, notification.body),
  };
}
