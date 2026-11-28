INSERT INTO review_records (id, title, status) VALUES
  ('REV-103', 'Workshop signup', 'ready'),
  ('REV-101', 'Account form', 'needs-review'),
  ('REV-102', 'Resource table', 'ready')
ON CONFLICT(id) DO NOTHING;
