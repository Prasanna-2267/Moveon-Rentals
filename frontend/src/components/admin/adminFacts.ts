import { human, money } from '../../services/admin';
import { caption } from '../listing/model';
import { formatShortDate } from './adminUi';
import type { DetailField } from './ui/AdminDetailGrid';

export const ownerFactGroups = {
  'Contact and ownership': 'full_name owner_type business_name business_contact mobile whatsapp email contact_preference',
  Address: 'address city state pin',
};

const labels: Record<string, string> = {
  full_name: 'Full name',
  owner_type: 'Owner type',
  mobile: 'Mobile number',
  whatsapp: 'WhatsApp',
  address: 'Street address',
  contact_preference: 'Preferred contact',
  pin: 'PIN code',
  title: 'Listing title',
  category: 'Vehicle category',
  manufacture_year: 'Manufacturing year',
  weight_kg: 'Weight (kg)',
  dimension_unit: 'Measurement unit',
  equipment: 'Included equipment',
  equipment_other: 'Other equipment',
  exclusions: 'Excluded appliances?',
  excluded_appliances: 'Appliances excluded',
  preferred_periods: 'Preferred rental types',
  available_from: 'Available from',
  created_at: 'Joined',
  submitted_at: 'Submitted',
  linked_to: 'Linked record',
  vehicles: 'Vehicles',
};
const captionFields = new Set(['account', 'verification', 'category', 'condition', 'dimension_unit', 'owner_type', 'contact_preference']);
const dateFields = new Set(['available_from', 'created_at', 'submitted_at', 'start', 'end', 'follow_up']);

export const EMPTY_FACT = 'Not recorded';

export function readAdminFacts(
  record: Record<string, unknown>,
  keys: readonly (string | { key: string; label: string; useCaption?: boolean })[],
  includeEmpty = false,
): DetailField[] {
  return keys.flatMap((field) => {
    const key = typeof field === 'string' ? field : field.key;
    const label = typeof field === 'string' ? labels[key] ?? human(key) : field.label;
    const value = record[key];
    if (value == null || (typeof value === 'string' && !value.trim())) {
      return includeEmpty ? [{ label, value: EMPTY_FACT }] : [];
    }
    if (Array.isArray(value)) return [{ label, value: value.map((entry) => caption(String(entry))).join(', ') || 'None' }];
    if (typeof value === 'boolean') return [{ label, value: value ? 'Yes' : 'No' }];
    if (key.endsWith('_paise') && Number.isFinite(Number(value))) return [{ label, value: money(Number(value)) }];
    if (dateFields.has(key)) return [{ label, value: formatShortDate(value) }];
    return [{
      label,
      value: captionFields.has(key) || (typeof field !== 'string' && field.useCaption)
        ? caption(String(value))
        : String(value),
    }];
  });
}
