# Member 3 test plan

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

For future runs record the task ID, branch or commit, date, command, outcome and actionable failure or blocker.
