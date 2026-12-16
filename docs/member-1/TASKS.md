# Member 1 backlog

Draft task IDs and scope for review; not yet an approved team backlog. DONE requires passing acceptance criteria and requester approval under AGENTS.md.

| ID | Priority | Scope | Status | Acceptance criteria |
| --- | --- | --- | --- | --- |
| TV1-DOC-01 | P0 | Initialize member context and plans | PROPOSED | Seven documents reviewed; no unapproved contract changes |
| TV1-SETUP-01 | P0 | Verify existing project foundation | IN_PROGRESS | Local env, Prisma validate/generate, client/server build and typecheck, health API and frontend integration verified |
| TV1-AUTH-01 | P0 | Auth backend: register/login/logout/me | IN_PROGRESS | Validation, bcrypt, JWT and active account checks; agreed contract; negative tests |
| TV1-AUTH-02 | P0 | Shared authorization infrastructure | IN_REVIEW | Admin routes use the approved database-backed guard. Project/Task routes use the shared middleware; cross-module acceptance remains open. |
| TV1-AUTH-03 | P0 | Auth frontend and protected routes | IN_REVIEW | Login/register, Auth Context, restore session, logout and role-aware routes |
| TV1-AUTH-04 | P1 | Field validation for Login, Register, Edit Profile and Change Password | IN_REVIEW | Inputs have accessible labels and custom Vietnamese field feedback without native `required` attributes. Focus moves to the first invalid field. Existing Zod validators also reject invalid API requests. |
| TV1-AUTH-05 | P1 | English field guidance and validation across authentication and profile forms | IN_REVIEW | Seven missing hints, live new-password rules, endpoint-specific email limits, persistent inline validation, first-error focus and approved Profile field names on HTTP 400. [Checks and limitations](TEST_PLAN.md#tv1-auth-05-form-guidance-and-validation) |
| TV1-RBAC-01 | P1 | Audit and harden system authorization | IN_REVIEW | Admin Project reads recheck active Admin access in their data transaction. Direct API and scoped service checks cover denied requests and current role or status changes. |
| TV1-SESSION-01 | P1 | Server-backed sessions, cross-tab cookies and revocation | IN_REVIEW | A new tab and reload restore the existing browser session. Cookie mutations enforce the frontend origin and CSRF header. Logout and current-session revocation propagate across tabs. [Cross-tab verification](TEST_PLAN.md#tv1-session-01-cross-tab-cookie-verification) |
| TV1-AUTH-GOOGLE | P1 | Sign in with Google via OAuth 2.0 and OpenID Connect | IN_REVIEW | Live first and returning login, individual revocation, local email collision and locked-account rejection were observed. After unlock, the same verified user signed in again at 21:53 ICT; a third session was recorded and the operator confirmed the notice in Spam. [Live evidence and mailbox limitations](TEST_PLAN.md#google-sign-in-configuration-check) |
| TV1-MAIL-01 | P1 | Shared Gmail transport and Vietnamese transactional templates | IN_REVIEW | The operator confirmed the sender smoke in Inbox with correct Vietnamese HTML at 20:56 ICT on 2026-12-12. Timeout and duplicate suppression passed simulated tests. |
| TV1-MAIL-02 | P1 | Email notices for password changes, new sign-ins and self-service session revocation | IN_REVIEW | Retry, ownership, concurrency and mail-failure cases pass on disposable PostgreSQL. The operator confirmed live receipt for sign-in, password change, single-session revocation and sign-out-all. [Live evidence](TEST_PLAN.md#live-gmail-readiness-on-2026-12-12) |
| TV1-VERIFY-01 | P1 | Verify mailbox ownership before new password account creation | IN_REVIEW | Two live registration requests produced one Gmail acceptance and one operator-confirmed Inbox message. The operator activated the account through the link; the isolated API returned 204 and subsequent password sign-in returned 200. |
| TV1-RECOVERY-01 | P1 | Forgot password and password reset | IN_REVIEW | Active verified password accounts can reset through a 15-minute, single-use link. The reset invalidates sessions and other links atomically and queues a completion notice. Staging recorded reset and completion mail acceptance. The operator confirmed receipt and login with the new password. |
| TV1-USER-01 | P1 | Profile and password change | DONE | Self-only profile updates, current-password verification, conditional password writes and the real browser flow passed. Requester approved on 2026-12-06. |
| TV1-USER-02 | P1 | Add private phone, job title and bio to self-service profile | IN_REVIEW | Authorization, validation, persistence, clearing optional fields and response isolation pass. The additive migration passes on disposable PostgreSQL. |
| TV1-ADMIN-01 | P1 | Admin user management | DONE | Live Admin API and browser UI approved. Search, filtering, pagination, statistics, role/status changes and concurrent last-admin protection passed. |
| TV1-ADMIN-02 | P1 | Admin project management | DONE | The requester approved the verified local list, search, pagination, statistics and detail. TV1-ADMIN-03 supersedes the original deletion policy. |
| TV1-ADMIN-03 | P1 | Restrict project deletion to workspace owners | IN_REVIEW | Admin project views omit the deletion action. The former Admin DELETE route returns 404 for active admins. Workspace owners can still delete their own projects, and Admin reads and user management pass regression checks. |
| TV1-ADMIN-04 | P1 | Protect Admin accounts from locking and demotion | IN_REVIEW | Admin locking and demotion are rejected at the API. Active Admins can lock and unlock Users. Locked-user promotion is rejected. Direct, concurrent and browser cases pass. |
| TV1-TEST-01 | P0/P1 | Integration and security testing | IN_REVIEW | Isolated PostgreSQL and Chrome regression passed. Live Gmail authentication flows passed operator checks. Live Google first/return, collision and revocation were verified; the exact historical 401 reason, remaining mailbox evidence and application database rollout are open. [Audit evidence](TEST_PLAN.md#authentication-integration-audit-on-2026-12-11) |
| TV1-DOC-02 | P1 | Implementation guide | IN_REVIEW | [Seven-chapter draft](https://github.com/Ducxzambo/taskflow/blob/f97e41c62018b5889178369b64815022dc71e199/docs/IMPLEMENTATION_GUIDE.md). Pending TV2 migration/permission review, TV3 storage/scope review and clean-checkout reader verification. |
| TV1-AI-01 | P2 | Shared AI provider configuration | IN_REVIEW | Shared Gemini service, bounded requests, strict JSON validation, offline smoke and regression verified. Requester confirmed live smoke passed on the second attempt after an initial timeout. [Evidence](https://github.com/Ducxzambo/taskflow/blob/47681759161c2efec1351149302dbefb085375d5/docs/member-1/TEST_PLAN.md#tv1-ai-01-shared-provider-verification) |
| TV1-DEPLOY-01 | P2 | Public deployment | IN_REVIEW | Demo live on Render Free. Production acceptance and disposable restore rehearsal recorded. PR #21 ready for team lead review. |

## TV1-AUTH-01 endpoint status

| Endpoint | Status | Evidence or next step |
| --- | --- | --- |
| `POST /api/auth/register` | Verification required for new password accounts | Updated by `TV1-VERIFY-01` to accept email only and return a generic verification response. |
| `POST /api/auth/login` | DONE | Implementation and test results approved on 2026-12-06. Ten login checks passed, including compatibility with the existing middleware. |
| `GET /api/auth/me` | DONE | Implementation and test results approved on 2026-12-06. All 10 current-user checks and 18 Register and Login regression checks passed. |
| `POST /api/auth/logout` | DONE | The original endpoint was approved on 2026-12-06. Server-side revocation is in review under `TV1-SESSION-01`. |
| Authentication security hardening | DONE | Implementation and results approved on 2026-12-06. All 17 hardening checks and 37 authentication regression checks passed. |

See the [test plan](TEST_PLAN.md#authentication-hardening-verification) for local verification evidence. The parent task remains `IN_PROGRESS` pending team approval of the shared authentication contract and verification of the remaining integration criteria.

## TV1-AUTH-03 demo status

The requester approved the Login, Register and Account demo screens. The local browser flow passed against the real API. The Admin User view now uses role-aware routing. Shared routes are exercised in the combined regression; formal cross-module acceptance remains open. See [frontend verification](TEST_PLAN.md#frontend-authentication-verification) and [Admin User verification](TEST_PLAN.md#admin-user-management-verification).

## TV1-USER-01 verification

The Account page supports editing the full name and changing the password through the live API. Browser and PostgreSQL verification passed, along with all 37 Auth regression cases and 17 hardening checks. See [profile and password verification](TEST_PLAN.md#profile-and-password-verification).

## TV1-ADMIN-02 handoff

The requester approved the complete local implementation on 2026-12-06. The Admin list and detail read live data. The original approval and the new owner-only deletion policy are recorded in [decisions D17 and D18](DECISIONS.md).

## RBAC and Authentication roadmap for team review

### Current implementation

| Area | Existing behavior | Gap |
| --- | --- | --- |
| System authorization | `User.role` is `USER` or `ADMIN`. Registration assigns `USER` on the server. Admin requests check the current database role and account status. Admin User changes protect the actor and the last active Admin. Admin Project supports global list and detail views. | System permissions are implicit in the Admin guard and individual endpoints. |
| Project authorization | `Project.ownerId` identifies the owner. Other participants are identified by `ProjectMember`. The owner manages the project and membership. A current assigned member can change only their task status. | Memberships have no delegated project role. Project and task services encode the existing policy separately. |
| Authentication and recovery | Register starts mailbox verification with a generic response. Confirmation creates a verified account and Login issues the standard session. `/auth/me`, Logout and authenticated password change remain available. Password recovery uses a distinct purpose, generic acceptance and session revocation. Verification and recovery apply peer limits and persisted recipient quotas. | Recovery by email requires a verified address and a local password. Legacy account access is unchanged. Live verification and recovery receipt were confirmed by the operator. |
| Sessions and history | A TaskFlow Bearer JWT is bound to an active `AuthSession`. Logout, account locking and password changes revoke sessions server-side. Users manage their own sessions in Account. | Durable login history and MFA remain roadmap items. Password recovery and Google sign-in are in review. |
| Profile | The private self-service profile shows name, login email, ID, role, status and optional phone, job title and bio. The strict validator allows edits to name and the three optional fields. | Apply the separately approved migration to the application database after TV2 coordinates its migration history. See [D19](DECISIONS.md). |

### Proposed Role and Permission matrix

System roles stay `USER` and `ADMIN`. A system role establishes access to system operations. A Project role or ownership establishes access to a particular workspace. The application checks both the actor and the target record server-side on every request. [OWASP authorization guidance](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html)

| System permission | `USER` | `ADMIN` |
| --- | --- | --- |
| `account.self.manage` | Own profile, credentials, sessions and login history | Same self-service permissions |
| `project.create` | Yes, caller becomes owner of the new project | Yes, same ownership rule |
| `admin.users.read` and `admin.users.manage` | No | Yes, subject to the Admin account safeguards in [D22](DECISIONS.md) |
| `admin.projects.read` | No | Yes, through the existing Admin list and detail endpoints |
| Workspace membership, Task mutation or Project deletion based on the system role alone | No | No. Evaluate the Project policy for each request |

| Project permission | `OWNER` | `MANAGER` (schema and enforcement pending) | `MEMBER` |
| --- | --- | --- | --- |
| `project.read`, `project.members.read`, `task.read` | Yes | Yes | Yes |
| `project.update`, `project.delete` | Yes | No | No |
| `project.members.manage`, `project.roles.assign` | Yes, for eligible non-owners in this project | No | No |
| `task.create`, `task.update`, `task.assign` | Yes | Yes, within this project | No |
| `task.status.update` | Any task in this project | Any task in this project | Assigned tasks only and status field only |
| `task.delete` | Yes | No | No |
| Comments and attachments | Apply the current participant, author, uploader and owner rules | Same existing rules | Same existing rules |

`OWNER` comes from `Project.ownerId`. TV2 would add a separate `ProjectMember.role` enum for `MEMBER` and `MANAGER`, with `MEMBER` as the default for existing memberships and for invitations. A role change must target a current member of the same project. The role endpoint would reject `OWNER`, system roles and unknown payload fields. The owner retains the existing rules for owner removal and project deletion. Project roles stay scoped to their project and are read from the database at the time of authorization. Task writes and role or membership changes need coordinated transaction checks so a concurrent downgrade or removal cannot leave a stale permission in effect. Review the membership and task policy together before enabling Manager assignments.

### Sequential implementation order

Each item requires a separate scope approval and review. Complexity reflects the codebase, integration and verification cost. Table and endpoint names are proposals.

| Order and ID | Scope and complexity | Database impact and coordination |
| --- | --- | --- |
| 1. `TV1-RBAC-01` | **Medium.** System authorization changes and regression tests are in review. Admin Project reads apply the database-backed Admin rule inside their data transaction. | System permissions reuse `User.role` and require no migration. |
| 2. Project-role integration | **High.** The team lead approved `MANAGER` for delegated Task management. Review role storage and Task enforcement separately, then enable grants after both pass. | TV2 owns the additive `ProjectMember.role` migration and membership API. TV3 owns the Task permission mapping and verifies assignment and membership race paths. TV1 provides the system identity boundary and permission regression cases. |
| 3. `TV1-SESSION-01` | **High.** Server-backed sessions, caller-only management and JWT revocation are in review. | TV2 approved the `AuthSession` migration, which passed on disposable PostgreSQL. Deployment requires the migration and a coordinated cutover for JWTs without `sid`. |
| `TV1-AUTH-GOOGLE` | **High.** Google sign-in is implemented and in review. It validates Google credentials and issues TaskFlow sessions. The staging client completed live first and returning sign-in. | `googleSubject` is unique and nullable. `passwordHash` is nullable for Google-only accounts. Email matches are rejected without linking. [Google OpenID Connect](https://developers.google.com/identity/openid-connect/openid-connect) |
| 4. `TV1-MAIL-01` | **Medium.** Shared sending service, Vietnamese templates, Gmail OAuth transport and an operator smoke command are in review. The operator confirmed live sender smoke and authentication email delivery. | Process-local queue and duplicate suppression require no schema changes. TV2 reviews any persistent mail queue. TV3 owns integration of Task events. [Mail contract and configuration](API_CONTRACT.md#tv1-mail-01-internal-email-delivery) |
| 5. `TV1-VERIFY-01` | **High.** In review. New password accounts only exist after mailbox confirmation with a password chosen by the mailbox owner. Resend and generic acceptance are implemented. Legacy access remains available. | Migration adds `User.emailVerifiedAt` and a purpose-bound `AuthActionToken` store. Coordinate the application database rollout with TV2; the staging Gmail sender is verified. [Verification contract](API_CONTRACT.md#tv1-verify-01-email-verification) |
| 6. `TV1-RECOVERY-01` | **High.** In review. Forgot Password and Reset Password provide generic acceptance, throttled resend, single-use completion and a post-commit notice. | Reuse `AuthActionToken` and existing sessions with no additional migration. [Recovery contract](API_CONTRACT.md#tv1-recovery-01-password-recovery) |
| 7. `TV1-AUDIT-01` | **Medium.** Show users a paginated history of their sign-ins and relevant security events. Set limits on collected data and retention before exposing history. | Add `AuthEvent`, indexed by user and time. Store event type, timestamp and outcome. Add limited device or network information only with a defined purpose and retention policy. TV2 reviews indexing and retention. |
| 8. `TV1-MAIL-02` | **Medium.** In review. Send notices after a signed-in password change, a new password or Google session, and an explicit session revocation. Password recovery retains its completion notice. | Use the existing verified address, Email Service and process-local deduplication. No schema change. Task-event email remains a separate TV2/TV3 coordination item. [Security mail contract](API_CONTRACT.md#tv1-mail-02-account-security-notices) |
| 9. `TV1-USER-02` | **Low to medium.** Implemented ahead of remaining Authentication work at the requester's direction. Private profile reads, edits and optional-field clearing are in review. | The TV2-approved additive migration was verified on disposable PostgreSQL. The private fields are scoped to the account owner. |
| 10. `TV1-MFA-01` | **High, conditional.** Consider TOTP for Admins after sessions, verified email and recovery are stable. Enable it only when setup, recovery, factor replacement and testing can be completed. | If approved, add encrypted factor secrets and hashed single-use recovery codes. Protect enrollment and factor changes with reauthentication. Throttle verification, reject replay and issue the authenticated session only after the challenge succeeds. [OWASP MFA guidance](https://cheatsheetseries.owasp.org/cheatsheets/Multifactor_Authentication_Cheat_Sheet.html) |

### Security and release gates

- Validate authorization from server-owned IDs, roles and relationships. Apply strict Zod inputs, resource filters and separate permissions for assignment, membership-role changes and deletion. Preserve the current concealed response for inaccessible projects and tasks. [OWASP authorization guidance](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html)
- Decide the JWT cutover before session deployment. Choose a rollout that declines legacy JWTs once session checks are required, prompts sign-in and preserves `request.auth.userId` for existing callers. Revoke sessions after password reset or authenticated password change, and coordinate revocation when locking accounts or changing system privileges. Require HTTPS and enforce expiry on the server. Keep refresh tokens out of this slice. A later cookie-based flow must review CSRF and cookie scope. [OWASP session management guidance](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)
- Use opaque, cryptographically random tokens bound to the subject and purpose. Store only their digests in `AuthActionToken` with expiry and consumption state. Use an approved HTTPS origin, suppress URLs and tokens from logs and referrers, and perform consumption by explicit `POST`. The registration implementation uses generic acceptance and lets the mailbox owner choose the new credential. [OWASP password recovery](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html) [OWASP email verification](https://cheatsheetseries.owasp.org/cheatsheets/Email_Validation_and_Verification_Cheat_Sheet.html)
- Match public recovery and verification request responses across account states, including status, message and observable response timing. Limit both trusted client-IP and normalized-account request rates. Confirm proxy trust and shared limiter state in multi-instance deployments. Log only the security events needed, with bounded retention and no credentials, raw tokens or full reset URLs. [OWASP authentication guidance](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html) [OWASP logging guidance](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html)
- Agree on the proposed Manager permissions, legacy verification policy, session cutover, mail sender and audit retention before their respective implementations. See the [security acceptance matrix](TEST_PLAN.md#rbac-and-authentication-roadmap-acceptance).

## Dependencies and order

Documentation -> setup verification -> authentication contract/backend -> frontend authentication -> profile -> admin -> integration/testing -> guide/deployment. Shared AI work starts only after core Task Management is verified and the team approves the provider.

The dependency patch was merged into develop through PR #4. See the [test plan](TEST_PLAN.md#authentication-hardening-verification) for the latest dependency audit.
