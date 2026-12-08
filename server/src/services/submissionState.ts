import type { Prisma } from '@prisma/client';

export async function supersedePendingSubmissions(tx: Prisma.TransactionClient, taskId: number) {
  await tx.taskSubmission.updateMany({ where: { taskId, status: 'SUBMITTED' }, data: { status: 'SUPERSEDED', reviewNote: 'Assignment changed before review.' } });
  await tx.taskSubmission.updateMany({ where: { taskId, status: 'DRAFT', invalidatedAt: null }, data: { invalidatedAt: new Date() } });
}
