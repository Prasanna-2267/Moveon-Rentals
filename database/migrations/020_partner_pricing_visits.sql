CREATE TABLE moveon.vehicle_visits (
 listing_id uuid REFERENCES moveon.listings(id) ON DELETE CASCADE,
 visitor text NOT NULL, day date NOT NULL DEFAULT CURRENT_DATE,
 PRIMARY KEY(listing_id,visitor,day)
);
CREATE TABLE moveon.price_requests (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 listing_id uuid NOT NULL REFERENCES moveon.listings(id),
 owner_id uuid NOT NULL REFERENCES moveon.owners(id),
 period moveon.period NOT NULL, amount_paise bigint NOT NULL CHECK(amount_paise>0),
 previous_paise bigint, status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
 reason text, created_at timestamptz NOT NULL DEFAULT now(), reviewed_at timestamptz
);
CREATE UNIQUE INDEX pending_owner_price ON moveon.price_requests(listing_id,period) WHERE status='pending';

ALTER TABLE moveon.vehicle_visits ENABLE ROW LEVEL SECURITY;
ALTER TABLE moveon.price_requests ENABLE ROW LEVEL SECURITY;
