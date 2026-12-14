import type { Prisma } from '@prisma/client';
import { prisma } from '../config/database.js';
import { projectReadWhere } from './projectAccess.js';
import { taskTransaction } from './taskService.js';
import type { FeedQuery, NotificationQuery } from '../validators/collaborationValidator.js';
import { recordTaskEvent, previewText } from './taskEventService.js';

const commentFields = {
  id: true, body: true, createdAt: true, editedAt: true, authorId: true,
  author: { select: { fullName: true } },
} satisfies Prisma.TaskCommentSelect;

function page<Item extends { id: number }>(rows: Item[], limit: number) {
  const items = rows.slice(0, limit);
  return { items, nextCursor: rows.length > limit ? items[items.length - 1].id : null };
}

export async function readTaskFeed(projectId: number, taskId: number, userId: number, query: FeedQuery) {
  const pagination = { where: { id: query.cursor ? { lt: query.cursor } : undefined }, orderBy: { id: 'desc' as const }, take: query.limit + 1 };
  const task = await prisma.task.findFirst({
    where: { id: taskId, project: projectReadWhere(projectId, userId) },
    select: { comments: { ...pagination, select: commentFields } },
  });
  return task ? page(task.comments, query.limit) : null;
}

export async function writeComment(projectId: number, taskId: number, userId: number, body: string | null, commentId?: number) {
  return taskTransaction(async transaction => {
    await transaction.$executeRaw`LOCK TABLE "tasks", "project_members" IN SHARE ROW EXCLUSIVE MODE`;
    await transaction.$queryRaw`SELECT "id" FROM "projects" WHERE "id" = ${projectId} FOR UPDATE`;
    const task = await transaction.task.findFirst({
      where: { id: taskId, project: projectReadWhere(projectId, userId) }, select: { id: true },
    });
    if (!task) return { kind: 'missing' } as const;
    if (commentId === undefined && body !== null) {
      const comment = await transaction.taskComment.create({ data: { taskId, authorId: userId, body }, select: commentFields });
      await recordTaskEvent(transaction, taskId, userId, 'COMMENT_CREATED', { commentId: comment.id, changes: [{ field: 'comment', before: null, after: previewText(body) }] });
      return { kind: 'created', comment } as const;
    }
    const comment = await transaction.taskComment.findFirst({ where: { id: commentId, taskId }, select: commentFields });
    if (!comment) return { kind: 'missing' } as const;
    if (comment.authorId !== userId) return { kind: 'forbidden' } as const;
    if (body === null) {
      await transaction.taskComment.delete({ where: { id: comment.id } });
      await recordTaskEvent(transaction, taskId, userId, 'COMMENT_DELETED', { commentId: comment.id, changes: [{ field: 'comment', before: previewText(comment.body), after: null }] });
      return { kind: 'deleted' } as const;
    }
    const updated = await transaction.taskComment.update({
      where: { id: comment.id }, data: { body, editedAt: comment.body === body ? comment.editedAt : new Date() }, select: commentFields,
    });
    if (body !== comment.body) await recordTaskEvent(transaction, taskId, userId, 'COMMENT_UPDATED', { commentId: comment.id, changes: [{ field: 'comment', before: previewText(comment.body), after: previewText(body) }] });
    return { kind: 'updated', comment: updated } as const;
  });
}

function notificationScope(userId: number): Prisma.NotificationWhereInput {
  return {
    recipientId: userId,
    task: { project: { OR: [{ ownerId: userId }, { members: { some: { userId } } }] } },
  };
}

export async function listNotifications(userId: number, query: NotificationQuery) {
  return prisma.$transaction(async transaction => {
    const scope = notificationScope(userId);
    const [rows, unreadCount] = await Promise.all([
      transaction.notification.findMany({
        where: { ...scope, id: query.cursor ? { lt: query.cursor } : undefined, readAt: query.unread === 'true' ? null : undefined },
        take: query.limit + 1, orderBy: { id: 'desc' },
        select: {
          id: true, createdAt: true, readAt: true,
          actor: { select: { fullName: true } },
          task: { select: { id: true, title: true, projectId: true } },
        },
      }),
      transaction.notification.count({ where: { ...scope, readAt: null } }),
    ]);
    return { ...page(rows, query.limit), unreadCount };
  }, { isolationLevel: 'RepeatableRead' });
}

export async function markNotificationRead(userId: number, notificationId: number) {
  const scope = { ...notificationScope(userId), id: notificationId };
  const updated = await prisma.notification.updateMany({ where: { ...scope, readAt: null }, data: { readAt: new Date() } });
  if (updated.count) return updated;
  const alreadyRead = await prisma.notification.findFirst({ where: scope, select: { id: true } });
  return { count: alreadyRead ? 1 : 0 };
}
