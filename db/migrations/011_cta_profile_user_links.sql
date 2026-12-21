-- Link the step-1 profile tables to the unified user so one registration call fills both.
ALTER TABLE cta_candidates
  ADD COLUMN user_id BIGINT UNSIGNED NULL AFTER id,
  ADD UNIQUE KEY uq_cta_candidates_user (user_id),
  ADD CONSTRAINT fk_cta_candidates_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL;

ALTER TABLE cta_consulting_firms
  ADD COLUMN user_id BIGINT UNSIGNED NULL AFTER id,
  ADD COLUMN organization_id BIGINT UNSIGNED NULL AFTER user_id,
  ADD UNIQUE KEY uq_cta_firms_user (user_id),
  ADD CONSTRAINT fk_cta_firms_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_cta_firms_org FOREIGN KEY (organization_id) REFERENCES organizations (id) ON DELETE SET NULL;

ALTER TABLE cta_client_leads
  ADD COLUMN user_id BIGINT UNSIGNED NULL AFTER id,
  ADD COLUMN organization_id BIGINT UNSIGNED NULL AFTER user_id,
  ADD UNIQUE KEY uq_cta_leads_user (user_id),
  ADD CONSTRAINT fk_cta_leads_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_cta_leads_org FOREIGN KEY (organization_id) REFERENCES organizations (id) ON DELETE SET NULL;
