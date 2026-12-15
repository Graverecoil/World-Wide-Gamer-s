CREATE TABLE IF NOT EXISTS forum_state (
  id integer PRIMARY KEY,
  doc jsonb NOT NULL,
  recovery_marker text NOT NULL DEFAULT ''
);

INSERT INTO forum_state (id, doc, recovery_marker)
VALUES (1, '{}'::jsonb, '')
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS auth_guard (
  id integer PRIMARY KEY,
  doc jsonb NOT NULL
);

INSERT INTO auth_guard (id, doc)
VALUES (1, '{"login":[],"signup":{"count":0,"reset":0}}'::jsonb)
ON CONFLICT (id) DO NOTHING;
