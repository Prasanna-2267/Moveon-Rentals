ALTER TABLE moveon.evidence
  ADD COLUMN object_key uuid UNIQUE,
  ALTER COLUMN bytes DROP NOT NULL,
  ADD CONSTRAINT evidence_single_payload CHECK (num_nonnulls(bytes, object_key) = 1);

ALTER TABLE public.moveon_migrations ENABLE ROW LEVEL SECURITY;
