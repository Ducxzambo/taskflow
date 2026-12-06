# Member 1 test plan

Status: IN_PROGRESS. Local Register and Login evidence is recorded below. Run against a local test database with non-sensitive demo data, following team migration rules. Never reset shared data.

| ID | Scenario | Expected result | Result |
| --- | --- | --- | --- |
| S01 | Prisma validate/generate; server typecheck/build | Commands succeed | Backend typecheck and build PASS on 2026-12-06. Prisma setup is recorded in [progress](PROGRESS.md). |
| S02 | Client typecheck/build using actual scripts | Commands succeed | NOT RUN |
| S03 | GET /api/health, valid DB | 200 and database connected | NOT RUN |
| S04 | Request an unknown route | 404, safe error response | NOT RUN |
| A01 | Register valid/invalid/duplicate email; attempt ADMIN role | 201 USER; 400; 409; no privilege escalation | PASS, R01–R08 |
| A02 | Login correct/wrong credentials; LOCKED user | Token for valid active user; invalid/locked rejected | PASS, L01–L10 |
| A03 | /auth/me with valid, missing, expired, tampered or invalid-signature token | 200 safe user or 401 | NOT RUN |
| A04 | Lock a user who already has a valid token | Protected API immediately rejects locked user | PASS via middleware harness, L10. `/auth/me` verification is pending. |
| A05 | Logout and refresh/protected route | Client session cleared; no protected UI; agreed JWT revocation semantics | NOT RUN |
| U01 | Update profile, duplicate email, injected role/status | Only allowed fields change; conflict handled; no escalation | NOT RUN |
| U02 | Password change with wrong/right current password | Wrong rejected; old login fails after valid change; new login works | NOT RUN |
| AD01 | USER calls /admin/*; ADMIN calls approved routes | 403 for USER; ADMIN allowed per policy | NOT RUN |
| AD02 | Admin self-lock/self-demote and valid user role change | Self-actions rejected; new role enforced | NOT RUN |
| AD03 | Admin project deletion and unknown ID | Agreed cascade policy; 404 unknown | NOT RUN |
| I01 | User outside project accesses Project/Task | Denied by TV2/TV3 resource rules | NOT RUN |
| I02 | Auth/Profile/Admin UI loading, empty and error states | Correct states; responsive and usable | NOT RUN |
| SEC01 | Inspect response/logs and Git staging | No password hashes, tokens, secrets or .env staged | NOT RUN |
| SEC02 | Audit after approved dependency patch | Record remaining risks; no forced Prisma upgrade | NOT RUN |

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

## Evidence template
For each execution record date, commit SHA, command or request, test environment, expected vs actual status, PASS/FAIL, sanitized evidence and linked task. Never include real secrets or tokens.
