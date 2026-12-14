# Member 3 test plan

## Task editing and submission regression on 2026-12-14

- Chrome reproduced the baseline failure when saving an edit reverted a concurrent `IN_PROGRESS` status to `TODO`. The edit now sends only changed fields. The browser regression verifies the concurrent status survives and the comment draft and activity filters remain in place after saving.
- Chrome also verifies an unsaved submission draft survives a requirements edit, saving and submitting are disabled during an intercepted file upload, and the submitted version includes the uploaded file. Submitting and accepting results refresh the activity timeline while preserving its active filter and the unsent comment.
- `npm.cmd run test:integration` with `TASKFLOW_BROWSER_TEST=1` passed Chrome, all 528 HTTP assertions, three membership-removal overlaps and Member 2's integration suite on disposable PostgreSQL.
- All 44 unit tests passed with `npm.cmd test`. Root `npm.cmd run typecheck`, `npm.cmd run lint`, client and server builds, and strict typechecking of `server/scripts/testTaskHttp.ts` passed.

## Live Gemini task AI verification on 2026-12-14

- Chrome used the saved `gemini-3.1-flash-lite` configuration through Vite, the authenticated Express API and a disposable PostgreSQL cluster with all 12 migrations. All four synthetic previews returned HTTP `200` from Gemini. Time from browser click to preview was 1.7 seconds for generation (three suggestions), 1.2 for breakdown, 1.7 for description and 1.1 for priority at a 375 px viewport.
- The preview and prefilled form left task and activity data intact. Explicit confirmation persisted task creation, appended breakdown steps, saved a Vietnamese description and set `HIGH` priority for a blocked release. Ineligible callers, mismatched projects and invalid input did not reach Gemini. The Member UI hid the AI actions.
- The first live run exposed an 8-second browser deadline while the provider allowed 15 seconds. A Chrome fixture with a valid response after 8.5 seconds reproduced the failure. The regression passed with a 20-second AI preview deadline. The combined mocked-provider suite passed all 528 HTTP assertions, the three membership-removal overlaps, Chrome and Member 2's original suite. The 44 unit tests, client lint/build and strict integration script typecheck also passed.

## Member 1 integration verification on 2026-12-14

- Prisma generation and validation passed. `npm.cmd run test:db` passed against a disposable PostgreSQL cluster with both sets of migrations. Application migration deployment is a separate operation.
- Typecheck, lint, server/client builds, strict TypeScript checking of the integration scripts and all 44 unit tests passed. The native Gemini transport fixtures exercised loopback HTTP with local network access.
- `npm.cmd run test:integration` with `TASKFLOW_BROWSER_TEST=1` passed 528 HTTP assertions, three membership-removal overlaps and Member 2's suite. Chrome confirmed all four task AI previews and saves, English authentication and administration, Google and mail fixtures, session revocation, password change and read-only Admin project details. Owner-driven project deletion preserved the private-file cascade cleanup path.
- `ai:smoke` passed with `AI_PROVIDER=mock`. One synthetic check with `AI_PROVIDER=gemini` returned `unavailable`. The smoke commands used process-local mode overrides and emitted no credentials.

## Task AI verification on 2026-12-14

- `npm.cmd test` passed all 36 tests. Typechecking, lint, server/client builds and strict TypeScript checking of the integration scripts passed.
- `npm.cmd run test:integration` with `TASKFLOW_BROWSER_TEST=1` passed 286 HTTP assertions, three membership-removal overlaps and Member 2's original suite. The suite uses disposable PostgreSQL and a mocked Gemini transport. It verifies authentication, Owner authorization, cross-project task IDs, exact outbound brief content, invalid and rate-limited responses, and preview absence of task/activity writes.
- Chrome verified all four previews, editable prefills, explicit save and mobile AI controls. The existing creation, editing, submission, collaboration, calendars and mobile Kanban flows also passed. The first sandbox run hit Windows loopback error 10013. The run with local loopback access passed.
- At this checkpoint, the live smoke test used synthetic briefs. The previous transport and configured model timed out on all four requests and returned HTTP `503` during a follow-up generator test. A diagnostic run with `gemini-3.8-flash` returned HTTP `200` with a valid generator response, but its four-tool rerun timed out. The diagnostic model override was scoped to the test process. The [Flash-Lite verification above](#live-gemini-task-ai-verification-on-2026-12-14) records the later integration result.

## Detailed activity verification on 2026-12-11

- Root/client builds, typechecks, lint and strict checking of the HTTP/activity/browser scripts passed. `npm.cmd test` passed 18 unit tests, including Unicode preview limits, invalid activity filters/ranges and rejection of accidental storage-key metadata. `npm.cmd run test:db` preserved a legacy activity row with null new fields through the additive migration.
- `npm.cmd run test:integration` with `TASKFLOW_BROWSER_TEST=1` passed 257 HTTP checks, three membership-removal overlaps and Member 2's original suite. Detailed activity checks cover grouped multi-field writes, creation/comments/requirement-file/submission/review/supersession events, before/after snapshots, no-op/denied actions, Unicode truncation, absent draft/download logs, historical names after rename/account deletion, legacy reads, actor/category/date combinations, cursor pages and invalid filters.
- A temporary trigger rejected activity inserts. Comment edits, task fields and submission state rolled back. A failed requirement upload removed its staged object and left metadata/history counts unchanged. Expected generic Prisma error logs during these fault tests are not uncontrolled failures.
- Chrome verified category and combined actor/date filters, clearing filters, expandable before/after tables, escaped HTML-like comment text and live refresh. Posting/deleting a public comment while an unsaved submission textarea was populated preserved that text. Previous English/admin/calendar/collaboration/desktop/mobile flows still passed. Screenshots are retained under ignored server/work/browser-raycbc.
- Local migration was separately approved and preceded by a PostgreSQL backup. All eight migrations are applied. Live Alice acceptance verified structured events, previews, comments and filters in a temporary QA project, then removed only those fixtures. Before/after counts remained 10 users, 9 projects, 18 memberships, 25 tasks, 0 comments, 3 old activity records, 1 notification, 2 files and 0 submissions. The full legacy-history and file-metadata snapshots remained identical.

## English interface verification on 2026-12-11

- `npm.cmd run build`, final `npm.cmd --prefix client run build`, `npm.cmd run lint` and client typecheck passed. `npm.cmd test` passed all 16 unit tests. Strict TypeScript checking of the HTTP/browser scripts passed.
- `npm.cmd run test:integration` with `TASKFLOW_BROWSER_TEST=1` passed 200 HTTP checks, three membership-removal overlaps and Member 2's original suite against disposable PostgreSQL/storage. Only the isolated browser owner fixture is promoted to exercise administrator screens; application data is untouched.
- Chrome runs with a Vietnamese locale override while asserting English HTML language, registration field labels, sign-in/password errors, visibility labels, administration lists/confirmation dialogs, account editors, notifications and January calendar headings. Existing creation/editing/submission/review/file/collaboration/calendar/mobile/deletion checks still pass. Screenshot evidence is retained under ignored server/work/browser-bVuqUG.
- Reviewed the language-only diff and searched client/src plus client/index.html for Vietnamese text, vi-VN, Vietnamese language attributes, implicit DateTimeFormat locale and the former TH month prefix. No fixed Vietnamese UI copy or locale configuration remains. Stored names/project/task content and valid Unicode filenames are intentionally not translated.

## Submission and storage verification on 2026-12-08

- `npm.cmd test`: 16 passing unit tests, including restart-readable private objects, integrity errors, key traversal rejection and age-bounded reconciliation candidates.
- `npm.cmd run build`, `npm.cmd run lint`, Prisma generate/validate, and strict TypeScript checks of the integration/browser/storage scripts passed. `npm.cmd run test:db` preserves a legacy attachment's original metadata/bytes through the storage migration and verifies removal of the binary column from task_attachments.
- `npm.cmd run test:integration` with `TASKFLOW_BROWSER_TEST=1` passed 196 HTTP checks, three assignment/removal overlaps and the original Member 2 suite. The final regression run passed 200 HTTP checks after adding ineligible-assignee tests that verify drafts and pending submissions stay unchanged on rejected assignment. New checks cover private drafts, file-only/text-only versions, strict inputs, denied direct completion, immutable submissions/files, required revision notes, duplicate review races, cursor history, reassignment/removal, corrupt-object 503 responses, retriable export failure with retained bytes, repeated successful export and project/admin physical cleanup.
- Chrome passed separate requirement/result areas, actual result-file upload, request changes, second submission, owner acceptance and preserved versions/files, then the existing comments/notifications, dashboards, calendars, My Tasks, mobile navigation and deletion flows. Screenshots are retained under ignored server/work/browser-6MrCjO. The harness waits for asynchronous file permissions/history and scopes comment selectors to the collaboration section.
- After explicit local deployment consent, a full pre-upgrade PostgreSQL backup was created, all seven migrations were deployed and storage:migrate transferred two real files with exact size/SHA-256 verification. Live Alice/member testing used a temporary QA project and removed only those fixtures. Before/after counts stayed 10 users, 9 projects, 18 memberships, 25 tasks, 0 comments, 3 activities, 1 notification and 2 attachments. The legacy export queue is empty and normal file bytes are outside PostgreSQL.

## Attachment and calendar verification on 2026-12-07

- `npm.cmd --prefix server test`: 14 passing tests, including safe filenames, extension/signature/size validation, leap-day coverage, Monday weeks across a year boundary, day-31 navigation and browser-local day grouping.
- Client lint, client/server builds and typechecks, Prisma generate/validate and disposable migration execution passed. Prisma Client regeneration required restarting only the verified TaskFlow backend watcher because the Windows query engine DLL was open.
- 137 HTTP checks and three membership-removal overlaps against disposable PostgreSQL passed authenticated upload/download/delete, PNG upload, outsider/mismatched-project/mismatched-task isolation, uploader/owner delete rights, metadata without bytes, exact PDF bytes and download headers, Unicode names, empty/oversize/type mismatch rejection, exact 5 MB acceptance, concurrent ten-file enforcement, revoked membership and task cascades.
- Chrome passed upload through the real file input, a byte-exact browser download and delete confirmation; My Tasks and project calendars passed 42/7-day views, date navigation, due-task links and empty weeks. A 375px calendar screenshot had no horizontal overflow and at least 44px-high day buttons. Final evidence is retained under ignored `server/work/browser-h92efM`.
- After explicit shared-boundary approval, `npm.cmd run test:integration` with `TASKFLOW_BROWSER_TEST=1` passed the complete suite, including the original Member 2 suite. Admin deletion cascaded attachment bytes and metadata; an unknown inbound foreign key to attachments still caused `409` and preserved the project/file. The earlier integration failure is resolved.
- `npm.cmd --prefix server run db:migrate` applied `20261207000300_task_attachments` to the approved local database; six migrations are applied. Counts remained nine users, seven projects, fourteen memberships and 24 tasks. Live backend health, Alice demo login, private attachment access, PDF upload, byte-exact download and cleanup passed. Only the temporary test attachment was created/deleted, and the attachment count returned to zero. No pre-existing data was changed and credentials/tokens were not printed.

## Local deployment verification on 2026-12-07

After explicit requester approval, Prisma Migrate deployed the collaboration migration to the local application database. Existing row counts remained nine users, seven projects, fourteen memberships and 24 tasks. Prisma queried all three collaboration tables successfully. The restarted backend returned connected health, and the Alice demo account signed in successfully. Authenticated comments, activity and unread-notification GET endpoints each returned `200` with empty initial feeds. Credential and token values remained private.

## Collaboration verification on 2026-12-07

- `npm.cmd run test:integration` with `TASKFLOW_BROWSER_TEST=1` passed 84 HTTP assertions and three assignment/removal overlaps on isolated PostgreSQL. The expected simulated notification failure returns `500` and logs a generic Prisma error before rollback assertions pass.
- Checks include trimmed comment creation, author-only edit/delete, mismatched task/comment pairs, oversized/unknown fields, bounded pagination without duplicates, activity before/after values and actor identity, no-op suppression, recipient isolation, unread filtering/read marking, hidden feeds after membership removal and cascade cleanup.
- A disposable PostgreSQL trigger rejected notification insertion. Task fields, activity counts and existing notifications remained consistent through transaction rollback.
- Chrome passed escaped comment rendering, posting/editing/deletion, history after task updates, the shared notification dropdown, read marking and unread filtering. At 375px the dropdown stayed in the viewport and Escape restored the closed state. Existing project, member, task, dashboard, My Tasks and Kanban flows passed.
- Member 2's original integration suite passed with an added project-deletion fixture containing all three collaboration record types. The admin dependency verifier accepts the coordinated cascade graph.
- `npm.cmd test`, `npm.cmd run typecheck`, `npm.cmd run lint`, `npm.cmd run build`, `npm.cmd run test:db` and strict TypeScript checks of the integration scripts passed.

## Demo seed verification on 2026-12-07

- The application database had all four migrations and contained one user, one project, one membership and no tasks before seeding.
- `npm.cmd run db:seed` created eight accounts, six projects, thirteen memberships and 24 tasks. A second run reported zero created records. Existing data was preserved.
- Twenty-three HTTP checks against a temporary Express listener backed by the application database passed. Coverage included seven active demo logins, rejection of the locked demo login, project isolation, admin access, exclusion of locked assignees, empty/completed projects and the initial dashboard/My Tasks counts documented in DEMO_DATA.md. No demo credential or token values were printed.
- Strict TypeScript checking of `server/scripts/seedDemo.ts` passed. Credentials and the record manifest are ignored by Git.

## Shared frontend layout verification on 2026-12-07

- Client typecheck, lint and production build passed. Strict TypeScript checking of the browser test passed.
- Chrome passed the combined project/member/task flow while asserting that task screens use AccountLayout and contain one main landmark. Desktop and full-height mobile screenshots were inspected.
- The 375px test opened Menu, navigated to Account and then My Tasks, returned to task details and Kanban, and confirmed no horizontal page overflow. The same sidebar/header layout is used by projects and dashboards.
- The browser harness selects a free Vite port and permits its isolated process alongside an existing developer Vite process. The test backend uses disposable PostgreSQL. The suite passed 34 HTTP checks, three real membership-removal overlaps and the original Member 2 integration test.

## Three-member integration verification on 2026-12-07

- `npm.cmd run test:integration` builds the combined Express application, starts disposable PostgreSQL, and tests project creation, membership addition/removal, task writes and dashboard reads through the mounted APIs.
- Passed 34 HTTP assertions and three assignment/removal overlaps using the real Member 2 member-removal endpoint. The real endpoint exposed a stale Serializable snapshot that the earlier fixture transaction did not reproduce. The fix locks tasks and membership before reads and uses Read Committed with a project row lock.
- The original `server/test/tv2.integration.mjs` passed against a separate empty disposable database on the combined schema. Its checks include registration/login, project CRUD/filtering, owner/member isolation, membership cleanup, dashboard totals, admin project access/deletion, logout and locked-account rejection.
- `$env:TASKFLOW_BROWSER_TEST = '1'; npm.cmd run test:integration` passed Chrome for sign-in, project creation, member addition, opening Tasks from the project, task writes, dashboard totals and task links, My Tasks, title filtering, mobile Kanban and confirmed deletion.
- Unit tests, migration checks, client lint, both package typechecks/builds and strict checking of the integration scripts passed. The application database was not migrated.

## Combined task verification on 2026-12-07

- `npm.cmd test` passed nine validator/service/controller regression tests. Client lint, both package typechecks and production builds passed. Strict TypeScript checks of the HTTP and browser scripts passed.
- `npm.cmd run test:db` passed the legacy fixture checks including the new nullable creation-date migration.
- `npm.cmd run test:http` passed 26 HTTP assertions against isolated PostgreSQL. Coverage includes real login, assigned-member status updates, owner edits, rejected mixed-field member edits, unknown fields, out-of-project assignment, malformed dates, search/filter/sort, My Tasks, membership revocation, null clearing and permanent deletion.
- Three concurrent assignment and membership-removal overlaps ended without a retained assignment to a removed member. Write transactions retry recognized PostgreSQL deadlocks and serialization failures.
- `$env:TASKFLOW_BROWSER_TEST = '1'; npm.cmd run test:http` passed in Chrome headless. The flow created and edited a task, changed status and assignee, found it in My Tasks, filtered by title, switched to Kanban at 375px without horizontal page overflow, canceled deletion and then confirmed deletion.
- Shared AI provider calls and application database deployment remain pending. Isolated database servers are stopped and their files remain under ignored `server/work`.

## Verification commands

Run the commands from the listed directory once the dependencies and required project files are available.

| Directory | Configured commands | Baseline limitation |
| --- | --- | --- |
| `client` | `npm run typecheck`, `npm run lint`, `npm run build` | Build includes typecheck. The current ESLint file selector covers JS/JSX. TS/TSX lint coverage and a test script are absent. |
| `server` | `npm run typecheck`, `npm run build`, `npm test` | Server source and tsconfig are absent. No lint script. The test script is a placeholder that exits with code 1. |
| Root | `npm test` | Placeholder that exits with code 1. There is no aggregate QA script. |

See the [client manifest](../../client/package.json), [ESLint config](../../client/eslint.config.ts), [server manifest](../../server/package.json) and [root manifest](../../package.json). Use an approved isolated test database once integration tests are available.

## Planned cases

Use fixtures for two projects and the roles defined by the approved permission matrix. Fill in exact statuses and payloads after [contract approval](API_CONTRACT.md). All cases below await implementation or an applicable test environment.

| ID and kind | Scope | Scenario | Expected result |
| --- | --- | --- | --- |
| UNIT-01 Unit | M3-07–09 | Validate an invalid enum, an invalid deadline and deadline boundaries. | Invalid inputs are rejected. Approved boundary inputs normalize according to the contract. |
| UNIT-02 Unit | M3-10–12 | Validate supported search, filter, sort and pagination using representative combinations and malformed values. | Supported inputs parse. Unsupported values follow approved validation rules. |
| INT-01 Integration | M3-01–05 | List, read, create, edit and delete fixtures as an authorized actor, one slice at a time. | Each request follows its contract and only the intended records change. |
| AUTH-01 Authorization | M3-01–14 | Call routes without authentication, as a nonparticipant, and with a task ID paired with a different project ID. | Requests receive the approved error response. No task contents or cross-project writes are exposed. |
| AUTH-02 Authorization | M3-03–09 | Attempt owner and assignee writes inside and outside their approved permissions. | Allowed actions succeed. Denied actions leave persisted state intact. |
| VAL-01 Validation | M3-03–09 | Submit missing required fields, malformed IDs, unsupported values, or an ineligible assignee as applicable. | The server rejects invalid requests and performs no write. |
| INT-02 Integration | M3-10–14 | Combine list queries across fixture projects and remove a membership before requesting My Tasks. | Results match the approved query and access scope. Removed access is reflected on the next request. |
| UI-01 Manual UI | M3-01–12, M3-15 | Exercise loading, empty results, errors, successful writes, keyboard navigation and small-screen layouts. | Status feedback is usable and the UI reflects server outcomes. |
| UI-02 Manual UI | M3-14 | Move a task by an approved status control, then simulate a rejected update. | The successful update moves the task. The rejected update keeps or restores the authoritative status. |
| AI-01 Integration | M3-16–19 | Simulate invalid provider output, throttling and a provider failure. Attempt suggestion generation with unauthorized context. | Errors are handled, out-of-scope context is withheld and the database remains unchanged. |
| AI-02 Integration and manual UI | M3-16–19 | Preview a valid suggestion, cancel once, then confirm with expired permissions or invalid task data. | Preview and cancel make no database changes. Confirmation rechecks access and validation. A valid authorized confirmation uses the approved write flow. |

## Actual verification evidence

| Checkpoint | Command or evidence | Observed result |
| --- | --- | --- |
| Phase 0 | `git status --short --branch`, `git diff --name-status main origin/develop` | Working tree clean during the audit. No file-tree difference between the local refs. |
| Phase 0 | Static manifest and lockfile comparison | Client and server lockfile root declarations matched their manifests. |
| Phase 0 | `git check-ignore --no-index -v -- .env client/.env server/.env server/dist/server.js client/.env.local` | Only `client/.env.local` matched an ignore rule among the inspected paths. |
| Phase 1 | Documentation checks | Expected file set, UTF-8 text, local links, task and dependency references, and whitespace verified against the prepared text. |
| Application QA | Lint, typecheck, build, tests and manual UI | Not run during the read-only audit or documentation authoring. No application result is reported. |
| M3-01 backend prerequisites | `prisma validate`, `prisma generate`, `npm.cmd run typecheck`, `npm.cmd run build` in `server` | All passed with Prisma 6.19.3 and the locked server dependencies. |
| M3-01 backend prerequisites | HTTP smoke test against a disposable PostgreSQL 19 instance | Applied the schema to the temporary instance and verified health, valid and rejected JWTs, locked accounts, owner/member access, admin membership rules, empty lists and access revocation. The smoke test mounted a test-only route and exercised the actual middleware and Prisma access predicate. The temporary database was stopped and removed. |
| M3-01 task list API | `npm.cmd run typecheck`, `npm.cmd run build` and HTTP requests against the compiled application with disposable PostgreSQL 19 | Passed. Verified the mounted task list route, exact response fields, stable ordering, ISO and null deadlines, empty lists, invalid IDs, invalid or missing authentication, locked accounts, matching `404` for forbidden and missing projects, membership revocation, and unchanged task count. |
| M3-01 task list UI | `npm.cmd run typecheck`, `npm.cmd run build` and Chrome with intercepted Axios responses | Passed. Verified the four table columns, deadline formatting, missing and expired sessions, loading and empty states, project unavailability, keyboard retry, replacement clients and layouts at 1440px, 768px, 375px and 320px. A real signed-in flow awaits the shared session provider. |
| M3-01 task list UI lint | Repository lint script and scoped ESLint run with TypeScript and React Hooks rules | The repository script found no matching files. The scoped run passed on the changed TS/TSX files. |
| M3-01 temporary login integration | Server and client typecheck/build, scoped lint, real HTTP and Chrome with disposable PostgreSQL 19 | Passed on 2026-12-04. Verified credential validation, JWT claims, sign-in from a task link, project selection, logout, session cleanup and project isolation. |
| M3-02 task details | Server and client typecheck/build, scoped lint, HTTP and Chrome with disposable PostgreSQL 19 | Passed on 2026-12-04. Verified the detail response, owner/member access, membership revocation, concealed `404`, invalid IDs and authentication before validation. Browser checks covered login return, keyboard navigation, retry, reauthentication and layouts from 320px to 1440px. |
| M3-02 verification on 2026-12-07 | Client and server `npm.cmd run typecheck` and `npm.cmd run build`. Scoped ESLint on the changed TS/TSX files. | Passed. The client lint script requires ESLint's native TypeScript config flag on this setup, and its configured selector covers JS/JSX. Root and server `npm.cmd test` still exit with the placeholder status. |
| M3-02 HTTP verification on 2026-12-07 | Prisma validation and 14 requests to the compiled application against isolated PostgreSQL 19. | Passed for owner and member reads, the response projection, ISO and null deadlines, sorted list regression, concealed `404` cases, invalid IDs, authentication before validation, locked users, and revoked membership. The task row count stayed unchanged. |

For future runs record the task ID, branch or commit, date, command, outcome and actionable failure or blocker.

## M3-03 evidence on 2026-12-07

- Server npm test passes 9 tests covering payload limits, unknown fields, title normalization, timezone conversion, TODO and null defaults, denied writes, active-assignee selection, controller status mapping, Location, and propagated persistence failure. Database calls use fixtures. These checks do not establish PostgreSQL transaction behavior.
- Both packages pass npm run typecheck and npm run build. Prisma generate and Prisma validate pass.
- Strict test typecheck passes with tsc --noEmit --strict --skipLibCheck --esModuleInterop --target ES2022 --module NodeNext test/taskCreation.test.ts src/middlewares/authMiddleware.ts.
- Scoped ESLint with TypeScript and React Hooks rules passes on the changed client and server task modules. The server has no lint script. The client repository lint configuration still targets JS/JSX and requires special handling for its TypeScript configuration on this machine.
- task-creation.sql executes in PostgreSQL 19 standalone mode against the existing disposable cluster. Shared migrations and the application database were not modified.
- Starting the disposable PostgreSQL server succeeds, but psql loopback access fails with permission error 10013. Live HTTP and Prisma persistence checks remain pending. Browser interaction and concurrent membership removal require verification before DONE.

## Lint repair on 2026-12-07

The default client npm run lint command reproduced the missing-jiti failure. The configuration now uses an ESM .mjs file, applies TypeScript ESLint to TS/TSX and applies the React rules to TSX. The same default command passes across the client. No configuration-loader dependency was added.

## Coordinated database verification on 2026-12-07

- npm run test:db initializes a dedicated PostgreSQL cluster under server/work. It applies the baseline, inserts legacy fixtures, applies the project/membership migration and the description migration, then checks preserved data, owner membership backfill, foreign keys, assignment clearing and cascade isolation.
- The description migration is applied twice to verify compatibility with a previously applied additive description change.
- The test uses PostgreSQL standalone mode without a listening network service. It fails on database errors or a missing completion marker. The test script retains its isolated cluster for inspection.
- Root npm test passes 9 tests. Root npm run lint, npm run typecheck and npm run build pass.
- Prisma generation and schema validation pass. Application database connection, live HTTP, browser interaction and concurrent membership removal remain blocked by the execution environment or unverified.

## Live M3-03 verification on 2026-12-07

- `npm.cmd test`, `npm.cmd run test:db`, `npm.cmd run lint`, `npm.cmd run typecheck`, `npm.cmd run build`, `npm.cmd --prefix server run db:generate` and `npm.cmd --prefix server run db:validate` passed on the integration checkout.
- A smoke test ran the three SQL migrations on an isolated PostgreSQL 19 cluster and checked 24 requests against compiled Express and Prisma. These covered real login, owner and member options, assigned and unassigned persistence, defaults, offset conversion, list and detail reads, rejected writes, and paired concurrent assigned and unassigned creations.
- Chrome headless used the Vite development proxy and the same backend to verify sign-in from a task link, the owner form and its default priority, creation, list refresh, detail navigation, sign-out, and the member view without a create action.
- The isolated server was stopped. No application database migration was run, and concurrent membership removal has not been verified.
