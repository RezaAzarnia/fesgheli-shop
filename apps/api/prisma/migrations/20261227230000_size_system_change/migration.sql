-- A garment came in with sizes by age, but its label says 40: the sizes of a product may be replaced by those of another system,
-- as long as it was never published. Later somebody may have bought it by the old size.
ALTER TABLE product_variants DROP CONSTRAINT system_of_the_product,
  ADD CONSTRAINT system_of_the_product FOREIGN KEY (product_id, size_system_id) REFERENCES products (id, size_system_id) ON DELETE RESTRICT ON UPDATE NO ACTION DEFERRABLE INITIALLY IMMEDIATE;
CREATE FUNCTION size_is_fixed_once_published() RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog, public, pg_temp AS $$ BEGIN
  IF (SELECT published_at FROM public.products WHERE id = NEW.product_id) IS NOT NULL THEN
    RAISE EXCEPTION 'the sizes of a product that was published are fixed' USING ERRCODE = 'check_violation', CONSTRAINT = 'size_is_fixed_once_published';
  END IF; RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION size_is_fixed_once_published() FROM PUBLIC;
CREATE TRIGGER variants_size_is_fixed BEFORE UPDATE OF size_id, size_system_id ON product_variants FOR EACH ROW EXECUTE FUNCTION size_is_fixed_once_published();
GRANT UPDATE (size_id, size_system_id) ON product_variants TO fesgheli_runtime;
