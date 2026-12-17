# TaskFlow Implementation Guide

**Draft for review · 13 December 2026 · TV1-DOC-02**

Use this guide to run the current application locally and prepare a reproducible student demo. Chapters 3 and 4 cover a new local installation. Chapter 6 is the proposed public deployment runbook. Public acceptance is pending.

## 1. Release Scope and Ownership

| Source reviewed | Implemented behavior | Release status |
| --- | --- | --- |
| `origin/develop` at `e5c377a` | React workspace, password registration/login, profile, Admin users/projects, Project membership and dashboards, Tasks, assignments, Kanban, calendar, comments, activity, in-app notifications and database-backed attachments | Available on the guide's base. Baseline registration takes a name, email and password. Baseline Admin Project deletion still exists. |
| [PR #12](https://github.com/Ducxzambo/taskflow/pull/12), `78ecbaa` | Private profile fields, Admin safeguards, removal of Admin Project deletion, server-backed sessions, Google Sign-In, Gmail, email verification, recovery and security notifications | **IN_REVIEW**. The instructions marked **#12** require this implementation. |
| [PR #13](https://github.com/Ducxzambo/taskflow/pull/13), `4768175` | Shared Gemini provider, structured output validation and synthetic smoke command | **IN_REVIEW**. The instructions marked **#13** require this implementation. |
| [TV3 Task branch](https://github.com/Ducxzambo/taskflow/tree/7b2309873147f9c1abab474fcfae7983d178d2f3), `7b23098` | Reviewed submissions, private filesystem storage, UI language changes and detailed activity filters | Branch implementation. **TV3 and team lead to confirm inclusion** and storage before deployment. |
| Deployment and consumer features | Express serving the SPA in production, public site acceptance, Project/Task AI consumers and project `MANAGER` permissions | Outside the verified integrated baseline. The team approved the single-origin architecture. List each feature as available only after verification on the selected release. |

The documentation branch starts at the common base of #12 and #13. A reviewer can follow the pinned contracts while those PRs are open. For the public demo, record the exact integrated SHA and rerun the release checks. Both PRs edit `server/package.json`, `server/.env.example` and five TV1 documents. The earlier three-way preview found text conflicts in those two server files and in `API_CONTRACT.md` and `PROGRESS.md`. Verify that integration retains both smoke scripts, all three provider configurations and both sets of test evidence.

| Owner | Handoff |
| --- | --- |
| TV1 | Authentication, Administration, environment and provider configuration, public deployment and this guide. |
| TV2 | Project and membership authorization, dashboards, ERD, migration history, production baseline and Project AI integration. [Functional specification](member-2/FUNCTIONAL_SPECIFICATION.md) · [Schema](member-2/SCHEMA.md) |
| TV3 | Task authorization and workflows, shared UI, attachment implementation and Task AI integration. [Task contract](member-3/API_CONTRACT.md) · [Test plan](member-3/TEST_PLAN.md) |

## 2. Architecture and Request Flows

During development, the browser connects to Vite. Vite proxies `/api` to Express. For the approved public design, the browser connects to one HTTPS hostname. Express must serve the built SPA and the API from that origin. The current base has the API and a final JSON 404 handler. The production static handler and SPA routing are pending deployment work.

```mermaid
flowchart LR
    B[Browser] -->|Local| V[Vite dev server]
    V -->|/api| E[Express routes and middleware]
    B -. Public HTTPS target .-> R[Render Web Service]
    R -. SPA routes .-> C[React build in client/dist]
    R -. /api .-> E
    E --> S[Authorized module service]
    S --> P[Prisma] --> D[(PostgreSQL)]
    S -->|PR 12| M[Gmail API and Google OIDC]
    S -->|PR 13, optional| A[Shared Gemini provider]
```

**Registration and recovery (#12).** The browser requests a link. The backend stores a digest tagged with its purpose and queues delivery after the database work. Gmail acceptance is a transport result. The recipient opens the link and explicitly submits the form. The provider never receives the user's password.

```mermaid
sequenceDiagram
    actor U as User in browser
    participant A as TaskFlow API
    participant D as PostgreSQL
    participant M as Gmail sender
    U->>A: Register or request password reset
    A->>D: Check eligibility and limits, store token digest if eligible
    A-->>U: Generic 202
    A-->>M: Queue eligible verification or recovery notice
    M-->>U: Link to TaskFlow with token in URL fragment
    U->>A: Submit token and new credentials
    A->>D: Validate and consume once in transaction
    Note over A,D: Verification creates the verified account. Reset revokes sessions.
    A-->>U: 204 on success
    U->>A: Sign in explicitly
```

**Google Sign-In (#12).** The React callback is a browser route. The API completion route performs the exchange and identity checks.

```mermaid
sequenceDiagram
    participant B as Browser
    participant A as TaskFlow API
    participant G as Google
    B->>A: POST /api/auth/google/start
    A-->>B: Authorization URL and signed flow cookie
    B->>G: Authorize with state, nonce and PKCE
    G-->>B: Redirect to /auth/google/callback
    B->>A: POST /api/auth/google/complete with code, state and cookie
    A->>G: Exchange code and verify identity
    A->>A: Resolve Google sub and check account status
    A-->>B: TaskFlow JWT with sid on success
```

## 3. Local Setup and Configuration

### From a clean checkout

Use Git, Node.js 22.23.5 (the TV1 test version), npm and PostgreSQL with the command-line tools installed. TV1 regression ran with PostgreSQL 17 on Windows. Chrome is needed for browser regression. The examples use PowerShell from the repository root. On Linux/macOS, use `npm` in place of `npm.cmd`.

1. For a fresh copy, run `git clone --branch develop https://github.com/Ducxzambo/taskflow.git` and `cd taskflow`. Record `git rev-parse --short HEAD` and use Chapter 1 to identify which instructions apply. When a reviewer supplies a release SHA, use a clean checkout of that revision.
2. Install each package from its own lockfile. Create the ignored backend environment file only if it does not exist.

```powershell
npm.cmd --prefix server ci --include=dev
npm.cmd --prefix client ci --include=dev
if (-not (Test-Path -LiteralPath server/.env)) {
    Copy-Item -LiteralPath server/.env.example -Destination server/.env
}
```

3. Create an empty local PostgreSQL database reserved for this checkout and a login that owns it. For example, in pgAdmin create login `taskflow_dev` with a local password, then create database `taskflow_guide_dev` with that owner. Set the following entries in `server/.env` using a local editor. Keep live values out of Git, client builds, screenshots and support messages.

| Variable | Local value or rule |
| --- | --- |
| `DATABASE_URL` | `postgresql://taskflow_dev:<url-encoded-password>@localhost:5432/taskflow_guide_dev?schema=public`. Match the actual local host and port. |
| `JWT_SECRET` | A fresh random signing secret of at least 32 bytes. Generate it with a password manager. Use a different secret for each environment. |
| `CLIENT_URL`, `PORT` | `http://localhost:5173` and `5000`. Pick one browser hostname consistently for CORS, cookies and redirects. |
| `TASKFLOW_API_TARGET` | Optional environment of the Vite dev/preview process. Defaults to `http://localhost:5000`. Set it if the backend port changes. |
| #12 Google and Gmail | See provider setup below. Gmail delivery is required to finish a new password registration under #12. Existing eligible accounts can sign in independently of sending mail. |
| #13 AI | `AI_PROVIDER=disabled` by default. `mock` exercises structured responses offline. `gemini` requires `GEMINI_API_KEY`. `GEMINI_MODEL` defaults to `gemini-3.1-flash-lite`. |

4. Complete the **new local database** steps in Chapter 4. Start each process in a separate terminal at the repository root.

```powershell
# Terminal A
npm.cmd --prefix server run dev
```

```powershell
# Terminal B
npm.cmd --prefix client run dev
```

5. Open `http://localhost:5173/api/health`. Expect HTTP 200 and `database: connected`. Open `http://localhost:5173/login`. On the baseline, register from the UI or use a local seeded user. On #12, follow the verification flow or use an existing local fixture.

### Google integrations (#12)

| Purpose | Setup and first check |
| --- | --- |
| Sign-In | In Google Auth Platform configure branding and audience, then create a **Web application** OAuth client. Add the exact redirect `http://localhost:5173/auth/google/callback`. Leave Authorized JavaScript origins empty for this backend code exchange. Put `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in the backend environment. Restart the API. Use a permitted Google account and verify that a second sign-in returns the same TaskFlow user. |
| Gmail sender | Enable Gmail API for the sender project. Configure consent for the dedicated sender and the `https://www.googleapis.com/auth/gmail.send` scope. Use a separate Web OAuth client with redirect `https://developers.google.com/oauthplayground`. In OAuth Playground select your own client credentials, offline access and consent, authorize as the sender and exchange the code. Store `EMAIL_TRANSPORT=gmail`, `GMAIL_FROM_EMAIL`, `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET` and `GMAIL_REFRESH_TOKEN` on the backend. Restart the API. Run `npm.cmd --prefix server run mail:smoke` only when an actual send to the configured sender is intended. Record acceptance and Inbox/Spam receipt separately. |

For an External app in Testing, the sender's refresh token with `gmail.send` expires after seven days. Check delivery before the demo. The sign-in client uses `openid email profile` and has its own callback configuration. [TV1 configuration and API contract at #12](https://github.com/Ducxzambo/taskflow/blob/78ecbaa620fb8a439fa60f2302a8ce722fff9079/docs/member-1/API_CONTRACT.md) · [Google refresh-token policy](https://developers.google.com/identity/protocols/oauth2#expiration)

### Shared Gemini provider (#13)

Set `AI_PROVIDER=mock` in the backend environment and run `npm.cmd --prefix server run ai:smoke`. Expect `AI smoke: mock passed (offline)`. For an approved live check, select an eligible free-tier project in Google AI Studio, create a Gemini-restricted key and configure `GEMINI_API_KEY`, `GEMINI_MODEL=gemini-3.1-flash-lite` and `AI_PROVIDER=gemini`. Run the same command once with its synthetic input. `AI smoke: Gemini passed` means the script validated the reply. Return to mock or disabled for ordinary work. Both smoke commands run on the backend and require their respective PR. [AI Studio keys](https://aistudio.google.com/apikey) · [Provider contract and examples at #13](https://github.com/Ducxzambo/taskflow/blob/47681759161c2efec1351149302dbefb085375d5/docs/member-1/API_CONTRACT.md#shared-gemini-provider-tv1-ai-01)

## 4. Data Model, Migrations and Storage

Prisma schema and SQL history live under `server/prisma`. Users own projects and participate through project memberships. Tasks belong to a project and may reference an assignee. Comments, activity, notifications and attachments follow the task relationships. #12 adds private profile columns, account sessions, Google identity and action tokens. See the [TV2 ERD and migration handoff](member-2/SCHEMA.md) and the schema at the release SHA.

**New local database only.** Confirm the database name and owner from Chapter 3. Run the locked Prisma CLI through the package scripts:

```powershell
npm.cmd --prefix server run db:validate
npm.cmd --prefix server run db:generate
npm.cmd --prefix server run db:migrate
Push-Location server
npx --no-install prisma migrate status
Pop-Location
```

Expect all migrations from the checkout to be applied. To explore a disposable local database with an Admin, Owner and Member, run `npm.cmd run db:seed`. It creates demo fixtures and stores their password privately in `server/.env.demo.local`. Use the [demo data checklist](member-3/DEMO_DATA.md). Public provisioning of the first Admin needs a named operator and an approved procedure.

| Target | Migration inventory |
| --- | --- |
| Baseline | Six migrations from `20261203000000_baseline` through `20261207000300_task_attachments`. Attachment bytes and metadata are in PostgreSQL. |
| Baseline + #12 + #13 | Ten migrations. #12 adds `20261208000000_user_profile`, `20261208000100_auth_sessions`, `20261208000200_google_sign_in` and `20261208000300_email_verification`. #13 contributes no migration. Legacy users retain their verification state. Plan fresh sign-in for old sessionless JWTs. |
| If the TV3 submission branch is selected | Two additional migration directories at the reviewed tip, subject to integration. `20261208000000_task_submissions_storage` shares a time prefix with the TV1 profile migration. `20261211000000_detailed_task_activity` follows. TV2 verifies actual directory order and schema on both a clean database and an upgrade fixture. |

**Existing database.** TV2 compares the target schema, migration directories and `_prisma_migrations` before any change. A database created by manual SQL or `db push` needs a verified baseline. Preserve a backup and rehearse restore in a separate database. Apply pending migrations once per release using the reviewed checkout and Prisma 6 `migrate deploy`, which the `db:migrate` script invokes. Production recovery must preserve existing migration files and data. [Prisma baselining](https://www.prisma.io/docs/orm/prisma-migrate/workflows/baselining)

**Private files on the TV3 branch.** Metadata and hashes live in PostgreSQL, and file bytes live under `FILE_STORAGE_ROOT`. With legacy attachments, follow TV3's maintenance procedure: stop writes and cleanup, back up DB and files together, apply reviewed SQL, run `storage:migrate` against the intended durable storage, verify hashes and authenticated downloads, then reopen. Back up and restore metadata and files from the same checkpoint. The baseline uses a database-only backup for its attachments. [TV3 storage and export procedure](https://github.com/Ducxzambo/taskflow/blob/7b2309873147f9c1abab474fcfae7983d178d2f3/docs/member-3/STORAGE.md)

## 5. Module Integration and Permissions

| Operation | Integration rule |
| --- | --- |
| Identity and sessions (#12) | Login creates an `AuthSession` and a signed JWT carrying `sid`. Clients send a Bearer token. The backend checks the active account and owned, unexpired, unrevoked session. Listing/revoking sessions is caller-scoped. Password change/reset or locking an account revokes its sessions. |
| Registration and recovery (#12) | Registration accepts email and replies generically. The mailbox owner submits name and password on `/verify-email` before first sign-in. Reset uses a purpose-separated digest and a 15-minute single-use link on `/reset-password`. Reset revokes existing sessions and requires a separate login. Google-only, locked and ineligible accounts retain their restrictions. |
| Google identity (#12) | The backend validates Google identity and uses the stable `sub`. A first eligible sign-in creates a verified `USER`. A collision with an existing password account returns a conflict. Locked accounts cannot obtain a session. |
| Profile and Administration (#12) | Self-service updates accept permitted private fields. System role and status are protected. An active Admin may lock/unlock regular users and promote an active user. Locking or demoting an Admin is denied. Admin Project views provide list/detail, while Project Owner deletion stays in the workspace. |
| Projects and Tasks | Workspace routes check ownership or current membership even for an Admin. Owners manage projects, members and tasks. On the baseline, members may update status on their assigned tasks. Removing a member clears that member's assignments in the project. Use scoped services and eligible-assignee checks on every mutation. [Project contract](member-2/API_CONTRACT.md) · [Task contract](member-3/API_CONTRACT.md) |
| Notifications and Gmail (#12) | Task assignment has an in-app inbox on the base. Gmail delivers verification/recovery and eligible security events such as a new sign-in, password change and session revocation. A Gmail template alone does not establish a Task assignment or cancellation email integration. Review the selected TV3 triggers before listing those emails. |
| Shared AI (#13) | After authorizing the scoped read, TV2 may project only open/completed counts and TV3 may project status and an overdue flag. Call `generateStructured(descriptor, projection)` with a server-owned instruction, strict Zod input/output and mock fixture. Display validated suggestions for human review. Apply an accepted change through the module's normal authorized write. |

Each AI process allows two in-flight requests and ten starts per rolling minute. Input is capped at 8 KiB, the response at 64 KiB and generation at 1,024 output tokens. The default model uses minimal thinking. Timeout is 15 seconds. A timeout, quota refusal, blocked reply or malformed suggestion leaves normal Project/Task actions available. Keep raw descriptions, personal information, tokens and attachments outside the AI projection.

## 6. Public Deployment and Operations

**Approved topology, pending implementation.** Target a student demo on Render Free and Neon Free. The release waits for #12 and #13, the team lead's release SHA and the TV2/TV3 storage decision. Render Free sleeps after 15 idle minutes, can take about a minute to resume, and has ephemeral local storage. Neon Free currently lists 1 GB database storage and 100 CU-hours per project per month. Confirm current allowances in the chosen region before provisioning. [Render Free](https://render.com/docs/free) · [Neon pricing](https://neon.com/pricing)

The approved TV1-DEPLOY-01 demo release uses Supabase Free for both PostgreSQL and private object storage. Follow the [current demo deployment procedure](member-1/DEPLOYMENT.md) for that release. The choices below document the earlier hosting proposal.

### Choose storage before provisioning

| Free option | Fit and evidence required |
| --- | --- |
| **Neon PostgreSQL with the baseline attachment model** | Recommended for the free demo if the team selects the baseline Task scope. Current downloads are authorization-checked and file bytes persist in the DB. Limit demo data volume, monitor total DB size, and verify a 5 MB fixture survives restart and restore. |
| **Private object storage if TV3 requires submissions** | Supabase Free currently includes 1 GB file storage and 5 GB egress; projects may pause after a week of inactivity. A private bucket is a candidate only. TV3's current filesystem reads, writes, export and deletion jobs require an adapter. Preserve server-side authorization and draft privacy on every download, integrity hashes, cleanup and coordinated restore. Test membership removal, interrupted uploads, quota exhaustion, restart and backup before approval. Object credentials belong in the backend. Keep application PostgreSQL on Neon. [Supabase Free](https://supabase.com/pricing) · [Private buckets](https://supabase.com/docs/guides/storage/buckets/fundamentals) |
| **Existing school-hosted durable volume** | A zero-purchase candidate only if the team has an authorized host capable of running the backend with a private mounted volume, HTTPS, backups and an operator. TV3's existing filesystem interface fits this option. Confirm availability and revise the web host choice with the team lead. |

Setting `FILE_STORAGE_ROOT` to a directory on Render Free cannot provide durable uploads. The free choices for the current submission implementation depend on scope or engineering work. If none is approved, keep the submission release pending. [Render disk availability](https://render.com/docs/disks)

### Release checklist for the operator

1. **Pin the release.** Record SHA, scope, storage decision, region, deployment owner and known-good revision. Reconcile both PRs and run Chapter 7. Confirm restore on a disposable target. Use an approved demo mailbox and synthetic accounts. Keep automatic public deploys off until the release is signed off.
2. **Complete single-origin serving.** Mount the API and its JSON 404 handling before the SPA fallback. Serve only `client/dist`. Return built `index.html` for supported frontend GET navigation, including direct Google callback, verify and reset links. Missing assets must return 404. Keep private files and credentials outside static roots. Test the built artifact locally with Vite stopped.
3. **Set up Neon Free after approval.** Choose a region near Render, a separate release database and an operator for backups. Configure the pooled TLS connection as runtime `DATABASE_URL`. For the single migration process supply the direct TLS URL to the same database in its own `DATABASE_URL`. TV2 verifies target identity, migration status and baseline before applying. [Neon with Prisma](https://neon.com/docs/guides/prisma)
4. **Configure one Render Web Service.** Select Free, Node runtime, repository root as working directory and the approved release revision. Pin the tested Node version. Build with `npm --prefix server ci --include=dev && npm --prefix client ci --include=dev && npm --prefix server run db:generate && npm run build`. Start with `npm --prefix server start`. Set health path `/api/health`. The process reads Render's `PORT`. Render manages HTTPS for its hostname. [Render TLS](https://render.com/docs/tls)
5. **Set backend environment.** Use `NODE_ENV=production`, `CLIENT_URL=https://<public-host>` with no trailing slash, the runtime DB URL and a stable production-only `JWT_SECRET`. Add #12 sender and Sign-In settings from Chapter 3. Register exactly `https://<public-host>/auth/google/callback` on the Sign-In OAuth client. Verification and reset links must use the same origin. Leave AI disabled or mock until an approved synthetic live smoke. Keep keys out of `VITE_*` variables and build logs.
6. **Run migrations once, then release.** Free web services do not provide Render's paid pre-deploy hook. Use the approved release runner with the direct DB secret to run `npm --prefix server run db:migrate` for the recorded SHA. Confirm `prisma migrate status` via the local server package, and run the applicable TV3 export on the storage host before serving traffic. Schedule maintenance for incompatible upgrades. [Render deployment steps](https://render.com/docs/deploys)
7. **Inspect runtime behavior.** Check HTTPS, exact-origin CORS, OAuth callback cookie and DB health. The current auth limiter keys on `request.socket.remoteAddress`. Verify independence from two client networks behind Render's proxy, and retain the protection against spoofed forwarding headers. Enabling Express proxy trust alone does not change that socket read. Security mail dispatch and some counters are process-local; verify receipt and resend behavior after a cold start. Record only status, event type and sanitized diagnostics.
8. **Accept or roll back.** Run the public checks in Chapter 7, then record the URL, SHA and owner sign-off. Keep paid upgrades outside this free deployment plan.

**Rollback drill.** If the schema is compatible, redeploy the last known-good app artifact with its matching configuration, retain the signing secret and check health, login, projects and attachments. If migrations or storage are incompatible, stop writes and cleanup, preserve the failed state, and restore into a separate DB and matching storage checkpoint. TV2 verifies migration history and row counts. TV3 verifies known attachment hashes, privacy and downloads. Record writes made after the checkpoint for reconciliation before switching connections. On a first release with no known-good artifact, keep access closed until recovery is verified. A code rollback alone cannot reverse a database migration.

## 7. Verification and Handover

### Reproduce the checks

Run from the repository root after installing and generating Prisma Client. Use disposable databases for regression. `test:db` initializes its own temporary cluster. `test:http` runs HTTP and TV2 integration using isolated databases. `test:integration` builds the server then calls the HTTP suite. On Windows set the installed PostgreSQL bin path. Set `CHROME_BIN` if Chrome uses a non-default location.

```powershell
npm.cmd test
npm.cmd run typecheck
npm.cmd run lint
npm.cmd run build
$env:POSTGRES_BIN = 'C:\Program Files\PostgreSQL\17\bin'
npm.cmd run test:db
$env:TASKFLOW_BROWSER_TEST = '1'
npm.cmd run test:integration
```

**Evidence boundary.** The recorded #13 run passed 27 tests and 137 HTTP checks plus browser and TV2 regression. Its first owner-run live Gemini smoke timed out for an undetermined reason; the second returned `AI smoke: Gemini passed`. #12 records real Gmail and Google Sign-In checks, including login after unlocking. Provider acceptance and confirmed delivery are recorded separately. These results refer to the reviewed branches. The combined SHA and public deployment still need a run. [TV1 authentication evidence](https://github.com/Ducxzambo/taskflow/blob/78ecbaa620fb8a439fa60f2302a8ce722fff9079/docs/member-1/TEST_PLAN.md) · [AI evidence](https://github.com/Ducxzambo/taskflow/blob/47681759161c2efec1351149302dbefb085375d5/docs/member-1/TEST_PLAN.md)

| Public acceptance check | Evidence to record |
| --- | --- |
| Routing and availability | HTTPS redirect and certificate, `/api/health` returning 200 with DB connected, unknown API path giving JSON 404, direct page reload on desktop/mobile, and a verification link opened after an idle period. |
| Authentication and Gmail | Register a test mailbox, confirm receipt, verify and sign in. Reset and log in with the new password. Test expired/used links and revoke a second browser session. Record Inbox/Spam separately from `accepted`. Verify Google first/repeat sign-in, conflicting email and locked account. Test Admin safeguards and owner-only project deletion on synthetic fixtures. |
| Projects, Tasks and files | Owner creates project, adds Member, assigns a Task; Member updates permitted status. Outsider receives no project data. Remove Member and recheck access. Upload and recover a fixture after redeploy. When submissions are in scope also verify private draft visibility, review transitions and matching hash after restore. |
| AI and operational limits | Run offline smoke. If live AI is in release scope, use the fixed synthetic sample. Confirm rate-limit behavior behind the proxy, safe failure and ordinary workflows with AI disabled. |
| Recovery | Record last good SHA, backup time, restore target, verified file and database results, owner and decision. Omit credentials, tokens, OAuth query strings and reset links from evidence. |

### Items awaiting sign-off

- **TV2:** approve the release ERD, migration order and baseline for the chosen database, including upgrade rehearsal and restore evidence. Verify current project roles and whether any MANAGER behavior is in scope.
- **TV3:** select Task release SHA, UI language, attachment model and any Submit/Review scope. For private storage, provide tested durability, authorization, legacy export and restore evidence. Align README and demo steps with the selected release.
- **TV1 and team lead:** record integrated SHA after #12/#13 review, free hosting selection, hostname, service owners, OAuth audience, sender readiness, first Admin provisioning and rollback owner. For TV1-DOC-02, a second member reproduces setup from a clean checkout, exercises an Owner/Member/Task flow and identifies the correct recovery procedure. The requester accepts the guide after TV2/TV3 review. TV1-DEPLOY-01 has a separate gate: record the actual public URL, public smoke results and recovery evidence for the approved release.
