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
| D09 | 2026-12-06 | REQUESTER APPROVED | Apply per-peer-IP, per-route fixed windows before JSON parsing. Register allows 10 requests per 15 minutes and Login allows 10 per five minutes. Each route keeps at most 4,096 counters per process and preserves live entries at capacity. Return `429` with `Retry-After` when a quota or capacity is reached. The implementation suits the single-process demo. Review the IP source and shared state before using it behind a proxy or across instances. |
| D10 | 2026-12-06 | REQUESTER APPROVED | Apply `Cache-Control: no-store` to Auth router responses. Return `415` for unsupported JSON charset or encoding while preserving `400` for malformed JSON and `413` for oversized bodies. The shared API contract remains a draft. |
| D11 | 2026-12-06 | REQUESTER APPROVED | Retain the existing local demo JWT secret, PostgreSQL password and other credentials. Preserve `.env` and keep secret values out of source, commits, logs and test evidence. |
| D12 | 2026-12-06 | REQUESTER APPROVED | Use the [TaskFlow Figma prototype](https://www.figma.com/proto/rMzrCxxDmNzxDNwzLZ70eP/Untitled?node-id=3-4&t=WIs3neD6x0l1wskO-1) as the required frontend design source. The team lead's reference image guided the Login, Register and Account screens, which the requester reviewed and approved. |
| D13 | 2026-12-06 | REQUESTER APPROVED | Store the JWT in tab-scoped `sessionStorage` for the frontend demo. Restore the user through `/auth/me` after reload. Clear the token and auth state on logout even if the API is unavailable. This is an MVP decision and the shared session contract remains in draft. |
| D14 | 2026-12-06 | REQUESTER APPROVED | Limit self-service profile editing to `fullName`. Change passwords only after verifying the current password, rejecting reuse and conditionally writing against the verified hash. Use a separate five-request, 15-minute per-peer-IP password-change window. Clear the current browser session after success. Other unexpired JWTs remain valid while the account remains active. |
| D15 | 2026-12-06 | REQUESTER APPROVED | Use current database ADMIN access for Admin User Management. Reject self-locking and self-demotion and preserve at least one active ADMIN. Recheck the actor inside a serializable PostgreSQL transaction for each change and return 409 on a serialization conflict. Provision the verified demo ADMIN through a scoped local Prisma operation. |
| D16 | 2026-12-06 | WITHDRAWN | The prior proposal to remove project deletion from `TV1-ADMIN-02` was withdrawn by the requester. Deleting a TaskFlow project record is independent of deleting a GitHub repository. See D17 for the restored scope. |
| D17 | 2026-12-06 | REQUESTER APPROVED | The requester approved the Admin list, search, pagination, statistics, detail and confirmed hard deletion. `DELETE /api/admin/projects/:id` rechecks the actor's role and status and verifies database dependencies in the same transaction. PostgreSQL cascades remove the project's memberships and tasks. Deployment verification with Members 2 and 3 remains pending. Archiving and schema changes require separate review. |

## Decision rules
Record the reason, affected files/contracts, alternatives and team approval for each new decision. Do not treat a proposal as an accepted team rule. See repository AGENTS.md for authoritative workflow and ownership.

## TV1-AI-01 provider decision (2026-12-12, requester approved)

Use Gemini through the backend's native fetch and Zod. Default to disabled, provide deterministic offline mock and configure the live model/key per environment. The selected model is `gemini-3.1-flash-lite` with minimal thinking. One process shares the 8 KiB input, 1,024 output tokens, 64 KiB response, 15 seconds, two in flight and ten starts per minute limits. TV2 and TV3 own authorized projections and any confirmed writes. The provider exposes only a TypeScript service and has no database dependency. The project requires no billing activation. See the [service contract and handoff](API_CONTRACT.md#shared-gemini-provider-tv1-ai-01).
