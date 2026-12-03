# Member 2 database schema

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

- `UserRole`: `USER`, `ADMIN`.
- `UserStatus`: `ACTIVE`, `LOCKED`.
- `ProjectStatus`: `ACTIVE`, `COMPLETED`, `ARCHIVED`.
- `TaskStatus`: `TODO`, `IN_PROGRESS`, `DONE`.
- `TaskPriority`: `LOW`, `MEDIUM`, `HIGH`.

## Transaction requirements

1. Create a project and its Owner membership in one transaction.
2. Remove a project member and clear that user's task assignments in the project in one transaction.
3. Preserve the unique `(projectId, userId)` membership constraint at the database boundary as well as in service validation.

## Migration handoff

Member 2 coordinates `schema.prisma` and migrations. Commit `server/prisma/schema.prisma` and `server/prisma/migrations`. Other members apply an existing migration with `npx prisma migrate deploy`; they should not create competing migrations for the same shared schema without coordination.
