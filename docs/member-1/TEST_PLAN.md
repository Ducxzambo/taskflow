# Member 1 test plan

Status: IN_PROGRESS. Local authentication, hardening and frontend browser evidence is recorded below. Run against a local test database with non-sensitive demo data, following team migration rules. Never reset shared data.

| ID | Scenario | Expected result | Result |
| --- | --- | --- | --- |
| S01 | Prisma validate/generate; server typecheck/build | Commands succeed | Backend typecheck and build PASS on 2026-12-06. Prisma setup is recorded in [progress](PROGRESS.md). |
| S02 | Client typecheck/build using actual scripts | Commands succeed | NOT RUN |
| S03 | GET /api/health, valid DB | 200 and database connected | NOT RUN |
| S04 | Request an unknown route | 404, safe error response | NOT RUN |
| A01 | Register valid/invalid/duplicate email; attempt ADMIN role | 201 USER; 400; 409; no privilege escalation | PASS, R01–R08 |
| A02 | Login correct/wrong credentials; LOCKED user | Token for valid active user; invalid/locked rejected | PASS, L01–L10 |
| A03 | /auth/me with valid, missing, malformed, expired, tampered or invalid-signature token | 200 safe user or 401 | PASS, M01-M10 |
| A04 | Lock a user who already has a valid token | Protected API immediately rejects locked user | PASS on `/auth/me`, M09-M10 |
| A05 | Logout and subsequent protected request | `204` after revocation and `401` for the former Bearer token | PASS. See [session management verification](#session-management-verification-on-2026-12-08). |
| U01 | Update own full name and reject forbidden fields | Safe profile returned, name persists and supplied identity or privileges cannot change | PASS in API and Chrome |
| U02 | Password verification, reuse, concurrency and authentication after change | Wrong or reused password rejected. One concurrent write succeeds. Old password fails and new password works. | PASS in API and Chrome |
| AD01 | USER calls an admin-protected route; ADMIN calls the same route | 403 for USER; ADMIN allowed per policy | PASS in the authorization harness and on the real Admin User routes. |
| AD02 | Admin self-lock/self-demote and valid user role change | Self-actions rejected; new role enforced | PASS in live Admin API and browser checks. |
| AD03 | Project deletion through Admin and workspace routes | Admin DELETE returns `404`. The workspace allows only the owner to delete, with the existing cascade. | PASS, `TV1-ADMIN-03` integration |
| I01 | User outside project accesses Project/Task | Denied by TV2/TV3 resource rules | NOT RUN |
| I02 | Auth/Profile/Admin UI loading, empty and error states | Correct states; responsive and usable | NOT RUN |
| SEC01 | Inspect response/logs and Git staging | No password hashes, tokens, secrets or .env staged | NOT RUN |
| SEC02 | Audit server and client dependencies | Record findings by severity and distinguish production dependencies | Full audits reported low findings only. Production-only audits reported zero findings. |
| SEC03 | Authentication hardening and full regression | Expected rate limits, safe response headers and parser errors with existing behavior preserved | PASS, 17 hardening checks and 37 regression cases |

## TV1-SESSION-01 cross-tab cookie verification

Tested `fix/cross-tab-session` on Windows with Node 22.23.5, PostgreSQL 17 disposable clusters and headless Chrome. The HTTP-only run used a configured HTTPS frontend origin to verify Secure headers. Chrome used the local HTTP Vite origin and a shared browser profile. Google HTTP coverage exchanged signed local fixtures and the browser suite exercised callback handling with a test cookie.

| Command | Result |
| --- | --- |
| `npm.cmd run build`, `npm.cmd run typecheck`, `npm.cmd run lint` | Passed. |
| `npm.cmd test` | 52 unit tests passed. |
| `npm.cmd run test:db` | Migration regression passed on disposable PostgreSQL. The release adds no migration. |
| `npm.cmd run test:http` | 551 HTTP assertions and three membership-removal overlaps passed, including 21 cookie checks, 37 signed Google checks, 38 verification checks, 40 recovery checks and 24 security mail checks. The original TV2 integration suite also passed. |
| `TASKFLOW_BROWSER_TEST=1` with `npm.cmd run test:integration` | 553 HTTP assertions, three membership-removal overlaps and TV2 integration passed. Chrome restored password and Google sessions in independent tabs, restored password login after reload, verified the JWT was inaccessible to browser scripts, and observed logout and all-session revocation from another tab. Browser checks also exercised Admin protection, Owner and Member task flows, password change, recovery and attachments. |

Cookie-authenticated requests retained Admin, Owner, Member and outsider access boundaries. Legacy Bearer requests were included in the same regression. The production health endpoint returned 200 during review. The new behavior still awaits the release review and a smoke test on the deployed origin.

## TV1-DEPLOY-01 production verification

Tested release `ed43c6d` at [TaskFlow](https://taskflow-demo-b1vb.onrender.com) on Render Free with Node 22.23.5 and Supabase PostgreSQL. All 12 migrations were applied to the private application schema. A second deployment used the same SHA to test attachment persistence.

| Check | Observed result |
| --- | --- |
| HTTPS, React and API | HTTP redirected to HTTPS with 301. Chrome rendered the public login form. Five direct React routes returned 200. Database health returned 200. Missing API and asset paths returned 404, with JSON on the API route. Anonymous project access returned 401. |
| Password login and project access | Three synthetic users signed in. The owner created a project, added a member and assigned a task. The member updated the task status. The outsider received 404. |
| Private attachments | The authorized owner and member downloaded a synthetic PDF. Outsider, anonymous and direct public bucket requests were denied. SHA-256 matched before and after redeploy with the original owner session. |
| Google Sign-In | The requester signed in on production and verified Profile, Email Verified and Sessions. An independent check confirmed the production callback, Secure cookie and navigation to Google's sign-in page. |
| Gmail sign-in notice | The requester confirmed the 09:07 production security email in Spam. |
| Gmail registration verification | The requester received the verification email in Spam, completed registration and signed in on production. Supabase recorded a verified account and consumption of the verification action at 09:15 ICT. |
| Gmail password recovery | The requester received the reset email in Spam, completed recovery, confirmed that production rejected the old password and signed in with the new password. Supabase recorded consumption of the reset action at 09:16 ICT. The one pre-reset session was revoked, zero pre-reset sessions remained active and a post-reset session was active. The disposable HTTP regression also passed for rejection of the previous password and old session tokens. |
| Render mail logs | The filtered application logs showed no matching verification or password-recovery failure warnings in the reviewed window. Request log searches returned no entries for the auth routes. Mailbox receipt was confirmed by the requester. |
| Production Admin | With explicit approval, the first Admin was assigned to the designated active, email-verified account. The requester confirmed the Administrator role, the Administration section and the All projects view. The acceptance-test account retained USER. Anonymous requests to both Admin APIs returned 401. |
| Gemini | The live task suggestion endpoint returned structured suggestions for a synthetic brief. |
| Restore rehearsal | Release `ed43c6d` remained live and the redeployed PDF digest had already matched. A separate PostgreSQL 17 rehearsal restored a synthetic `pg_dump` checkpoint and matching object copy into a fresh database and object directory. All 12 migration entries, owner/project/task/attachment metadata and PDF SHA-256 matched. The rehearsal used disposable fixtures. |

## Local auth verification

- Date and task: 2026-12-06, `TV1-AUTH-01`, local branch `feature/authentication`. Tested the Login working-tree changes based on `ff8b248`.
- Environment: Node.js HTTP harness on loopback against the built Express app and local PostgreSQL `taskflow_local`. The harness used a temporary signing key and an in-memory protected route with the existing `authenticate` middleware.
- Fixture: one account created by Register. Only that account was temporarily set to `LOCKED`. Its original `ACTIVE` status was verified after restoration, and a subsequent Login succeeded.
- `npm run typecheck` and `npm run build` in `server`, and `git diff --check` at the repository root: PASS.

### Register regression

| ID | Scenario | Expected | Actual | Result |
| --- | --- | --- | --- | --- |
| R01 | Valid registration | 201 with safe `ACTIVE` `USER` | 201 with expected role and status and no password fields | PASS |
| R02 | Duplicate email | 409 | 409 | PASS |
| R03 | Invalid email | 400 | 400 | PASS |
| R04 | Short password | 400 | 400 | PASS |
| R05 | Request includes `role: ADMIN` | 400 | 400 | PASS |
| R06 | Malformed JSON | 400 | 400 | PASS |
| R07 | Body above 16 KB | 413 | 413 for a 16,523-byte JSON body | PASS |
| R08 | Stored bcrypt format | 60 characters and `$2b$` prefix | Database predicate matched length, prefix and cost 12 | PASS |

### Login

| ID | Scenario | Expected | Actual | Result |
| --- | --- | --- | --- | --- |
| L01 | Valid credentials and normalized email | 200 with JWT and matching user | 200 with JWT and matching user | PASS |
| L02 | Wrong password | 401 | 401 with generic credentials error | PASS |
| L03 | Unknown email | 401 | 401 with the same generic credentials error | PASS |
| L04 | Invalid email syntax | 400 | 400 | PASS |
| L05 | Empty password | 400 | 400 | PASS |
| L06 | Response contains only safe user fields and token | No `password` or `passwordHash` | Both password fields absent | PASS |
| L07 | Correct password for locked account | 401 with no token | 401 with no token. Login returned 200 after restoration. | PASS |
| L08 | Malformed JSON | 400 | 400 with `Invalid JSON format` | PASS |
| L09 | Body above 16 KB | 413 | 413 for a 16,523-byte JSON body | PASS |
| L10 | Login JWT through `authenticate` | HS256, matching string `sub`, future `exp`, matching `request.auth.userId` for active user and 401 for locked or missing Bearer token | Claims matched. Active request returned 200 and the correct user ID. Locked and missing Bearer requests returned 401 with `WWW-Authenticate: Bearer`. | PASS |

## Current-user verification

- Date and task: 2026-12-06, `TV1-AUTH-01`, `feature/authentication`. Tested the current-user working-tree changes based on `01f3df4`.
- Result: **28/28 PASS**. This run covered 10 current-user checks and repeated all 10 [Login](#login) and eight [Register](#register-regression) checks.
- Environment: Node.js HTTP harness with a temporary signing key against the built Express app on loopback and local PostgreSQL `taskflow_local`. Requests used the actual `/api/auth/me` route.
- Fixture: Register created account A. The harness read only the ID of the earlier isolated account B for the client-supplied ID check. Only account A was temporarily locked. A database read confirmed that its original `ACTIVE` status was restored.
- `npm run typecheck` and `npm run build` in `server`, and `git diff --check` at the repository root: PASS.

| ID | Scenario | Expected | Actual | Result |
| --- | --- | --- | --- | --- |
| M01 | Valid Login JWT for A | 200 with A's profile | 200 with A's profile | PASS |
| M02 | A's token with B's ID in the query and header | 200 with A's profile | 200 with A's profile | PASS |
| M03 | Current-user response fields | Only `id`, `fullName`, `email`, `role` and `status` | Exactly the five expected fields. `password` and `passwordHash` absent. | PASS |
| M04 | Missing Bearer header | 401 with Bearer challenge | 401 with `WWW-Authenticate: Bearer` | PASS |
| M05 | Malformed token | 401 with Bearer challenge | 401 with `WWW-Authenticate: Bearer` | PASS |
| M06 | Expired token | 401 with Bearer challenge | 401 with `WWW-Authenticate: Bearer` | PASS |
| M07 | Tampered token | 401 with Bearer challenge | 401 with `WWW-Authenticate: Bearer` | PASS |
| M08 | Invalid token signature | 401 with Bearer challenge | 401 with `WWW-Authenticate: Bearer` | PASS |
| M09 | Previously valid token after the account is locked | 401 with Bearer challenge | 401 with `WWW-Authenticate: Bearer` | PASS |
| M10 | Original unexpired token after the account is restored | 200 with A's profile | 200 with A's profile | PASS |

| Repeated cases | Observed results in this run | Result |
| --- | --- | --- |
| R01-R08 | 201 for a safe `ACTIVE` `USER`, 409 for duplicate email, 400 for invalid email, short password, injected role and malformed JSON, 413 for a 16,521-byte body, and matching bcrypt format and cost in PostgreSQL. | 8/8 PASS |
| L01-L10 | 200 and a JWT for valid credentials, 401 for wrong password, unknown email and locked status, 400 for invalid email, empty password and malformed JSON, and 413 for a 16,521-byte body. Password fields were absent. HS256, string `sub` and future `exp` matched, and the JWT worked on `/auth/me`. Login returned 200 after restoring the fixture. | 10/10 PASS |

## Logout verification

These cases record the original stateless policy. [Server-backed session verification](#session-management-verification-on-2026-12-08) records the current behavior.

- Date and task: 2026-12-06, `TV1-AUTH-01`, `feature/authentication`. Tested the Logout working-tree changes based on `d088301`.
- Result: **37/37 PASS**. The Node.js HTTP harness used the built Express app on loopback with a temporary signing key and PostgreSQL `taskflow_local`. Only the newly registered test account was locked. A database read verified restoration to `ACTIVE`.
- `npm run typecheck` and `npm run build` in `server`, and `git diff --check` at the repository root: PASS.

| ID | Scenario | Expected | Actual | Result |
| --- | --- | --- | --- | --- |
| O01 | Logout with a valid JWT | 204, empty body | 204, zero response bytes | PASS |
| O02 | Logout without a Bearer token | 401 with Bearer challenge | 401 with `WWW-Authenticate: Bearer` | PASS |
| O03 | Logout with a malformed token | 401 with Bearer challenge | 401 with `WWW-Authenticate: Bearer` | PASS |
| O04 | Logout with an expired token | 401 with Bearer challenge | 401 with `WWW-Authenticate: Bearer` | PASS |
| O05 | Logout with a tampered token | 401 with Bearer challenge | 401 with `WWW-Authenticate: Bearer` | PASS |
| O06 | Logout with an invalid token signature | 401 with Bearer challenge | 401 with `WWW-Authenticate: Bearer` | PASS |
| O07 | Reuse the original unexpired JWT on `/auth/me` after Logout | 200 with the same active user | 200 with the same user | PASS |
| O08 | Logout with a previously valid JWT for a locked account | 401 with Bearer challenge | 401 with `WWW-Authenticate: Bearer` | PASS |
| O09 | Call `/auth/me` after the harness clears the client token | 401 with Bearer challenge | 401 with `WWW-Authenticate: Bearer` | PASS |

| Regression cases repeated in this run | Actual | Result |
| --- | --- | --- |
| [R01-R08](#register-regression) | Safe `ACTIVE` `USER` on 201. Duplicate email returned 409. Invalid email, short password, injected role and malformed JSON returned 400. A 16,521-byte body returned 413. The stored bcrypt format and cost matched. | 8/8 PASS |
| [L01-L10](#login) | Valid Login returned 200 and a compatible JWT. Incorrect credentials and locked status returned 401. Invalid input and malformed JSON returned 400. A 16,521-byte body returned 413. Password fields were absent and Login succeeded after restoration. | 10/10 PASS |
| [M01-M10](#current-user-verification) | The authenticated user and five safe fields matched even when the client supplied another user ID. Missing, malformed, expired, tampered, invalid-signature and locked-account tokens returned 401. The original JWT worked after `ACTIVE` was restored. | 10/10 PASS |

Logout acknowledges the request without revoking the JWT. O09 verifies a simulated client clearing its token. See [frontend verification](#frontend-authentication-verification) for the separate browser checks.

## Authentication hardening verification

- Date and task: 2026-12-06, `TV1-AUTH-01`, `feature/authentication`. Tested the hardening working-tree changes based on `30a239b`.
- Result: **17/17 hardening checks PASS and 37/37 authentication regression cases PASS**. See [Register](#register-regression), [Login](#login), [Current User](#current-user-verification) and [Logout](#logout-verification) for the 37 repeated scenarios.
- Environment: separate Node.js processes for hardening and regression, the built app on loopback, fake-clock middleware checks and PostgreSQL `taskflow_local` for regression. The regression account was restored to `ACTIVE`. Project and Task path checks used sibling test routes to verify middleware scope. Integrated Project and Task testing remains pending.
- Backend `npm run typecheck`, `npm run build` and repository whitespace checks: PASS.
- Full `npm audit`: server two low-severity findings, client 13 low-severity findings, with no moderate, high or critical findings. `npm audit --omit=dev`: zero findings for both server and client.

| ID | Scenario | Observed result | Result |
| --- | --- | --- | --- |
| H01 | Login quota and expiration boundary | Ten admitted, then 429 with `Retry-After: 300`. Request allowed exactly at expiry. | PASS |
| H02 | Register quota and expiration boundary | Ten admitted, then 429 with `Retry-After: 900`. Request allowed exactly at expiry. | PASS |
| H03 | Small counter table at capacity | New peer returned 429. A throttled peer stayed blocked and a tracked peer with quota remaining was admitted. | PASS |
| H04 | Expiry under capacity pressure | Reclaimed one expired slot. The other peer's unexpired counter remained in force. | PASS |
| H05 | Default counter capacity | Admitted 4,096 peers, rejected 100 extra peers with 429 and preserved the first peer's quota. | PASS |
| H06 | Peer address keying | IPv4 and IPv4-mapped addresses shared a quota. Changed forwarding data had no effect. A different peer got its own quota. | PASS |
| H07 | Login with unsupported charset | 415 with `no-store` and the expected error envelope. | PASS |
| H08 | Login with unsupported encoding | 415 with `no-store` and the expected error envelope. | PASS |
| H09 | Login with supported gzip | 400 from ordinary input validation after decoding. | PASS |
| H10 | Login rate limit before JSON parsing | The first ten requests reached existing handlers. The next oversized request got 429 with `Retry-After: 300`. | PASS |
| H11 | Forged forwarding headers in HTTP requests | Three different `X-Forwarded-For` values still received 429. | PASS |
| H12 | Register with unsupported charset | 415 with `no-store` and the expected error envelope. | PASS |
| H13 | Register with unsupported encoding | 415 with `no-store` and the expected error envelope. | PASS |
| H14 | Existing JSON parser responses | Malformed JSON returned 400 and oversized JSON returned 413. Both included `no-store`. | PASS |
| H15 | Independent Register quota | Register continued to handle requests with Login throttled, then returned 429 with `Retry-After: 900` at its own quota. | PASS |
| H16 | Route scope | Project and Task test routes and the live Health route returned 200 without Auth headers while the Auth probe remained throttled. | PASS |
| H-CACHE-REGRESSION | Auth cache header across regression | All 34 HTTP responses observed in the regression run included `Cache-Control: no-store`. | PASS |

## Frontend authentication verification

- Date and task: 2026-12-06, `TV1-AUTH-03`, `feature/authentication-frontend`, working-tree changes based on `f9d83ab`.
- Environment: Chrome via Playwright against the Vite development proxy and a local Express backend backed by PostgreSQL `taskflow_local`. The rate-limit check used an isolated backend instance. Desktop screenshots used 1440 × 900 and mobile screenshots used 390 × 844. The requester directly reviewed and approved Login, Register and Account.

| ID | Scenario | Observed result | Result |
| --- | --- | --- | --- |
| F01 | Anonymous visit to `/account` | The router redirected to `/login`. | PASS |
| F02 | Registration form validation and password visibility | Confirmation mismatch was shown. The password toggle changed the input visibility and restored masking. | PASS |
| F03 | Register through the real API | 201 created the test account. The browser moved to Login with a success notice and prefilled email. | PASS |
| F04 | Register the same email again | 409 was shown as an email already in use. | PASS |
| F05 | Invalid Login input and wrong password | Real 400 and 401 responses displayed the applicable feedback. | PASS |
| F06 | Sign in and open Account | 200 issued the session. The protected page showed the profile created by Register. | PASS |
| F07 | Reload the Account route in the same tab | `/api/auth/me` returned 200 and restored the signed-in view. | PASS |
| F08 | Online Logout and subsequent Account visit | Logout returned 204. The app cleared `sessionStorage` and redirected protected navigation to Login. | PASS |
| F09 | Connection failure during Login and Logout | Login displayed a connection error. Offline Logout still cleared the client session. | PASS |
| F10 | JWT expiry in the browser and invalid restored token | Advancing the browser clock expired the real Login JWT locally. A separate invalid stored token received 401 from `/auth/me` and was cleared. | PASS |
| F11 | Connection failure during session restoration | The UI offered retry and retained the token until the real retry returned 401. | PASS |
| F12 | Real Login throttling | 429 displayed the retry feedback. | PASS |
| F13 | Responsive views and runtime errors | Login, Register and Account were captured at desktop and mobile widths. The 390 px checks showed no horizontal overflow and the main browser suite recorded no uncaught runtime errors. | PASS |

### Client checks and ESLint limitation

| Command or check | Observed result |
| --- | --- |
| `npm run typecheck` and `npm run build` in `client` | PASS |
| `git diff --check` at the repository root | PASS, including a separate check of new Auth source files before staging |
| `npm run lint` in `client` | The existing TypeScript ESLint config requires the missing `jiti` loader in the default invocation. Node's native TypeScript loader reached the config, but its JS/JSX-only pattern did not match the client TypeScript files. |
| Scoped ESLint check for `client/src/**/*.ts`, `client/src/**/*.tsx` and `client/vite.config.ts` | PASS, nine files, zero errors and zero warnings with the installed TypeScript parser and React Hooks and React Refresh rules. The repository lint config was left as reviewed. |

## Profile and password verification

- Date and task: 2026-12-06, `TV1-USER-01`, `feature/authentication-frontend`, working-tree changes based on `44d2aa2`.
- Environment: Chrome and HTTP tests against built Express through a local Vite proxy and PostgreSQL `taskflow_local`. Used a dedicated test account and captured Account and form screenshots at 1440 × 900 and 390 × 844.

| Scenario | Observed result | Result |
| --- | --- | --- |
| Profile update and reload | 200 safe DTO. The updated name appeared immediately and persisted after reload. | PASS |
| Missing or invalid session, extra fields, client-supplied IDs | 401 with Bearer challenge, 400 for injected `id`, `email`, `role` and `status`, and writes remained scoped to the authenticated user. | PASS |
| JSON handling and headers | Malformed JSON returned 400, oversized JSON returned 413, unsupported encoding returned 415. User responses checked carried `no-store`. | PASS |
| Form validation and current-password verification | Invalid lengths and extra fields were rejected. Chrome verified password visibility and confirmation feedback. Incorrect current passwords and password reuse returned 400. | PASS |
| Password persistence and browser sign-out | 204 with empty body. Current tab cleared its session and redirected to Login. The old password returned 401 and the new password returned 200. Stored hash matched the bcrypt cost-12 format. | PASS |
| Concurrent change attempts | One 204 and one 409. Only the winning password logged in. | PASS |
| Password-change rate limit | Sixth authenticated request from the same peer returned 429 with `Retry-After`. Feedback appeared in Chrome. | PASS |
| Stateless token behavior | The original unexpired JWT still reached `/auth/me` with the same active user after changing the password. | PASS |
| Browser Auth flows | Existing Register, Login and Logout worked, and the Account guard redirected after logout. The tested browser run reported no uncaught errors. | PASS |

- Auth regression: **37/37 PASS**. Authentication hardening rerun: **17/17 PASS**.
- Client and server typecheck and build, `git diff --check`, and whitespace checks for new files: PASS. Scoped client ESLint: 11 TypeScript/TSX files, zero errors and warnings. See the [default lint limitation](#client-checks-and-eslint-limitation).

## Admin authorization verification

- Date and task: 2026-12-06, `TV1-AUTH-02`, `feature/authentication-frontend`, working-tree changes based on `012c6c4`.
- An isolated Express route ran `authenticate` followed by `requireAdmin` against PostgreSQL `taskflow_local`. Chrome loaded a test-only route composed with the real `AuthProvider` and `RequireAdmin`. The temporary test routes were removed after the run.
- Missing or invalid credentials and missing server-side auth context returned 401 with the Bearer challenge. Client-supplied role and user ID values did not grant access to an active `USER`.
- The same JWT returned 403 for `USER`, 200 after promotion to `ADMIN`, 403 after demotion, and 401 after locking. The fixture was restored to `USER` and `ACTIVE`.
- Chrome redirected anonymous users to Login and active users without permission to Account. It checked the latest role on entry, exited the privileged view after a focus-triggered refresh detected demotion, and cleared the local token after locking. Connection failure kept the privileged view hidden until a successful retry.
- Client/server typecheck and build, `git diff --check`, scoped client ESLint (12 TypeScript/TSX files, zero errors and warnings), 37 Auth regression cases, 17 hardening checks, and Chrome Auth and profile regressions all passed.

## Admin user management verification

- Date and task: 2026-12-06, `TV1-ADMIN-01`, `feature/authentication-frontend`, working-tree changes based on `8d0bd08`.
- Environment: Express, Chrome and Vite against real PostgreSQL `taskflow_local`. Admin mutations and concurrency checks used isolated fixtures restored after testing. The requester signed in with the separately designated demo ADMIN and approved the implemented interface and results.

| Scenario | Observed result | Result |
| --- | --- | --- |
| Admin API authorization | Anonymous requests returned 401. USER list and role-change requests returned 403. ADMIN requests succeeded. | PASS |
| Safe list, search, filters and pagination | Case-insensitive name/email search and combined role/status filters matched. Page 1 returned 20 rows and page 2 returned different rows. User projections excluded password fields. | PASS |
| Database statistics | The four API counts matched independent PostgreSQL counts. Chrome displayed all four cards. | PASS |
| Self-protection and validation | Self-lock and self-demotion returned 403, invalid fields or query returned 400, and a missing target returned 404. | PASS |
| Confirm, cancel and lock/unlock | Cancel preserved the account. Confirmed changes updated real data. The target's existing JWT received 401 when locked and worked again after unlock. | PASS |
| Role updates with an existing token | The target's same JWT received 200 after promotion and 403 on the Admin API after demotion. | PASS |
| Two active ADMINs acting concurrently | Started with two active ADMINs. One request returned 200 and one 409. PostgreSQL retained one active ADMIN. | PASS |
| Chrome UX | Role-aware menu and route guard, search, role/status filters, pagination, loading, empty state, network error/retry and desktop/mobile dialogs passed. Screenshots captured with isolated rows. | PASS |

- Auth regression: **37/37 PASS**. Authentication hardening: **17/17 PASS**. The Chrome profile and password regression also passed.
- Client and server typecheck and build, repository whitespace checks, and scoped client ESLint across 16 TypeScript/TSX files all passed. ESLint reported zero errors and warnings. The [default lint limitation](#client-checks-and-eslint-limitation) remains documented.

## Admin project management verification

- Date and task: 2026-12-06, `TV1-ADMIN-02`, `feature/authentication-frontend`.
- The deletion results below describe the retired Admin endpoint. See [owner-only project deletion verification](#owner-only-project-deletion-verification-on-2026-12-08) for the current policy.
- Environment: real Express API, PostgreSQL `taskflow_local`, and Chrome at 1440 px and 390 px. The deletion suite used isolated, labelled fixtures; existing demo data and user accounts were preserved.
- Read coverage: 14 API/PostgreSQL checks and seven Chrome checks passed. Verified access, validation, literal case-insensitive name search, 20-row pagination, global statistics, owner and membership data, only approved response fields, status counts, overdue and upcoming tasks, progress, empty projects, loading, retry and responsive layout.

| Deletion checks | Expected and observed | Result |
| --- | --- | --- |
| Missing and invalid session | `401`, Bearer challenge and `Cache-Control: no-store` | PASS |
| Active USER, including the owner | `403`; spoofed identity headers had no effect | PASS |
| Invalid and missing IDs | `400` and `404` respectively | PASS |
| Concurrent demotion or locking | In-transaction recheck returned `403` or `401`; no project mutation | PASS |
| Simulated dependency mismatch | `409` before calling the delete operation | PASS |
| Injected failure after real PostgreSQL cascade | Transaction rolled back the project, memberships and tasks | PASS |
| Successful deletion and repeat | `204` with no body; target and linked rows removed; `404` on repeat; all four counts updated | PASS |
| Two concurrent ADMIN requests | One `204` and one `404`; a single deletion | PASS |
| Preservation | Existing project, control project and user accounts preserved | PASS |
| Chrome confirmation and cancellation | Correct name and counts, irreversible action warning, red action, default focus on Cancel; Cancel and Escape sent no DELETE | PASS |
| Chrome access, mobile and error handling | USER could not open the Admin detail page; 390 px dialog fit; connection failure showed feedback and preserved the fixture | PASS |
| Chrome success path and final copy | Filter retained, deleted row removed, four statistics refreshed; dialog distinguished lost project access from user account deletion | PASS |

All 37 authentication regression checks, 17 hardening checks, client and server typecheck and build, and whitespace checks passed at that checkpoint. Cascade constraints were verified on `taskflow_local`.

## TV1-AUTH-05 form guidance and validation

`IN_REVIEW` on 2026-12-15. Tested the separate working tree based on `14aee24` with Node 22.23.5, PostgreSQL 17 and headless Chrome on Windows. The [progress record](PROGRESS.md#tv1-auth-05-form-guidance-and-validation) identifies the changed files.

From the worktree root, install the locked dependencies with `npm.cmd --prefix client ci --include=dev --no-audit --no-fund --prefer-offline` and the equivalent command for `server`. Run `npm.cmd --prefix server run db:generate`. For tests set `EMAIL_TRANSPORT=disabled` and `DOTENV_CONFIG_PATH=NUL`. For integration set `POSTGRES_BIN=C:/Program Files/PostgreSQL/17/bin` and `TASKFLOW_BROWSER_TEST=1`.

| Command | Observed result |
| --- | --- |
| `npm.cmd test` | PASS. 49 passed, 0 failed, 0 skipped. Five new tests cover per-endpoint email limits, trimmed names, existing and new passwords, reuse and confirmation. |
| `npm.cmd run test:integration` | PASS. 531 HTTP assertions, three membership-removal overlaps, the TV2 suite and Chrome. The total includes three Profile error checks, 36 Google checks, 38 verification checks, 40 recovery checks and 24 security-mail checks. |
| `npm.cmd run typecheck` and `npm.cmd run lint` | PASS. Both TypeScript projects and the client ESLint script completed successfully. |
| `server/node_modules/.bin/tsc.cmd --noEmit --strict --target ES2022 --module NodeNext --moduleResolution NodeNext --skipLibCheck --esModuleInterop server/test/authFormValidation.test.ts server/scripts/testTaskHttp.ts server/scripts/taskBrowser.ts` | PASS. The script and test files are outside the server build's source include. |
| `npm.cmd run build` and `git diff --check` | PASS. Both production builds completed and the tracked diff passed whitespace checks. The untracked test was reviewed separately. |

Chrome checked labeled fields, descriptions, form-level native validation opt-out, error persistence, first-error focus and no additional API writes on invalid email, password and confirmation submissions. The verification checklist accepted 36 two-byte characters and rejected an extra ASCII byte. The Login UI allowed a 255-character email to reach a simulated 401 and displayed generic credential feedback. Profile tests combined actual HTTP rejection bodies with a simulated out-of-order field list in Chrome. Editing one rejected field preserved the other error. The HTTP cases also confirmed that unknown keys and submitted values were absent from validation responses.

Reviewed Login at 1440 and 375 pixels, mobile email verification and mobile password change. Browser regression also exercised registration and resend, Google callback fixtures, reset, profile save and clearing, session revocation, Admin actions and password changes. The run used a disposable cluster and simulated providers. It did not test live Google, mailbox delivery, physical phones or the separate uncommitted TV1-MAIL-03 changes.

## Post-review form validation on 2026-12-08

| Check | Result |
| --- | --- |
| Chrome at 390 px against the production client build and Express | 31 checks passed across Login, Register, Edit Profile and Change Password. Checks covered labels, no native `required` attributes, described errors, focus, empty fields, malformed email, password length in UTF-8 bytes, confirmation mismatches, duplicate email, incorrect current password, generic login feedback, saving the profile and signing in with the new password. |
| Direct HTTP against Express on disposable PostgreSQL 17 | 11 checks passed. Invalid email, overlong passwords, short names and passwords, and disallowed role or email fields were rejected. Unauthenticated self-service and non-admin access were denied. The old password failed and the new password worked. |
| `npm.cmd test` | 14 tests passed. |
| `npm.cmd run typecheck`, `npm.cmd run lint`, `npm.cmd run build`, `git diff --check` | Passed. |
| `npm.cmd run test:db` | All six committed migrations ran on disposable PostgreSQL 17 with legacy fixtures. |
| `npm.cmd run test:http` | 137 HTTP assertions, three membership-removal overlaps and the Member 2 integration suite passed on disposable PostgreSQL 17. |
| Combined Chrome smoke test | Passed using a temporary copy of the repository runner with compatible Chrome launch flags. It covered shared login, projects, membership, tasks, activity, assignment notifications, attachments, calendars, the dashboard and mobile Kanban. |

The targeted Chrome check used an isolated browser profile and loaded the locally built client. The default headless launch failed to start its GPU process under the Windows execution environment. Both browser runs passed with compatibility flags on their loopback-only test instances. PostgreSQL scripts used local version 17 binaries via `POSTGRES_BIN` and disposable databases.

## Owner-only project deletion verification on 2026-12-08

| Check | Result |
| --- | --- |
| Removed Admin route | Active ADMIN requests to the former `DELETE /api/admin/projects/:id` returned `404` for another user's project and for the admin's own project. Admin detail still returned the other user's project and task count, and the attachment row remained in PostgreSQL. |
| Workspace deletion | ADMIN received `404` when attempting to delete another user's project through the workspace. A USER owner and an ADMIN owner each deleted their own workspace project with `204`. The cascade removed the targeted project's memberships, tasks, comments, activity, notifications and attachments. |
| Admin API regressions | Project search, statistics, detail and Zod input validation passed. Admin User search, role and status changes passed against existing routes. |
| Chrome at 375 px and 1440 px | The Admin project list and detail omitted deletion controls, kept Vietnamese labels and displayed project details and statistics. Search persisted when returning from details, Admin User management loaded, and an admin who owned a project deleted it through the workspace confirmation. The shared Chrome smoke test also passed. |
| `npm.cmd run test:integration` | 137 task and collaboration HTTP checks, three membership-removal overlaps and the Member 2 integration suite passed on disposable PostgreSQL 17. |
| `npm.cmd test`, `npm.cmd run typecheck`, `npm.cmd run lint`, `npm.cmd run build`, `git diff --check` | Passed. `npm.cmd test` ran 14 unit tests. |

The Chrome checks ran on loopback using a temporary copy of the browser runner with Windows-compatible launch flags. All project and user mutations ran on disposable PostgreSQL 17 fixtures.

## System RBAC and private profile verification on 2026-12-08

| Check | Result |
| --- | --- |
| Admin API and service checks | Regular users received `403` for Admin reads and mutation attempts. Registration and the Admin role endpoint rejected disallowed role payloads. Admin self-lock and self-demotion were denied. A demoted account with its original JWT received `403`, and a locked account received `401`. Admin Project services independently denied both states. The previous Admin DELETE and non-owner workspace DELETE returned `404`. |
| Private profile API | GET and PATCH require an active caller. Tested initial nulls, normalization, name-only compatibility, explicit clearing, invalid values and rejected `id`, `email`, `role` and `status`. The name, role and status were preserved after rejected writes. Login-session details, Admin User search and Project Member results exposed none of the private fields or a password hash. |
| Chrome | At 375 px and 1440 px, the form displayed accessible labels and field errors, focused the first invalid input, persisted data through a reload and cleared optional fields. The shared Project and Task browser smoke test also passed. |
| `npm.cmd run test:db` | The new migration kept legacy user identity and privileges and left optional fields null. Existing migration assertions passed. |
| `npm.cmd run test:integration` | 183 HTTP checks, three membership-removal overlaps and the Member 2 integration suite passed on disposable PostgreSQL 17. |
| `npm.cmd test`, `npm.cmd run typecheck`, `npm.cmd run lint`, `npm.cmd run build`, `git diff --check` | Passed. The unit script ran 14 tests. |

The Chrome run used a temporary test-runner copy with Windows-compatible launch flags. The application database was not used for these tests.

## Admin account protection verification on 2026-12-08

| Check | Result |
| --- | --- |
| Admin protection through direct API | Self-lock, peer lock, self-demotion and peer demotion returned the corresponding `403` codes. A mixed role and status payload returned `400`. Concurrent peer demotion and lock both returned `403` and preserved the Admin account. |
| User status and role | User lock and unlock returned `200`. A locked User could not be promoted and received `409`. Promotion of an active User succeeded. A previously locked Admin could be unlocked. |
| Concurrent promotion and lock | Three overlaps with two active Admin callers preserved the invariant. Exactly one action committed. PostgreSQL contained either `USER/LOCKED` or `ADMIN/ACTIVE`. |
| Chrome at 375 px and 1440 px | Own and peer Admin controls respected the restrictions. User lock and unlock worked. A lock confirmation opened before a concurrent promotion showed the server rejection in Vietnamese and refreshed the row. The profile and combined Project and Task smoke checks also passed. |
| `npm.cmd run test:integration` | 201 HTTP checks, three membership-removal overlaps and the Member 2 suite passed. The optional Chrome run also passed, with 202 HTTP checks including the promotion used by the browser fixture. |
| `npm.cmd test`, `npm.cmd run typecheck`, `npm.cmd run lint`, `npm.cmd run build`, `git diff --check` | Passed. The unit script ran 14 tests. The HTTP and browser scripts passed a separate strict TypeScript check. |

The database tests used disposable PostgreSQL 17. Chrome ran using a temporary runner with Windows-compatible launch flags.

## Session management verification on 2026-12-08

| Check | Result |
| --- | --- |
| JWT and session validation | Password login created an owned session with UUID `sid` and the same expiry as the JWT. Legacy JWTs without `sid`, expired JWTs, expired rows and mismatched subjects returned `401`. |
| Session ownership and revocation | Active lists contain safe metadata only. Revoking another user's session returned `404` and left it usable. Individual revocation, revoking the current session, all-device sign-out and Logout invalidated their target JWTs. An authenticated caller repeating revocation of its own session received `204`. |
| Credential and account changes | A password change invalidated both active sessions and prevented a racing old-password login from leaving a usable token. The shared writer for future recovery revoked its sessions in the credential transaction. Account locking and a racing issuance left no usable session, even after unlock. |
| Chrome | The Vietnamese session list, individual revocation on desktop, and all-device sign-out on mobile passed. Profile, Admin protection and shared Project and Task flows also passed. |
| `npm.cmd run test:integration` and migrations | The new migration passed against legacy fixtures on disposable PostgreSQL 17. Integration passed with 239 HTTP assertions, three membership-removal overlaps and the Member 2 suite. The Chrome run passed with 240 HTTP assertions, including an Admin fixture action. |
| Static and unit checks | `npm.cmd test` passed all 14 tests. Typecheck, lint, build, separate strict TypeScript checking of test runners and `git diff --check` passed. |

The Chrome run used a temporary runner with Windows-compatible launch flags. All database writes used disposable fixtures.

## Google Sign-In verification on 2026-12-08

| Check | Result |
| --- | --- |
| Google token and callback validation | Local OIDC fixtures exercised the authorization-code exchange with PKCE, signature verification and checks for issuer, audience, expiration, nonce, verified email and authorized party. Missing cookie, invalid state, mixed role input, foreign origin and replayed code were rejected. |
| User and session behavior | First sign-in created a `USER` even with an `ADMIN` claim. Returning sign-in used the same `sub` despite a changed email claim. Conflicting Google email did not attach to an existing Admin. A locked Google account could not sign in. Logout and account locking revoked Google-created TaskFlow sessions. |
| Google-only accounts | Password login returned the generic `401`. Private profile exposed `canChangePassword: false` without a password hash, and password change returned `409`. Existing password login and Session Management regressions passed. |
| Chrome | The login and registration buttons, official local asset, loading, Vietnamese errors, cancellation and callback handoff to the Google-only Account view passed. Browser tests simulated provider responses while the HTTP suite validated signed Google-style fixture tokens. |
| Database and regression checks | 36 Google HTTP checks were included in 275 integration HTTP assertions. Three membership-removal overlaps and the Member 2 suite passed. The Chrome variant passed 276 HTTP assertions. Typecheck, lint, build, Prisma validate, SQL migration checks, 14 unit tests and `git diff --check` passed. |

Google-facing requests in verification were simulated. No production OAuth credentials or application database migrations were used.

## Gmail delivery verification on 2026-12-08

| Command or check | Result |
| --- | --- |
| `npm.cmd test` | 26 tests passed, including 12 new delivery tests. In-memory and fetch fixtures covered Vietnamese HTML and text, fixed action links, escaped task titles, strict recipients and tokens, bounded scheduling, duplicate suppression, safe diagnostics, base64url multipart MIME and OAuth refresh. |
| Provider failures and timeout | Explicit `401` recovered after one refresh or stopped after a second rejection. Quota rejection returned failure without an automatic resend. HTTP `503` and an abort-driven timeout were uncertain and did not resend. Invalid token replies never reached Gmail's send endpoint. |
| `npm.cmd --prefix server run mail:smoke` in disabled mode | The script exited with code 1 and setup guidance, without contacting Gmail. Live delivery to the dedicated mailbox remains pending OAuth settings. |
| `npm.cmd run test:integration` | 275 HTTP assertions and three membership-removal overlaps passed on disposable PostgreSQL, including 36 Google Sign-In checks. The original Member 2 integration suite passed. |
| Static checks and build | Root typecheck and client lint passed. Strict TypeScript checking of the new test and CLI, server and client builds, and `git diff --check` passed. |

Automated runs used synthetic OAuth values, an injected transport or fetch fixtures, and no live mailbox. The application database and environment file were not used.

## Email verification on 2026-12-08

| Check | Result |
| --- | --- |
| Registration, confirmation and access | 38 HTTP checks passed in the verification suite on disposable PostgreSQL. Generic request acceptance covered eligible, existing, locked, unrecognized, capped and mail-failure cases. Before confirmation, direct password login and protected API access failed. Confirmation created only a verified `USER`, and password login then issued a normal session. |
| Expiry, replay and concurrency | Random, expired, revoked and cross-purpose tokens were rejected. Two requests submitting the same token returned one `204` and one `409`. The account and consumed digest were persisted together. A GET request could not consume a link. Server-side per-peer confirmation limits and normalized-address cooldown and quotas passed. |
| Read and write boundaries | The caller's profile returned the verification timestamp. The User API rejected direct writes to it. The locked account could neither acquire a session nor reuse its previous session. Legacy profiles kept null verification dates and still authenticated. Signed Google fixtures verified new Google profiles without the mail step. |
| Chrome and regression | Chrome passed registration feedback, resend, fragment scrubbing, mobile layout and custom validation, confirmation, same-tab replay and verified profile display. The Chrome run used loopback with an isolated browser profile and temporary Windows launch flags. The disposable suites passed 313 HTTP checks without Chrome and 314 with Chrome, plus three membership-removal overlaps and the Member 2 project suite. |
| Static and database checks | 26 unit tests, TypeScript including the HTTP and browser runners, lint, client/server build, Prisma schema validation, isolated SQL migration checks and `git diff --check` passed. Migration tests verified null legacy dates, digest uniqueness and the linked-account requirement for reset-purpose tokens. |

No live email was sent. Verification used the existing disabled mail transport and captured or failing test transports. The application database was not migrated.

## Password recovery on 2026-12-11

| Check | Result |
| --- | --- |
| Recovery and replay | 40 password recovery HTTP checks on disposable PostgreSQL. Valid recovery used a purpose-bound digest with a 15-minute lifetime. Invalid, expired, used, wrong-purpose and wrong-account tokens failed. Two simultaneous submissions returned one `204` and one `409`. The successful response had no body or session cookie. |
| Session and account security | Previous JWTs failed on Auth and Project routes. The old password failed, and the new password acquired a fresh session with the original role. Other reset links were revoked. Authenticated password changes and Admin locking also revoked pending reset links. Crafted links could not reset locked or Google-only accounts. |
| Privacy, quotas and provider failure | Eligible, unknown, locked, unverified legacy and Google-only request bodies matched and used the same normal response floor. Tests covered normalized-address cooldown, overlapping resends, address quota and the two peer limits. Disabled mail and simulated Gmail failures did not disclose eligibility or undo a committed reset. |
| Browser | Chrome covered the login link, email validation, resend, the 375px form, field errors and mismatch, fragment removal, success without sign-in, expired links and replay. The browser used the disposable API and captured mail, with Windows launch flags in a temporary runner. |
| Regression and static verification | 353 HTTP checks passed without Chrome and 354 with Chrome, including 36 Google Sign-In and 38 Email Verification checks, plus three membership-removal overlaps and the Member 2 suite. The unit suite passed 27 tests. Build, lint, TypeScript, strict test-runner typechecking, disposable migration checks and `git diff --check` passed. |

The tests used synthetic accounts, a local database and a simulated mail transport. Live Gmail delivery still requires the dedicated sender configuration. The schema and application database were unchanged for this task.

## Authentication integration audit on 2026-12-11

Tested the `fix/authentication-administration` working tree based on `e5c377a`. The integration suite started a disposable PostgreSQL cluster and used a real local Express API. Chrome drove the Vite frontend and a real database through that API. Google token validation used signed fixtures. Chrome simulated Google authorization and callback responses. Mail used a capture or failure transport. The Chrome runner used temporary flags for the isolated Windows environment.

| Flow | Verified result |
| --- | --- |
| Registration and email confirmation | Generic acceptance, resend, normalized-address throttling, no pre-verification account or session, valid and expired links, simultaneous confirmation, replay, role protection and read-only profile status passed. Chrome exercised fragment removal and field validation at 375px. |
| Password sign-in and change | Password login, old-password rejection after a change, new-password sign-in, generic errors, session restoration and lock enforcement passed. Chrome exercised local field validation, server rejection of a wrong current password and successful return to Login. The database stored the resulting hash and rejected the previous JWT. |
| Google Sign-In | 36 HTTP checks covered token signature, issuer, audience, expiry, nonce and verified email, account identity by subject, email conflict without linking, locked accounts and logout. Chrome exercised entry points, loading, cancel/error states and the session handoff. The unconfigured start route returned a sanitized `503` and `Cache-Control: no-store`. A real Google consent flow still needs credentials. |
| Password recovery | 40 checks covered generic acceptance, peer and address limits, cross-purpose and invalid tokens, expiry, replay, concurrent consumption, revoked sessions, locked and Google-only accounts and mail failures. Chrome exercised resend, field errors, same-tab replay and expiry and confirmed that a reset does not sign in the caller. |
| Session management | The suite verified expired, revoked, foreign and legacy sessions. Chrome revoked a different session while retaining the current session, then signed out all devices. |
| Mail and security notices | Fixtures verified Gmail OAuth refresh, MIME encoding, timeouts, safe failure logging, duplicate suppression and the post-reset completion notice. The disabled smoke command stopped before sending. The subsequent [TV1-MAIL-02 verification](#account-security-email-on-2026-12-11) covers authenticated change, new sign-in and session-revocation notices. |

The audit passed 27 unit tests, 353 HTTP assertions without Chrome and 355 with Chrome, including 38 Email Verification checks, and three membership-removal overlaps. The Member 2 suite, TypeScript, lint, strict TypeScript checks for the test runners, server and client builds, Prisma validation, disposable migration checks and `git diff --check` passed.

### Configuration and database evidence

| Check | Observed result |
| --- | --- |
| Backend configuration | `DATABASE_URL`, `JWT_SECRET` and `CLIENT_URL` are present. The JWT secret meets the minimum size and the frontend configuration is an exact loopback HTTP origin. Google Sign-In OAuth variables and the Gmail sender variables are unset. Mail defaults to disabled. No configuration values are included in the evidence. |
| Application migration status | The Prisma status command found ten pending migration directories and exited 1. A separate read-only PostgreSQL metadata query confirmed existing User, Project and Task rows, no `_prisma_migrations`, no `auth_sessions` or `auth_action_tokens`, and no Profile, Google identity or verification columns added by the current TV1 migrations. |
| Security boundaries | The recovery and verification token namespaces are distinct, mail links are scrubbed from the browser address, protected requests recheck session ownership and status, and OAuth uses the configured frontend origin. Peer IP limits and mail deduplication are process-local. Review ingress IP attribution and multi-instance limits if the deployment architecture changes. |

### Before opening a Pull Request

1. Review the additive migration sequence with TV2. Compare the populated application database with the migration history on a backup or disposable clone, identify which baseline accurately reflects it, and agree on the commands before applying any pending migration. The audit did not modify its rows or history. See [Prisma migration history](https://www.prisma.io/docs/orm/v6/prisma-migrate/understanding-prisma-migrate/migration-histories).
2. The dedicated sender smoke and the registration, reset and security notice receipt checks were completed on staging. See the [event-by-event record](#live-gmail-readiness-on-2026-12-12). [Gmail setup](API_CONTRACT.md#gmail-sender-configuration)
3. The separate Google client, first sign-in and return were verified live. Google cancellation was exercised in Chrome with a fixture; live cancellation is unrecorded. See the [Google test record](#google-sign-in-configuration-check). [Google configuration](API_CONTRACT.md#google-cloud-configuration)
4. Review the files intended for the PR, including the untracked feature files and migrations that belong to it. Keep local `.env` and the root `node_modules/` out of the PR. Review the untracked `server/prisma/bootstrap.sql` separately before including it.

## Account security email on 2026-12-11

| Check | Result |
| --- | --- |
| Password and Google sign-in | Password sign-in created a session and returned before a delayed send completed. Google first and returning sign-ins each queued a notice. Refreshes, invalid credentials, a locked user, failed Google checks and an unverified legacy address produced no notice. |
| Owned session revocation | Concurrent deletes of the same session both returned `204` with one notice. The current session still worked. Cross-account and expired sessions produced no notice. Logout still revoked the session when delivery failed. Concurrent sign-out-all requests produced one notice for the successful batch. |
| Account password change | A wrong or unchanged password produced no notice. Concurrent updates produced one successful change and one password notice. When delivery failed, the updated hash stayed committed and both previous JWTs were invalid. Chrome exercised the actual Account form and the fixture captured one notice to its verified address. |
| Message safety and deduplication | Replaying the same internal email request used the existing delivery key. The captured notices excluded passwords, JWTs and session identifiers. Transport diagnostics contained only template kind and outcome. |
| Regression and delivery | 24 new HTTP checks passed on disposable PostgreSQL. The combined run passed 377 HTTP checks without Chrome and 379 with Chrome, plus three membership-removal overlaps and the Member 2 suite. All 27 unit tests, builds, TypeScript, lint and `git diff --check` passed. No live email was sent. |

Live Gmail sign-in, revocation and password-change delivery remain deployment checks. See the [sender smoke and staging steps](API_CONTRACT.md#gmail-sender-configuration).

## Live Gmail readiness on 2026-12-12

The initial smoke stopped before sending because the sender was unconfigured. The operator subsequently configured the backend, ran `npm.cmd --prefix server run mail:smoke` and confirmed the result below. For integration the operator chose the sender mailbox itself. The test instance uses a fresh PostgreSQL 17 cluster bound to loopback with a test-only password and JWT key. All ten existing migrations completed in that cluster. The built client serves the registration, verification, reset and account routes; the API health endpoint reported database connectivity. The test mail transport is restricted to the designated recipient.

`npm.cmd run build` and all 27 unit tests passed. The separate simulated integration suite passed 377 HTTP assertions, including 38 verification, 40 recovery and 24 security mail checks. Failure injection preserved committed operations. Duplicate session revocations produced one notice. The live run uses the real provider. Record folder and message count per event from the mailbox owner. Inspect individual messages in Gmail conversations because sign-in and revocation share a subject.

| Trigger | Expected mailbox evidence | Received |
| --- | --- | --- |
| Sender smoke | Operator reported `Gmail smoke check: accepted`. | PASS, Inbox, 20:56 ICT on 2026-12-12. Operator confirmed correct Vietnamese text and HTML. |
| Start password registration | Two immediate requests returned 202. The mail adapter reported one Gmail acceptance for “Xác minh email TaskFlow”. | Delivery PASS: the operator confirmed the intended recipient, one Inbox message and a working link. The isolated API confirmed activation with 204 and subsequent sign-in with 200. |
| Password sign-in | Both Chrome windows signed in and showed two active sessions. Staging recorded two Gmail acceptances for new sign-ins. | Operator confirmed receipt in Gmail. Exact count and folder were not reported. |
| Explicitly revoke a second live session | Staging recorded DELETE 204, session list 200 and one Gmail acceptance for revocation. Subsequent user checks returned 401 and 200. | PASS. Operator confirmed revoking B, receipt and successful browser retest of the dialog. |
| Sign out all devices | DELETE /api/auth/sessions returned 204, Gmail accepted a revocation notice and a subsequent /me returned 401. | PASS. Operator confirmed sign-out-all and receipt. The log does not identify each browser. |
| Change password in Account | PATCH /api/users/me/password returned 204. Gmail accepted the password-changed notice. A subsequent password login returned 401; the log omits credentials. | PASS. Operator confirmed password change and receipt. |
| Request and complete password reset | A request before activation returned 202 without delivery. The later eligible request returned 202 with reset-password accepted. POST /api/auth/reset-password returned 204 with password-reset-complete accepted. | PASS by operator confirmation, including receipt and sign-in with the new password. The retained log segment has no successful password login after the reset. |

The operator confirmed the live functional flows above. Except where explicitly recorded, exact mailbox folder, message count per event and timestamps were not reported. Concurrent duplicate operations, timeout and provider failure were exercised with controlled transports. No live outage was induced.

### Google Sign-In configuration check

| Live case | Evidence on the isolated staging instance |
| --- | --- |
| First Google sign-in | Callback 200, one new-sign-in mail accepted. The operator saw user #2 with verified email and confirmed receipt in Spam at 21:37 ICT. |
| Returning Google identity | Second callback 200 and a second new-sign-in mail accepted. The operator saw the same user #2 at 21:41 ICT. Receipt of this specific second notice was not separately confirmed. |
| Revoke Google session B | Single-session DELETE returned 204. The session list refreshed with 200, protected requests returned 200 and 401, and Gmail accepted the revocation notice. The operator confirmed A kept access and B lost it. Mailbox receipt of this Google-specific revocation notice was not reported. |
| Existing local email | Callback 409. The operator observed rejection. A database check after the attempt found the local account still had a password and no Google subject. |
| Sign-in after unlock | Google start and callback returned 200, followed by a successful session list and current-user read. The mail adapter recorded `new-sign-in accepted`. A read-only staging query confirmed the same verified ACTIVE account #2, three total session records, one active, newest created at 21:53 ICT on 2026-12-12. The operator confirmed receipt of that specific notice in Spam at 21:53. |
| Temporarily locked Google user | The lock revoked the last active session for verified Google-only USER #2. Start returned 200 and complete returned 401 during the lock. The operator confirmed the generic Vietnamese sign-in error. The mail adapter recorded no new-sign-in send for this attempt. After unlock, a read-only check of the same cluster found ACTIVE, exactly the two original session records and zero active sessions. No mailbox-level check of absence was reported for the rejected attempt. |

**Attribution of the live 401.** The staging request log records method, route and response status. Both invalid OAuth authorization and a verified identity mapped to an inactive account return `401 google-invalid` in the controller. Neither the public error nor the log records which branch was taken. The lock timing and session count support account-lock enforcement; the historical callback's internal cause cannot be established uniquely. In the isolated regression, the same signed test identity succeeds before the account is locked. A fresh valid authorization attempt after the lock returns 401, has zero unrevoked sessions and adds no security notice to the captured sends. The public error and logging behavior were preserved.

The operator authorized two distinct test identities for first/returning sign-in and local email collision. Following approved staging-only credential rotation, the backend reopened on `127.0.0.1:15384`. Its cluster identifier matched the one recorded before shutdown; the same cluster on port 15385 contained ten completed migrations, one account, four session records and two action-token records before browser testing. The conflict account had a local password and no Google subject, and the fresh test address was absent. Old test JWTs require sign-in again. The designated test recipient and existing sender are allowed by the staging mail filter. No provider credentials were changed.

Live preflight returned 200 for database health and Google start, with the registered staging callback, S256 PKCE and the expected identity scopes. The table above records the subsequent browser run.

Before the reload, a fresh process generated a Google authorization request while the original staging process still returned 503 with its startup configuration.

The development origin is `http://localhost:5173`. The original missing-credentials check reproduced `503 google-unavailable` on the staging origin.

`npm.cmd run test:integration` passed 377 HTTP assertions on disposable PostgreSQL, including 36 Google checks using signed local fixtures, three membership overlaps and the Member 2 suite. Covered first and returning identities, local email conflict without linking, locked account rejection, session issuance and logout, and captured security notices. The fixture results are separate from live browser and mailbox evidence. [Configuration](API_CONTRACT.md#google-cloud-configuration)

For the browser run, open email links on the computer hosting the loopback instance. The verification link opens `/verify-email` and allows 30 minutes to choose a name and test-only password. Open a regular window A and private window B and sign in through `/login` in each. From A, refresh the session list and revoke B. Refresh both account pages, then sign B back in. From A, sign out all devices and refresh both pages again. Count one revocation notice for each explicit operation. Sign back in to change the password from Account. Finally request recovery in `/forgot-password` and use the delivered link to `/reset-password` within 15 minutes. Check the reset-completion email before signing back in with the new password. Keep passwords and full action links in the browser.

### Session revocation confirmation

The first click selected a target, disabled the session controls and rendered an inline confirmation after the list. It could sit below the viewport without receiving focus. The only DELETE handler was on the confirmation button. During the reported wait, staging continued serving profile and session reads and no completed DELETE appeared in its log. Its health endpoint connected to PostgreSQL. The log records completed responses and does not provide a historical lock snapshot.

The revised confirmation opens as a native modal and focuses Cancel. The Chrome regression opens it with the trigger at the viewport edge, cancels without losing a session, stalls a confirmed DELETE until the existing eight-second client timeout, checks that the error is visible and both actions unlock, then successfully revokes the other session. Independent PostgreSQL checks hold mail delivery pending while two concurrent deletes return 204, immediately reacquire the user row lock with `FOR UPDATE NOWAIT`, verify B receives 401 and A receives 200, and assert one revocation event.

The full browser integration run passed 379 HTTP assertions, three membership-removal overlaps and the Member 2 suite on disposable PostgreSQL. All 27 unit tests, TypeScript, lint, builds and whitespace checks passed.

### Final TV1 regression on 2026-12-12

| Command at repository root | Result |
| --- | --- |
| `npm.cmd test` | 27 passed, zero failures. |
| `npm.cmd run test:db` | PostgreSQL migration and legacy-data checks passed on a disposable cluster. |
| `npm.cmd run test:integration` with `TASKFLOW_BROWSER_TEST=1` | 379 HTTP assertions, three membership-removal overlaps and the Member 2 suite passed. Includes 36 signed Google, 38 email verification, 40 recovery and 24 security-mail checks. Chrome exercised verification, Google cancellation and callback, recovery, session controls, profile and Admin flows. |
| `npm.cmd run typecheck`, `npm.cmd run lint`, `npm.cmd run build` | Both TypeScript projects, client ESLint and both production builds passed. |
| `git diff --check` | Passed after documentation updates. |

The automated run used PostgreSQL 17 test clusters and fixture mail. Deliberately failing database and mail fixtures emitted expected errors. The live staging read was limited to the cluster identity, account state, session counts and logging settings. No test ran against the populated development database.

## RBAC and Authentication roadmap acceptance

The cases below are planned acceptance tests on disposable databases for the [review roadmap](TASKS.md#rbac-and-authentication-roadmap-for-team-review).

| Slice | Required coverage |
| --- | --- |
| Roles and scope | Test both system roles and each approved Project role with direct API calls. Cover two users with different roles across two projects, guessed IDs, forged identity or role fields, role grants by members or managers, changes to owners and stale privileges after a downgrade or membership removal. Regress self-demotion protection, the last active Admin, Admin Project reads, workspace-owner deletion and status-only writes by assigned members. Test overlaps between Task writes and Project role changes. |
| Sessions | Verify that a revoked, expired or password-reset session fails on auth, project and task routes. Test idempotent revocation, self-only session list, logout invalidation with a second client holding the original token, and the approved cutover for legacy JWTs. Cover concurrent credential and session changes. |
| Email and reset | Compare public status, body and response timing across unknown, verified, unverified and locked users. Test dual rate limits, mail provider failures, retries, verified sender configuration, pending registration, one-time token use, expired or cross-purpose tokens, confirmation opened by a mail scanner and concurrent reset submissions. Verify one successful consumption, revoked sessions, unchanged roles and masked logs. Use a test transport for automated tests. |
| History and notifications | Verify self-only paginated history, retention, event order, absent credentials and tokens in logs, duplicate suppression and delivery retry behavior. Ensure a mail outage leaves authentication results and committed security changes consistent. |
| Profile and MFA | Test caller-only profile reads and writes, rejection of role, status, email and ID edits, and the absence of phone data in Admin and membership payloads. For approved MFA, test setup, expired or replayed codes, throttling, factor reset, recovery-code consumption and the absence of a fully authenticated session before completing the challenge. |

## Evidence template
For each execution record date, commit SHA, command or request, test environment, expected vs actual status, PASS/FAIL, sanitized evidence and linked task. Never include real secrets or tokens.

## TV1-AI-01 shared provider verification

2026-12-12, Windows, Node 22, worktree `feature/ai-provider` based on `e5c377a`. AI fixtures used synthetic values, injected responses and a loopback HTTP server. Regression used disposable PostgreSQL 17 databases and a separate Chrome profile.

| Check | Actual evidence | Result |
| --- | --- | --- |
| `npm.cmd test` | 27/27 passed, including 13 new AI tests. Config, disabled and mock, strict input, UTF-8 boundaries, invalid fixture/schema, shared 2-request limit, 10/minute rolling admission and recovery after upstream failures. | PASS |
| Gemini transport integration (included above) | Native HTTP on loopback verified method/path/header, payload separation, response schema, minimal thinking, 1,024-token cap and model override. Fixtures covered invalid JSON/schema, blocked/truncated responses, oversized streamed bodies, credentials, quota, throttle, timeout and service failures. A server stalled after headers returned `timeout` after about 15 s and a subsequent request succeeded. | PASS |
| `AI_PROVIDER=mock` with `npm.cmd --prefix server run ai:smoke` | `AI smoke: mock passed (offline)`, exit 0. | PASS |
| `npm.cmd run test:integration` with browser coverage | 137 HTTP assertions, three membership-removal overlaps, TV2 integration suite and headless Chrome desktop/mobile Task and Project flows passed. | PASS |
| `npm.cmd run test:db` | Legacy rows, membership backfill, assignment clearing, description preservation, FK and cascade checks passed in the temporary PG17 cluster. | PASS |
| Static and build | Prisma Client generated from the existing schema. Root typecheck, lint, build and Git whitespace checks passed. | PASS |
| Live Gemini smoke, attempt 1 | On 2026-12-12 the requester ran `npm.cmd --prefix server run ai:smoke` in the AI worktree and reported `timeout`. No timing breakdown or upstream diagnostic was captured. The cause is undetermined. | TIMEOUT |
| Live Gemini smoke, attempt 2 | The requester ran the command a second time and observed `AI smoke: Gemini passed`. The command received and validated the structured reply for its synthetic input. | PASS |

**Live smoke result: PASS on attempt 2.** The two entries are separate manual runs. The provider still uses the approved 15-second deadline and zero automatic retries. The loopback timeout test exercises a controlled failure and does not identify the cause of attempt 1.

Reproduce from the AI worktree root. Tests use the locked dependencies in `client` and `server`. Generate Prisma Client with `npm.cmd --prefix server run db:generate`. For Windows database/browser regressions set `POSTGRES_BIN` to the local PostgreSQL 17 bin directory and `TASKFLOW_BROWSER_TEST=1` for the integration run. [Live and offline smoke instructions](API_CONTRACT.md#configure-and-run-the-synthetic-smoke-check)
