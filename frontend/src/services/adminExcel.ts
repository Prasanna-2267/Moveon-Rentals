import { admin, human } from './admin';
import type { Item } from './operations';
import { downloadExcel } from './excel';

const moneyFields = new Set('amount balance rent owner commission tax advance charges discount due held paid collected payout payable ownerReceivable ownerShare ownerFee fee serviceRevenue unitPrice unitOwner deductions refunds'.split(' '));
function flatten(value: unknown, path = '', output: Record<string, string | number> = {}) {
  if (value != null && typeof value === 'object') {
    for (const [key, entry] of Object.entries(value)) flatten(entry, path ? path + '.' + key : key, output);
  } else {
    const key = path.split('.').at(-1) ?? '';
    const cash = /paise$/i.test(key) || moneyFields.has(key) || path.startsWith('prices.');
    output[path] = value == null ? '' : typeof value === 'boolean' ? (value ? 'Yes' : 'No')
      : cash && (typeof value === 'number' || /^-?\d+$/.test(String(value))) && Number.isSafeInteger(Number(value))
        ? Number(value) / 100 : typeof value === 'number' ? value : String(value);
  }
  return output;
}
export async function exportAdminExcel(path: string, section: string) {
  const [endpoint, query] = path.split('?');
  const params = new URLSearchParams(query);
  for (const key of ['page', 'bookingPage', 'vehiclePage']) params.delete(key);
  params.set('export', 'xlsx');
  const result = await admin<{ rows: Item[] }>(endpoint + '?' + params);
  const rows = result.rows.map((row) => flatten(row));
  const keys = [...new Set(rows.flatMap((row) => Object.keys(row)))];
  const headers = keys.map((key) => key.split('.').map((part) => human(part.replace(/_paise$/, ' (INR)'))).join(' / '));
  downloadExcel('moveon-' + section, [headers.length ? headers : ['No matching records'],
    ...rows.map((row) => keys.map((key) => row[key] ?? ''))], human(section));
}
