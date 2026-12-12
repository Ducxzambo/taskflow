
# Member 1 progress

Last updated: 2026-12-12

## Shared AI provider

- TV1-AI-01 is IN_REVIEW on `feature/ai-provider`, based on develop `e5c377a`. The backend service and synthetic smoke command are available for TV2/TV3 integration.
- Offline smoke, 13 provider tests, 14 existing tests, PostgreSQL, HTTP, Chrome, typecheck, lint and build passed. The requester ran the live synthetic smoke twice in the AI worktree on 2026-12-12. The first run returned `timeout`. The second run printed `AI smoke: Gemini passed`. Live connectivity is PASS on the second attempt. The first timeout has no confirmed cause. [Test evidence](TEST_PLAN.md#tv1-ai-01-shared-provider-verification)
- Member 2 owns the Project AI consumer and Member 3 owns the Task AI consumer. Both can start in mock mode using the [examples and configuration guide](API_CONTRACT.md#shared-gemini-provider-tv1-ai-01).

## Completed work

### Project foundation
- Prepared Node.js 22, PostgreSQL, Git and Postman.
- Installed client and server dependencies.
- Integrated the dependency patch from develop (PR #4).
- Client and server npm audits reported zero vulnerabilities.
- Configured local environment variables.
- Validated Prisma schema and generated Prisma Client 6.19.3.
- Passed backend typecheck and build.
- Started Express on port 5000.
- Verified Health API and unknown-route response.
- Initialized the taskflow_local database using bootstrap.sql.

### Member documentation
- Created seven Member 1 documentation files.
- Documentation merged into develop through PR #5.

### User registration
- Branch: feature/authentication
- Commit: ae87fb6
- Endpoint: POST /api/auth/register
- Implemented Zod input validation.
- Implemented password hashing using bcrypt.
- Implemented user creation using Prisma.
- Enforced USER role and ACTIVE account status.
- Implemented duplicate email handling.
- Implemented JSON parsing error handling.
- Limited JSON request bodies to 16 KB.
- Excluded passwordHash from API responses.

## Register test results

| Test case | Expected | Result |
| --- | --- | --- |
| Valid registration | 201 | PASS |
| Duplicate email | 409 | PASS |
| Invalid email | 400 | PASS |
| Short password | 400 | PASS |
| Unauthorized ADMIN role | 400 | PASS |
| Invalid JSON | 400 | PASS |
| Oversized request body | 413 | PASS |
| Stored bcrypt hash format | 60 characters, $2b$ prefix | PASS |

Backend typecheck and build: PASS.

### User login

- Endpoint: `POST /api/auth/login` on `feature/authentication`.
- Validates credentials with Zod, verifies passwords with bcrypt and rejects inactive accounts. Unknown email, incorrect password and locked accounts return the same `401` response.
- Issues an HS256 JWT with a string user ID in `sub` and a one-hour lifetime. The response includes the token and the safe user fields.
- Passed 10 Login checks, eight Register regression checks, `npm run typecheck`, `npm run build` and `git diff --check`. See [test evidence](TEST_PLAN.md#local-auth-verification).
- Verified the Login JWT through the existing authentication middleware. The isolated test account was restored to `ACTIVE` and logged in successfully again.

### Current user

- Implemented `GET /api/auth/me` with the existing `authenticate` middleware and `request.auth.userId`.
- Prisma reads the active user by the authenticated ID and selects `id`, `fullName`, `email`, `role` and `status`.
- Passed all 28 runtime checks on `taskflow_local`: 10 current-user, 10 Login regression and eight Register regression checks. Backend typecheck, build and `git diff --check` passed. See [current-user verification](TEST_PLAN.md#current-user-verification).
- Verified that the endpoint returns the token subject's profile when the request supplies a different user ID. The isolated account was restored to `ACTIVE` and the original token worked again.

### Stateless logout

- Implemented `POST /api/auth/logout` with the existing `authenticate` middleware. A valid token for an `ACTIVE` user receives `204 No Content` with an empty response body.
- Passed all 37 runtime checks on `taskflow_local`: nine Logout checks and the full 28-case Register, Login and current-user regression suite. Backend typecheck, build and `git diff --check` passed. See [Logout verification](TEST_PLAN.md#logout-verification).
- An unexpired JWT remained usable after Logout. The endpoint acknowledges the request without server-side token revocation. The frontend must clear the stored token and authentication state on logout.

### Authentication security hardening

- Added fixed-window limits by connection IP for Register (10 requests per 15 minutes) and Login (10 per five minutes). A throttled request receives `429` with `Retry-After`. Each process retains at most 4,096 counters per route and preserves live counters at capacity.
- Applied `Cache-Control: no-store` to Auth router responses. Unsupported JSON charsets and content encodings return `415`.
- Passed 17/17 hardening checks, 37/37 authentication regression checks, backend typecheck, build and whitespace checks. See [hardening verification](TEST_PLAN.md#authentication-hardening-verification).
- The latest full npm audit reported two low-severity findings in the server and 13 low-severity findings in the client. Both production-only audits reported zero findings.

### Authentication frontend

- Implemented Login, Register and a protected read-only Account page on `feature/authentication-frontend` using the team lead's Figma reference image. The requester reviewed and approved all three screens.
- React Router, Auth Context and Axios connect to the real Register, Login, Current User and Logout endpoints. Axios requests reach the local backend through the Vite development proxy. The MVP stores the JWT in `sessionStorage` and checks `/auth/me` after a reload.
- Chrome verified registration, login, protected routing, session restore, session expiry, online and offline logout, and feedback for API and connection errors against `taskflow_local`. Desktop and mobile screenshots were captured. See [frontend verification](TEST_PLAN.md#frontend-authentication-verification).
- Client typecheck, build and `git diff --check` passed. ESLint reported zero errors and warnings in a scoped check of nine TypeScript/TSX files. The default lint script remains limited by its existing config loader and file patterns.

### Self-service profile and password

- Implemented `PATCH /api/users/me` and `PATCH /api/users/me/password` with the authenticated caller ID and active-account checks. Profile writes accept `fullName` only and return the safe user DTO.
- Password changes verify the current bcrypt hash, reject reuse and condition the write on the original hash and active state. The endpoint is limited to five requests per 15 minutes per connection IP. Both User routes apply `Cache-Control: no-store` and a 16 KB JSON limit.
- Extended the approved Account page with profile editing and an account security card. A successful password change clears the current browser session and redirects to Login. An already issued unexpired JWT remains usable while its account is active under the stateless policy.
- Verified the real Express and PostgreSQL flow in Chrome, including simultaneous writes returning one 204 and one 409. All 37 Auth regression cases and 17 hardening checks passed. Client and server typecheck and build passed. Scoped client ESLint reported zero errors and warnings across 11 TypeScript/TSX files. See [profile and password verification](TEST_PLAN.md#profile-and-password-verification).

### Admin Project Management

- Implemented `GET /api/admin/projects` and `GET /api/admin/projects/:id` on `feature/authentication-frontend`. Both require an active ADMIN account and use PostgreSQL data for project owners, membership and task counts, task status, deadlines and progress.
- Added Admin list and detail screens with project name search, 20-item pagination, statistics and responsive layouts. Verified 14/14 API and PostgreSQL checks and 7/7 Chrome checks. All 37 authentication regression and 17 hardening checks, client and server typecheck and build, and `git diff --check` passed.
- The requester withdrew D16, restored Admin project deletion to scope and approved confirmed hard deletion. The Admin detail page now offers a confirmation dialog with the project name, membership count and task count. On success, the list reloads the current search and all four statistics.
- `DELETE /api/admin/projects/:id` rechecks and locks the acting account in the deletion transaction, verifies the actual database dependencies and deletes only the chosen project. Local checks verified both cascades, rollback, simultaneous requests and preservation of user accounts and unrelated project data. The checked-in Prisma schema omits explicit cascade actions, and this branch has no checked-in Prisma migrations. Confirm the schema and downstream dependencies with Members 2 and 3 before deploying deletion to another environment.
- The requester approved the complete local implementation and results on 2026-12-06. Deletion verification passed 10 API/PostgreSQL checks and six Chrome checks. See [project management verification](TEST_PLAN.md#admin-project-management-verification).

## Current status

- TV1-SETUP-01: IN_PROGRESS
- TV1-AUTH-01: IN_PROGRESS
- TV1-AUTH-02: IN_REVIEW. The approved guards protect the Admin User routes. Project/Task integration remains pending.
- TV1-AUTH-03: IN_REVIEW. Demo screens and Admin role-aware routing are verified. Shared module integration is pending.
- Registration: implemented, tested and committed locally.
- Login: implemented, tested and approved on 2026-12-06.
- Current user: implemented, tested and approved on 2026-12-06.
- Logout: MVP backend implementation and local test results approved on 2026-12-06.
- Authentication security hardening: implemented, tested and approved on 2026-12-06.
- TV1-USER-01: DONE. Backend, Account UI and local verification approved on 2026-12-06.
- TV1-ADMIN-01: DONE. The requester signed in as ADMIN, verified the Admin User UI and approved implementation and test results on 2026-12-06.
- TV1-ADMIN-02: DONE. Local implementation and verification approved. Deployment schema alignment remains part of integration.

## Open issues

- The default client lint script requires a TypeScript config loader and its JS/JSX pattern excludes the TypeScript client. The Auth files were checked separately with the installed TypeScript ESLint parser and React rules.
- Coordinate database schema and migration management with Member 2.
- Root node_modules and bootstrap.sql remain untracked.
- Review limiter behavior before deploying with a reverse proxy or multiple processes. The demo limiter is scoped to a process and the immediate connection peer.
- Confirm the final API contract with the team.

## Next actions

1. Obtain team agreement on the authentication API contract and complete the remaining integration acceptance checks for `TV1-AUTH-01`.
2. Coordinate role-aware frontend routes and shared Project/Task integration under `TV1-AUTH-03`.
3. Coordinate deployment foreign-key and dependency checks with the Project and Task owners before enabling Admin deletion outside the verified local database.

## Review record

Registration commit: ae87fb6
Commit message: feat(auth): implement user registration
Eight manual registration checks passed.

The requester approved the Login implementation and test results on 2026-12-06 and authorized separate source and documentation commits. Authentication backend remains `IN_PROGRESS`.

The requester approved the current-user implementation and all 28 test results on 2026-12-06 and authorized separate source and documentation commits.

The requester approved the MVP Logout implementation and all 37 test results on 2026-12-06 and authorized separate source and documentation commits. The shared authentication contract remains in draft for team review.

The requester approved the authentication hardening implementation and test results on 2026-12-06 and authorized separate source and documentation commits. The existing local demo credentials and `.env` were retained as recorded in [decision D11](DECISIONS.md).

The requester directly reviewed and approved the Login, Register and Account screens on 2026-12-06 and authorized separate frontend source and documentation commits.

The requester approved the self-service profile and password implementation and verification on 2026-12-06 and authorized separate source and documentation commits.

The requester approved the database-backed authorization middleware and browser guard on 2026-12-06 and authorized separate source and documentation commits. The same JWT returned 403 as a regular user, 200 after promotion, 403 after demotion and 401 after locking. The test fixture was restored to `USER` and `ACTIVE`. See [authorization verification](TEST_PLAN.md#admin-authorization-verification).

Admin User Management on `feature/authentication-frontend` now includes search by name/email, role and status filters, 20-row pagination, database statistics and confirmation for role/status changes. Mutations recheck the actor inside a serializable transaction. The last two active administrators were unable to remove both privileges in a concurrent test. The requester verified the real Admin UI using the designated local demo account. See [Admin User verification](TEST_PLAN.md#admin-user-management-verification).
