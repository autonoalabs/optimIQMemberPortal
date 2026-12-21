# OptimIQ Consultus (Step 2 – CTQ scoring portal)

Next.js 15 (App Router) + Node + MySQL. Separate from the step-1 CTA application.

## Setup
1. `npm install`
2. Create `.env.local` with: `DB_HOST DB_PORT DB_NAME DB_USER DB_PASSWORD JWT_SECRET SEED_ADMIN_EMAIL SEED_ADMIN_PASSWORD SEED_DEMO`
3. `npm run db:migrate` then `npm run db:seed`
4. `npm run dev` (or `npm run build && npm start`)
5. `npm test` runs the scoring-engine tests; `scripts/smoke.mjs` / `scripts/e2e.mjs` run against a started server
   (`node --env-file=.env.local scripts/e2e.mjs`).

Seeded logins (password = `SEED_ADMIN_PASSWORD`, **change it**): admin@optimiq.local, master.admin@optimiq.local,
consultant@demo.local, firm@demo.local, client@demo.local.

## Database
- Local DB `optimiq_consultus`. The shared step-1 server's DB user cannot create databases: create a new DB in hPanel
  and point `.env` at it. **Never modify `u177010155_optimiq_sitedb`.**
- One `users` table for all types (`user_type`: consultant | staff | firm | client).
- Merge readiness: `external_identities`, `source_system` / `source_ref` columns let step-1 users/CTA selections be
  imported (`user_selected_roles.origin = 'cta'`) or both apps share one DB later.

## Architecture
- **Scoring**: pure engine (`src/lib/ctq`). Role score = Σ rating × weight%; composite = A 0.25, B1 0.15, B2 0.10,
  C 0.20, D 0.15, E 0.15; tier by `min_score`. All configurable by super admin; every config save is automatically snapshotted as an
  immutable versioned snapshot; each submission pins the version it started on, so changes only affect new submissions.
- **RBAC**: pages, roles and read/write permissions live in the DB (`pages`, `role_page_permissions`); nav labels come
  from the DB. Full-access roles bypass checks.
  Staff accounts use either **OptimIQ Staff Internal** or **OptimIQ Staff External** access roles. Migration 016
  keeps existing staff assignments as Internal and copies the existing page permissions to External; administrators
  can then configure the roles independently in Pages & Permissions.
- **Admin lists**: Users and CTQ Submissions support database-backed search, filters, counts and 10-row pagination.
- **Composite inputs**: Submission details provide separate save actions for competency inputs (B1/B2) and
  work-quality/impact inputs (C/D/E). Each save rescores the submission using its pinned configuration.
- **Security**: auth guard middleware, short-lived JWT + rotating refresh tokens with reuse detection, login
  lockout/rate limit, CSRF origin check, CSP with nonce, security headers, parameterised SQL, zod validation.
- **Structure**: one folder per page (page, client component, CSS module together).

## Placeholders / assumptions
- Firm CTQ and client questionnaire content is not defined in the wireframes (stepper shows "not configured").
- Terms text is placeholder; staff/client page URLs assumed; role-fit "Moderate" threshold (0.85 of best) is assumed.


---

## Environment Configuration & DevOps Matrix

> Everything above is preserved as-is. This section documents environment variables, incremental migrations, first-login password reset, and deployment checks.

`.env.local` is gitignored (**never commit `.env.local`**) and applies **only locally**. On **Dev/Staging** and **Production**, configure these variables in your hosting environment settings (e.g., Azure App Service → Environment variables) and restart/redeploy after changes.

| Variable | Local | Development / Staging | Production |
|---|---|---|---|
| `APP_ENV` | `local` | `development` | `production` |
| `APP_BASE_URL` | `http://localhost:3001` | `https://<dev-portal-domain>` | `https://<prod-portal-domain>` |
| `CTA_ALLOWED_ORIGINS` | `http://localhost:3000` | `https://<dev-web-domain>` | `https://optimiqconsultus.com` |
| `CTA_API_KEYS` | Local random key | Strong random dev key | Strong random prod key |
| `DB_HOST` / `PORT` / `NAME` / `USER` / `PASSWORD` | `127.0.0.1:3306` / `optimiq_consultus` | Shared dev DB | Shared prod DB (**never `u177010155_optimiq_sitedb`**) |
| `DB_SSL` | `0` | `1` if host requires TLS | `1` if host requires TLS |
| `JWT_SECRET` | 32+ char local secret | Unique 32+ char dev secret | Unique 32+ char prod secret |
| `SMTP_HOST` / `PORT` / `USER` / `PASSWORD` / `FROM` / `SECURE` | `465` + `true` (SSL) or `587` + `false` (STARTTLS) | Same 6-key contract | Same 6-key contract |
| `SEED_DEMO` | `1` (optional) | `0` (or `1` for QA only) | **`0`** |

**Environment guardrails:**
- Password-reset email subjects are prefixed with `[LOCAL]` / `[DEV]` when `APP_ENV` is `local` or `development` (no prefix in production).
- `src/lib/auth/password-reset.js` rejects non-HTTPS `APP_BASE_URL` in production and rejects `localhost` when `APP_ENV=production`.
- `src/lib/auth/tokens.js` sets `HttpOnly`, `SameSite=Lax`, and `Secure` cookies when `NODE_ENV=production`.
- `SMTP_FROM` domain must match the authenticated SMTP mailbox domain.

## Incremental Database Migrations (Single Source of Truth)

This repo owns all database schema definitions and migrations in `db/migrations/` (tracked in `schema_migrations` by `scripts/migrate.mjs`).

1. **Never edit already-applied migrations** and **never replace the full database**.
2. Always add a **new numbered file** (`018_<description>.sql`, `019_<description>.sql`, …) using incremental DDL only (`CREATE TABLE IF NOT EXISTS`, `ALTER TABLE ... ADD COLUMN ...`, targeted `MODIFY` / index updates).
3. Run `npm run db:migrate` in every environment so only unapplied migrations run.

### Migrations Added for Cross-App Sync & Fresh DBs
- `005b_ctq_forms_base.sql` — Idempotent `INSERT IGNORE` for base `ctq_forms` rows so `006`/`007` succeed on blank DBs (no-op on existing DBs).
- `010b_cta_base_tables.sql` — Idempotent `CREATE TABLE IF NOT EXISTS` for `cta_candidates`, `cta_consulting_firms`, and `cta_client_leads` (snake_case) so `011` succeeds on blank DBs (no-op on existing DBs).
- `017_public_website_intake_tables.sql` — Idempotent `CREATE TABLE IF NOT EXISTS` for `client_inquiries`, `consultant_applications`, `firm_partnerships`, and `contact_messages`.

### Database Scripts
| Script | Purpose |
|---|---|
| `npm run db:check` | Checks DB connectivity and table count |
| `npm run db:create` | Creates the database if permitted by DB user |
| `npm run db:migrate` | Applies pending incremental `.sql` files from `db/migrations/` |
| `npm run db:seed` | Seeds roles, pages, CTQ master data, tiers, terms, config v1, and optional admin/demo users |
| `npm run db:setup` | Runs `db:migrate` followed by `db:seed` |

## First-Login Password Reset & Integration APIs

- Users created from the public website are stored with `users.must_change_password = 1` and a bcrypt cost-12 hash of a temporary password emailed via SMTP.
- On first login (`POST /api/auth/login`), users are redirected to **`/change-password`**; `src/middleware.js` and `src/lib/api.js` block all other pages/APIs until changed (new password min 12 chars).
- After changing the password, `must_change_password` flips to `0`, active refresh tokens are revoked, and the user signs in again to reach `/<userType>/terms` → CTQ stepper.
- Server-to-server registration APIs: see [`docs/API.md`](docs/API.md) (`POST /api/public/register`, `POST /api/public/interest` with `X-API-Key` / `CTA_API_KEYS`) and [`USER_CREATION_SPEC.md`](USER_CREATION_SPEC.md).

## Deployment Checklist & Git Workflow
1. Set all environment variables above on the target host (`SEED_DEMO=0` in production, HTTPS `APP_BASE_URL`, unique `JWT_SECRET`, valid `SMTP_*`).
2. Run `npm run db:migrate` (and `npm run db:seed` on initial setup only).
3. Run `npm test && npm run build`, then start with `npm run start`.
4. Smoke-check `/login`, password-reset email links use the target HTTPS domain, and a newly registered user is routed through `/change-password` → `/<userType>/terms`.
5. **Branching:** Work on `feature/*` or `bugfix/*` branches → PR into `develop` (integration/staging) → owner merges `develop` into `main` (production). Never force-push permanent branches.
