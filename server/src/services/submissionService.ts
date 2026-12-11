import type { Prisma } from '@prisma/client';
import { prisma } from '../config/database.js';
import { projectReadWhere } from './projectAccess.js';
import { taskTransaction } from './taskService.js';
import { recordTaskChanges, previewText } from './taskEventService.js';
import type { FeedQuery } from '../validators/collaborationValidator.js';

const submissionFields = {
  id: true, version: true, body: true, status: true, authorId: true,
  author: { select: { fullName: true } }, reviewer: { select: { fullName: true } },
  createdAt: true, updatedAt: true, submittedAt: true, reviewedAt: true, reviewNote: true,
  invalidatedAt: true,
} satisfies Prisma.TaskSubmissionSelect;

export async function listSubmissions(projectId: number, taskId: number, userId: number, query: FeedQuery) {
  const task = await prisma.task.findFirst({
    where: { id: taskId, project: projectReadWhere(projectId, userId) },
    select: { status: true, assigneeId: true, project: { select: { ownerId: true } }, submissions: {
      where: { id: query.cursor ? { lt: query.cursor } : undefined, OR: [{ status: { not: 'DRAFT' } }, { authorId: userId }] },
      orderBy: { id: 'desc' }, take: query.limit + 1, select: submissionFields,
    }, _count: { select: { submissions: { where: { status: 'DRAFT', authorId: userId, invalidatedAt: null } } } } },
  });
  if (!task) return null;
  const items = task.submissions.slice(0, query.limit);
  return {
    items: items.map(item => ({ ...item, canEdit: item.authorId === userId && task.assigneeId === userId && item.status === 'DRAFT' && !item.invalidatedAt && !['IN_REVIEW', 'DONE'].includes(task.status) })), nextCursor: task.submissions.length > query.limit ? items[items.length - 1].id : null,
    canCreateDraft: task.assigneeId === userId && !['IN_REVIEW', 'DONE'].includes(task.status) && task._count.submissions === 0,
    canReview: task.project.ownerId === userId,
  };
}

type Command = { action: 'create' | 'edit'; body: string } | { action: 'submit' } | { action: 'review'; decision: 'ACCEPTED' | 'CHANGES_REQUESTED'; note: string };
export async function changeSubmission(projectId: number, taskId: number, userId: number, command: Command, submissionId?: number) {
  return taskTransaction(async tx => {
    await tx.$executeRaw`LOCK TABLE "tasks", "project_members" IN SHARE ROW EXCLUSIVE MODE`;
    await tx.$queryRaw`SELECT id FROM projects WHERE id = ${projectId} FOR UPDATE`;
    const task = await tx.task.findFirst({
      where: { id: taskId, project: projectReadWhere(projectId, userId) },
      select: { status: true, priority: true, deadline: true, assigneeId: true, project: { select: { ownerId: true } } },
    });
    if (!task) return { kind: 'missing' } as const;
    const reviewer = task.project.ownerId === userId;
    const worker = task.assigneeId === userId;
    if (command.action === 'create') {
      if (!worker) return { kind: 'forbidden' } as const;
      if (['DONE', 'IN_REVIEW'].includes(task.status) || await tx.taskSubmission.count({ where: { taskId, authorId: userId, status: 'DRAFT', invalidatedAt: null } })) return { kind: 'conflict' } as const;
      const maximum = await tx.taskSubmission.aggregate({ where: { taskId }, _max: { version: true } });
      const submission = await tx.taskSubmission.create({ data: { taskId, authorId: userId, body: command.body, version: (maximum._max.version ?? 0) + 1 }, select: submissionFields });
      return { kind: 'created', submission } as const;
    }
    const submission = await tx.taskSubmission.findFirst({ where: { id: submissionId, taskId }, select: { ...submissionFields, _count: { select: { attachments: true } } } });
    if (!submission || (submission.status === 'DRAFT' && submission.authorId !== userId)) return { kind: 'missing' } as const;
    if (command.action === 'review') {
      if (!reviewer) return { kind: 'forbidden' } as const;
      if (submission.status !== 'SUBMITTED' || task.status !== 'IN_REVIEW' || submission.authorId !== task.assigneeId) return { kind: 'conflict' } as const;
      const result = await tx.taskSubmission.update({ where: { id: submission.id }, data: { status: command.decision, reviewNote: command.note || null, reviewerId: userId, reviewedAt: new Date() }, select: submissionFields });
      const status = command.decision === 'ACCEPTED' ? 'DONE' : 'IN_PROGRESS';
      await tx.task.update({ where: { id: taskId }, data: { status } });
      await recordTaskChanges(tx, taskId, userId, task, { ...task, status }, {
        eventType: command.decision === 'ACCEPTED' ? 'SUBMISSION_ACCEPTED' : 'SUBMISSION_CHANGES_REQUESTED',
        details: { submission: { id: submission.id, version: submission.version, ...(command.note ? { note: previewText(command.note) } : {}) } },
      });
      return { kind: 'updated', submission: result } as const;
    }
    if (!worker || submission.authorId !== userId) return { kind: 'forbidden' } as const;
    if (submission.status !== 'DRAFT' || submission.invalidatedAt || ['IN_REVIEW', 'DONE'].includes(task.status)) return { kind: 'conflict' } as const;
    if (command.action === 'edit') {
      const result = await tx.taskSubmission.update({ where: { id: submission.id }, data: { body: command.body }, select: submissionFields });
      return { kind: 'updated', submission: result } as const;
    }
    if (!submission.body.trim() && submission._count.attachments === 0) return { kind: 'empty' } as const;
    const result = await tx.taskSubmission.update({ where: { id: submission.id }, data: { status: 'SUBMITTED', submittedAt: new Date() }, select: submissionFields });
    await tx.task.update({ where: { id: taskId }, data: { status: 'IN_REVIEW' } });
    const files = await tx.taskAttachment.findMany({ where: { taskId, submissionId: submission.id }, select: { id: true, filename: true, contentType: true, size: true }, orderBy: { id: 'asc' } });
    await recordTaskChanges(tx, taskId, userId, task, { ...task, status: 'IN_REVIEW' }, {
      eventType: 'SUBMISSION_SUBMITTED', details: { submission: { id: submission.id, version: submission.version, ...(submission.body ? { body: previewText(submission.body) } : {}), files } },
    });
    return { kind: 'updated', submission: result } as const;
  });
}
