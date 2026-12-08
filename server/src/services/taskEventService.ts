import type { Prisma } from '@prisma/client';

type TaskState = { status: string; priority: string; deadline: Date | null; assigneeId: number | null };

export async function recordTaskChanges(transaction: Prisma.TransactionClient, taskId: number, actorId: number, before: TaskState, after: TaskState) {
  const changes = [
    { field: 'status', oldValue: before.status, newValue: after.status },
    { field: 'priority', oldValue: before.priority, newValue: after.priority },
    { field: 'deadline', oldValue: before.deadline?.toISOString() ?? null, newValue: after.deadline?.toISOString() ?? null },
    { field: 'assignee', oldValue: before.assigneeId?.toString() ?? null, newValue: after.assigneeId?.toString() ?? null },
  ].filter(change => change.oldValue !== change.newValue);
  if (changes.length) {
    await transaction.taskActivity.createMany({ data: changes.map(change => ({ ...change, taskId, actorId })) });
  }
  await notifyAssignment(transaction, taskId, actorId, before.assigneeId, after.assigneeId);
}

export async function notifyAssignment(transaction: Prisma.TransactionClient, taskId: number, actorId: number, previous: number | null, recipientId: number | null) {
  if (recipientId !== null && previous !== recipientId) {
    await transaction.notification.create({ data: { taskId, actorId, recipientId } });
  }
}
