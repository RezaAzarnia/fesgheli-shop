-- Pictures, publishing, old addresses: docs/modules/media.md.
CREATE TABLE media_assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),   -- the key of every file is made from it (ADR 0011)
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','READY','FAILED')),
  failure text CHECK (failure IN ('NOT_AN_IMAGE','TOO_LARGE','NOT_PROCESSED')),
  mime text NOT NULL CHECK (mime IN ('image/jpeg','image/png','image/webp')), bytes integer NOT NULL CHECK (bytes > 0),   -- of the uploaded file
  width integer CHECK (width BETWEEN 1 AND 2400), height integer CHECK (height BETWEEN 1 AND 12000),   -- of the master
  widths integer[] NOT NULL DEFAULT '{}',   -- the smaller files beside the master
  uploaded_by uuid REFERENCES staff_users ON DELETE RESTRICT ON UPDATE NO ACTION, created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ready_has_a_size CHECK ((status = 'READY') = (width IS NOT NULL) AND (width IS NULL) = (height IS NULL)),
  CONSTRAINT failed_has_a_reason CHECK ((status = 'FAILED') = (failure IS NOT NULL))
);
CREATE INDEX media_assets_created_at_idx ON media_assets (created_at);
CREATE TABLE product_media (
  product_id uuid NOT NULL REFERENCES products ON DELETE RESTRICT ON UPDATE NO ACTION,
  media_id uuid NOT NULL REFERENCES media_assets ON DELETE RESTRICT ON UPDATE NO ACTION,
  color_id uuid REFERENCES colors ON DELETE RESTRICT ON UPDATE NO ACTION,
  alt_text text CHECK (is_clean_name(alt_text, 160)), sort_order integer NOT NULL,
  PRIMARY KEY (product_id, media_id)
);
CREATE INDEX product_media_media_id_idx ON product_media (media_id);
CREATE TABLE url_redirects (
  from_path text PRIMARY KEY CHECK (from_path ~ '^/[a-z0-9/-]+$'), to_path text NOT NULL CHECK (to_path ~ '^/[a-z0-9/-]+$'),   -- never another site
  created_at timestamptz NOT NULL DEFAULT now(), CONSTRAINT leads_elsewhere CHECK (from_path <> to_path)
);
CREATE INDEX url_redirects_to_path_idx ON url_redirects (to_path);
-- Imported products wait until someone has looked at the garment (D-28).
ALTER TABLE products ADD COLUMN size_checked boolean NOT NULL DEFAULT true, ADD CONSTRAINT published_size_is_checked CHECK (status <> 'PUBLISHED' OR size_checked), ADD CONSTRAINT published_has_a_category CHECK (status <> 'PUBLISHED' OR primary_category_id IS NOT NULL);

GRANT SELECT, INSERT, DELETE ON media_assets, product_media, url_redirects TO fesgheli_runtime;
GRANT UPDATE (status, failure, width, height, widths) ON media_assets TO fesgheli_runtime;
GRANT UPDATE (to_path) ON url_redirects TO fesgheli_runtime;
GRANT UPDATE (published_at, size_checked) ON products TO fesgheli_runtime;
