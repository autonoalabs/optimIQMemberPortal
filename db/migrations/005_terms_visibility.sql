ALTER TABLE terms_documents ADD COLUMN is_visible TINYINT(1) NOT NULL DEFAULT 1 AFTER is_current;
