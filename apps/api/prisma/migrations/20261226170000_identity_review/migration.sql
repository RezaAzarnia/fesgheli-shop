-- Findings of the Phase 2 security review.
-- An invitation belongs to the first browser that opens it. Someone who sees the link later learns nothing, and is noticed.
ALTER TABLE staff_users
  ADD COLUMN setup_browser_hash bytea CHECK (length(setup_browser_hash) = 32),
  ADD CONSTRAINT setup_browser_only_with_token CHECK (setup_browser_hash IS NULL OR setup_token_hash IS NOT NULL);
-- A closed account must be able to lose its number. Every other account must have one.
ALTER TABLE customers ALTER COLUMN phone DROP NOT NULL,
  ADD CONSTRAINT only_closed_accounts_without_phone CHECK ((phone IS NULL) = (status = 'ANONYMIZED'));
