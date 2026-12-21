-- Preserve the existing role ID, assignments and page permissions for internal staff.
UPDATE roles SET code = 'staff_internal', name = 'OptimIQ Staff Internal',
  description = 'Internal staff with page-level permissions' WHERE code = 'staff';

INSERT INTO roles (code, name, description, is_full_access, is_system)
SELECT 'staff_external', 'OptimIQ Staff External', 'External staff with page-level permissions', 0, 1
FROM roles WHERE code = 'staff_internal'
ON DUPLICATE KEY UPDATE name = VALUES(name);

INSERT IGNORE INTO role_page_permissions (role_id, page_id, can_read, can_write)
SELECT external_role.id, p.page_id, p.can_read, p.can_write
FROM role_page_permissions p
JOIN roles internal_role ON internal_role.id = p.role_id AND internal_role.code = 'staff_internal'
JOIN roles external_role ON external_role.code = 'staff_external';
