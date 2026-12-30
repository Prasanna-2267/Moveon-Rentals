import { useEffect, useMemo, useState } from 'react';
import type { Vehicle } from '../data/marketplaceData';
import { human, money } from './admin';
import { equipmentInfo } from './equipment';
import { useLocationContext } from '../context/locationContextStore';
import type { RentalPeriod } from '../../../shared/rentalPricing';

export interface Published {
  unavailable: boolean;
  next_available_date?: string | null;
  featured: number | null;
  id: string;
  title: string;
  category: 'truck' | 'cart' | 'trailer';
  city: string;
  summary: string;
  description: string;
  length: number;
  width: number;
  height: number;
  dimension_unit: string;
  condition: string;
  manufacture_year?: number | null;
  weight_kg?: string | number | null;
  serving_windows?: number | null;
  seating?: boolean | null;
  min_duration?: number | null;
  min_unit?: 'days' | 'weeks' | 'months' | null;
  max_duration?: number | null;
  max_unit?: 'days' | 'weeks' | 'months' | null;
  month_days?: number;
  equipment: string[];
  photos: string[];
  power_sources: string[];
  water: boolean;
  electrical: boolean;
  event_use: boolean;
  business_use: boolean;
  availability: string;
  available_from: string | null;
  deposit_paise: number;
  prices: {
    period: RentalPeriod;
    quoteRequired: boolean;
    customerPaise: number | null;
  }[];
}
export interface Rental extends Vehicle {
  equipmentKeys: string[];
  featured: number | null;
  availableFromDate: string;
  nextAvailableDate: string | null;
  headline: string;
  priceLabels: Record<string, string>;
  rentalRates: { period: RentalPeriod; paise: number | null }[];
  monthDays: number;
  minRentalDays: number;
  maxRentalDays: number | null;
  listingFacts: { label: string; value: string }[];
}
function formatShortDate(iso: string) {
  return new Date(iso + 'T00:00:00+05:30').toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  });
}
export function adaptRental(v: Published, index: number, photoUrl = (key: string) => '/api/vehicles/photos/' + key): Rental {
  const gallery = v.photos.map((key) => ({ src: photoUrl(key), alt: v.title }));
  const prices: Record<string, number> = {},
    priceLabels: Record<string, string> = {};
  const units = { daily: 'day', weekly: 'week', monthly: 'month', event: 'event' };
  for (const p of v.prices) {
    const value = p.quoteRequired ? null : p.customerPaise;
    if (value !== null) prices[p.period] = value / 100;
    priceLabels[p.period] = value == null ? 'On request' : money(value);
  }
  const first = v.prices.find((p) => p.customerPaise != null);
  const headline = first ? priceLabels[first.period] + '/' + units[first.period] : 'Price on request';
  const durations = v.prices.map((p) => human(p.period)) as Vehicle['durations'];
  const monthDays = Number(v.month_days) || 30;
  const durationUnits = { days: 1, weeks: 7, months: monthDays };
  const minRentalDays = v.min_duration && v.min_unit ? v.min_duration * durationUnits[v.min_unit] : 1;
  const maxRentalDays = v.max_duration && v.max_unit ? v.max_duration * durationUnits[v.max_unit] : null;
  const dimensions = [v.length, v.width, v.height].join(' × ') + ' ' + v.dimension_unit;
  const suitableBusiness = [v.event_use && 'Events', v.business_use && 'Business'].filter(Boolean).join(', ');
  const listingFacts = [
    { label: 'Dimensions (L × W × H)', value: dimensions },
    { label: 'Condition', value: human(v.condition) },
    { label: 'Suitable for', value: suitableBusiness },
    { label: 'Manufacturing year', value: v.manufacture_year ? String(v.manufacture_year) : '' },
    { label: 'Weight', value: v.weight_kg ? `${Number(v.weight_kg).toLocaleString('en-IN')} kg` : '' },
    { label: 'Serving windows', value: v.serving_windows ? String(v.serving_windows) : '' },
    { label: 'Customer seating', value: v.seating ? 'Available' : '' },
    { label: 'Electrical setup', value: v.electrical ? 'Available' : '' },
    { label: 'Water supply', value: v.water ? 'Available' : '' },
  ].filter(({ value }) => value);
  return {
    id: v.id,
    equipmentKeys: v.equipment,
    featured: v.featured,
    title: v.title,
    city: v.city,
    type:
      ({ truck: 'Food Truck', cart: 'Food Cart', trailer: 'Food Trailer' } as const)[v.category] ??
      v.category,
    headline,
    priceLabels,
    rentalRates: v.prices.map(({ period, customerPaise, quoteRequired }) => ({
      period,
      paise: !quoteRequired && Number(customerPaise) > 0 ? Number(customerPaise) : null,
    })),
    monthDays,
    minRentalDays,
    maxRentalDays,
    listingFacts,
    locationDetail: v.city,
    overview: v.description,
    highlights: v.summary,
    condition: human(v.condition),
    daily: prices.daily ?? NaN,
    weekly: prices.weekly ?? NaN,
    monthly: prices.monthly ?? NaN,
    deposit: 0,
    image: gallery[0]?.src,
    gallery,
    status: 'Verified',
    generator: v.power_sources.includes('generator'),
    water: v.water,
    electrical: v.electrical,
    chiller: v.equipment.includes('chiller'),
    eventReady: v.event_use,
    durations,
    preferredDurations: durations,
    addedOrder: -index,
    dimensions,
    suitableBusiness: suitableBusiness || 'Ask Moveon',
    availableFrom: v.unavailable
      ? v.next_available_date
        ? 'Unavailable today · Next available ' + formatShortDate(v.next_available_date)
        : 'Unavailable today · Next dates on request'
      : v.available_from?.slice(0, 10) ? 'From ' + formatShortDate(v.available_from.slice(0, 10))
        : v.availability === 'now' ? 'Available now' : human(v.availability),
    availableFromDate: v.available_from?.slice(0, 10) || '',
    nextAvailableDate: v.next_available_date ?? null,
    specs: v.equipment.map((key) => ({ title: equipmentInfo(key).label, icon: 'restaurant', description: 'Included' })),
  };
}

export function useCatalogue() {
  const { serviceCities } = useLocationContext();
  const cityKey = JSON.stringify(serviceCities.map((city) => city.name.toLowerCase()).sort());
  const [items, setItems] = useState<Rental[]>([]);
  const [message, setMessage] = useState('Loading rentals…');
  useEffect(() => {
    let controller: AbortController;
    async function load() {
      controller?.abort();
      controller = new AbortController();
      const { signal } = controller;
      try {
        if (!import.meta.env.LOCAL_LISTING_API) {
          setMessage('No verified rentals are available yet.');
          return;
        }
        const res = await fetch('/api/vehicles', { signal, cache: 'no-store' });
        if (!res.ok) throw Error();
        const list: Published[] = await res.json();
        if (signal.aborted) return;
        setItems(list.map((vehicle, index) => adaptRental(vehicle, index)));
        setMessage(list.length ? '' : 'No verified rentals are available yet.');
      } catch {
        if (!signal.aborted) {
          setItems([]);
          setMessage('Unable to load rentals. Refresh to retry.');
        }
      }
    }
    void load();
    window.addEventListener('focus', load);
    return () => {
      controller.abort();
      window.removeEventListener('focus', load);
    };
  }, [cityKey]);
  const visibleItems = useMemo(() => items.filter((item) =>
    serviceCities.some((city) => city.name.toLowerCase() === item.city.toLowerCase())), [items, serviceCities]);
  return { items: visibleItems, message };
}
