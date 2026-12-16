import { prisma } from '../config/database.js';
import { privateFileStore } from './fileStore.js';

export async function migrateLegacyAttachments() {
  // Serialize startup/CLI exporters, including multiple API processes on the same DB.
  await prisma.$transaction(async tx => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(84120728)`;
    const [{ available }] = await tx.$queryRaw<{ available: boolean }[]>`SELECT to_regclass('_legacy_attachment_blobs') IS NOT NULL AS available`;
    if (!available) return;
    const rows = await tx.$queryRaw<{ storageKey: string }[]>`SELECT "storageKey" FROM _legacy_attachment_blobs ORDER BY "storageKey"`;
    const store = privateFileStore();
    for (const row of rows) {
      const [legacy] = await tx.$queryRaw<{ data: Buffer }[]>`SELECT data FROM _legacy_attachment_blobs WHERE "storageKey" = ${row.storageKey}`;
      const file = await tx.taskAttachment.findUnique({ where: { storageKey: row.storageKey }, select: { size: true, sha256: true, contentType: true } });
      if (file) {
        await store.put(Buffer.from(legacy.data), row.storageKey, file.contentType);
        await store.read(row.storageKey, file.size, file.sha256);
      }
      await tx.$executeRaw`DELETE FROM _legacy_attachment_blobs WHERE "storageKey" = ${row.storageKey}`;
    }
    // Keep the empty staging table for repeatable migrations and startup checks.
  }, { timeout: 120_000 });
}

export async function drainFileDeletionJobs() {
  const jobs = await prisma.fileDeletionJob.findMany({ take: 50, orderBy: { createdAt: 'asc' } });
  for (const job of jobs) {
    try {
      const referenced = await prisma.taskAttachment.findUnique({ where: { storageKey: job.storageKey }, select: { id: true } });
      if (referenced) continue;
      await privateFileStore().remove(job.storageKey);
      await prisma.fileDeletionJob.deleteMany({ where: { storageKey: job.storageKey } });
    } catch { console.error('Attachment cleanup will retry'); }
  }
}

export async function discardUnreferencedFile(storageKey: string) {
  await prisma.fileDeletionJob.upsert({ where: { storageKey }, create: { storageKey }, update: {} });
  await drainFileDeletionJobs();
}
