-- The same two rules, written so that a restored backup has them letter for letter: PostgreSQL drops the brackets of
-- "(a AND b) AND c", which is what "x BETWEEN a AND b AND c" becomes. With BETWEEN at the end nothing is rewritten.
ALTER TABLE shipping_methods
  DROP CONSTRAINT shipping_methods_price_irr_check, DROP CONSTRAINT shipping_methods_free_over_irr_check,
  ADD CONSTRAINT shipping_methods_price_irr_check CHECK (price_irr % 10 = 0 AND price_irr BETWEEN 0 AND 999999999999),
  ADD CONSTRAINT shipping_methods_free_over_irr_check CHECK (free_over_irr % 10 = 0 AND free_over_irr BETWEEN 10 AND 999999999999);
