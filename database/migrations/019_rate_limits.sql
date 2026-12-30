CREATE TABLE moveon.rate_limits (
  bucket text PRIMARY KEY,
  used integer NOT NULL CHECK (used > 0),
  expires_at timestamptz NOT NULL
);

CREATE INDEX rate_limits_expiry ON moveon.rate_limits(expires_at);
