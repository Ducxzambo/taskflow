# Member 1 backlog

Draft task IDs and scope for review; not yet an approved team backlog. DONE requires passing acceptance criteria and requester approval under AGENTS.md.

| ID | Priority | Scope | Status | Acceptance criteria |
| --- | --- | --- | --- | --- |
| TV1-DOC-01 | P0 | Initialize member context and plans | PROPOSED | Seven documents reviewed; no unapproved contract changes |
| TV1-SETUP-01 | P0 | Verify existing project foundation | IN_PROGRESS | Local env, Prisma validate/generate, client/server build and typecheck, health API and frontend integration verified |
| TV1-AUTH-01 | P0 | Auth backend: register/login/logout/me | IN_PROGRESS | Validation, bcrypt, JWT and active account checks; agreed contract; negative tests |
| TV1-AUTH-02 | P0 | Shared authorization infrastructure | IN_REVIEW | Requester approved the database-backed guard and browser verification. Production Admin routing and Project/Task integration remain pending. |
| TV1-AUTH-03 | P0 | Auth frontend and protected routes | IN_REVIEW | Login/register, Auth Context, restore session, logout and role-aware routes |
| TV1-USER-01 | P1 | Profile and password change | DONE | Self-only profile updates, current-password verification, conditional password writes and the real browser flow passed. Requester approved on 2026-12-06. |
| TV1-ADMIN-01 | P1 | Admin user management | PROPOSED | Search/filter, lock/unlock, role changes; prevent unauthorized actions |
| TV1-ADMIN-02 | P1 | Admin project management | PROPOSED | Agreed listing/deletion policy and integration with Member 2 |
| TV1-TEST-01 | P0/P1 | Integration and security testing | PROPOSED | Recorded Postman/UI evidence and regression checks |
| TV1-DOC-02 | P1 | Implementation guide | PROPOSED | Reproducible setup and module integration guide; input from Members 2/3 |
| TV1-AI-01 | P2 | Shared AI provider configuration | PROPOSED | Core Task Management verified first; approved provider, server-only secrets and safe error handling |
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

The requester approved the Login, Register and Account demo screens. The local browser flow passed against the real API. Role-aware feature routing and Project/Task integration remain pending. See [frontend verification](TEST_PLAN.md#frontend-authentication-verification).

## TV1-USER-01 verification

The Account page supports editing the full name and changing the password through the live API. Browser and PostgreSQL verification passed, along with all 37 Auth regression cases and 17 hardening checks. See [profile and password verification](TEST_PLAN.md#profile-and-password-verification).

## Dependencies and order

Documentation -> setup verification -> authentication contract/backend -> frontend authentication -> profile -> admin -> integration/testing -> guide/deployment. Shared AI work starts only after core Task Management is verified and the team approves the provider.

The dependency patch was merged into develop through PR #4. See the [test plan](TEST_PLAN.md#authentication-hardening-verification) for the latest dependency audit.
