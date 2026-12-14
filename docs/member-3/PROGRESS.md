# Member 3 progress

## Member 1 integration on 2026-12-14

Merged `origin/develop` at `122b78f` into the task branch. The four task AI tools use Member 1's shared provider. Session-bound authentication, Google sign-in, email verification, password recovery and account safeguards are integrated with the English interface. Administrative project views follow Member 1 decision D18, with workspace owners retaining deletion and private-file cleanup.

Both migration histories passed on disposable PostgreSQL. The combined suite passed 528 HTTP assertions, three membership-removal overlaps, Member 2's suite and Chrome. The provider smoke passed in mock mode. The real provider returned `unavailable`, so live Gemini remains pending. See the [verification record](TEST_PLAN.md#member-1-integration-verification-on-2026-12-14).

## Task AI on 2026-12-14

M3-16 through M3-19 are IN_REVIEW. The four tools offer Owner-only previews with separate confirmation. Project suggestions prefill task creation. Breakdown appends steps to an editable description. Description and priority suggestions prefill their existing edit controls. The outbound Gemini input contains only Owner-entered text. The shared provider and existing task mutations handle validation, and the two preview endpoints share a bounded per-owner rate limit.

Client and server checks passed, including 36 unit tests and the isolated PostgreSQL/Chrome suite. See the [verification record](TEST_PLAN.md#task-ai-verification-on-2026-12-14) for live-provider results and any limits on verification.

## Detailed task activity on 2026-12-11

M3-30 is IN_REVIEW. The approved scope adds structured task/comment/file/submission events, grouped changes, actor/assignee snapshots and Unicode-safe text previews. The English timeline groups by day, includes second/timezone precision, expandable details and actor/category/date filters. Legacy history still renders. Draft actions/downloads are excluded; new public writes refresh activity without losing unsaved draft text.

Builds, typechecks, lint, 18 unit tests, standalone migration preservation and strict test-script checks passed. The complete isolated suite passed 257 HTTP checks, three membership-removal overlaps, detailed activity and Member 2's original suite. Fault injection proved task/comment/submission changes and staged upload files roll back on logging failures. Chrome verified filters, before/after disclosure, escaped text, automatic activity refresh and preservation of unsaved submission text alongside all previous desktop/mobile flows. A simulated Prisma failure is expected during these rollback checks.

After separate requester approval, a full PostgreSQL backup was saved under ignored server/work and migration 20261211000000_detailed_task_activity was applied. All eight migrations are deployed locally. Live acceptance used a temporary QA project and verified grouped changes, previews, comment events, actor options and filters, then removed only those fixtures. Existing counts remained 10 users, 9 projects, 18 memberships, 25 tasks, 0 comments, 3 activity records, 1 notification, 2 files and 0 submissions. Every old history row and stored-file metadata record matched its pre-migration snapshot. The backend is running locally.

## English interface consistency on 2026-12-11

M3-29 is IN_REVIEW. The requester asked for English throughout the interface. Remaining Vietnamese copy was translated in sign-in/registration, session recovery, profiles/password forms, administrator screens/dialogs, shared navigation, notifications and task status/priority badges. Accessible labels, error/empty/loading/success states and responsive table labels were included. The document language is English and date/number formatters explicitly use en-GB, including English calendar headings and abbreviated admin deadline months. Browser-local deadline timezone behavior remains unchanged.

Root/client builds, client lint/typecheck, 16 unit tests and strict integration/browser script checks passed. The complete isolated suite passed 200 HTTP checks, three membership-removal overlaps and the original Member 2 integration suite. Chrome used a Vietnamese locale override and verified English registration/sign-in validation, password visibility labels, user/project administration, role/deletion dialogs, profile/password validation, unread notifications and January calendar headings, alongside desktop/mobile task/submission/collaboration regressions. Source scans found no remaining fixed Vietnamese strings or Vietnamese locale overrides in the client. No application database, API contract or authentication logic was changed.

## Submission workflow and private file storage on 2026-12-08

The requester approved two areas in a task, multiple submission versions, owner approval before completion and a private backend directory. M3-27/M3-28 are IN_REVIEW. Owners manage requirement text/files; current assignees save private drafts and submit text/files. Owner acceptance completes work, requested changes return it to progress, and submitted versions are immutable. Assignment changes/removal invalidate private drafts and supersede pending results while retaining history. Kanban, filters and project/admin dashboards include pending review.

PostgreSQL stores attachment metadata, private keys and SHA-256. Existing bytes are staged until export is verified; no normal file bytes remain in task_attachments. Cascade deletes queue physical cleanup transactionally, with retries and a reconciliation dry run for abandoned uploads. STORAGE.md records persistence, rollout and coordinated backup/restore requirements.

Sixteen unit tests, migration preservation/constraints, builds/typechecks, lint and strict script checks passed. The final isolated suite passed 200 HTTP checks and three membership-removal overlaps, plus duplicate review races and physical-file cleanup. Validation rejects ineligible assignees before invalidating any draft/pending submission. Chrome passed two submission versions, request changes/acceptance, retained files, shared collaboration, calendar and desktop/mobile flows. Member 2's original suite passed with unknown dependency rejection and admin physical-file cleanup.

Automatic approval review initially required separate local migration consent. The requester then explicitly approved the migration and transfer of two real files. A full pre-upgrade backup was saved under ignored server/work. Migration 20261208000000_task_submissions_storage and storage:migrate succeeded; all seven migrations are applied. Both existing files retained their sizes/hashes. Existing counts remained 10 users, 9 projects, 18 memberships, 25 tasks, 0 comments, 3 activities, 1 notification and 2 attachments. Live Alice/member testing passed private drafts, exact downloads, requested changes, resubmission, approval, direct-completion rejection and cleanup of only the temporary QA project. The local backend is running. The unrelated AccountForms.tsx edit is preserved outside this feature.

## Attachments and deadline calendars on 2026-12-07

M3-26 is implemented for review in both project tasks and My Tasks. Month/week views show task counts by local deadline date; selected days list authorized tasks with detail links. Existing filters apply. Navigation includes previous/next/today and a date input, with responsive native buttons.

M3-25 is IN_REVIEW with upload/list/download/delete routes, a task-detail attachment panel and an additive Prisma migration. Bytes are stored in PostgreSQL. Uploads allow PNG/JPEG/WebP/PDF with matching filename/type/signature, maximum 5 MB each and ten files per task, serialized under existing membership/task locks. Downloading always checks current project scope and forces download. Uploaders and project owners can delete.

Fourteen unit tests, client/server builds, client lint/typechecks, Prisma validation/generation and disposable migration execution passed. The complete integration suite passed 137 HTTP checks and three membership-removal overlaps, including upload/download/delete, unauthorized and revoked access, byte-exact downloads, size limits and concurrent capacity enforcement. Chrome passed file transfer, month/week navigation, selected-date links, My Tasks and mobile overflow checks. The original Member 2 suite passed with attachment records present at admin deletion and an extra check proving unknown attachment dependencies still block deletion.

After the requester explicitly approved shared integration and local migration, the admin whitelist was extended with a targeted patch and `20261207000300_task_attachments` was deployed. All six migrations are applied. Existing counts remained nine users, seven projects, fourteen memberships and 24 tasks; collaboration counts remained zero. The running local backend passed connected health, demo login, unauthenticated attachment rejection, authenticated list, temporary PDF upload, byte-exact download and cleanup. The test attachment was removed and the attachment count returned to zero. Credentials stayed private. The earlier approval/integration blocker is resolved.

## Local collaboration migration approved on 2026-12-07

The requester explicitly approved applying the collaboration migration to the local application database. `20261207000200_task_collaboration` was deployed successfully. Counts before and after remained nine users, seven projects, fourteen memberships and 24 tasks. The three new tables initially contained zero records.

The backend watcher was restarted in the background. Health reported a connected database on port 5000. A real Alice demo login and authenticated GET requests for task comments, activity and unread notifications all returned `200`. The earlier migration approval blocker is resolved. M3-22 through M3-24 remain `IN_REVIEW`.

## Comments, activity and notifications on 2026-12-07

M3-22, M3-23 and M3-24 are implemented for combined review. The extension adds author-owned task comments, immutable status/assignee/deadline/priority history, and a shared assignment inbox with unread filtering, pagination, read marking and task links. Project access is revalidated for every operation. Membership removal records automatic assignment clearing and hides that project's notifications from the removed user.

Events and notifications share the task transaction. A simulated notification persistence failure proved that task and history changes roll back together. The admin project cascade verifier was extended for the three tables and passed the original Member 2 suite with collaboration records present.

The isolated integration suite passed 84 HTTP checks, three assignment/removal overlaps and Chrome desktop/mobile checks for posting/editing/deleting escaped comments, history display and read/unread notifications. Client/server builds and typechecks, lint, unit tests, standalone migration checks and strict script checks passed. Application migration approval was requested after automatic approval review blocked the initial deploy attempt under AGENTS.md.

## Local demo dataset on 2026-12-07

The requester authorized sample data for functional checks. The local database was reachable and all four migrations were applied. Seeding added eight accounts, six projects, thirteen memberships and 24 tasks alongside one existing account and project. Running the seed again created zero additional records.

The seed uses a generated password saved to ignored `server/.env.demo.local`, hashes credentials with bcrypt, and preserves existing records and edits. A local manifest tracks IDs. The data covers both admin accounts, two independent project owners, single/shared project members, an outsider and a locked account, plus all task statuses, priorities and deadline categories. DEMO_DATA.md records the manual check matrix.

Twenty-three read-only HTTP checks passed against the seeded application database, including all seven active demo logins, locked-account rejection, admin access, cross-project isolation, My Tasks counts and dashboard totals. Strict TypeScript checking of the seed script passed.

## Shared frontend layout on 2026-12-07

The requester reported inconsistent frontend layouts. Project, dashboard and task screens now reuse Member 1's AccountLayout through a shared WorkspaceShell, including the sidebar, breadcrumbs, avatar and sign-out. Task forms, actions and surfaces use the existing workspace colors and controls. The legacy `/tasks` entry redirects to the project list. A mobile Menu disclosure exposes the same navigation for users and admins.

Client typecheck, lint and build passed. Chrome verified the shared shell and a single main landmark, desktop task rendering, mobile menu navigation through Account and My Tasks, and the existing project/task lifecycle. The combined backend suite still passed 34 HTTP checks, three membership overlaps and Member 2's original integration suite. The change is `IN_REVIEW`.

## Three-member integration on 2026-12-07

Integrated `origin/develop` at `6c1ee70` into `feature/task-management`, preserving Member 3 task APIs, UI and additive migrations. The application now mounts Member 2 projects, members and dashboard beside Member 1 authentication, accounts and administration. Shared navigation links Account, Projects, Members, Tasks, My Tasks and Dashboard. Validated project deep links survive sign-in.

Real concurrent API tests exposed a stale-snapshot assignment issue in the Member 2 removal transaction. Membership removal now obtains the same task/membership locks as task writes before reading, and uses Read Committed with a project row lock. Assignment validation and removal therefore serialize with fresh reads.

The combined suite passed 34 HTTP checks and three concurrent assignment/removal overlaps. Member 2's original integration suite passed against the merged compiled application and schema. Chrome passed shared login, project creation, membership addition, project-to-task links, task editing and assignment, dashboard counts and task links, My Tasks, filtering, mobile Kanban and deletion. Typecheck, lint, build, unit and migration checks passed. Application database deployment and AI remain pending.

## Combined delivery on 2026-12-07

The requester authorized completion of all Member 3 functions before a combined review and confirmed that the team has not started the shared AI functionality. M3-03 through M3-15 and M3-20 through M3-21 are `IN_REVIEW`. M3-16 through M3-19 await DEP-04 and remain `BLOCKED`.

The implementation covers owner edits/deletion/assignment, assigned-member status updates, priority/deadline editing, title search, combined filters, date sorting, My Tasks and keyboard-operated Kanban. The creation form is reused for editing and the status control is shared between details and Kanban. The root README and five-slide HTML presentation provide setup, checks and demo steps.

Writes recheck permissions and assignment eligibility inside transactions. Coarse task and membership locks protect data during membership removal and retry recognized deadlocks or serialization failures twice. These locks serialize task writes across projects and remain a throughput limitation for review.

New tasks have a database-generated creation timestamp. The additive migration preserves null for unknown historical creation dates. Null dates sort last and IDs break ties. The migration passed on disposable PostgreSQL. Application database deployment remains pending.

Tests, lint, typecheck and builds passed. The HTTP suite passed 26 assertions plus three assignment/removal overlaps. Chrome passed create/edit/assign/status, My Tasks, title filtering, mobile Kanban and delete confirmation. Earlier checkpoints below retain their original historical results.

## Current checkpoint

- Current task: Combined core Task Management delivery (`IN_REVIEW`).
- Latest review: The requester approved M3-02 and continuation of [M3-03](API_CONTRACT.md#m3-03-creation-contract) on 2026-12-07.
- Last completed task: `M3-02` — Project Task Details.
- Task details are reachable from the task list or directly at `/projects/:projectId/tasks/:taskId` after signing in through the shared session provider.
- Completed checkpoints: Phase 0 repository audit and Phase 1 persistent context.
- Phase 1 deliverables: root `AGENTS.md` and the seven Member 3 context documents.
- Checkpoint updates: `TASKS.md` and `PROGRESS.md` record the approval and the next task's status.

## Verification and known issues

Phase 0 verified the local branch and tracked structure, matching file trees for the audited refs, package and lockfile declarations, and the ignore behavior of the example credential paths. See the [test plan](TEST_PLAN.md#actual-verification-evidence) for commands, tooling gaps and execution status.

No Task Management behavior exists to validate on the baseline. Missing server setup, incomplete TypeScript lint coverage and credential paths outside ignore rules are recorded in the [test plan](TEST_PLAN.md#verification-commands) and [context](CONTEXT.md#business-and-configuration-constraints).

At the Phase 1 checkpoint, the checkout lacked approved project/task specifications, backend source, Prisma schema, and the shared authentication, permission and API integration points for `M3-01`.

The current branch now includes the Express entry point, JWT middleware, project read predicate and minimal Prisma schema. Server typecheck and build passed. A disposable PostgreSQL smoke test verified authentication and project isolation through a test-only route. See [actual verification evidence](TEST_PLAN.md#actual-verification-evidence). Functional Specification 02 remains a draft.

The task list route was verified over HTTP in the compiled application with disposable PostgreSQL. Checks covered response fields, sort order, deadlines, empty results, authentication, input validation and access revocation.

Earlier browser checks with intercepted API responses covered the read-only task list, responsive layouts, loading, empty results, expired and missing sessions, unavailable projects, and keyboard retry.

The 2026-12-07 M3-02 verification passed client and server typechecks and builds, scoped TypeScript lint, and 14 HTTP checks against PostgreSQL 19. See the [test plan](TEST_PLAN.md#actual-verification-evidence).

## Integration prerequisites at M3-02 review

At M3-02 review, the task branch exposed `App.authenticatedClient`. The next slice needed to mount the task routes alongside Member 1's Express routers and connect the task pages to `requestWithSession`.

M3-03 requires review of the create contract and Member 2's shared Task schema. The current integration baseline lacks `description` and `assigneeId`. The draft specification and the candidate project branches provide inputs for review under [D-01 through D-06](DECISIONS.md#pending-approval).

## Approved continuation on 2026-12-07

The requester approved M3-02 and continuation of M3-03. Work proceeds in a writable Codex checkout because the original D: repository is read-only in this session.

The integration imports Member 1's authentication and administration files from cached origin/develop at 0e0eb07. Task pages use AuthProvider.requestWithSession and the existing authentication middleware. Account navigation links to the task workspace. Client and server typechecks and builds passed, and scoped TypeScript lint passed. Live PostgreSQL and browser verification remain pending in this session.

## M3-03 implementation checkpoint

M3-02 is DONE following the requester's approval. M3-03 is IN_REVIEW. The task creation API and form, eligible-assignee options, description rendering and additive schema proposal are implemented.

The shared session integration has a local commit. The creation feature is recorded in a separate local commit. Both commits exist in the writable Codex checkout. The D: checkout remains at 6b68c7f because this session cannot write there.

Nine automated tests pass using the actual validators, service and controller with database calls replaced by fixtures. Client and server typechecks and builds pass. The task source lint and a strict typecheck of the test file pass. Prisma generation and schema validation pass. The additive SQL was executed successfully using the standalone PostgreSQL 19 backend against the disposable test cluster.

Live HTTP, Prisma-backed creation, membership-removal races and browser interaction remain unverified. The PostgreSQL loopback connection fails with Windows permission error 10013. No application database was migrated. The schema proposal requires Member 2 migration coordination before deployment. M3-04 and subsequent slices retain their backlog status.

The integrated login preserves validated internal task deep links through reauthentication. A regression test rejects external and malformed return paths. The source changes to Member 1's AuthPage and AccountLayout are limited to the return destination and task navigation integration.

The default client lint command fails because jiti is absent. The scoped checks use the native TypeScript configuration flag and pass. M3-03 remains IN_REVIEW until the shared migration, live persistence, HTTP and browser checks pass.

## Database owner authorization and repair on 2026-12-07

The requester confirmed ownership of database work and authorized resolution of the outstanding database and verification issues. Database coordination approval is satisfied for this continuation.

The shared schema and the two existing migrations were imported from cached Member 2 migration commit c2de0e4. A third migration adds the nullable task description. The previous task-creation.sql proposal is superseded by this coordinated migration history.

The root npm test, npm run lint, npm run typecheck and npm run build commands pass. npm run test:db passes against PostgreSQL 19 standalone mode, with legacy fixtures inserted before the membership migration. Checks cover preserved tasks and memberships, owner membership backfill, assignee foreign keys, task description preservation, sequential membership-removal assignment clearing and project cascade isolation. This does not verify concurrent transactions.

A read-only connection probe loaded the application database configuration without displaying its contents and failed with a connection initialization error. A filesystem probe opened the original Git index for writing without changing its contents and was denied. No application migration or original-checkout update was possible. These are execution-environment restrictions, separate from the database-owner authorization already received. Live HTTP, Prisma-backed persistence and browser verification remain pending.

## M3-03 integration verification on 2026-12-07

The development server proxies `/api` so the shared authentication and task pages can reach Express. Both task creation paths acquire locks in the same order to avoid a lock cycle between assigned and unassigned creation.

Test, migration checks, lint, typecheck, build, Prisma generation and schema validation passed. Twenty-four HTTP checks and a Chrome smoke test passed against an isolated PostgreSQL 19 database. The [test plan](TEST_PLAN.md#live-m3-03-verification-on-2026-12-07) records the verified behavior. The application database was not changed. Concurrent membership removal remains an integration review item. M3-03 remains `IN_REVIEW`.
