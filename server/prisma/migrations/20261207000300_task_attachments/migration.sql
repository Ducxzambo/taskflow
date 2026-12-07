CREATE TABLE "task_attachments" (
    "id" SERIAL NOT NULL,
    "taskId" INTEGER NOT NULL,
    "uploaderId" INTEGER,
    "filename" TEXT NOT NULL,
    "contentType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "data" BYTEA NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "task_attachments_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "task_attachments_size_check" CHECK ("size" > 0 AND "size" <= 5242880 AND "size" = octet_length("data")),
    CONSTRAINT "task_attachments_type_check" CHECK ("contentType" IN ('image/png', 'image/jpeg', 'image/webp', 'application/pdf'))
);
CREATE INDEX "task_attachments_taskId_id_idx" ON "task_attachments"("taskId", "id");
ALTER TABLE "task_attachments" ADD CONSTRAINT "task_attachments_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "task_attachments" ADD CONSTRAINT "task_attachments_uploaderId_fkey" FOREIGN KEY ("uploaderId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
