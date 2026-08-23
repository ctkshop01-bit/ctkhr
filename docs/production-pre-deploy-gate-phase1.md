# CTHR Production Pre-Deploy Gate — Phase 1

This package is preparation only. It does not authorize a production connection, database change, migration, release, traffic change, or deployment.

## 1. Read-only Cloud SQL audit procedure

- Use `scripts/server/production-pre-deploy-read-only-audit.sql` only after explicit production-connection approval.
- Supply the connection outside Git and outside command history. Do not paste a password, full connection string, access token, or secret value into the repository or audit output.
- Use a dedicated principal with only `CONNECT` and `SELECT` permissions. It must not own the database or schema.
- Confirm the intended Google Cloud project, Cloud SQL instance, database name, and read-only principal with two-person review before connecting.
- Require TLS or the approved Cloud SQL connector. Do not expose the database publicly for this audit.
- The script starts `BEGIN TRANSACTION READ ONLY`, stops on the first error, and uses short timeouts.
- The first result must show `transaction_read_only = on`. Stop immediately if it does not.
- Save only redacted aggregate output. Manager/OWNER dry-run rows are sensitive operational data and must be stored in the approved restricted location, not Git.

## 2. Schema compatibility gate

- Compare the production `public` schema with `scripts/server/schema-cthr-v2.1.sql`.
- Every expected table and critical authentication/RBAC/audit column must report `PRESENT`.
- PostgreSQL major-version and timezone results must match the supported production design (PostgreSQL 16 and `Asia/Bangkok`) or receive explicit technical approval.
- Any missing table/column, incompatible type, unexpected constraint, or unknown migration state blocks release.
- Phase 1 does not execute schema creation or migration. A later migration requires an impact report, backup confirmation, rollback strategy, and explicit approval.

## 3. Role, user, employee, and session dry-run

- Record aggregate counts for users, employees, OWNER, ADMIN, EMPLOYEE, legacy manager, unknown roles, account status, and active sessions.
- Unknown roles block release until manually classified.
- A manager account is never promoted because its title contains “Manager”, “Supervisor”, “HR”, or “Accountant”. Every legacy manager remains `MANUAL_REVIEW`.
- The OWNER dry-run lists existing OWNER/ADMIN candidates without selecting or changing an account.
- At least one active OWNER is required before the final role transition. Creation/migration needs explicit OWNER approval and a separately reviewed write plan.
- Any later role/status/password change must revoke existing sessions as one reviewed operation. Phase 1 revokes nothing.

## 4. Data-integrity gate

- Require zero duplicate case-insensitive usernames.
- Require zero unsupported roles and statuses.
- Require zero orphaned session, user/employee, attendance, leave, overtime, payroll, task-assignee, and notification references.
- Confirm audit-log count equals distinct audit IDs and that the oldest timestamp demonstrates retained history.
- Compare aggregate business row counts with the approved pre-release baseline. Do not export salaries, bank details, tax records, social-security details, password hashes, session tokens, or private credentials.
- Do not run production seed, bootstrap, fixture import, database reset, or local JSON synchronization.

## 5. Required environment and Secret checklist

Record only whether each item exists and which version/reference is selected. Never record its value.

### Runtime identity and database

- `NODE_ENV` must be `production`.
- `DB_PROVIDER` must be `postgres`.
- `INSTANCE_CONNECTION_NAME` or `CLOUD_SQL_CONNECTION_NAME` must identify the approved instance. `SQL_HOST` is allowed only for an explicitly approved connection method.
- `SQL_DB_NAME` must identify the approved production database.
- `SQL_USER` must reference the least-privilege runtime user. A legacy `SQL_ADMIN_USER` name requires privilege review before release.
- `SQL_PASSWORD` must come from the approved Secret Manager reference. A legacy `SQL_ADMIN_PASSWORD` reference requires privilege review.
- `PORT` must remain compatible with the Cloud Run supplied port.
- `ALLOWED_ORIGINS` must contain only approved production origins.

### Release metadata and safety

- `APP_VERSION`, `BUILD_ID`, and `DEPLOYED_AT` must identify the immutable release.
- `ALLOW_DEV_SEED` must be absent or false.
- `APP_DB_FILE` must not select local JSON storage when `DB_PROVIDER=postgres`.
- `WRITE_FREEZE` must be explicitly reviewed for the release stage; changing it is a separate authorized operation.
- Confirm no JWT, password, token, API key, database URL, connection string, or Secret value is embedded in source, image layers, build logs, or Git history.

## 6. Cloud Run new-revision release checklist

This is a future execution plan, not authorization to deploy.

1. Confirm the exact approved commit/tag, clean worktree, test reports, TypeScript result, build result, dependency lockfile, and immutable image digest.
2. Capture the current serving revision, image digest, environment-variable names, Secret versions, traffic allocation, health state, and rollback owner without printing Secret values.
3. Confirm GitHub Actions, Cloud Build, Cloud Run continuous deployment, Google AI Studio synchronization, and other external triggers will not deploy merely because a branch/default branch changes.
4. Build from the approved candidate only. Scan the resulting image and verify it contains no `.local-*`, test database, log, cache, local runtime, `.env`, or plaintext credential.
5. With separate deployment approval, create a new revision with zero traffic first. Do not change domains, DNS, TLS, load balancers, or Secret values.
6. Run health, authentication, RBAC, IDOR, snapshot-isolation, approval, performance, audit-log, and database-connectivity smoke checks against the zero-traffic revision through the approved private path.
7. Move traffic only after explicit release approval and monitoring readiness. Record every traffic change.
8. Do not run seed/bootstrap. Do not execute a schema migration unless separately approved.

## 7. Rollback plan

- Before release, record the current healthy revision and immutable image digest as the rollback target.
- If authentication, authorization, data integrity, database connectivity, error rate, latency, or health checks regress, stop rollout and return traffic to the recorded healthy revision.
- Keep the failed revision at zero traffic for investigation; do not delete evidence or logs.
- A code rollback must not attempt a destructive database rollback. Production schema changes are permitted only when backward compatible or accompanied by an independently approved restore/migration plan.
- Validate OWNER, ADMIN, and EMPLOYEE login plus core read/write paths after traffic restoration.
- Preserve audit logs and incident timestamps. Notify the named release owner and data owner.
- Domain, DNS, Cloud SQL, and Secret rollback actions require their own explicit authorization.

## 8. Production business-data protection gate

- Confirm a recent restorable backup and documented restore test before any later migration or release.
- Capture aggregate counts and integrity results before and after release; never copy production business records into local/test storage.
- No password reset, role change, account creation, session revocation, payroll generation, payment, approval, attendance change, or audit-log mutation is part of Phase 1.
- The release operator and database reviewer must be different people for any future data-changing step.
- All production access must use named identities and approved audit logging; shared administrator credentials are prohibited.
- Stop on unexpected project/instance/database identity, write-capable audit credentials, missing OWNER, unknown roles, schema mismatch, integrity issues, or an unverified auto-deploy trigger.

## 9. Phase 2 entry blockers

- Explicit authorization to connect to the named production project, Cloud SQL instance, and database.
- Confirmed read-only principal and access path.
- Verified backup/restore readiness.
- Resolved schema, unknown-role, manager, OWNER, session, and integrity findings.
- Confirmed release owner, rollback owner, monitoring window, and external auto-deploy behavior.

Until every blocker is closed, production connection and deployment remain prohibited.
