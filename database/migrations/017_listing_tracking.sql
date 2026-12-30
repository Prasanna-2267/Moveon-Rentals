ALTER TABLE moveon.listings ADD COLUMN deleted_at timestamptz,
  ADD CONSTRAINT deleted_listing_is_archived CHECK (deleted_at IS NULL OR status='archived');

CREATE OR REPLACE FUNCTION moveon.allowed_transition(previous moveon.status, target moveon.status)
RETURNS boolean LANGUAGE sql IMMUTABLE STRICT AS $$
  SELECT CASE previous
    WHEN 'submitted' THEN target IN ('under_review','archived')
    WHEN 'under_review' THEN target IN ('more_info_required','approved','rejected','archived')
    WHEN 'more_info_required' THEN target IN ('submitted','under_review','rejected','archived')
    WHEN 'approved' THEN target IN ('under_review','published','rejected','archived')
    WHEN 'published' THEN target IN ('inactive','rejected','archived')
    WHEN 'inactive' THEN target IN ('published','rejected','archived')
    WHEN 'rejected' THEN target IN ('under_review','archived')
    ELSE false
  END
$$;
