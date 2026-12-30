CREATE TABLE moveon.booking_checkout (
  reference text PRIMARY KEY,
  booking_id uuid NOT NULL REFERENCES moveon.operations(id),
  booking_revision integer NOT NULL,
  link_id text NOT NULL UNIQUE,
  url text NOT NULL,
  expires_at timestamptz NOT NULL,
  rent_paise integer NOT NULL CHECK (rent_paise >= 0),
  deposit_paise integer NOT NULL CHECK (deposit_paise >= 0),
  payment_id text UNIQUE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','paid','expired','cancelled','needs_review')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX booking_checkout_booking ON moveon.booking_checkout(booking_id, created_at DESC);
