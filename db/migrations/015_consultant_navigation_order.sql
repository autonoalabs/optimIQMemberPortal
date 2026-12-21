UPDATE pages
SET show_in_nav = 0
WHERE code = 'consultant_dashboard'
  AND route = '/consultant';
