# Member 2 backlog

Statuses are `TODO`, `IN_PROGRESS`, `IN_REVIEW`, `BLOCKED` and `DONE`. One task should be reviewed before the next shared-boundary change begins.

## Required work

| ID | Priority | Status | Dependencies | Deliverable and acceptance criteria |
| --- | --- | --- | --- | --- |
| M2-00 | P0 | IN_REVIEW | Approved project documents and Member 3 documentation pattern | Member 2 context, schema, decisions, contract, progress, prompts and test plan are present and cross-linked. |
| M2-01 | P0 | IN_REVIEW | DEP-01, DEP-02, DEP-05 | Prisma schema models users, projects, project_members and tasks with required relations, enums, unique membership and transaction notes. |
| M2-02 | P0 | IN_REVIEW | M2-01, DEP-01 | Project list and detail return only accessible projects and expose loading, empty and error states in the client. |
| M2-03 | P0 | IN_REVIEW | M2-01, M2-02 | Project creation validates input, creates Owner membership transactionally and returns the created project. |
| M2-04 | P0 | IN_REVIEW | M2-02, DEP-01 | Owner-only project update and delete work end-to-end; unauthorized writes do not change stored data. |
| M2-05 | P0 | IN_REVIEW | M2-01, DEP-01 | Owner can add a registered user by normalized email and remove non-owner members; duplicate and invalid operations are rejected. |
| M2-06 | P0 | IN_REVIEW | M2-05, DEP-03 | Member removal clears the user's assignments in the project transactionally and preserves Owner membership. |
| M2-07 | P0 | IN_REVIEW | M2-01, DEP-03 | Dashboard reports total, completed, incomplete, overdue and progress values using real task data. |
| M2-08 | P0 | BLOCKED | M2-01, DEP-01, DEP-04 | Replace the local header adapter with the shared JWT middleware and error conventions. |
| M2-09 | P0 | IN_REVIEW | M2-01, DEP-05 | Apply and review the shared Prisma migration on an empty and a baseline PostgreSQL fixture. Verify data preservation, Owner membership backfill and foreign keys before deployment. |
| M2-10 | P1 | TODO | M2-02–M2-09 | Add API and UI tests for access isolation, Owner/Member permissions, validation, transactions and dashboard edge cases. |
| M2-11 | P1 | TODO | M2-09, M2-10 | Finalize `FUNCTIONAL_SPECIFICATION.md`, ERD and migration handoff notes for integration. |
| M2-12 | P1 | TODO | M2-08, M2-10 | Deliver shared project layout and responsive states if the team confirms TV2 ownership. |

## Handoff order

1. Review M2-00 through M2-07 on `feature/project-management`.
2. Align JWT context, error envelope and migration with Member 1 and Member 3.
3. Run PostgreSQL integration checks and update evidence.
4. Open a Pull Request into `develop`.
