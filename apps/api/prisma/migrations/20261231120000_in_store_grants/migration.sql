-- Allow staff-recorded IN_STORE and EXCHANGE orders to be inserted directly as DELIVERED/PAID,
-- while enforcing at the database layer that ONLINE orders can only begin unpaid (ADR 0018, 4).

CREATE FUNCTION order_insert_rules() RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog, public, pg_temp AS $$ BEGIN
  IF NEW.channel = 'ONLINE' AND (NEW.status <> 'PENDING_PAYMENT' OR NEW.paid_at IS NOT NULL OR NEW.shipped_at IS NOT NULL OR NEW.delivered_at IS NOT NULL OR NEW.received_irr <> 0) THEN
    RAISE EXCEPTION 'an online order begins unpaid' USING ERRCODE = 'check_violation', CONSTRAINT = 'online_begins_unpaid';
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER orders_insert_rules BEFORE INSERT ON orders FOR EACH ROW EXECUTE FUNCTION order_insert_rules();
REVOKE ALL ON FUNCTION order_insert_rules() FROM PUBLIC;

GRANT INSERT (status, received_irr, paid_at, shipped_at, delivered_at) ON orders TO fesgheli_runtime;
