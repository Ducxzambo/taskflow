# Member 1 decision log

| ID | Date | Status | Decision and rationale |
| --- | --- | --- | --- |
| D01 | 2026-12-03 | OBSERVED | Reuse existing Express/TypeScript/Prisma architecture rather than recreate the server skeleton. |
| D02 | 2026-12-03 | OBSERVED | Preserve `request.auth.userId`, HS256 verification, required token expiry and DB-backed ACTIVE status from the inspected middleware. Older `req.user` proposal is not the current shared interface. |
| D03 | 2026-12-03 | TEAM INSTRUCTION | Retain Prisma 6; no forced major upgrade. Team leader pushed a dependency patch on feature/task-management; integration is pending at last fetch. |
| D04 | 2026-12-03 | TEAM RULE | Member 2 coordinates schema and migrations; no independent schema changes or resets. |
| D05 | 2026-12-03 | OBSERVED | Environment config uses Zod; JWT_SECRET must contain at least 32 UTF-8 bytes. Secret values remain local and backend-only. |
| D06 | 2026-12-03 | PROPOSED | Use routes/controllers/services/validators to separate HTTP handling and business logic. Confirm file names and shared middleware before implementation. |
| D07 | 2026-12-03 | PROPOSED | Agree token lifetime/storage and logout/revocation policy before integrating frontend. |
| D08 | 2026-12-03 | PROPOSED | Document Member 1 work under docs/member-1. Use a docs/* branch if approved; review by PR into develop. |

## Decision rules
Record the reason, affected files/contracts, alternatives and team approval for each new decision. Do not treat a proposal as an accepted team rule. See repository AGENTS.md for authoritative workflow and ownership.
