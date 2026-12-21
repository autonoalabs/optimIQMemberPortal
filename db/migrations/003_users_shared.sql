-- All user types live in `users` (discriminated by user_type). Add shared CTA-sourced contact fields.
ALTER TABLE users
  ADD COLUMN phone VARCHAR(40) NULL AFTER full_name,
  ADD COLUMN country_of_origin VARCHAR(100) NULL AFTER phone,
  ADD COLUMN country_of_residence VARCHAR(100) NULL AFTER country_of_origin,
  ADD COLUMN source_system VARCHAR(50) NOT NULL DEFAULT 'ctq_portal' AFTER organization_id,
  ADD COLUMN source_ref VARCHAR(100) NULL AFTER source_system,
  ADD KEY ix_users_source (source_system, source_ref);

-- Roles a consultant selected in step-1 CTA / after role-fit (a user can hold several).
CREATE TABLE user_selected_roles (
  user_id BIGINT UNSIGNED NOT NULL,
  scoring_role_id BIGINT UNSIGNED NOT NULL,
  origin ENUM('cta','role_fit') NOT NULL DEFAULT 'cta',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, scoring_role_id),
  CONSTRAINT fk_usr_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_usr_role FOREIGN KEY (scoring_role_id) REFERENCES ctq_scoring_roles (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
