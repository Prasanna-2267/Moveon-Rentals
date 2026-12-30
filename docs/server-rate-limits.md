# Moveon server-side rate limits

Use a single backend. Routine request limits use in-memory counters. Supabase Postgres keeps the counters for public submissions and new payment links so those quotas apply across execution environments and restarts. Migration `019_rate_limits.sql` creates the counter table.

## Public and customer routes

| Endpoint | Limit |
| --- | --- |
| `GET /api/vehicles`, `GET /api/directory` | 120/min per IP per route |
| `GET /api/vehicles/photos/:id` | 240/min per IP across vehicle photos |
| `GET /api/postal-lookup` | 30/min per IP, shared across PIN queries |
| `POST /api/enquiries` | **10 new verified enquiries per 10 min per IP**. Before validation, 30 requests/min per IP. Replays of saved enquiries use their existing reference |
| `POST /api/upload-sessions` | **10 verified sessions per 10 min per IP**. Before validation, 30 requests/min per IP |
| `POST /api/uploads/presign`, `POST /api/uploads/verify` | 60/min per upload session per route and 120/min per IP per route. File count and size checks also apply |
| `POST /api/listings` | 3 new listings per 10 min per upload session and 15 per 10 min per IP. Before validation, 30 requests/min per IP |
| `POST /api/corrections/:token/open`, `/photo`, `/submit` | 20, 60 and 10/min per correction token respectively. IP limits of 120, 240 and 60/min respectively |
| `GET /api/checkout/blocked/:vehicleId`, `POST /api/checkout/availability` | 60/min per IP per route |
| `GET /api/checkout/rentals` | 60/min per session and 120/min per IP |
| `GET /api/checkout/rentals/:ref/agreement` | 20/min per session and 60/min per IP. Booking ownership is checked |
| `POST /api/checkout/rentals/:ref/extension/quote` | 30/min per session and 60/min per IP |
| `POST /api/checkout/rentals/:ref/extension/pay` | 3 new payment links per 10 min per customer, shared with admin-issued customer links. Before validation, 20 requests/min per IP. The booking can have one active link at a time |

## Admin, partner, and payment routes

| Endpoint or operation | Limit |
| --- | --- |
| Admin and partner OAuth start, callback and provider | 30 starts, 60 callbacks and 120 provider checks per minute per IP. Admin and partner share the corresponding OAuth counter |
| Admin and partner logout | 30/min per IP across both logout routes |
| Admin and partner API traffic | 900/min per IP across routes under `/api/admin/` and `/api/partner/`, except routes listed with a separate IP limit |
| Admin reads | 240/min per admin per route group. Operations group by section, such as bookings or calendar |
| Admin writes, listing draft submission and invoice reviews | 120/min per admin per route group |
| Admin exports | 120/min per admin per section |
| Admin private document, evidence and invoice downloads | 60/min per admin across those routes |
| Admin creates a Razorpay payment link | 10 new links per 10 min per admin. The same per-customer and per-booking limits apply |
| Partner dashboard, listing details, calendar and downloads | 120/min per owner per route, shared across IDs within the route |
| Partner invoice submission | 15/min per owner |
| `POST /api/webhooks/razorpay` | 120/min per source IP in a separate bucket. Signature verification and payment deduplication still apply |
| Local and partner test sign-in, test checkout, local upload PUT | 120/min per IP for test sign-in, 20/min for test checkout, and 120/min for uploads. These are development routes |

## Enforcement

- Query strings and resource IDs do not create separate IP counters. Authenticated limits use the account or validated session where applicable.
- Enquiries and upload sessions require server-verified Turnstile. Invalid attempts are covered by the shorter burst rules. For a deployed backend, configure `TURNSTILE_SECRET_KEY` and `TURNSTILE_HOSTNAME` for the matching site widget.
- Rejected requests return HTTP `429` with a `Retry-After` header. New-link quotas count link creation, so reopening an existing link does not spend another slot.
- A Lambda Function URL adapter can pass its trusted AWS `requestContext` as the third argument to `createApiHandler`'s request handler. The local server uses its socket peer address. The handler ignores caller-supplied forwarding headers. This change does not deploy a Lambda adapter or change the existing localhost access policy.
- A production SMS OTP backend is not present. Add per-phone send limits and per-challenge guess limits when the provider is connected.
