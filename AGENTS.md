# TaskFlow repository instructions

## Sources and ownership

- Use the repository's approved Functional Specification, ERD, Implementation Guide and Git rules when available. Escalate conflicts or missing business rules before implementing the affected behavior.
- Member 1 owns authentication and authorization infrastructure, user and admin modules, AI provider configuration and deployment. Member 2 owns project and membership modules, project permissions, database schema and migration coordination, and project-level AI.
- Member 3 owns Task Management, assigned shared UI, task-level AI, README contributions and presentation preparation. Obtain explicit approval before changing another member's modules, shared API contracts, Prisma migrations or authentication infrastructure.
- Communicate with the requester in Vietnamese. Write source code, identifiers, technical documentation, API contracts, branch names and commit messages in English.

## Architecture and security

- Follow the existing React and TypeScript client and the team's Express, Prisma and PostgreSQL backend conventions as they are established. Use TypeScript, Prisma for persistence and Zod for runtime validation. Keep HTTP handling in controllers and business logic in services.
- Reuse shared UI and API integrations where available. Provide accessible, responsive task UIs with loading, empty, error and success states where applicable. Obtain approval for technology changes and avoid unnecessary dependencies.
- Authenticate callers and enforce project and task permissions on the server for every task access. Validate assignment eligibility and scope every read or write to the authorized project data. Use frontend permission checks to guide interaction.
- Keep credentials and AI keys on the backend. Consult example configuration and variable names for configuration work. Never read or print secret values during an audit, commit secrets or place sensitive data in AI requests.
- Start AI work after core Task Management is verified. Reuse the shared provider, validate inputs and structured output, handle provider errors and rate limits, and keep suggestions separate from stored tasks. Require human confirmation and revalidate permission and data before any save. Obtain approval before introducing RAG, vector databases, agents, additional frameworks or AI providers.

## Git and review workflow

1. Check the active branch, working tree, applicable instructions and approved specifications. Preserve existing changes. Work on an approved branch outside `main` and `develop`. Obtain explicit permission before switching branches, committing, pushing, merging, rebasing or resetting. Avoid destructive Git operations. Use Conventional Commits when suggesting commit messages.
2. Pick one task and present its ID, current behavior, proposed files, API/database impact, dependencies, security, acceptance criteria, tests and assumptions. Wait for approval before implementation.
3. Implement only the approved changes. Obtain separate approval for database resets, data deletion or changes to shared boundaries.
4. Run relevant scripts from the actual package manifests. Check the diff and the affected authorization and validation paths. Record commands, results and blockers. Report the changes, review steps, limitations and a suggested commit message, mark the task `IN_REVIEW` and stop for review.
5. After approval, update the task and progress records. Update durable context, decisions, API contracts and test evidence when they change. Mark the task `DONE` only after the acceptance criteria are met and the requester approves. Wait for approval before the next task.

## Member 3 context

- [Context](docs/member-3/CONTEXT.md) and [backlog](docs/member-3/TASKS.md)
- [Progress](docs/member-3/PROGRESS.md) and [decisions](docs/member-3/DECISIONS.md)
- [API contract](docs/member-3/API_CONTRACT.md) and [test plan](docs/member-3/TEST_PLAN.md)
- [Session prompts](docs/member-3/PROMPTS.md)
