-- A count that finds no difference writes no movement; that somebody has looked is remembered here. docs/modules/excel-and-count.md
ALTER TABLE stock_levels ADD COLUMN counted_at timestamptz;
GRANT UPDATE (counted_at) ON stock_levels TO fesgheli_runtime;
