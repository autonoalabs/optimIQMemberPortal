ALTER TABLE user_terms_acceptances
  ADD COLUMN document_version VARCHAR(32) NULL AFTER terms_document_id,
  ADD COLUMN user_agent VARCHAR(255) NULL AFTER ip;
