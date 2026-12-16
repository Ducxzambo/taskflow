# Member 1 API contract

## Submission status integration on 2026-12-08

Admin project task DTOs include `IN_REVIEW`; `taskStats` adds `inReview`. The admin task progress view displays pending reviews. Admin project deletion verifies task submission/attachment cascades and the known transactional storage-cleanup trigger while retaining rejection of unknown dependencies. Existing authentication and administrative scope remain unchanged. See [Task workflow contract](../member-3/API_CONTRACT.md#submission-workflow-and-private-file-storage-2026-12-08).

## Shared notification integration on 2026-12-07

The requester approved the assignment inbox alongside task comments/activity. `GET /api/notifications` and `PATCH /api/notifications/{notificationId}/read` use the existing JWT middleware and current project relationships. NotificationBell is mounted in AccountLayout across all authenticated modules and uses the shared session request adapter. The canonical request/response rules are recorded in [Member 3 collaboration contract](../member-3/API_CONTRACT.md#collaboration-extension-on-2026-12-07).

Status: DRAFT for team review. Existing repository contracts take precedence. The implemented endpoints record verified local behavior. Proposed endpoints and unresolved contract details are pending team agreement.

## Observed shared interfaces
- Base API prefix: `/api`.
- `GET /api/health`: existing code returns 200 with `{ success: true, message: "TaskFlow API is running", database: "connected" }` if DB query succeeds, otherwise 503. The live staging health check returned 200 with database connected.
- Browser requests use the same-origin session cookie. Protected routes also accept an explicit `Authorization: Bearer <token>` for existing API clients. `authenticate` verifies HS256, `sub`, `exp` and UUID `sid`, then checks the matching owned, unexpired, unrevoked session and active user. Missing or invalid credentials and inactive sessions receive `401` with `WWW-Authenticate: Bearer`.
- Observed error response shape: `{ success: false, message: string }`. Existing fallback is 404 and central unexpected-error handler is 500.
- Admin routes compose `authenticate` and `requireAdmin`. `requireAdmin` reads the current role and status for `request.auth.userId` on each request. Missing authentication or an inactive account returns 401 with `WWW-Authenticate: Bearer`. An authenticated active non-admin receives 403. The browser guard refreshes `/auth/me` to align navigation with the server role.

## Implemented endpoints

| Method/path | Access | Input | Observed result |
| --- | --- | --- | --- |
| `POST /api/auth/register` | Public | `email` | 202 generic acceptance, 400 invalid input or malformed JSON, 413 oversized request, 415 unsupported charset or encoding, 429 rate limited |
| `POST /api/auth/email-verification/resend` | Public | `email` | 202 generic acceptance, 400 invalid input, 413 oversized request, 415 unsupported charset or encoding, 429 rate limited |
| `POST /api/auth/email-verification/confirm` | Public, bearer of the mailed link | `token`, `fullName`, `password` | 204 verified, 400 invalid, 409 already used, 410 expired, 413 oversized request, 415 unsupported charset or encoding, 429 rate limited |
| `POST /api/auth/forgot-password` | Public | `email` | 202 generic acceptance, 400 invalid input, 413 oversized request, 415 unsupported charset or encoding, 429 peer rate limit |
| `POST /api/auth/reset-password` | Public, bearer of the mailed link | `token`, `newPassword` | 204 reset, 400 invalid, 409 used, 410 expired, 413 oversized request, 415 unsupported charset or encoding, 429 peer rate limit |
| `POST /api/auth/login` | Public, configured frontend origin | `email`, `password` | 200 session cookie, safe user and expiry, 401 invalid credentials or inactive account, 400 invalid input or malformed JSON, 413 oversized request, 415 unsupported charset or encoding, 429 rate limited |
| `POST /api/auth/google/start` | Public, same frontend origin | Empty body | 200 Google authorization URL and flow cookie, 403 invalid origin, 429 rate limited, 503 unavailable |
| `POST /api/auth/google/complete` | Public, same frontend origin | `code`, `state` and flow cookie | 200 TaskFlow session cookie, safe user and expiry, 400 invalid input, 401 invalid authorization or inactive account, 403 invalid origin, 409 email conflict, 429 rate limited, 503 unavailable |
| `GET /api/auth/me` | Authenticated | Session cookie or Bearer JWT | 200 current active user and session expiry, 401 invalid session or inactive account |
| `POST /api/auth/logout` | Authenticated | Session cookie or Bearer JWT | 204 after revoking the current session, 401 invalid session or inactive account |
| `GET /api/auth/sessions` | Authenticated | Session cookie or Bearer JWT | 200 caller-owned active session metadata, 401 invalid session |
| `DELETE /api/auth/sessions/:id` | Authenticated | Session UUID | 204 revoked caller-owned session, 400 malformed ID, 401 invalid session, 404 unknown or foreign session |
| `DELETE /api/auth/sessions` | Authenticated | Session cookie or Bearer JWT | 204 after revoking all caller-owned sessions, 401 invalid session |
| `GET /api/users/me` | Active account owner | Session cookie or Bearer JWT | 200 private self-service profile, 401 invalid session or inactive account |
| `PATCH /api/users/me` | Active account owner | Nonempty subset of `fullName`, `phoneNumber`, `jobTitle`, `bio` | 200 updated private profile, 400 invalid input, 401 invalid session or inactive account |
| `PATCH /api/users/me/password` | Authenticated | `currentPassword`, `newPassword` | 204 empty response, 400 invalid input or password, 401 invalid session or inactive account, 409 concurrent update, 429 rate limited |
| `GET /api/admin/users` | ADMIN | Optional `q`, `role`, `status`, `page` | 200 paginated safe user list and database statistics |
| `PATCH /api/admin/users/:id/status` | ADMIN | `status: ACTIVE` or `LOCKED` | 200 updated safe user, 403 attempted Admin lock, 404 unknown user, 409 concurrent update |
| `PATCH /api/admin/users/:id/role` | ADMIN | `role: USER` or `ADMIN` | 200 updated safe user, 403 attempted Admin demotion, 404 unknown user, 409 locked-user promotion or concurrent update |
| `GET /api/admin/projects` | ADMIN | Optional `q` and `page` | 200 paginated projects and global statistics, 400 invalid query, 401 invalid session or inactive account, 403 active non-admin |
| `GET /api/admin/projects/:id` | ADMIN | Positive integer project ID | 200 project detail, 400 invalid ID, 401 invalid session or inactive account, 403 active non-admin, 404 unknown project |

### `POST /api/auth/login`

- Send `Content-Type: application/json` with `email` and `password`. The email is trimmed, lowercased and checked for a valid format. The password must be a non-empty string of at most 72 UTF-8 bytes. Extra fields are rejected. The JSON body limit is 16 KB (16,384 bytes).
- A `200` response contains `success: true`, `message: "Login successful"` and `data: { user, expiresAt }`. The `user` fields are `id`, `fullName`, `email`, `role` and `status`.
- A successful login creates an `AuthSession` and issues an HS256 JWT with the local user ID in `sub`, session UUID in `sid` and one-hour `exp` shared with the session row and cookie expiry. Keep the JWT in the cookie jar.

| Status | Condition | `message` when `success` is `false` |
| --- | --- | --- |
| 400 | Invalid Login input | `Invalid login data` |
| 400 | Malformed JSON | `Invalid JSON format` |
| 401 | Unknown email, wrong password or inactive account | `Invalid email or password` |
| 413 | JSON body exceeds 16 KB | `Request body too large` |
| 415 | Unsupported JSON charset or content encoding | `Unsupported request charset or encoding` |
| 429 | Request quota exceeded or limiter at capacity | `Too many requests` |

See [local test evidence](TEST_PLAN.md#local-auth-verification).

### `TV1-AUTH-GOOGLE` browser flow

- `POST /api/auth/google/start` returns `{ success: true, data: { authorizationUrl } }` and sets a signed, host-only, `HttpOnly`, `SameSite=Lax` cookie for ten minutes. HTTPS deployments use a `Secure` `__Host-` cookie. The server creates independent `state`, nonce and PKCE verifier values. The authorization request uses S256 PKCE and the `openid email profile` scopes.
- Google returns the code and `state` to `${CLIENT_URL origin}/auth/google/callback`. The frontend removes them from the address bar and posts `{ code, state }` to `POST /api/auth/google/complete`. The page and API share an origin. Both Google endpoints require the configured frontend `Origin` and `X-TaskFlow-Request: 1`.
- The server checks the flow cookie and state before exchanging the code with Google. It verifies the ID token locally against Google's published keys, validates signature, issuer, audience, expiry and nonce, and requires verified email. The flow cookie is cleared once a valid state is received. Google enforces one-time authorization code use.
- A matching Google `sub` identifies the existing TaskFlow account. For a new `sub`, a matching TaskFlow email returns `409` with `code: "google-email-conflict"`. Otherwise the server creates a `USER` with a null `passwordHash` and sets `emailVerifiedAt` from the successful Google verification at account creation. The backend checks the active account, sets the same TaskFlow session cookie as password login and returns `data: { user, expiresAt }`. No provider token is persisted in the session or returned to the browser.
- A Google-only account receives the same generic `401` as a failed password login. Its private profile includes `canChangePassword: false`. The password-change endpoint returns `409` with `code: "password-unavailable"`. The Account view explains that the account has no TaskFlow password. The rest of the account, profile and session endpoints use the existing TaskFlow JWT.
- The two Google endpoints have independent per-peer-IP limits of 15 requests per five minutes and use the existing Auth `Cache-Control: no-store` policy. Invalid flow or token responses and verified identities denied a session for inactive account status share `401 google-invalid`. The staging HTTP log records this status without the internal outcome. Missing configuration or a transient Google endpoint failure uses `google-unavailable`. Google `access_denied` is handled as a cancellation on the frontend.

[Google OpenID Connect](https://developers.google.com/identity/openid-connect/openid-connect) · [Google branding guidelines](https://developers.google.com/identity/branding-guidelines)

### Google Cloud configuration

1. Open [Google Auth Platform](https://console.cloud.google.com/auth/overview), select the Google Cloud project and configure **Branding** and **Audience**. For an external app in Testing, add the Google accounts that will test sign-in under **Test users**.
2. In the team's TaskFlow project, create a separate **Web application** under **Clients** named **TaskFlow Google Sign-In**. Leave **Authorized JavaScript origins** empty for the server-side authorization code flow. Under **Authorized redirect URIs**, add `http://localhost:5173/auth/google/callback` (development) and `http://127.0.0.1:15384/auth/google/callback` (the local test instance). Each URI must match the browser host, scheme, port and path exactly. The frontend handles the callback. Its POST to the backend completion endpoint is a separate request.
3. Copy the **Client ID** and **Client secret** into `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in the backend's local configuration. The committed [environment example](../../server/.env.example) contains empty placeholders. Set `CLIENT_URL` to the exact browser origin, such as `http://localhost:5173`, and restart the backend. Keep the client secret on the backend.
4. Coordinate applying `20261208000200_google_sign_in` and any prerequisite migrations before using the new build against an application database. Existing password hashes are preserved. When either Google credential is missing, the Google entry returns `503` and the local password flow remains available.

The local Gmail test harness sets its own runtime `CLIENT_URL`. Pin its listener to the registered port when reloading the test backend; its original launcher picks an available port and creates a fresh cluster on each launch. Keep the default development origin in the development configuration. The Sign-In client requests `openid email profile` and requires neither a Gmail refresh token nor access to a user's mailbox. Use a fresh authorized Google identity for first sign-in and a Google identity whose email already belongs to a local password account for the conflict check. In the Gmail test harness the recipient allowlist also needs to include the designated mailbox for live security-notice delivery.

### `GET /api/auth/me`

- Send the session cookie or a Bearer JWT. The server derives the current user from `request.auth.userId`.
- A `200` response contains `success: true`, `message: "Current user retrieved"`, `data` with `id`, `fullName`, `email`, `role` and `status`, and a top-level ISO `expiresAt`.
- Missing, malformed, expired, tampered or invalid-signature tokens and locked accounts return `401` with `WWW-Authenticate: Bearer` and `{ success: false, message: "Authentication required" }`.
- See [current-user verification](TEST_PLAN.md#current-user-verification) for HTTP test results.

### `POST /api/auth/logout`

- Send the session cookie or Bearer JWT with an empty request body. A valid session for an active user receives `204 No Content`.
- A missing, malformed, expired, tampered or invalid-signature token, or a locked account, receives `401` with `WWW-Authenticate: Bearer` and `{ success: false, message: "Authentication required" }`.
- A `204` confirms server-side revocation of the current session. The JWT fails its next authorization check. Other active sessions for the same account remain usable.
- Successful cookie logout clears the cookie and signals other tabs to revalidate. If a network or server error prevents confirmation, the frontend reports that sign-out could not be confirmed and lets the user retry.

### TV1-SESSION-01 cookie and CSRF contract

- Password login and Google completion set a host-only `HttpOnly`, `SameSite=Lax` cookie with `Path=/`. HTTPS and production use `Secure` and the name `__Host-taskflow-session`. HTTP development uses `taskflow-session`. The cookie expiry tracks the existing one-hour JWT and AuthSession expiry.
- Browser mutations and requests carrying the session cookie require an exact `Origin` match to the configured frontend origin and `X-TaskFlow-Request: 1`. Password login and Google initiation and completion also require both headers before any session exists. A failed check returns `403` with `code: "csrf-rejected"`. This includes raw attachment uploads. Non-browser API calls using an explicit Bearer JWT can continue through the existing protected routes.
- A new tab or reload requests `GET /api/auth/me`; focus and cross-tab signals also revalidate the cookie. BroadcastChannel and the storage fallback send a change notification only. The first load of the new client removes the old tab-scoped token. Users sign in once after rollout to establish the cookie.
- Logout, current-session revocation, all-session revocation and authenticated password change clear the caller's cookie. Reset and account locking revoke server sessions. The affected cookie stops authenticating as soon as the API rechecks the session. The app and API deploy as one release.

### Authentication response headers and limits

- Responses handled by the Auth router include `Cache-Control: no-store`, including authentication, validation, parsing and throttling errors.
- Register allows 10 requests per 15 minutes and Login allows 10 requests per five minutes, per connection peer IP. The routes have separate fixed windows beginning with the first request in each window. Each admitted attempt counts before JSON parsing or credential validation. The limiter derives the key from the socket peer address and ignores `X-Forwarded-For`.
- When the quota is exhausted, or a new IP arrives while the route's counter table is full, the endpoint returns `429` with `{ success: false, message: "Too many requests" }`. `Retry-After` gives whole seconds, rounded up, until the current IP window expires or a tracked slot is expected to become available.
- Each route keeps at most 4,096 counters in memory per process. When full, it retains existing active counters and rejects new IPs until a slot expires. Counters reset when the process restarts, and each instance maintains its own limits. Behind a reverse proxy, callers can share the proxy's peer IP and quota. Review trusted proxy handling and shared rate limits before multi-instance deployment.
- Register and Login return `415` with `{ success: false, message: "Unsupported request charset or encoding" }` when the JSON parser rejects the charset or content encoding. Malformed JSON returns `400` and bodies larger than 16 KB return `413` when admitted by the limiter.
- See [authentication hardening verification](TEST_PLAN.md#authentication-hardening-verification).

### `GET /api/users/me` and `PATCH /api/users/me`

- The server selects the active account through `request.auth.userId`. Both responses contain the five account fields from `/auth/me`, nullable `phoneNumber`, `jobTitle` and `bio`, and the `canChangePassword` boolean. Private fields are selected only for this self-service profile. Existing login, Admin User and Project Member response projections exclude them.
- Send a nonempty subset of `fullName` (2–100 characters after trimming), `phoneNumber` (7–15 ASCII digits with an optional leading `+` after stripping spaces, periods, parentheses and hyphens, up to 40 characters before normalization), `jobTitle` (a single line, up to 80 trimmed characters), or `bio` (up to 300 trimmed characters). Omitted fields retain their values. Send `null` to clear any of the three optional fields. `id`, `email`, `role`, `status` and unrecognized fields return `400`.
- Under `TV1-AUTH-05`, a rejected PATCH keeps HTTP `400`, `success: false` and `message: "Invalid profile data"`. An optional `fields` array lists each rejected editable field once in schema order. For example, `["phoneNumber", "bio"]` identifies two invalid values. Unknown keys and submitted values are never echoed. Body-level errors without an editable field omit the array. The client falls back to a form-level error if it cannot identify a field.
- Both routes use `Cache-Control: no-store`. The migration `20261208000000_user_profile` adds the three nullable columns and preserves existing user data.

### `PATCH /api/users/me/password`

- Send `currentPassword` and `newPassword`. The current password is required and verified with bcrypt. The new password must differ, contain at least eight characters and fit within 72 UTF-8 bytes. The current password also has a 72-byte limit. The confirmation field is checked by the frontend.
- A successful conditional write returns `204 No Content`. A concurrent write that replaces the verified hash returns `409`. Incorrect current passwords, reuse and invalid bodies return `400`.
- The endpoint allows five admitted requests per 15 minutes per connection IP after authentication. Excess requests return `429` with `Retry-After`. It uses a separate, process-local limiter.
- On success, the server revokes all the user's sessions in the password-write transaction. The frontend clears the current tab session and redirects to Login.

The User routes set `Cache-Control: no-store`. PATCH requests use a 16 KB JSON limit. Malformed JSON returns `400`, oversized bodies return `413`, and unsupported charset or content encoding returns `415`. Missing or invalid credentials and inactive accounts return `401` with `WWW-Authenticate: Bearer`. See [profile and password verification](TEST_PLAN.md#profile-and-password-verification).

### Admin User Management

- All three endpoints apply `authenticate`, `requireAdmin` and `Cache-Control: no-store`. Missing or invalid credentials and inactive users receive 401 with the Bearer challenge. An active non-admin receives 403.
- `GET` searches for `q` (up to 100 characters after trimming) by case-insensitive name or email substring. It combines optional `role` and `status` filters and returns 20 results per page in descending user ID order. The page defaults to 1. The success envelope contains `data: { users, total, page, pageSize, stats }`. `total` counts matches and `stats` contains global `totalUsers`, `activeUsers`, `lockedUsers` and `adminUsers` counts. `adminUsers` counts both active and locked users with the ADMIN role.
- The two `PATCH` endpoints accept a positive integer user ID and only the indicated field. A `200` response contains the same safe user fields as `/auth/me`. Invalid query values, IDs or bodies return 400. The JSON parser returns 413 for bodies above 16 KB and 415 for unsupported charset or encoding.
- Admins can lock and unlock `USER` accounts and promote active `USER` accounts. Attempts to lock an `ADMIN` or to demote an `ADMIN` through the role route return `403`, including attempts on the caller's own account. An existing locked `ADMIN` can be unlocked by an active Admin. Promoting a locked `USER` returns `409`. Requesting the existing role is idempotent.
- Policy failures include `code` alongside `success` and `message`. Locking returns `self-lock` or `admin-lock` for an Admin target. Demotion returns `self-demotion` or `admin-demotion`. Locked-user promotion returns `locked-user-promotion`. A serialization conflict returns `409` with `code: "conflict"`.
- The service locks actor and target rows in ID order and then rechecks permissions and state in a `ReadCommitted` transaction. A concurrent lock and promotion of the same active `USER` can commit either an active Admin or a locked User. The other operation is rejected. Locking revokes all target sessions in the same transaction. The Admin UI refreshes the list after a failed change and translates the failure in the confirmation dialog.
- See [Admin User verification](TEST_PLAN.md#admin-user-management-verification).

### Admin Project Management

- Both endpoints apply `authenticate`, `requireAdmin` and `Cache-Control: no-store`. The service checks the current active Admin role again in the same `RepeatableRead` transaction used for project data. A `401` includes the Bearer challenge. A `200` returns `{ success: true, data }`.
- The list accepts a case-insensitive, literal project name substring `q` of up to 100 characters after trimming and an integer `page` from 1 to 100,000, defaulting to 1. Only `q` and `page` are accepted. Results are ordered by descending project ID with 20 projects per page.
- List `data` contains `projects`, `total`, `page`, `pageSize` and `stats`. `total` counts matches. `stats` contains global `totalProjects`, `totalMemberships`, `totalTasks` and `completedTasks` counts independent of the search.
- Each project summary contains `id`, `name`, `owner: { id, fullName }`, `memberCount`, `taskCount`, `completedTasks` and `progress`. `memberCount` counts membership rows. `progress` is the whole-number percentage of tasks in `DONE` and is `0` when the project has no tasks.
- Detail adds `taskStats: { todo, inProgress, done, overdue }`, `recentTasks` and `upcomingTasks`. An overdue task has a deadline before the request's reference time and is still open. Recent tasks are the latest 10 by descending task ID. Upcoming tasks are the next three open tasks with deadlines at or after the reference time, ordered by deadline and then ID. Task entries expose `id`, `title`, `status`, `priority` and nullable `deadline` only.

### Retired Admin project deletion endpoint

- `DELETE /api/admin/projects/:id` was removed under [decision D18](DECISIONS.md). An active ADMIN receives the API's `404 Route not found` response for that method. The Admin router still returns `401` for invalid or inactive sessions and `403` for active non-admin callers.
- Project deletion is available to the project owner through `DELETE /api/projects/:projectId`. The workspace applies the ownership check to every caller, including users whose system role is `ADMIN`. See the [workspace project contract](../member-2/API_CONTRACT.md#project-endpoints).

## TV1-MAIL-01 internal email delivery

Backend callers import `emailService` from `server/src/config/email.ts` and call `send({ eventId, to, template })`. There is no public send route. Use the same stable, non-secret event ID when reprocessing a business event and resolve the recipient on the server from the authorized account or event. The template and normalized recipient are also part of the deduplication key.

| Template kind | Fields besides `kind` | Intended caller |
| --- | --- | --- |
| `verify-email` | `token` | Registration ownership verification or an authorized resend |
| `reset-password` | `token` | An eligible password recovery request |
| `password-reset-complete` | None | A successful reset after the credential and session transaction commits |
| `password-changed` | None | Committed password change from the Account password form |
| `account-security` | `event` is `new-sign-in` or `sessions-revoked` | Committed session creation, logout or self-service revocation |
| `task-assigned`, `task-cancelled` | `taskTitle` | Future TV3 event handlers with authorized recipients |
| `delivery-test` | None | The operator smoke check to the configured sender's own mailbox |

- Auth links use `CLIENT_URL` and the frontend paths `/verify-email#token=…` and `/reset-password#token=…`. Both views read and clear the fragment, then submit the token only with an explicit POST. Template tokens are opaque URL-safe strings of 32 to 128 characters. HTTPS is required outside loopback development.
- `accepted` means Gmail accepted the send request and does not guarantee inbox delivery. `failed` means the transport did not send or Gmail explicitly rejected the request. `uncertain` covers a timeout, connection failure or ambiguous Gmail response after attempting to send. `disabled`, `busy` and `invalid` represent skipped sends.
- Four sends can run in parallel with up to sixteen jobs in flight or waiting. In-flight calls for the same key share one result. Accepted and uncertain outcomes suppress repeats for one hour. The service tracks up to 1,000 keys and returns `busy` at capacity. The queue and deduplication state are process-local and reset on restart. A durable outbox and cross-instance deduplication require a separate TV2 rollout decision.
- Each Google request has a five-second timeout. An explicit Gmail `401` triggers a single token refresh and resend. No automatic retry follows ambiguous results. A caller can arrange a bounded retry for a definite transient rejection after respecting Gmail quota backoff. Diagnostics contain only the template kind and result, with no recipient, token, provider body or message content.
- Best-effort notifications are scheduled after a business transaction commits. Their delivery result does not change the business response. Registration verification, password recovery and the security events below use the service. A future builder for another Project or Task event can extend the typed template registry without granting raw HTML or arbitrary links to callers.

### TV1-MAIL-02 account security notices

| Committed trigger | Email behavior |
| --- | --- |
| `POST /api/auth/login` or `POST /api/auth/google/complete` | One `new-sign-in` notice per created TaskFlow session. Refreshing the account or checking a session does not create a notice. |
| `PATCH /api/users/me/password` | One `password-changed` notice, which also says that old sessions were revoked. Password recovery continues to use its separate completion notice. |
| `POST /api/auth/logout` or `DELETE /api/auth/sessions/:id` | One `sessions-revoked` notice when the operation actually revokes a live owned session. Repeated requests, foreign IDs and expired sessions do not send a notice. |
| `DELETE /api/auth/sessions` | One `sessions-revoked` notice for the successful batch. The individual sessions do not each produce an email. |

Use only the account's stored verified email. Legacy accounts with no verification date remain eligible for their usual sign-in and session actions without a notice. The existing security templates carry no session identifiers, tokens, passwords or device details. Sign-in notices describe a newly established session rather than asserting a new device. Session expiry and administrative account locking are outside these email triggers.

Event IDs derive from the committed session and the specific operation. The Email Service uses the existing deduplication policy. Repeated and concurrent session writes resolve under the user-row lock. Password changes and resets use their dedicated templates for implicit revocations, so recipients receive one email for that operation. Gmail acceptance, timeout or failure does not affect the result of the committed operation. No public API or schema changes are needed.

### Gmail sender configuration

1. Select the email sender's team-owned project in Google Cloud Console. Open **APIs & Services** → **Library**, find **Gmail API** and select **Enable**. Use a dedicated Gmail or Google Workspace mailbox that the TaskFlow team controls.
2. In **Google Auth Platform**, complete **Branding** with the app name and support and contact information. In **Audience**, choose **Internal** only if the Workspace organization supports it for this app. For **External** in **Testing**, add the sender itself under **Test users**. People receiving TaskFlow emails do not grant OAuth access. Under **Data Access** add only `https://www.googleapis.com/auth/gmail.send`. Refresh tokens from an external app in Testing expire after seven days for this scope.
3. Under **Clients**, choose **Create client** and select **Web application**. Create a mail-specific OAuth client and add exactly `https://developers.google.com/oauthplayground` as an **Authorized redirect URI**. Keep this client separate from the [Google Sign-In client](#google-cloud-configuration).
4. In Google's OAuth 2.0 Playground settings, enable **Use your own OAuth credentials** and enter the mail OAuth client ID and secret. Set **Access type** to **Offline** and **Force prompt** to **Consent Screen**. In Step 1 enter the full `gmail.send` scope URL above, select **Authorize APIs**, and grant access while signed in as the TaskFlow sender. In Step 2 select **Exchange authorization code for tokens** and save the refresh token securely.
5. Use the placeholders in `server/.env.example` to set `EMAIL_TRANSPORT=gmail`, `GMAIL_FROM_EMAIL`, `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET` and `GMAIL_REFRESH_TOKEN` in the backend's private configuration. `GMAIL_FROM_EMAIL` is the same mailbox used in Step 4. `CLIENT_URL` is the exact frontend origin, such as `http://localhost:5173` in development or the HTTPS origin in production. Restart a running backend after changing its configuration. Blank mode defaults to `disabled`.
6. From the repository root, run `npm.cmd --prefix server run mail:smoke` when ready to send one real email to the configured sender itself. The command can run independently of the application database. `Gmail smoke check: accepted` confirms provider acceptance. In Gmail, search for **Kiểm tra email TaskFlow**, including Spam, and verify the recipient and sender and that the Vietnamese text is readable. An accepted result alone does not establish inbox delivery.
7. On a migrated disposable or staging database, register with a separate Gmail test inbox and use the verification link there. Sign in, request a password reset and confirm the reset from the received link. Check for **Đã đặt lại mật khẩu TaskFlow** and confirm that an old session can no longer access the workspace. Sign in on two devices, revoke one session and then change the password from Account. Check the corresponding sign-in, revocation and password-change emails in the same verified inbox. Record only pass or fail and the event type. Keep authorization codes, tokens and full email links out of logs and review evidence.

If the smoke command reports missing configuration, check the backend variable names and mail mode. If Gmail rejects a send during setup, check the enabled Gmail API, the sender's consent, the selected OAuth client and whether its refresh token expired. An expired or revoked token must be obtained again with the dedicated sender.

[Gmail API sending guide](https://developers.google.com/workspace/gmail/api/guides/sending) · [Gmail API scopes](https://developers.google.com/workspace/gmail/api/auth/scopes) · [Google OAuth 2.0 Playground](https://developers.google.com/oauthplayground/) · [Google refresh token lifetime](https://developers.google.com/identity/protocols/oauth2#expiration)

## TV1-VERIFY-01 email verification

- New password registration starts with an email address. Both public request endpoints return the same `202` body `{ success: true, message: "Verification request accepted" }` for eligible, existing, locked and throttled addresses. A resend for an unknown address gives the same response and creates no request. Normal valid input has a 200 ms response floor and the API does not await Gmail. Malformed input and peer-level throttling still return their validation or transport status.
- Register, resend and confirm respectively permit 10, 5 and 15 requests per peer per 15 minutes. Register and resend share a persisted address budget of three links per rolling hour and a one-minute cooldown, serialized across application instances by normalized email. The peer counters remain process-local. Confirm requires a 43-character base64url token and the name and password chosen by the mailbox owner. The Zod schema requires a 2–100 character name, at least eight password characters and at most 72 UTF-8 bytes.
- The server generates 32 random bytes and stores only the purpose-separated SHA-256 digest of the token with the address, expiry and consumption/revocation timestamps. Links expire after 30 minutes. Sending a replacement leaves earlier unexpired links valid until one succeeds. Confirmation atomically creates one verified `USER`, consumes the accepted token and revokes other links for the address. Responses expose `verification-invalid`, `verification-used` or `verification-expired` without account data. GET never consumes a link.
- Before confirmation there is no account, password or session to use. After `204`, the user signs in through the existing password endpoint and receives the standard AuthSession only if active. Verified Google registration skips this flow. Legacy password and Google accounts keep their existing access and no date is backfilled. The caller-only `GET/PATCH /api/users/me` response includes nullable `emailVerifiedAt`. The write validator rejects it, and other user projections stay unchanged.
- Deploy migration `20261208000300_email_verification` and configure the dedicated Gmail sender before exposing the new registration flow. With disabled or failing Gmail the same safe response is returned, no account is created and a later eligible resend can recover. The API does not guarantee inbox delivery. Arrange expired action-token retention with deployment owners before ongoing production use.

[Email verification security guidance](https://cheatsheetseries.owasp.org/cheatsheets/Email_Validation_and_Verification_Cheat_Sheet.html)

## TV1-RECOVERY-01 password recovery

- The forgot-password endpoint accepts only a normalized email address. It returns `202` with `{ success: true, message: "Password recovery request accepted" }` for active, unknown, locked, unverified, Google-only and address-throttled requests. Valid requests have a 200 ms response floor. Delivery is scheduled after commit and is independent of the response. Login remains available for legacy users whose verification date is null. Recovery requires a verified email, an existing password hash and an active account.
- First requests and resends use the same endpoint. There are 10 request attempts and 15 confirmation attempts per peer IP per 15 minutes, with separate process-local counters and `Retry-After` on `429`. The normalized-address budget is three links per rolling hour and a one-minute cooldown. The database user-row lock serializes eligible issuance across processes. A resend leaves earlier valid links usable until a reset succeeds.
- Links expire after 15 minutes. Use a 43-character base64url token generated from 32 random bytes. Persist its purpose-separated SHA-256 digest in `AuthActionToken` with `purpose=PASSWORD_RESET` and the target user ID. The token email must still match the verified account. Verification-purpose tokens cannot authorize resets, and a GET does not consume a token.
- Reset requires an explicit POST with the token and an 8-character minimum, 72 UTF-8 byte maximum password. Under the user-row lock, recheck purpose, account eligibility and link state. Update the credential, revoke every AuthSession and every other active recovery link, and mark this token consumed in one transaction. A successful response is an empty `204`. Sign-in remains a separate action. Errors identify only the presented link state with `reset-invalid`, `reset-used` or `reset-expired`.
- Schedule the reset-completion email to the verified address after the transaction commits. Its content contains no recovery link. Gmail outages do not expose eligibility or undo a successful reset. This feature reuses the Email Verification schema and requires no additional migration.

[OWASP forgot password guidance](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html)

## Planned RBAC and Authentication contract review

The [roadmap](TASKS.md#rbac-and-authentication-roadmap-for-team-review) proposes changes for individual review. The implemented contracts above describe the current routes.

- TV2 owns Project role assignment and Project response fields. TV3 owns task permissions and task-facing DTOs. Grant and mutation requests must reject client-supplied actor roles, out-of-scope targets and protected fields.
- Verification and recovery use generic acceptance and purpose-bound tokens. Their responses exclude token storage fields and password hashes.

## TV1-SESSION-01 schema and revocation

TV2 approved `AuthSession` and its additive migration `20261208000100_auth_sessions`. `User.authSessions` relates to the session rows below. The database stores session metadata without JWTs or refresh tokens.

```prisma
model AuthSession {
  id        String    @id @default(uuid()) @db.Uuid
  userId    Int
  user      User      @relation(fields: [userId], references: [id], onDelete: Cascade)
  createdAt DateTime  @default(now()) @db.Timestamptz(3)
  expiresAt DateTime  @db.Timestamptz(3)
  revokedAt DateTime? @db.Timestamptz(3)

  @@index([userId, expiresAt])
  @@index([expiresAt])
  @@map("auth_sessions")
}
```

Apply the migration before deploying the new backend. Legacy JWTs without `sid` receive `401` and users sign in again. Already-issued session JWTs cease to authenticate when expired, revoked or associated with a locked user. No session rows are created for historical JWTs.

| Trigger | Behavior |
| --- | --- |
| `POST /api/auth/logout` | Set `revokedAt` for the current caller-owned `sid` before returning `204`. |
| `PATCH /api/users/me/password` and `POST /api/auth/reset-password` | Revoke all sessions and active recovery links in the same transaction as the password-hash update. A reset consumes the presented token instead of revoking it. |
| Lock `USER` through `PATCH /api/admin/users/:id/status` | Commit the status change and revoke all sessions and active recovery links together. Unlocking allows a new login and does not restore revoked sessions or links. |
| `GET /api/auth/sessions` | Return `{ success: true, data: [...] }` with caller-owned active session entries `id`, `createdAt`, `expiresAt` and `current`. Sort newest first with ID as the tie breaker. |
| `DELETE /api/auth/sessions/:id` | Revoke only a caller-owned session. Return `204` for an already revoked owned session while the caller is authenticated through another session. Return `404` for unknown or foreign session IDs. The client clears its state when revoking its current `sid`. |
| `DELETE /api/auth/sessions` | Revoke all the caller's sessions, including the current one, before returning `204`. The client clears its session and redirects to Login. |

Session creation, all-session revocation, password updates and account locking synchronize on the user row. Password login rechecks the verified hash and active status before issuing the session. Revocation takes effect on the next authorization check. Google sign-in uses the same `issueAuthSession` service after validating the Google identity and mapping it to an active local user. The API accepts TaskFlow's own Bearer token on protected routes.

## Security and unresolved details
- Never expose passwordHash, passwords or signing secrets. Registration must not grant ADMIN from client input. Derive identity from the verified token, not request body IDs. System roles must be checked server-side against current database data.
- Proposed validation: fullName 2-100 characters, valid normalized email, password at least 8 characters and at most 72 UTF-8 bytes. Confirm with approved functional specification.
- 401 means unauthenticated; 403 means authenticated but forbidden. Locking the test account also caused `GET /api/auth/me` to return 401 for its previously valid JWT. Resource permissions remain with TV2/TV3.
- Confirm retention of expired and revoked session records as part of operations. Review any future refresh-token or profile-email policy separately.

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
