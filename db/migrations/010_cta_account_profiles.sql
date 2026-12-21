-- Step-1 (CTA) account data that is not part of authentication.
-- Credentials and identity live in `users`; this table holds the CTA registration state for that user.
CREATE TABLE cta_account_profiles (
  user_id BIGINT UNSIGNED NOT NULL,
  contact_type ENUM('Mobile','Email') NOT NULL DEFAULT 'Email',
  contact_verified TINYINT(1) NOT NULL DEFAULT 0,
  registration_status ENUM('registering','submitted') NOT NULL DEFAULT 'registering',
  wizard_draft JSON NULL,
  completed_steps JSON NULL,
  cta_roles JSON NULL,
  notification_preferences JSON NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id),
  CONSTRAINT fk_ctaprof_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
