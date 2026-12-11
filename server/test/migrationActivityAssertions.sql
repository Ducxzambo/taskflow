DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM task_activities WHERE "taskId" = 2 AND field = 'status' AND "oldValue" = 'TODO' AND "newValue" = 'DONE' AND "eventType" IS NULL AND details IS NULL AND "actorSnapshot" IS NULL) THEN
    RAISE EXCEPTION 'Detailed activity migration changed legacy history';
  END IF;
END $$;
