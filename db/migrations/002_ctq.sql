-- Terms, CTQ forms, master data, config versions, submissions, scores.

CREATE TABLE terms_documents (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  audience ENUM('consultant','firm','client') NOT NULL,
  code VARCHAR(50) NOT NULL,
  title VARCHAR(200) NOT NULL,
  summary VARCHAR(500) NULL,
  body MEDIUMTEXT NULL,
  version VARCHAR(20) NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  is_current TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_terms (audience, code, version)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE user_terms_acceptances (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  terms_document_id BIGINT UNSIGNED NOT NULL,
  accepted_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ip VARCHAR(64) NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_accept (user_id, terms_document_id),
  CONSTRAINT fk_uta_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_uta_doc FOREIGN KEY (terms_document_id) REFERENCES terms_documents (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- One CTQ form per audience. Only scored forms feed the scoring engine.
CREATE TABLE ctq_forms (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  code VARCHAR(50) NOT NULL,
  audience ENUM('consultant','firm','client') NOT NULL,
  title VARCHAR(200) NOT NULL,
  is_scored TINYINT(1) NOT NULL DEFAULT 0,
  is_required TINYINT(1) NOT NULL DEFAULT 1,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (id),
  UNIQUE KEY uq_form_code (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE ctq_categories (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  form_id BIGINT UNSIGNED NOT NULL,
  code VARCHAR(20) NOT NULL,
  name VARCHAR(200) NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  UNIQUE KEY uq_cat (form_id, code),
  CONSTRAINT fk_cat_form FOREIGN KEY (form_id) REFERENCES ctq_forms (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE ctq_fields (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  category_id BIGINT UNSIGNED NOT NULL,
  code VARCHAR(30) NOT NULL,
  name VARCHAR(255) NOT NULL,
  help_text VARCHAR(500) NULL,
  priority_tier ENUM('must_have','good_to_have','luxury') NOT NULL DEFAULT 'good_to_have',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  sort_order INT NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  UNIQUE KEY uq_field_code (code),
  KEY ix_field_cat (category_id),
  CONSTRAINT fk_field_cat FOREIGN KEY (category_id) REFERENCES ctq_categories (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE ctq_field_options (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  field_id BIGINT UNSIGNED NOT NULL,
  code VARCHAR(40) NOT NULL,
  label VARCHAR(255) NOT NULL,
  rating DECIMAL(5,4) NOT NULL DEFAULT 0,
  sort_order INT NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (id),
  UNIQUE KEY uq_opt_code (code),
  KEY ix_opt_field (field_id),
  CONSTRAINT fk_opt_field FOREIGN KEY (field_id) REFERENCES ctq_fields (id) ON DELETE CASCADE,
  CONSTRAINT ck_opt_rating CHECK (rating >= 0 AND rating <= 1)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE ctq_scoring_roles (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  code VARCHAR(40) NOT NULL,
  name VARCHAR(100) NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  UNIQUE KEY uq_srole_code (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE ctq_field_weights (
  field_id BIGINT UNSIGNED NOT NULL,
  scoring_role_id BIGINT UNSIGNED NOT NULL,
  weight_pct DECIMAL(10,6) NOT NULL DEFAULT 0,
  PRIMARY KEY (field_id, scoring_role_id),
  CONSTRAINT fk_w_field FOREIGN KEY (field_id) REFERENCES ctq_fields (id) ON DELETE CASCADE,
  CONSTRAINT fk_w_role FOREIGN KEY (scoring_role_id) REFERENCES ctq_scoring_roles (id) ON DELETE CASCADE,
  CONSTRAINT ck_w_range CHECK (weight_pct >= 0 AND weight_pct <= 100)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE cert_tiers (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  code VARCHAR(20) NOT NULL,
  sort_order INT NOT NULL,
  min_score DECIMAL(5,4) NOT NULL,
  short_code VARCHAR(40) NOT NULL,
  name VARCHAR(200) NOT NULL,
  badge VARCHAR(40) NULL,
  meaning VARCHAR(500) NULL,
  is_floor TINYINT(1) NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  UNIQUE KEY uq_tier_code (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE composite_components (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  code VARCHAR(10) NOT NULL,
  name VARCHAR(200) NOT NULL,
  weight DECIMAL(6,4) NOT NULL,
  source_note VARCHAR(500) NULL,
  sort_order INT NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  UNIQUE KEY uq_comp_code (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE rate_card (
  scoring_role_id BIGINT UNSIGNED NOT NULL,
  cert_tier_id BIGINT UNSIGNED NOT NULL,
  min_usd_day INT NOT NULL,
  max_usd_day INT NOT NULL,
  PRIMARY KEY (scoring_role_id, cert_tier_id),
  CONSTRAINT fk_rc_role FOREIGN KEY (scoring_role_id) REFERENCES ctq_scoring_roles (id) ON DELETE CASCADE,
  CONSTRAINT fk_rc_tier FOREIGN KEY (cert_tier_id) REFERENCES cert_tiers (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Immutable published snapshot of all scoring master data. Submissions pin to one version.
CREATE TABLE ctq_config_versions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  version_no INT NOT NULL,
  snapshot JSON NOT NULL,
  notes VARCHAR(500) NULL,
  published_by BIGINT UNSIGNED NULL,
  published_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  is_current TINYINT(1) NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  UNIQUE KEY uq_cfg_version (version_no),
  KEY ix_cfg_current (is_current),
  CONSTRAINT fk_cfg_user FOREIGN KEY (published_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE ctq_submissions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  form_id BIGINT UNSIGNED NOT NULL,
  config_version_id BIGINT UNSIGNED NOT NULL,
  declared_role_id BIGINT UNSIGNED NULL,
  status ENUM('draft','submitted') NOT NULL DEFAULT 'draft',
  current_step INT NOT NULL DEFAULT 1,
  started_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  submitted_at DATETIME NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY ix_sub_user (user_id, form_id),
  KEY ix_sub_status (status),
  CONSTRAINT fk_sub_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_sub_form FOREIGN KEY (form_id) REFERENCES ctq_forms (id),
  CONSTRAINT fk_sub_cfg FOREIGN KEY (config_version_id) REFERENCES ctq_config_versions (id),
  CONSTRAINT fk_sub_role FOREIGN KEY (declared_role_id) REFERENCES ctq_scoring_roles (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- rating is a snapshot of the value at answer time.
CREATE TABLE ctq_answers (
  submission_id BIGINT UNSIGNED NOT NULL,
  field_id BIGINT UNSIGNED NOT NULL,
  option_id BIGINT UNSIGNED NOT NULL,
  rating DECIMAL(5,4) NOT NULL,
  answered_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (submission_id, field_id),
  CONSTRAINT fk_ans_sub FOREIGN KEY (submission_id) REFERENCES ctq_submissions (id) ON DELETE CASCADE,
  CONSTRAINT fk_ans_field FOREIGN KEY (field_id) REFERENCES ctq_fields (id),
  CONSTRAINT fk_ans_opt FOREIGN KEY (option_id) REFERENCES ctq_field_options (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE ctq_submission_role_scores (
  submission_id BIGINT UNSIGNED NOT NULL,
  scoring_role_id BIGINT UNSIGNED NOT NULL,
  score DECIMAL(7,6) NOT NULL,
  fast_track_score DECIMAL(7,6) NOT NULL,
  PRIMARY KEY (submission_id, scoring_role_id),
  CONSTRAINT fk_rs_sub FOREIGN KEY (submission_id) REFERENCES ctq_submissions (id) ON DELETE CASCADE,
  CONSTRAINT fk_rs_role FOREIGN KEY (scoring_role_id) REFERENCES ctq_scoring_roles (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE ctq_scores (
  submission_id BIGINT UNSIGNED NOT NULL,
  best_role_id BIGINT UNSIGNED NOT NULL,
  ctq_score DECIMAL(7,6) NOT NULL,
  role_alignment ENUM('aligned','review') NULL,
  composite_score DECIMAL(7,6) NOT NULL,
  cert_tier_id BIGINT UNSIGNED NULL,
  computed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (submission_id),
  CONSTRAINT fk_sc_sub FOREIGN KEY (submission_id) REFERENCES ctq_submissions (id) ON DELETE CASCADE,
  CONSTRAINT fk_sc_role FOREIGN KEY (best_role_id) REFERENCES ctq_scoring_roles (id),
  CONSTRAINT fk_sc_tier FOREIGN KEY (cert_tier_id) REFERENCES cert_tiers (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Scores for components B1..E, entered by staff from other instruments (0-1).
CREATE TABLE ctq_component_inputs (
  submission_id BIGINT UNSIGNED NOT NULL,
  component_code VARCHAR(10) NOT NULL,
  score DECIMAL(5,4) NOT NULL,
  entered_by BIGINT UNSIGNED NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (submission_id, component_code),
  CONSTRAINT fk_ci_sub FOREIGN KEY (submission_id) REFERENCES ctq_submissions (id) ON DELETE CASCADE,
  CONSTRAINT ck_ci_score CHECK (score >= 0 AND score <= 1)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
