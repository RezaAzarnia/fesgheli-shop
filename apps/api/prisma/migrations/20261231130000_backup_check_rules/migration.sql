-- Write the two whole-toman checks with BETWEEN at the end so a restored backup matches letter for letter (same reason as 20261231030000_shipping_price_rules).
ALTER TABLE coupons
  DROP CONSTRAINT coupons_amount_irr_check,
  ADD CONSTRAINT coupons_amount_irr_check CHECK (amount_irr % 10 = 0 AND amount_irr BETWEEN 10 AND 999999999990);

ALTER TABLE refunds
  DROP CONSTRAINT refunds_amount_irr_check,
  ADD CONSTRAINT refunds_amount_irr_check CHECK (amount_irr % 10 = 0 AND amount_irr BETWEEN 10 AND 999999999990);
