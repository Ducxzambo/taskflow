# Member 3 progress

## Current checkpoint

- Current task: `M3-01` — Project Task List (`BLOCKED` on connection to the shared session provider).
- Latest review: The requester approved the [M3-01 read-only proposal](API_CONTRACT.md#m3-01-project-task-list-proposal) on 2026-12-02.
- Backend prerequisites: `IN_REVIEW`. The requester authorized the scoped Member 1 and Member 2 work for this slice.
- Task list API: `IN_REVIEW`. The server now exposes `GET /api/projects/{projectId}/tasks` through the shared router.
- Task list UI: `IN_REVIEW`. The requester approved the read-only table based on the Recent tasks panel in the Project Atlas Figma prototype. The page is routed at `/projects/:projectId/tasks`.
- Last completed task: `M3-00` — Persistent Project Context, approved on 2026-12-02 on `docs/member-3-context`.
- Completed checkpoints: Phase 0 repository audit and Phase 1 persistent context.
- Phase 1 deliverables: root `AGENTS.md` and the seven Member 3 context documents.
- Checkpoint updates: `TASKS.md` and `PROGRESS.md` record the approval and the next task's status.

## Verification and known issues

Phase 0 verified the local branch and tracked structure, matching file trees for the audited refs, package and lockfile declarations, and the ignore behavior of the example credential paths. See the [test plan](TEST_PLAN.md#actual-verification-evidence) for commands, tooling gaps and execution status.

No Task Management behavior exists to validate on the baseline. Missing server setup, incomplete TypeScript lint coverage and credential paths outside ignore rules are recorded in the [test plan](TEST_PLAN.md#verification-commands) and [context](CONTEXT.md#business-and-configuration-constraints).

At the Phase 1 checkpoint, the checkout lacked approved project/task specifications, backend source, Prisma schema, and the shared authentication, permission and API integration points for `M3-01`.

The current branch now includes the Express entry point, JWT middleware, project read predicate and minimal Prisma schema. Server typecheck and build passed. A disposable PostgreSQL smoke test verified authentication and project isolation through a test-only route. See [actual verification evidence](TEST_PLAN.md#actual-verification-evidence). Functional Specification 02 remains a draft.

The task list route was verified over HTTP in the compiled application with disposable PostgreSQL. Checks covered response fields, sort order, deadlines, empty results, authentication, input validation and access revocation.

Client typecheck and build passed. Browser checks with intercepted API responses covered the read-only table, 1440px to 320px viewports, loading, empty results, expired and missing sessions, unavailable projects, and keyboard retry. The scoped TypeScript and React Hooks lint passed. The repository's client lint command still has no TS/TSX file selector.

## Recommended next task

Review the task list API and UI. Connect the shared session's authenticated Axios instance to `App` and verify the complete flow against the deployed schema. The shared migration plan remains pending. See the [review checklist](DECISIONS.md#m3-01-approval-checklist).
