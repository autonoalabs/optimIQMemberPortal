INSERT INTO pages (code, route, display_name, section, nav_order, show_in_nav, is_public)
VALUES ('member_profile', '/profile', 'My Profile', 'account', 0, 0, 0)
ON DUPLICATE KEY UPDATE
  route = VALUES(route),
  display_name = VALUES(display_name),
  section = VALUES(section),
  nav_order = VALUES(nav_order),
  show_in_nav = VALUES(show_in_nav),
  is_public = VALUES(is_public),
  is_active = 1;

INSERT INTO role_page_permissions (role_id, page_id, can_read, can_write)
SELECT r.id, p.id, 1, 0
FROM roles r
JOIN pages p ON p.code = 'member_profile'
WHERE r.code IN ('consultant', 'firm', 'client', 'staff')
ON DUPLICATE KEY UPDATE can_read = 1, can_write = 0;
