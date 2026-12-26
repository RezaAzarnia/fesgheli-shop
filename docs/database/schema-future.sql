-- Fesgheli schema, LATER RELEASES. Loads on top of schema-draft.sql without changing any existing row.
-- Release 1.1: suppliers, purchases, expenses. Release 2: in-store till, SMS campaigns, delivery slots, carrier tracking.

-- ───────────── release 1.1 ─────────────
CREATE TABLE suppliers (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL UNIQUE, contact_name text, phone text, address text, note text, is_active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE purchases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), supplier_id uuid NOT NULL REFERENCES suppliers, invoice_no text,
  status text NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','ORDERED','PARTIAL','RECEIVED','CANCELLED')),
  purchased_on date NOT NULL, extra_cost_irr bigint NOT NULL DEFAULT 0 CHECK (extra_cost_irr >= 0),  -- freight etc., spread over lines
  paid_irr bigint NOT NULL DEFAULT 0 CHECK (paid_irr >= 0), note text, created_by uuid NOT NULL REFERENCES staff_users, created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (supplier_id, invoice_no)
);
CREATE TABLE purchase_items (purchase_id uuid REFERENCES purchases ON DELETE RESTRICT, variant_id uuid REFERENCES product_variants ON DELETE RESTRICT, qty_ordered integer NOT NULL CHECK (qty_ordered > 0), qty_received integer NOT NULL DEFAULT 0, unit_cost_irr bigint NOT NULL CHECK (unit_cost_irr >= 0), PRIMARY KEY (purchase_id, variant_id), CONSTRAINT not_over_received CHECK (qty_received BETWEEN 0 AND qty_ordered));
ALTER TABLE inventory_movements ADD COLUMN purchase_id uuid REFERENCES purchases;
CREATE TABLE expenses (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), category text NOT NULL CHECK (category IN ('RENT','SALARY','PACKAGING','SHIPPING','ADVERTISING','FEES','UTILITIES','OTHER')), amount_irr bigint NOT NULL CHECK (amount_irr > 0), spent_on date NOT NULL, description text NOT NULL, receipt_key text, created_by uuid NOT NULL REFERENCES staff_users, created_at timestamptz NOT NULL DEFAULT now(), voided_at timestamptz);
CREATE INDEX ON expenses (spent_on) WHERE voided_at IS NULL;

-- ───────────── release 2 ─────────────
CREATE TABLE till_shifts (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), staff_id uuid NOT NULL REFERENCES staff_users, opened_at timestamptz NOT NULL DEFAULT now(), closed_at timestamptz, opening_cash_irr bigint NOT NULL DEFAULT 0, counted_cash_irr bigint, note text);
CREATE UNIQUE INDEX one_open_shift ON till_shifts (staff_id) WHERE closed_at IS NULL;
ALTER TABLE orders ADD COLUMN till_shift_id uuid REFERENCES till_shifts;
CREATE TABLE sms_campaigns (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL, template_code text NOT NULL REFERENCES notification_templates, audience jsonb NOT NULL, status text NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','SCHEDULED','SENDING','DONE','CANCELLED')), scheduled_at timestamptz, created_by uuid NOT NULL REFERENCES staff_users, approved_by uuid REFERENCES staff_users);
ALTER TABLE notifications ADD COLUMN campaign_id uuid REFERENCES sms_campaigns;
CREATE TABLE delivery_slots (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), method_id uuid NOT NULL REFERENCES shipping_methods, starts_at timestamptz NOT NULL, ends_at timestamptz NOT NULL, capacity integer NOT NULL CHECK (capacity >= 0), booked integer NOT NULL DEFAULT 0, CHECK (ends_at > starts_at), CHECK (booked BETWEEN 0 AND capacity), UNIQUE (method_id, starts_at));
ALTER TABLE orders ADD COLUMN delivery_slot_id uuid REFERENCES delivery_slots;
CREATE TABLE shipment_events (id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, shipment_id uuid NOT NULL REFERENCES shipments ON DELETE CASCADE, status text NOT NULL, description text, occurred_at timestamptz NOT NULL);
