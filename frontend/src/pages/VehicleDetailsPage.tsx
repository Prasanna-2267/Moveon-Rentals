import { ArrowLeft, ArrowRight, BadgeCheck, CalendarDays, Camera, ChevronLeft, ChevronRight, MapPin, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Footer } from '../components/Footer';
import { Navbar } from '../components/Navbar';
import { VehicleBookingCard } from '../components/VehicleBookingCard';
import { useCatalogue, type Rental } from '../services/catalogue';
import { useDirectory } from '../services/directory';
import { groupedEquipment } from '../services/equipment';

const sectionStyle = 'rounded-2xl border border-outline-variant bg-white p-4 sm:p-6';
const headingStyle = 'font-headline text-title-lg text-on-surface';

export function VehicleDetailsPage() {
  const { items, message } = useCatalogue();
  const { id } = useParams<{ id: string }>();
  const selected = items.find((vehicle) => vehicle.id === id);
  useEffect(() => {
    if (!selected) return;
    try {
      let visitor = localStorage.getItem('moveon-visitor');
      if (!visitor) { visitor = crypto.randomUUID(); localStorage.setItem('moveon-visitor', visitor); }
      void fetch('/api/vehicles/' + selected.id + '/visit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ visitor }) }).catch(() => {});
    } catch { /* Browsing remains available when browser storage is disabled. */ }
  }, [selected]);

  if (!selected) {
    return <>
      <Navbar activeSection="details" />
      <main className="mx-auto max-w-5xl px-4 py-12">
        <p>{message || 'This vehicle is unavailable.'}</p>
        <Link to="/browse" className="mt-3 inline-flex text-sm font-semibold text-primary underline">Browse rentals</Link>
      </main>
      <Footer />
    </>;
  }

  return <VehicleDetailsContent key={selected.id} vehicle={selected} vehicles={items} />;
}

function VehicleGallery({ vehicle }: { vehicle: Rental }) {
  const [selected, setSelected] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const photos = vehicle.gallery;

  if (!photos.length) return (
    <div className="grid aspect-video place-content-center place-items-center gap-2 rounded-2xl border border-outline-variant bg-surface-low text-sm text-on-surface-variant">
      <Camera size={24} aria-hidden="true" />
      <p>No photos available</p>
    </div>
  );

  function showPhoto(index: number) {
    setSelected(index);
    dialog.current?.showModal();
  }
  function stepPhoto(direction: number) {
    setSelected((index) => (index + direction + photos.length) % photos.length);
  }

  return (
    <section aria-label="Vehicle photos" className="min-w-0">
      <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-surface-container sm:aspect-[16/10]">
        <button type="button" aria-label="Open cover photo" onClick={() => showPhoto(0)}
          className="block size-full focus-visible:outline focus-visible:-outline-offset-4 focus-visible:outline-white">
          <img src={photos[0].src} alt={photos[0].alt} className="size-full object-cover" />
        </button>
        {photos.length > 1 && (
          <button type="button" onClick={() => showPhoto(0)}
            className="absolute bottom-3 right-3 inline-flex items-center gap-2 rounded-full bg-white px-3 py-2 text-xs font-semibold text-primary shadow-sm hover:bg-surface-low">
            <Camera size={15} aria-hidden="true" /> View all photos
          </button>
        )}
      </div>
      {photos.length > 1 && (
        <ul className="mt-2.5 flex list-none gap-2">
          {photos.slice(1, 5).map((photo, index) => (
            <li key={photo.src} className="min-w-0 flex-1 max-w-28">
              <button type="button" aria-label={`Open vehicle photo ${index + 2}`} onClick={() => showPhoto(index + 1)}
                className="block aspect-video w-full overflow-hidden rounded-lg bg-surface-container focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
                <img src={photo.src} alt={photo.alt} className="size-full object-cover" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <dialog ref={dialog} aria-label="Vehicle photo gallery"
        className="m-auto w-[calc(100%-2rem)] max-w-5xl rounded-2xl bg-on-surface p-4 text-white backdrop:bg-black/75"
        onKeyDown={(event) => {
          if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
            event.preventDefault();
            stepPhoto(event.key === 'ArrowRight' ? 1 : -1);
          }
        }}>
        <div className="mb-3 flex items-center justify-between gap-3">
          <p className="text-sm" aria-live="polite">Photo {selected + 1} of {photos.length}</p>
          <button type="button" aria-label="Close gallery" className="grid size-9 place-items-center rounded-full bg-white/15"
            onClick={() => dialog.current?.close()}><X size={18} aria-hidden="true" /></button>
        </div>
        {selected < photos.length && <img src={photos[selected].src} alt={photos[selected].alt} className="mx-auto max-h-[70vh] max-w-full rounded-xl object-contain" />}
        {photos.length > 1 && (
          <div className="mt-3 flex justify-center gap-3">
            <button type="button" aria-label="Previous photo" className="rounded-full bg-white/15 p-2" onClick={() => stepPhoto(-1)}><ChevronLeft aria-hidden="true" size={18} /></button>
            <button type="button" aria-label="Next photo" className="rounded-full bg-white/15 p-2" onClick={() => stepPhoto(1)}><ChevronRight aria-hidden="true" size={18} /></button>
          </div>
        )}
      </dialog>
    </section>
  );
}

export function VehicleDetailsContent({ vehicle, vehicles, preview = false }: { vehicle: Rental; vehicles: Rental[]; preview?: boolean }) {
  const directory = useDirectory();
  const equipment = groupedEquipment(vehicle.equipmentKeys, directory?.equipment);
  const similarVehicles = vehicles.filter((item) => item.id !== vehicle.id && item.city === vehicle.city).slice(0, 3);
  const Content = preview ? 'div' : 'main';

  useEffect(() => {
    if (!preview) document.title = `${vehicle.title} | Moveon Motors`;
  }, [vehicle.title, preview]);

  return (
    <div className={`bg-surface-low font-body text-on-surface ${preview ? '' : 'min-h-screen pb-20 lg:pb-0'}`}>
      {!preview && <Navbar activeSection="details" />}
      <Content className="mx-auto max-w-[1200px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        {!preview && (
          <nav aria-label="Breadcrumb" className="mb-5 flex flex-wrap items-center gap-2 text-sm text-on-surface-variant">
            <Link to="/browse" className="inline-flex items-center gap-1.5 font-semibold text-primary hover:underline">
              <ArrowLeft aria-hidden="true" size={15} /> Explore rentals
            </Link>
            <span aria-hidden="true">/</span>
            <span aria-current="page" className="break-words">{vehicle.title}</span>
          </nav>
        )}
        <header className="mb-5 sm:mb-6">
          <div className="mb-2 flex flex-wrap items-center gap-2.5 text-xs font-medium text-primary">
            <span className="rounded-full border border-outline-variant bg-white px-3 py-1">{vehicle.type}</span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-success-container px-3 py-1 text-on-success-container">
              <BadgeCheck aria-hidden="true" size={15} /> Verified
            </span>
          </div>
          <h1 className="break-words font-headline text-headline-lg-mobile lg:text-headline-lg">{vehicle.title}</h1>
          <p className="mt-2 flex items-center gap-1.5 text-body-md text-on-surface-variant">
            <MapPin size={16} aria-hidden="true" className="shrink-0 text-primary" />{vehicle.locationDetail}
          </p>
        </header>

        <div className="grid min-w-0 gap-4 sm:gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(300px,22rem)] lg:items-start">
          <div className="min-w-0 lg:col-start-1 lg:row-start-1"><VehicleGallery vehicle={vehicle} /></div>
          <div className="min-w-0 lg:sticky lg:top-24 lg:col-start-2 lg:row-start-1 lg:row-span-2">
            <VehicleBookingCard vehicle={vehicle} preview={preview} />
          </div>
          <div className="grid min-w-0 gap-4 sm:gap-5 lg:col-start-1 lg:row-start-2">
            <section className={sectionStyle}>
              <h2 className={headingStyle}>Vehicle Overview</h2>
              {vehicle.highlights && vehicle.highlights !== vehicle.overview && (
                <p className="mt-2 text-body-md font-semibold text-primary [overflow-wrap:anywhere]">{vehicle.highlights}</p>
              )}
              <p className="mt-2 whitespace-pre-line text-body-md leading-relaxed text-on-surface-variant [overflow-wrap:anywhere]">{vehicle.overview}</p>
              <dl className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-3">
                {vehicle.listingFacts.map(({ label, value }) => (
                  <div key={label} className="min-w-0 rounded-xl bg-surface-low px-3 py-3">
                    <dt className="text-label-sm text-on-surface-variant">{label}</dt>
                    <dd className="mt-1 text-sm font-semibold [overflow-wrap:anywhere]">{value}</dd>
                  </div>
                ))}
              </dl>
            </section>

            <section aria-labelledby="included-equipment" className={sectionStyle}>
              <h2 id="included-equipment" className={headingStyle}>Included equipment</h2>
              {equipment.length === 0 ? (
                <p className="mt-3 text-body-md text-on-surface-variant">No equipment is listed for this vehicle.</p>
              ) : equipment.map(({ group, title, items }) => (
                <div key={group} className="mt-4">
                  <h3 className="mb-2 text-label-lg font-medium text-on-surface-variant">{title}</h3>
                  <ul className="grid list-none gap-2 sm:grid-cols-2">
                    {items.map(({ key, label, Icon }) => (
                      <li key={key} className="flex min-w-0 items-center gap-2.5 rounded-xl border border-outline-variant p-2.5">
                        <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-lg bg-surface-low text-primary"><Icon className="size-4" /></span>
                        <span className="min-w-0 text-sm font-medium [overflow-wrap:anywhere]">{label}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </section>

            <section className={sectionStyle}>
              <h2 className={headingStyle}>Rental pricing and availability</h2>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <dl className="divide-y divide-outline-variant rounded-xl bg-surface-low px-3">
                  {Object.entries(vehicle.priceLabels).map(([period, label]) => (
                    <div key={period} className="flex items-center justify-between gap-2 py-2 text-sm">
                      <dt className="capitalize text-on-surface-variant">{period} rate</dt><dd className="font-semibold">{label}</dd>
                    </div>
                  ))}
                </dl>
                <div className="rounded-xl bg-surface-low p-3">
                  <p className="flex items-center gap-2 text-sm font-semibold text-primary">
                    <CalendarDays size={16} aria-hidden="true" className="shrink-0" />{vehicle.availableFrom}
                  </p>
                  <p className="mt-2 text-sm text-on-surface-variant">
                    Minimum rental {vehicle.minRentalDays} {vehicle.minRentalDays === 1 ? 'day' : 'days'}
                    {vehicle.maxRentalDays && ` · Maximum ${vehicle.maxRentalDays} days`}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {vehicle.preferredDurations.map((duration) => (
                      <span key={duration} className="rounded-full bg-white px-2.5 py-1 text-xs">{duration}</span>
                    ))}
                  </div>
                </div>
              </div>
            </section>
          </div>
        </div>

        {similarVehicles.length > 0 && (
          <section className="mt-8">
            <h2 className={headingStyle}>Similar vehicles nearby</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {similarVehicles.map((item) => (
                <article key={item.id} className="overflow-hidden rounded-2xl border border-outline-variant bg-white">
                  {item.image && <img src={item.image} alt={item.title} loading="lazy" className="aspect-video w-full object-cover" />}
                  <div className="space-y-2 p-4">
                    <h3 className="font-semibold text-on-surface">{item.title}</h3>
                    <p className="line-clamp-2 text-sm text-on-surface-variant">{item.highlights}</p>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-outline-variant pt-3 text-sm font-semibold text-primary">
                      <span>{item.headline}</span>
                      <Link to={`/vehicles/${item.id}`} className="inline-flex items-center gap-1.5 hover:underline">View Details <ArrowRight size={14} aria-hidden="true" /></Link>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}
      </Content>
      {!preview && (
        <>
          <Footer />
          <div className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-3 border-t border-outline-variant bg-white px-4 py-3 lg:hidden">
            <p className="min-w-0 font-headline text-title-md text-primary">{vehicle.headline}</p>
            <a href="#enquiry" className="shrink-0 rounded-full bg-primary px-4 py-2.5 text-sm font-semibold text-white">Choose dates</a>
          </div>
        </>
      )}
    </div>
  );
}
