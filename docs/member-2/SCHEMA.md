# Member 2 database schema

## Purpose

This document records the database structures owned or coordinated by Member 2. The Prisma schema is the executable source; this file explains the relationships and constraints that other members depend on.

## Tables and relationships

| Table | Key fields | Relationships and constraints |
| --- | --- | --- |
| `users` | `id`, `fullName`, `email`, `passwordHash`, `role`, `status` | Email is unique. A user owns projects, joins projects through `project_members` and may be assigned tasks. |
| `projects` | `id`, `name`, `description`, `status`, `ownerId`, `createdAt`, `updatedAt` | `ownerId` references `users.id`. Status defaults to `ACTIVE`. Both timestamps have database defaults and Prisma updates `updatedAt` on writes. |
| `project_members` | `id`, `projectId`, `userId`, `joinedAt` | The project foreign key cascades on project deletion. The `(projectId, userId)` pair is unique. `joinedAt` defaults to the current time. |
| `tasks` | `id`, `projectId`, `assigneeId`, `title`, `status`, `priority`, `deadline` | The project foreign key cascades on project deletion. Optional `assigneeId` references `users.id` and is cleared on user deletion when other relations allow it. Membership removal clears it through the Member 2 service transaction. |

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
4. Validate assignment eligibility in the task service. The assignee foreign key verifies user existence and the service verifies membership in the same project.

## Migration handoff

For databases with existing rows, review the timestamp defaults with the team because a backfilled timestamp represents migration time. Verify that every existing project has an Owner membership and backfill any missing row before enabling project writes. These checks belong to M2-09.

Member 2 coordinates [the Prisma schema](../../server/prisma/schema.prisma) and migrations. M2-01 defines the schema for review. M2-09 creates and verifies the migration after shared approval under D2-12. The migration review must account for existing projects without an Owner membership and for the meaning of default timestamps on existing rows. Once committed, teammates apply the shared migration with `npx prisma migrate deploy`.
