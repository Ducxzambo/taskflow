import 'dotenv/config';
import { prisma } from '../src/config/database.js';
import { privateFileStore } from '../src/services/fileStore.js';
import { drainFileDeletionJobs } from '../src/services/fileMaintenance.js';
try {
  const keys = await privateFileStore().oldObjects(new Date(Date.now() - 24 * 60 * 60 * 1000));
  let orphans = 0;
  for (const storageKey of keys) {
    if (await prisma.taskAttachment.findUnique({ where: { storageKey }, select: { id: true } })) continue;
    orphans++;
    if (process.argv.includes('--delete')) await prisma.fileDeletionJob.upsert({ where: { storageKey }, create: { storageKey }, update: {} });
  }
  if (process.argv.includes('--delete')) await drainFileDeletionJobs();
  console.log(`${orphans} unreferenced objects older than 24 hours. ${process.argv.includes('--delete') ? 'Deletion queued/processed; retries remain in the database.' : 'Dry run only. Use --delete to queue cleanup.'}`);
} finally { await prisma.$disconnect(); }
