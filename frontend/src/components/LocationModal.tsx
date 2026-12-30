import { useEffect, useState } from 'react';
import { findPopularCityConfig, locationLandmark } from '../../../shared/citiesData';
import { useLocationContext } from '../context/locationContextStore';
import { CityLandmarkIcon } from './icons/CityLandmarkIcons';

function LocationModalDialog() {
  const {
    serviceCities, locationsLoading, selectedCity, selectCity, detectUserLocation, isDetectingLocation,
    geoError, closeLocationModal,
  } = useLocationContext();
  const [search, setSearch] = useState('');
  const query = search.toLowerCase().trim();
  const matching = serviceCities.filter(({ name, state, district }) =>
    [name, state, district ?? '', ...(findPopularCityConfig(name)?.aliases ?? [])].some((value) => value.toLowerCase().includes(query)),
  );

  useEffect(() => {
    function handleEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') closeLocationModal();
    }
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [closeLocationModal]);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-on-surface/55 sm:items-center sm:p-4" onClick={closeLocationModal}>
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="location-modal-title"
        className="flex max-h-[90vh] w-full flex-col overflow-hidden rounded-t-2xl border border-outline-variant bg-surface shadow-2xl sm:max-w-2xl sm:rounded-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="space-y-3 border-b border-outline-variant p-4 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 id="location-modal-title" className="font-headline text-title-lg text-on-surface">Choose your city</h2>
            <button type="button" aria-label="Close location modal" onClick={closeLocationModal}
              className="grid size-9 place-items-center rounded-full border border-outline-variant hover:bg-surface-low">
              <span className="material-symbols-outlined" aria-hidden="true">close</span>
            </button>
          </div>
          <input type="search" aria-label="Search service cities" placeholder="Search city, district or state" value={search}
            className="w-full rounded-lg border-outline-variant px-3 py-2 focus:border-primary focus:ring-primary"
            onChange={(event) => setSearch(event.target.value)} />
          <button type="button" disabled={isDetectingLocation || !serviceCities.length} onClick={() => void detectUserLocation()}
            className="inline-flex items-center gap-1.5 rounded text-label-lg text-primary disabled:opacity-60">
            <span className="material-symbols-outlined text-base" aria-hidden="true">my_location</span>
            {isDetectingLocation ? 'Detecting location…' : 'Detect my location'}
          </button>
          {geoError && <p role="alert" className="rounded-lg bg-warning-container px-3 py-2 text-sm text-on-warning-container">{geoError}</p>}
        </div>
        <div className="overflow-y-auto p-4 sm:p-6">
          {locationsLoading ? <p role="status" className="text-sm text-on-surface-variant">Loading service cities…</p>
            : matching.length === 0 ? <p className="text-sm text-on-surface-variant">
              {serviceCities.length ? 'No service cities match your search.' : 'No service cities are available right now.'}
            </p> : (
              <ul className="grid list-none grid-cols-2 gap-2.5 sm:grid-cols-4">
                {matching.map(({ name, state, district, icon }) => (
                  <li key={name}>
                    <button type="button" aria-pressed={selectedCity === name}
                      onClick={() => { selectCity(name); closeLocationModal(); }}
                      className={`flex h-full w-full flex-col items-center gap-2 rounded-xl border p-3 text-center transition-colors ${
                        selectedCity === name ? 'border-primary bg-primary-container/50 text-primary'
                          : 'border-outline-variant text-on-surface hover:border-primary hover:bg-surface-low'
                      }`}>
                      <CityLandmarkIcon landmarkId={locationLandmark(district || name, icon)}
                        active={selectedCity === name} className="size-10" />
                      <span className="text-label-lg font-semibold">{district || name}</span>
                      <span className="text-label-sm text-on-surface-variant">{state}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
        </div>
      </section>
    </div>
  );
}

export function LocationModal() {
  const { isLocationModalOpen } = useLocationContext();
  return isLocationModalOpen ? <LocationModalDialog /> : null;
}
