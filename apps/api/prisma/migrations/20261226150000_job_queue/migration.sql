-- Background jobs move to pg-boss (docs/adr/0004-background-jobs.md). A job is written in the same transaction
-- as its cause, so the hand-made outbox has no task left. Refuses to run if it still holds undelivered events.
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM outbox_events WHERE dispatched_at IS NULL) THEN
    RAISE EXCEPTION 'outbox_events still has undelivered rows';
  END IF;
END $$;
DROP TABLE outbox_events;
