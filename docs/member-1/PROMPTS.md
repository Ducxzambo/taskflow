# Member 1 AI session prompts

Use these as session starters. Repository AGENTS.md remains authoritative. Communicate with the requester in Vietnamese; code, identifiers, technical docs, API contracts, branches and commits are in English.

## Resume work
Read AGENTS.md and docs/member-1/{CONTEXT,TASKS,PROGRESS,DECISIONS,API_CONTRACT,TEST_PLAN}.md. Inspect current branch, working tree, approved specs and actual source. Preserve existing changes. Summarize verified state and blockers; do not read or print secret values. Select one task and propose its ID, behavior, files, dependencies, API/database impact, security, acceptance criteria and tests. Wait for approval before implementation.

## Implement approved task
Implement only the approved task. Reuse existing contracts, including request.auth.userId if still current. Use TypeScript, Zod and Prisma. Keep controllers and services separate. Confirm before changing shared contracts, other members' modules, dependencies, migrations or Git state. Do not reset/delete data or commit secrets. Run relevant scripts from actual manifests; report results, diff, blockers and suggested Conventional Commit. Mark IN_REVIEW and stop.

## Review and handoff
Review validation, authentication and authorization, safe response fields and relevant tests. Distinguish observed evidence from assumptions. After approval, update progress and task records and durable decisions/contracts/test evidence as needed. Mark DONE only after acceptance criteria pass and approval is given. Wait before starting another task.

## Prepare a short presentation
Explain the purpose of TaskFlow, Member 1 ownership, proposed architecture, current verified progress, next milestones and collaboration with Members 2 and 3. Do not present planned functionality as implemented or unrun tests as passed.
