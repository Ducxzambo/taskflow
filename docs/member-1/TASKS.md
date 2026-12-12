# Member 1 backlog

Draft task IDs and scope for review; not yet an approved team backlog. DONE requires passing acceptance criteria and requester approval under AGENTS.md.

| ID | Priority | Scope | Status | Acceptance criteria |
| --- | --- | --- | --- | --- |
| TV1-DOC-01 | P0 | Initialize member context and plans | PROPOSED | Seven documents reviewed; no unapproved contract changes |
| TV1-SETUP-01 | P0 | Verify existing project foundation | IN_PROGRESS | Local env, Prisma validate/generate, client/server build and typecheck, health API and frontend integration verified |
| TV1-AUTH-01 | P0 | Auth backend: register/login/logout/me | IN_PROGRESS | Validation, bcrypt, JWT and active account checks; agreed contract; negative tests |
| TV1-AUTH-02 | P0 | Shared authorization infrastructure | IN_REVIEW | The Admin User routes now use the approved database-backed guard. Project/Task integration remains pending. |
| TV1-AUTH-03 | P0 | Auth frontend and protected routes | IN_REVIEW | Login/register, Auth Context, restore session, logout and role-aware routes |
| TV1-USER-01 | P1 | Profile and password change | DONE | Self-only profile updates, current-password verification, conditional password writes and the real browser flow passed. Requester approved on 2026-12-06. |
| TV1-ADMIN-01 | P1 | Admin user management | DONE | Live Admin API and browser UI approved. Search, filtering, pagination, statistics, role/status changes and concurrent last-admin protection passed. |
| TV1-ADMIN-02 | P1 | Admin project management | DONE | The requester approved the verified local list, search, pagination, statistics, detail and confirmed deletion. Deployment dependency checks remain part of integration. |
| TV1-TEST-01 | P0/P1 | Integration and security testing | PROPOSED | Recorded Postman/UI evidence and regression checks |
| TV1-DOC-02 | P1 | Implementation guide | PROPOSED | Reproducible setup and module integration guide; input from Members 2/3 |
| TV1-AI-01 | P2 | Shared AI provider configuration | IN_REVIEW | Shared Gemini service, bounded requests, strict JSON validation, offline smoke and regression verified. Requester confirmed live smoke passed on the second attempt after an initial timeout. [Evidence](TEST_PLAN.md#tv1-ai-01-shared-provider-verification) |
| TV1-DEPLOY-01 | P2 | Public deployment | PROPOSED | MVP stable, security review and end-to-end public verification |

## TV1-AUTH-01 endpoint status

| Endpoint | Status | Evidence or next step |
| --- | --- | --- |
| `POST /api/auth/register` | Implemented and verified | Commit `ae87fb6`. Eight registration regression checks passed. |
| `POST /api/auth/login` | DONE | Implementation and test results approved on 2026-12-06. Ten login checks passed, including compatibility with the existing middleware. |
| `GET /api/auth/me` | DONE | Implementation and test results approved on 2026-12-06. All 10 current-user checks and 18 Register and Login regression checks passed. |
| `POST /api/auth/logout` | DONE | MVP implementation and local results approved on 2026-12-06. All nine Logout checks and 28 regression checks passed. |
| Authentication security hardening | DONE | Implementation and results approved on 2026-12-06. All 17 hardening checks and 37 authentication regression checks passed. |

See the [test plan](TEST_PLAN.md#authentication-hardening-verification) for local verification evidence. The parent task remains `IN_PROGRESS` pending team approval of the shared authentication contract and verification of the remaining integration criteria.

## TV1-AUTH-03 demo status

The requester approved the Login, Register and Account demo screens. The local browser flow passed against the real API. The Admin User view now uses role-aware routing. Project/Task integration remains pending. See [frontend verification](TEST_PLAN.md#frontend-authentication-verification) and [Admin User verification](TEST_PLAN.md#admin-user-management-verification).

## TV1-USER-01 verification

The Account page supports editing the full name and changing the password through the live API. Browser and PostgreSQL verification passed, along with all 37 Auth regression cases and 17 hardening checks. See [profile and password verification](TEST_PLAN.md#profile-and-password-verification).

## TV1-ADMIN-02 handoff

The requester approved the complete local implementation on 2026-12-06. The Admin list and detail read live data, and confirmed deletion uses the verified PostgreSQL cascade. See [project management verification](TEST_PLAN.md#admin-project-management-verification) and [decision D17](DECISIONS.md).

## Dependencies and order

Documentation -> setup verification -> authentication contract/backend -> frontend authentication -> profile -> admin -> integration/testing -> guide/deployment. Shared AI work starts only after core Task Management is verified and the team approves the provider.

The dependency patch was merged into develop through PR #4. See the [test plan](TEST_PLAN.md#authentication-hardening-verification) for the latest dependency audit.
