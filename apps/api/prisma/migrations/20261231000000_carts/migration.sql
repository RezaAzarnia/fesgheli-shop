-- The cart of a customer, or of a browser that has not signed in. It holds no goods back. docs/modules/orders.md
CREATE TABLE carts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid UNIQUE REFERENCES customers ON DELETE CASCADE ON UPDATE NO ACTION,
  guest_token_hash bytea UNIQUE CHECK (octet_length(guest_token_hash) = 32),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT one_owner CHECK (num_nonnulls(customer_id, guest_token_hash) = 1)
);
CREATE INDEX carts_updated_at_idx ON carts (updated_at);
CREATE TABLE cart_items (
  cart_id uuid NOT NULL REFERENCES carts ON DELETE CASCADE ON UPDATE NO ACTION,
  variant_id uuid NOT NULL REFERENCES product_variants ON DELETE RESTRICT ON UPDATE NO ACTION,
  qty integer NOT NULL CHECK (qty BETWEEN 1 AND 10),
  seen_price_irr bigint NOT NULL CHECK (seen_price_irr > 0),   -- only to say that the price changed; never used to charge
  added_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (cart_id, variant_id)
);
CREATE INDEX cart_items_variant_id_idx ON cart_items (variant_id);
GRANT SELECT, DELETE ON carts, cart_items TO fesgheli_runtime;
GRANT INSERT (customer_id, guest_token_hash), UPDATE (updated_at) ON carts TO fesgheli_runtime;
GRANT INSERT, UPDATE (qty, seen_price_irr) ON cart_items TO fesgheli_runtime;
