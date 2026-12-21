-- Ensure base ctq_forms rows exist on fresh databases before 006 and 007 seed client/firm CTQ questions.
-- Idempotent (INSERT IGNORE): existing databases seeded by scripts/seed.mjs are completely untouched.

INSERT IGNORE INTO `ctq_forms` (`code`, `audience`, `title`, `is_scored`, `is_required`) VALUES
  ('consultant_ctq', 'consultant', 'Consultant CTQ', 1, 1),
  ('firm_ctq', 'firm', 'Firm CTQ', 0, 1),
  ('client_ctq', 'client', 'Client CTQ', 0, 0);
