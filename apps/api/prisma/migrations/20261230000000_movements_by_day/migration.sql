-- The first page of the panel asks for the movements of 30 days; the ledger only grows.
CREATE INDEX inventory_movements_created_at_idx ON inventory_movements (created_at);
