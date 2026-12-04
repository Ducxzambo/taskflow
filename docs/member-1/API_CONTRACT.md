# Member 1 API contract

Status: DRAFT - review with Members 2 and 3 before implementation. Existing repository contracts take precedence. Endpoint list below follows the Member 1 work plan, not a claim that the endpoints exist.

## Observed shared interfaces
- Base API prefix: `/api`.
- `GET /api/health`: existing code returns 200 with `{ success: true, message: "TaskFlow API is running", database: "connected" }` if DB query succeeds, otherwise 503. Runtime tests pending.
- Protected requests: `Authorization: Bearer <token>`. Existing `authenticate` verifies HS256 and claims (`sub` is a positive integer encoded as a string, `exp` required), checks ACTIVE user status, and attaches `request.auth.userId`. Missing/invalid token or inactive user returns 401 with `WWW-Authenticate: Bearer`.
- Observed error response shape: `{ success: false, message: string }`. Existing fallback is 404 and central unexpected-error handler is 500. Validation error mapping must be agreed and implemented.

## Proposed endpoints
All paths are relative to `/api`.

| Method/path | Access | Input / purpose | Proposed result |
| --- | --- | --- | --- |
| POST /auth/register | Public | fullName, email, password | 201 safe user; 409 duplicate email; 400 invalid input |
| POST /auth/login | Public | email, password | 200 token and safe user; 401 invalid credentials or inactive account |
| POST /auth/logout | Authenticated | End client session | 200 or 204 TBD |
| GET /auth/me | Authenticated | Current identity | 200 safe user; 401 invalid session |
| PATCH /users/me | Authenticated | Allowed profile fields only | 200 updated safe user; 400/409 |
| PATCH /users/me/password | Authenticated | Current and new password | Success status and field names TBD; invalid current password rejected |
| GET /admin/users | ADMIN | Search/filter user list | 200 list; query and pagination TBD |
| PATCH /admin/users/:id/status | ADMIN | Set ACTIVE/LOCKED | 200; self-lock rejected |
| PATCH /admin/users/:id/role | ADMIN | Set USER/ADMIN | 200; self-demotion rejected |
| GET /admin/projects | ADMIN | Administrative project listing | 200 list; scope/DTO TBD |
| DELETE /admin/projects/:id | ADMIN | Delete project under agreed policy | Success status TBD; 404 missing; coordinate cascade with Member 2 |

## Security and unresolved details
- Never expose passwordHash, passwords or signing secrets. Registration must not grant ADMIN from client input. Derive identity from the verified token, not request body IDs. System roles must be checked server-side against current database data.
- Proposed validation: fullName 2-100 characters, valid normalized email, password at least 8 characters and at most 72 UTF-8 bytes. Confirm with approved functional specification.
- 401 means unauthenticated; 403 means authenticated but forbidden. Verify locked-account behavior against existing middleware (401). Resource permissions remain with TV2/TV3.
- Agree exact DTOs, token lifetime, browser storage, logout semantics, pagination, profile email editing and JSON parsing/error handling before implementation. Stateless logout alone does not revoke an already issued JWT; any revocation design needs review.
