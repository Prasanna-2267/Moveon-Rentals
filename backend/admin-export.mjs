import { ownerColumns, vehicleColumns } from './submissions.mjs';

const privateField = /(?:^key$|command_key|password|secret|token|digest|request_key|idempotency|private_key|object_key|bytes|publication_draft|registration_seed)/i;
const financeField = /(?:paise|commission|deposit|^prices$|^rates$|^rent$|^owner$|^balance$|^payable$|^paid$|^payout$|^amount$|^advance$|^tax$|^fee$|^charges$|^discount$|^collected$|^held$)/i;
function safe(value, permissions) {
  if (Array.isArray(value)) return value.map((entry) => safe(entry, permissions));
  if (!value || typeof value !== 'object' || value instanceof Date) return value;
  return Object.fromEntries(Object.entries(value).filter(([key]) => !privateField.test(key)
    && (permissions.includes('finance') || !financeField.test(key)))
    .map(([key, entry]) => [key, safe(entry, permissions)]));
}
export async function adminExport(q, section, rows, permissions) {
  if (section === 'fleet' && rows.length) {
    const listings = await q(`SELECT * FROM moveon.listings WHERE id=ANY($1::uuid[])`, rows.map((row) => row.id));
    const owners = permissions.includes('owners') ? await q('SELECT * FROM moveon.owners WHERE id=ANY($1::uuid[])', listings.map((row) => row.owner_id)) : [];
    const rates = permissions.includes('finance') ? await q('SELECT listing_id,period,owner_paise,customer_paise,commission_type,commission_value,quote_required FROM moveon.rates WHERE listing_id=ANY($1::uuid[])', rows.map((row) => row.id)) : [];
    const history = await q('SELECT listing_id,new_status,note,changed_at FROM moveon.status_history WHERE listing_id=ANY($1::uuid[]) ORDER BY changed_at', rows.map((row) => row.id));
    const byId = new Map(listings.map((listing) => [listing.id, listing]));
    const byOwner = new Map(owners.map((owner) => [owner.id, owner]));
    rows = rows.map((row) => {
      const listing = byId.get(row.id);
      const owner = byOwner.get(listing.owner_id);
      return { ...row, ...Object.fromEntries(vehicleColumns.filter((key) => key !== 'registration_number' || permissions.includes('documents')).map((key) => [key, listing[key]])),
        owner_details: owner ? Object.fromEntries(ownerColumns.map((key) => [key, owner[key]])) : undefined,
        rates: rates.filter((rate) => rate.listing_id === row.id), history: history.filter((entry) => entry.listing_id === row.id) };
    });
  }
  if (section === 'bookings' && rows.length) {
    const entries = permissions.includes('finance') ? await q("SELECT * FROM moveon.operations WHERE section='finance' AND booking_id=ANY($1::uuid[]) ORDER BY created_at", rows.map((row) => row.id)) : [];
    rows = rows.map((row) => ({ ...row, transactions: entries.filter((entry) => entry.booking_id === row.id).map(({ data, ...entry }) => ({ ...data, ...entry })) }));
  }
  if (section === 'enquiries' && rows.length) {
    const history = await q('SELECT enquiry_id,status,note,created_at FROM moveon.enquiry_history WHERE enquiry_id=ANY($1::uuid[]) ORDER BY created_at', rows.map((row) => row.id));
    rows = rows.map((row) => ({ ...row, history: history.filter((entry) => entry.enquiry_id === row.id) }));
  }
  return rows.map((row) => safe(row, permissions));
}
