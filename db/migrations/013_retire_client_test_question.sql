UPDATE ctq_fields f
JOIN ctq_categories c ON c.id = f.category_id
JOIN ctq_forms form ON form.id = c.form_id
SET f.is_active = 0
WHERE form.code = 'client_ctq'
  AND LOWER(c.name) = 'test'
  AND LOWER(f.name) = 'how'
  AND f.is_active = 1
  AND (
    SELECT COUNT(*)
    FROM ctq_field_options o
    WHERE o.field_id = f.id AND o.is_active = 1
  ) = 4;
