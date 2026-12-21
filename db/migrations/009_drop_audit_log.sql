DELETE FROM role_page_permissions WHERE page_id IN (SELECT id FROM pages WHERE code = 'admin_audit');
DELETE FROM pages WHERE code = 'admin_audit';
DROP TABLE IF EXISTS audit_log;
