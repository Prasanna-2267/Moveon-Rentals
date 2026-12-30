ALTER TABLE moveon.listings
  ADD COLUMN submission_version smallint NOT NULL DEFAULT 1 CHECK (submission_version IN (1, 2)),
  ALTER COLUMN ownership DROP NOT NULL,
  ALTER COLUMN registration_applicable DROP NOT NULL,
  ALTER COLUMN operational DROP NOT NULL,
  ALTER COLUMN electrical DROP NOT NULL,
  ALTER COLUMN fresh_tank DROP NOT NULL,
  ALTER COLUMN waste_tank DROP NOT NULL,
  ALTER COLUMN external_water DROP NOT NULL,
  ALTER COLUMN inspection DROP NOT NULL,
  ALTER COLUMN defects DROP NOT NULL;

ALTER TABLE moveon.listings ADD CONSTRAINT listings_registration_fields_check CHECK (
  CASE submission_version
    WHEN 1 THEN ownership IS NOT NULL AND registration_applicable IS NOT NULL AND operational IS NOT NULL
      AND electrical IS NOT NULL AND fresh_tank IS NOT NULL AND waste_tank IS NOT NULL
      AND external_water IS NOT NULL AND inspection IS NOT NULL AND defects IS NOT NULL
    WHEN 2 THEN manufacture_year IS NOT NULL AND condition <> 'needs_repair'
  END
);

ALTER TABLE moveon.files
  DROP CONSTRAINT files_document_type_check,
  ADD CONSTRAINT files_document_type_check CHECK (
    document_type IN ('identity','masked_aadhaar','pan','passport','ownership','rc','insurance','business','authorization','permit','other')
  );
