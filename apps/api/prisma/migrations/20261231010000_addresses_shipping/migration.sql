-- Addresses of customers and the ways to send. docs/modules/orders.md
-- The 31 provinces; towns are written by the customer (ADR 0017, 10), so "cities" stays empty.
INSERT INTO provinces (id, name) SELECT n, name FROM unnest(ARRAY['آذربایجان شرقی','آذربایجان غربی','اردبیل','اصفهان','البرز','ایلام','بوشهر','تهران','چهارمحال و بختیاری','خراسان جنوبی','خراسان رضوی','خراسان شمالی','خوزستان','زنجان','سمنان','سیستان و بلوچستان','فارس','قزوین','قم','کردستان','کرمان','کرمانشاه','کهگیلویه و بویراحمد','گلستان','گیلان','لرستان','مازندران','مرکزی','هرمزگان','همدان','یزد']) WITH ORDINALITY p(name, n) ON CONFLICT DO NOTHING;

CREATE TABLE customer_addresses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), customer_id uuid NOT NULL REFERENCES customers ON DELETE CASCADE ON UPDATE NO ACTION,
  title text NOT NULL CHECK (length(title) BETWEEN 1 AND 40), recipient text NOT NULL CHECK (length(recipient) BETWEEN 3 AND 80), phone text NOT NULL CHECK (phone ~ '^\+989[0-9]{9}$'),
  province text NOT NULL REFERENCES provinces (name) ON DELETE RESTRICT ON UPDATE CASCADE, city text NOT NULL CHECK (length(city) BETWEEN 2 AND 60),
  street text NOT NULL CHECK (length(street) BETWEEN 8 AND 300), postal_code text NOT NULL CHECK (postal_code ~ '^[0-9]{10}$'), note text CHECK (length(note) BETWEEN 1 AND 200),
  lat double precision CHECK (lat BETWEEN 24 AND 40.5), lng double precision CHECK (lng BETWEEN 43.5 AND 64), is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT both_coordinates CHECK ((lat IS NULL) = (lng IS NULL))
);
CREATE INDEX customer_addresses_customer_id_idx ON customer_addresses (customer_id);
CREATE UNIQUE INDEX one_default_address ON customer_addresses (customer_id) WHERE is_default;

CREATE TABLE shipping_methods (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL UNIQUE CHECK (length(name) BETWEEN 2 AND 60), note text CHECK (length(note) BETWEEN 1 AND 150),
  price_irr bigint NOT NULL CHECK (price_irr BETWEEN 0 AND 999999999999 AND price_irr % 10 = 0), free_over_irr bigint CHECK (free_over_irr BETWEEN 10 AND 999999999999 AND free_over_irr % 10 = 0),
  province text REFERENCES provinces (name) ON DELETE RESTRICT ON UPDATE CASCADE, city text CHECK (length(city) BETWEEN 2 AND 60),
  sort_order integer NOT NULL DEFAULT 0, is_active boolean NOT NULL DEFAULT true, version integer NOT NULL DEFAULT 1,
  CONSTRAINT city_of_a_province CHECK (city IS NULL OR province IS NOT NULL)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON customer_addresses TO fesgheli_runtime;
GRANT SELECT, INSERT ON shipping_methods TO fesgheli_runtime;
GRANT UPDATE (name, note, price_irr, free_over_irr, province, city, sort_order, is_active, version) ON shipping_methods TO fesgheli_runtime;
