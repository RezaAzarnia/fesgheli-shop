-- Stock is changed only by the ledger (ADR 0010). docs/modules/inventory.md
CREATE TABLE stock_levels (
  variant_id uuid PRIMARY KEY REFERENCES product_variants ON DELETE RESTRICT ON UPDATE NO ACTION,
  on_hand integer NOT NULL DEFAULT 0 CONSTRAINT stock_not_negative CHECK (on_hand BETWEEN 0 AND 1000000),
  reserved integer NOT NULL DEFAULT 0 CHECK (reserved >= 0),
  low_stock_threshold integer NOT NULL DEFAULT 3 CHECK (low_stock_threshold BETWEEN 0 AND 10000), updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT no_oversell CHECK (reserved <= on_hand)
);
CREATE INDEX stock_levels_low_idx ON stock_levels (variant_id) WHERE on_hand - reserved <= low_stock_threshold;

CREATE TABLE inventory_movements (   -- append-only; sum(delta) = on_hand
  id bigserial PRIMARY KEY, variant_id uuid NOT NULL REFERENCES product_variants ON DELETE RESTRICT ON UPDATE NO ACTION,
  delta integer NOT NULL CHECK (delta <> 0 AND delta BETWEEN -1000000 AND 1000000),
  reason text NOT NULL CHECK (reason IN ('INITIAL','RECEIPT','ADJUSTMENT','DAMAGE','SALE','RETURN','COUNT')),
  operation_id uuid NOT NULL, balance_after integer NOT NULL,   -- the first makes a repeat harmless, the second is written by the trigger
  note text CHECK (char_length(note) BETWEEN 1 AND 300), staff_id uuid REFERENCES staff_users ON DELETE RESTRICT ON UPDATE NO ACTION, created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT direction_of_the_reason CHECK (CASE WHEN reason IN ('INITIAL','RECEIPT','RETURN') THEN delta > 0 WHEN reason IN ('DAMAGE','SALE') THEN delta < 0 ELSE true END),
  CONSTRAINT person_and_note CHECK ((reason NOT IN ('ADJUSTMENT','DAMAGE') OR (note IS NOT NULL AND staff_id IS NOT NULL)) AND (reason <> 'COUNT' OR staff_id IS NOT NULL)),
  CONSTRAINT once_per_operation UNIQUE (operation_id, variant_id)
);
CREATE INDEX inventory_movements_variant_id_id_idx ON inventory_movements (variant_id, id DESC);

-- Runs with the rights of its owner: the application has no right to write on_hand.
CREATE FUNCTION apply_movement() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$ BEGIN
  PERFORM 1 FROM public.stock_levels WHERE variant_id = NEW.variant_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'this variant has no stock row' USING ERRCODE = 'foreign_key_violation', CONSTRAINT = 'variant_has_stock'; END IF;
  -- With ON CONFLICT DO NOTHING the row would be skipped after this trigger had already changed the stock. So a repeat is refused here.
  IF EXISTS (SELECT 1 FROM public.inventory_movements WHERE operation_id = NEW.operation_id AND variant_id = NEW.variant_id) THEN
    RAISE EXCEPTION 'this operation is already recorded' USING ERRCODE = 'unique_violation', CONSTRAINT = 'once_per_operation', TABLE = 'inventory_movements';
  END IF;
  IF NEW.reason = 'INITIAL' AND EXISTS (SELECT 1 FROM public.inventory_movements WHERE variant_id = NEW.variant_id) THEN
    RAISE EXCEPTION 'this variant was counted before' USING ERRCODE = 'unique_violation', CONSTRAINT = 'first_count_only', TABLE = 'inventory_movements';
  END IF;
  NEW.id := nextval('public.inventory_movements_id_seq');   -- given again under the lock, so ids follow the real order
  NEW.created_at := clock_timestamp();
  UPDATE public.stock_levels SET on_hand = on_hand + NEW.delta, updated_at = clock_timestamp() WHERE variant_id = NEW.variant_id RETURNING on_hand INTO NEW.balance_after;
  RETURN NEW;
END $$;
CREATE TRIGGER movements_apply BEFORE INSERT ON inventory_movements FOR EACH ROW EXECUTE FUNCTION apply_movement();
CREATE TRIGGER movements_append_only BEFORE UPDATE OR DELETE ON inventory_movements FOR EACH ROW EXECUTE FUNCTION forbid_change();
CREATE TRIGGER movements_no_truncate BEFORE TRUNCATE ON inventory_movements FOR EACH STATEMENT EXECUTE FUNCTION forbid_change();

-- Every variant has a stock row from its first moment: there is always a row to lock, and none can be forgotten.
CREATE FUNCTION start_stock() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$ BEGIN
  INSERT INTO public.stock_levels (variant_id) VALUES (NEW.id); RETURN NULL;
END $$;
CREATE TRIGGER variants_start_stock AFTER INSERT ON product_variants FOR EACH ROW EXECUTE FUNCTION start_stock();
INSERT INTO stock_levels (variant_id) SELECT id FROM product_variants;

REVOKE ALL ON FUNCTION apply_movement(), start_stock() FROM PUBLIC;
GRANT SELECT ON stock_levels, inventory_movements TO fesgheli_runtime;
GRANT UPDATE (low_stock_threshold) ON stock_levels TO fesgheli_runtime;   -- also allows SELECT … FOR UPDATE
GRANT INSERT (variant_id, delta, reason, operation_id, note, staff_id) ON inventory_movements TO fesgheli_runtime;
GRANT USAGE ON SEQUENCE inventory_movements_id_seq TO fesgheli_runtime;   -- the default of id is taken with the rights of the caller; USAGE cannot set it back
