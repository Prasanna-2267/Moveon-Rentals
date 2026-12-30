CREATE TABLE moveon.enquiry_retry_keys (
  request_key uuid PRIMARY KEY,
  enquiry_id uuid NOT NULL REFERENCES moveon.enquiries(id)
);
