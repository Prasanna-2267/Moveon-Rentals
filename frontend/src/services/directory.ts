import { useEffect, useState } from 'react';
import type { EquipmentMetadata } from './equipment';
import type { LandmarkId } from '../../../shared/citiesData';

export interface ServiceCity {
  name: string;
  state: string;
  accepts: string;
  district?: string;
  icon?: LandmarkId | '';
}

const DIRECTORY_REVISION = 'mvm_directory_revision';

export function refreshDirectory() {
  window.dispatchEvent(new Event(DIRECTORY_REVISION));
  try { localStorage.setItem(DIRECTORY_REVISION, String(Date.now())); } catch { /* Same-tab refresh still works. */ }
}
interface Directory {
  cities: (ServiceCity & { active: boolean; description: string })[];
  options: { group: string; name: string; label?: string; visible: string }[];
  labels?: Record<string, string>;
  equipment?: EquipmentMetadata;
  content: Record<string, { text: string; image: string; effective: string }>;
  contact: Record<string, string>;
  minPhotos: number;
  maxPhotos: number;
  fileMB: number;
}
export async function directory(): Promise<Directory | undefined> {
  if (!import.meta.env.LOCAL_LISTING_API) return;
  const result = await fetch('/api/directory', { cache: 'no-store' });
  if (!result.ok) throw Error('Unable to load marketplace settings.');
  return result.json();
}
export function useDirectory() {
  const [value, setValue] = useState<Directory>();
  useEffect(() => {
    let live = true;
    let request = 0;
    const refresh = () => {
      const current = ++request;
      return directory()
        .then((v) => {
          if (live && current === request) setValue(v);
        })
        .catch(() => {});
    };
    const onStorage = (event: StorageEvent) => { if (event.key === DIRECTORY_REVISION) void refresh(); };
    refresh();
    window.addEventListener('focus', refresh);
    window.addEventListener(DIRECTORY_REVISION, refresh);
    window.addEventListener('storage', onStorage);
    return () => {
      live = false;
      window.removeEventListener('focus', refresh);
      window.removeEventListener(DIRECTORY_REVISION, refresh);
      window.removeEventListener('storage', onStorage);
    };
  }, []);
  return value;
}
