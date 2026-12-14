import type { Prisma } from '@prisma/client';
import { projectReadWhere } from './projectAccess.js';
type AccessDatabase = Pick<Prisma.TransactionClient, 'task' | 'taskSubmission'>;
export async function attachmentAccess(db: AccessDatabase, projectId: number, taskId: number, userId: number, submissionId?: number) {
  const task = await db.task.findFirst({ where: { id: taskId, project: projectReadWhere(projectId, userId) }, select: { assigneeId: true, status: true, project: { select: { ownerId: true } } } });
  if (!task) return null;
  if (submissionId === undefined) return { canWrite: task.project.ownerId === userId };
  const submission = await db.taskSubmission.findFirst({ where: { id: submissionId, taskId }, select: { authorId: true, status: true, invalidatedAt: true } });
  if (!submission || (submission.status === 'DRAFT' && submission.authorId !== userId)) return null;
  return { canWrite: submission.authorId === userId && task.assigneeId === userId && submission.status === 'DRAFT' && !submission.invalidatedAt && !['IN_REVIEW', 'DONE'].includes(task.status) };
}
