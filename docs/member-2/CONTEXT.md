# Member 2 context

## Ownership

Chu Quoc Ban owns the Project and Membership modules, project-level authorization, the shared PostgreSQL schema and migration coordination, the project-level Dashboard, the Functional Specification contribution and the ERD contribution. Work is written in English in the repository and communicated to the requester in Vietnamese.

## Repository baseline and current implementation

The checkout is `D:\OJT\taskflow`, on branch `feature/project-management`. The implementation checkpoint is commit `3735b90` (`feat: add project management`). The branch started from the team's `develop` baseline at `02aec65`.

The current code includes:

- React and TypeScript project list and project detail screens.
- Express and TypeScript project, member and dashboard routes.
- Prisma schema for `User`, `Project`, `ProjectMember` and `Task`.
- Project CRUD, project search/filter/sort, member add/remove and project dashboard calculations.
- Zod validation and a temporary `x-user-id` request header for local integration.

`npm run typecheck` and `npm run build` pass in the current checkout. Prisma Client generation passes. PostgreSQL migration and end-to-end HTTP verification are still pending because `server/.env` and a local database have not been configured in this branch.

## Functional source of truth

The implementation follows the team's Functional Specification, Implementation Guide and Work Distribution documents:

- A project creator becomes the Owner and the Owner membership is created in the same transaction.
- Project reads are limited to projects owned by or joined by the authenticated caller.
- Owners can update or delete their projects and manage members. Members can read project data according to the approved project access rules.
- Project status is `ACTIVE`, `COMPLETED` or `ARCHIVED` and is controlled by the Owner; it is not inferred from task progress.
- Project names are 1–100 characters and descriptions are at most 2,000 characters.
- Member additions use a registered user's normalized email. Duplicate membership is rejected and the Owner cannot be removed.
- Removing a member unassigns that member from tasks in the project in the same transaction.
- Dashboard progress is `DONE / total * 100`; a project with no tasks reports 0% and a no-work state. Overdue means a past deadline on a task whose status is not `DONE`.

## Dependencies

| ID | Owner | Needed by Member 2 | State |
| --- | --- | --- | --- |
| DEP-01 | Member 1 | JWT authentication, trusted caller identity, locked-account handling and shared auth errors | The current local header adapter is temporary; JWT integration is pending. |
| DEP-02 | Member 1 | User table, user status and role semantics | The minimal schema exists; the final shared user/auth model must be confirmed. |
| DEP-03 | Member 3 | Task relation, task status and deadline data used by Dashboard | The current schema includes Task; task implementation remains Member 3's scope. |
| DEP-04 | Team | Shared API prefix, error envelope, validation convention and route registration | Current routes work locally; shared conventions remain to be confirmed. |
| DEP-05 | Team | PostgreSQL database, migration review and seed data | Schema is present; local migration has not yet been applied in this checkout. |

## Business and security constraints

- Authorization is enforced in backend queries and services, not only by hiding frontend controls.
- Every project query must scope data to the caller's owner or membership relationship.
- A system Admin is not automatically a Project Owner or Project Member. Admin oversight routes, if retained, belong to the administration module owned by Member 1.
- Do not expose password hashes, JWT secrets or database credentials.
- Do not commit `.env`, `node_modules`, generated build output or real secrets.
- Preserve the team's feature-branch and Pull Request workflow. Do not use FPT-related keywords in repository, branch or commit names.

## Open integration boundary

The current middleware reads `x-user-id` only to make the project module locally testable. Before integration, replace it with Member 1's verified JWT context, preferably `request.auth.userId`, and reuse the shared error handler. Do not keep the header as a production authentication mechanism.
