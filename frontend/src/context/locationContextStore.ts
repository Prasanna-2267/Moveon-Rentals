import { createContext, useContext } from 'react';
import { locationLandmark } from '../../../shared/citiesData';
import type { ServiceCity } from '../services/directory';

export interface SelectCityOptions {
  stateName?: string;
  showLoader?: boolean;
}

export interface LocationContextValue {
  serviceCities: ServiceCity[];
  locationsLoading: boolean;
  selectedCity: string;
  selectedState: string;
  selectCity: (cityName: string, options?: SelectCityOptions) => void;
  detectUserLocation: () => Promise<void>;
  isDetectingLocation: boolean;
  geoError: string | null;
  clearGeoError: () => void;
  isLocationModalOpen: boolean;
  openLocationModal: () => void;
  closeLocationModal: () => void;
  isTruckLoading: boolean;
}

export const LocationContext = createContext<LocationContextValue | undefined>(undefined);

export function useLocationContext(): LocationContextValue {
  const ctx = useContext(LocationContext);
  if (!ctx) {
    throw new Error('useLocationContext must be used inside a LocationProvider.');
  }
  return ctx;
}

export function useLocationPicker() {
  const { serviceCities, selectedCity, openLocationModal } = useLocationContext();
  const location = serviceCities.find(({ name }) => name === selectedCity);
  const label = location?.district || selectedCity;
  const icon = location?.district || location?.icon ? locationLandmark(label, location?.icon) : undefined;
  return { label, icon, openLocationModal };
}
