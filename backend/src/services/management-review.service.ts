import {
  ManagementReviewAnswer,
  ManagementReviewCycle,
  ManagementReviewFrequency,
  ManagementReviewManagerView,
  ManagementReviewPending,
  ManagementReviewResponse,
  ManagementReviewSettings,
  ManagementReviewTeamEfficiency,
  ManagementReviewTopic,
  ManagementReviewTopicSnapshot,
  buildAnonymousTopicResults,
  defaultManagementReviewPrompt,
  isManagementReviewFrequency,
  scoresToManagementEfficiency,
  shouldOpenScheduledCycle,
  validateManagementReviewAnswers,
  validateManagementReviewPrompt,
} from '@ascendra/shared';
import * as db from '../db';
import { badRequest, forbidden, notFound } from '../errors';

function domainOrBadRequest<T>(run: () => T): T {
  try {
    return run();
  } catch (error) {
    throw badRequest(error instanceof Error ? error.message : 'Dados inválidos.');
  }
}
import { decryptText, encryptText } from '../security/feedback-crypto';
import { AuthActor } from '../security/tokens';
import { notifyRecipients } from './notifications.service';

function nowIso(): string {
  return new Date().toISOString();
}

function employeesOf(organizationId: string) {
  return db.listEmployees(organizationId);
}

function managersOf(organizationId: string) {
  return db.listUsersByOrganization(organizationId).filter((user) => user.role === 'manager');
}

function findManagerOrThrow(managerId: string, organizationId: string) {
  const user = db.findUserById(managerId);
  if (!user || user.organizationId !== organizationId || user.role !== 'manager') {
    throw notFound('Gestor não encontrado.');
  }
  return user;
}

function sealAnswers(answers: ManagementReviewAnswer[]): ManagementReviewAnswer[] {
  return answers.map((answer) => ({
    ...answer,
    justification: encryptText(answer.justification) ?? answer.justification,
  }));
}

function unsealAnswers(answers: ManagementReviewAnswer[]): ManagementReviewAnswer[] {
  return answers.map((answer) => ({
    ...answer,
    justification: decryptText(answer.justification) ?? '',
  }));
}

function ensureDefaults(managerId: string, organizationId: string): void {
  const manager = findManagerOrThrow(managerId, organizationId);
  const topics = db.listManagementReviewTopics(managerId);
  if (!topics.some((topic) => topic.isDefault)) {
    const createdAt = nowIso();
    db.insertManagementReviewTopic({
      id: `mrtopic-default-${managerId}`,
      managerId,
      organizationId,
      prompt: defaultManagementReviewPrompt(manager.name),
      isDefault: true,
      sortOrder: 0,
      createdAt,
      updatedAt: createdAt,
    });
  }

  if (!db.findManagementReviewSettings(managerId)) {
    db.upsertManagementReviewSettings({
      managerId,
      organizationId,
      frequency: 'manual',
      updatedAt: nowIso(),
    });
  }
}

function currentTopics(managerId: string, organizationId: string): ManagementReviewTopic[] {
  ensureDefaults(managerId, organizationId);
  const manager = findManagerOrThrow(managerId, organizationId);
  return db.listManagementReviewTopics(managerId).map((topic) =>
    topic.isDefault
      ? { ...topic, prompt: defaultManagementReviewPrompt(manager.name) }
      : topic,
  );
}

function snapshotTopics(managerId: string, organizationId: string): ManagementReviewTopicSnapshot[] {
  return currentTopics(managerId, organizationId).map((topic) => ({
    id: topic.id,
    prompt: topic.prompt,
    isDefault: topic.isDefault,
  }));
}

function closeCycle(cycle: ManagementReviewCycle): ManagementReviewCycle {
  if (cycle.status === 'closed') return cycle;
  return db.replaceManagementReviewCycle({
    ...cycle,
    status: 'closed',
    closedAt: nowIso(),
  });
}

function maybeCloseIfComplete(cycle: ManagementReviewCycle): ManagementReviewCycle {
  if (cycle.status !== 'open') return cycle;
  const expected = employeesOf(cycle.organizationId).length;
  const received = db.listManagementReviewResponses(cycle.id).length;
  if (expected > 0 && received >= expected) {
    return closeCycle(cycle);
  }
  return cycle;
}

function openCycle(
  managerId: string,
  organizationId: string,
  trigger: ManagementReviewCycle['trigger'],
  actorId?: string,
): ManagementReviewCycle {
  const existing = db.listManagementReviewCycles(managerId).find((cycle) => cycle.status === 'open');
  if (existing && trigger === 'manual') {
    throw badRequest('Já existe uma avaliação em andamento. Aguarde as respostas ou a conclusão do ciclo.');
  }
  if (existing) return existing;

  const snapshots = snapshotTopics(managerId, organizationId);
  if (snapshots.length === 0) {
    throw badRequest('Configure ao menos um tópico antes de solicitar a avaliação.');
  }

  const employees = employeesOf(organizationId);
  if (employees.length === 0) {
    throw badRequest('Não há colaboradores para avaliar a gestão.');
  }

  const manager = findManagerOrThrow(managerId, organizationId);
  const cycle = db.insertManagementReviewCycle({
    id: `mrcycle-${Date.now().toString(36)}-${managerId.slice(-4)}`,
    managerId,
    organizationId,
    status: 'open',
    trigger,
    openedAt: nowIso(),
    topicSnapshots: snapshots,
  });

  notifyRecipients(
    employees.map((user) => user.id),
    {
      type: 'management_review',
      title: 'Avaliação da gestão',
      body: `${defaultManagementReviewPrompt(manager.name)} Sua resposta é anônima.`,
      metadata: { cycleId: cycle.id, managerId },
      actorId,
    },
  );

  return cycle;
}

function ensureScheduledForManager(managerId: string, organizationId: string): void {
  ensureDefaults(managerId, organizationId);
  const settings = db.findManagementReviewSettings(managerId);
  if (!settings || settings.frequency === 'manual') return;
  const cycles = db.listManagementReviewCycles(managerId);
  if (cycles.some((cycle) => cycle.status === 'open')) return;
  const lastOpenedAt = cycles[0]?.openedAt ?? settings.updatedAt;
  if (shouldOpenScheduledCycle(lastOpenedAt, settings.frequency)) {
    openCycle(managerId, organizationId, 'scheduled');
  }
}

export function ensureScheduledManagementReviews(organizationId: string): void {
  managersOf(organizationId).forEach((manager) => {
    try {
      ensureScheduledForManager(manager.id, organizationId);
    } catch {
      // Um gestor com tópicos inválidos não deve impedir os demais.
    }
  });
}

function responsesForCycle(cycleId: string): ManagementReviewResponse[] {
  return db.listManagementReviewResponses(cycleId).map((response) => ({
    ...response,
    answers: unsealAnswers(response.answers),
  }));
}

function anonymousTopics(cycle: ManagementReviewCycle) {
  const answers = responsesForCycle(cycle.id).flatMap((response) => response.answers);
  return buildAnonymousTopicResults(cycle.topicSnapshots, answers);
}

function managementEfficiency(managerId: string): { efficiency: number; responseCount: number } {
  const responses = db.listManagementReviewResponsesForManager(managerId).map((response) => ({
    ...response,
    answers: unsealAnswers(response.answers),
  }));
  const scores = responses.flatMap((response) => response.answers.map((answer) => answer.score));
  return {
    efficiency: scoresToManagementEfficiency(scores),
    responseCount: responses.length,
  };
}

export function getManagerDashboard(actor: AuthActor): ManagementReviewManagerView {
  ensureScheduledForManager(actor.userId, actor.organizationId);
  const topics = currentTopics(actor.userId, actor.organizationId);
  const settings = db.findManagementReviewSettings(actor.userId)!;
  const cycles = db.listManagementReviewCycles(actor.userId).map((cycle) => maybeCloseIfComplete(cycle));
  const open = cycles.find((cycle) => cycle.status === 'open') ?? null;
  const closed = cycles.filter((cycle) => cycle.status === 'closed');
  const stats = managementEfficiency(actor.userId);

  return {
    settings,
    topics,
    efficiency: stats.efficiency,
    responseCount: stats.responseCount,
    openCycle: open
      ? {
          id: open.id,
          openedAt: open.openedAt,
          trigger: open.trigger,
          expectedCount: employeesOf(actor.organizationId).length,
          responseCount: db.listManagementReviewResponses(open.id).length,
          topics: anonymousTopics(open),
        }
      : null,
    history: closed.map((cycle) => {
      const responses = responsesForCycle(cycle.id);
      const scores = responses.flatMap((response) => response.answers.map((answer) => answer.score));
      return {
        cycleId: cycle.id,
        openedAt: cycle.openedAt,
        closedAt: cycle.closedAt ?? cycle.openedAt,
        responseCount: responses.length,
        averageScore: scoresToManagementEfficiency(scores) / 10,
        topics: anonymousTopics(cycle),
      };
    }),
  };
}

export function listPendingForEmployee(actor: AuthActor): ManagementReviewPending[] {
  if (actor.role !== 'employee') return [];
  ensureScheduledManagementReviews(actor.organizationId);
  const openCycles = db
    .listManagementReviewCyclesByOrganization(actor.organizationId)
    .filter((cycle) => cycle.status === 'open');

  return openCycles.flatMap((cycle) => {
    if (db.findManagementReviewResponse(cycle.id, actor.userId)) return [];
    const manager = db.findUserById(cycle.managerId);
    if (!manager) return [];
    return [
      {
        cycleId: cycle.id,
        managerId: cycle.managerId,
        managerName: manager.name,
        openedAt: cycle.openedAt,
        topics: cycle.topicSnapshots.map((topic) => ({
          id: topic.id,
          prompt: topic.isDefault ? defaultManagementReviewPrompt(manager.name) : topic.prompt,
        })),
      },
    ];
  });
}

export function listTeamEfficiency(organizationId: string): ManagementReviewTeamEfficiency[] {
  ensureScheduledManagementReviews(organizationId);
  return managersOf(organizationId).map((manager) => {
    const stats = managementEfficiency(manager.id);
    return {
      managerId: manager.id,
      efficiency: stats.efficiency,
      responseCount: stats.responseCount,
    };
  });
}

export function updateSettings(actor: AuthActor, frequency: unknown): ManagementReviewSettings {
  if (!isManagementReviewFrequency(frequency)) {
    throw badRequest('Frequência inválida.');
  }
  ensureDefaults(actor.userId, actor.organizationId);
  return db.upsertManagementReviewSettings({
    managerId: actor.userId,
    organizationId: actor.organizationId,
    frequency,
    updatedAt: nowIso(),
  });
}

export function addTopic(actor: AuthActor, prompt: unknown): ManagementReviewTopic {
  const text = domainOrBadRequest(() =>
    validateManagementReviewPrompt(typeof prompt === 'string' ? prompt : ''),
  );
  const topics = currentTopics(actor.userId, actor.organizationId);
  const createdAt = nowIso();
  return db.insertManagementReviewTopic({
    id: `mrtopic-${Date.now().toString(36)}`,
    managerId: actor.userId,
    organizationId: actor.organizationId,
    prompt: text,
    isDefault: false,
    sortOrder: topics.length,
    createdAt,
    updatedAt: createdAt,
  });
}

export function updateTopic(actor: AuthActor, topicId: string, prompt: unknown): ManagementReviewTopic {
  const topics = currentTopics(actor.userId, actor.organizationId);
  const topic = topics.find((item) => item.id === topicId);
  if (!topic) throw notFound('Tópico não encontrado.');
  if (topic.isDefault) {
    throw badRequest('O tópico padrão não pode ser alterado.');
  }
  const text = domainOrBadRequest(() =>
    validateManagementReviewPrompt(typeof prompt === 'string' ? prompt : ''),
  );
  return db.replaceManagementReviewTopic({
    ...topic,
    prompt: text,
    updatedAt: nowIso(),
  });
}

export function removeTopic(actor: AuthActor, topicId: string): void {
  const topics = currentTopics(actor.userId, actor.organizationId);
  const topic = topics.find((item) => item.id === topicId);
  if (!topic) throw notFound('Tópico não encontrado.');
  if (topic.isDefault) {
    throw badRequest('O tópico padrão não pode ser excluído.');
  }
  db.removeManagementReviewTopic(topicId);
}

export function requestReview(actor: AuthActor): ManagementReviewManagerView {
  openCycle(actor.userId, actor.organizationId, 'manual', actor.userId);
  return getManagerDashboard(actor);
}

export function submitResponse(
  actor: AuthActor,
  cycleId: string,
  answers: ManagementReviewAnswer[],
): { submitted: true } {
  if (actor.role !== 'employee') {
    throw forbidden('Apenas colaboradores respondem a avaliação coletiva da gestão.');
  }

  const cycle = db.findManagementReviewCycle(cycleId);
  if (!cycle || cycle.organizationId !== actor.organizationId) {
    throw notFound('Avaliação não encontrada.');
  }
  if (cycle.status !== 'open') {
    throw badRequest('Esta avaliação já foi encerrada.');
  }
  if (db.findManagementReviewResponse(cycleId, actor.userId)) {
    throw badRequest('Você já enviou esta avaliação.');
  }

  const validated = domainOrBadRequest(() =>
    validateManagementReviewAnswers(cycle.topicSnapshots, answers),
  );
  db.insertManagementReviewResponse({
    id: `mrresp-${Date.now().toString(36)}-${actor.userId.slice(-4)}`,
    cycleId,
    organizationId: actor.organizationId,
    respondentId: actor.userId,
    answers: sealAnswers(validated),
    submittedAt: nowIso(),
  });
  maybeCloseIfComplete(cycle);
  return { submitted: true };
}
