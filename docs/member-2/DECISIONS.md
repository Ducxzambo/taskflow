# Member 2 decisions

## Approved from the project specification

| Decision | Rule | Impact |
| --- | --- | --- |
| D2-01 | The project creator is the Owner and receives a membership in the same transaction. | Project creation and membership creation cannot be split into separate successful states. |
| D2-02 | Project reads are limited to the Owner or a project member. | List, detail, member and dashboard queries must carry the project access predicate. |
| D2-03 | Only the Owner may update/delete a project or add/remove another member. | Backend authorization is required for every write. |
| D2-04 | The Owner cannot be removed. Removing another member clears that member's assignments in the project. | Membership deletion requires a transaction. |
| D2-05 | Project status is explicit and is not automatically derived from task completion. | Dashboard progress and project status remain separate values. |
| D2-06 | Progress is completed tasks divided by total tasks; zero tasks produces 0%. Overdue excludes `DONE` tasks. | Dashboard calculations are deterministic and do not persist a duplicated percentage. |
| D2-07 | Project name is 1–100 characters and description is at most 2,000 characters. Member email is normalized and must belong to a registered user. | Zod validation must be shared or equivalent across client and server. |

## Pending approval

| ID | Decision needed | Why it matters | Owner or reviewer |
| --- | --- | --- | --- |
| D2-08 | Review the implementation that reuses TV1's browser session and `request.auth.userId` on `feature/tv2-integration`. | Integrates the modules without a separate caller identity or credential flow. | Member 1 and Member 2 |
| D2-09 | Confirm the shared response envelope and error status mapping, including `403` versus concealed `404`. | All client pages and Member 3 task routes must handle errors consistently. | Member 1, Member 2 and Member 3 |
| D2-10 | Confirm whether system Admins can oversee projects without a project relationship. | The specification separates system Admin from project Owner/Member permissions. | Member 1 and the team |
| D2-11 | Confirm whether project list pagination is needed for the first release. | The current proposal returns the full accessible list. | Member 2 and the team |
| D2-12 | Approve the final shared Prisma migration after Member 1's User/Auth model and Member 3's Task fields are merged. | Avoids competing migrations and incompatible relations. | Member 1, Member 2 and Member 3 |
| D2-13 | Confirm the exact dashboard fields and whether a project-level task count should be expanded with status breakdowns. | Stabilizes the dashboard API before presentation and integration. | Member 2 and Member 3 |

When a pending decision is approved, record the date, approving source, affected files and any rejected alternative.
