ALTER TABLE ctq_categories ADD COLUMN description VARCHAR(500) NULL AFTER name;
UPDATE ctq_categories c JOIN ctq_forms f ON f.id=c.form_id AND f.code='firm_ctq' SET c.description = CASE c.code
 WHEN 'A' THEN 'Share your firm''s documented delivery record and the outcomes it achieved.'
 WHEN 'B' THEN 'Describe where your clients are based and the firm''s regional experience.'
 WHEN 'C' THEN 'Tell us about the consulting team size and annual firm revenue.'
 WHEN 'E' THEN 'Provide a current view of licensing, insurance, commercial terms and data protection.'
 WHEN 'F' THEN 'Help OptimIQ understand your references and how you work through the platform.'
 WHEN 'D' THEN 'Describe your practice breadth, sector focus, methods and delivery leadership.' END;
