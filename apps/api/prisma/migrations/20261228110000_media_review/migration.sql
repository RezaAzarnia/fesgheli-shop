-- Findings of the review of package 3: docs/modules/media.md.
-- A picture may be deleted a day after its last use, not a day after it was uploaded: who takes it off by mistake can put it back.
ALTER TABLE media_assets ADD COLUMN unused_since timestamptz NOT NULL DEFAULT now();
CREATE FUNCTION media_is_let_go() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$ BEGIN
  UPDATE public.media_assets SET unused_since = now() WHERE id = OLD.media_id; RETURN NULL;
END $$;
CREATE TRIGGER product_media_let_go AFTER DELETE ON product_media FOR EACH ROW EXECUTE FUNCTION media_is_let_go();
-- The day of the first publication stays: the rule that sizes are fixed from then on depends on it.
CREATE FUNCTION first_publication_stays() RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog, public, pg_temp AS $$ BEGIN
  RAISE EXCEPTION 'the date of the first publication cannot be changed' USING ERRCODE = 'check_violation', CONSTRAINT = 'first_publication_stays';
END $$;
CREATE TRIGGER products_first_publication_stays BEFORE UPDATE OF published_at ON products FOR EACH ROW
  WHEN (OLD.published_at IS NOT NULL AND NEW.published_at IS DISTINCT FROM OLD.published_at) EXECUTE FUNCTION first_publication_stays();
REVOKE ALL ON FUNCTION media_is_let_go(), first_publication_stays() FROM PUBLIC;
