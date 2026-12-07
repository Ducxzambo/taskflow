# Member 2 test plan

## Combined application verification on 2026-12-07

The original TV2 integration script passed with the three-member application and the task description/creation-date migrations. The combined suite additionally tested real project creation, membership changes, task edits and dashboard counts. Concurrent task assignment and member removal reproduced a stale-snapshot issue. After aligning the lock order and using Read Committed reads in removal, three concurrent API overlaps passed without retaining an assignment to a removed member. Chrome verified navigation from project creation and member addition into task management and back to dashboard task links.

## Verification commands

Run each command in its listed directory after installing the locked dependencies.

| Directory | Command | Purpose |
| --- | --- | --- |
| `server` | `npx prisma validate` and `npx prisma generate` | Validate the schema and generate Prisma Client. |
| `server` | `npx prisma migrate deploy` and `npx prisma migrate status` | Apply and verify both migrations on the intended database. |
| `server` and `client` | `npm run typecheck` and `npm run build` | Check TypeScript and compile the integrated application. |
| `server` | `npm run test:tv2` | Verify TV1-issued JWTs and TV2 API behavior. |

For the integration suite, create an empty disposable local database named `taskflow_tv2_test_<suffix>`, apply the migrations, and set `TASKFLOW_TV2_TEST_DATABASE_URL` to that URL. The suite refuses non-local hosts, other database names and existing users, projects or tasks. Use a fresh fixture for every run.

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

On 2026-12-07, the consolidated `feature/tv2-integration` branch was checked against PR #6's baseline at `0e0eb07`.

| Check | Result |
| --- | --- |
| Client and server | `npm run typecheck` and `npm run build` passed. |
| Database | Prisma 6.19.3 validated the schema, generated the client, and applied both migrations to disposable PostgreSQL 19. `migrate status` was up to date and `migrate diff --exit-code` found no drift. |
| Authenticated API | `npm run test:tv2` passed. Users registered and signed in through TV1, then exercised isolation, Owner/Member permissions, filtering, member removal, dashboard calculations and both Owner and Admin deletion paths. |
| Browser | The built frontend redirected a guest from Projects to Login. Registration, login, opening Projects from Account, creating and editing a project, listing its Owner in Members, opening both dashboards, restoring the session after reload and signing out were verified with the live API and a separate disposable database. |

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
