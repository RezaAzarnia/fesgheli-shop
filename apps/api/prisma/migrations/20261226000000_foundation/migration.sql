-- Phase 1: reference data, settings, outbox and the two append-only logs.
-- Runs as the migration role, which owns the schema. The API connects as a member of fesgheli_runtime,
-- which gets only the rights listed at the end. The role itself is created by the environment setup.

CREATE TABLE provinces (
  id integer PRIMARY KEY,
  name text NOT NULL UNIQUE CHECK (btrim(name) <> '')
);
CREATE TABLE cities (
  id integer PRIMARY KEY,
  province_id integer NOT NULL REFERENCES provinces ON DELETE RESTRICT ON UPDATE CASCADE,
  name text NOT NULL CHECK (btrim(name) <> ''),
  UNIQUE (province_id, name)
);

-- updated_by is added in Phase 2 with staff_users.
CREATE TABLE store_settings (
  key text PRIMARY KEY CHECK (key ~ '^[a-z][a-z0-9_.]{1,63}$'),
  value jsonb NOT NULL,
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE outbox_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  topic text NOT NULL,
  aggregate_id uuid NOT NULL,
  payload jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  dispatched_at timestamptz
);
CREATE INDEX outbox_pending ON outbox_events (id) WHERE dispatched_at IS NULL;

-- The foreign key from staff_id to staff_users is added in Phase 2.
CREATE TABLE audit_logs (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  staff_id uuid,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text NOT NULL,
  before jsonb,
  after jsonb,
  request_id text NOT NULL,
  ip inet,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_logs_entity_type_entity_id_id_idx ON audit_logs (entity_type, entity_id, id DESC);

CREATE TABLE security_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  kind text NOT NULL,
  severity text NOT NULL CHECK (severity IN ('INFO','WARNING','CRITICAL')),
  subject_type text,
  subject_id text,
  ip inet,
  details jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX security_events_kind_created_at_idx ON security_events (kind, created_at DESC);

CREATE FUNCTION forbid_change() RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  RAISE EXCEPTION '% is append-only', TG_TABLE_NAME USING ERRCODE = 'insufficient_privilege';
END $$;
CREATE TRIGGER audit_append_only BEFORE UPDATE OR DELETE ON audit_logs FOR EACH ROW EXECUTE FUNCTION forbid_change();
CREATE TRIGGER audit_no_truncate BEFORE TRUNCATE ON audit_logs FOR EACH STATEMENT EXECUTE FUNCTION forbid_change();
CREATE TRIGGER security_append_only BEFORE UPDATE OR DELETE ON security_events FOR EACH ROW EXECUTE FUNCTION forbid_change();
CREATE TRIGGER security_no_truncate BEFORE TRUNCATE ON security_events FOR EACH STATEMENT EXECUTE FUNCTION forbid_change();

-- Least privilege: every right the API has is written here. New tables get nothing until their migration says so.
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC;
REVOKE ALL ON FUNCTION forbid_change() FROM PUBLIC;
GRANT SELECT ON provinces, cities TO fesgheli_runtime;
GRANT SELECT, INSERT, UPDATE ON store_settings TO fesgheli_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON outbox_events TO fesgheli_runtime;
GRANT SELECT, INSERT ON audit_logs, security_events TO fesgheli_runtime;
GRANT USAGE ON SEQUENCE outbox_events_id_seq, audit_logs_id_seq, security_events_id_seq TO fesgheli_runtime;
