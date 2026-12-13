# Member 1 - Authentication & Administration

Status: DRAFT for team review | Updated: 2026-12-12

## Project overview
TaskFlow is a full-stack project and task management application. The team separates system identity and administration, project/member management, and task management into three ownership areas.

| Member | Ownership |
| --- | --- |
| 1 | Authentication and authorization infrastructure, user profile, administration, shared AI provider configuration, deployment and implementation guide |
| 2 | Projects, membership, project permissions, database schema and migrations, project-level AI |
| 3 | Tasks, assigned shared UI, task-level AI, README and presentation contributions |

## Technology stack
- Client: React, TypeScript, Vite, React Router and Axios.
- Server: Node.js 22, Express, TypeScript (ES2022/NodeNext), Prisma 6 and PostgreSQL.
- Security: bcrypt password hashing, JWT (HS256), Zod validation, server-side permission checks.
- Development: Git/GitHub, VS Code and Postman.

## Responsibility and integration
Member 1 provides identity and system-level authorization. Members 2 and 3 reuse authentication but enforce their own resource-specific permissions. ADMIN does not automatically imply project membership or task access. Member 2 owns schema and migrations; coordinate user model and seed needs before changes.

Proposed flow:

```mermaid
flowchart LR
  U[User] --> FE[React client]
  FE -->|HTTP / Bearer token| API[Express API]
  API --> A[Authentication middleware]
  A --> P[Project / Task / Admin permission checks]
  P --> S[Services]
  S --> PR[Prisma]
  PR --> DB[(PostgreSQL)]
```

## Current baseline
On `fix/authentication-administration`, password and Google sign-in share the same server-backed session model. Protected routes validate the JWT, session and active user. Registration verifies mailbox ownership; password changes, recovery and account locks revoke sessions. The Gmail sender uses its own OAuth client. System roles are USER and ADMIN. Project delegation and the populated application database rollout require coordination. See the [current scope review](PROGRESS.md#member-1-scope-review-on-2026-12-12) and [live and regression evidence](TEST_PLAN.md#google-sign-in-configuration-check).

## Frontend design source

The [TaskFlow Figma prototype](https://www.figma.com/proto/rMzrCxxDmNzxDNwzLZ70eP/Untitled?node-id=3-4&t=WIs3neD6x0l1wskO-1) is the required design source for `TV1-AUTH-03`. Review the applicable frames and interactions before implementation, then compare the implemented authentication screens and states with the prototype during review.

See [tasks](TASKS.md), [progress](PROGRESS.md), [API contract](API_CONTRACT.md), [decisions](DECISIONS.md), [test plan](TEST_PLAN.md) and [session prompts](PROMPTS.md).

Basis: team work distribution, Member 1 work plan (2026-11-29), repository AGENTS.md and source/terminal excerpts inspected on 2026-12-03. This draft is not a replacement for the approved specification or current repository contracts.
