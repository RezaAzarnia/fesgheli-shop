-- ADR 0016: the second factor is a choice of each person. No new table, so no new grants.
-- From now on "mfa_enrolled_at" alone says whether it is on. A secret without it is waiting for its first code and opens nothing.
ALTER TABLE staff_users DROP CONSTRAINT active_needs_password_and_mfa;
ALTER TABLE staff_users
  ADD CONSTRAINT active_needs_password CHECK (status <> 'ACTIVE' OR password_hash IS NOT NULL),
  ADD CONSTRAINT second_factor_needs_secret CHECK (mfa_enrolled_at IS NULL OR totp_secret_enc IS NOT NULL);
-- Everybody had to enrol until today. The owner decided on 2026-12-30 that e-mail and password are enough; whoever wants the phone connects it anew.
UPDATE staff_users SET mfa_enrolled_at = NULL, totp_secret_enc = NULL, totp_last_step = 0, recovery_code_hashes = '{}' WHERE true;
COMMENT ON COLUMN staff_sessions.mfa_verified_at IS 'Last proof of identity: the password, or the code where the second factor is on';
