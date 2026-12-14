# Member 3 decisions

## Task AI context and confirmation on 2026-12-14

The requester approved the four Member 3 task AI tools and chose to send only the text an Owner enters for the current preview. Server-side access checks use project ownership and scoped task IDs. Stored project/task fields, files, comments and submissions are excluded from automatic context. Task generation prefills the create form. Breakdown appends a numbered list to the existing description in an editable draft. Description and priority suggestions prefill the corresponding fields in the edit form. The user confirms through the existing save action, where the server checks permission and validates the current payload. This resolves D-09 for M3-16 through M3-19.

## Detailed task activity on 2026-12-11

The requester selected task history, safe summaries, mutation-only logging and a timeline with actor/action/date filters. The approved plan groups each operation into a structured event, captures actor/assignee names and uses 200-character Unicode-safe previews with original lengths. Public excerpts remain historical records until task deletion. Private drafts, downloads, raw bytes, storage keys and credentials are excluded. Submission/review status transitions are part of their semantic event, and assignment-related supersession includes its reason without disclosing private draft state.

Reuse TaskActivity with additive nullable event/snapshot/details columns and a date index, preserving legacy fields and cascade behavior. Actor options come only from the authorized task history. New events are transactional, and public UI refreshes target the activity request without remounting draft editors. The requester separately approved local deployment; a full backup preceded migration and all pre-existing history/data/file metadata remained identical after live acceptance.

## English interface on 2026-12-11

The requester authorized English language consistency across the integrated application. Translate fixed UI and frontend error/validation/session messages in all three members' screens, including screen-reader labels. Use explicit en-GB formatting for dates and numbers and English document language, retaining browser-local deadline instants. Keep existing identifiers, backend response comparisons, authorization, validation rules and user-authored content intact. No localization dependency or language selector is introduced for this single-language requirement.

## Submission workflow and storage on 2026-12-08

The requester authorized two areas within a task, multiple submission attempts, requester review before completion, and separate storage. They explicitly chose a non-public directory on the backend machine. Existing task creation is owner-only, so the project owner remains the requester/reviewer; self-assigned owners can exercise both roles. Current assignees create private drafts, submit text/files and create a fresh version after requested changes. Submission/review operations own `IN_REVIEW`/`DONE` transitions. Old completed tasks are grandfathered.

The requester separately approved applying the local migration and moving the two real files after automatic approval review requested explicit consent. A full database backup preceded deployment; exporter verification and live acceptance preserved all existing rows and both file hashes. Migration consent is satisfied for this rollout. Product tasks remain IN_REVIEW until the requester reviews the result.

Files use generated private keys and SHA-256 metadata; no new dependency or cloud account is required. A durable shared volume is required for multiple replicas. Existing bytes are preserved in a temporary export queue until verified on disk. A transactional deletion outbox covers direct/task/project/admin cascades and retries storage outages; an explicit reconciliation command handles old unreferenced uploads. This replaces the earlier database-backed storage decision. PostgreSQL and the volume must be backed up together. Active drafts stay private and become immutable after reassignment; pending submitted versions are superseded rather than silently approved for a different assignee.

## Attachment and calendar implementation decision on 2026-12-07

The requester requested image/PDF attachments and week/month deadline calendars. The first attachment version uses existing Prisma/PostgreSQL persistence for both metadata and bytes, without new dependencies or public file storage. This keeps file deletion atomic with task/project deletion, at the cost of database and backup growth. Limits are 5 MB per file and ten files per task. Project participants upload/download; uploaders and project owners delete. Signature/type/extension checks and forced downloads reduce unsafe rendering, without claiming malware scanning.

The requester explicitly approved the additive attachment migration, exact admin cascade whitelist extension and local deployment after the initial automatic approval review rejection. A targeted patch extends the verified tables/edges without relaxing other dependency checks. The complete integration suite passes, including rejection of unknown dependencies targeting attachments. The local migration preserves existing records. The calendar uses existing authorized lists and browser-local dates, Monday-based weeks, month/week controls and selected-day agendas.

## Combined delivery authorization on 2026-12-07

The requester authorized all Member 3 work before combined review and retained local commit authorization. The functional specification governs owner writes, assigned-member status changes and unrestricted transitions among the three statuses. Existing nullable deadlines and past-date acceptance are retained.

Creation-date sorting adds a nullable timestamp. New records receive the database time. Legacy rows retain null because their original creation dates are unknown. Task writes use task and membership locks with transaction retries to maintain assignment eligibility. The throughput cost remains for review. The requester confirmed that the team has not started the shared AI provider, so M3-16 through M3-19 remain blocked under DEP-04.

## Approved checkpoints

| Decision | Reason and trade-off | Impact |
| --- | --- | --- |
| Use the Phase 0 audit as the initial repository baseline. | The requester approved the audit. The observation is bounded to the audited checkout and local refs. | Context, progress and prerequisites. |
| Establish the Phase 1 context before feature implementation. | The requester approved eight Markdown files for task-level approval, review and handoff. | Root instructions and Member 3 documentation. |
| Use the M3-01 read-only proposal as the Member 3 baseline. | The requester approved the proposal on 2026-12-02. It defines the proposed access, response and acceptance checks for the project task list. | Project Task List. The shared interfaces and pagination question remain on the checklist below. |

Functional Specification 02 is still a draft. The M3-01 approval covers the project task list only.

## Pending approval

| ID | Decision needed | Why it matters | Owner or reviewer |
| --- | --- | --- | --- |
| D-01 | Confirm read/create/edit/delete/assign rights and permitted status changes. The starting proposal gives project owners task management and assignees limited status changes. Define authorized participants and any admin exception. | Establishes the permission matrix and determines authorization test actors. | Member 2 with Member 1 and the team |
| D-02 | Confirm eligible assignees, whether owners can be assigned, and what happens when membership is removed. | Defines assignment validation and access to My Tasks after membership changes. | Member 2 |
| D-03 | Approve status and priority enums, defaults and transitions. | Aligns Prisma, Zod, form controls and Kanban columns. | Member 2 with Member 3 |
| D-04 | Approve deadline optionality, date/time representation, time zone, clearing and past-date handling. | Aligns storage, serialization and UI validation. | Member 2 with Member 3 |
| D-05 | Approve Task relations, required fields, editable fields and deletion/retention semantics. | Sets schema and DTO boundaries for CRUD and AI saves. | Member 2 with Member 3 |
| D-06 | Confirm API prefix, response/error envelope, ID syntax, validation and missing/forbidden status codes, including the cross-project case. | Enables consistent clients and error handling and limits disclosure. | Member 1 and Member 2 with Member 3 |
| D-07 | Confirm search fields, matching, allowed filters, sort fields/defaults/ties and pagination. | Determines query validation and predictable list results. | Member 2 with Member 3 |
| D-08 | Confirm shared UI assignment, the demo scope and which advanced features are release requirements. | Controls ownership and release sequencing. | Team |

When a decision is approved, record the approving source, date, rationale, affected modules and any relevant rejected alternatives. Update the [API contract](API_CONTRACT.md) when approval changes a public interface.

## M3-01 approval checklist

The requester approved the [M3-01 proposal](API_CONTRACT.md#m3-01-project-task-list-proposal). The items below still need confirmation from the owners of the shared modules before integration.

| Decision | Reviewer | Proposal to approve or revise |
| --- | --- | --- |
| D-01 — Project access | Member 2 with Member 1 | Allow owners and members. Require admins to have the same project relationship on this route, with any oversight route owned by the admin module. |
| D-05 — Read model | Member 2 | Confirm the `User`, `Project`, `ProjectMember` and `Task` IDs and relations used by the read. Confirm where Member 3 reuses the project permission check and receives the schema and migrations. |
| D-06 — Auth and errors | Member 1 with Member 2 | Confirm the verified caller context and locked-account response. Confirm `400` for invalid IDs, `401` for failed authentication and indistinguishable `404` responses for missing and inaccessible projects. The spec also allows a `403` policy for forbidden access. |
| D-03, D-04, D-06, D-07 — List contract | Member 3 with Member 1 and Member 2 | Check the reviewed route, list fields, enum values, nullable ISO 8601 deadline, envelope and default order against the shared schema and API conventions. Confirm whether the expected project size requires pagination in the first slice. Assignment, transitions and deadline write rules can be reviewed with their respective tasks. |

The requester authorized the backend prerequisites from Members 1 and 2 for this slice. The implementation is ready for review. Confirm the shared token and error conventions, project access rules and migration plan before task list integration.

## M3-03 continuation on 2026-12-07

The requester approved M3-02 and the proposed M3-03 scope. Implementation uses owner-only creation, TODO initial status, optional description, optional active owner/member assignment, required priority and nullable ISO deadline from the draft TaskFlow specification. The form selects MEDIUM initially. Past deadlines are accepted because the specification does not prohibit them.

The shared Prisma change is supplied as an additive SQL proposal for Member 2 coordination. It has not been applied to the application database. Assigned creation currently uses a PostgreSQL task-table lock to coordinate with Member 2's clear-assignments-before-removal transaction. This trades concurrent task-write throughput for consistent assignment state and requires integration testing.

## Database ownership confirmation on 2026-12-07

The requester confirmed that they own the database work and authorized resolution of the database issues. The existing Member 2 baseline and project/membership migrations are preserved from c2de0e4. Task description is added by a separate migration. This supersedes the standalone task-creation.sql proposal and the outstanding database-owner approval dependency.

No migration was applied to the application database because the read-only connection probe failed. The migration chain was verified using PostgreSQL standalone mode with disposable fixtures.
