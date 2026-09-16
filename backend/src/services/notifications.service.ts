import { AppNotification, NotificationType, Step, getStepAssigneeIds } from '@ascendra/shared';
import { randomUUID } from 'crypto';
import * as db from '../db';

export function assigneesOfSteps(steps: Step[]): string[] {
  const ids = new Set<string>();
  steps.forEach((step) => getStepAssigneeIds(step).forEach((id) => ids.add(id)));
  return [...ids];
}

export function notifyRecipients(
  recipientIds: string[],
  input: {
    type: NotificationType;
    title: string;
    body: string;
    metadata?: Record<string, string>;
    actorId?: string;
  },
): void {
  const seen = new Set<string>();
  recipientIds.forEach((recipientId) => {
    if (!recipientId || seen.has(recipientId) || recipientId === input.actorId) return;
    if (!db.findUserById(recipientId)) return;
    seen.add(recipientId);
    const notification: AppNotification = {
      id: `notif-${randomUUID()}`,
      recipientId,
      type: input.type,
      title: input.title,
      body: input.body,
      read: false,
      createdAt: new Date().toISOString(),
      metadata: input.metadata,
    };
    db.pushNotification(notification);
  });
}

export function userDisplayName(userId: string): string {
  return db.findUserById(userId)?.name ?? 'Colaborador';
}

export function listNotificationsForUser(userId: string): AppNotification[] {
  if (!userId) return [];
  return db.listNotifications(userId);
}

export function markAllNotificationsReadForUser(userId: string): AppNotification[] {
  return db.markAllNotificationsRead(userId);
}

export function dismissNotificationForUser(id: string, userId: string): AppNotification[] {
  return db.dismissNotification(id, userId);
}

export function clearNotificationsForUser(userId: string): AppNotification[] {
  if (!userId) return [];
  return db.clearNotificationsForUser(userId);
}
