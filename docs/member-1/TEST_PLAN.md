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
| A05 | Stateless Logout and subsequent protected request | 204, 401 without Bearer, and an unexpired JWT still works while the account is ACTIVE | Backend O01-O09 and browser Logout and refresh checks PASS. See [frontend verification](#frontend-authentication-verification). |
| U01 | Update own full name and reject forbidden fields | Safe profile returned, name persists and supplied identity or privileges cannot change | PASS in API and Chrome |
| U02 | Password verification, reuse, concurrency and authentication after change | Wrong or reused password rejected. One concurrent write succeeds. Old password fails and new password works. | PASS in API and Chrome |
| AD01 | USER calls an admin-protected route; ADMIN calls the same route | 403 for USER; ADMIN allowed per policy | PASS in the authorization harness and on the real Admin User routes. |
| AD02 | Admin self-lock/self-demote and valid user role change | Self-actions rejected; new role enforced | PASS in live Admin API and browser checks. |
| AD03 | Admin project deletion and unknown ID | Agreed cascade policy; 404 unknown | NOT RUN |
| I01 | User outside project accesses Project/Task | Denied by TV2/TV3 resource rules | NOT RUN |
| I02 | Auth/Profile/Admin UI loading, empty and error states | Correct states; responsive and usable | NOT RUN |
| SEC01 | Inspect response/logs and Git staging | No password hashes, tokens, secrets or .env staged | NOT RUN |
| SEC02 | Audit server and client dependencies | Record findings by severity and distinguish production dependencies | Full audits reported low findings only. Production-only audits reported zero findings. |
| SEC03 | Authentication hardening and full regression | Expected rate limits, safe response headers and parser errors with existing behavior preserved | PASS, 17 hardening checks and 37 regression cases |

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

All 37 authentication regression checks, 17 hardening checks, client and server typecheck and build, and whitespace checks passed. Cascade constraints were verified on `taskflow_local`. The project and task owners must verify the deployed foreign keys and dependencies before enabling deletion in another environment.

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
