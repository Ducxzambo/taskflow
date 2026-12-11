import type { Prisma } from '@prisma/client';
import { activityDetails, type ActivityDetails, activityTypes } from '../validators/activityValidator.js';

type TaskState = { title?: string; description?: string | null; status: string; priority: string; deadline: Date | null; assigneeId: number | null };
export function previewText(text: string) {
  const characters = Array.from(text);
  return { excerpt: characters.slice(0, 200).join(''), length: characters.length, truncated: characters.length > 200 };
}

export async function recordTaskEvent(tx: Prisma.TransactionClient, taskId: number, actorId: number, eventType: typeof activityTypes[number], details: ActivityDetails) {
  const actor = await tx.user.findUniqueOrThrow({ where: { id: actorId }, select: { id: true, fullName: true } });
  const safe = activityDetails.parse(details);
  await tx.taskActivity.create({ data: { taskId, actorId, field: 'event', eventType, actorSnapshot: actor, details: safe, createdAt: new Date() } });
}

export async function recordTaskChanges(transaction: Prisma.TransactionClient, taskId: number, actorId: number, before: TaskState, after: TaskState,
  extra: { eventType?: typeof activityTypes[number]; details?: Partial<ActivityDetails> } = {}) {
  const person = async (id: number | null) => id === null ? null : await transaction.user.findUnique({ where: { id }, select: { id: true, fullName: true } }) ?? { id, fullName: `User #${id}` };
  const changes: ActivityDetails['changes'] = [];
  for (const field of ['title', 'description', 'status', 'priority', 'deadline', 'assigneeId'] as const) {
    if (before[field] === after[field] || (field === 'deadline' && before.deadline?.getTime() === after.deadline?.getTime())) continue;
    if ((field === 'title' || field === 'description') && (before[field] === undefined || after[field] === undefined)) continue;
    const convert = async (state: TaskState) => field === 'deadline' ? state.deadline?.toISOString() ?? null
      : field === 'assigneeId' ? person(state.assigneeId)
      : field === 'description' ? state.description === null ? null : previewText(state.description!) : state[field] as string;
    changes.push({ field: field === 'assigneeId' ? 'assignee' : field, before: await convert(before), after: await convert(after) });
  }
  if (changes.length || extra.eventType) await recordTaskEvent(transaction, taskId, actorId, extra.eventType ?? 'TASK_UPDATED', { ...extra.details, changes });
  await notifyAssignment(transaction, taskId, actorId, before.assigneeId, after.assigneeId);
}

export async function recordTaskCreated(tx: Prisma.TransactionClient, taskId: number, actorId: number, task: TaskState) {
  const assignee = task.assigneeId === null ? null : await tx.user.findUnique({ where: { id: task.assigneeId }, select: { id: true, fullName: true } });
  await recordTaskEvent(tx, taskId, actorId, 'TASK_CREATED', { changes: [
    { field: 'title', before: null, after: task.title! },
    { field: 'description', before: null, after: task.description ? previewText(task.description) : null },
    { field: 'status', before: null, after: task.status },
    { field: 'priority', before: null, after: task.priority },
    { field: 'deadline', before: null, after: task.deadline?.toISOString() ?? null },
    { field: 'assignee', before: null, after: assignee },
  ].filter(change => change.after !== null) });
}

export async function notifyAssignment(transaction: Prisma.TransactionClient, taskId: number, actorId: number, previous: number | null, recipientId: number | null) {
  if (recipientId !== null && previous !== recipientId) {
    await transaction.notification.create({ data: { taskId, actorId, recipientId } });
  }
}
