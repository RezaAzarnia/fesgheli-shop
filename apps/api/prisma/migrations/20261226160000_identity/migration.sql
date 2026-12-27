-- Phase 2: customers, staff, roles, sessions, and a fuller audit trail.
-- Rules that protect identity are constraints here, not only checks in the API.

CREATE TABLE customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  phone text NOT NULL UNIQUE CHECK (phone ~ '^\+989[0-9]{9}$'),
  first_name text CHECK (length(first_name) BETWEEN 1 AND 60),
  last_name text CHECK (length(last_name) BETWEEN 1 AND 60),
  status text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','BLOCKED','ANONYMIZED')),
  marketing_consent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE customer_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES customers ON DELETE CASCADE,
  token_hash bytea NOT NULL UNIQUE CHECK (length(token_hash) = 32),
  ip inet,
  user_agent text CHECK (length(user_agent) <= 300),
  created_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  revoked_reason text CHECK (revoked_reason IN ('LOGOUT','LOGOUT_ALL','EXPIRED','ROTATED','LIMIT','REUSE','BLOCKED','PHONE_CHANGED')),
  CHECK (expires_at > created_at),
  CHECK ((revoked_at IS NULL) = (revoked_reason IS NULL))
);
CREATE INDEX customer_sessions_active ON customer_sessions (customer_id) WHERE revoked_at IS NULL;
CREATE INDEX customer_sessions_expires_at_idx ON customer_sessions (expires_at);

-- Permission codes live in the code (src/access/permissions.ts); a code the API does not know gives no right.
CREATE TABLE roles (
  code text PRIMARY KEY CHECK (code ~ '^[a-z][a-z_]{1,30}$'),
  name text NOT NULL UNIQUE
);
CREATE TABLE role_permissions (
  role_code text NOT NULL REFERENCES roles ON DELETE CASCADE ON UPDATE CASCADE,
  permission_code text NOT NULL CHECK (permission_code ~ '^[a-z]+\.[a-z_]+$'),
  PRIMARY KEY (role_code, permission_code),
  CHECK (role_code <> 'owner')  -- the owner has every permission by definition; a list could only become wrong
);

CREATE TABLE staff_users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL CHECK (email = lower(email) AND length(email) BETWEEN 5 AND 254),
  full_name text NOT NULL CHECK (length(full_name) BETWEEN 2 AND 100),
  role_code text NOT NULL REFERENCES roles ON DELETE RESTRICT ON UPDATE CASCADE,
  status text NOT NULL DEFAULT 'INVITED' CHECK (status IN ('INVITED','ACTIVE','SUSPENDED')),
  password_hash text CHECK (password_hash LIKE '$argon2id$%'),
  password_changed_at timestamptz,
  totp_secret_enc bytea,
  totp_last_step bigint NOT NULL DEFAULT 0,
  mfa_enrolled_at timestamptz,
  recovery_code_hashes bytea[] NOT NULL DEFAULT '{}',
  setup_token_hash bytea UNIQUE CHECK (length(setup_token_hash) = 32),
  setup_expires_at timestamptz,
  version integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT active_needs_password_and_mfa CHECK (status <> 'ACTIVE' OR (password_hash IS NOT NULL AND totp_secret_enc IS NOT NULL AND mfa_enrolled_at IS NOT NULL)),
  CONSTRAINT setup_token_only_when_invited CHECK (setup_token_hash IS NULL OR (status = 'INVITED' AND setup_expires_at IS NOT NULL))
);
CREATE UNIQUE INDEX staff_users_email_key ON staff_users (email);
CREATE INDEX staff_users_role_code_idx ON staff_users (role_code);

CREATE TABLE staff_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id uuid NOT NULL REFERENCES staff_users ON DELETE CASCADE,
  token_hash bytea NOT NULL UNIQUE CHECK (length(token_hash) = 32),
  mfa_verified_at timestamptz NOT NULL,  -- no staff session exists before the second factor
  ip inet,
  user_agent text CHECK (length(user_agent) <= 300),
  created_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  revoked_reason text CHECK (revoked_reason IN ('LOGOUT','LOGOUT_ALL','EXPIRED','ROTATED','LIMIT','REUSE','SUSPENDED','ROLE_CHANGED','PASSWORD_CHANGED','ACCESS_RESET','ADMIN')),
  CHECK (expires_at > created_at),
  CHECK ((revoked_at IS NULL) = (revoked_reason IS NULL))
);
CREATE INDEX staff_sessions_active ON staff_sessions (staff_id) WHERE revoked_at IS NULL;
CREATE INDEX staff_sessions_expires_at_idx ON staff_sessions (expires_at);

-- An ended session stays ended, whatever the code does.
CREATE FUNCTION session_end_is_final() RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  IF OLD.revoked_at IS NOT NULL AND NEW.revoked_at IS DISTINCT FROM OLD.revoked_at THEN
    RAISE EXCEPTION 'an ended session cannot be changed' USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.token_hash <> OLD.token_hash OR NEW.expires_at > OLD.expires_at THEN
    RAISE EXCEPTION 'a session cannot get a new token or a later end' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER customer_session_final BEFORE UPDATE ON customer_sessions FOR EACH ROW EXECUTE FUNCTION session_end_is_final();
CREATE TRIGGER staff_session_final BEFORE UPDATE ON staff_sessions FOR EACH ROW EXECUTE FUNCTION session_end_is_final();

ALTER TABLE store_settings ADD COLUMN updated_by uuid REFERENCES staff_users ON DELETE RESTRICT;
ALTER TABLE audit_logs
  ADD COLUMN actor_role text,
  ADD COLUMN result text NOT NULL DEFAULT 'SUCCESS' CHECK (result IN ('SUCCESS','DENIED','FAILED')),
  ADD COLUMN reason text,
  ADD COLUMN user_agent text,
  ADD CONSTRAINT audit_logs_staff_id_fkey FOREIGN KEY (staff_id) REFERENCES staff_users ON DELETE RESTRICT;
CREATE INDEX audit_logs_staff_id_id_idx ON audit_logs (staff_id, id DESC);
ALTER TABLE security_events ADD COLUMN request_id text;
CREATE INDEX security_events_subject_type_subject_id_id_idx ON security_events (subject_type, subject_id, id DESC);

INSERT INTO roles (code, name) VALUES
  ('owner','مالک'), ('manager','مدیر فروشگاه'), ('catalog','مسئول کالا'), ('warehouse','انبار و ارسال'),
  ('support','پشتیبانی'), ('finance','مالی'), ('content','محتوا و بازاریابی'), ('auditor','ناظر فقط‌خواندنی');

REVOKE ALL ON FUNCTION session_end_is_final() FROM PUBLIC;
GRANT SELECT, INSERT, UPDATE ON customers, staff_users TO fesgheli_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON customer_sessions, staff_sessions TO fesgheli_runtime;
GRANT SELECT ON roles TO fesgheli_runtime;
GRANT SELECT, INSERT, DELETE ON role_permissions TO fesgheli_runtime;

-- Starting rights of each role (src/access/permissions.ts, DEFAULT_ROLES). The owner may change them later.
INSERT INTO role_permissions (role_code, permission_code) VALUES
  ('manager','dashboard.read'), ('manager','catalog.read'), ('manager','catalog.write'), ('manager','catalog.publish'), ('manager','catalog.import'), ('manager','prices.write'), ('manager','inventory.read'), ('manager','inventory.adjust'), ('manager','purchases.manage'), ('manager','orders.read'), ('manager','orders.create'), ('manager','orders.fulfil'), ('manager','orders.cancel'), ('manager','orders.export'), ('manager','customers.read'), ('manager','customers.pii'), ('manager','customers.manage'), ('manager','returns.manage'), ('manager','payments.read'), ('manager','refunds.request'), ('manager','reports.read'), ('manager','reports.export'), ('manager','coupons.manage'), ('manager','content.write'), ('manager','content.publish'), ('manager','reviews.moderate'), ('manager','messages.manage'), ('manager','audit.read'),
  ('catalog','dashboard.read'), ('catalog','catalog.read'), ('catalog','catalog.write'), ('catalog','catalog.publish'), ('catalog','catalog.import'), ('catalog','prices.write'), ('catalog','inventory.read'),
  ('warehouse','dashboard.read'), ('warehouse','catalog.read'), ('warehouse','inventory.read'), ('warehouse','inventory.adjust'), ('warehouse','purchases.manage'), ('warehouse','orders.read'), ('warehouse','orders.create'), ('warehouse','orders.fulfil'), ('warehouse','customers.pii'),
  ('support','dashboard.read'), ('support','catalog.read'), ('support','inventory.read'), ('support','orders.read'), ('support','orders.create'), ('support','orders.cancel'), ('support','customers.read'), ('support','customers.pii'), ('support','returns.manage'), ('support','payments.read'), ('support','refunds.request'), ('support','reviews.moderate'),
  ('finance','dashboard.read'), ('finance','catalog.read'), ('finance','costs.read'), ('finance','orders.read'), ('finance','payments.read'), ('finance','refunds.request'), ('finance','refunds.approve'), ('finance','expenses.manage'), ('finance','purchases.manage'), ('finance','reports.read'), ('finance','reports.export'), ('finance','orders.export'),
  ('content','dashboard.read'), ('content','catalog.read'), ('content','content.write'), ('content','content.publish'), ('content','reviews.moderate'), ('content','coupons.manage'), ('content','messages.manage'),
  ('auditor','dashboard.read'), ('auditor','catalog.read'), ('auditor','inventory.read'), ('auditor','orders.read'), ('auditor','customers.read'), ('auditor','payments.read'), ('auditor','reports.read'), ('auditor','audit.read');
