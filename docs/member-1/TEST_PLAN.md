# Member 1 test plan

Status: PLANNED. No runtime test evidence is available yet. Run against a local test database with non-sensitive demo data, following team migration rules. Never reset shared data.

| ID | Scenario | Expected result | Result |
| --- | --- | --- | --- |
| S01 | Prisma validate/generate; server typecheck/build | Commands succeed | NOT RUN |
| S02 | Client typecheck/build using actual scripts | Commands succeed | NOT RUN |
| S03 | GET /api/health, valid DB | 200 and database connected | NOT RUN |
| S04 | Request an unknown route | 404, safe error response | NOT RUN |
| A01 | Register valid/invalid/duplicate email; attempt ADMIN role | 201 USER; 400; 409; no privilege escalation | NOT RUN |
| A02 | Login correct/wrong credentials; LOCKED user | Token for valid active user; invalid/locked rejected | NOT RUN |
| A03 | /auth/me with valid/missing/expired/invalid signature token | 200 safe user or 401 | NOT RUN |
| A04 | Lock a user who already has a valid token | Protected API immediately rejects locked user | NOT RUN |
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

## Evidence template
For each execution record date, commit SHA, command or request, test environment, expected vs actual status, PASS/FAIL, sanitized evidence and linked task. Never include real secrets or tokens.
