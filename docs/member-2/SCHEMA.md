# Member 2 database schema

## Task timestamp handoff on 2026-12-07

The requester authorized completion of the remaining task functions. Migration `20261207000100_task_created_at` adds nullable `Task.createdAt` and a database default for new rows. Legacy task creation dates remain null. Task APIs treat this field as server-managed and use it for date sorting. The migration was verified on disposable PostgreSQL and awaits application database deployment.

## Purpose

This document records the database structures owned or coordinated by Member 2. The Prisma schema is the executable source; this file explains the relationships and constraints that other members depend on.

## Tables and relationships

| Table | Key fields | Relationships and constraints |
| --- | --- | --- |
| `users` | `id`, `fullName`, `email`, `passwordHash`, `role`, `status` | Email is unique. A user owns projects, joins projects through `project_members` and may be assigned tasks. |
| `projects` | `id`, `name`, `description`, `status`, `ownerId` | `ownerId` references `users.id`. A project has members and tasks. |
| `project_members` | `id`, `projectId`, `userId`, `joinedAt` | `projectId` and `userId` reference their parent rows. The pair is unique. The Owner membership is created with the project. |
| `tasks` | `id`, `projectId`, `assigneeId`, `title`, `description`, `status`, `priority`, `deadline` | `projectId` references `projects.id` with cascade deletion. `assigneeId` may be null and is set null when a user is removed from a project. |

## Enums

- `Role`: `USER`, `ADMIN`.
- `UserStatus`: `ACTIVE`, `LOCKED`.
- `ProjectStatus`: `ACTIVE`, `COMPLETED`, `ARCHIVED`.
- `TaskStatus`: `TODO`, `IN_PROGRESS`, `DONE`.
- `Priority`: `LOW`, `MEDIUM`, `HIGH`.

## Transaction requirements

1. Create a project and its Owner membership in one transaction.
2. Remove a project member and clear that user's task assignments in the project in one transaction.
3. Preserve the unique `(projectId, userId)` membership constraint at the database boundary as well as in service validation.

## Migration handoff

Member 2 coordinates `schema.prisma` and migrations. Commit `server/prisma/schema.prisma` and `server/prisma/migrations`. Other members apply an existing migration with `npx prisma migrate deploy`; they should not create competing migrations for the same shared schema without coordination.

## Coordinated migration checkpoint on 2026-12-07

The requester confirmed database ownership and authorized this handoff. The executable schema uses the mapped tables and Role/Priority enums from Member 2 migration commit c2de0e4. Project fields include description, status, createdAt and updatedAt. Membership includes joinedAt. The Task description is added by 20261207000000_task_description.

For a new, empty database, configure server/.env from .env.example and run npm run db:generate, npm run db:validate and npm run db:migrate in server. The deploy command applies the committed migration chain.

For an existing database created outside Prisma Migrate, inspect its schema and migration history before deployment. The old read schema, the bootstrap-created extended schema and databases with the task-description proposal have different starting points. Mark a baseline as applied only after verifying its structures against the corresponding migration. This session could not inspect the application database because its connection failed, so it did not mark any application migration as applied.

npm run test:db at the repository root verifies the SQL migrations against a fresh, isolated PostgreSQL 19 cluster with legacy data. POSTGRES_BIN can point to another PostgreSQL installation. TASKFLOW_TEST_ROOT can select a writable location for the disposable clusters. This verification runs without a network listener. Normal application startup and Prisma migration deployment require database connectivity.
