import 'dotenv/config';
import { prisma } from '../src/config/database.js';
import { migrateLegacyAttachments, drainFileDeletionJobs } from '../src/services/fileMaintenance.js';
try {
  await migrateLegacyAttachments();
  await drainFileDeletionJobs();
  console.log('Attachment storage migration verified and cleanup processed. Back up both PostgreSQL and FILE_STORAGE_ROOT.');
} finally { await prisma.$disconnect(); }
