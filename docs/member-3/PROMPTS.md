# Member 3 session prompts

Use one prompt at a time. Replace `{task-id}` and `{symptom}` with the relevant values. Apply the approval rules in [AGENTS.md](../../AGENTS.md).

## Session initialization

> Read the root and applicable Git and repository instructions, approved specifications and the Member 3 context files. Check the current branch and working tree. Summarize the active task, verified state, open decisions and external prerequisites in Vietnamese. Make no changes while establishing context.

## Planning

> Plan `{task-id}` only. Describe current behavior, proposed files, API/database impact, dependencies, authorization and validation, acceptance criteria, test strategy and unresolved assumptions. Stop for explicit approval before writing implementation code.

## Implementation

> Implement only the approved plan for `{task-id}`. Preserve unrelated changes and respect shared ownership. Run relevant configured checks, inspect the diff and verify the affected authorization and validation paths. Report results and limitations, set the task to IN_REVIEW and stop.

## Code review

> Review the diff for `{task-id}` against approved scope, specifications and acceptance criteria. Check permissions, data handling, API compatibility and available verification. Report actionable findings with file and line references. Keep review read-only unless changes are separately approved.

## Bug fixing

> Investigate `{symptom}` for `{task-id}`. Identify the affected path, expected behavior and relevant evidence. Present the smallest fix and verification plan. Wait for approval if a change has not already been approved.

## Context checkpoint

> After requester approval, update TASKS and PROGRESS for `{task-id}`. Update CONTEXT, DECISIONS, API_CONTRACT or TEST_PLAN when durable facts, approved rules, contracts or evidence change. Mark DONE only after acceptance criteria and approval, then recommend the next task.

## Session continuation

> Read PROGRESS, TASKS and DECISIONS, along with the related API contract, tests and source. Check Git state and recover the last reviewed checkpoint. Resume only the approved work. Surface any changed prerequisite or scope conflict before proceeding.
