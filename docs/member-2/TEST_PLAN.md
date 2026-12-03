# Member 2 test plan

## Verification commands

Run from `D:\OJT\taskflow` after installing dependencies and configuring `server/.env`.

| Command | Purpose | Current evidence |
| --- | --- | --- |
| `npm run typecheck` | Type-check server and client workspaces | Passed on commit `3735b90`. |
| `npm run build` | Build server and client | Passed on commit `3735b90`. |
| `npm run db:generate --workspace server` | Generate Prisma Client | Passed on commit `3735b90`. |
| `npm run db:migrate --workspace server -- --name init` | Apply the initial development migration | Pending local PostgreSQL configuration. |
| `npm run db:seed --workspace server` | Seed a demo user | Pending local PostgreSQL configuration. |
| `npm run lint --workspace client` | Check client lint rules | Run after the shared lint scope is confirmed. |

## Planned cases

| ID | Scope | Scenario | Expected result |
| --- | --- | --- | --- |
| M2-AUTH-01 | M2-02, M2-07 | Request project list/detail/dashboard without authentication | Shared middleware returns the approved `401` response and no project data is exposed. |
| M2-AUTH-02 | M2-02, M2-05 | User outside a project requests its data or tries to change it | The request receives the approved concealed `404` or `403`; stored data is unchanged. |
| M2-AUTH-03 | M2-04, M2-05 | Member attempts Owner-only update/delete/add/remove actions | The write is rejected and the database remains unchanged. |
| M2-PRJ-01 | M2-03 | Create a valid project | Project and Owner membership are both created exactly once. |
| M2-PRJ-02 | M2-03 | Submit an empty name, overlong name or overlong description | Validation fails and no project is written. |
| M2-PRJ-03 | M2-02 | Search, filter and sort across accessible projects | Results match the query and never include an inaccessible project. |
| M2-PRJ-04 | M2-04 | Owner edits and deletes a project | The project changes or is removed, including approved cascade behavior. |
| M2-MEM-01 | M2-05 | Add a registered user by email | Membership is created and appears once in the list. |
| M2-MEM-02 | M2-05 | Add an unknown or duplicate email | The request returns the approved error and does not create a duplicate. |
| M2-MEM-03 | M2-06 | Remove a non-owner with assigned tasks | Membership is removed and only that member's assignments in the project are cleared. |
| M2-MEM-04 | M2-06 | Remove the project Owner | The request is rejected and Owner membership remains. |
| M2-DASH-01 | M2-07 | Dashboard has no tasks | Total is 0, completed is 0, overdue is 0 and progress is 0%. |
| M2-DASH-02 | M2-07 | Dashboard has mixed TODO, IN_PROGRESS, DONE and overdue tasks | Counts and progress match the approved calculation; DONE tasks are not overdue. |
| M2-UI-01 | M2-02, M2-05, M2-07 | Exercise loading, empty, error, success, keyboard and small-screen states | The UI remains usable and reflects the authoritative server result. |

## Actual verification evidence

On 2026-12-03, `M2-01` was verified on `feature/project-schema` with `a683129` as the baseline.

| Check | Result |
| --- | --- |
| `npm ci --include=dev`, `prisma validate`, `prisma generate` | Passed from `server` with Prisma 6.19.3 and a placeholder connection URL for schema checks. |
| `npm run typecheck`, `npm run build` | Both passed from `server` after Prisma Client generation. |
| `prisma migrate diff --from-schema-datamodel <base-schema> --to-schema-datamodel prisma/schema.prisma --script` | Generated SQL adds fields and indexes, replaces the two project foreign keys with cascades, and adds a nullable assignment foreign key with `ON DELETE SET NULL`. It drops no table, column or enum. No SQL was applied. |

M2-09 was verified on `feature/project-migration` on 2026-12-03 with Prisma 6.19.3 and a disposable PostgreSQL 19 instance.

| Scenario | Observed result |
| --- | --- |
| Empty database | `prisma validate`, `migrate deploy` and `migrate status` passed. Repeating `migrate deploy` found no pending migrations. |
| Existing baseline, without Prisma migration history | Verified the fixture matched the baseline, registered it with `migrate resolve --applied`, then applied the upgrade with `migrate deploy`. Original users, projects, memberships and task fields were preserved. The missing Owner membership was inserted once. |
| Schema and foreign keys | `migrate diff --exit-code` showed no differences for either fixture. SQL assertions verified project defaults, removal of an optional assignment on user deletion, and cascading task and membership removal scoped to the deleted project. |

Record the branch or commit, date, command, database fixture and observed outcome after each integration run. Do not mark a task `DONE` from typecheck/build alone.
