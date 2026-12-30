CREATE TABLE moveon.partner_invoices (
  id uuid PRIMARY KEY,
  owner_id uuid NOT NULL REFERENCES moveon.owners(id),
  booking_id uuid NOT NULL REFERENCES moveon.operations(id),
  number text NOT NULL CHECK (length(number) BETWEEN 1 AND 60),
  invoice_date date NOT NULL,
  amount_paise moveon.paise NOT NULL CHECK (amount_paise > 0),
  status text NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted','approved','rejected')),
  review_note text,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX partner_invoices_owner ON moveon.partner_invoices(owner_id, created_at DESC);
CREATE UNIQUE INDEX partner_invoice_open_booking ON moveon.partner_invoices(booking_id) WHERE status <> 'rejected';
CREATE UNIQUE INDEX partner_invoice_number ON moveon.partner_invoices(owner_id, lower(number)) WHERE status <> 'rejected';
CREATE INDEX operations_partner_bookings ON moveon.operations(owner_id, created_at DESC) WHERE section='bookings';
CREATE INDEX listings_partner_owner ON moveon.listings(owner_id) WHERE status='published';
