# Task API contract

## Task AI previews (2026-12-14)

Both endpoints require the current project owner and return `200` with `{success:true,data}`. Requests use a strict JSON body with a trimmed `brief` of 1–2,000 characters. Only that brief and the tool instructions go to the shared Gemini provider. The task lookup checks the project/task association and selects only the owner ID.

| Endpoint | Additional input | `data` |
| --- | --- | --- |
| `POST /api/projects/:projectId/tasks/ai-suggestions` | None | `{suggestions:[{title,description,priority}]}` with 1–3 items |
| `POST /api/projects/:projectId/tasks/:taskId/ai-suggestions` | `kind: breakdown` | `{kind,steps}` with 2–6 steps |
| Same task endpoint | `kind: description` | `{kind,description}` |
| Same task endpoint | `kind: priority` | `{kind,priority,reason}` |

Titles, descriptions and priorities follow task field limits and enums. Steps are at most 220 characters each and the priority explanation is at most 300 characters. Previews use `Cache-Control: private, no-store` and create no database rows. The standard task form handles confirmation through the existing create and edit endpoints. Breakdown appends a numbered list to the draft description. All saved fields go through the existing permissions and validators.

Invalid input returns `400`, unauthenticated access `401`, an accessible project with a non-owner caller `403`, and missing or inaccessible resources including mismatched IDs `404`. An in-process limit of six attempts per owner per minute applies across the four tools. The shared provider also applies its concurrency and rate limits across the backend. Rate limits and exhausted quota return `429`. A retry delay is included when available. A blocked brief returns `422`, configuration or capacity errors `503`, upstream failures or invalid output `502`, and timeouts `504`.

## Detailed task activity (2026-12-11)

`GET /api/projects/:projectId/tasks/:taskId/activity` retains authenticated current-project scope, private/no-store responses and cursor pagination. Query fields are strict: `limit` (default 20, maximum 50), optional positive `cursor`, `category=task|comments|files|submissions`, positive `actorId`, and ISO timestamps `from` (inclusive) / `to` (exclusive). Invalid or reversed ranges return `400`. Missing/inaccessible tasks return indistinguishable `404`; actor options are never queried before task authorization.

The response remains `{success:true,data:{items,nextCursor}}`, adding `actors:[{id,fullName}]` from that task's history, independent of the selected filters/page. Items retain legacy fields/actor and add nullable `eventType`, `actorSnapshot:{id,fullName}` and `details`. Actor filters match both the live relation and a historical snapshot, including deleted accounts. Snapshot names take precedence over current profile names. Legacy rows are preserved without fabricated events or snapshots.

Event types are `TASK_CREATED`, `TASK_UPDATED`, `COMMENT_CREATED`, `COMMENT_UPDATED`, `COMMENT_DELETED`, `ATTACHMENT_ADDED`, `ATTACHMENT_DELETED`, `SUBMISSION_SUBMITTED`, `SUBMISSION_ACCEPTED`, `SUBMISSION_CHANGES_REQUESTED` and `SUBMISSION_SUPERSEDED`. Task filters include supersession and legacy field changes; files means requirement-file mutations. Submission attachments are summarized when the version is submitted, under the submissions category.

`details.changes` groups `{field,before,after}` for one operation. Title/status/priority/deadline use complete scalar values, assignees use person snapshots, and text uses `{excerpt,length,truncated}` with at most 200 Unicode characters. Optional metadata includes comment ID, `{id,filename,contentType,size}` for files, submission ID/version/text/review-note/file snapshots, superseded public versions and assignment/membership-removal reasons. Previews may remain after their original comment/text is edited or deleted, until the task is deleted. Raw file bytes, storage keys, credentials and private draft activity are not recorded.

Events are written inside the business transaction. Failed/denied/no-op writes produce no event. Submission/review events contain their status changes rather than duplicate field-change events. Reassignment/removal logs explain superseded pending work but reveal no private drafts. Log insertion failure rolls back task/comment/submission/attachment metadata changes; normal failed-upload cleanup handles the staged object. Log reads/downloads create no activity. Task/project deletion retains existing cascade semantics, removing their history.

The English timeline groups days in the browser timezone, includes seconds/timezone and supports details disclosures, current-task actor options, local inclusive date selection converted to exclusive next-midnight bounds, refresh and older pages. Successful public actions refresh the latest activity without resetting active filters or unsaved draft text.

## Submission workflow and private file storage (2026-12-08)

This extension supersedes earlier direct-completion and shared-attachment-write policies. The project owner is the task requester/reviewer. Task statuses include `IN_REVIEW`; task PATCH cannot enter review/completed states directly. Only submitting a draft enters review, and only accepting it completes the task. A rejected review requires a non-empty note and returns the task to `IN_PROGRESS`. Existing `DONE` tasks are preserved without fabricated results.

| Method | Route suffix under `/api/projects/:projectId/tasks/:taskId` | Contract |
| --- | --- | --- |
| GET | `/submissions?limit=10&cursor=ID` | Descending-ID page `{items,nextCursor,canCreateDraft,canReview}`. Reuses bounded feed validation. Each item includes version/body/status, author/reviewer, timestamps/note and `canEdit`. Drafts are visible only to their author. |
| POST | `/submissions` | Current assignee creates one active draft with `{body:string}` (trimmed, 0–2000 characters), incrementing the task version. Returns `201`; duplicate active drafts or review/completed tasks return `409`. |
| PATCH | `/submissions/:submissionId` | Current assignee edits their own active draft body. Submitted or invalidated versions cannot be changed. |
| POST | `/submissions/:submissionId/submit` | Saves the already persisted draft as `SUBMITTED` and sets task `IN_REVIEW` atomically. Requires non-empty text or a file. |
| POST | `/submissions/:submissionId/review` | Owner only. `{decision:ACCEPTED|CHANGES_REQUESTED,note?:string}`; note is required for requested changes and limited to 2000 characters. Sets reviewer/time and task status atomically. Repeated/stale decisions return `409`. |
| GET/POST | `/submissions/:submissionId/attachments` | Same binary upload/metadata list contract as requirement files, scoped to that submission. Only the current author of an active draft can write. |
| GET/DELETE | `/submissions/:submissionId/attachments/:attachmentId` | Authenticated, project-scoped downloads; draft visibility also applies. Delete only from an active own draft. Submitted files cannot be removed individually, including by the owner. |

All input objects are strict. Missing/inaccessible task/submission/files use `404`; authenticated users without an allowed action use `403`; empty submission uses `400`. Responses remain private/no-store. Reads never reveal physical storage keys or paths. Current project participants can read submitted results; only the author can read draft contents/files. Reassignment and membership removal supersede pending submissions, invalidate active drafts without publishing them, and return review tasks to `TODO`. Previous text/files/reviews retain their original identity. Owner-assignees may submit and review in their two roles.

The existing root `/attachments` endpoints now represent requirement files and allow writes only by the project owner. Existing files become requirement attachments without losing IDs/names/uploaders. The limit is ten files per requirement section or per submission; each file remains bounded to 5 MB. PostgreSQL keeps metadata, SHA-256 and a private storage key; normal file contents live under `FILE_STORAGE_ROOT`. Downloads verify the object and return `503` on missing/corrupt storage. Cascade deletes enqueue physical-file cleanup transactionally. Deployment, export recovery and coordinated backups are documented in [Storage](STORAGE.md).

Project/workspace dashboard responses add `reviewTasks`; admin project `taskStats` adds `inReview`. List filters, task DTOs, Kanban and deadline calendars support the new status.

## Task attachments extension (2026-12-07)

The requester approved shared schema/admin integration and local deployment on 2026-12-07. The local application database includes migration `20261207000300_task_attachments`. Routes reuse authenticated project owner/member scope; administrators require the same relationship. Inaccessible tasks/files return `404` without contents, invalid route IDs or filenames return `400`, and unauthenticated requests return `401`. Each response uses `Cache-Control: private, no-store`.

| Method | Route under `/api` | Input and result |
| --- | --- | --- |
| GET | `/projects/:projectId/tasks/:taskId/attachments` | Returns `{success:true,data:{items}}`. Each item has `id`, `filename`, `contentType`, `size`, `createdAt`, nullable `uploaderId` and `uploader:{fullName}`, plus `canDelete`. Binary data is excluded. The task limit bounds this list to ten items. |
| POST | Same collection route | Raw binary body, exact `Content-Type` of `image/png`, `image/jpeg`, `image/webp` or `application/pdf`, and query `filename` (trimmed 1–150 characters, safe filename). Extension and signature must match. No multipart encoding or uploader/task identity fields are accepted. Returns `201` with metadata. Empty/mismatched files return `400`; unsupported media/compression returns `415`; bodies over 5,242,880 bytes return `413`; a full task returns `409`. |
| GET | Same collection route plus `/:attachmentId` | Returns authorized binary contents with matching content type/length, `Content-Disposition: attachment` using an encoded Unicode filename, and `X-Content-Type-Options: nosniff`. Never a public URL. |
| DELETE | Same item route | Current uploader or project owner only, otherwise `403` for an accessible file. Returns `204`. |

Upload authorization runs before parsing the bounded binary body and is revalidated inside the write transaction. Uploads and deletion coordinate with membership removal and task writes through their existing locks. Bytes and metadata are stored together in PostgreSQL; task/project deletion cascades them atomically. User deletion sets uploader to null. Signature checks are not document decoding or malware scanning. Downloads are forced rather than displayed inline.

## Deadline calendar extension (2026-12-07)

No new API or database fields. Project calendars consume the existing authorized project task list; My Tasks consumes only currently assigned accessible tasks. Search/status/priority/assignee filters apply before grouping. Dates are grouped from the full deadline timestamp using browser-local year/month/day, never UTC string slicing. Weeks begin Monday; month mode displays six complete weeks. Selecting a date lists all matching due tasks with detail links. Undated tasks are counted separately. Calendar navigation is read-only and does not change deadlines.

## Collaboration extension on 2026-12-07

The requester approved task comments, activity history and an in-app assignment inbox. The extension uses the existing JWT session, owner/member task read predicate and private no-store response policy.

| Method and path | Request | Response and permission |
| --- | --- | --- |
| `GET /api/projects/{projectId}/tasks/{taskId}/comments` | Optional `cursor` and `limit` | `200` with `{ items, nextCursor }` for current project participants. Each item contains `id`, `body`, `authorId`, `author.fullName` or null, `createdAt` and nullable `editedAt`. |
| `POST /api/projects/{projectId}/tasks/{taskId}/comments` | Strict `{ body }`, trimmed 1–2,000 characters | `201` with the new comment. Any current project participant can post. Author identity comes from the session. |
| `PATCH /api/projects/{projectId}/tasks/{taskId}/comments/{commentId}` | Same body rules | `200` with the saved comment. Only its author with current project access may edit. A body change sets `editedAt`. |
| `DELETE /api/projects/{projectId}/tasks/{taskId}/comments/{commentId}` | No body | `204`. Only its author with current project access may delete. The client asks for confirmation. |
| `GET /api/projects/{projectId}/tasks/{taskId}/activity` | Optional `cursor` and `limit` | `200` with `{ items, nextCursor }`. Items expose `field`, nullable `oldValue`/`newValue`, actor identity/name and `createdAt`. |
| `GET /api/notifications` | Optional `cursor`, `limit` and `unread=true/false` | `200` with `{ items, nextCursor, unreadCount }` for the authenticated recipient's currently accessible tasks. Items expose actor name, task ID/title/project ID and creation/read timestamps. |
| `PATCH /api/notifications/{notificationId}/read` | No body | `204` for the recipient with current project access. Repeated marking preserves the first read timestamp. |

The existing success/error envelopes apply. All identifiers and cursors are positive decimal Prisma Int values. Feed queries are strict, default to 20 items, accept at most 50, and order newest-first by ID. `nextCursor` is null on the last page. The unread count covers all currently accessible unread notifications across pages, including when the displayed list is filtered.

Authentication runs first. Invalid parameters, queries or bodies return `400`, oversized JSON returns `413`, and unsupported JSON encodings use the existing `415` handling. Missing/inaccessible/mismatched resources return concealed `404` responses. Editing another author's accessible comment returns `403`. Comment text is rendered as escaped plain text.

Activity fields are `status`, `assignee`, `priority` and `deadline`. Enum values remain machine-readable, assignee values are string user IDs, and deadline values are ISO timestamps. Null represents an unassigned user or cleared deadline. History begins with subsequent field changes. Current actor names are resolved through the user relation. Task updates and membership-removal assignment clearing write history in the same transaction.

Initial assigned creation and an actual assignee change create one recipient notification in the task transaction, including self-assignment. Re-saving the same assignee produces no duplicate. Failure to persist an event or notification rolls back the task write. The header refreshes every 30 seconds while closed and on opening/manual refresh. Open lists support unread filtering and older pages.

Removing a member hides their project notifications and prevents comment/activity access on the next request. Task/project deletion cascades comments, activity and notifications. Existing task rows remain intact under the additive migration, and history starts from newly performed changes.

## Three-member integration

The application includes Member 2 project/member/dashboard APIs from `origin/develop` at `6c1ee70`. All modules use Member 1 JWT authentication and the same Prisma client. Project/member/dashboard contracts remain in `docs/member-2/API_CONTRACT.md`. Task endpoints and their error mappings remain as specified below. Membership removal shares the task/membership locking protocol with task writes, using fresh Read Committed reads after locks are acquired.

## Combined delivery contract on 2026-12-07

The requester authorized all remaining core Member 3 functions for combined review. The endpoints in this section are implemented and supersede their earlier proposed rows.

- `PATCH /api/projects/{projectId}/tasks/{taskId}` accepts a nonempty strict subset of `title`, `description`, `priority`, `deadline`, `assigneeId`, and `status`. Creation validation applies to shared fields. Status accepts `TODO`, `IN_PROGRESS`, or `DONE`, with transitions between all three allowed. Nullable fields accept null to clear. Owners may edit all fields. An assigned current member may send only `status`. Success returns `200` with task details.
- `DELETE /api/projects/{projectId}/tasks/{taskId}` is owner-only and permanently removes the task with `204`. The UI asks for confirmation. Repeating deletion returns `404`.
- Missing, inaccessible or mismatched project/task pairs return `404`. Insufficient write rights for an accessible task return `403`. Invalid path, query or payload returns `400`. Authentication runs before parsing. Assignments require an active project participant, revalidated within the write transaction.
- `GET /api/projects/{projectId}/tasks` supports optional `search` (case-insensitive title substring, maximum 150 characters), `status`, `priority`, `assigneeId` (positive integer or `unassigned`), `sort` (`id`, `deadline`, `createdAt`), and `direction` (`asc`, `desc`). Unknown or repeated query parameters are rejected. Filters combine with AND. Defaults preserve ID ascending order. Date sorts put null last and use ID ascending to break ties. List items additionally expose nullable `assigneeId` to guide status controls.
- `GET /api/tasks/me` accepts the same queries and intersects them with the caller's assignment and current project access. Items additionally include `projectId` and `project.name`. Membership revocation removes the project from this result.
- `createdAt` is nullable for legacy rows and defaults to the database time for new rows. It is never writable through this API. Lists remain unpaginated and large project behavior is a scaling review item.
- Kanban reuses the list query and PATCH endpoint. Authorized status controls support keyboard interaction. Failed saves preserve the displayed server value.
- Task routes use `Cache-Control: private, no-store`. See [Task AI previews](#task-ai-previews-2026-12-14) for the Gemini endpoints.

## Status

The requester approved the M3-01 task list and M3-02 detail. The M3-03 creation contract is implemented for review. The later endpoints remain proposals under [D-06](DECISIONS.md#pending-approval).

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

The page is available at `/projects/:projectId/tasks`. Task pages use the shared session provider and preserve validated task URLs during sign-in. The client loads tasks through `/api` and cancels requests when the project or client changes. The Vite development server forwards `/api` to `TASKFLOW_API_TARGET`, which defaults to `http://localhost:5000`.

## M3-02 Project Task Details

- `GET /api/projects/{projectId}/tasks/{taskId}` returns `{ success: true, data: { id, title, status, priority, deadline } }` with `Cache-Control: private, no-store`. The deadline is an ISO 8601 UTC timestamp or `null`.
- The endpoint authenticates first, validates both IDs as positive integers in the Prisma `Int` range, and fetches the task using its ID, project ID and the caller's owner or membership relationship in the same query.
- Invalid IDs return `400`. Missing or invalid authentication returns `401`. A missing task, mismatched project/task pair or inaccessible project returns the same `404` with `Task not found`.
- Each task title links to `/projects/:projectId/tasks/:taskId`. The detail route uses the same authenticated Axios client as the list and links back to the project's task list.

## M3-03 creation contract

The requester approved continuation on 2026-12-07. The API and form are implemented for review.

- GET /api/projects/{projectId}/tasks/options authenticates and validates the project ID. Accessible projects return canCreate and assignees. Members receive canCreate=false and an empty array. Owners receive active eligible users with id and fullName. Owners are eligible without a duplicate membership record.
- POST /api/projects/{projectId}/tasks authenticates before bounded JSON parsing. Only owners can create. A missing or inaccessible project returns 404. A member write returns 403. Invalid route IDs, unknown body fields and invalid task data return 400.
- The body requires a trimmed title of 1–150 characters and priority LOW, MEDIUM or HIGH. Description is optional or null, with a 2,000-character limit. Deadline accepts an ISO 8601 timestamp with timezone or null. Past deadlines are allowed. Assignee ID accepts a positive Prisma Int or null and is revalidated as an active owner or current member. Status and project ID cannot be supplied in the body.
- Creation persists TODO and returns 201, a Location header and task detail. The detail projection adds description and assigneeId. List projections retain their existing fields.
- Optional fields default to null. The form initially selects MEDIUM priority. Browser datetime-local input is converted to UTC before submission.
- The coordinated schema uses Member 2's project membership migration for nullable `Task.assigneeId`, its `TaskAssignee` relation and index. A separate additive migration adds nullable `Task.description` to the same migration history.
- Both creation paths acquire their task table lock before the project row lock. Assigned creation uses a stronger table lock while it validates and inserts, serializing it with task writes across projects. Concurrent assigned and unassigned creation was checked. Coordination with the membership-removal transaction and a narrower shared locking protocol remain integration review items.
- The UI loads permissions, offers creation to owners, retains input on errors, disables repeated submission while saving, and reloads the list after confirmed success. An ambiguous network outcome asks the user to inspect the list before retrying.
