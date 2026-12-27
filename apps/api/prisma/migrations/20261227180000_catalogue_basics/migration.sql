-- Base lists of the catalogue: docs/modules/catalog-basics.md.
-- Names are Persian and tidy: no Arabic letters, no tatweel, no spaces at the ends or doubled.
CREATE FUNCTION is_clean_name(t text, longest integer) RETURNS boolean LANGUAGE sql IMMUTABLE PARALLEL SAFE SET search_path = pg_catalog AS $$
  SELECT length(t) BETWEEN 1 AND longest AND t = btrim(t) AND t !~ '[\u064A\u0649\u0643\u0640[:cntrl:]]' AND t !~ '\s\s' $$;

CREATE TABLE brands (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND length(slug) <= 60),
  name text NOT NULL UNIQUE CHECK (is_clean_name(name, 80)),
  is_active boolean NOT NULL DEFAULT true, version integer NOT NULL DEFAULT 1
);
CREATE TABLE colors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE CHECK (code ~ '^[A-Z0-9]{2,6}$'),
  name text NOT NULL UNIQUE CHECK (is_clean_name(name, 60)),
  hex text NOT NULL CHECK (hex ~ '^#[0-9A-F]{6}$'),
  family text NOT NULL CHECK (is_clean_name(family, 40)),
  sort_order integer NOT NULL, is_active boolean NOT NULL DEFAULT true, version integer NOT NULL DEFAULT 1
);
CREATE TABLE size_guides (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE CHECK (is_clean_name(name, 80)),
  columns jsonb NOT NULL CHECK (jsonb_typeof(columns) = 'array' AND jsonb_array_length(columns) BETWEEN 1 AND 10),
  rows jsonb NOT NULL CHECK (jsonb_typeof(rows) = 'array' AND jsonb_array_length(rows) BETWEEN 1 AND 40),
  note text CHECK (length(note) BETWEEN 1 AND 500),
  is_active boolean NOT NULL DEFAULT true, version integer NOT NULL DEFAULT 1
);
-- One way of naming sizes. With a brand: only for goods of that brand.
CREATE TABLE size_systems (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE CHECK (is_clean_name(name, 80)),
  kind text NOT NULL CHECK (kind IN ('AGE','NUMBER','TEXT','HEIGHT','FREE')),
  brand_id uuid REFERENCES brands ON DELETE RESTRICT ON UPDATE NO ACTION,
  size_guide_id uuid REFERENCES size_guides ON DELETE RESTRICT ON UPDATE NO ACTION,
  sort_order integer NOT NULL, is_active boolean NOT NULL DEFAULT true, version integer NOT NULL DEFAULT 1
);
CREATE TABLE sizes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  system_id uuid NOT NULL REFERENCES size_systems ON DELETE RESTRICT ON UPDATE NO ACTION,
  code text NOT NULL CHECK (code ~ '^[A-Z0-9]{1,8}$'),
  label text NOT NULL CHECK (is_clean_name(label, 40)),
  min_age_months integer, max_age_months integer, min_height_cm integer, max_height_cm integer,
  sort_order integer NOT NULL, is_active boolean NOT NULL DEFAULT true, version integer NOT NULL DEFAULT 1,
  UNIQUE (system_id, code), UNIQUE (system_id, label), UNIQUE (id, system_id),
  CONSTRAINT size_age_range CHECK ((min_age_months IS NULL) = (max_age_months IS NULL) AND min_age_months >= 0 AND max_age_months > min_age_months AND max_age_months <= 216),
  CONSTRAINT size_height_range CHECK ((min_height_cm IS NULL) = (max_height_cm IS NULL) AND min_height_cm > 0 AND max_height_cm >= min_height_cm AND max_height_cm <= 220)
);
CREATE TABLE filter_values (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_code text NOT NULL CHECK (group_code IN ('FABRIC','SEASON','OCCASION')),
  code text NOT NULL CHECK (code ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND length(code) <= 40),
  label text NOT NULL CHECK (is_clean_name(label, 60)),
  sort_order integer NOT NULL, is_active boolean NOT NULL DEFAULT true, version integer NOT NULL DEFAULT 1,
  UNIQUE (group_code, code), UNIQUE (group_code, label)
);
CREATE TABLE categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_id uuid REFERENCES categories ON DELETE RESTRICT ON UPDATE NO ACTION,
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND length(slug) <= 60),
  name text NOT NULL CHECK (is_clean_name(name, 80)),
  seo_title text CHECK (length(seo_title) BETWEEN 1 AND 120), seo_description text CHECK (length(seo_description) BETWEEN 1 AND 300),
  sort_order integer NOT NULL, is_visible boolean NOT NULL DEFAULT true, version integer NOT NULL DEFAULT 1
);
CREATE UNIQUE INDEX categories_parent_id_name_key ON categories (parent_id, name) NULLS NOT DISTINCT;

-- Two levels at most. The lock makes two moves wait for each other; each query below then sees what the first one saved.
CREATE FUNCTION category_two_levels() RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog, public, pg_temp AS $$ BEGIN
  IF NEW.parent_id IS NULL THEN RETURN NEW; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('catalog-category'));
  IF NEW.parent_id = NEW.id OR EXISTS (SELECT 1 FROM categories WHERE id = NEW.parent_id AND parent_id IS NOT NULL) OR EXISTS (SELECT 1 FROM categories WHERE parent_id = NEW.id) THEN
    RAISE EXCEPTION 'categories have two levels at most' USING ERRCODE = 'check_violation', CONSTRAINT = 'category_two_levels';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER category_two_levels BEFORE INSERT OR UPDATE OF parent_id ON categories FOR EACH ROW EXECUTE FUNCTION category_two_levels();
REVOKE ALL ON FUNCTION category_two_levels(), is_clean_name(text, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION is_clean_name(text, integer) TO fesgheli_runtime;

-- Nothing is deleted; slugs, codes and the kind of a system are not changed: other things point at them.
GRANT SELECT, INSERT ON brands, colors, size_guides, size_systems, sizes, filter_values, categories TO fesgheli_runtime;
GRANT UPDATE (name, is_active, version) ON brands TO fesgheli_runtime;
GRANT UPDATE (name, hex, family, sort_order, is_active, version) ON colors TO fesgheli_runtime;
GRANT UPDATE (name, columns, rows, note, is_active, version) ON size_guides TO fesgheli_runtime;
GRANT UPDATE (name, size_guide_id, sort_order, is_active, version) ON size_systems TO fesgheli_runtime;
GRANT UPDATE (label, min_age_months, max_age_months, min_height_cm, max_height_cm, sort_order, is_active, version) ON sizes TO fesgheli_runtime;
GRANT UPDATE (label, sort_order, is_active, version) ON filter_values TO fesgheli_runtime;
GRANT UPDATE (parent_id, name, seo_title, seo_description, sort_order, is_visible, version) ON categories TO fesgheli_runtime;

-- Buying prices are written by the owner and by finance only (D-39).
INSERT INTO role_permissions(role_code, permission_code) VALUES ('finance', 'costs.write') ON CONFLICT DO NOTHING;
