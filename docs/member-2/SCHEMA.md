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

## Entity relationships

```mermaid
erDiagram
  USERS ||--o{ PROJECTS : owns
  USERS ||--o{ PROJECT_MEMBERS : joins
  PROJECTS ||--o{ PROJECT_MEMBERS : contains
  PROJECTS ||--o{ TASKS : contains
  USERS |o--o{ TASKS : assigned_to
```

Every project has one Owner. Each task can be unassigned. The project service creates the Owner's membership, and the membership service verifies this invariant when a user is removed.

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

The [Prisma schema](../../server/prisma/schema.prisma) uses a [baseline](../../server/prisma/migrations/20261203000000_baseline/migration.sql) matching `develop` at `a683129` and an [upgrade](../../server/prisma/migrations/20261203000100_extend_project_membership/migration.sql) for TV2. The upgrade adds missing Owner memberships without replacing existing rows. Existing projects default to `ACTIVE` and timestamp fields reflect migration time where the old schema had no timestamp.

Run Prisma CLI commands from `server` with the intended PostgreSQL connection configured.

- **Empty database:** run `npx prisma migrate deploy`, then `npx prisma migrate status`.
- **Existing database exactly matching the baseline with no Prisma migration history:** verify a backup and compare the live schema to the baseline first. Run `npx prisma migrate resolve --applied 20261203000000_baseline`, then `npx prisma migrate deploy`.
- **Different schema or existing migration history:** review the actual schema and history with the team before applying this migration or marking it as applied. An earlier prototype or a database created by `db push` may differ from the baseline.

## Task extensions in the combined integration

The shared Task schema also includes nullable description and createdAt from Member 3 migrations 20261207000000_task_description and 20261207000100_task_created_at. Unknown historical task creation timestamps remain null.
