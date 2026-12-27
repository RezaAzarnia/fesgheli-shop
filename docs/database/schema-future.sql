-- Fesgheli schema, LATER RELEASES. Loads on top of schema-draft.sql without changing any existing row.
-- Release 2: till shifts, SMS campaigns, delivery slots, carrier tracking, web push. Order may change.

-- ───────────── release 2 ─────────────
CREATE TABLE till_shifts (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), staff_id uuid NOT NULL REFERENCES staff_users, opened_at timestamptz NOT NULL DEFAULT now(), closed_at timestamptz, opening_cash_irr bigint NOT NULL DEFAULT 0, counted_cash_irr bigint, note text);
CREATE UNIQUE INDEX one_open_shift ON till_shifts (staff_id) WHERE closed_at IS NULL;
ALTER TABLE orders ADD COLUMN till_shift_id uuid REFERENCES till_shifts;
CREATE TABLE sms_campaigns (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL, template_code text NOT NULL REFERENCES notification_templates, audience jsonb NOT NULL, status text NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','SCHEDULED','SENDING','DONE','CANCELLED')), scheduled_at timestamptz, created_by uuid NOT NULL REFERENCES staff_users, approved_by uuid REFERENCES staff_users);
ALTER TABLE notifications ADD COLUMN campaign_id uuid REFERENCES sms_campaigns;
CREATE TABLE delivery_slots (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), method_id uuid NOT NULL REFERENCES shipping_methods, starts_at timestamptz NOT NULL, ends_at timestamptz NOT NULL, capacity integer NOT NULL CHECK (capacity >= 0), booked integer NOT NULL DEFAULT 0, CHECK (ends_at > starts_at), CHECK (booked BETWEEN 0 AND capacity), UNIQUE (method_id, starts_at));
ALTER TABLE orders ADD COLUMN delivery_slot_id uuid REFERENCES delivery_slots;
CREATE TABLE shipment_events (id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, shipment_id uuid NOT NULL REFERENCES shipments ON DELETE CASCADE, status text NOT NULL, description text, occurred_at timestamptz NOT NULL);
-- Web push. One row per browser; rules in docs/NOTIFICATION_ARCHITECTURE.md. Only the endpoint identifies a browser; a user agent is never proof of identity.
CREATE TABLE push_subscriptions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), installation_id uuid NOT NULL UNIQUE, customer_id uuid REFERENCES customers ON DELETE CASCADE, session_id uuid REFERENCES customer_sessions ON DELETE SET NULL, platform text NOT NULL CHECK (platform IN ('WEB','ANDROID','IOS')), endpoint text NOT NULL UNIQUE, p256dh text, auth_secret text, permission text NOT NULL CHECK (permission IN ('GRANTED','DENIED','DEFAULT')), preferences jsonb NOT NULL DEFAULT '{}', failures integer NOT NULL DEFAULT 0, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), last_seen_at timestamptz NOT NULL DEFAULT now(), disabled_at timestamptz, disabled_reason text, CHECK (platform <> 'WEB' OR num_nulls(p256dh, auth_secret) = 0));
CREATE INDEX ON push_subscriptions (customer_id) WHERE disabled_at IS NULL;
