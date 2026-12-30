import {
  Archive, BriefcaseMedical, Caravan, CookingPot, Droplets, Fan, FireExtinguisher, Flame,
  Hand, Heater, Microwave, PanelTop, Plug, Refrigerator, Sandwich, Snowflake, Soup,
  Store, Table2, Thermometer, Trash2, Truck, UtensilsCrossed, WashingMachine, Wind,
  type LucideIcon,
} from 'lucide-react';
import { caption } from '../components/listing/model';

export type EquipmentMetadata = Record<string, { group: string; label?: string }>;

export const equipmentGroupTitles: Record<string, string> = {
  cooking: 'Cooking',
  storage: 'Storage & refrigeration',
  'preparation and serving': 'Preparation & serving',
  'cleaning and safety': 'Cleaning & safety',
  electrical: 'Electrical',
  'water and sanitation': 'Water & sanitation',
  other: 'Other equipment',
};

const groups = [
  ['cooking', 'burner range fryer griddle grill oven microwave other_cooking'],
  ['storage', 'refrigerator freezer chiller cabinets other_storage'],
  ['preparation and serving', 'prep_counter worktable serving_counter serving_window display_cabinet exhaust other_serving'],
  ['cleaning and safety', 'sink handwashing extinguisher first_aid waste_bin other_safety'],
] as const;
const defaultGroups = new Map(groups.flatMap(([group, keys]) => keys.split(' ').map((key) => [key, group] as const)));

const equipmentIcons: Record<string, LucideIcon> = {
  truck: Truck, cart: Store, trailer: Caravan,
  burner: Flame, range: CookingPot, fryer: Soup, griddle: Heater, grill: Sandwich,
  oven: Thermometer, microwave: Microwave, other_cooking: UtensilsCrossed,
  refrigerator: Refrigerator, freezer: Snowflake, chiller: Fan, cabinets: Archive, other_storage: Archive,
  prep_counter: Table2, worktable: Table2, serving_counter: Sandwich, serving_window: PanelTop,
  display_cabinet: Store, exhaust: Wind, other_serving: UtensilsCrossed,
  sink: Droplets, handwashing: Hand, extinguisher: FireExtinguisher, first_aid: BriefcaseMedical,
  waste_bin: Trash2, other_safety: WashingMachine,
};

const groupIcons: Record<string, LucideIcon> = {
  category: Truck, cooking: CookingPot, storage: Archive, 'preparation and serving': UtensilsCrossed,
  'cleaning and safety': BriefcaseMedical, electrical: Plug, 'water and sanitation': Droplets,
};

export function equipmentInfo(key: string, metadata?: EquipmentMetadata) {
  const configured = metadata && Object.hasOwn(metadata, key) ? metadata[key] : undefined;
  const group = configured?.group || defaultGroups.get(key) || 'other';
  return {
    key,
    group,
    label: configured?.label?.trim() || caption(key),
    Icon: Object.hasOwn(equipmentIcons, key) ? equipmentIcons[key] : groupIcons[group] || UtensilsCrossed,
  };
}

export function groupedEquipment(keys: string[], metadata?: EquipmentMetadata) {
  const items = [...new Set(keys)].map((key) => equipmentInfo(key, metadata));
  const order = [...Object.keys(equipmentGroupTitles), ...new Set(items.map(({ group }) => group))];
  return [...new Set(order)].flatMap((group) => {
    const matching = items.filter((item) => item.group === group);
    return matching.length ? [{ group, title: equipmentGroupTitles[group] || caption(group), items: matching }] : [];
  });
}
