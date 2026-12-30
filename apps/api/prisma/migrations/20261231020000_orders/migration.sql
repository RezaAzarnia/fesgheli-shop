-- Orders, reservations and payments. Rules: docs/modules/orders.md, ADR 0017.
CREATE SEQUENCE order_number_seq START 100001;
CREATE TABLE orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), number text NOT NULL UNIQUE DEFAULT 'FES-' || nextval('order_number_seq'),
  customer_id uuid NOT NULL REFERENCES customers ON DELETE RESTRICT ON UPDATE NO ACTION,
  status text NOT NULL DEFAULT 'PENDING_PAYMENT' CHECK (status IN ('PENDING_PAYMENT','PAID','PROCESSING','SHIPPED','DELIVERED','CANCELLED','EXPIRED','PAYMENT_REVIEW')),
  idempotency_key uuid NOT NULL, request_hash bytea NOT NULL CHECK (octet_length(request_hash) = 32),
  items_gross_irr bigint NOT NULL CHECK (items_gross_irr > 0), product_discount_irr bigint NOT NULL CHECK (product_discount_irr >= 0), shipping_irr bigint NOT NULL CHECK (shipping_irr >= 0), total_irr bigint NOT NULL CHECK (total_irr > 0),
  ship_to jsonb NOT NULL, shipping_method_id uuid NOT NULL REFERENCES shipping_methods ON DELETE RESTRICT ON UPDATE NO ACTION, shipping_name text NOT NULL,
  terms_accepted_at timestamptz NOT NULL, placed_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL,
  received_irr bigint NOT NULL DEFAULT 0 CHECK (received_irr >= 0), refund_due_irr bigint NOT NULL DEFAULT 0,
  paid_at timestamptz, shipped_at timestamptz, delivered_at timestamptz, tracking_code text CHECK (length(tracking_code) BETWEEN 3 AND 60), version integer NOT NULL DEFAULT 1,
  CONSTRAINT one_order_per_request UNIQUE (customer_id, idempotency_key),
  CONSTRAINT totals_add_up CHECK (total_irr = items_gross_irr - product_discount_irr + shipping_irr),
  CONSTRAINT owed_was_received CHECK (refund_due_irr BETWEEN 0 AND received_irr),
  CONSTRAINT paid_is_paid CHECK (status NOT IN ('PAID','PROCESSING','SHIPPED','DELIVERED') OR (paid_at IS NOT NULL AND received_irr >= total_irr)),
  CONSTRAINT sent_has_a_time CHECK ((status NOT IN ('SHIPPED','DELIVERED') OR shipped_at IS NOT NULL) AND (status <> 'DELIVERED' OR delivered_at IS NOT NULL))
);
CREATE INDEX orders_customer_id_placed_at_idx ON orders (customer_id, placed_at DESC);
CREATE INDEX orders_status_placed_at_idx ON orders (status, placed_at DESC);
CREATE INDEX orders_placed_at_idx ON orders (placed_at DESC);

CREATE TABLE order_items (   -- a copy of that moment
  order_id uuid NOT NULL REFERENCES orders ON DELETE RESTRICT ON UPDATE NO ACTION, variant_id uuid NOT NULL REFERENCES product_variants ON DELETE RESTRICT ON UPDATE NO ACTION, position integer NOT NULL,
  product_id uuid NOT NULL REFERENCES products ON DELETE RESTRICT ON UPDATE NO ACTION, color_id uuid NOT NULL REFERENCES colors ON DELETE RESTRICT ON UPDATE NO ACTION,
  sku text NOT NULL, name text NOT NULL, color_name text NOT NULL, size_label text NOT NULL, qty integer NOT NULL CHECK (qty BETWEEN 1 AND 10),
  unit_gross_irr bigint NOT NULL, unit_price_irr bigint NOT NULL CHECK (unit_price_irr > 0), line_total_irr bigint NOT NULL, unit_cost_irr bigint CHECK (unit_cost_irr >= 0),
  PRIMARY KEY (order_id, variant_id), CONSTRAINT line_adds_up CHECK (line_total_irr = unit_price_irr * qty AND unit_gross_irr >= unit_price_irr)
);
CREATE INDEX order_items_variant_id_idx ON order_items (variant_id);

CREATE TABLE stock_reservations (
  order_id uuid NOT NULL REFERENCES orders ON DELETE RESTRICT ON UPDATE NO ACTION, variant_id uuid NOT NULL REFERENCES product_variants ON DELETE RESTRICT ON UPDATE NO ACTION,
  qty integer NOT NULL CHECK (qty BETWEEN 1 AND 10), status text NOT NULL DEFAULT 'HELD' CHECK (status IN ('HELD','CONSUMED','RELEASED')), created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (order_id, variant_id)
);
CREATE INDEX stock_reservations_held_idx ON stock_reservations (variant_id) WHERE status = 'HELD';

CREATE TABLE order_status_history (
  id bigserial PRIMARY KEY, order_id uuid NOT NULL REFERENCES orders ON DELETE RESTRICT ON UPDATE NO ACTION, from_status text, to_status text NOT NULL,
  actor text NOT NULL CHECK (actor IN ('CUSTOMER','STAFF','SYSTEM')), staff_id uuid REFERENCES staff_users ON DELETE RESTRICT ON UPDATE NO ACTION, note text CHECK (length(note) BETWEEN 1 AND 300), created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  CONSTRAINT staff_is_named CHECK ((actor = 'STAFF') = (staff_id IS NOT NULL))
);
CREATE INDEX order_status_history_order_id_id_idx ON order_status_history (order_id, id);

CREATE TABLE payment_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), order_id uuid NOT NULL REFERENCES orders ON DELETE RESTRICT ON UPDATE NO ACTION, provider text NOT NULL, amount_irr bigint NOT NULL CHECK (amount_irr > 0),
  status text NOT NULL DEFAULT 'CREATED' CHECK (status IN ('CREATED','REDIRECTED','SUCCEEDED','SURPLUS','FAILED','CANCELLED')),
  token text, pay_url text, reference text, received_irr bigint CHECK (received_irr > 0), masked_pan text CHECK (length(masked_pan) <= 25 AND masked_pan !~ '[0-9]{7,}'),   -- a whole card number cannot be stored
  ended_by_us boolean NOT NULL DEFAULT false,   -- the gateway never said "not paid" itself, so it may still say "paid"
  last_answer text CHECK (last_answer IN ('PAID','NOT_PAID','PENDING','UNKNOWN')), asked_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(), ended_at timestamptz,
  UNIQUE (provider, token), UNIQUE (provider, reference),
  CONSTRAINT shown_has_a_token CHECK (status = 'CREATED' OR ended_by_us OR token IS NOT NULL),
  CONSTRAINT money_is_named CHECK ((status IN ('SUCCEEDED','SURPLUS')) = (received_irr IS NOT NULL) AND (received_irr IS NULL OR (reference IS NOT NULL AND ended_at IS NOT NULL))),
  CONSTRAINT success_is_the_whole_amount CHECK (status <> 'SUCCEEDED' OR received_irr = amount_irr)
);
CREATE INDEX payment_attempts_order_id_idx ON payment_attempts (order_id);
CREATE UNIQUE INDEX one_success_per_order ON payment_attempts (order_id) WHERE status = 'SUCCEEDED';
CREATE UNIQUE INDEX one_open_attempt ON payment_attempts (order_id) WHERE status IN ('CREATED','REDIRECTED');

-- The test gateway's own memory: it plays the bank. Never used in production.
CREATE TABLE test_gateway_payments (
  token text PRIMARY KEY, amount_irr bigint NOT NULL CHECK (amount_irr > 0), order_number text NOT NULL, outcome text NOT NULL DEFAULT 'PENDING' CHECK (outcome IN ('PENDING','PAID','FAILED','CANCELLED','SILENT')),
  received_irr bigint CHECK (received_irr > 0), reference text NOT NULL UNIQUE, expires_at timestamptz NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);

-- "reserved" is written only here: the application has no right to it. It is raised when a reservation begins and lowered when it ends, once.
CREATE FUNCTION apply_reservation() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$ BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'HELD' THEN RAISE EXCEPTION 'a reservation begins as HELD' USING ERRCODE = 'check_violation'; END IF;
    UPDATE public.stock_levels SET reserved = reserved + NEW.qty, updated_at = clock_timestamp() WHERE variant_id = NEW.variant_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'this variant has no stock row' USING ERRCODE = 'foreign_key_violation'; END IF;
  ELSE
    IF OLD.status <> 'HELD' OR NEW.status = 'HELD' OR (NEW.order_id, NEW.variant_id, NEW.qty) IS DISTINCT FROM (OLD.order_id, OLD.variant_id, OLD.qty) THEN RAISE EXCEPTION 'a reservation ends once and never changes' USING ERRCODE = 'check_violation'; END IF;
    UPDATE public.stock_levels SET reserved = reserved - OLD.qty, updated_at = clock_timestamp() WHERE variant_id = OLD.variant_id;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER reservations_apply BEFORE INSERT OR UPDATE ON stock_reservations FOR EACH ROW EXECUTE FUNCTION apply_reservation();
CREATE TRIGGER reservations_stay BEFORE DELETE ON stock_reservations FOR EACH ROW EXECUTE FUNCTION forbid_change();
CREATE TRIGGER reservations_no_truncate BEFORE TRUNCATE ON stock_reservations FOR EACH STATEMENT EXECUTE FUNCTION forbid_change();

CREATE FUNCTION order_rules() RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog, public, pg_temp AS $$ BEGIN
  IF (NEW.number, NEW.customer_id, NEW.idempotency_key, NEW.request_hash, NEW.items_gross_irr, NEW.product_discount_irr, NEW.shipping_irr, NEW.total_irr, NEW.ship_to, NEW.shipping_method_id, NEW.shipping_name, NEW.placed_at, NEW.expires_at, NEW.terms_accepted_at)
    IS DISTINCT FROM (OLD.number, OLD.customer_id, OLD.idempotency_key, OLD.request_hash, OLD.items_gross_irr, OLD.product_discount_irr, OLD.shipping_irr, OLD.total_irr, OLD.ship_to, OLD.shipping_method_id, OLD.shipping_name, OLD.placed_at, OLD.expires_at, OLD.terms_accepted_at)
    THEN RAISE EXCEPTION 'what was ordered never changes' USING ERRCODE = 'check_violation', CONSTRAINT = 'order_is_frozen'; END IF;
  IF NEW.received_irr < OLD.received_irr OR (OLD.paid_at IS NOT NULL AND NEW.paid_at IS DISTINCT FROM OLD.paid_at) THEN RAISE EXCEPTION 'money that came in is not forgotten' USING ERRCODE = 'check_violation', CONSTRAINT = 'order_is_frozen'; END IF;
  IF NEW.status <> OLD.status THEN
    IF NOT (CASE OLD.status WHEN 'PENDING_PAYMENT' THEN NEW.status IN ('PAID','EXPIRED','CANCELLED','PAYMENT_REVIEW') WHEN 'EXPIRED' THEN NEW.status = 'PAYMENT_REVIEW' WHEN 'CANCELLED' THEN NEW.status = 'PAYMENT_REVIEW' AND OLD.paid_at IS NULL
      WHEN 'PAYMENT_REVIEW' THEN NEW.status IN ('PAID','CANCELLED') WHEN 'PAID' THEN NEW.status IN ('PROCESSING','CANCELLED') WHEN 'PROCESSING' THEN NEW.status IN ('SHIPPED','CANCELLED') WHEN 'SHIPPED' THEN NEW.status = 'DELIVERED' ELSE false END)
      THEN RAISE EXCEPTION 'an order cannot go from % to %', OLD.status, NEW.status USING ERRCODE = 'check_violation', CONSTRAINT = 'order_steps'; END IF;
    IF NEW.status = 'PAID' AND NOT EXISTS (SELECT 1 FROM public.payment_attempts WHERE order_id = NEW.id AND status = 'SUCCEEDED') THEN RAISE EXCEPTION 'no confirmed payment' USING ERRCODE = 'check_violation', CONSTRAINT = 'paid_needs_a_payment'; END IF;
    IF NEW.status IN ('PAID','EXPIRED','CANCELLED') AND EXISTS (SELECT 1 FROM public.stock_reservations WHERE order_id = NEW.id AND status = 'HELD') THEN RAISE EXCEPTION 'goods are still held' USING ERRCODE = 'check_violation', CONSTRAINT = 'nothing_stays_held'; END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER orders_rules BEFORE UPDATE ON orders FOR EACH ROW EXECUTE FUNCTION order_rules();
CREATE TRIGGER orders_stay BEFORE DELETE ON orders FOR EACH ROW EXECUTE FUNCTION forbid_change();
CREATE TRIGGER order_items_frozen BEFORE UPDATE OR DELETE ON order_items FOR EACH ROW EXECUTE FUNCTION forbid_change();
CREATE TRIGGER order_history_append_only BEFORE UPDATE OR DELETE ON order_status_history FOR EACH ROW EXECUTE FUNCTION forbid_change();

CREATE FUNCTION payment_rules() RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog, public, pg_temp AS $$ BEGIN
  IF (NEW.order_id, NEW.provider, NEW.amount_irr, NEW.created_at) IS DISTINCT FROM (OLD.order_id, OLD.provider, OLD.amount_irr, OLD.created_at) OR (OLD.token IS NOT NULL AND NEW.token IS DISTINCT FROM OLD.token)
    OR (OLD.received_irr IS NOT NULL AND (NEW.received_irr, NEW.reference) IS DISTINCT FROM (OLD.received_irr, OLD.reference)) THEN RAISE EXCEPTION 'a payment never changes' USING ERRCODE = 'check_violation', CONSTRAINT = 'payment_is_frozen'; END IF;
  IF NEW.status <> OLD.status AND NOT (CASE OLD.status WHEN 'CREATED' THEN NEW.status IN ('REDIRECTED','CANCELLED') WHEN 'REDIRECTED' THEN NEW.status <> 'CREATED' WHEN 'FAILED' THEN NEW.status IN ('SUCCEEDED','SURPLUS') WHEN 'CANCELLED' THEN NEW.status IN ('SUCCEEDED','SURPLUS','FAILED') ELSE false END)
    THEN RAISE EXCEPTION 'a payment cannot go from % to %', OLD.status, NEW.status USING ERRCODE = 'check_violation', CONSTRAINT = 'payment_steps'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER payments_rules BEFORE UPDATE ON payment_attempts FOR EACH ROW EXECUTE FUNCTION payment_rules();
CREATE TRIGGER payments_stay BEFORE DELETE ON payment_attempts FOR EACH ROW EXECUTE FUNCTION forbid_change();

REVOKE ALL ON FUNCTION apply_reservation(), order_rules(), payment_rules() FROM PUBLIC;
GRANT SELECT ON orders, order_items, stock_reservations, order_status_history, payment_attempts, test_gateway_payments TO fesgheli_runtime;
GRANT USAGE ON SEQUENCE order_number_seq, order_status_history_id_seq TO fesgheli_runtime;
GRANT INSERT (id, customer_id, idempotency_key, request_hash, items_gross_irr, product_discount_irr, shipping_irr, total_irr, ship_to, shipping_method_id, shipping_name, terms_accepted_at, placed_at, expires_at), UPDATE (status, received_irr, refund_due_irr, paid_at, shipped_at, delivered_at, tracking_code, version) ON orders TO fesgheli_runtime;
GRANT INSERT ON order_items TO fesgheli_runtime;
GRANT INSERT (order_id, variant_id, qty), UPDATE (status) ON stock_reservations TO fesgheli_runtime;
GRANT INSERT (order_id, from_status, to_status, actor, staff_id, note) ON order_status_history TO fesgheli_runtime;
GRANT INSERT (order_id, provider, amount_irr), UPDATE (status, token, pay_url, reference, received_irr, masked_pan, ended_by_us, last_answer, asked_at, ended_at) ON payment_attempts TO fesgheli_runtime;
GRANT INSERT, UPDATE (outcome, received_irr) ON test_gateway_payments TO fesgheli_runtime;
