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
