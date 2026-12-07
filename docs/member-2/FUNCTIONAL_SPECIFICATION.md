# TV2 functional specification

## Actors and access

An active signed-in account can create projects and view its own workspace. A project's Owner can edit the project, delete it and manage its membership. A Member can view project details, members and progress for joined projects. A system Admin uses the separate TV1 administration routes. The TV2 routes apply the same owner or membership scope to system Admins as to other accounts.

## Project management

- The project list shows projects the caller owns or has joined. It supports literal case-insensitive name search, status filters and stable sorting by name or creation date.
- Creating a project requires a trimmed name of 1–100 characters. The description is optional and limited to 2,000 characters. Status defaults to `ACTIVE` and remains independent of task completion.
- Creation saves the project and its Owner membership in one transaction. Only the Owner can update the name, description or status. Valid statuses are `ACTIVE`, `COMPLETED` and `ARCHIVED`.
- The Owner confirms deletion in the interface. PostgreSQL cascades deletion to the project's memberships and tasks.

## Membership

- The Owner adds a registered, active account by normalized email. Each user can have one membership per project.
- The Owner cannot be removed. Removing another member clears that user's task assignments within the project in the same database transaction.
- The next request from a removed member loses access unless that user owns the project.

## Dashboard

- The project overview shows task totals, completed and overdue counts, completion percentage, recent tasks and upcoming deadlines. Workspace totals cover the projects visible to the active user.
- Progress is the rounded percentage of tasks in `DONE`. Empty projects show 0%. A task is overdue when its deadline has passed and its status is still open.
- Recent tasks are the latest five by task ID. Upcoming deadlines are the next five open tasks sorted by deadline, then by task ID.

## Run the integrated application locally

Prepare `server/.env` from `server/.env.example`, with the intended PostgreSQL URL and a local JWT signing secret. Follow the [migration handoff](SCHEMA.md#migration-handoff) before applying migrations to a database with existing tables.

From `server`, run `npm ci --include=dev`, `npx prisma generate`, `npx prisma migrate deploy`, `npm run build` and `npm start` in that order.

From `client`, run `npm ci --include=dev`, `npm run build` and `npm run preview`. The browser uses the same-origin `/api` proxy, normally targeting `http://localhost:5000`. Set `TASKFLOW_API_TARGET` before starting Vite if the backend runs on a different URL. Sign in with the existing TV1 page and open **Dự án của tôi**.

For hosting, route `/api/*` to Express on the application's origin and serve the client build with an SPA fallback for client routes.

## Handoff

- [API contract](API_CONTRACT.md)
- [Database schema and ERD](SCHEMA.md)
- [Verification and reproduction](TEST_PLAN.md)
