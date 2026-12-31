-- Phase 5 daily business: coupons, in-store sales, returns, refunds, exchanges and order SMS.
-- Decisions: ADR 0018, docs/modules/business.md.

CREATE TABLE coupons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE CHECK (code ~ '^[A-Z0-9_-]{3,32}$'),
  kind text NOT NULL CHECK (kind IN ('PERCENT','FIXED')),
  percent integer CHECK (percent BETWEEN 1 AND 90),
  amount_irr bigint CHECK (amount_irr BETWEEN 10 AND 999999999990 AND amount_irr % 10 = 0),
  min_goods_irr bigint NOT NULL DEFAULT 0 CHECK (min_goods_irr >= 0 AND min_goods_irr % 10 = 0),
  max_discount_irr bigint CHECK (max_discount_irr >= 10 AND max_discount_irr % 10 = 0),
  max_uses integer CHECK (max_uses BETWEEN 1 AND 1000000),
  max_uses_per_customer integer CHECK (max_uses_per_customer BETWEEN 1 AND 1000),
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  note text CHECK (length(note) BETWEEN 1 AND 300),
  version integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT coupon_kind_value CHECK ((kind = 'PERCENT' AND percent IS NOT NULL AND amount_irr IS NULL) OR (kind = 'FIXED' AND amount_irr IS NOT NULL AND percent IS NULL AND max_discount_irr IS NULL)),
  CONSTRAINT coupon_dates CHECK (ends_at > starts_at)
);
CREATE INDEX coupons_active_idx ON coupons (is_active, ends_at DESC);

ALTER TABLE carts ADD COLUMN coupon_id uuid REFERENCES coupons ON DELETE RESTRICT ON UPDATE NO ACTION;

-- Channels: ONLINE (customer + shipping + gateway), IN_STORE (counter sale, one step), EXCHANGE (replacement order linked to a return).
ALTER TABLE orders
  ALTER COLUMN customer_id DROP NOT NULL,
  ALTER COLUMN ship_to DROP NOT NULL,
  ALTER COLUMN shipping_method_id DROP NOT NULL,
  ALTER COLUMN shipping_name DROP NOT NULL,
  ALTER COLUMN terms_accepted_at DROP NOT NULL,
  ADD COLUMN channel text NOT NULL DEFAULT 'ONLINE' CHECK (channel IN ('ONLINE','IN_STORE','EXCHANGE')),
  ADD COLUMN order_discount_irr bigint NOT NULL DEFAULT 0 CHECK (order_discount_irr >= 0 AND order_discount_irr % 10 = 0),
  ADD COLUMN coupon_id uuid REFERENCES coupons ON DELETE RESTRICT ON UPDATE NO ACTION,
  ADD COLUMN in_store_method text CHECK (in_store_method IN ('CASH','CARD_TERMINAL')),
  ADD COLUMN recorded_by uuid REFERENCES staff_users ON DELETE RESTRICT ON UPDATE NO ACTION,
  ADD COLUMN exchange_for_order_id uuid REFERENCES orders ON DELETE RESTRICT ON UPDATE NO ACTION,
  ADD COLUMN refunded_irr bigint NOT NULL DEFAULT 0 CHECK (refunded_irr >= 0 AND refunded_irr % 10 = 0);

ALTER TABLE orders DROP CONSTRAINT totals_add_up;
ALTER TABLE orders ADD CONSTRAINT totals_add_up CHECK (total_irr = items_gross_irr - product_discount_irr - order_discount_irr + shipping_irr);
ALTER TABLE orders ADD CONSTRAINT refunded_within_due CHECK (refunded_irr <= refund_due_irr);
ALTER TABLE orders ADD CONSTRAINT channel_shape CHECK (
  (channel = 'ONLINE' AND customer_id IS NOT NULL AND ship_to IS NOT NULL AND shipping_method_id IS NOT NULL AND shipping_name IS NOT NULL AND terms_accepted_at IS NOT NULL AND in_store_method IS NULL AND exchange_for_order_id IS NULL)
  OR (channel IN ('IN_STORE','EXCHANGE') AND recorded_by IS NOT NULL AND (channel = 'IN_STORE' OR exchange_for_order_id IS NOT NULL))
);
CREATE UNIQUE INDEX one_staff_order_per_request ON orders (recorded_by, idempotency_key) WHERE channel IN ('IN_STORE','EXCHANGE');
CREATE INDEX orders_coupon_id_idx ON orders (coupon_id) WHERE coupon_id IS NOT NULL;
CREATE INDEX orders_channel_placed_at_idx ON orders (channel, placed_at DESC);

ALTER TABLE order_items
  DROP CONSTRAINT order_items_qty_check,
  ADD CONSTRAINT order_items_qty_check CHECK (qty BETWEEN 1 AND 100),
  ADD COLUMN order_discount_share_irr bigint NOT NULL DEFAULT 0 CHECK (order_discount_share_irr >= 0),
  ADD COLUMN returned_qty integer NOT NULL DEFAULT 0;
ALTER TABLE order_items ADD CONSTRAINT returned_within_qty CHECK (returned_qty BETWEEN 0 AND qty);

-- Update order_rules(): freeze new columns, allow controlled void of IN_STORE/EXCHANGE sales, keep online rules strict.
CREATE OR REPLACE FUNCTION order_rules() RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog, public, pg_temp AS $$ BEGIN
  IF (NEW.number, NEW.channel, NEW.customer_id, NEW.idempotency_key, NEW.request_hash, NEW.items_gross_irr, NEW.product_discount_irr, NEW.order_discount_irr, NEW.coupon_id, NEW.shipping_irr, NEW.total_irr, NEW.ship_to, NEW.shipping_method_id, NEW.shipping_name, NEW.in_store_method, NEW.recorded_by, NEW.exchange_for_order_id, NEW.placed_at, NEW.expires_at, NEW.terms_accepted_at)
    IS DISTINCT FROM (OLD.number, OLD.channel, OLD.customer_id, OLD.idempotency_key, OLD.request_hash, OLD.items_gross_irr, OLD.product_discount_irr, OLD.order_discount_irr, OLD.coupon_id, OLD.shipping_irr, OLD.total_irr, OLD.ship_to, OLD.shipping_method_id, OLD.shipping_name, OLD.in_store_method, OLD.recorded_by, OLD.exchange_for_order_id, OLD.placed_at, OLD.expires_at, OLD.terms_accepted_at)
    THEN RAISE EXCEPTION 'what was ordered never changes' USING ERRCODE = 'check_violation', CONSTRAINT = 'order_is_frozen'; END IF;
  IF NEW.received_irr < OLD.received_irr OR NEW.refund_due_irr < OLD.refund_due_irr OR NEW.refunded_irr < OLD.refunded_irr OR (OLD.paid_at IS NOT NULL AND NEW.paid_at IS DISTINCT FROM OLD.paid_at)
    THEN RAISE EXCEPTION 'money that came in is not forgotten' USING ERRCODE = 'check_violation', CONSTRAINT = 'order_is_frozen'; END IF;
  IF NEW.status <> OLD.status THEN
    IF NOT (CASE OLD.status
      WHEN 'PENDING_PAYMENT' THEN NEW.status IN ('PAID','EXPIRED','CANCELLED','PAYMENT_REVIEW')
      WHEN 'EXPIRED' THEN NEW.status = 'PAYMENT_REVIEW'
      WHEN 'CANCELLED' THEN NEW.status = 'PAYMENT_REVIEW' AND OLD.paid_at IS NULL AND OLD.channel = 'ONLINE'
      WHEN 'PAYMENT_REVIEW' THEN NEW.status IN ('PAID','CANCELLED')
      WHEN 'PAID' THEN NEW.status IN ('PROCESSING','CANCELLED')
      WHEN 'PROCESSING' THEN NEW.status IN ('SHIPPED','CANCELLED')
      WHEN 'SHIPPED' THEN NEW.status = 'DELIVERED'
      WHEN 'DELIVERED' THEN NEW.status = 'CANCELLED' AND OLD.channel IN ('IN_STORE','EXCHANGE')
      ELSE false END)
      THEN RAISE EXCEPTION 'an order cannot go from % to %', OLD.status, NEW.status USING ERRCODE = 'check_violation', CONSTRAINT = 'order_steps'; END IF;
    IF NEW.status = 'PAID' AND OLD.channel = 'ONLINE' AND NOT EXISTS (SELECT 1 FROM public.payment_attempts WHERE order_id = NEW.id AND status = 'SUCCEEDED')
      THEN RAISE EXCEPTION 'no confirmed payment' USING ERRCODE = 'check_violation', CONSTRAINT = 'paid_needs_a_payment'; END IF;
    IF NEW.status IN ('PAID','EXPIRED','CANCELLED') AND EXISTS (SELECT 1 FROM public.stock_reservations WHERE order_id = NEW.id AND status = 'HELD')
      THEN RAISE EXCEPTION 'goods are still held' USING ERRCODE = 'check_violation', CONSTRAINT = 'nothing_stays_held'; END IF;
  END IF;
  RETURN NEW;
END $$;

-- Allow ONLY returned_qty to move upwards on order_items; everything else stays frozen.
DROP TRIGGER order_items_frozen ON order_items;
CREATE FUNCTION order_item_rules() RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog, public, pg_temp AS $$ BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'order items stay' USING ERRCODE = 'check_violation'; END IF;
  IF (NEW.order_id, NEW.variant_id, NEW.position, NEW.product_id, NEW.color_id, NEW.sku, NEW.name, NEW.color_name, NEW.size_label, NEW.qty, NEW.unit_gross_irr, NEW.unit_price_irr, NEW.order_discount_share_irr, NEW.line_total_irr, NEW.unit_cost_irr)
    IS DISTINCT FROM (OLD.order_id, OLD.variant_id, OLD.position, OLD.product_id, OLD.color_id, OLD.sku, OLD.name, OLD.color_name, OLD.size_label, OLD.qty, OLD.unit_gross_irr, OLD.unit_price_irr, OLD.order_discount_share_irr, OLD.line_total_irr, OLD.unit_cost_irr)
    OR NEW.returned_qty < OLD.returned_qty
    THEN RAISE EXCEPTION 'order items are frozen except returned_qty' USING ERRCODE = 'check_violation', CONSTRAINT = 'order_item_is_frozen'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER order_items_rules BEFORE UPDATE OR DELETE ON order_items FOR EACH ROW EXECUTE FUNCTION order_item_rules();

-- Returns and refunds (ADR 0018, 8-10).
CREATE SEQUENCE return_number_seq START 1001;
CREATE TABLE returns (
  id uuid PRIMARY KEY,
  number text NOT NULL UNIQUE DEFAULT 'RET-' || nextval('return_number_seq'),
  order_id uuid NOT NULL REFERENCES orders ON DELETE RESTRICT ON UPDATE NO ACTION,
  request_hash bytea NOT NULL CHECK (octet_length(request_hash) = 32),
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','APPROVED','REJECTED')),
  reason text NOT NULL CHECK (length(reason) BETWEEN 3 AND 300),
  note text CHECK (length(note) BETWEEN 1 AND 300),
  refund_irr bigint NOT NULL CHECK (refund_irr >= 0 AND refund_irr % 10 = 0),
  exchange_order_id uuid REFERENCES orders ON DELETE RESTRICT ON UPDATE NO ACTION,
  requested_by uuid NOT NULL REFERENCES staff_users ON DELETE RESTRICT ON UPDATE NO ACTION,
  decided_by uuid REFERENCES staff_users ON DELETE RESTRICT ON UPDATE NO ACTION,
  decision_note text CHECK (length(decision_note) BETWEEN 1 AND 300),
  created_at timestamptz NOT NULL DEFAULT now(),
  decided_at timestamptz,
  CONSTRAINT return_decision CHECK ((status = 'PENDING') = (decided_at IS NULL) AND (status = 'PENDING') = (decided_by IS NULL))
);
CREATE INDEX returns_order_id_idx ON returns (order_id);
CREATE INDEX returns_status_created_at_idx ON returns (status, created_at DESC);

CREATE TABLE return_items (
  return_id uuid NOT NULL REFERENCES returns ON DELETE RESTRICT ON UPDATE NO ACTION,
  variant_id uuid NOT NULL REFERENCES product_variants ON DELETE RESTRICT ON UPDATE NO ACTION,
  qty integer NOT NULL CHECK (qty BETWEEN 1 AND 100),
  sellable boolean NOT NULL DEFAULT true,
  refund_irr bigint NOT NULL CHECK (refund_irr >= 0 AND refund_irr % 10 = 0),
  PRIMARY KEY (return_id, variant_id)
);

CREATE TABLE refunds (
  id uuid PRIMARY KEY,
  order_id uuid NOT NULL REFERENCES orders ON DELETE RESTRICT ON UPDATE NO ACTION,
  return_id uuid REFERENCES returns ON DELETE RESTRICT ON UPDATE NO ACTION,
  request_hash bytea NOT NULL CHECK (octet_length(request_hash) = 32),
  amount_irr bigint NOT NULL CHECK (amount_irr BETWEEN 10 AND 999999999990 AND amount_irr % 10 = 0),
  method text NOT NULL CHECK (method IN ('CARD_TO_CARD','CASH','GATEWAY','EXCHANGE')),
  reference text CHECK (length(reference) BETWEEN 1 AND 100),
  note text CHECK (length(note) BETWEEN 1 AND 300),
  requested_by uuid NOT NULL REFERENCES staff_users ON DELETE RESTRICT ON UPDATE NO ACTION,
  approved_by uuid NOT NULL REFERENCES staff_users ON DELETE RESTRICT ON UPDATE NO ACTION,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX refunds_order_id_idx ON refunds (order_id);
CREATE INDEX refunds_created_at_idx ON refunds (created_at DESC);

CREATE FUNCTION return_rules() RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog, public, pg_temp AS $$ BEGIN
  IF OLD.status <> 'PENDING' THEN RAISE EXCEPTION 'a decided return never changes' USING ERRCODE = 'check_violation', CONSTRAINT = 'return_decided_once'; END IF;
  IF NEW.status NOT IN ('APPROVED','REJECTED') THEN RAISE EXCEPTION 'invalid return status' USING ERRCODE = 'check_violation', CONSTRAINT = 'return_steps'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER returns_rules BEFORE UPDATE ON returns FOR EACH ROW EXECUTE FUNCTION return_rules();
CREATE TRIGGER returns_stay BEFORE DELETE ON returns FOR EACH ROW EXECUTE FUNCTION forbid_change();
CREATE TRIGGER return_items_frozen BEFORE UPDATE OR DELETE ON return_items FOR EACH ROW EXECUTE FUNCTION forbid_change();
CREATE TRIGGER refunds_frozen BEFORE UPDATE OR DELETE ON refunds FOR EACH ROW EXECUTE FUNCTION forbid_change();

-- Order SMS templates and deduplicated delivery log (ADR 0018, 12; privacy: no phone stored here).
CREATE TABLE order_sms_templates (
  event text PRIMARY KEY CHECK (event IN ('ORDER_PAID','ORDER_SHIPPED','ORDER_CANCELLED','RETURN_APPROVED')),
  body text NOT NULL CHECK (length(body) BETWEEN 5 AND 300),
  is_active boolean NOT NULL DEFAULT false,
  version integer NOT NULL DEFAULT 1,
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO order_sms_templates (event, body, is_active) VALUES
  ('ORDER_PAID', 'سفارش {number} در فروشگاه فسقلی تأیید شد. از خرید شما سپاسگزاریم.', false),
  ('ORDER_SHIPPED', 'سفارش {number} ارسال شد. کد رهگیری: {tracking}', false),
  ('ORDER_CANCELLED', 'سفارش {number} لغو شد. در صورت نیاز با پشتیبانی تماس بگیرید.', false),
  ('RETURN_APPROVED', 'درخواست مرجوعی سفارش {number} تأیید شد.', false);

CREATE TABLE order_sms_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES orders ON DELETE RESTRICT ON UPDATE NO ACTION,
  event text NOT NULL REFERENCES order_sms_templates(event) ON DELETE RESTRICT ON UPDATE NO ACTION,
  status text NOT NULL DEFAULT 'QUEUED' CHECK (status IN ('QUEUED','SENT','FAILED','SKIPPED')),
  body text NOT NULL,
  provider text,
  provider_id text,
  error text CHECK (length(error) BETWEEN 1 AND 300),
  created_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz,
  UNIQUE (order_id, event)
);
CREATE INDEX order_sms_log_created_at_idx ON order_sms_log (created_at DESC);

REVOKE ALL ON FUNCTION order_item_rules(), return_rules() FROM PUBLIC;
GRANT SELECT ON coupons, returns, return_items, refunds, order_sms_templates, order_sms_log TO fesgheli_runtime;
GRANT INSERT, UPDATE (code, kind, percent, amount_irr, min_goods_irr, max_discount_irr, max_uses, max_uses_per_customer, starts_at, ends_at, is_active, note, version) ON coupons TO fesgheli_runtime;
GRANT UPDATE (coupon_id) ON carts TO fesgheli_runtime;
GRANT INSERT (channel, order_discount_irr, coupon_id, in_store_method, recorded_by, exchange_for_order_id, refunded_irr) ON orders TO fesgheli_runtime;
GRANT UPDATE (refunded_irr) ON orders TO fesgheli_runtime;
GRANT INSERT (order_discount_share_irr, returned_qty) ON order_items TO fesgheli_runtime;
GRANT UPDATE (returned_qty) ON order_items TO fesgheli_runtime;
GRANT USAGE ON SEQUENCE return_number_seq TO fesgheli_runtime;
GRANT INSERT (id, request_hash, order_id, status, reason, note, refund_irr, exchange_order_id, requested_by, decided_by, decision_note, decided_at), UPDATE (status, decided_by, decision_note, decided_at, exchange_order_id) ON returns TO fesgheli_runtime;
GRANT INSERT ON return_items TO fesgheli_runtime;
GRANT INSERT ON refunds TO fesgheli_runtime;
GRANT UPDATE (body, is_active, version, updated_at) ON order_sms_templates TO fesgheli_runtime;
GRANT INSERT (order_id, event, status, body, provider, provider_id, error, sent_at), UPDATE (status, provider, provider_id, error, sent_at) ON order_sms_log TO fesgheli_runtime;
