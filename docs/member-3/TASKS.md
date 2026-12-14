# Member 3 backlog

The delivery groups and priorities are proposed sequencing. Required work covers core Task Management and delivery artifacts. Advanced work follows the core path and remains in the Member 3 backlog. The approved Functional Specification governs release scope. See [dependency definitions](CONTEXT.md#scope-and-dependencies), [open decisions](DECISIONS.md) and the [test plan](TEST_PLAN.md).

Statuses are `TODO`, `IN_PROGRESS`, `IN_REVIEW`, `BLOCKED` and `DONE`. `BLOCKED` identifies an unmet external prerequisite for the next product slice. Later tasks start as `TODO` and still inherit their listed dependencies. `P0` covers foundations and core permissions/data changes, `P1` covers remaining core and delivery, and `P2` covers advanced work.

## Required work

| ID | Priority | Status | Dependencies | Deliverable and acceptance criteria |
| --- | --- | --- | --- | --- |
| M3-00 | P0 | DONE | Approved Phase 0 audit | Repository instructions and seven Member 3 documents reflect the baseline, link to each other and record open decisions and verification evidence. |
| M3-01 | P0 | DONE | M3-00, DEP-01, DEP-02, DEP-03, DEP-05 | Project task list API and page show only accessible project tasks, handle loading/empty/error states and deny cross-project reads. |
| M3-02 | P0 | DONE | M3-01 | Task detail API and page open a task from the list. Missing or mismatched project/task IDs follow the agreed error contract and disclose no task contents. |
| M3-03 | P0 | IN_REVIEW | M3-01, DEP-02, DEP-03 | Create API and form persist valid data under the selected project. Invalid input and unauthorized requests cause no write. Initial field defaults follow the approved spec. |
| M3-04 | P0 | IN_REVIEW | M3-02, M3-03 | Edit API and form update approved editable fields. Invalid and unauthorized edits leave stored fields unchanged. |
| M3-05 | P0 | IN_REVIEW | M3-02, M3-03 | Delete API and UI use the approved deletion semantics. The UI reflects a successful deletion and a denied request leaves the task intact. |
| M3-06 | P0 | IN_REVIEW | M3-04, DEP-03 | Assignment API and control accept eligible assignees. Ineligible and out-of-project assignees are rejected server-side. |
| M3-07 | P0 | IN_REVIEW | M3-04, DEP-02 | Status API and control accept permitted roles and transitions. Invalid enum values and forbidden transitions cause no write. |
| M3-08 | P0 | IN_REVIEW | M3-04, DEP-02 | Priority API and control persist approved values and reject unsupported values at the server boundary. |
| M3-09 | P0 | IN_REVIEW | M3-04, DEP-02 | Deadline API and control round-trip a valid deadline using the agreed representation. Invalid and boundary inputs follow the approved rules. |
| M3-10 | P1 | IN_REVIEW | M3-01, DEP-02 | Search on the task list returns matching accessible tasks using approved fields and handles empty results. |
| M3-11 | P1 | IN_REVIEW | M3-10, DEP-02 | Filter controls and query validation support the agreed filters and combine correctly with search. |
| M3-12 | P1 | IN_REVIEW | M3-11, DEP-02 | Sort controls order filtered results using approved fields, defaults and tie breakers. |
| M3-15 | P1 | IN_REVIEW | DEP-05, first consuming task plan | Deliver an assigned shared component through its first real screen and verify keyboard access and small-screen layout. If several components are assigned, scope each to its own review. |
| M3-20 | P1 | IN_REVIEW | M3-01 through M3-12, M3-15 if assigned | Root README documents the verified setup, commands and released features using example configuration. |
| M3-21 | P1 | IN_REVIEW | M3-20, approved demo scope | Presentation materials cover responsibilities, implemented features and a reproducible demo using reviewed flows. |

## Collaboration extension

The requester approved these three functions together on 2026-12-07, including their shared schema, API and layout integration scope.

| ID | Priority | Status | Dependencies | Deliverable and acceptance criteria |
| --- | --- | --- | --- | --- |
| M3-22 | P1 | IN_REVIEW | Task details and project access | Current project participants post comments and edit/delete their own comments. Feeds are paginated, text is escaped, and revoked membership prevents reads and writes. |
| M3-23 | P1 | IN_REVIEW | Task updates and coordinated schema | Status, assignee, deadline and priority changes record actor, timestamp and before/after values atomically. Membership removal records assignment clearing. Denied and no-op writes produce no events. |
| M3-24 | P1 | IN_REVIEW | Shared session/layout and task assignment | Initial and changed assignments create recipient notifications atomically. The shared header shows unread counts, unread filtering, pagination, task links and read actions. Current project access scopes every notification operation. |

## Documents and scheduling extension

The requester requested attachments and deadline calendars on 2026-12-07 and separately approved shared schema/admin integration and local migration deployment. Both slices are ready for combined review.

| ID | Priority | Status | Dependencies | Deliverable and acceptance criteria |
| --- | --- | --- | --- | --- |
| M3-25 | P1 | IN_REVIEW | Task details, approved shared schema and admin cascade integration | PNG/JPEG/WebP/PDF files are permission-scoped, 5 MB each and ten per requirements/submission section. Under M3-27/M3-28, owners manage requirement files, current authors manage active drafts, submitted files are immutable and cascade cleanup removes private objects. |
| M3-26 | P1 | IN_REVIEW | Project Tasks and My Tasks | Switch between month/week calendars, navigate periods or a date, select a day and open its due tasks. Preserve existing filters and browser-local deadline semantics. Handle empty days, leap years, year boundaries and mobile layouts. |

## Submission and private storage extension (2026-12-08)

The requester explicitly requested two task areas, multiple submission attempts, requester approval before completion, and separate file storage with metadata in PostgreSQL. The requester selected a private directory on the backend machine.

| ID | Priority | Status | Dependencies | Deliverable and acceptance criteria |
| --- | --- | --- | --- | --- |
| M3-27 | P1 | IN_REVIEW | Core tasks, shared schema/status contracts | Owner-managed requirements and assignee drafts/results are separate. Preserve submission versions and review notes. Require owner acceptance for completion; reject direct status bypasses, duplicate reviews, stale assignees and edits/deletes of submitted versions. Show review state throughout shared task UIs. |
| M3-28 | P1 | IN_REVIEW | M3-25, approved migration and deployment coordination | PostgreSQL holds metadata/keys/hashes; private files live in a configurable durable directory. Safely export old bytes with verification/retry, protect downloads, clean objects after cascades, reconcile interrupted uploads and document backup/restore. |

## Interface language consistency (2026-12-11)

| ID | Priority | Status | Dependencies | Deliverable and acceptance criteria |
| --- | --- | --- | --- | --- |
| M3-29 | P1 | IN_REVIEW | Shared authentication/admin/workspace/task UI | All fixed interface copy, accessible labels and validation/fallback messages use English. Task status/priority labels agree across modules. Dates/numbers use explicit en-GB formatting while preserving local deadline semantics. Existing flows pass with a Vietnamese browser locale. No data migration or API/authentication changes. |

## Detailed task history (2026-12-11)

| ID | Priority | Status | Dependencies | Deliverable and acceptance criteria |
| --- | --- | --- | --- | --- |
| M3-30 | P1 | IN_REVIEW | Approved detailed-activity plan and shared migration | Transactional grouped task/comment/file/public-submission events retain names and bounded text snapshots. The English timeline offers day groups, second/timezone precision, detail disclosures, actor/category/date filters and pagination. Denied/no-op/read/draft activity is excluded, logging failure rolls back business writes, old data remains readable and auto-refresh preserves unsaved drafts. |

## Advanced work

| ID | Priority | Status | Dependencies | Deliverable and acceptance criteria |
| --- | --- | --- | --- | --- |
| M3-13 | P2 | IN_REVIEW | M3-01, M3-06, DEP-01, DEP-03 | My Tasks shows tasks assigned to the authenticated caller in accessible projects. A project the caller can no longer access disappears from results. |
| M3-14 | P2 | IN_REVIEW | M3-01, M3-07, DEP-02 | Kanban groups accessible tasks by approved status and reuses authorized status updates. Rejected moves leave the board consistent. |
| M3-16 | P2 | IN_REVIEW | M3-01 through M3-12, DEP-04 | AI Task Generator previews task suggestions. Invalid/provider-limited responses are handled. Confirmed creation reuses authorized task creation and validation. |
| M3-17 | P2 | IN_REVIEW | M3-16, M3-02 | AI Task Breakdown previews ordered steps. The Owner can append them to the description draft and explicitly save through the existing task edit flow. |
| M3-18 | P2 | IN_REVIEW | M3-16, M3-04 | AI Task Description previews suggested text. A confirmed edit uses the existing task edit flow and rechecks access and payload limits. |
| M3-19 | P2 | IN_REVIEW | M3-16, M3-08 | AI Priority Suggestion previews a valid enum value and rationale. A confirmed change uses the existing task edit flow and rechecks permissions and validation. |

On 2026-12-07 the requester authorized completion of all Member 3 functionality before a combined review. The requester approved the four task AI tools and resolved [D-09](DECISIONS.md#task-ai-context-and-confirmation-on-2026-12-14). Task AI uses the [shared Member 1 provider](../member-1/API_CONTRACT.md#shared-gemini-provider-tv1-ai-01) from `develop`. See the [verification record](TEST_PLAN.md#task-ai-verification-on-2026-12-14) for review evidence.
