
# Member 1 progress

Last updated: 2026-12-16

## TV1-SESSION-01 cross-tab sessions

The cross-tab fix is in review on `fix/cross-tab-session` from `develop` at `b44fd4e`. Password and Google sign-in establish the same host-only session cookie. The browser restores its user through `/api/auth/me` and rechecks on tab signals and focus. The original one-hour JWT, database AuthSession, role checks and project boundaries are used for both cookie and existing Bearer credentials.

Browser writes and session-issuing routes now verify the configured origin and the application request header. The rollout changes the sign-in response and requires one new sign-in in browsers still using the previous tab-scoped token. The release has no schema or data changes. It awaits review before Render deployment. See the [cookie contract](API_CONTRACT.md#tv1-session-01-cookie-and-csrf-contract) and [regression evidence](TEST_PLAN.md#tv1-session-01-cross-tab-cookie-verification).

## TV1-DEPLOY-01 demo deployment

Release source `ed43c6d` from PR #21 is live at [TaskFlow](https://taskflow-demo-b1vb.onrender.com). Render runs one Free Node 22.23.5 web service in Singapore. Supabase project `taskflow-demo` hosts all 12 applied Prisma migrations in the private `taskflow` schema and the private `taskflow-attachments` bucket. The requester confirmed team approval for the TV3 storage integration.

The release passed the production build, lint, Prisma generation, 52 unit tests, migration regression and 529 HTTP assertions against disposable PostgreSQL. On Render, Chrome rendered the public login page and the database health endpoint returned 200. Synthetic users exercised password login, project membership, assigned task updates, outsider denial and Gemini suggestions. An authorized download returned identical PDF bytes after redeploying the same SHA. The requester confirmed production Google sign-in, Profile, Email Verified and Sessions. The sign-in security, registration verification and password reset emails arrived in Spam. The requester completed registration, confirmed that production rejected the old password after recovery and signed in with the new password. The database recorded consumption of both actions, revocation of the pre-reset session and an active post-reset session.

With requester approval, the first production Admin was assigned to the designated active, email-verified account. The requester confirmed the Administrator role, Administration section and All projects view. The acceptance-test account remains a regular user. The public Admin APIs returned 401 without a session.

The recovery rehearsal restored a PostgreSQL 17 checkpoint and its matching synthetic object copy to fresh local targets. The migration history, project/task relationships and attachment digest matched. PR #21 is ready for review and awaits the team lead's merge into `develop`. The Render service remains pinned to the tested release.

See the [production test evidence](TEST_PLAN.md#tv1-deploy-01-production-verification) and the [deployment procedure](DEPLOYMENT.md).

## TV1-AUTH-05 form guidance and validation

`IN_REVIEW` on `fix/tv1-auth-validation-guidance` from `14aee24` in the separate `taskflow-tv1-auth05` worktree. The requester approved the optional field names on Profile validation errors. No schema, migration, mail or task behavior changed.

- In `client/src/features/auth/`, `AuthPage.tsx`, `VerifyEmailPage.tsx`, `PasswordRecoveryPage.tsx` and `AccountForms.tsx` now show guidance below the seven missing inputs. Field errors follow edits after the first submit attempt. The first invalid field gets focus.
- `authFormValidation.ts` and `auth.css` support a shared password checklist with pending and met states. Verification, reset and change follow the eight-character minimum and 72 UTF-8 byte maximum. Change also checks for reuse. Login follows its own Zod email rule. Other email requests keep the 254-character cap.
- `server/src/controllers/userController.ts` and `client/src/features/auth/userApi.ts` expose and interpret only editable field names on a rejected profile update. AccountForms maps them in form order. Login failures retain generic feedback. See the [Profile contract](API_CONTRACT.md#get-apiusersme-and-patch-apiusersme).
- `server/test/authFormValidation.test.ts`, `server/scripts/testTaskHttp.ts` and `server/scripts/taskBrowser.ts` cover the validator boundaries, API responses and desktop/mobile behavior. [Test commands and evidence](TEST_PLAN.md#tv1-auth-05-form-guidance-and-validation) record 49 unit tests and 531 HTTP assertions. Review and acceptance remain pending.

## Member 1 scope review on 2026-12-12

The [backlog](TASKS.md) has 23 top-level entries. The roadmap also names two conditional or proposed items outside that count. Status reflects recorded review approval. Successful regression alone does not close a task.

| Status | Items and scope |
| --- | --- |
| DONE (3) | TV1-USER-01 original self-service profile/password, TV1-ADMIN-01 account management, TV1-ADMIN-02 project oversight. Later extensions have their own review records. |
| IN_REVIEW (14) | TV1-AUTH-02 authorization infrastructure, TV1-AUTH-03 protected UI, TV1-AUTH-04 field validation, TV1-RBAC-01 system permission audit, TV1-SESSION-01 session management, TV1-AUTH-GOOGLE, TV1-MAIL-01 transport, TV1-MAIL-02 security notices, TV1-VERIFY-01 registration verification, TV1-RECOVERY-01 password recovery, TV1-USER-02 private profile fields, TV1-ADMIN-03 owner-only project deletion, TV1-ADMIN-04 Admin account safeguards, TV1-TEST-01 integration testing. |
| IN_PROGRESS (2) | TV1-SETUP-01 has working builds and an isolated test environment; application migration history needs reconciliation. TV1-AUTH-01 has approved login, current user, original logout and hardening work; the parent authentication contract awaits team acceptance. |
| PROPOSED (4) | TV1-DOC-01 has all seven TV1 context files, with formal review still open. TV1-DOC-02 is the full implementation guide, TV1-AI-01 the shared AI provider and TV1-DEPLOY-01 public deployment. These three deliverables have no completed implementation recorded. |
| Roadmap only | TV1-AUDIT-01 durable login/security history is unimplemented and needs a retention policy. TV1-MFA-01 TOTP and recovery codes are conditional and unimplemented. |

**Cross-member work.** TV2 owns Project membership role storage, role APIs and reconciliation of the populated application's migration history. The last application audit found ten pending migrations and no Prisma history; this review used disposable databases and the existing test cluster. TV3 owns Task permission enforcement for MANAGER, submission/activity/Kanban work and assignment/cancellation email triggers. The mail templates exist; no Task producer calls them on this branch. TV3 owns the README correction on Admin Project deletion. TV2 owns the dashboard redesign. TV1 provides identity, mail delivery and cross-module regression; Project and Task routes already consume the shared authentication infrastructure. Final integration acceptance remains open. The implementation guide needs TV2/TV3 input; AI provider selection and deployment depend on the agreed project milestones.

**Release evidence.** Live Gmail functional flows and Google first/returning sign-in, collision and revocation were observed. The operator also confirmed the Google error while locked. The live callback's internal cause cannot be recovered from its generic 401. The valid-identity lock regression passed. Immediately after unlock, #2 had zero active sessions. A subsequent sign-in at 21:53 ICT created one active session on the same verified account. Remaining mailbox and browser evidence is recorded per event in the [test plan](TEST_PLAN.md#live-gmail-readiness-on-2026-12-12). No feature or schema changes were made for this review.

## Shared AI provider

- TV1-AI-01 is IN_REVIEW on `feature/ai-provider`, updated with develop `f80d09a`. The backend service and synthetic smoke command are available for TV2/TV3 integration.
- Offline smoke, 13 provider tests, 14 existing tests, PostgreSQL, HTTP, Chrome, typecheck, lint and build passed. The requester ran the live synthetic smoke twice in the AI worktree on 2026-12-12. The first run returned `timeout`. The second run printed `AI smoke: Gemini passed`. Live connectivity is PASS on the second attempt. The first timeout has no confirmed cause. [Test evidence](TEST_PLAN.md#tv1-ai-01-shared-provider-verification)
- Member 2 owns the Project AI consumer and Member 3 owns the Task AI consumer. Both can start in mock mode using the [examples and configuration guide](API_CONTRACT.md#shared-gemini-provider-tv1-ai-01).

## Proposed pull request into develop

The preparation fetch found new work on TV3's separate `feature/task-management` branch, including English localization, Task submissions and activity filters. At this check the PR base `develop` still pointed to `e5c377a`. Before combining those two feature branches, reconcile their overlapping Auth/Admin UI, shared routes and test fixtures, and retain both sets of migrations. TV3's `20261208000000_task_submissions_storage` and TV1's `20261208000000_user_profile` have distinct directory names with the same timestamp prefix. Verify their combined migration order on a disposable database when both sets are present.

**Branch snapshot, 2026-12-12.** A read-only remote ref check confirmed `develop` at `e5c377a`, matching local `HEAD`. The remote had no `fix/authentication-administration` branch. The index was empty. The intended PR contains 49 tracked-file changes (including the removed Admin delete dialog) and 30 new files: eight client assets/components/helpers and 22 server files, including four new migrations. The six earlier migrations are unchanged. The root dependency cache, the unrelated untracked `server/prisma/bootstrap.sql`, private dotenv settings and ignored staging/test artifacts are outside the PR.

| Proposed commit | Contents |
| --- | --- |
| `feat(mail): add dedicated Gmail delivery for TaskFlow` | Gmail transport, templates, bounded/deduplicated Email Service, its configuration and sample variables, smoke script, package script and mail unit tests. |
| `feat(auth): integrate account security, private profiles and admin safeguards` | The four Prisma migrations with their matching schema, session-bound JWT middleware, Google and password authentication, verification, recovery and post-commit notices. Include private profile fields, Admin account and Project restrictions, Vietnamese client forms, session dialog, Google asset, routes, no-referrer policy and associated HTTP, migration, browser and TV2 integration tests. Keep the shared module imports and combined test fixtures together. |
| `docs(tv1): record authentication contracts and integration evidence` | The six changed Member 1 documents: context, decisions, contract, backlog, progress and tests. |

**Review and delivery order.** With authorization, stage explicit paths and split the sample configuration by commit. Inspect the staged path list and diff, ensure new modules and migration files are present, and run whitespace checks. Verify the committed candidate in a fresh checkout with Prisma Client generated from the new schema, unit and migration tests, browser integration, typechecks, lint and builds. Recheck the remote base. Push only `fix/authentication-administration`, then open a PR with base `develop`, head `fix/authentication-administration` and title **Integrate TaskFlow authentication and administration updates**. Include the evidence and rollout dependency below. TV2 reviews schema and TV2 test changes. TV3 reviews shared HTTP/browser test coverage and the workspace deletion contract. No merge is part of this plan.

**Integration findings.** Project and Task production modules keep their existing Bearer-token interface. Existing tokens without a session ID require a new login. Registration clients that previously expected 201 must request verification (202), confirm it (204), then log in; the updated TV2 fixture exercises this contract without real mail. Admin project deletion through the former route returns 404; workspace owner deletion remains available. The combined integration rerun passed 377 HTTP assertions, three membership overlaps and the TV2 suite on disposable PostgreSQL. The previous Chrome run passed 379 assertions. No failing cross-module behavior was observed in those runs.

The actual rollout blocker is the populated development database: this review reconfirmed users and projects but found no Prisma history or session/action-token tables. TV2 must reconcile the baseline against a copy before deploying the migration chain to that database. This blocks running the integrated backend there; it does not prevent opening or reviewing the code PR. Project MANAGER storage/enforcement and Task assignment/cancellation email producers affect their respective future TV2/TV3 features. Neither is a prerequisite for the existing authentication paths. TV3's README reference to Admin deletion needs alignment.

## Live Gmail readiness on 2026-12-12

The operator confirmed registration and verification, new sign-in notices, individual and bulk revocation notices, password change, reset and completion notices, and login using the new password. The session confirmation dialog passed the operator's browser retest. Staging logged successful mutations and Gmail acceptance for each mail event. The successful login after reset is operator-reported; it is absent from the retained log segment. [Live evidence](TEST_PLAN.md#live-gmail-readiness-on-2026-12-12)

`TV1-AUTH-GOOGLE` is `IN_REVIEW`. The first and returning Google logins used user #2; the first notice reached Spam. Session B was revoked, a local email collision returned 409 without linking, and a Google callback while #2 was locked returned 401. The temporary lock was removed immediately after the attempt. The subsequent callback returned 200; the third stored session was created at 21:53 ICT. The operator confirmed the corresponding notice in Spam. [Live test evidence](TEST_PLAN.md#google-sign-in-configuration-check)

`TV1-MAIL-02` remains `IN_REVIEW`. The operator reported Gmail acceptance and Inbox receipt of the sender smoke at 20:56 ICT on 2026-12-12 and confirmed correct Vietnamese text and HTML rendering. A separate loopback frontend and API are connected to a fresh PostgreSQL 17 test cluster with all ten existing migrations. Two back-to-back registration requests returned 202 and Gmail accepted one verification message. The operator confirmed one Inbox message at the designated address and reported account creation. The isolated API subsequently recorded verification completion (204), password sign-in (200) and one Gmail acceptance for the sign-in notice. The initial recovery request preceded activation and returned the generic 202 without sending. See the [live delivery checklist](TEST_PLAN.md#live-gmail-readiness-on-2026-12-12) for provider and receipt evidence for each operation.

## Account security email on 2026-12-11

`TV1-MAIL-02` is `IN_REVIEW`. Authentication now queues Vietnamese notices after a successful password change from Account, new password or Google sign-in, logout or explicit session revocation. The verified account address and scope-specific deduplication keys are selected on the server. Duplicate requests and expired or foreign sessions do not trigger a notice. Password recovery keeps its own completion notice.

Delivery failures are isolated from committed operations. No schema change or application database migration was needed. Live Gmail delivery requires the dedicated sender configuration. See the [security mail contract](API_CONTRACT.md#tv1-mail-02-account-security-notices) and [test evidence](TEST_PLAN.md#account-security-email-on-2026-12-11).

## Authentication integration audit on 2026-12-11

`TV1-TEST-01` is `IN_REVIEW`. The isolated React, Express and PostgreSQL suites passed. The browser runner now also exercises changing a password from the Account screen. It confirmed that revoking a different browser session retains the current one. The audit changes test coverage and documentation only.

The application database has existing data and no Prisma migration history. The read-only inspection found all ten migrations pending and confirmed that session and action-token tables are absent. The Google Sign-In and Gmail sender variables are unset in the inspected backend configuration. Live provider testing and application database rollout remain open. The reset-completion email was already wired at the audit. `TV1-MAIL-02` has since integrated the remaining security notices in its approved scope. See the [audit evidence and PR checklist](TEST_PLAN.md#authentication-integration-audit-on-2026-12-11) and [Gmail setup](API_CONTRACT.md#gmail-sender-configuration).

## Password recovery on 2026-12-11

`TV1-RECOVERY-01` is `IN_REVIEW`. Login links to the Vietnamese recovery request and reset pages. The backend reuses Email Service and purpose-bound action tokens, and atomically replaces the password, consumes the 15-minute link and revokes sessions and other recovery links. The completion notice is queued after commit.

Recovery is limited to active accounts with verified email and a local password. Existing login access is preserved. The schema and deployment configuration are unchanged. Gmail tests used simulated mail. See the [recovery contract](API_CONTRACT.md#tv1-recovery-01-password-recovery) and [test evidence](TEST_PLAN.md#password-recovery-on-2026-12-11).

## Email verification on 2026-12-08

`TV1-VERIFY-01` is `IN_REVIEW`. The requester approved email-only registration followed by one-time confirmation with a password chosen by the mailbox owner. The Vietnamese verification screen covers check-email instructions, resend, invalid, expired and used links, and successful activation. The owner-only profile displays verification status.

The backend stores purpose-specific digests and atomically activates one account. Registration and resend share per-address quota enforcement and return generic acceptance independently of Gmail. Legacy account access stays available without a backfill. New Google accounts are marked verified and active password or Google sessions still use the existing issuer. Deploy the additive migration and configure Gmail before rollout. The Password Reset workflow remains a separate task using the same purpose-scoped store. See the [verification contract](API_CONTRACT.md#tv1-verify-01-email-verification) and [test evidence](TEST_PLAN.md#email-verification-on-2026-12-08).

## Shared Gmail delivery on 2026-12-08

`TV1-MAIL-01` is `IN_REVIEW`. The backend has a Gmail API transport with a dedicated OAuth sender, bounded asynchronous delivery and duplicate suppression. Vietnamese HTML and plain text templates cover verification, password reset, password changes, security events, assignment and cancellation. The live sender smoke command targets only the configured mailbox.

No HTTP endpoints, account behavior, Task logic or database changes were needed. Live delivery requires the team-owned OAuth configuration. Start the prepared handoff with Email Verification, then Password Reset. See the [internal delivery contract](API_CONTRACT.md#tv1-mail-01-internal-email-delivery), [Gmail setup](API_CONTRACT.md#gmail-sender-configuration) and [verification evidence](TEST_PLAN.md#gmail-delivery-verification-on-2026-12-08).

## Google Sign-In on 2026-12-08

`TV1-AUTH-GOOGLE` is `IN_REVIEW`. Login and Register use the official Google brand asset and Vietnamese feedback for start, callback, cancellation and errors. The backend exchanges authorization codes using S256 PKCE, validates Google ID tokens and uses `googleSubject` as the local identity key. A matching email with another or an unlinked account returns a conflict and leaves that account intact. Successful Google sign-in issues a normal TaskFlow session.

Migration `20261208000200_google_sign_in` adds the unique nullable subject and allows a null password hash for Google-only accounts. Existing password accounts and sessions remain usable. The application migration and a live Google login are pending environment configuration. See [Google Cloud configuration](API_CONTRACT.md#google-cloud-configuration) and [isolated verification](TEST_PLAN.md#google-sign-in-verification-on-2026-12-08).

## Server-backed login sessions on 2026-12-08

`TV1-SESSION-01` is `IN_REVIEW`. TV2 approved `AuthSession` and migration `20261208000100_auth_sessions`. Successful password verification now creates a TaskFlow session and signs a JWT containing `sid`. The middleware checks ownership, expiry, revocation and active user state on every protected request. Logout revokes the current session. Account provides a Vietnamese session list with individual revocation and sign-out from all devices.

Password changes and account locking revoke all sessions in the same transaction. Login and Admin writes use matching user-row lock boundaries. The shared password writer is ready for and tested independently of the future public password-reset flow. Google Sign-In was added to the backlog with the same provider-neutral session issuer. Deploy the additive migration before switching the backend. Legacy JWTs require sign-in again. See [verification](TEST_PLAN.md#session-management-verification-on-2026-12-08).

## Admin account protection on 2026-12-08

`TV1-ADMIN-04` is `IN_REVIEW`. The Admin API rejects self-locking and peer Admin locking. It rejects Admin demotion through the role route and requires an active `USER` for promotion. The Admin UI reflects these rules and refreshes after a rejected change. User locking, User unlocking and recovery of previously locked Admin accounts remain available to active Admins. Direct and concurrent API checks and the Vietnamese browser error passed. See the [test evidence](TEST_PLAN.md#admin-account-protection-verification-on-2026-12-08).

The team lead approved the Project Manager role for delegated Task actions. TV2 and TV3 must approve schema and Task enforcement before implementation. At this checkpoint, the [AuthSession schema and revocation rules](API_CONTRACT.md#tv1-session-01-schema-and-revocation) were submitted for TV2 review.

## System RBAC and private profile implementation on 2026-12-08

`TV1-RBAC-01` is `IN_REVIEW`. Admin Project list and detail previously checked the active Admin role before starting a separate data transaction. They now reuse the same actor-access policy as Admin User operations and check the current role and account status in the project-data snapshot. Direct requests confirm that regular users cannot exercise Admin operations and that demoted or locked accounts lose Admin access. The system roles remain `USER` and `ADMIN`. Project role design remains with TV2 and TV3 for approval.

`TV1-USER-02` is `IN_REVIEW`. Migration `20261208000000_user_profile` adds nullable phone, job title and bio. Self-service reads and writes scope data to the active caller, and login, Admin User and Project Member responses exclude the private fields. The Vietnamese profile form validates fields individually, sends only changed values and supports clearing optional fields. The application database migration is pending TV2 coordination. See the [verification results](TEST_PLAN.md#system-rbac-and-private-profile-verification-on-2026-12-08).

At this checkpoint, `TV1-SESSION-01` was proposed with a session table, JWT `sid` binding and a cutover for legacy JWTs.

## RBAC and Authentication planning on 2026-12-08

The requester shifted implementation priority to Role and Authentication. The [roadmap](TASKS.md#rbac-and-authentication-roadmap-for-team-review) records the inspected baseline, permission matrix, sequential tasks, database implications and ownership handoffs. The requester subsequently approved the system roles and authorized `TV1-RBAC-01`. The Project Manager scope and TV2 and TV3 enforcement boundaries still require approval.

The previous profile work separated personal details, account metadata and password controls in the Account interface before the priority change. The requester confirmed TV2 approval for nullable phone, job title and bio fields and later authorized finishing the profile alongside the system authorization review. The README wording correction stays with TV3 by the requester's direction. `TV1-AUTH-04` and `TV1-ADMIN-03` retain their review records.

The baseline passed `npm.cmd test` (14 tests), `npm.cmd run typecheck`, `npm.cmd run lint`, `npm.cmd run build` and `git diff --check`. `npm.cmd run test:integration` passed 137 HTTP checks, three membership-removal overlaps and the Member 2 integration suite on disposable PostgreSQL 17. The roadmap acceptance matrix covers future implementation checks.

## Owner-only project deletion on 2026-12-08

The requester approved `TV1-ADMIN-03`. Admin Project Management now exposes the project list and details through its existing read-only API. The Admin deletion action, confirmation dialog, client request, controller and service were removed. An authenticated active ADMIN who calls the former endpoint receives the API's standard 404. The existing workspace route allows deletion by the project owner, including an owner with the `ADMIN` system role.

The task is `IN_REVIEW`. The integration suite checks attempts against both routes, verifies that a rejected Admin request preserves project data and confirms the existing cascade through the workspace owner route. The Admin Project list and detail, Admin User management, and the Vietnamese Admin interface are covered in the [verification evidence](TEST_PLAN.md#owner-only-project-deletion-verification-on-2026-12-08).

## Post-review form validation on 2026-12-08

The requester approved `TV1-AUTH-04`. Login, Register, Edit Profile and Change Password use labelled inputs and Vietnamese field feedback. Custom validation distinguishes blank values from invalid values, associates feedback with the input and moves focus to the first field needing correction. The Register email conflict and Change Password field responses use the existing API statuses and messages. Failed authentication retains a generic credentials message. The four API routes independently validate inputs with Zod.

The task is `IN_REVIEW`. Typecheck, lint, build, unit tests, migration tests and combined HTTP tests passed. The targeted check passed 31 Chrome checks and 11 direct API checks. The combined browser smoke test also passed. See the [verification evidence](TEST_PLAN.md#post-review-form-validation-on-2026-12-08). The requester reported that the six committed migrations have yet to be applied to the application database. Inspect its schema and migration history with Member 2 before deploying, especially if existing tables were created outside Prisma migration history.

At this checkpoint, the Admin route permitted an active system administrator to delete another user's project. [Decision D18](DECISIONS.md) later retired the Admin route and kept the owner-scoped workspace route as the deletion path. Additional editable profile fields require an agreed field list, visibility and Member 2 coordination if storage changes.

Member 2 owns Project Member roles and both dashboard views. Member 1 provides system identity and coordinates permission tests, while Member 3 maps project roles to task actions. Member 3 owns Task cancellation, submissions, activity and Kanban. The current assignment inbox depends on its task and cascades on task deletion. Coordinate cancellation semantics, recipient selection and notification retention before adding that event. There is no mail transport in the current application. Member 1 can own backend mail delivery after the team chooses the provider and triggers. Member 2 coordinates persistent delivery state if approved, and Member 3 owns task-triggered events. Agree on the interface language and terminology across all three members for the remaining UI and form changes.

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

### Original stateless logout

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
- D17 originally approved Admin hard deletion with confirmation and dependency checks. D18 retired that action and endpoint on 2026-12-08.
- The requester approved the complete local implementation and results on 2026-12-06. Deletion verification passed 10 API/PostgreSQL checks and six Chrome checks. See [project management verification](TEST_PLAN.md#admin-project-management-verification).

## Earlier baseline status (December 6)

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
- TV1-ADMIN-02: DONE. Admin read capabilities were approved on 2026-12-06.
- TV1-ADMIN-03: IN_REVIEW. Project deletion is scoped to workspace owners under decision D18.

## Open issues

- The current client ESLint configuration covers TypeScript and TSX; the root lint command passed in the December 12 regression.
- Coordinate database schema and migration management with Member 2.
- Root node_modules and bootstrap.sql remain untracked.
- Review limiter behavior before deploying with a reverse proxy or multiple processes. The demo limiter is scoped to a process and the immediate connection peer.
- Confirm the final API contract with the team.

## Next actions

1. Obtain team agreement on the authentication API contract and complete the remaining integration acceptance checks for `TV1-AUTH-01`.
2. Coordinate role-aware frontend routes and shared Project/Task integration under `TV1-AUTH-03`.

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

## TV1-DOC-02 implementation guide draft (2026-12-13)

The [implementation guide](../IMPLEMENTATION_GUIDE.md) is IN_REVIEW. The documentation branch now includes PR #12 from develop `f80d09a` and identifies the separate source revisions for Authentication, AI and Task submissions. TV2 owns migration and project-permission sign-off. TV3 owns Task scope, UI and private-storage sign-off. A second member still needs to reproduce the guide on the integrated release.

TV1-DEPLOY-01 remains PROPOSED. The approved design uses one HTTPS origin for React and Express with Neon PostgreSQL. Chapter 6 records the Render Free checklist and storage alternatives. Public provisioning and testing await PR #13 integration and the team lead's release decision.
