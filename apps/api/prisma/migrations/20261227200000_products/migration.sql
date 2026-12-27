-- Products, variants, prices, collections: docs/modules/products.md.
CREATE TABLE products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  number integer GENERATED ALWAYS AS IDENTITY (START WITH 101) UNIQUE,   -- part of the automatic SKU
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND length(slug) <= 100),
  name text NOT NULL CHECK (is_clean_name(name, 120)),
  subtitle text CHECK (is_clean_name(subtitle, 160)),
  description text CHECK (length(description) BETWEEN 1 AND 5000),
  status text NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','PUBLISHED','ARCHIVED')),
  published_at timestamptz,
  primary_category_id uuid,
  brand_id uuid REFERENCES brands ON DELETE RESTRICT ON UPDATE NO ACTION,
  gender text CHECK (gender IN ('GIRLS','BOYS','UNISEX')),
  size_system_id uuid REFERENCES size_systems ON DELETE RESTRICT ON UPDATE NO ACTION,
  size_guide_id uuid REFERENCES size_guides ON DELETE RESTRICT ON UPDATE NO ACTION,
  specs jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(specs) = 'array' AND jsonb_array_length(specs) <= 30),
  seo_title text CHECK (length(seo_title) BETWEEN 1 AND 120), seo_description text CHECK (length(seo_description) BETWEEN 1 AND 300),
  version integer NOT NULL DEFAULT 1, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, size_system_id),
  CONSTRAINT published_has_a_date CHECK (status <> 'PUBLISHED' OR published_at IS NOT NULL)
);
CREATE INDEX products_brand_id_idx ON products (brand_id);
CREATE TABLE product_categories (
  product_id uuid NOT NULL REFERENCES products ON DELETE RESTRICT ON UPDATE NO ACTION,
  category_id uuid NOT NULL REFERENCES categories ON DELETE RESTRICT ON UPDATE NO ACTION,
  PRIMARY KEY (product_id, category_id)
);
CREATE INDEX product_categories_category_id_idx ON product_categories (category_id);
-- The main category is one of the product's categories, so every question about categories looks in one place.
ALTER TABLE products ADD CONSTRAINT main_category_is_one_of_them FOREIGN KEY (id, primary_category_id) REFERENCES product_categories (product_id, category_id) ON DELETE NO ACTION ON UPDATE NO ACTION;
CREATE TABLE product_filter_values (
  product_id uuid NOT NULL REFERENCES products ON DELETE RESTRICT ON UPDATE NO ACTION,
  filter_value_id uuid NOT NULL REFERENCES filter_values ON DELETE RESTRICT ON UPDATE NO ACTION,
  PRIMARY KEY (product_id, filter_value_id)
);
CREATE INDEX product_filter_values_filter_value_id_idx ON product_filter_values (filter_value_id);

CREATE TABLE product_variants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL,
  color_id uuid NOT NULL REFERENCES colors ON DELETE RESTRICT ON UPDATE NO ACTION,
  size_id uuid NOT NULL, size_system_id uuid NOT NULL,
  sku text NOT NULL UNIQUE CHECK (sku ~ '^[A-Z0-9][A-Z0-9._/-]{1,39}$'),
  barcode text UNIQUE CHECK (barcode ~ '^[0-9A-Z-]{4,32}$'),
  price_irr bigint NOT NULL CHECK (price_irr > 0 AND price_irr % 10 = 0 AND price_irr <= 100000000000),
  compare_at_irr bigint CHECK (compare_at_irr > price_irr AND compare_at_irr % 10 = 0 AND compare_at_irr <= 100000000000),
  cost_irr bigint CHECK (cost_irr >= 0 AND cost_irr <= 100000000000),   -- NULL = unknown, never treated as 0
  weight_g integer CHECK (weight_g BETWEEN 1 AND 50000),
  is_active boolean NOT NULL DEFAULT true, version integer NOT NULL DEFAULT 1,
  UNIQUE (product_id, color_id, size_id),
  CONSTRAINT size_of_the_system FOREIGN KEY (size_id, size_system_id) REFERENCES sizes (id, system_id) ON DELETE RESTRICT ON UPDATE NO ACTION,
  CONSTRAINT system_of_the_product FOREIGN KEY (product_id, size_system_id) REFERENCES products (id, size_system_id) ON DELETE RESTRICT ON UPDATE NO ACTION
);
CREATE INDEX product_variants_size_id_idx ON product_variants (size_id);

CREATE TABLE price_history (
  id bigserial PRIMARY KEY, variant_id uuid NOT NULL REFERENCES product_variants ON DELETE RESTRICT ON UPDATE NO ACTION,
  price_irr bigint NOT NULL, compare_at_irr bigint, cost_irr bigint,
  reason text NOT NULL CHECK (reason IN ('MANUAL','BULK','IMPORT','PURCHASE')),
  changed_by uuid REFERENCES staff_users ON DELETE RESTRICT ON UPDATE NO ACTION, changed_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX price_history_variant_id_id_idx ON price_history (variant_id, id DESC);
CREATE TRIGGER price_history_append_only BEFORE UPDATE OR DELETE ON price_history FOR EACH ROW EXECUTE FUNCTION forbid_change();
CREATE TRIGGER price_history_no_truncate BEFORE TRUNCATE ON price_history FOR EACH STATEMENT EXECUTE FUNCTION forbid_change();
-- Runs with the rights of its owner: the application itself cannot write the history. Person and reason come from the transaction.
CREATE FUNCTION remember_price() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$ BEGIN
  IF TG_OP = 'INSERT' OR (NEW.price_irr, NEW.compare_at_irr, NEW.cost_irr) IS DISTINCT FROM (OLD.price_irr, OLD.compare_at_irr, OLD.cost_irr) THEN
    INSERT INTO public.price_history (variant_id, price_irr, compare_at_irr, cost_irr, reason, changed_by) VALUES (NEW.id, NEW.price_irr, NEW.compare_at_irr, NEW.cost_irr,
      coalesce(nullif(current_setting('fesgheli.reason', true), ''), 'MANUAL'), nullif(current_setting('fesgheli.staff_id', true), '')::uuid);
  END IF; RETURN NULL;
END $$;
CREATE TRIGGER variants_remember_price AFTER INSERT OR UPDATE ON product_variants FOR EACH ROW EXECUTE FUNCTION remember_price();
REVOKE ALL ON FUNCTION remember_price() FROM PUBLIC;

CREATE TABLE collections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND length(slug) <= 60),
  name text NOT NULL UNIQUE CHECK (is_clean_name(name, 80)),
  status text NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','PUBLISHED','ARCHIVED')),
  starts_at timestamptz, ends_at timestamptz CHECK (ends_at > starts_at),
  is_automatic boolean NOT NULL,
  gender text CHECK (gender IN ('GIRLS','BOYS','UNISEX')), min_age_months integer CHECK (min_age_months >= 0), max_age_months integer CHECK (max_age_months <= 216),
  brand_id uuid REFERENCES brands ON DELETE RESTRICT ON UPDATE NO ACTION, category_id uuid REFERENCES categories ON DELETE RESTRICT ON UPDATE NO ACTION,
  seo_title text CHECK (length(seo_title) BETWEEN 1 AND 120), seo_description text CHECK (length(seo_description) BETWEEN 1 AND 300),
  version integer NOT NULL DEFAULT 1, UNIQUE (id, is_automatic),
  CONSTRAINT collection_age_range CHECK ((min_age_months IS NULL) = (max_age_months IS NULL) AND max_age_months > min_age_months),
  CONSTRAINT rules_only_if_automatic CHECK (is_automatic OR num_nonnulls(gender, min_age_months, brand_id, category_id) = 0)
);
-- "is_automatic" is repeated so that the database itself keeps goods out of automatic collections and rules out of hand-made ones.
CREATE TABLE collection_products (
  collection_id uuid NOT NULL, is_automatic boolean NOT NULL DEFAULT false CHECK (NOT is_automatic),
  product_id uuid NOT NULL REFERENCES products ON DELETE RESTRICT ON UPDATE NO ACTION, sort_order integer NOT NULL, PRIMARY KEY (collection_id, product_id),
  FOREIGN KEY (collection_id, is_automatic) REFERENCES collections (id, is_automatic) ON DELETE RESTRICT ON UPDATE NO ACTION
);
CREATE INDEX collection_products_product_id_idx ON collection_products (product_id);
CREATE TABLE collection_filter_values (
  collection_id uuid NOT NULL, is_automatic boolean NOT NULL DEFAULT true CHECK (is_automatic),
  filter_value_id uuid NOT NULL REFERENCES filter_values ON DELETE RESTRICT ON UPDATE NO ACTION, PRIMARY KEY (collection_id, filter_value_id),
  FOREIGN KEY (collection_id, is_automatic) REFERENCES collections (id, is_automatic) ON DELETE RESTRICT ON UPDATE NO ACTION
);

-- No DELETE except on pure links. Number, variant colour and size, and the kind of a collection have no right to change.
GRANT SELECT, INSERT ON products, product_variants, collections TO fesgheli_runtime;
GRANT UPDATE (slug, name, subtitle, description, status, primary_category_id, brand_id, gender, size_system_id, size_guide_id, specs, seo_title, seo_description, version, updated_at) ON products TO fesgheli_runtime;
GRANT UPDATE (sku, barcode, price_irr, compare_at_irr, cost_irr, weight_g, is_active, version) ON product_variants TO fesgheli_runtime;
GRANT UPDATE (name, status, starts_at, ends_at, gender, min_age_months, max_age_months, brand_id, category_id, seo_title, seo_description, version) ON collections TO fesgheli_runtime;
GRANT SELECT, INSERT, DELETE ON product_categories, product_filter_values, collection_products, collection_filter_values TO fesgheli_runtime;
GRANT SELECT ON price_history TO fesgheli_runtime;
