-- Every list of the shop asks which goods have a variant for sale. From this index alone, without reading the variants.
CREATE INDEX product_variants_active_idx ON product_variants (product_id) WHERE is_active;
