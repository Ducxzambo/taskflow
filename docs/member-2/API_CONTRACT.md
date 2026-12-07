# Member 2 API contract

## Status

The project, membership and dashboard endpoints are integrated on `feature/tv2-integration`. All routes use the shared TV1 Bearer session and derive the active user ID from `request.auth.userId`.

All paths below use the `/api` prefix.

## Project endpoints

| Method and path | Request | Response | Authorization |
| --- | --- | --- | --- |
| `GET /projects` | Optional `search`, `status`, `sort=createdAt\|name`, `direction=asc\|desc` query parameters | `200` with accessible project summaries | Authenticated caller; owner or member scope |
| `POST /projects` | `{ name, description?, status? }` | `201` with created project summary | Authenticated caller becomes Owner |
| `GET /projects/{projectId}` | Positive integer path ID | `200` with project details, member and task counts, and the viewer's `isOwner` flag | Owner or member |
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
| `GET /projects/{projectId}/dashboard` | Counts, progress, recent tasks and upcoming deadlines | Owner or member |
| `GET /dashboard` | Counts, progress and `projectCount` across accessible projects | Authenticated caller |

`progress` is an integer percentage. With no tasks, it is `0`. `overdueTasks` counts tasks with a past deadline and a status other than `DONE`.

## Validation and errors

- Validate path IDs as positive integers before querying Prisma.
- Validate project name, description, status and email with Zod.
- Do not return `passwordHash`, JWT secrets or database credentials.
- Successful JSON responses use `{ success: true, data }`. Deletions return `204`. Errors use `{ success: false, message }`.
- Return `400` for invalid input, `401` for missing/invalid authentication or a locked account, `404` for missing or inaccessible projects, and `409` for duplicate membership or conflicting membership writes.

## Integration notes

The UI uses the TV1 `AuthProvider` and makes authenticated requests through `requestWithSession`. It uses the same-origin `/api` base URL as login, accounts and administration. Role-based Admin endpoints remain separate.
