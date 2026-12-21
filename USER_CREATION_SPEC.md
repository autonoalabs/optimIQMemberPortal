# User Creation Specification — OptimIQ Consultus

This document explains how to build the **add-user method** so that accounts created externally can be used by this application.

Source code: `src/app/api/public/register/route.js`  
Database migrations: `db/migrations/001_core.sql`, `003_users_shared.sql`, `010_cta_account_profiles.sql`  
API docs: `docs/API.md`

---

## 1. Method Overview

Create a single transactional method (e.g. `createUser(payload)`) that:

1. Validates the input (`email` valid/lowercased/trimmed; `password` 10–100 characters).
2. Checks `users` for an existing email; reject if duplicate.
3. Looks up `roles` where `code = userType` to get the `role.id`.
4. Hashes the password with **bcrypt, cost 12**.
5. Generates a UUID v4 for `public_id`.
6. Begins a database transaction and inserts rows in this exact order:
   - `organizations` (only for `firm` or `client`, not `consultant`)
   - `users`
   - `user_roles`
   - Profile table (`cta_candidates` / `cta_consulting_firms` / `cta_client_leads`)
   - `user_selected_roles` (only for `consultant`)
   - `cta_account_profiles`
7. Commits the transaction.
8. Returns `userId` and `profileId`.

All inserts must be inside **one transaction** so a failure rolls back everything.

---

## 2. Password Hash Generation

Do **not** store plaintext passwords.

| Item | Value |
|------|-------|
| Algorithm | bcrypt |
| Library | `bcryptjs` (Node.js) or equivalent bcrypt in your language |
| Salt rounds (cost) | **12** |
| Input | plaintext `password` string |
| Output | bcrypt hash string stored in `users.password_hash` |
| Verification at login | `bcrypt.compare(plaintextPassword, storedHash)` |

### Example (Node.js)

```js
import bcrypt from 'bcryptjs';

const hash = await bcrypt.hash(password, 12);
// Store `hash` in users.password_hash
```

### Example (verification at login)

```js
const ok = await bcrypt.compare(body.password, user.password_hash);
```

---

## 3. Database Tables and Columns

All tables use `utf8mb4` / `utf8mb4_unicode_ci`. Primary keys are `BIGINT UNSIGNED`.

### 3.1 `users` — core identity / login record

| Column | Type | Null? | Default / Notes |
|--------|------|-------|-----------------|
| `id` | BIGINT UNSIGNED | NO | PK, auto_increment |
| `public_id` | CHAR(36) | NO | UUID v4, unique |
| `email` | VARCHAR(255) | NO | Unique index |
| `password_hash` | VARCHAR(255) | NO | bcrypt hash (cost 12) |
| `full_name` | VARCHAR(255) | NO | |
| `phone` | VARCHAR(40) | YES | Combined country code + number |
| `country_of_origin` | VARCHAR(100) | YES | From `nationality` |
| `country_of_residence` | VARCHAR(100) | YES | |
| `user_type` | ENUM('consultant','staff','firm','client') | NO | |
| `organization_id` | BIGINT UNSIGNED | YES | FK → `organizations.id` |
| `source_system` | VARCHAR(50) | NO | Set to `'cta'` |
| `source_ref` | VARCHAR(100) | YES | |
| `status` | ENUM('active','disabled') | NO | `'active'` |
| `must_change_password` | TINYINT(1) | NO | `0` |
| `failed_login_count` | INT UNSIGNED | NO | `0` |
| `locked_until` | DATETIME | YES | |
| `last_login_at` | DATETIME | YES | |
| `created_by` | BIGINT UNSIGNED | YES | |
| `created_at` | TIMESTAMP | NO | `CURRENT_TIMESTAMP` |
| `updated_at` | TIMESTAMP | NO | `CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP` |

### 3.2 `organizations` — only for `firm` and `client`

| Column | Type | Null? | Notes |
|--------|------|-------|-------|
| `id` | BIGINT UNSIGNED | NO | PK, auto_increment |
| `name` | VARCHAR(255) | NO | `firmLegalName` or `organizationName` |
| `org_type` | ENUM('consulting_firm','client') | NO | |
| `country` | VARCHAR(100) | YES | |
| `status` | ENUM('active','suspended') | NO | `'active'` |
| `created_at` | TIMESTAMP | NO | |
| `updated_at` | TIMESTAMP | NO | |

### 3.3 `user_roles` — link user to role

| Column | Type | Null? | Notes |
|--------|------|-------|-------|
| `user_id` | BIGINT UNSIGNED | NO | PK, FK → `users.id` |
| `role_id` | BIGINT UNSIGNED | NO | PK, FK → `roles.id` |

### 3.4 Profile table (choose one by `userType`)

| `userType` | Table |
|------------|-------|
| `consultant` | `cta_candidates` |
| `firm` | `cta_consulting_firms` |
| `client` | `cta_client_leads` |

Common columns on all three profile tables:

| Column | Type | Null? | Notes |
|--------|------|-------|-------|
| `id` | BIGINT UNSIGNED | NO | PK, auto_increment |
| `user_id` | BIGINT UNSIGNED | NO | FK → `users.id` |
| `email` | VARCHAR(255) | YES | |
| `contact_type` | VARCHAR / ENUM | YES | `'Email'` |
| `contact_value` | VARCHAR | YES | The email |
| `organization_id` | BIGINT UNSIGNED | YES | Firm/client only |
| `created_at` | TIMESTAMP | NO | |

All other form fields are stored as columns in the chosen profile table. Arrays are **JSON-encoded** into TEXT/JSON columns. Booleans are stored as `1` or `0`. Empty strings become `NULL`.

### 3.5 `user_selected_roles` — only for `consultant`

| Column | Type | Null? | Notes |
|--------|------|-------|-------|
| `user_id` | BIGINT UNSIGNED | NO | PK, FK → `users.id` |
| `scoring_role_id` | BIGINT UNSIGNED | NO | PK, FK → `ctq_scoring_roles.id` |
| `origin` | ENUM('cta','role_fit') | NO | `'cta'` |
| `created_at` | TIMESTAMP | NO | |

One row per role selected on the consultant form.

### 3.6 `cta_account_profiles` — registration state

| Column | Type | Null? | Default / Notes |
|--------|------|-------|-----------------|
| `user_id` | BIGINT UNSIGNED | NO | PK, FK → `users.id` |
| `contact_type` | ENUM('Mobile','Email') | NO | `'Email'` |
| `contact_verified` | TINYINT(1) | NO | `1` |
| `registration_status` | ENUM('registering','submitted') | NO | `'submitted'` |
| `cta_roles` | JSON | YES | Roles array (consultant only), else NULL |
| `wizard_draft` | JSON | YES | `{ profileTable: <userType>, profileId: <id> }` |
| `created_at` | TIMESTAMP | NO | |
| `updated_at` | TIMESTAMP | NO | |

---

## 4. Field Mapping (Request → Database)

| Request Field | DB Table | DB Column | Type / Conversion |
|---------------|----------|-----------|-------------------|
| `email` | `users` | `email` | VARCHAR(255), lowercase, trimmed |
| `password` | `users` | `password_hash` | VARCHAR(255), bcrypt hash cost 12 |
| `userType` | `users` | `user_type` | ENUM |
| `userType` | `roles` | `code` | Lookup to get `role.id` |
| `public_id` (generated) | `users` | `public_id` | CHAR(36), UUID v4 |
| `profile.fullName` or `profile.contactName` | `users` | `full_name` | VARCHAR(255) |
| `profile.phoneCountryCode` + `profile.phoneNumber` | `users` | `phone` | VARCHAR(40), combined |
| `profile.nationality` | `users` | `country_of_origin` | VARCHAR(100) |
| `profile.countryOfResidence` | `users` | `country_of_residence` | VARCHAR(100) |
| `source_system` (fixed) | `users` | `source_system` | VARCHAR(50), `'cta'` |
| `must_change_password` (fixed) | `users` | `must_change_password` | TINYINT(1), `0` |
| `status` (fixed) | `users` | `status` | ENUM, `'active'` |
| Profile arrays (`roles`, `subDomainsOfExpertise`, etc.) | Profile table | Respective column | `JSON.stringify` |
| Profile booleans | Profile table | Respective column | `1` or `0` |
| Empty strings | Any table | Respective column | `NULL` |

---

## 5. Insert Order Within Transaction

1. `SELECT id FROM roles WHERE code = ?` → get `roleId`
2. `INSERT INTO organizations (name, org_type) VALUES (?,?)` → get `orgId` (skip if consultant)
3. `INSERT INTO users (...)` → get `userId`
4. `INSERT INTO user_roles (user_id, role_id) VALUES (userId, roleId)`
5. `INSERT INTO <profile_table> (...)` → get `profileId`
6. `INSERT INTO user_selected_roles (...)` (consultant only) — one row per selected role
7. `INSERT INTO cta_account_profiles (...)` — `registration_status='submitted'`, `contact_verified=1`

---

## 6. Example SQL (Illustrative)

```sql
-- 1. Role lookup
SELECT id FROM roles WHERE code = 'consultant';

-- 2. Organization (firm/client only)
INSERT INTO organizations (name, org_type) VALUES ('Acme Consulting LLC', 'consulting_firm');

-- 3. User
INSERT INTO users (
  public_id, email, password_hash, full_name, phone,
  country_of_origin, country_of_residence, user_type,
  organization_id, source_system, must_change_password
) VALUES (
  UUID(), 'jane@example.com', '$2a$12$<bcrypt hash>', 'Jane Doe', NULL,
  'British', 'United Arab Emirates', 'consultant',
  NULL, 'cta', 0
);

-- 4. User role
INSERT INTO user_roles (user_id, role_id) VALUES (LAST_INSERT_ID(), <roleId>);

-- 5. Profile (cta_candidates for consultant)
INSERT INTO cta_candidates (user_id, contact_type, contact_value, fullName, ...)
VALUES (LAST_INSERT_ID(), 'Email', 'jane@example.com', 'Jane Doe', ...);

-- 6. Selected roles (consultant only)
INSERT INTO user_selected_roles (user_id, scoring_role_id, origin)
VALUES (LAST_INSERT_ID(), <scoringRoleId>, 'cta');

-- 7. Account profile
INSERT INTO cta_account_profiles (
  user_id, contact_type, contact_verified, registration_status, cta_roles, wizard_draft
) VALUES (
  LAST_INSERT_ID(), 'Email', 1, 'submitted',
  '["Consultant","Project Manager"]',
  '{"profileTable":"consultant","profileId":<profileId>}'
);
```

---

## 7. Constraints to Enforce

- **Email must be unique** in `users`. Reject if a duplicate exists.
- **Password length:** 10 to 100 characters before hashing.
- **Dropdown values must match exactly**, including en-dashes (`–`) and em-dashes (`—`), for firm/client profile enums.
- **No OTP / no email verification step.** Accounts are created as verified (`contact_verified = 1`, `status = 'active'`).
- **Admin-managed fields** (stage, scores, internal notes) must not be set through this method.

---

## 8. Result

If this specification is followed, users created through this method will be able to sign in to this application using the same email and password, because login verifies credentials with:

```js
bcrypt.compare(password, users.password_hash)
```

No files in the repository were modified to produce this document.