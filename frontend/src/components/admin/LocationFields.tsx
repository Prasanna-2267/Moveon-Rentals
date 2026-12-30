import { useState } from 'react';
import { indiaDistricts } from '../../../../shared/indiaDistricts';
import { locationLandmark, POPULAR_CITIES } from '../../../../shared/citiesData';
import type { Item } from '../../services/operations';
import { CityLandmarkIcon } from '../icons/CityLandmarkIcons';
import { ADMIN_INPUT_CLASS, ADMIN_LABEL_CLASS } from './ui/tokens';

const labelClass = `grid min-w-0 gap-1 ${ADMIN_LABEL_CLASS}`;
const states = Object.keys(indiaDistricts);

export function LocationFields({ row }: { row?: Partial<Item> }) {
  const [state, setState] = useState(String(row?.state ?? ''));
  const [district, setDistrict] = useState(String(row?.district ?? ''));
  const [icon, setIcon] = useState(String(row?.icon ?? ''));
  const districts = Object.hasOwn(indiaDistricts, state) ? indiaDistricts[state] : [];

  return <>
    <input type="hidden" name="name" value={String(row?.name ?? district)} />
    <input type="hidden" name="status" value={String(row?.status ?? 'active')} />
    <input type="hidden" name="accepts" value={String(row?.accepts ?? 'yes')} />
    <input type="hidden" name="areas" value={String(row?.areas ?? '')} />
    <input type="hidden" name="description" value={String(row?.description ?? '')} />
    <label className={labelClass}>State or union territory
      <select name="state" required value={state} className={ADMIN_INPUT_CLASS}
        onChange={(event) => { setState(event.target.value); setDistrict(''); }}>
        <option value="">Select a state</option>
        {state && !states.includes(state) && <option>{state}</option>}
        {states.map((name) => <option key={name}>{name}</option>)}
      </select>
    </label>
    <label className={labelClass}>District
      <select name="district" required={Boolean(districts.length)} disabled={!state} value={district}
        className={ADMIN_INPUT_CLASS} onChange={(event) => setDistrict(event.target.value)}>
        <option value="">{state && !districts.length ? 'Select a listed state to add a district' : 'Select a district'}</option>
        {district && !districts.includes(district) && <option>{district}</option>}
        {districts.map((name) => <option key={name}>{name}</option>)}
      </select>
    </label>
    <label className={`${labelClass} sm:col-span-2`}>Landing page icon
      <span className="flex items-center gap-2">
        <select name="icon" value={icon} className={ADMIN_INPUT_CLASS} onChange={(event) => setIcon(event.target.value)}>
          <option value="">Automatic</option>
          <option value="generic">Generic city</option>
          {POPULAR_CITIES.map(({ name, landmarkId }) => <option key={landmarkId} value={landmarkId}>{name}</option>)}
        </select>
        <CityLandmarkIcon landmarkId={locationLandmark(district || String(row?.name ?? ''), icon)} className="size-8 shrink-0" />
      </span>
    </label>
  </>;
}
