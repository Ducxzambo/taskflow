import { app } from "./app.js";
import { prisma } from "./config/database.js";
import { environment } from "./config/environment.js";
import { migrateLegacyAttachments, drainFileDeletionJobs } from './services/fileMaintenance.js';
import { privateFileStore } from './services/fileStore.js';

try {
  await prisma.$connect();
  const store = privateFileStore();
  if ('verifyPrivateBucket' in store) await store.verifyPrivateBucket();
  await migrateLegacyAttachments();
  await drainFileDeletionJobs();
  const cleanupTimer = setInterval(() => { void drainFileDeletionJobs().catch(() => console.error('Attachment cleanup will retry')); }, 30_000);
  cleanupTimer.unref();
  const server = app.listen(environment.PORT, () => {
    console.log(`TaskFlow API listening on port ${environment.PORT}`);
  });

  server.on("close", () => {
    clearInterval(cleanupTimer);
    void prisma.$disconnect();
  });
} catch {
  console.error("TaskFlow startup failed. Check database migrations and private file storage.");
  await prisma.$disconnect();
  process.exitCode = 1;
}
