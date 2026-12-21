# OptimIQ Consultus (Step 2 – Members / CTQ Scoring Portal)

Next.js 15 (App Router) + Node.js 20 + MySQL 8.0+. Shares the `optimiq_consultus` database with the public website and is the **single source of truth for database schema and incremental migrations**.

---

## 1. Local Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env.local` (**never commit `.env.local`**) and configure local MySQL, `JWT_SECRET`, `APP_BASE_URL=http://localhost:3001`, `CTA_ALLOWED_ORIGINS=http://localhost:3000`, `SMTP_*`, and seed vars.
3. Run incremental migrations and seed lookup/RBAC data:
   ```bash
   npm run db:migrate
   npm run db:seed
   ```
4. Start locally on port `3001` (or port `3000` if running standalone):
   ```bash
   npm run dev -- -p 3001
   ```
5. Run automated tests:
   ```bash
   npm test          # Scoring engine, RBAC, and pagination unit tests
   ```
   Optional end-to-end scripts against a running server:
   `node --env-file=.env.local scripts/e2e.mjs` / `scripts/smoke.mjs`.

Seeded logins (when `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` are set — **change passwords immediately**):
`admin@...`, `master.admin@...`, and (only when `SEED_DEMO=1`) `consultant@demo.local`, `firm@demo.local`, `client@demo.local`.

---

## 2. Environment Configuration & DevOps Matrix

`.env.local` is gitignored and applies **only locally**. On **Dev/Staging** and **Production**, configure these variables in your hosting environment settings (e.g., Azure App Service → Environment variables) and restart/redeploy after changes.

| Variable | Local | Development / Staging | Production |
|---|---|---|---|
| `APP_ENV` | `local` | `development` | `production` |
| `APP_BASE_URL` | `http://localhost:3001` | `https://<dev-portal-domain>` | `https://<prod-portal-domain>` |
| `CTA_ALLOWED_ORIGINS` | `http://localhost:3000` | `https://<dev-web-domain>` | `https://optimiqconsultus.com` |
| `CTA_API_KEYS` | Local random key | Strong random dev key | Strong random prod key |
| `DB_HOST` / `PORT` / `NAME` / `USER` / `PASSWORD` | `127.0.0.1:3306` / `optimiq_consultus` | Shared dev DB | Shared prod DB (**never `u177010155_optimiq_sitedb`**) |
| `DB_SSL` | `0` | `1` if host requires TLS | `1` if host requires TLS |
| `JWT_SECRET` | 32+ char local secret | Unique 32+ char dev secret | Unique 32+ char prod secret |
| `SMTP_HOST` / `PORT` / `USER` / `PASSWORD` / `FROM` / `SECURE` | Shared 6-key contract (`465` + `true`, or `587` + `false`) | Same 6-key contract | Same 6-key contract |
| `SEED_DEMO` | `1` (optional) | `0` (or `1` for QA only) | **`0`** |

**Environment guardrails built into code:**
- Password-reset email subjects are prefixed with `[LOCAL]` / `[DEV]` when `APP_ENV` is `local` or `development` (no prefix in production).
- `src/lib/auth/password-reset.js` rejects non-HTTPS `APP_BASE_URL` in production and rejects `localhost` when `APP_ENV=production`.
- `src/lib/auth/tokens.js` sets `HttpOnly`, `SameSite=Lax`, and `Secure` cookies when `NODE_ENV=production`.
- `SMTP_FROM` domain must match the authenticated SMTP mailbox domain.

---

## 3. Database & Incremental Migrations (Single Source of Truth)

- Database: **`optimiq_consultus`** (`utf8mb4` / `utf8mb4_unicode_ci`).
- Hosting safety rule: The shared step-1 server's DB user cannot create databases — create a dedicated DB in hPanel and point env vars at it. **Never modify `u177010155_optimiq_sitedb`.**
- Migrations live in `db/migrations/` and are tracked in `schema_migrations` by `scripts/migrate.mjs` (`npm run db:migrate`).

### Golden Rule for Schema Changes (Production-Friendly)
1. **Never edit already-applied migrations** (`001`–`017`) and **never replace the full database**.
2. Add a **new numbered file** (`018_<description>.sql`, `019_<description>.sql`, …) containing incremental DDL only (`CREATE TABLE IF NOT EXISTS`, `ALTER TABLE ... ADD COLUMN ...`, targeted `MODIFY` / index updates).
3. Run `npm run db:migrate` in every environment (local, dev/staging, production) so only unapplied migrations execute.

### Key Migrations
- `001_core.sql` – `005_terms_visibility.sql`: Identity, RBAC (`roles`, `pages`, `role_page_permissions`), tokens, login lockout, terms, CTQ schema.
- `005b_ctq_forms_base.sql`: Idempotent `INSERT IGNORE` for base `ctq_forms` rows so `006`/`007` succeed on blank DBs (no-op on existing DBs).
- `006_client_ctq_seed.sql`, `007_firm_ctq_seed.sql`: Client & Firm CTQ questionnaires.
- `010_cta_account_profiles.sql`: Step-1 CTA registration profile state.
- `010b_cta_base_tables.sql`: Idempotent `CREATE TABLE IF NOT EXISTS` for `cta_candidates`, `cta_consulting_firms`, and `cta_client_leads` (snake_case) so `011` succeeds on blank DBs (no-op on existing DBs).
- `011_cta_profile_user_links.sql`: Adds `user_id` and `organization_id` FKs to the three `cta_*` tables.
- `012_password_reset.sql`: Password reset requests & tokens.
- `014_member_profile_page.sql`, `015_consultant_navigation_order.sql`: Profile page & nav ordering.
- `016_staff_internal_external.sql`: Renames `staff` role to `staff_internal` and adds `staff_external`.
- `017_public_website_intake_tables.sql`: Idempotent `CREATE TABLE IF NOT EXISTS` for `client_inquiries`, `consultant_applications`, `firm_partnerships`, and `contact_messages`.

### Database Scripts
| Script | Purpose |
|---|---|
| `npm run db:check` | Checks DB connectivity and table count |
| `npm run db:create` | Creates the database if permitted by DB user |
| `npm run db:migrate` | Applies pending incremental `.sql` files from `db/migrations/` |
| `npm run db:seed` | Seeds roles, pages, CTQ master data, tiers, terms, config v1, and optional admin/demo users |
| `npm run db:setup` | Runs `db:migrate` followed by `db:seed` |

---

## 4. Auth, First-Login Password Reset & Integration APIs

- **First-login flow for website-registered users:**
  1. Accounts created by the public website are inserted with `users.must_change_password = 1` and a bcrypt cost-12 hash of a temporary password emailed to the user.
  2. On first login (`POST /api/auth/login`), users are redirected to **`/change-password`**; `src/middleware.js` and `src/lib/api.js` block all other pages/APIs until changed.
  3. After setting a new password (min 12 chars), `must_change_password` flips to `0`, active refresh tokens are revoked, and the user signs in fresh to reach `/<userType>/terms` → CTQ stepper.
- **Server-to-server registration APIs:** See [`docs/API.md`](docs/API.md) (`POST /api/public/register`, `POST /api/public/interest` with `X-API-Key` / `CTA_API_KEYS`) and [`USER_CREATION_SPEC.md`](USER_CREATION_SPEC.md).

---

## 5. Architecture

- **Scoring:** Pure engine (`src/lib/ctq`). Role score = Σ rating × weight%; composite = A 0.25, B1 0.15, B2 0.10, C 0.20, D 0.15, E 0.15; tier by `min_score`. Every config save creates an immutable versioned snapshot; each submission pins the version it started on.
- **RBAC:** Pages, roles, and read/write permissions live in the DB (`pages`, `role_page_permissions`); nav labels come from the DB. Full-access roles bypass checks. Staff use **OptimIQ Staff Internal** or **OptimIQ Staff External** (migration `016`).
- **Admin lists:** Users and CTQ Submissions support database-backed search, filters, counts, and 10-row pagination.
- **Composite inputs:** Submission details provide separate save actions for competency inputs (B1/B2) and work-quality/impact inputs (C/D/E). Each save rescores the submission using its pinned configuration.
- **Security:** Auth guard middleware, short-lived JWT + rotating refresh tokens with reuse detection, login lockout/rate limit, CSRF origin check, CSP with nonce, security headers, parameterised SQL, Zod validation.
- **Structure:** One folder per page (page, client component, CSS module together).

---

## 6. Deployment Checklist & Git Workflow

1. Confirm all environment variables above are set on the target host (`SEED_DEMO=0` in production, HTTPS `APP_BASE_URL`, unique `JWT_SECRET`, valid `SMTP_*`).
2. Run `npm run db:migrate` (and `npm run db:seed` on initial setup only).
3. Run `npm test && npm run build`, then deploy/start with `npm run start`.
4. Smoke-check `/login`, password-reset email link uses the target HTTPS domain, and a newly registered user is forced through `/change-password` → `/<userType>/terms`.
5. **Branching:** Work on `feature/*` or `bugfix/*` branches → PR into `develop` (integration/staging) → owner merges `develop` into `main` (production). Never force-push permanent branches.

---

## 7. Placeholders / Assumptions
- Firm CTQ and client questionnaire content beyond seeded items should be confirmed with stakeholders.
- Terms text is placeholder; staff/client page URLs assumed; role-fit "Moderate" threshold (0.85 of best) is assumed.
