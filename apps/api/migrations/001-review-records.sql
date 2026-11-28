CREATE TABLE review_records (
  id TEXT PRIMARY KEY CHECK (id GLOB 'REV-[0-9][0-9][0-9]'),
  title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 80),
  status TEXT NOT NULL CHECK (status IN ('ready', 'needs-review'))
) STRICT;
