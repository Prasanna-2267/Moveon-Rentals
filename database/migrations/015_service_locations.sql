INSERT INTO moveon.operations(section,reference,status,data)
SELECT 'locations',moveon.ref('LOC'),'active',
  jsonb_build_object('name','Chennai','state','Tamil Nadu','accepts','yes')
WHERE NOT EXISTS (
  SELECT 1 FROM moveon.operations WHERE section='locations' AND lower(data->>'name')='chennai'
);
