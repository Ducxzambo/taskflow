# TaskFlow

TaskFlow uses React and TypeScript with Express, Prisma and PostgreSQL. The task workspace supports project task creation, details, editing, assignment, status, priority, deadlines, deletion, search, filters, sorting, My Tasks and Kanban.

The application interface uses English across authentication, profiles, administration, projects, tasks and notifications. Dates and numbers use British English (`en-GB`), while deadline times retain the browser's local timezone.

The combined application integrates Member 1 authentication, account and administration, Member 2 project and membership management with dashboards, and Member 3 Task Management. This integration includes `origin/develop` at `122b78f`. Administrative project views are read-only. Project owners can delete their own projects from the workspace.

Task details also support author-owned comments and field-change history. The shared header contains an assignment notification inbox with unread filtering, pagination and read marking. New assignments and updates record their events transactionally. Apply `20261207000200_task_collaboration` through the normal migration command before using these screens against an existing database.

Activity is a day-grouped timeline with actor/action/date filters and expandable before/after details. It records task creation/updates, comments, requirement files and submission/review outcomes, using historical actor names and bounded text previews. Private draft actions and file downloads are excluded. Apply `20261211000000_detailed_task_activity` for structured events; existing history remains readable.

Project Tasks and My Tasks include a **Show calendar** view with month/week navigation and selected-day deadlines. Dates use the browser's timezone and respect current filters. Each task separates **Task requirements** (owner-managed text/files) from **Work submissions** (private assignee drafts and immutable submitted versions). Owners accept results or request changes before completion. Kanban, filters and dashboards include Awaiting review.

PNG/JPEG/WebP/PDF files are stored in a private backend directory selected by `FILE_STORAGE_ROOT` (default `server/storage`); PostgreSQL holds metadata, storage keys and integrity hashes. Each requirements section or submission allows ten files up to 5 MB each. Current project access is required for downloads, and drafts are visible only to their author. See the [storage deployment and backup guide](docs/member-3/STORAGE.md) before upgrading from database-backed attachments. Migration `20261208000000_task_submissions_storage` preserves old bytes in an export queue until their external files are verified.

## Local setup

Use Node.js compatible with Vite 8 and PostgreSQL. Verification used Node.js 24 and PostgreSQL 19 on Windows.

```powershell
npm.cmd ci --prefix server
npm.cmd ci --prefix client
Copy-Item server/.env.example server/.env
```

Configure `DATABASE_URL` and a random `JWT_SECRET` of at least 32 bytes in `server/.env`. Keep credentials local. `CLIENT_URL` defaults to `http://localhost:5173` and the API defaults to port 5000.

For a new empty application database, run the committed migrations and generate the client.

```powershell
npm.cmd --prefix server run db:migrate
npm.cmd --prefix server run db:generate
npm.cmd --prefix server run storage:migrate
```

For an existing database, inspect its migration history with Member 2 before deployment. A database created through `db push` or manual SQL requires an appropriate baseline before `migrate deploy`. Back up existing data before database deployment. The nullable task creation timestamp preserves unknown historical dates as null.

Start the API and client in separate terminals.

```powershell
npm.cmd --prefix server run dev
npm.cmd --prefix client run dev
```

Open `http://localhost:5173`. Vite forwards `/api` to `http://localhost:5000`. Set `TASKFLOW_API_TARGET` in the client process when the API uses another address. Register a user or sign in with an existing account. Open Projects from Account, create a project, add registered users through Members, then open Tasks from the project tabs. Dashboard task titles link to their task details. My Tasks lists the caller's assigned work across accessible projects.

## Permissions and behavior

Project owners manage tasks. Members can read their project's tasks and update only the status of tasks assigned to them. Admins use the same project relationships on task routes. The server validates current membership and active assignee eligibility for writes.

Creation requires a title and priority. Description, deadline and assignee are optional. New tasks start in `TODO`. Owners/assignees can start work; submitting results sets `IN_REVIEW`. Only owner acceptance sets `DONE`; requesting changes returns to `IN_PROGRESS`. Reassignment/removal supersedes pending results and invalidates private drafts while preserving history. Historical completed tasks retain `DONE` without invented submissions. Deadlines use ISO 8601 timestamps with timezones, accept past dates, and display in the browser timezone. Null clears optional fields. Deletion requires confirmation in the UI and permanently removes the task; queued cleanup removes its stored files.

Search matches title without case sensitivity. Filters combine status, priority and assignee. Sorting supports task ID, deadline and creation date, with null dates last and ID tie breaking. My Tasks returns only the caller's assigned tasks in projects they can still access. Kanban uses the same authorized status update API and supports keyboard-operated selects.

## Verification

```powershell
npm.cmd test
npm.cmd run typecheck
npm.cmd run lint
npm.cmd run build
npm.cmd run test:db
npm.cmd run test:http
npm.cmd run test:integration
```

`test:db` uses an isolated PostgreSQL cluster in standalone mode. `test:http` starts its own isolated cluster on a free loopback port and runs the original Member 2 integration suite against a second isolated database. `test:integration` builds the server first and runs that combined suite. Both retain test files under ignored `server/work`. Set `POSTGRES_BIN` if PostgreSQL executables are outside `C:/Program Files/PostgreSQL/19/bin`.

To include the browser smoke test, install Chrome locally and run the following. Set `CHROME_BIN` for a custom executable path. The browser test chooses a free loopback port for its isolated Vite instance and can run alongside an existing development server.

```powershell
$env:TASKFLOW_BROWSER_TEST = '1'
npm.cmd run test:integration
```

The scripts use disposable fixtures and stop their database process on completion. Application database migration and deployment remain separate from the automated test commands.

## Delivery and review

Create local sample accounts, six projects and 24 tasks with `npm.cmd run db:seed`. The generated demo password is stored in ignored `server/.env.demo.local`. The [demo data checklist](docs/member-3/DEMO_DATA.md) lists accounts, roles and manual checks for all three members' implemented functions.

- [Task API](docs/member-3/API_CONTRACT.md)
- [Test evidence](docs/member-3/TEST_PLAN.md)
- [Progress and pending work](docs/member-3/PROGRESS.md)
- [Demo presentation](docs/member-3/PRESENTATION.html)

Project owners can select **Generate tasks with AI** on the project task list. Task details offer **Break down with AI**, **Suggest description with AI** and **Suggest priority with AI**. The AI preview uses the non-sensitive brief entered for that request. Owners review and confirm changes in the standard task form.

Set `AI_PROVIDER=mock` in the backend environment for offline previews. For Gemini, set `AI_PROVIDER=gemini` and `GEMINI_API_KEY`. `GEMINI_MODEL` defaults to `gemini-3.1-flash-lite`. See the [shared provider contract](docs/member-1/API_CONTRACT.md#shared-gemini-provider-tv1-ai-01) and [task AI contract](docs/member-3/API_CONTRACT.md#task-ai-previews-2026-12-14).
