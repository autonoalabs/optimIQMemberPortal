-- Client CTQ form (wireframe: Client Categorization Enrichment). Single optional, unscored step.
INSERT INTO ctq_categories (form_id, code, name, sort_order)
SELECT f.id, 'CL', 'Project context', 1 FROM ctq_forms f WHERE f.code = 'client_ctq'
  AND NOT EXISTS (SELECT 1 FROM ctq_categories c WHERE c.form_id = f.id AND c.code = 'CL');

INSERT INTO ctq_fields (category_id, code, name, priority_tier, sort_order)
SELECT c.id, v.code, v.name, 'good_to_have', v.so
FROM ctq_categories c JOIN ctq_forms f ON f.id = c.form_id AND f.code = 'client_ctq' AND c.code = 'CL'
JOIN (SELECT 'CL01' code, 'Estimated project budget range' name, 1001 so
      UNION ALL SELECT 'CL02', 'Preferred engagement start', 1002
      UNION ALL SELECT 'CL03', 'Your role in this decision', 1003) v
WHERE NOT EXISTS (SELECT 1 FROM ctq_fields x WHERE x.code = v.code);

INSERT INTO ctq_field_options (field_id, code, label, rating, sort_order)
SELECT fl.id, CONCAT(fl.code, '-', o.n), o.label, 0, o.n
FROM ctq_fields fl JOIN (
  SELECT 'CL01' fc, 1 n, 'Under $25,000' label UNION ALL SELECT 'CL01', 2, '$25,000 – $100,000'
  UNION ALL SELECT 'CL01', 3, '$100,000 – $300,000' UNION ALL SELECT 'CL01', 4, 'Above $300,000'
  UNION ALL SELECT 'CL01', 5, 'Not sure / prefer not to disclose'
  UNION ALL SELECT 'CL02', 1, 'Immediately' UNION ALL SELECT 'CL02', 2, 'Within 1 month'
  UNION ALL SELECT 'CL02', 3, '1–3 months' UNION ALL SELECT 'CL02', 4, 'Just exploring options'
  UNION ALL SELECT 'CL03', 1, 'Final decision-maker' UNION ALL SELECT 'CL03', 2, 'Key influencer / recommender'
  UNION ALL SELECT 'CL03', 3, 'Researching on behalf of someone else') o ON o.fc = fl.code
WHERE NOT EXISTS (SELECT 1 FROM ctq_field_options x WHERE x.code = CONCAT(fl.code, '-', o.n));
