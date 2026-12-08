# Private attachment storage

## Location and access

`FILE_STORAGE_ROOT` selects the private directory on the backend machine. An unset/empty value defaults to `server/storage`, resolved from the server module location in both development and the compiled application. Prefer an absolute path in production. The directory is ignored by Git and is never mounted through `express.static`. A durable disk or mounted volume is required when containers or application instances are replaced. Instances sharing one database must also share this directory; independent local disks do not provide interchangeable replicas.

Objects use server-generated keys and `.blob` filenames, without user-provided path segments. PostgreSQL `task_attachments` stores the key, original filename, content type, byte length, SHA-256, task/submission association and uploader. No file bytes are stored in that metadata table. Downloads go through the authenticated API, recheck current project and draft visibility, verify length/hash and force a download. Missing/corrupt objects return `503` without leaking paths. PNG/JPEG/WebP/PDF remain limited to 5 MB each and ten files per requirement section or submission. Signature checks do not replace malware scanning.

## Upgrade from database-backed files

1. Stop the API before deploying the schema. Back up the database with the old bytes intact and preserve the storage volume.
2. Apply migrations with `npm.cmd --prefix server run db:migrate` and generate the client with `npm.cmd --prefix server run db:generate` if not already generated during installation/build.
3. Run `npm.cmd --prefix server run storage:migrate` with the same `FILE_STORAGE_ROOT` used by the API. The migration preserves existing bytes in a temporary `_legacy_attachment_blobs` queue while replacing the metadata table's binary column with keys/hashes. The exporter writes each legacy object, reads it back and verifies its length/hash before removing queue contents. Export failure rolls back queue removal; rerunning is safe. Legacy files become requirement attachments, preserving IDs, names and uploaders.
4. Start the API. Startup also runs the exporter before listening, so an incomplete export prevents normal startup rather than silently serving lost files. The queue remains empty after a successful export. The application does not read new uploads from this queue.

Old `DONE` tasks retain their state without invented submissions. Newly completed tasks must pass the review API. Requirements are managed by the project owner; previously member-uploaded requirement files retain their metadata and become owner-managed.

## Deletion and reconciliation

An attachment deletion trigger queues its storage key in `file_deletion_jobs` inside the deleting transaction. This includes task, project and admin project cascades. A rollback therefore retains the metadata/file and rolls back the job. Direct attachment deletion attempts cleanup after commit; the running API retries queued cleanup every 30 seconds. Storage failures leave jobs for a later retry. Downloads stop as soon as metadata is deleted.

An interrupted upload may leave an object with no committed metadata. Reconciliation only considers `.blob` objects older than 24 hours and checks their metadata again before queuing removal:

```powershell
npm.cmd --prefix server run storage:reconcile
# After reviewing the dry-run count:
npm.cmd --prefix server run storage:reconcile -- --delete
```

Never delete files by original filename. Storage keys are unique; submitted files are immutable. Operating-system access to the storage root must be limited to the backend service and authorized backup operators.

## Backup and restore

Back up PostgreSQL and the storage directory together during a maintenance window with API writes and cleanup stopped, or use coordinated database/volume snapshots. Restore both from the same checkpoint and configure the same root before starting the API. A database-only backup no longer includes normal attachment contents. Do not discard the pre-upgrade backup until export and authenticated downloads are verified. The migration queue may contain original bytes until export succeeds and must be treated as protected application data.
