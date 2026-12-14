import type { Prisma } from '@prisma/client';

export async function supersedePendingSubmissions(tx: Prisma.TransactionClient, taskId: number) {
  const pending = await tx.taskSubmission.findMany({ where: { taskId, status: 'SUBMITTED' }, select: { id: true, version: true } });
  await tx.taskSubmission.updateMany({ where: { taskId, status: 'SUBMITTED' }, data: { status: 'SUPERSEDED', reviewNote: 'Assignment changed before review.' } });
  await tx.taskSubmission.updateMany({ where: { taskId, status: 'DRAFT', invalidatedAt: null }, data: { invalidatedAt: new Date() } });
  return pending;
}
