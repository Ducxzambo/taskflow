import type { Prisma } from '@prisma/client';
import { prisma } from '../config/database.js';
import { projectReadWhere } from './projectAccess.js';
import { taskTransaction } from './taskService.js';
import { MAX_TASK_ATTACHMENTS } from '../validators/attachmentValidator.js';

const metadata = {
  id: true, filename: true, contentType: true, size: true, createdAt: true, uploaderId: true,
  uploader: { select: { fullName: true } },
} satisfies Prisma.TaskAttachmentSelect;

export async function canAccessAttachmentTask(projectId: number, taskId: number, userId: number) {
  return prisma.task.findFirst({ where: { id: taskId, project: projectReadWhere(projectId, userId) }, select: { id: true } });
}

export async function listAttachments(projectId: number, taskId: number, userId: number) {
  const task = await prisma.task.findFirst({
    where: { id: taskId, project: projectReadWhere(projectId, userId) },
    select: { project: { select: { ownerId: true } }, attachments: { orderBy: { id: 'desc' }, select: metadata } },
  });
  return task ? { items: task.attachments.map(item => ({ ...item, canDelete: item.uploaderId === userId || task.project.ownerId === userId })) } : null;
}

export async function downloadAttachment(projectId: number, taskId: number, attachmentId: number, userId: number) {
  return prisma.taskAttachment.findFirst({
    where: { id: attachmentId, taskId, task: { project: projectReadWhere(projectId, userId) } },
    select: { filename: true, contentType: true, data: true, size: true },
  });
}

export async function uploadAttachment(projectId: number, taskId: number, userId: number, filename: string, contentType: string, data: Buffer) {
  return taskTransaction(async transaction => {
    await transaction.$executeRaw`LOCK TABLE "tasks", "project_members" IN SHARE ROW EXCLUSIVE MODE`;
    await transaction.$queryRaw`SELECT "id" FROM "projects" WHERE "id" = ${projectId} FOR UPDATE`;
    const task = await transaction.task.findFirst({ where: { id: taskId, project: projectReadWhere(projectId, userId) }, select: { id: true } });
    if (!task) return { kind: 'missing' } as const;
    if (await transaction.taskAttachment.count({ where: { taskId } }) >= MAX_TASK_ATTACHMENTS) return { kind: 'limit' } as const;
    const attachment = await transaction.taskAttachment.create({ data: { taskId, uploaderId: userId, filename, contentType, size: data.length, data: new Uint8Array(data) }, select: metadata });
    return { kind: 'created', attachment: { ...attachment, canDelete: true } } as const;
  });
}

export async function removeAttachment(projectId: number, taskId: number, attachmentId: number, userId: number) {
  return taskTransaction(async transaction => {
    await transaction.$executeRaw`LOCK TABLE "tasks", "project_members" IN SHARE ROW EXCLUSIVE MODE`;
    await transaction.$queryRaw`SELECT "id" FROM "projects" WHERE "id" = ${projectId} FOR UPDATE`;
    const attachment = await transaction.taskAttachment.findFirst({
      where: { id: attachmentId, taskId, task: { project: projectReadWhere(projectId, userId) } },
      select: { uploaderId: true, task: { select: { project: { select: { ownerId: true } } } } },
    });
    if (!attachment) return 'missing';
    if (attachment.uploaderId !== userId && attachment.task.project.ownerId !== userId) return 'forbidden';
    await transaction.taskAttachment.delete({ where: { id: attachmentId } });
    return 'deleted';
  });
}
