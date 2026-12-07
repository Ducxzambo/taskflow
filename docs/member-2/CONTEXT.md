# Member 2 context

## Ownership

Chu Quoc Ban owns the Project and Membership modules, project-level authorization, the shared PostgreSQL schema and migration coordination, the project-level Dashboard, the Functional Specification contribution and the ERD contribution. Work is written in English in the repository and communicated to the requester in Vietnamese.

## Repository baseline and current implementation

The integration branch `feature/tv2-integration` starts from `origin/develop` at `0e0eb07`. That baseline includes Member 1's authentication, account and administration features from PR #6.

The current code includes:

- React and TypeScript project list and project detail screens.
- Express and TypeScript project, member and dashboard routes.
- Prisma schema for `User`, `Project`, `ProjectMember` and `Task`.
- Project CRUD, project search/filter/sort, member add/remove and project dashboard calculations.
- Zod validation and the shared TV1 authenticated session.

The [TV2 specification](FUNCTIONAL_SPECIFICATION.md) describes the integrated behavior. The [test plan](TEST_PLAN.md#actual-verification-evidence) records builds, database migrations and authenticated API verification.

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
| DEP-01 | Member 1 | JWT authentication, trusted caller identity, locked-account handling and shared auth errors | The frontend reuses `AuthProvider`. TV2 endpoints use the shared `authenticate` middleware. |
| DEP-02 | Member 1 | User table, user status and role semantics | The minimal schema exists; the final shared user/auth model must be confirmed. |
| DEP-03 | Member 3 | Task relation, task status and deadline data used by Dashboard | The current schema includes Task; task implementation remains Member 3's scope. |
| DEP-04 | Team | Shared API prefix, error envelope, validation convention and route registration | Current routes work locally; shared conventions remain to be confirmed. |
| DEP-05 | Team | PostgreSQL database, migration review and seed data | Both migrations passed on a disposable database. The target database requires a schema and history check before deployment. |

## Business and security constraints

- Authorization is enforced in backend queries and services, not only by hiding frontend controls.
- Every project query must scope data to the caller's owner or membership relationship.
- A system Admin is not automatically a Project Owner or Project Member. Admin oversight routes, if retained, belong to the administration module owned by Member 1.
- Do not expose password hashes, JWT secrets or database credentials.
- Do not commit `.env`, `node_modules`, generated build output or real secrets.
- Preserve the team's feature-branch and Pull Request workflow. Do not use FPT-related keywords in repository, branch or commit names.

## Integration boundary

Project routes use the signed-in user's validated `request.auth.userId`. Admin oversight remains under TV1. TV3 owns the Task module and its integration. The Dashboard reads persisted task records through the shared Prisma models.
