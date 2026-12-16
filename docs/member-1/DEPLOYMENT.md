# TV1-DEPLOY-01 demo deployment

Deploy the approved commit from `feature/production-deployment` to a single Render Free Node web service. Express serves the built React application and API on the same HTTPS origin. `render.yaml` specifies the build, start and health commands. Select the region near the existing Supabase project. Keep automatic deployment disabled. Obtain separate review before merging.

## Provider configuration

Use the existing Supabase project `taskflow-demo` and private bucket `taskflow-attachments`. Set the names listed in `render.yaml` in the service's private environment. The backend requires a hosted project URL and an `sb_secret_` server key. Every download goes through the existing API authorization checks. Startup verifies the bucket identity and private flag before file maintenance or listening. For a MIME-restricted bucket, allow the application's existing PNG, JPEG, WebP and PDF formats and its 5 MiB file limit.

Keep release-runner credentials in the Git-ignored `server/.env.deployment`. Restrict access to the operator. The Render workspace API key stays on the operator's machine. Use the existing dedicated Gmail sender and separate Google Sign-In client. Set `CLIENT_URL` to the actual service origin and register that exact origin plus `/auth/google/callback` in the Sign-In client's authorized redirect URIs. Use a persistent production-only JWT signing secret. Configure the approved Gemini model via `GEMINI_MODEL` when overriding the backend default.

## Database release

1. From the project's Connect panel obtain a TLS session-pooler URL (port 5432) or reachable direct connection. Check the project reference against the Storage URL. Use a private `taskflow` schema for a fresh application database by adding `schema=taskflow` to the Prisma URL. Verify the schema is outside the exposed Data API schemas and the anonymous and authenticated API roles cannot access it. Use the same schema and target on Render.
2. Inspect schema names, existing TaskFlow relations, migration history and attachment metadata without reading application records. If TaskFlow already exists, identify its actual schema and storage and check for incomplete migrations, existing files, pending exports and deletion jobs. Resolve discrepancies with TV2/TV3 before applying or starting the API. Existing filesystem-backed files require verified copies in the chosen bucket before cutover. Preserve existing data and recovery checkpoints.
3. Run Prisma from the server directory with the verified URL in the release process environment. Run `npm run db:generate`, `npx --no-install prisma migrate status`, then `npm run db:migrate` for the approved migrations. A fresh database has no applied migrations. Check status again and verify the expected 12 completed migrations. Migrate once from the operator runner. Render should only build and start the app.
4. Deploy the reviewed feature SHA, confirm Render reports it live, then request `/api/health` and verify `database: connected`. For recovery, retain the previous compatible deploy and a matched database and object-storage checkpoint. Validate a restore in a separate target before switching hosts or connections.

## Public acceptance

- Open the public login page in a fresh browser and reload a deep link. Check that missing assets and unknown API paths return 404 and anonymous project access returns 401.
- Verify Google sign-in with the approved demo account. Use a demo inbox for verification/recovery, record provider acceptance and inbox receipt separately, and complete the email link flow on the production origin.
- Exercise an owner, a member and an outsider on synthetic data. Upload a permitted file, confirm authorized download and rejected outsider access. Record its SHA-256 and verify the same bytes after redeploying the same SHA. Preserve existing data and attachments.
- Request a Gemini suggestion with synthetic input. Check the result before applying any change. Record URL, release SHA and the outcome of each check, including anything awaiting consent or credentials.
