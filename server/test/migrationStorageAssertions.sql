DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'task_attachments' AND column_name = 'data') THEN
    RAISE EXCEPTION 'Attachment bytes are still in the metadata table';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM task_attachments a JOIN _legacy_attachment_blobs b USING ("storageKey")
    WHERE a.filename = 'preserved.pdf' AND a.size = octet_length(b.data)
      AND a.sha256 = encode(sha256(b.data), 'hex') AND b.data = convert_to('%PDF-1.7', 'UTF8')
  ) THEN RAISE EXCEPTION 'Legacy attachment metadata or bytes were lost'; END IF;
END $$;
