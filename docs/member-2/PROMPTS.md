# Member 2 session prompts

Use one prompt at a time. Replace `{task-id}` with the approved task ID. Follow the repository instructions in [AGENTS.md](../../AGENTS.md).

## Session initialization

> Read AGENTS.md, the approved project documents, docs/member-2 and docs/member-3. Check the active branch, working tree, current Prisma schema and server/client manifests. Summarize the active Member 2 task, verified state, open decisions and external prerequisites in Vietnamese. Make no changes while establishing context.

## Planning

> Plan `{task-id}` only. Describe current behavior, proposed files, API and database impact, authorization, validation, dependencies on Member 1 and Member 3, acceptance criteria, test strategy and unresolved assumptions. Stop for explicit approval before changing source, schema or migrations.

## Implementation

> Implement only the approved Member 2 task `{task-id}`. Preserve unrelated changes and shared ownership. Enforce project access in backend queries, validate all inputs with Zod, keep transaction boundaries explicit and reuse the shared authentication context when available. Run relevant typecheck/build/database checks, inspect the diff and report limitations. Set the task to IN_REVIEW and stop for review.

## Documentation checkpoint

> After the requester approves the documentation scope, update the Member 2 context, schema, decisions, API contract, progress and test plan. Record durable decisions, exact commands, evidence, blockers and handoff notes. Do not mark implementation DONE until acceptance criteria and review are complete.

## Integration review

> Review `{task-id}` against the Functional Specification, ERD, Member 3 contract and Member 1 authentication boundary. Check Owner/Member isolation, admin semantics, validation, transaction safety, error disclosure, migration compatibility and client states. Report actionable findings with file references. Keep review read-only unless a fix is separately approved.
