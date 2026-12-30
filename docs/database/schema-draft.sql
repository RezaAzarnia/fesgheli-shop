-- Fesgheli schema, FIRST RELEASE 1.0 (revision 4: the Phase 3 decisions of 2026-12-27: brands, size systems, stocktaking, stock kept by the ledger). Design draft, NOT a production migration.
-- Tables for later releases are in schema-future.sql and must load on top of this file unchanged.
-- Phase 1 turns this into prisma/schema.prisma plus SQL migrations; CHECK constraints, partial
-- indexes and triggers below are not expressible in the Prisma schema and stay as raw SQL.
-- Conventions: uuid PKs, timestamptz (UTC), money = bigint IRR (rials) with suffix _irr, never float.
-- Checked by docs/database/check-schema.mjs.

-- ───────────── identity: customers ─────────────
-- Customers, staff, roles and sessions are BUILT: migration 20261226160000_identity is the truth. It differs in details
-- (roles are keyed by code, invitation and recovery columns). This part stays only so that the draft loads as a whole.
CREATE TABLE customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  phone text NOT NULL UNIQUE CHECK (phone ~ '^\+989[0-9]{9}$'),   -- canonical E.164
  first_name text, last_name text, email text,
  status text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','BLOCKED','ANONYMIZED')),
  marketing_consent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE customer_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES customers ON DELETE CASCADE,
  token_hash bytea NOT NULL UNIQUE,                 -- SHA-256 of a 256-bit random token
  ip inet, user_agent text,
  created_at timestamptz NOT NULL DEFAULT now(), last_seen_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL, revoked_at timestamptz
);
CREATE INDEX ON customer_sessions (customer_id) WHERE revoked_at IS NULL;
CREATE TABLE customer_addresses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES customers ON DELETE CASCADE,
  title text NOT NULL, recipient_name text NOT NULL, recipient_phone text NOT NULL,
  city_id integer NOT NULL, street text NOT NULL, plaque text, unit text,
  postal_code char(10) NOT NULL CHECK (postal_code ~ '^[0-9]{10}$'),
  lat numeric(9,6) CHECK (lat BETWEEN 24 AND 40.5), lng numeric(9,6) CHECK (lng BETWEEN 43.5 AND 64),
  courier_note text, is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(), deleted_at timestamptz
);
CREATE UNIQUE INDEX one_default_address ON customer_addresses (customer_id) WHERE is_default AND deleted_at IS NULL;
CREATE TABLE provinces (id integer PRIMARY KEY, name text NOT NULL UNIQUE);
CREATE TABLE cities (id integer PRIMARY KEY, province_id integer NOT NULL REFERENCES provinces, name text NOT NULL, UNIQUE (province_id, name));
ALTER TABLE customer_addresses ADD FOREIGN KEY (city_id) REFERENCES cities;

-- ───────────── identity: staff + RBAC (deliberately separate from customers) ─────────────
CREATE TABLE roles (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), code text NOT NULL UNIQUE, name text NOT NULL, is_system boolean NOT NULL DEFAULT false);
CREATE TABLE staff_users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL, full_name text NOT NULL,
  password_hash text NOT NULL,                      -- Argon2id encoded string
  totp_secret_enc bytea, mfa_enrolled_at timestamptz, recovery_code_hashes bytea[] NOT NULL DEFAULT '{}',
  role_id uuid NOT NULL REFERENCES roles,           -- one role each; mixed duties = a custom role
  failed_attempts integer NOT NULL DEFAULT 0, locked_until timestamptz,
  status text NOT NULL DEFAULT 'INVITED' CHECK (status IN ('INVITED','ACTIVE','SUSPENDED')),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (mfa_enrolled_at IS NULL OR totp_secret_enc IS NOT NULL)  -- the second factor is a choice (ADR 0016)
);
CREATE UNIQUE INDEX staff_email_ci ON staff_users (lower(email));
CREATE TABLE staff_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), staff_id uuid NOT NULL REFERENCES staff_users ON DELETE CASCADE,
  token_hash bytea NOT NULL UNIQUE, mfa_verified_at timestamptz, ip inet, user_agent text,
  created_at timestamptz NOT NULL DEFAULT now(), last_seen_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL, revoked_at timestamptz
);
CREATE TABLE role_permissions (role_id uuid REFERENCES roles ON DELETE CASCADE, permission_code text NOT NULL,  -- codes live in application code; startup check rejects unknown ones
  PRIMARY KEY (role_id, permission_code));

-- ───────────── media ─────────────
CREATE TABLE media_assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), storage_key text NOT NULL UNIQUE,
  mime text NOT NULL CHECK (mime IN ('image/jpeg','image/png','image/webp','image/avif')),
  bytes integer NOT NULL CHECK (bytes > 0), width integer CHECK (width > 0), height integer CHECK (height > 0),   -- known after the worker has decoded it
  sha256 bytea NOT NULL, alt_text text, renditions jsonb NOT NULL DEFAULT '[]',   -- widths made by the worker; the key names no disk and no address (ADR 0011)
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','READY','FAILED')), failure text,
  uploaded_by uuid REFERENCES staff_users, created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (status <> 'READY' OR (width IS NOT NULL AND height IS NOT NULL))
);

-- ───────────── catalogue ─────────────
CREATE TABLE categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), parent_id uuid REFERENCES categories ON DELETE RESTRICT,
  slug text NOT NULL UNIQUE, name text NOT NULL, image_id uuid REFERENCES media_assets,
  sort_order integer NOT NULL DEFAULT 0, is_visible boolean NOT NULL DEFAULT true,
  seo_title text, seo_description text, version integer NOT NULL DEFAULT 1, CHECK (parent_id IS DISTINCT FROM id)
);
CREATE TABLE brands (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), slug text NOT NULL UNIQUE, name text NOT NULL UNIQUE, is_active boolean NOT NULL DEFAULT true, version integer NOT NULL DEFAULT 1);
CREATE TABLE size_guides (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL, columns jsonb NOT NULL, rows jsonb NOT NULL, note text, version integer NOT NULL DEFAULT 1);
-- One way of naming sizes: by age, number, text, height, or one free size. With a brand: only for goods of that brand (D-28).
CREATE TABLE size_systems (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL UNIQUE, kind text NOT NULL CHECK (kind IN ('AGE','NUMBER','TEXT','HEIGHT','FREE')),
  brand_id uuid REFERENCES brands ON DELETE RESTRICT, size_guide_id uuid REFERENCES size_guides ON DELETE SET NULL,   -- the usual guide; a product may name its own
  sort_order integer NOT NULL DEFAULT 0, is_active boolean NOT NULL DEFAULT true, version integer NOT NULL DEFAULT 1
);
CREATE TABLE sizes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), system_id uuid NOT NULL REFERENCES size_systems ON DELETE RESTRICT,
  code text NOT NULL CHECK (code ~ '^[A-Z0-9]{1,8}$'), label text NOT NULL, sort_order integer NOT NULL, is_active boolean NOT NULL DEFAULT true,
  min_age_months integer CHECK (min_age_months >= 0), max_age_months integer, min_height_cm integer CHECK (min_height_cm > 0), max_height_cm integer,   -- allowed in every kind: the age filter works for all
  UNIQUE (system_id, code), UNIQUE (id, system_id),
  CHECK ((min_age_months IS NULL) = (max_age_months IS NULL) AND max_age_months > min_age_months),
  CHECK ((min_height_cm IS NULL) = (max_height_cm IS NULL) AND max_height_cm >= min_height_cm)
);
CREATE TABLE products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), number integer GENERATED ALWAYS AS IDENTITY UNIQUE, slug text NOT NULL UNIQUE, name text NOT NULL,
  subtitle text, description text,
  status text NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','PUBLISHED','ARCHIVED')),
  published_at timestamptz, primary_category_id uuid, brand_id uuid REFERENCES brands, gender text CHECK (gender IN ('GIRLS','BOYS','UNISEX')),
  size_system_id uuid REFERENCES size_systems, size_guide_id uuid REFERENCES size_guides, specs jsonb NOT NULL DEFAULT '[]',   -- specs: label and value, shown but not filtered
  search_text text NOT NULL DEFAULT '',             -- normalised (ی/ک, digits, ZWNJ) by the service; searched with LIKE (ADR 0013)
  search_extra text NOT NULL DEFAULT '',            -- other words customers use for this product
  rating_avg numeric(3,2), rating_count integer NOT NULL DEFAULT 0,  -- maintained from approved reviews
  seo_title text, seo_description text, version integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (status <> 'PUBLISHED' OR published_at IS NOT NULL), UNIQUE (id, size_system_id)
);
CREATE INDEX products_listing ON products (published_at DESC, id) WHERE status = 'PUBLISHED';
CREATE TABLE url_redirects (from_path text PRIMARY KEY CHECK (from_path LIKE '/%'), to_path text NOT NULL CHECK (to_path LIKE '/%' AND to_path NOT LIKE '//%'), created_by uuid REFERENCES staff_users, created_at timestamptz NOT NULL DEFAULT now(), CHECK (from_path <> to_path));
CREATE TABLE product_categories (product_id uuid REFERENCES products ON DELETE CASCADE, category_id uuid REFERENCES categories ON DELETE RESTRICT, PRIMARY KEY (product_id, category_id));
CREATE INDEX ON product_categories (category_id);
ALTER TABLE products ADD CONSTRAINT main_category_is_one_of_them FOREIGN KEY (id, primary_category_id) REFERENCES product_categories (product_id, category_id);
CREATE TABLE collections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), slug text NOT NULL UNIQUE, name text NOT NULL,
  status text NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','PUBLISHED','ARCHIVED')), starts_at timestamptz, ends_at timestamptz, image_id uuid REFERENCES media_assets, seo_title text, seo_description text, version integer NOT NULL DEFAULT 1, CHECK (ends_at > starts_at)
);
CREATE TABLE collection_products (collection_id uuid, is_automatic boolean NOT NULL DEFAULT false CHECK (NOT is_automatic), product_id uuid REFERENCES products, sort_order integer NOT NULL, PRIMARY KEY (collection_id, product_id));
CREATE TABLE filter_values (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), group_code text NOT NULL CHECK (group_code IN ('FABRIC','SEASON','OCCASION')), code text NOT NULL, label text NOT NULL, sort_order integer NOT NULL DEFAULT 0, UNIQUE (group_code, code));
-- An automatic collection fills itself: every condition that is set must hold; of several values in one group one is enough. Girls and boys include unisex.
ALTER TABLE collections ADD COLUMN is_automatic boolean NOT NULL DEFAULT false, ADD COLUMN gender text CHECK (gender IN ('GIRLS','BOYS','UNISEX')),
  ADD COLUMN min_age_months integer CHECK (min_age_months >= 0), ADD COLUMN max_age_months integer, ADD COLUMN brand_id uuid REFERENCES brands, ADD COLUMN category_id uuid REFERENCES categories,
  ADD CHECK ((min_age_months IS NULL) = (max_age_months IS NULL) AND max_age_months > min_age_months),
  ADD CONSTRAINT rules_only_if_automatic CHECK (is_automatic OR num_nonnulls(gender, min_age_months, brand_id, category_id) = 0), ADD UNIQUE (id, is_automatic);
ALTER TABLE collection_products ADD FOREIGN KEY (collection_id, is_automatic) REFERENCES collections (id, is_automatic);
CREATE TABLE collection_filter_values (collection_id uuid, is_automatic boolean NOT NULL DEFAULT true CHECK (is_automatic), filter_value_id uuid REFERENCES filter_values, PRIMARY KEY (collection_id, filter_value_id), FOREIGN KEY (collection_id, is_automatic) REFERENCES collections (id, is_automatic));
CREATE INDEX ON collection_filter_values (filter_value_id);
CREATE TABLE product_filter_values (product_id uuid REFERENCES products ON DELETE CASCADE, filter_value_id uuid REFERENCES filter_values ON DELETE RESTRICT, PRIMARY KEY (product_id, filter_value_id));
CREATE TABLE colors (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), code text NOT NULL UNIQUE, name text NOT NULL, hex char(7) NOT NULL CHECK (hex ~ '^#[0-9A-Fa-f]{6}$'), family text NOT NULL, sort_order integer NOT NULL DEFAULT 0, is_active boolean NOT NULL DEFAULT true);   -- family: what the customer filters by
CREATE TABLE product_variants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), product_id uuid NOT NULL REFERENCES products ON DELETE RESTRICT,
  sku text NOT NULL UNIQUE CHECK (sku ~ '^[A-Z0-9][A-Z0-9._/-]{1,39}$'), barcode text UNIQUE CHECK (barcode ~ '^[0-9A-Z-]{4,32}$'),
  color_id uuid NOT NULL REFERENCES colors, size_id uuid NOT NULL, size_system_id uuid NOT NULL,
  price_irr bigint NOT NULL CHECK (price_irr > 0 AND price_irr % 10 = 0),     -- whole tomans only
  compare_at_irr bigint CHECK (compare_at_irr > price_irr AND compare_at_irr % 10 = 0),
  cost_irr bigint CHECK (cost_irr >= 0),            -- current weighted-average cost; NULL = unknown, never treated as 0
  weight_g integer CHECK (weight_g > 0),
  is_active boolean NOT NULL DEFAULT true, version integer NOT NULL DEFAULT 1,
  UNIQUE (product_id, color_id, size_id),
  CONSTRAINT size_of_the_system FOREIGN KEY (size_id, size_system_id) REFERENCES sizes (id, system_id),
  CONSTRAINT system_of_the_product FOREIGN KEY (product_id, size_system_id) REFERENCES products (id, size_system_id)
);
CREATE TABLE product_media (product_id uuid REFERENCES products ON DELETE CASCADE, media_id uuid REFERENCES media_assets ON DELETE RESTRICT, color_id uuid REFERENCES colors, sort_order integer NOT NULL DEFAULT 0, PRIMARY KEY (product_id, media_id));
CREATE TABLE price_history (id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, variant_id uuid NOT NULL REFERENCES product_variants, price_irr bigint NOT NULL, compare_at_irr bigint, cost_irr bigint, reason text NOT NULL DEFAULT 'MANUAL' CHECK (reason IN ('MANUAL','BULK','IMPORT','PURCHASE')), changed_by uuid REFERENCES staff_users, changed_at timestamptz NOT NULL DEFAULT now());

-- ───────────── inventory ─────────────
-- BUILT: migration 20261228000000_stock is the truth. It leaves out unit_cost_irr and order_id until purchases and orders need them.
CREATE TABLE stock_levels (
  variant_id uuid PRIMARY KEY REFERENCES product_variants ON DELETE RESTRICT,
  on_hand integer NOT NULL DEFAULT 0 CHECK (on_hand >= 0),
  reserved integer NOT NULL DEFAULT 0 CHECK (reserved >= 0),
  low_stock_threshold integer NOT NULL DEFAULT 3, updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT no_oversell CHECK (reserved <= on_hand)
);
CREATE TABLE inventory_movements (                 -- append-only ledger; sum(delta) = on_hand
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, variant_id uuid NOT NULL REFERENCES product_variants,
  delta integer NOT NULL CHECK (delta <> 0),
  reason text NOT NULL CHECK (reason IN ('RECEIPT','SALE','RETURN','ADJUSTMENT','DAMAGE','INITIAL','COUNT')),
  operation_id uuid NOT NULL, balance_after integer NOT NULL,   -- the first makes a repeat harmless, the second is written by the trigger
  unit_cost_irr bigint CHECK (unit_cost_irr >= 0), order_id uuid, note text, staff_id uuid REFERENCES staff_users, created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (reason NOT IN ('ADJUSTMENT','DAMAGE') OR (note IS NOT NULL AND staff_id IS NOT NULL)), CHECK (reason <> 'COUNT' OR staff_id IS NOT NULL),
  CONSTRAINT once_per_operation UNIQUE (operation_id, variant_id)
);
-- The ledger is the only way to change on_hand. The runtime role gets no right to write on_hand itself (ADR 0010).
CREATE FUNCTION apply_movement() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$ BEGIN
  INSERT INTO public.stock_levels (variant_id) VALUES (NEW.variant_id) ON CONFLICT DO NOTHING;
  PERFORM 1 FROM public.stock_levels WHERE variant_id = NEW.variant_id FOR UPDATE;
  -- With ON CONFLICT DO NOTHING the row would be skipped after this trigger had already changed the stock. So a repeat is refused here.
  IF EXISTS (SELECT 1 FROM public.inventory_movements WHERE operation_id = NEW.operation_id AND variant_id = NEW.variant_id) THEN
    RAISE EXCEPTION 'once_per_operation: this operation is already recorded' USING ERRCODE = 'unique_violation', CONSTRAINT = 'once_per_operation', TABLE = 'inventory_movements'; END IF;
  NEW.id := nextval(pg_get_serial_sequence('public.inventory_movements', 'id'));   -- given again under the lock, so ids follow the real order
  UPDATE public.stock_levels SET on_hand = on_hand + NEW.delta, updated_at = now() WHERE variant_id = NEW.variant_id RETURNING on_hand INTO NEW.balance_after;
  RETURN NEW; END $$;
CREATE TRIGGER movements_apply BEFORE INSERT ON inventory_movements FOR EACH ROW EXECUTE FUNCTION apply_movement();
CREATE FUNCTION remember_price() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$ BEGIN
  IF TG_OP = 'INSERT' OR (NEW.price_irr, NEW.compare_at_irr, NEW.cost_irr) IS DISTINCT FROM (OLD.price_irr, OLD.compare_at_irr, OLD.cost_irr) THEN
    INSERT INTO public.price_history (variant_id, price_irr, compare_at_irr, cost_irr, reason, changed_by) VALUES (NEW.id, NEW.price_irr, NEW.compare_at_irr, NEW.cost_irr,
      coalesce(nullif(current_setting('fesgheli.reason', true), ''), 'MANUAL'), nullif(current_setting('fesgheli.staff_id', true), '')::uuid);
  END IF; RETURN NULL; END $$;
CREATE TRIGGER variants_remember_price AFTER INSERT OR UPDATE ON product_variants FOR EACH ROW EXECUTE FUNCTION remember_price();
-- Stocktaking. The difference is counted against the stock at the moment of counting; a later movement asks for a new count.
CREATE TABLE stocktakes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), title text NOT NULL, status text NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','APPLIED','CANCELLED')),
  created_by uuid NOT NULL REFERENCES staff_users, closed_by uuid REFERENCES staff_users, created_at timestamptz NOT NULL DEFAULT now(), closed_at timestamptz,
  CHECK ((status = 'OPEN') = (closed_at IS NULL)), CHECK ((status = 'OPEN') = (closed_by IS NULL))
);
CREATE UNIQUE INDEX one_open_stocktake ON stocktakes ((true)) WHERE status = 'OPEN';
CREATE TABLE stocktake_lines (
  stocktake_id uuid REFERENCES stocktakes ON DELETE RESTRICT, variant_id uuid REFERENCES product_variants ON DELETE RESTRICT,
  counted integer CHECK (counted >= 0), on_hand_then integer, last_movement_id bigint, counted_by uuid REFERENCES staff_users, counted_at timestamptz,
  PRIMARY KEY (stocktake_id, variant_id), CHECK ((counted IS NULL OR on_hand_then IS NOT NULL) AND (counted IS NULL) = (counted_by IS NULL) AND (counted IS NULL) = (counted_at IS NULL))
);
CREATE INDEX ON inventory_movements (variant_id, id DESC);

-- ───────────── cart + wishlist ─────────────
CREATE TABLE carts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), customer_id uuid UNIQUE REFERENCES customers ON DELETE CASCADE,
  guest_token_hash bytea UNIQUE, coupon_code text, updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (num_nonnulls(customer_id, guest_token_hash) = 1)
);
CREATE TABLE cart_items (cart_id uuid REFERENCES carts ON DELETE CASCADE, variant_id uuid REFERENCES product_variants, qty integer NOT NULL CHECK (qty BETWEEN 1 AND 10), added_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (cart_id, variant_id));
CREATE TABLE wishlist_items (customer_id uuid REFERENCES customers ON DELETE CASCADE, product_id uuid REFERENCES products ON DELETE CASCADE, created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (customer_id, product_id));

-- ───────────── promotions ─────────────
CREATE TABLE coupons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), code text NOT NULL UNIQUE CHECK (code = upper(code)),
  kind text NOT NULL CHECK (kind IN ('PERCENT','FIXED','FREE_SHIPPING')),
  percent_bp integer CHECK (percent_bp BETWEEN 1 AND 10000), amount_irr bigint CHECK (amount_irr > 0),
  max_discount_irr bigint CHECK (max_discount_irr > 0), min_subtotal_irr bigint NOT NULL DEFAULT 0,
  usage_limit integer CHECK (usage_limit > 0), per_customer_limit integer NOT NULL DEFAULT 1 CHECK (per_customer_limit > 0),
  used_count integer NOT NULL DEFAULT 0, first_order_only boolean NOT NULL DEFAULT false,
  scope jsonb NOT NULL DEFAULT '{}', starts_at timestamptz NOT NULL, ends_at timestamptz,
  status text NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','ACTIVE','PAUSED','ARCHIVED')),
  CHECK ((kind='PERCENT') = (percent_bp IS NOT NULL)), CHECK ((kind='FIXED') = (amount_irr IS NOT NULL)),
  CONSTRAINT usage_within_limit CHECK (usage_limit IS NULL OR used_count <= usage_limit)
);

CREATE TABLE promotions (                          -- festival: automatic percent off one collection. Best one wins, never stacked
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL, badge text, collection_id uuid NOT NULL REFERENCES collections,
  percent_bp integer NOT NULL CHECK (percent_bp BETWEEN 1 AND 9000), allows_coupon boolean NOT NULL DEFAULT false,
  starts_at timestamptz NOT NULL, ends_at timestamptz NOT NULL, status text NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','ACTIVE','PAUSED','ARCHIVED')),
  created_by uuid REFERENCES staff_users, CHECK (ends_at > starts_at)
);

-- ───────────── shipping ─────────────
CREATE TABLE shipping_methods (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), code text NOT NULL UNIQUE, name text NOT NULL, carrier text NOT NULL,
  free_over_irr bigint, is_active boolean NOT NULL DEFAULT true
);
CREATE TABLE shipping_rates (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), method_id uuid NOT NULL REFERENCES shipping_methods ON DELETE CASCADE, province_id integer REFERENCES provinces, city_id integer REFERENCES cities, max_weight_g integer, price_irr bigint NOT NULL CHECK (price_irr >= 0));

-- ───────────── orders ─────────────
CREATE SEQUENCE order_number_seq START 100001;
CREATE TABLE orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number text NOT NULL UNIQUE DEFAULT 'FES-' || nextval('order_number_seq'),
  channel text NOT NULL DEFAULT 'ONLINE' CHECK (channel IN ('ONLINE','IN_STORE','EXCHANGE')), staff_id uuid REFERENCES staff_users,
  customer_id uuid REFERENCES customers ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'PENDING_PAYMENT' CHECK (status IN
    ('PENDING_PAYMENT','PAID','PROCESSING','PACKED','SHIPPED','DELIVERED','CANCELLED','EXPIRED','PAYMENT_REVIEW')),
  idempotency_key uuid NOT NULL, request_hash bytea NOT NULL,
  items_gross_irr bigint NOT NULL CHECK (items_gross_irr >= 0), product_discount_irr bigint NOT NULL DEFAULT 0 CHECK (product_discount_irr >= 0),
  coupon_discount_irr bigint NOT NULL DEFAULT 0 CHECK (coupon_discount_irr >= 0), shipping_irr bigint NOT NULL CHECK (shipping_irr >= 0),
  tax_irr bigint NOT NULL DEFAULT 0 CHECK (tax_irr >= 0), total_irr bigint NOT NULL CHECK (total_irr >= 0),  -- 0 = exchange order, skips the gateway
  ship_to jsonb, shipping_method_snapshot jsonb,   -- snapshot also carries the preferred delivery day
  coupon_id uuid REFERENCES coupons, terms_version text, terms_accepted_at timestamptz,
  placed_at timestamptz NOT NULL DEFAULT now(), reservation_expires_at timestamptz, paid_at timestamptz, version integer NOT NULL DEFAULT 1,
  UNIQUE NULLS NOT DISTINCT (customer_id, idempotency_key),
  CONSTRAINT online_needs_customer CHECK (channel <> 'ONLINE' OR num_nulls(customer_id, ship_to, shipping_method_snapshot, terms_version, terms_accepted_at) = 0),
  CONSTRAINT staff_channel_needs_staff CHECK (channel = 'ONLINE' OR staff_id IS NOT NULL),
  CONSTRAINT pending_needs_expiry CHECK (status <> 'PENDING_PAYMENT' OR reservation_expires_at IS NOT NULL),
  CONSTRAINT totals_add_up CHECK (total_irr = items_gross_irr - product_discount_irr - coupon_discount_irr + shipping_irr + tax_irr),
  CHECK (status IN ('PENDING_PAYMENT','CANCELLED','EXPIRED','PAYMENT_REVIEW') OR paid_at IS NOT NULL)
);
CREATE INDEX ON orders (customer_id, placed_at DESC);
CREATE INDEX ON orders (status, placed_at);
CREATE INDEX orders_expiry ON orders (reservation_expires_at) WHERE status = 'PENDING_PAYMENT';
CREATE TABLE order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), order_id uuid NOT NULL REFERENCES orders ON DELETE RESTRICT,
  variant_id uuid NOT NULL REFERENCES product_variants ON DELETE RESTRICT,
  sku text NOT NULL, product_name text NOT NULL, color_name text NOT NULL, size_label text NOT NULL, image_key text,  -- snapshot
  qty integer NOT NULL CHECK (qty > 0), unit_compare_irr bigint NOT NULL, unit_price_irr bigint NOT NULL,
  line_coupon_irr bigint NOT NULL DEFAULT 0 CHECK (line_coupon_irr >= 0),   -- largest-remainder split of the coupon
  unit_cost_irr bigint CHECK (unit_cost_irr >= 0), promotion_id uuid REFERENCES promotions,  -- cost is copied at sale time: it cannot be rebuilt later
  line_total_irr bigint NOT NULL, UNIQUE (order_id, variant_id),
  CHECK (line_total_irr = unit_price_irr * qty - line_coupon_irr AND line_total_irr >= 0)
);
CREATE TABLE stock_reservations (
  order_id uuid REFERENCES orders, variant_id uuid REFERENCES product_variants, qty integer NOT NULL CHECK (qty > 0),
  status text NOT NULL DEFAULT 'HELD' CHECK (status IN ('HELD','CONSUMED','RELEASED')), expires_at timestamptz NOT NULL, PRIMARY KEY (order_id, variant_id)
);
CREATE TABLE order_status_history (id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, order_id uuid NOT NULL REFERENCES orders, from_status text, to_status text NOT NULL, actor_type text NOT NULL CHECK (actor_type IN ('CUSTOMER','STAFF','SYSTEM')), actor_id uuid, note text, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE coupon_redemptions (coupon_id uuid REFERENCES coupons, order_id uuid UNIQUE REFERENCES orders, customer_id uuid NOT NULL REFERENCES customers, released_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (coupon_id, order_id));
ALTER TABLE inventory_movements ADD FOREIGN KEY (order_id) REFERENCES orders;

-- ───────────── payments ─────────────
CREATE TABLE payment_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), order_id uuid NOT NULL REFERENCES orders ON DELETE RESTRICT,
  method text NOT NULL DEFAULT 'ONLINE' CHECK (method IN ('ONLINE','CARD_TERMINAL','CASH')), recorded_by uuid REFERENCES staff_users,
  provider text NOT NULL, amount_irr bigint NOT NULL CHECK (amount_irr > 0),
  status text NOT NULL DEFAULT 'CREATED' CHECK (status IN ('CREATED','REDIRECTED','VERIFYING','SUCCEEDED','FAILED','CANCELLED','UNKNOWN')),
  provider_token text, provider_reference text, masked_pan text CHECK (masked_pan !~ '[0-9]{7,}'),  -- a full PAN cannot be stored
  failure_code text, created_at timestamptz NOT NULL DEFAULT now(), verified_at timestamptz,
  UNIQUE (provider, provider_token), UNIQUE (provider, provider_reference),
  CHECK (status <> 'SUCCEEDED' OR verified_at IS NOT NULL),
  CONSTRAINT online_success_needs_reference CHECK (method <> 'ONLINE' OR status <> 'SUCCEEDED' OR provider_reference IS NOT NULL),
  CONSTRAINT online_never_by_staff CHECK ((method = 'ONLINE') = (recorded_by IS NULL))
);
CREATE UNIQUE INDEX one_success_per_order ON payment_attempts (order_id) WHERE status = 'SUCCEEDED' AND method = 'ONLINE';  -- in-store sales may be split between cash and card
CREATE TABLE payment_events (id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, attempt_id uuid REFERENCES payment_attempts, kind text NOT NULL, dedupe_key text NOT NULL UNIQUE, payload_redacted jsonb NOT NULL, received_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE refunds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), payment_attempt_id uuid NOT NULL REFERENCES payment_attempts, return_id uuid,
  amount_irr bigint NOT NULL CHECK (amount_irr > 0), method text NOT NULL CHECK (method IN ('PROVIDER_API','MANUAL_TRANSFER','CASH')),
  status text NOT NULL DEFAULT 'REQUESTED' CHECK (status IN ('REQUESTED','APPROVED','SENT','COMPLETED','FAILED','REJECTED')),
  reason text NOT NULL, requested_by uuid REFERENCES staff_users, approved_by uuid REFERENCES staff_users, provider_reference text, idempotency_key uuid NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(), completed_at timestamptz, CONSTRAINT four_eyes CHECK (approved_by IS NULL OR approved_by <> requested_by)
);
CREATE TABLE reconciliation_runs (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), provider text NOT NULL, business_date date NOT NULL, matched integer NOT NULL DEFAULT 0, mismatches jsonb NOT NULL DEFAULT '[]', created_at timestamptz NOT NULL DEFAULT now(), UNIQUE (provider, business_date));

-- ───────────── fulfilment + returns ─────────────
CREATE TABLE shipments (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), order_id uuid NOT NULL REFERENCES orders, method_id uuid NOT NULL REFERENCES shipping_methods, tracking_code text, status text NOT NULL DEFAULT 'READY' CHECK (status IN ('READY','HANDED_OVER','IN_TRANSIT','DELIVERED','FAILED','RETURNED')), handed_over_at timestamptz, delivered_at timestamptz);
CREATE TABLE returns (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), order_id uuid NOT NULL REFERENCES orders, customer_id uuid NOT NULL REFERENCES customers, kind text NOT NULL CHECK (kind IN ('REFUND','EXCHANGE')), status text NOT NULL DEFAULT 'REQUESTED' CHECK (status IN ('REQUESTED','APPROVED','REJECTED','IN_TRANSIT','RECEIVED','INSPECTED','CLOSED')), exchange_order_id uuid REFERENCES orders, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE return_items (return_id uuid REFERENCES returns ON DELETE CASCADE, order_item_id uuid REFERENCES order_items, qty integer NOT NULL CHECK (qty > 0), reason text NOT NULL, restock boolean, exchange_variant_id uuid REFERENCES product_variants, PRIMARY KEY (return_id, order_item_id));
ALTER TABLE refunds ADD FOREIGN KEY (return_id) REFERENCES returns;

-- ───────────── reviews, content, messaging, settings ─────────────
CREATE TABLE reviews (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), order_item_id uuid NOT NULL UNIQUE REFERENCES order_items, product_id uuid NOT NULL REFERENCES products, customer_id uuid NOT NULL REFERENCES customers, rating smallint NOT NULL CHECK (rating BETWEEN 1 AND 5), body text CHECK (char_length(body) <= 2000), status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','APPROVED','REJECTED')), staff_reply text, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE content_entries (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), kind text NOT NULL CHECK (kind IN ('HOME','PAGE','FAQ','MENU','ANNOUNCEMENT','SITE_IDENTITY')), key text NOT NULL, published_version_id uuid, archived_at timestamptz, UNIQUE (kind, key));
CREATE TABLE content_versions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), entry_id uuid NOT NULL REFERENCES content_entries ON DELETE CASCADE, version integer NOT NULL, body jsonb NOT NULL, seo jsonb NOT NULL DEFAULT '{}', publish_at timestamptz, created_by uuid REFERENCES staff_users, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE (entry_id, version));
ALTER TABLE content_entries ADD FOREIGN KEY (published_version_id) REFERENCES content_versions;
CREATE TABLE contact_messages (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL, contact text NOT NULL, subject text NOT NULL, body text NOT NULL, status text NOT NULL DEFAULT 'NEW', created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE notification_templates (code text PRIMARY KEY, channel text NOT NULL CHECK (channel IN ('SMS','EMAIL')), provider_template_id text, body text NOT NULL, is_active boolean NOT NULL DEFAULT true);
CREATE TABLE notifications (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), template_code text NOT NULL REFERENCES notification_templates, customer_id uuid REFERENCES customers, dedupe_key text NOT NULL UNIQUE, status text NOT NULL DEFAULT 'QUEUED' CHECK (status IN ('QUEUED','SENT','DELIVERED','FAILED')), attempts integer NOT NULL DEFAULT 0, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE store_settings (key text PRIMARY KEY, value jsonb NOT NULL, version integer NOT NULL DEFAULT 1, updated_by uuid REFERENCES staff_users, updated_at timestamptz NOT NULL DEFAULT now());

-- ───────────── reliability + audit ─────────────
CREATE TABLE data_jobs (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), kind text NOT NULL CHECK (kind IN ('IMPORT_PRODUCTS','IMPORT_STOCK','IMPORT_COUNT','EXPORT')), status text NOT NULL DEFAULT 'UPLOADED' CHECK (status IN ('UPLOADED','CHECKED','RUNNING','DONE','FAILED','CANCELLED')), params jsonb NOT NULL DEFAULT '{}', file_key text, file_sha256 bytea, rows_ok integer, rows_failed integer, row_errors jsonb NOT NULL DEFAULT '[]', created_by uuid NOT NULL REFERENCES staff_users, created_at timestamptz NOT NULL DEFAULT now(), finished_at timestamptz, expires_at timestamptz);
-- Background jobs live in the pgboss schema, made by its installer (ADR 0004). No outbox table is needed.
CREATE TABLE audit_logs (id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, staff_id uuid REFERENCES staff_users, action text NOT NULL, entity_type text NOT NULL, entity_id text NOT NULL, before jsonb, after jsonb, request_id text NOT NULL, ip inet, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX ON audit_logs (entity_type, entity_id, id DESC);
CREATE TABLE security_events (id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, kind text NOT NULL, severity text NOT NULL CHECK (severity IN ('INFO','WARNING','CRITICAL')), subject_type text, subject_id text, ip inet, details jsonb NOT NULL DEFAULT '{}', created_at timestamptz NOT NULL DEFAULT now());

-- ───────────── purchasing + expenses (release 1.0 since 2026-12-26) ─────────────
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
ALTER TABLE inventory_movements ADD CONSTRAINT receipt_has_cost CHECK (purchase_id IS NULL OR (delta > 0 AND reason = 'RECEIPT' AND unit_cost_irr IS NOT NULL));  -- landed cost: price + share of freight
CREATE TABLE expenses (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), category text NOT NULL CHECK (category IN ('RENT','SALARY','PACKAGING','SHIPPING','ADVERTISING','FEES','UTILITIES','OTHER')), amount_irr bigint NOT NULL CHECK (amount_irr > 0), spent_on date NOT NULL, description text NOT NULL, receipt_key text, created_by uuid NOT NULL REFERENCES staff_users, created_at timestamptz NOT NULL DEFAULT now(), voided_at timestamptz);
CREATE INDEX ON expenses (spent_on) WHERE voided_at IS NULL;

-- Append-only tables, and frozen money on orders: enforced by the database, not only by the app.
CREATE FUNCTION forbid_change() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION '% is append-only', TG_TABLE_NAME; END $$;
CREATE TRIGGER audit_append_only BEFORE UPDATE OR DELETE ON audit_logs FOR EACH ROW EXECUTE FUNCTION forbid_change();
CREATE TRIGGER prices_append_only BEFORE UPDATE OR DELETE ON price_history FOR EACH ROW EXECUTE FUNCTION forbid_change();
CREATE TRIGGER movements_append_only BEFORE UPDATE OR DELETE ON inventory_movements FOR EACH ROW EXECUTE FUNCTION forbid_change();
CREATE TRIGGER prices_no_truncate BEFORE TRUNCATE ON price_history FOR EACH STATEMENT EXECUTE FUNCTION forbid_change();
CREATE TRIGGER movements_no_truncate BEFORE TRUNCATE ON inventory_movements FOR EACH STATEMENT EXECUTE FUNCTION forbid_change();
CREATE TRIGGER history_append_only BEFORE UPDATE OR DELETE ON order_status_history FOR EACH ROW EXECUTE FUNCTION forbid_change();
CREATE TRIGGER items_frozen BEFORE UPDATE OR DELETE ON order_items FOR EACH ROW EXECUTE FUNCTION forbid_change();
CREATE FUNCTION freeze_order_money() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
  IF (NEW.customer_id, NEW.items_gross_irr, NEW.product_discount_irr, NEW.coupon_discount_irr, NEW.shipping_irr, NEW.tax_irr, NEW.total_irr, NEW.ship_to)
     IS DISTINCT FROM (OLD.customer_id, OLD.items_gross_irr, OLD.product_discount_irr, OLD.coupon_discount_irr, OLD.shipping_irr, OLD.tax_irr, OLD.total_irr, OLD.ship_to)
  THEN RAISE EXCEPTION 'order totals and snapshot are immutable'; END IF; RETURN NEW; END $$;
CREATE TRIGGER orders_money_frozen BEFORE UPDATE ON orders FOR EACH ROW EXECUTE FUNCTION freeze_order_money();

-- ───────────── engineering review (2026-12-26) ─────────────
-- Indexes on foreign keys that are used in lists, joins or cascades. "Who did it" columns are left without one on purpose.
CREATE INDEX ON categories (parent_id);                       CREATE INDEX ON collection_products (product_id);
CREATE INDEX ON product_filter_values (filter_value_id);      CREATE INDEX ON product_media (media_id);
CREATE INDEX ON products (primary_category_id);               CREATE INDEX ON price_history (variant_id, id DESC);
CREATE INDEX ON promotions (collection_id);                   CREATE INDEX ON stock_reservations (variant_id);
CREATE INDEX ON inventory_movements (order_id) WHERE order_id IS NOT NULL;
CREATE INDEX ON products (brand_id) WHERE brand_id IS NOT NULL; CREATE INDEX ON products (size_system_id); CREATE INDEX ON size_systems (brand_id) WHERE brand_id IS NOT NULL;
CREATE INDEX ON product_variants (size_id); CREATE INDEX ON stocktake_lines (variant_id);
CREATE INDEX ON inventory_movements (purchase_id) WHERE purchase_id IS NOT NULL;
CREATE INDEX ON purchase_items (variant_id);                  CREATE INDEX ON order_items (variant_id);
CREATE INDEX ON order_status_history (order_id, id);          CREATE INDEX ON payment_events (attempt_id);
CREATE INDEX ON refunds (payment_attempt_id);                 CREATE INDEX ON returns (order_id);
CREATE INDEX ON returns (customer_id);                        CREATE INDEX ON return_items (order_item_id);
CREATE INDEX ON shipments (order_id);                         CREATE INDEX ON shipping_rates (method_id);
CREATE INDEX ON reviews (product_id);                         CREATE INDEX ON notifications (customer_id, created_at DESC);
CREATE INDEX ON staff_sessions (staff_id) WHERE revoked_at IS NULL;
CREATE INDEX ON cart_items (variant_id);                      CREATE INDEX ON wishlist_items (product_id);

-- Last change, only where a stuck state must be found or a stale copy detected. Elsewhere audit_logs has the answer.
ALTER TABLE payment_attempts ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE refunds          ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE returns          ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE shipments        ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE purchases        ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE product_variants ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now();

-- Why a session ended: separates an ordinary sign-out from the reuse of a revoked token.
ALTER TABLE customer_sessions ADD COLUMN revoked_reason text CHECK (revoked_reason IN ('LOGOUT','LOGOUT_ALL','EXPIRED','ROTATED','BLOCKED','PHONE_CHANGED'));
ALTER TABLE staff_sessions    ADD COLUMN revoked_reason text CHECK (revoked_reason IN ('LOGOUT','LOGOUT_ALL','EXPIRED','ROTATED','SUSPENDED','ROLE_CHANGED','PASSWORD_CHANGED'));

-- Retry without sending twice: dedupe_key is unique, and UNKNOWN is never retried automatically.
ALTER TABLE notifications DROP CONSTRAINT notifications_status_check;
ALTER TABLE notifications ADD CONSTRAINT notifications_status_check CHECK (status IN ('QUEUED','SENDING','SENT','DELIVERED','FAILED','UNKNOWN','EXPIRED'));
ALTER TABLE notifications ADD COLUMN provider_message_id text, ADD COLUMN last_error_code text, ADD COLUMN next_attempt_at timestamptz, ADD COLUMN expires_at timestamptz, ADD COLUMN sent_at timestamptz;
CREATE INDEX notifications_due ON notifications (next_attempt_at) WHERE status = 'QUEUED';
