-- Suppliers, purchases and expenses. docs/modules/business.md, ADR 0018.
CREATE TABLE suppliers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL UNIQUE CHECK (length(name) BETWEEN 2 AND 80), phone text CHECK (length(phone) BETWEEN 3 AND 40), note text CHECK (length(note) BETWEEN 1 AND 300),
  is_active boolean NOT NULL DEFAULT true, version integer NOT NULL DEFAULT 1
);

CREATE SEQUENCE purchase_number_seq START 1001;
CREATE TABLE purchases (   -- the id is the operation of its movements
  id uuid PRIMARY KEY, number text NOT NULL UNIQUE DEFAULT 'BUY-' || nextval('purchase_number_seq'), request_hash bytea NOT NULL CHECK (octet_length(request_hash) = 32),
  supplier_id uuid REFERENCES suppliers ON DELETE RESTRICT ON UPDATE NO ACTION, invoice_no text CHECK (length(invoice_no) BETWEEN 1 AND 60), bought_on date NOT NULL CHECK (bought_on >= '2020-01-01'), note text CHECK (length(note) BETWEEN 1 AND 300),
  goods_irr bigint CHECK (goods_irr >= 0), extra_irr bigint CHECK (extra_irr >= 0),   -- both empty: recorded without prices
  staff_id uuid NOT NULL REFERENCES staff_users ON DELETE RESTRICT ON UPDATE NO ACTION, created_at timestamptz NOT NULL DEFAULT now(),
  voided_at timestamptz, voided_by uuid REFERENCES staff_users ON DELETE RESTRICT ON UPDATE NO ACTION, void_reason text CHECK (length(void_reason) BETWEEN 1 AND 300),
  CONSTRAINT all_prices_or_none CHECK ((goods_irr IS NULL) = (extra_irr IS NULL)),
  CONSTRAINT void_is_explained CHECK ((voided_at IS NULL) = (voided_by IS NULL) AND (voided_at IS NULL) = (void_reason IS NULL))
);
CREATE INDEX purchases_created_at_idx ON purchases (created_at DESC);
CREATE INDEX purchases_supplier_id_idx ON purchases (supplier_id);
CREATE TABLE purchase_items (
  purchase_id uuid NOT NULL REFERENCES purchases ON DELETE RESTRICT ON UPDATE NO ACTION, variant_id uuid NOT NULL REFERENCES product_variants ON DELETE RESTRICT ON UPDATE NO ACTION, position integer NOT NULL,
  qty integer NOT NULL CHECK (qty BETWEEN 1 AND 100000), unit_irr bigint CHECK (unit_irr BETWEEN 0 AND 100000000000), landed_irr bigint CHECK (landed_irr >= unit_irr), cost_before_irr bigint,   -- landed: with its share of the extra costs
  PRIMARY KEY (purchase_id, variant_id), CONSTRAINT price_and_landed CHECK ((unit_irr IS NULL) = (landed_irr IS NULL))
);
CREATE INDEX purchase_items_variant_id_idx ON purchase_items (variant_id);

CREATE TABLE expenses (
  id uuid PRIMARY KEY, request_hash bytea NOT NULL CHECK (octet_length(request_hash) = 32), spent_on date NOT NULL CHECK (spent_on >= '2020-01-01'),
  kind text NOT NULL CHECK (kind IN ('RENT','SALARY','PACKAGING','SHIPPING','ADVERTISING','BILLS','OTHER')), title text NOT NULL CHECK (length(title) BETWEEN 2 AND 120), amount_irr bigint NOT NULL CHECK (amount_irr BETWEEN 10 AND 999999999990) CONSTRAINT expense_in_whole_tomans CHECK (amount_irr % 10 = 0),
  staff_id uuid NOT NULL REFERENCES staff_users ON DELETE RESTRICT ON UPDATE NO ACTION, created_at timestamptz NOT NULL DEFAULT now(), version integer NOT NULL DEFAULT 1,
  voided_at timestamptz, voided_by uuid REFERENCES staff_users ON DELETE RESTRICT ON UPDATE NO ACTION, void_reason text CHECK (length(void_reason) BETWEEN 1 AND 300),
  CONSTRAINT void_is_explained CHECK ((voided_at IS NULL) = (voided_by IS NULL) AND (voided_at IS NULL) = (void_reason IS NULL))
);
CREATE INDEX expenses_spent_on_idx ON expenses (spent_on DESC);

-- Recorded once; the only later change is being taken back, once.
CREATE FUNCTION void_once() RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog, public, pg_temp AS $$ BEGIN
  IF OLD.voided_at IS NOT NULL THEN RAISE EXCEPTION 'this was taken back before' USING ERRCODE = 'check_violation', CONSTRAINT = 'void_once'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER purchases_void_once BEFORE UPDATE ON purchases FOR EACH ROW EXECUTE FUNCTION void_once();
CREATE TRIGGER purchases_stay BEFORE DELETE ON purchases FOR EACH ROW EXECUTE FUNCTION forbid_change();
CREATE TRIGGER purchase_items_frozen BEFORE UPDATE OR DELETE ON purchase_items FOR EACH ROW EXECUTE FUNCTION forbid_change();
CREATE TRIGGER expenses_void_once BEFORE UPDATE ON expenses FOR EACH ROW EXECUTE FUNCTION void_once();
CREATE TRIGGER expenses_stay BEFORE DELETE ON expenses FOR EACH ROW EXECUTE FUNCTION forbid_change();

REVOKE ALL ON FUNCTION void_once() FROM PUBLIC;
GRANT SELECT ON suppliers, purchases, purchase_items, expenses TO fesgheli_runtime;
GRANT INSERT, UPDATE (name, phone, note, is_active, version) ON suppliers TO fesgheli_runtime;
GRANT USAGE ON SEQUENCE purchase_number_seq TO fesgheli_runtime;
GRANT INSERT (id, request_hash, supplier_id, invoice_no, bought_on, note, goods_irr, extra_irr, staff_id), UPDATE (voided_at, voided_by, void_reason) ON purchases TO fesgheli_runtime;
GRANT INSERT ON purchase_items TO fesgheli_runtime;
GRANT INSERT (id, request_hash, spent_on, kind, title, amount_irr, staff_id), UPDATE (spent_on, kind, title, amount_irr, version, voided_at, voided_by, void_reason) ON expenses TO fesgheli_runtime;
