import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { DEFAULT_CITY, normalizeCitySelection } from '../../../shared/citiesData';
import { findNearestIndianCity } from '../services/locationService';
import { useDirectory } from '../services/directory';
import { LocationContext, type SelectCityOptions } from './locationContextStore';

const SELECTED_CITY_KEY = 'mvm_selected_city';
const SELECTED_STATE_KEY = 'mvm_selected_state';
const GEO_PROMPTED_KEY = 'mvm_geo_prompted';
const TRUCK_LOADER_DURATION_MS = 450;

function readStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage quota or private-mode restrictions safely
  }
}

function getGeolocationErrorMessage(err: GeolocationPositionError): string {
  switch (err.code) {
    case err.PERMISSION_DENIED:
      return 'Location access was denied. Please choose your city manually below.';
    case err.POSITION_UNAVAILABLE:
      return 'Location details are temporarily unavailable. Please search for your city below.';
    case err.TIMEOUT:
      return 'Location request timed out. Please try again or pick your city below.';
    default:
      return 'Unable to detect your location right now. Please pick your city below.';
  }
}

export function LocationProvider({ children }: { children: ReactNode }) {
  const { pathname, search, hash } = useLocation();
  const navigate = useNavigate();
  const directory = useDirectory();
  const locationsLoading = Boolean(import.meta.env.LOCAL_LISTING_API && !directory);
  const serviceCities = useMemo(() => directory?.cities.filter((city) => city.active)
    ?? (import.meta.env.LOCAL_LISTING_API ? [] : [{ name: DEFAULT_CITY, state: 'Tamil Nadu', accepts: 'yes' }]), [directory]);
  const [preferredCity, setPreferredCity] = useState(() => readStorage(SELECTED_CITY_KEY) ?? '');
  const findEnabledCity = useCallback((name: string) =>
    serviceCities.find((city) => normalizeCitySelection(city.name).toLowerCase() === normalizeCitySelection(name).toLowerCase()),
  [serviceCities]);
  const selected = findEnabledCity(preferredCity) ?? findEnabledCity(DEFAULT_CITY) ?? serviceCities[0];
  const selectedCity = selected?.name ?? '';
  const selectedState = selected?.state ?? '';
  const [isLocationModalOpen, setIsLocationModalOpen] = useState(false);
  const [isDetectingLocation, setIsDetectingLocation] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [isTruckLoading, setIsTruckLoading] = useState(false);

  const loaderTimerRef = useRef<number | null>(null);

  const triggerTruckLoader = useCallback(() => {
    if (loaderTimerRef.current !== null) {
      window.clearTimeout(loaderTimerRef.current);
    }
    setIsTruckLoading(true);
    loaderTimerRef.current = window.setTimeout(() => {
      setIsTruckLoading(false);
      loaderTimerRef.current = null;
    }, TRUCK_LOADER_DURATION_MS);
  }, []);

  useEffect(() => {
    return () => {
      if (loaderTimerRef.current !== null) {
        window.clearTimeout(loaderTimerRef.current);
      }
    };
  }, []);

  const applySelectedCity = useCallback(
    (cityName: string, options?: SelectCityOptions) => {
      const city = findEnabledCity(cityName);
      if (!city) return;

      setPreferredCity(city.name);
      writeStorage(SELECTED_CITY_KEY, city.name);
      writeStorage(SELECTED_STATE_KEY, city.state);
      setGeoError(null);

      if (pathname === '/browse') {
        const params = new URLSearchParams(search);
        if (params.has('location')) {
          params.delete('location');
          void navigate({ pathname, search: params.toString(), hash }, { replace: true });
        }
      }

      if (options?.showLoader !== false) {
        triggerTruckLoader();
      }
    },
    [findEnabledCity, hash, navigate, pathname, search, triggerTruckLoader],
  );

  // Automatic geolocation permission request ONLY on first visit (never repeats once prompted)
  useEffect(() => {
    if (locationsLoading || !serviceCities.length) return;
    const alreadyPrompted = readStorage(GEO_PROMPTED_KEY);
    if (alreadyPrompted === 'true') return;

    writeStorage(GEO_PROMPTED_KEY, 'true');

    const hasSavedCity = Boolean(readStorage(SELECTED_CITY_KEY));
    if (hasSavedCity || typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      return;
    }

    let cancelled = false;

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        if (cancelled) return;
        try {
          const detected = await findNearestIndianCity(
            position.coords.latitude,
            position.coords.longitude,
          );
          const city = findEnabledCity(detected.city);
          if (!cancelled && city && !readStorage(SELECTED_CITY_KEY)) {
            setPreferredCity(city.name);
            writeStorage(SELECTED_CITY_KEY, city.name);
            writeStorage(SELECTED_STATE_KEY, city.state);
          }
        } catch {
          // Preserve default Chennai on error
        }
      },
      () => {
        // Silently preserve default Chennai on first-visit permission denial/timeout
      },
      { enableHighAccuracy: false, timeout: 7000, maximumAge: 600000 },
    );

    return () => {
      cancelled = true;
    };
  }, [locationsLoading, serviceCities.length, findEnabledCity]);

  const detectUserLocation = useCallback(async () => {
    writeStorage(GEO_PROMPTED_KEY, 'true');
    setGeoError(null);

    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setGeoError('Browser geolocation is not supported on this device. Please search for your city below.');
      return;
    }

    setIsDetectingLocation(true);

    try {
      const position = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: false,
          timeout: 8000,
          maximumAge: 300000,
        });
      });

      const resolved = await findNearestIndianCity(
        position.coords.latitude,
        position.coords.longitude,
      );
      if (!findEnabledCity(resolved.city)) {
        setGeoError('Moveon does not serve your detected city. Choose a service city below.');
        return;
      }
      applySelectedCity(resolved.city);
      setIsLocationModalOpen(false);
    } catch (err) {
      if (err && typeof err === 'object' && 'code' in err) {
        setGeoError(getGeolocationErrorMessage(err as GeolocationPositionError));
      } else {
        setGeoError('Could not detect your location right now. Please select a city below.');
      }
    } finally {
      setIsDetectingLocation(false);
    }
  }, [applySelectedCity, findEnabledCity]);

  const openLocationModal = useCallback(() => {
    setGeoError(null);
    setIsLocationModalOpen(true);
  }, []);

  const closeLocationModal = useCallback(() => {
    setIsLocationModalOpen(false);
  }, []);

  const clearGeoError = useCallback(() => {
    setGeoError(null);
  }, []);

  return (
    <LocationContext.Provider
      value={{
        serviceCities,
        locationsLoading,
        selectedCity,
        selectedState,
        selectCity: applySelectedCity,
        detectUserLocation,
        isDetectingLocation,
        geoError,
        clearGeoError,
        isLocationModalOpen,
        openLocationModal,
        closeLocationModal,
        isTruckLoading,
      }}
    >
      {children}
    </LocationContext.Provider>
  );
}
