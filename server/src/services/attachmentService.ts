import type { Prisma } from '@prisma/client';
import { prisma } from '../config/database.js';
import { taskTransaction } from './taskService.js';
import { MAX_TASK_ATTACHMENTS } from '../validators/attachmentValidator.js';
import { attachmentAccess } from './attachmentAccess.js';
import { privateFileStore } from './fileStore.js';
import { discardUnreferencedFile, drainFileDeletionJobs } from './fileMaintenance.js';
import { recordTaskEvent } from './taskEventService.js';

const metadata = {
  id: true, filename: true, contentType: true, size: true, createdAt: true, uploaderId: true,
  uploader: { select: { fullName: true } },
} satisfies Prisma.TaskAttachmentSelect;
export async function canAccessAttachmentTask(projectId: number, taskId: number, userId: number, submissionId?: number) {
  return attachmentAccess(prisma, projectId, taskId, userId, submissionId);
}
export async function listAttachments(projectId: number, taskId: number, userId: number, submissionId?: number) {
  return prisma.$transaction(async tx => {
    const access = await attachmentAccess(tx, projectId, taskId, userId, submissionId);
    if (!access) return null;
    const items = await tx.taskAttachment.findMany({ where: { taskId, submissionId: submissionId ?? null }, orderBy: { id: 'desc' }, select: metadata });
    return { items: items.map(item => ({ ...item, canDelete: access.canWrite })), canUpload: access.canWrite };
  }, { isolationLevel: 'RepeatableRead' });
}
export async function downloadAttachment(projectId: number, taskId: number, attachmentId: number, userId: number, submissionId?: number) {
  const file = await prisma.$transaction(async tx => {
    if (!await attachmentAccess(tx, projectId, taskId, userId, submissionId)) return null;
    return tx.taskAttachment.findFirst({ where: { id: attachmentId, taskId, submissionId: submissionId ?? null }, select: { filename: true, contentType: true, storageKey: true, sha256: true, size: true } });
  }, { isolationLevel: 'RepeatableRead' });
  return file ? { ...file, data: await privateFileStore().read(file.storageKey, file.size, file.sha256) } : null;
}
export async function uploadAttachment(projectId: number, taskId: number, userId: number, filename: string, contentType: string, data: Buffer, submissionId?: number) {
  let stored: { storageKey: string; sha256: string } | undefined;
  let committed = false;
  try {
    const result = await taskTransaction(async tx => {
      await tx.$executeRaw`LOCK TABLE "tasks", "project_members" IN SHARE ROW EXCLUSIVE MODE`;
      await tx.$queryRaw`SELECT id FROM projects WHERE id = ${projectId} FOR UPDATE`;
      const access = await attachmentAccess(tx, projectId, taskId, userId, submissionId);
      if (!access) return { kind: 'missing' } as const;
      if (!access.canWrite) return { kind: 'forbidden' } as const;
      if (await tx.taskAttachment.count({ where: { taskId, submissionId: submissionId ?? null } }) >= MAX_TASK_ATTACHMENTS) return { kind: 'limit' } as const;
      stored ??= await privateFileStore().put(data, undefined, contentType);
      const attachment = await tx.taskAttachment.create({ data: { taskId, submissionId, uploaderId: userId, filename, contentType, size: data.length, ...stored }, select: metadata });
      if (submissionId === undefined) await recordTaskEvent(tx, taskId, userId, 'ATTACHMENT_ADDED', { changes: [], file: { id: attachment.id, filename, contentType, size: data.length } });
      return { kind: 'created', attachment: { ...attachment, canDelete: true } } as const;
    });
    committed = result.kind === 'created';
    return result;
  } finally {
    if (stored && !committed) {
      try { await discardUnreferencedFile(stored.storageKey); }
      catch { console.error('Unreferenced upload requires storage reconciliation'); }
    }
  }
}
export async function removeAttachment(projectId: number, taskId: number, attachmentId: number, userId: number, submissionId?: number) {
  const result = await taskTransaction(async tx => {
    await tx.$executeRaw`LOCK TABLE "tasks", "project_members" IN SHARE ROW EXCLUSIVE MODE`;
    await tx.$queryRaw`SELECT id FROM projects WHERE id = ${projectId} FOR UPDATE`;
    const access = await attachmentAccess(tx, projectId, taskId, userId, submissionId);
    if (!access) return 'missing';
    const file = await tx.taskAttachment.findFirst({ where: { id: attachmentId, taskId, submissionId: submissionId ?? null }, select: { id: true, filename: true, contentType: true, size: true } });
    if (!file) return 'missing';
    if (!access.canWrite) return 'forbidden';
    await tx.taskAttachment.delete({ where: { id: file.id } });
    if (submissionId === undefined) await recordTaskEvent(tx, taskId, userId, 'ATTACHMENT_DELETED', { changes: [], file });
    return 'deleted';
  });
  if (result === 'deleted') await drainFileDeletionJobs();
  return result;
}
