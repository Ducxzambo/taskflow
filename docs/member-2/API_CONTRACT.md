# Member 2 API contract

## Status

The project, member and dashboard endpoints are implemented on `feature/project-management` and typecheck/build successfully. The current local authentication adapter reads `x-user-id`; the production contract must use the shared JWT middleware from Member 1. Error envelope and final auth context remain pending under D2-08 and D2-09.

All paths below use the `/api` prefix.

## Project endpoints

| Method and path | Request | Response | Authorization |
| --- | --- | --- | --- |
| `GET /projects` | Optional `search`, `status`, `sort=createdAt\|name`, `direction=asc\|desc` query parameters | `200` with accessible project summaries | Authenticated caller; owner or member scope |
| `POST /projects` | `{ name, description?, status? }` | `201` with created project summary | Authenticated caller becomes Owner |
| `GET /projects/{projectId}` | Positive integer path ID | `200` with project detail and task status summaries | Owner or member |
| `PUT /projects/{projectId}` | Allowlisted project fields: `name`, `description`, `status` | `200` with updated project | Owner only |
| `DELETE /projects/{projectId}` | No body | `204` after deletion | Owner only |

## Member endpoints

| Method and path | Request | Response | Authorization |
| --- | --- | --- | --- |
| `GET /projects/{projectId}/members` | No body | `200` with member summaries | Owner or member |
| `POST /projects/{projectId}/members` | `{ email }` | `201` with the added member | Owner only; email must match an active registered user |
| `DELETE /projects/{projectId}/members/{userId}` | No body | `204` after membership and assignment cleanup | Owner only; Owner cannot be removed |

## Dashboard endpoint

| Method and path | Response | Authorization |
| --- | --- | --- |
| `GET /projects/{projectId}/dashboard` | `{ totalTasks, completedTasks, incompleteTasks, overdueTasks, progress }` | Owner or member |

`progress` is an integer percentage. With no tasks, it is `0`. `overdueTasks` counts tasks with a past deadline and a status other than `DONE`.

## Validation and errors

- Validate path IDs as positive integers before querying Prisma.
- Validate project name, description, status and email with Zod.
- Do not return `passwordHash`, JWT secrets or database credentials.
- Candidate statuses are `400` for invalid input, `401` for missing/invalid authentication, `403` for a confirmed forbidden action, `404` for missing or concealed resources and `409` for duplicate membership.
- Final error envelope and the `403`/`404` disclosure policy must be aligned with Member 1 and Member 3 before declaring the shared contract stable.

## Integration notes

The implemented client currently sends `x-user-id` through `client/src/api/http.ts` and defaults to user `1` for local development. Replace this with the shared authenticated Axios context before merging into `develop`.
