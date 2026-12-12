# Member 1 API contract

## Shared notification integration on 2026-12-07

The requester approved the assignment inbox alongside task comments/activity. `GET /api/notifications` and `PATCH /api/notifications/{notificationId}/read` use the existing JWT middleware and current project relationships. NotificationBell is mounted in AccountLayout across all authenticated modules and uses the shared session request adapter. The canonical request/response rules are recorded in [Member 3 collaboration contract](../member-3/API_CONTRACT.md#collaboration-extension-on-2026-12-07).

Status: DRAFT for team review. Existing repository contracts take precedence. The implemented endpoints record verified local behavior. Proposed endpoints and unresolved contract details are pending team agreement.

## Observed shared interfaces
- Base API prefix: `/api`.
- `GET /api/health`: existing code returns 200 with `{ success: true, message: "TaskFlow API is running", database: "connected" }` if DB query succeeds, otherwise 503. Runtime tests pending.
- Protected requests: `Authorization: Bearer <token>`. Existing `authenticate` verifies HS256 and claims (`sub` is a positive integer encoded as a string, `exp` required), checks ACTIVE user status, and attaches `request.auth.userId`. Missing/invalid token or inactive user returns 401 with `WWW-Authenticate: Bearer`.
- Observed error response shape: `{ success: false, message: string }`. Existing fallback is 404 and central unexpected-error handler is 500.
- Admin routes compose `authenticate` and `requireAdmin`. `requireAdmin` reads the current role and status for `request.auth.userId` on each request. Missing authentication or an inactive account returns 401 with `WWW-Authenticate: Bearer`. An authenticated active non-admin receives 403. The browser guard refreshes `/auth/me` to align navigation with the server role.

## Implemented endpoints

| Method/path | Access | Input | Observed result |
| --- | --- | --- | --- |
| `POST /api/auth/register` | Public | `fullName`, `email`, `password` | 201 safe user, 409 duplicate email, 400 invalid input or malformed JSON, 413 oversized request, 415 unsupported charset or encoding, 429 rate limited |
| `POST /api/auth/login` | Public | `email`, `password` | 200 token and safe user, 401 invalid credentials or inactive account, 400 invalid input or malformed JSON, 413 oversized request, 415 unsupported charset or encoding, 429 rate limited |
| `GET /api/auth/me` | Authenticated | `Authorization: Bearer <token>` | 200 current active user, 401 invalid session or inactive account |
| `POST /api/auth/logout` | Authenticated | `Authorization: Bearer <token>` | 204 empty response, 401 invalid session or inactive account |
| `PATCH /api/users/me` | Authenticated | `fullName` | 200 updated safe user, 400 invalid input, 401 invalid session or inactive account |
| `PATCH /api/users/me/password` | Authenticated | `currentPassword`, `newPassword` | 204 empty response, 400 invalid input or password, 401 invalid session or inactive account, 409 concurrent update, 429 rate limited |
| `GET /api/admin/users` | ADMIN | Optional `q`, `role`, `status`, `page` | 200 paginated safe user list and database statistics |
| `PATCH /api/admin/users/:id/status` | ADMIN | `status: ACTIVE` or `LOCKED` | 200 updated safe user, 403 self-lock, 404 unknown user, 409 last-admin protection or concurrent update |
| `PATCH /api/admin/users/:id/role` | ADMIN | `role: USER` or `ADMIN` | 200 updated safe user, 403 self-demotion, 404 unknown user, 409 last-admin protection or concurrent update |
| `GET /api/admin/projects` | ADMIN | Optional `q` and `page` | 200 paginated projects and global statistics, 400 invalid query, 401 invalid session or inactive account, 403 active non-admin |
| `GET /api/admin/projects/:id` | ADMIN | Positive integer project ID | 200 project detail, 400 invalid ID, 401 invalid session or inactive account, 403 active non-admin, 404 unknown project |
| `DELETE /api/admin/projects/:id` | ADMIN | Positive integer project ID, no body | 204 empty response, 400 invalid ID, 401 invalid session or inactive account, 403 active non-admin, 404 unknown project, 409 dependency or transaction conflict |

### `POST /api/auth/login`

- Send `Content-Type: application/json` with `email` and `password`. The email is trimmed, lowercased and checked for a valid format. The password must be a non-empty string of at most 72 UTF-8 bytes. Extra fields are rejected. The JSON body limit is 16 KB (16,384 bytes).
- A `200` response contains `success: true`, `message: "Login successful"` and `data: { token, user }`. The `user` fields are `id`, `fullName`, `email`, `role` and `status`.
- The current implementation issues an HS256 JWT with the user ID encoded as a string in `sub` and an `exp` one hour after issue. Use `Authorization: Bearer <token>` for authenticated requests. The team still needs to agree on the final token lifetime and session policy.

| Status | Condition | `message` when `success` is `false` |
| --- | --- | --- |
| 400 | Invalid Login input | `Invalid login data` |
| 400 | Malformed JSON | `Invalid JSON format` |
| 401 | Unknown email, wrong password or inactive account | `Invalid email or password` |
| 413 | JSON body exceeds 16 KB | `Request body too large` |
| 415 | Unsupported JSON charset or content encoding | `Unsupported request charset or encoding` |
| 429 | Request quota exceeded or limiter at capacity | `Too many requests` |

See [local test evidence](TEST_PLAN.md#local-auth-verification).

### `GET /api/auth/me`

- Send `Authorization: Bearer <token>`. The current user is determined by `request.auth.userId` from `authenticate`. Client-supplied user IDs do not affect the lookup.
- A `200` response contains `success: true`, `message: "Current user retrieved"` and `data` with `id`, `fullName`, `email`, `role` and `status`.
- Missing, malformed, expired, tampered or invalid-signature tokens and locked accounts return `401` with `WWW-Authenticate: Bearer` and `{ success: false, message: "Authentication required" }`.
- See [current-user verification](TEST_PLAN.md#current-user-verification) for HTTP test results.

### `POST /api/auth/logout`

- Send `Authorization: Bearer <token>` with an empty request body. A valid token for an `ACTIVE` user receives `204 No Content` with an empty response body.
- A missing, malformed, expired, tampered or invalid-signature token, or a locked account, receives `401` with `WWW-Authenticate: Bearer` and `{ success: false, message: "Authentication required" }`.
- MVP logout is stateless. A `204` acknowledges the request and does not revoke the JWT. A retained copy can still authenticate until it expires while its signature is valid and the account remains `ACTIVE`.
- The frontend must clear its stored token and authentication state on logout, stop sending the Bearer header, and return to an unauthenticated view.
- The requester approved the verified MVP behavior on 2026-12-06. The shared contract remains a draft pending team approval. See [Logout verification](TEST_PLAN.md#logout-verification).

### Authentication response headers and limits

- Responses handled by the Auth router include `Cache-Control: no-store`, including authentication, validation, parsing and throttling errors.
- Register allows 10 requests per 15 minutes and Login allows 10 requests per five minutes, per connection peer IP. The routes have separate fixed windows beginning with the first request in each window. Each admitted attempt counts before JSON parsing or credential validation. The limiter derives the key from the socket peer address and ignores `X-Forwarded-For`.
- When the quota is exhausted, or a new IP arrives while the route's counter table is full, the endpoint returns `429` with `{ success: false, message: "Too many requests" }`. `Retry-After` gives whole seconds, rounded up, until the current IP window expires or a tracked slot is expected to become available.
- Each route keeps at most 4,096 counters in memory per process. When full, it retains existing active counters and rejects new IPs until a slot expires. Counters reset when the process restarts, and each instance maintains its own limits. Behind a reverse proxy, callers can share the proxy's peer IP and quota. Review trusted proxy handling and shared rate limits before multi-instance deployment.
- Register and Login return `415` with `{ success: false, message: "Unsupported request charset or encoding" }` when the JSON parser rejects the charset or content encoding. Malformed JSON returns `400` and bodies larger than 16 KB return `413` when admitted by the limiter.
- See [authentication hardening verification](TEST_PLAN.md#authentication-hardening-verification).

### `PATCH /api/users/me`

- The server identifies the active account through `request.auth.userId`. Send only `fullName`, trimmed to 2–100 characters. Additional fields, including `id`, `email`, `role` and `status`, are rejected with `400`.
- A `200` response contains `success: true`, `message: "Profile updated"` and `data` with the same five safe fields as `/auth/me`.

### `PATCH /api/users/me/password`

- Send `currentPassword` and `newPassword`. The current password is required and verified with bcrypt. The new password must differ, contain at least eight characters and fit within 72 UTF-8 bytes. The current password also has a 72-byte limit. The confirmation field is checked by the frontend.
- A successful conditional write returns `204 No Content`. A concurrent write that replaces the verified hash returns `409`. Incorrect current passwords, reuse and invalid bodies return `400`.
- The endpoint allows five admitted requests per 15 minutes per connection IP after authentication. Excess requests return `429` with `Retry-After`. It uses a separate, process-local limiter.
- On success, the frontend clears the current tab session and redirects to Login. Previously issued JWTs remain usable while unexpired and the account is active under the stateless policy.

Both User endpoints set `Cache-Control: no-store` and use a 16 KB JSON limit. Malformed JSON returns `400`, oversized bodies return `413`, and unsupported charset or content encoding returns `415`. Missing or invalid credentials and inactive accounts return `401` with `WWW-Authenticate: Bearer`. See [profile and password verification](TEST_PLAN.md#profile-and-password-verification).

### Admin User Management

- All three endpoints apply `authenticate`, `requireAdmin` and `Cache-Control: no-store`. Missing or invalid credentials and inactive users receive 401 with the Bearer challenge. An active non-admin receives 403.
- `GET` searches for `q` (up to 100 characters after trimming) by case-insensitive name or email substring. It combines optional `role` and `status` filters and returns 20 results per page in descending user ID order. The page defaults to 1. The success envelope contains `data: { users, total, page, pageSize, stats }`. `total` counts matches and `stats` contains global `totalUsers`, `activeUsers`, `lockedUsers` and `adminUsers` counts. `adminUsers` counts both active and locked users with the ADMIN role.
- The two `PATCH` endpoints accept a positive integer user ID and only the indicated field. A `200` response contains the same safe user fields as `/auth/me`. Invalid query values, IDs or bodies return 400. The JSON parser returns 413 for bodies above 16 KB and 415 for unsupported charset or encoding.
- Changes recheck the caller and target in a serializable transaction. Self-locking and self-demotion return 403. Missing users return 404. Removing the last active ADMIN or a conflicting concurrent update returns 409. A previously issued JWT uses the current account state and role on the next Admin request.
- See [Admin User verification](TEST_PLAN.md#admin-user-management-verification).

### Admin Project Management

- Both endpoints apply `authenticate`, `requireAdmin` and `Cache-Control: no-store`. A `401` includes the Bearer challenge. A `200` returns `{ success: true, data }`.
- The list accepts a case-insensitive, literal project name substring `q` of up to 100 characters after trimming and an integer `page` from 1 to 100,000, defaulting to 1. Only `q` and `page` are accepted. Results are ordered by descending project ID with 20 projects per page.
- List `data` contains `projects`, `total`, `page`, `pageSize` and `stats`. `total` counts matches. `stats` contains global `totalProjects`, `totalMemberships`, `totalTasks` and `completedTasks` counts independent of the search.
- Each project summary contains `id`, `name`, `owner: { id, fullName }`, `memberCount`, `taskCount`, `completedTasks` and `progress`. `memberCount` counts membership rows. `progress` is the whole-number percentage of tasks in `DONE` and is `0` when the project has no tasks.
- Detail adds `taskStats: { todo, inProgress, done, overdue }`, `recentTasks` and `upcomingTasks`. An overdue task has a deadline before the request's reference time and is still open. Recent tasks are the latest 10 by descending task ID. Upcoming tasks are the next three open tasks with deadlines at or after the reference time, ordered by deadline and then ID. Task entries expose `id`, `title`, `status`, `priority` and nullable `deadline` only.

### `DELETE /api/admin/projects/:id`

- The requester approved this endpoint and its local verification on 2026-12-06. An active ADMIN can delete a project owned by another user. Member 2's separate owner-scoped endpoint keeps its existing authorization policy.
- Reuse `authenticate`, `requireAdmin`, `Cache-Control: no-store` and positive integer project ID validation. Derive the actor from `request.auth.userId` and verify the current role and status inside the deletion transaction. The request takes no body. The Admin UI must confirm the project name and explain the permanent loss of its memberships and tasks before sending the request.
- Return `204 No Content` after the transaction commits, `400` for an invalid ID, `401` with the Bearer challenge for an invalid session or inactive actor, `403` for an active non-admin, `404` for a missing project and `409` for a concurrent transaction or dependency conflict that prevents deletion.
- Delete the target project by ID in one transaction. On a verified deployment, PostgreSQL `ON DELETE CASCADE` removes only memberships and tasks linked to that project. The owner and other user accounts, other projects and their records are preserved. A database failure rolls back the entire operation.
- The transaction verifies the actual foreign keys and rejects incompatible dependencies with `409` before deleting any row. `taskflow_local` has both cascade constraints. The current Prisma schema omits explicit cascade actions. Confirm the database dependencies in each target deployment with the schema and task owners. Schema changes or alternative cleanup require separate review.
- See [project management verification](TEST_PLAN.md#admin-project-management-verification).

## Security and unresolved details
- Never expose passwordHash, passwords or signing secrets. Registration must not grant ADMIN from client input. Derive identity from the verified token, not request body IDs. System roles must be checked server-side against current database data.
- Proposed validation: fullName 2-100 characters, valid normalized email, password at least 8 characters and at most 72 UTF-8 bytes. Confirm with approved functional specification.
- 401 means unauthenticated; 403 means authenticated but forbidden. Locking the test account also caused `GET /api/auth/me` to return 401 for its previously valid JWT. Resource permissions remain with TV2/TV3.
- Agree on the final DTOs, token lifetime, browser storage, session policy, pagination, profile email editing and error handling for proposed endpoints. Any server-side revocation design needs separate review.

## Shared Gemini provider (TV1-AI-01)

Backend-only TypeScript contract. Import `generateStructured` from `server/src/services/aiService.ts` (use the relative `.js` specifier in TypeScript). The shared function reads backend configuration on first use and shares its admission limits across all consumers in this process. Restart the backend after changing the key, model or mode.

```ts
type AiResult<T> =
  | { ok: true; data: T }
  | { ok: false; code: AiErrorCode; retryAfterMs?: number };

// Output is inferred from the descriptor's Zod output schema.
const result = await generateStructured(descriptor, projection);
```

**Data boundary.** The owning module authenticates the caller, checks current project/task access and builds a minimal projection from the scoped read. Keep the instruction, both Zod schemas and the deterministic fixture in server code. Never take a descriptor or prompt template from an HTTP request. Use strict objects at every object boundary. Use only approved non-sensitive data, including inside permitted string fields. Prefer counts, enums and flags. Omit raw rows, user identifiers, email, private titles/descriptions, attachments, logs and credentials. Free-tier data may be used for product improvement. Treat suggestions as untrusted display data. Require human confirmation and recheck permissions and business validation before a separate save. [Google pricing and data use](https://ai.google.dev/gemini-api/docs/pricing#gemini-3.1-flash-lite)

**Schema support.** Use synchronous JSON-compatible projections. Output supports strict objects, arrays, strings, numbers, integers, booleans, enums and simple inclusive bounds. String length, format and pattern checks run locally with Zod. Use bounded strings/lists and short answers. Unsupported output descriptors fail locally. Runtime validation applies to mock fixtures and remote results.

### Member 2 example: summarize a scoped project aggregate

```ts
import { z } from "zod";
import { generateStructured } from "../services/aiService.js";
import { getProjectDashboard } from "../services/dashboardService.js";

const projectSummary = {
  instruction: "Summarize these project task counts in one short sentence in Vietnamese.",
  input: z.strictObject({ open: z.int().nonnegative(), done: z.int().nonnegative() }),
  output: z.strictObject({ summary: z.string().min(1).max(160) }),
  mockOutput: { summary: "Hai công việc đang mở và ba công việc đã hoàn thành." },
};

// Supply userId from the authenticated request.
async function suggestProjectSummary(projectId: number, userId: number) {
  const dashboard = await getProjectDashboard(projectId, userId);
  if (!dashboard) return null; // Use the existing inaccessible-project response.
  return generateStructured(projectSummary, {
    open: dashboard.incompleteTasks,
    done: dashboard.completedTasks,
  });
}
```

### Member 3 example: suggest a priority from safe task attributes

```ts
import { z } from "zod";
import { generateStructured } from "../services/aiService.js";
import { findProjectTask } from "../services/taskService.js";

const prioritySuggestion = {
  instruction: "Suggest a task priority from its current status and whether its deadline has passed.",
  input: z.strictObject({ status: z.enum(["TODO", "IN_PROGRESS"]), overdue: z.boolean() }),
  output: z.strictObject({ priority: z.enum(["LOW", "MEDIUM", "HIGH"]) }),
  mockOutput: { priority: "HIGH" as const },
};

async function suggestTaskPriority(projectId: number, taskId: number, userId: number) {
  const task = await findProjectTask(projectId, taskId, userId);
  if (!task || task.status === "DONE") return null;
  return generateStructured(prioritySuggestion, {
    status: task.status,
    overdue: task.deadline !== null && Date.parse(task.deadline) < Date.now(),
  });
}
```

For both examples, start the backend with `AI_PROVIDER=mock`. Use an authorized synthetic project and an open task. Expect `result.ok` and the descriptor's mock value. Repeat with a user outside the project and verify the caller exits before invoking the provider. Map a successful result to a preview. On `timeout` or `busy`, keep the existing dashboard counts or task priority visible and offer manual retry. If a user accepts a priority suggestion, submit it through the existing task update service under that user's current write permissions.

### Failure handling and capacity

| Code | Caller handling |
| --- | --- |
| `disabled` | Keep the feature optional and ordinary workflows available. |
| `misconfigured`, `provider_auth` | Operator checks mode, model, descriptor, key and API restrictions. |
| `invalid_input` | Correct the allowed projection or reduce its serialized UTF-8 size to 8 KiB. |
| `busy`, `rate_limited` | Two requests may run at once and ten may start per rolling 60 seconds per process. A provider throttle also returns `rate_limited`. Honor a validated `retryAfterMs` when supplied. |
| `quota_exhausted` | A structured upstream quota violation identifies a daily limit. Wait for renewal. |
| `timeout`, `unavailable` | Offer a user-initiated retry. The 15-second deadline includes body reads. |
| `blocked`, `invalid_output` | Discard the suggestion. Partial, over-limit, malformed and schema-invalid responses cannot be saved. |

The REST request uses one candidate, a 1,024-token output ceiling, and a 64 KiB streamed response ceiling. The approved model uses `MINIMAL` thinking. Thinking may consume part of the output allowance. `MAX_TOKENS` fails even for parseable JSON. A model override uses that model's default thinking level and retains the same limits. Verify its free-tier availability, structured output and short-response behavior before adoption. Transport uses a fixed Google origin, the API-key header and zero automatic retries. [Thinking levels](https://ai.google.dev/gemini-api/docs/thinking) · [Structured outputs](https://ai.google.dev/gemini-api/docs/structured-output) · [generateContent](https://ai.google.dev/api/generate-content)

### Configure and run the synthetic smoke check

1. Open the AI worktree at `D:\Projects\taskflow-ai-provider`. Its backend reads `server/.env`. Create this ignored file in the AI worktree if absent. If it exists, edit only the three AI entries. The smoke script needs no database, JWT, Gmail or Google Sign-In configuration. Existing process environment variables take precedence over the file.
2. For an offline check, set `AI_PROVIDER=mock`. From the worktree root run `npm.cmd --prefix server run ai:smoke`. Expected output is `AI smoke: mock passed (offline)`.
3. For a live check, sign in to Google AI Studio. Select or import a separate personal development project with free-tier access and billing disabled. Open **API Keys**, select **Create API key**, select that project and restrict the key to the Gemini API where offered. If free-tier access is unavailable, stop there. [Google AI Studio keys](https://aistudio.google.com/apikey) · [Key setup](https://ai.google.dev/gemini-api/docs/api-key) · [Pricing](https://ai.google.dev/gemini-api/docs/pricing#gemini-3.1-flash-lite)
4. In the AI worktree's backend `.env`, set `AI_PROVIDER=gemini`, `GEMINI_MODEL=gemini-3.1-flash-lite` and `GEMINI_API_KEY` to the key using a local editor. Keep it out of shell history and the client. To rotate to a team key later, replace this value and restart the consuming backend.
5. Run the same smoke command once from a fresh terminal. It sends a fixed synthetic label and validates a one-field reply. The only live success message is `AI smoke: Gemini passed` with exit code 0. Record the date, model and outcome in the test plan. On error record only the code. For `provider_auth` verify key/project restrictions. For `rate_limited` or `quota_exhausted` check free quota and wait. Restore `AI_PROVIDER=mock` or `disabled` after the session.
