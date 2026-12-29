-- Search: ADR 0013, docs/modules/shop-catalogue.md. The program writes both texts with one function, src/search/fold.ts.
ALTER TABLE products
  ADD COLUMN search_extra text CHECK (is_clean_name(search_extra, 300)),   -- other words customers use for it
  ADD COLUMN search_name text NOT NULL DEFAULT '',
  ADD COLUMN search_text text NOT NULL DEFAULT '';
GRANT UPDATE (search_extra, search_name, search_text) ON products TO fesgheli_runtime;
-- What the shop asks for first: published goods, the newest at the top.
CREATE INDEX products_newest_idx ON products (published_at DESC, number DESC) WHERE status = 'PUBLISHED';
