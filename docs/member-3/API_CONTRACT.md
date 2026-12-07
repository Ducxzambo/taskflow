# Task API contract

## Status

The requester approved the M3-01 task list. The M3-02 detail endpoint is implemented for review. Shared interfaces still need confirmation under [D-06](DECISIONS.md#pending-approval). The remaining endpoints below are proposals.

## Proposed endpoints

Paths are relative to `/api`. `projectId` and `taskId` are supplied as route parameters where shown. Their type and syntax follow the schema and route convention for each slice.

| Task | Method and path | Request and response proposals | Authorization to confirm |
| --- | --- | --- | --- |
| M3-01, M3-10–12 | `GET /projects/{projectId}/tasks` | The [M3-01 read contract](#m3-01-project-task-list-proposal) is implemented. Search, filter and sort are planned as separate slices. | Project read permission. |
| M3-02 | `GET /projects/{projectId}/tasks/{taskId}` | `200` with the [task detail object](#m3-02-project-task-details). | Task belongs to project and caller can read it. |
| M3-03 | `POST /projects/{projectId}/tasks` | Create DTO with required creation fields and agreed defaults. `201` with created task detail. | Approved create role for the project. |
| M3-04, M3-06–09 | `PATCH /projects/{projectId}/tasks/{taskId}` | Allowlisted patch fields as each slice lands. `200` with updated task detail. | Task belongs to project. Check permission for each changed field and validate assignment eligibility and transitions as applicable. |
| M3-05 | `DELETE /projects/{projectId}/tasks/{taskId}` | `204` on successful deletion under approved retention semantics. | Task belongs to project and caller may delete it. |
| M3-13 | `GET /my/tasks` | Optional approved list queries. `200` with task summaries assigned to the authenticated caller. | Check ongoing access to each returned project. |
| M3-14 | Reuse project task list and status update | Group the list by approved status. Confirm whether the board has additional query needs. | Same read and status-change permissions. |
| M3-16–19 | Suggestion endpoints pending shared provider review | Validate context input and structured suggestion output. Return a preview response. Use approved write APIs after confirmation. | Check project/task context permissions before calling the provider and recheck write permissions at confirmation. |

## Validation and errors

- Authenticate every proposed route through the shared middleware. Derive caller identity from trusted request context. Scope data access by project and task relationship.
- Validate path, query and body with Zod. Finalize DTO field names, required fields, nullability, enum values, limits, date format, writable fields and response projections with the approved schema and [decisions](DECISIONS.md).
- Keep candidate responses open until the shared error convention is approved. Candidate codes are `401` for failed authentication, `403` for disallowed actions, `404` for missing or concealed resources and `400` or `422` for validation. Decide when conflicts merit `409` and how provider throttling and failures are represented.
- The response for a mismatched project/task pair must avoid exposing task contents. Finalize the error envelope, machine-readable code, field errors and status mapping with the team.

## M3-01 Project Task List proposal

The requester approved this read-only proposal on 2026-12-02. It is based on draft Functional Specification 02, sections 1, 3 and 4, and Technical Guide 03, section 5. The endpoint has passed HTTP verification on disposable PostgreSQL. See the [review checklist](DECISIONS.md#m3-01-approval-checklist).

### Request and access

- `GET /api/projects/{projectId}/tasks`. The project identifier is the `:id` parameter in Specification 02. The initial request has no body or query parameters.
- Authenticate through Member 1's middleware and use the verified caller ID it provides. The middleware owns the response for locked accounts. After authentication, validate `projectId` with Zod as a positive decimal integer within the range of the approved Prisma `Int` field.
- Allow the project owner and users with a membership in that project. Apply the same owner or member check to system admins on this route. Admin-only oversight, if approved, belongs to the administration module.
- Reuse Member 2's project access rules and restrict the data read to the requested, accessible project. Missing projects and projects outside the caller's scope produce the same response.

The backend middleware accepts an HS256 Bearer JWT with a positive decimal string subject (`sub`) and an expiration (`exp`). It sets `request.auth.userId` after checking the account is active. It returns `401` for missing or invalid credentials, and for unknown or locked accounts. Apply the `projectReadWhere(projectId, userId)` filter in the same Prisma project query that selects the requested task list.

### Minimum data dependencies

| Model | Fields and relations to confirm |
| --- | --- |
| `User` | `id` matches the caller ID from shared authentication. |
| `Project` | `id` and `ownerId` support project lookup and owner access. |
| `ProjectMember` | `projectId` and `userId` identify membership in the requested project. |
| `Task` | `projectId` relates the record to `Project`. The list reads `id`, `title`, `status`, `priority` and `deadline`. |

The repository has a minimal schema for the read slice. Member 2 owns the shared schema and migration approval. Broader project and task write rules remain open.

### Response

For `200`, the endpoint returns `{ "success": true, "data": TaskListItem[] }` with items ordered by `id` ascending. An accessible project without tasks returns `{ "success": true, "data": [] }`. The initial implementation returns the full list without pagination for review. Confirm the expected project size before rollout. The endpoint sets `Cache-Control: private, no-store` on list responses.

| `TaskListItem` field | JSON type and proposed values |
| --- | --- |
| `id` | Integer |
| `title` | String |
| `status` | `TODO`, `IN_PROGRESS` or `DONE` |
| `priority` | `LOW`, `MEDIUM` or `HIGH` |
| `deadline` | ISO 8601 UTC timestamp string or `null` |

Error responses use the `{ "success": false, "message": "..." }` envelope from Technical Guide 03. Confirm the mapping with the shared error handler's owners.

| HTTP status | Proposed condition |
| --- | --- |
| `400` | Authenticated caller supplies an invalid project ID. |
| `401` | Authentication is missing, invalid or expired. |
| `404` | Project is missing or inaccessible. Both cases return `Project not found`. |
| `500` | Unexpected failure. The centralized handler returns a generic message. |

Acceptance checks use data from two projects. Verify that owners and members see only tasks from the requested project, an admin without a project relationship receives the same response as a nonmember, and missing and inaccessible projects share an error response. Verify an invalid ID, missing authentication and an empty project. The page must show loading, empty and error states.

### Frontend integration

The read-only page is available at `/projects/:projectId/tasks`. Pass the session's authenticated Axios instance to `App` as `authenticatedClient`. The instance's base URL includes `/api`. The page uses that instance to load tasks and cancels its request when the project or client changes. The default entry point has no session provider and displays a sign-in message until one is connected.

## M3-02 Project Task Details

- `GET /api/projects/{projectId}/tasks/{taskId}` returns `{ success: true, data: { id, title, status, priority, deadline } }` with `Cache-Control: private, no-store`. The deadline is an ISO 8601 UTC timestamp or `null`.
- The endpoint authenticates first, validates both IDs as positive integers in the Prisma `Int` range, and fetches the task using its ID, project ID and the caller's owner or membership relationship in the same query.
- Invalid IDs return `400`. Missing or invalid authentication returns `401`. A missing task, mismatched project/task pair or inaccessible project returns the same `404` with `Task not found`.
- Each task title links to `/projects/:projectId/tasks/:taskId`. The detail route uses the same authenticated Axios client as the list and links back to the project's task list.

## M3-03 creation contract

The requester approved continuation on 2026-12-07. Implementation is ready for integration review in the Codex checkout.

- GET /api/projects/{projectId}/tasks/options authenticates and validates the project ID. Accessible projects return canCreate and assignees. Members receive canCreate=false and an empty array. Owners receive active eligible users with id and fullName. Owners are eligible without a duplicate membership record.
- POST /api/projects/{projectId}/tasks authenticates before bounded JSON parsing. Only owners can create. A missing or inaccessible project returns 404. A member write returns 403. Invalid route IDs, unknown body fields and invalid task data return 400.
- The body requires a trimmed title of 1–150 characters and priority LOW, MEDIUM or HIGH. Description is optional or null, with a 2,000-character limit. Deadline accepts an ISO 8601 timestamp with timezone or null. Past deadlines are allowed. Assignee ID accepts a positive Prisma Int or null and is revalidated as an active owner or current member. Status and project ID cannot be supplied in the body.
- Creation persists TODO and returns 201, a Location header and task detail. The detail projection adds description and assigneeId. List projections retain their existing fields.
- Optional fields default to null. The form initially selects MEDIUM priority. Browser datetime-local input is converted to UTC before submission.
- Schema additions are nullable Task.description and Task.assigneeId with the named TaskAssignee relation and index. The additive task-creation.sql proposal supports the mapped read schema and Member 2's existing nullable assignee column. Member 2 must coordinate it into the shared migration history.
- Assigned creation locks the task table while validating and inserting, then locks the project row. This coordinates with Member 2's transaction that clears assignments before deleting membership. The table lock serializes assigned creation with task writes across projects. PostgreSQL concurrency testing and a narrower shared locking protocol remain integration review items.
- The UI loads permissions, offers creation to owners, retains input on errors, disables repeated submission while saving, and reloads the list after confirmed success. An ambiguous network outcome asks the user to inspect the list before retrying.
