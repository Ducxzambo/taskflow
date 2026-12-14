# Member 3 context

## Task AI checkpoint on 2026-12-14

M3-16 through M3-19 are IN_REVIEW. Owner tools generate task ideas, break down tasks, suggest descriptions and recommend priorities through the shared Gemini provider. Only the Owner's submitted brief is used as context. The standard creation or edit screen handles confirmation and server-side validation. The AI previews use the current schema and write no task data. See [verification evidence](TEST_PLAN.md#task-ai-verification-on-2026-12-14).

## Detailed task activity checkpoint on 2026-12-11

M3-30 is IN_REVIEW. Structured transactional events cover task edits/creation, comments, requirement files and public submission/review outcomes. The English timeline supports day groups, before/after details, actor/category/date filters and bounded previews. Private draft activity and downloads are excluded. Migration 20261211000000_detailed_task_activity is deployed locally after separate requester approval; all eight migrations are applied. Old history and existing rows/file metadata were verified unchanged. API_CONTRACT.md and TEST_PLAN.md record the current behavior and evidence.

## English interface checkpoint on 2026-12-11

The requester asked for a consistent English interface. M3-29 translates remaining Vietnamese UI labels, validation/fallback messages, session notices, account/admin dialogs, notifications and task badges. HTML language is English; explicit en-GB formatting prevents browser locale from changing month names or number grouping. Application APIs, authorization, stored user content and database schema are unchanged. See PROGRESS.md and TEST_PLAN.md for verification.

## Submission and storage checkpoint on 2026-12-08

M3-27/M3-28 implement separate requirements/results, private drafts, immutable submitted versions, owner review and an `IN_REVIEW` task state. Files now live in the private backend directory (`FILE_STORAGE_ROOT`, default `server/storage`), with metadata/keys/hashes in PostgreSQL. The requester selected this storage option and separately approved local migration and conversion of two existing files. All seven migrations are applied locally; both file hashes and all existing row counts were preserved. Live owner/assignee acceptance and cleanup passed. Both tasks are IN_REVIEW. See STORAGE.md for coordinated backup/restore; earlier checkpoints below describe historical behavior.

## Attachments and scheduling checkpoint on 2026-12-07

Deadline calendars are implemented in project tasks and My Tasks. Attachment routes and task-detail UI use database-backed bytes, 5 MB/file and ten files/task. The requester approved shared admin/schema integration and local migration. All six migrations are deployed locally; live upload/download/cleanup and unchanged existing row counts were verified. M3-25 and M3-26 are IN_REVIEW. See PROGRESS.md and API_CONTRACT.md for the extension boundaries and test result.

## Combined application checkpoint

The task branch integrates `origin/develop` at `6c1ee70`, including all three members' core modules. Projects, members, dashboards and tasks share authentication, database schema and navigation. The combined integration command and evidence are recorded in README.md and TEST_PLAN.md. The application database is migrated through the attachment extension. The shared AI provider remains pending.

## Current implementation on 2026-12-07

Core Task Management, My Tasks, Kanban and reusable task forms/status controls are implemented for combined review. The root README contains setup and check commands. API_CONTRACT.md records the current routes. The requester confirmed that the team has not started the shared AI provider, so four AI features await DEP-04. Baseline findings below describe the earlier audit.

## Repository baseline

The approved Phase 0 audit examined `main` at `90eaac0`. The locally cached `origin/develop` at `02aec65` had the same file tree. This baseline covers those local refs.

- [Client](../../client/package.json) uses React, Vite and strict TypeScript. Axios and React Router are declared dependencies. [App.tsx](../../client/src/App.tsx) renders the Vite starter screen. There is no application router, shared API client, task UI or Tailwind configuration in the audited tree.
- [Server](../../server/package.json) declares Express, Prisma, Zod, JWT and bcrypt. Server source, TypeScript config, Prisma schema, migrations, routes, controllers, services, middleware and validators are absent. The PostgreSQL provider, task records, role representation and server strict mode are unverified.
- Both subprojects have separate npm lockfiles. The [client README](../../client/README.md) is template documentation. The audited tree had no root README, Functional Specification, ERD, Implementation Guide, team GitHub rules or example environment file.
- Task Management and its AI features are unimplemented on this baseline. Shared component ownership, API conventions and database field names remain open.

## Scope and dependencies

Member 3 owns task CRUD, listing and details, search/filter/sort, assignment, status/priority/deadlines, My Tasks, Kanban, assigned shared UI, four task AI features, README contributions and presentation preparation. See the [backlog](TASKS.md) for delivery order.

| Dependency ID | Owner | Needed by Member 3 | State on the audit baseline |
| --- | --- | --- | --- |
| DEP-01 | Member 1 | Auth middleware, trusted caller identity on requests and auth error conventions | Backend source and middleware absent. |
| DEP-02 | Member 2 | Approved Functional Specification and ERD for project and task behavior | Documents absent from the audited tree. |
| DEP-03 | Member 2 | Project lookup, membership and permission integration, eligible assignee rules, Task relations and coordinated migrations | No project module, schema or migrations in the audited tree. |
| DEP-04 | Member 1 | Shared backend AI provider with documented error and rate-limit behavior | Provider integration absent. Needed for AI tasks. |
| DEP-05 | Team | Server entry point, API route and error conventions, frontend routing and authenticated API integration, and assignment of any shared UI | Integration points and component ownership remain unverified. |

The proposed data model refers to Task, Project, User and project membership as concepts. Table names, fields, relations and enum values depend on the approved ERD and schema.

## Business and configuration constraints

Every task must be scoped to a valid project. The server must enforce permissions and validate eligible assignees. The proposed owner and assignee actions, enum values, transitions and deadline semantics are tracked in [Decisions](DECISIONS.md) pending approval. Search, filters, sort, My Tasks and Kanban must retain the applicable access scope.

The current ignore rules leave `.env`, `client/.env` and `server/.env` uncovered. The team should resolve this before using real credentials. Use the [test plan](TEST_PLAN.md) for current tooling gaps and future evidence.
