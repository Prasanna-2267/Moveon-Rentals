import { challenge, post, localListing, unavailable } from './listingApi';

export interface EditAccess {
  id: string;
  token: string;
}
export interface StoredFile {
  uploadId: string;
  name: string;
  size: number;
  type: string;
  document_type: string | null;
  expiry: string | null;
  cover: boolean;
}
export interface Correction extends EditAccess {
  submissionVersion?: number;
  reference: string;
  reason: string;
  revision: number;
  owner: Record<string, string>;
  vehicle: Record<string, string | boolean | number | string[]>;
  rates: Record<string, number | 'quote'>;
  photos: StoredFile[];
  documents: StoredFile[];
}
export interface RateCorrection extends Pick<
  Correction,
  'reference' | 'id' | 'token' | 'rates' | 'revision'
> {
  ratesOnly: true;
}
export const listingService = {
  async postal(pin: string, signal: AbortSignal): Promise<{ state: string }> {
    const response = await fetch('/api/postal-lookup?' + new URLSearchParams({ pin }), { signal });
    if (!response.ok && response.status >= 500) {
      throw new Error('PIN lookup is temporarily unavailable.');
    }
    const data = await response.json();
    if (!response.ok) throw new Error(data.message);
    return data;
  },
  async open(access: EditAccess): Promise<Correction | RateCorrection> {
    const result = await post<Correction | RateCorrection>('corrections/' + access.id + '/open', {
      token: access.token,
    });
    return { ...result, ...access };
  },
  async correctRates(edit: RateCorrection, rates: RateCorrection['rates']) {
    const turnstile = await challenge('submit_listing');
    const reply = await post<{ reference: string }>('corrections/' + edit.id + '/submit', {
      token: edit.token,
      revision: edit.revision,
      data: { rates },
      turnstile,
    });
    if (reply.reference !== edit.reference) throw Error('Could not confirm the change. Contact Moveon.');
  },
  async photo({ id, token }: EditAccess, photo: string, signal: AbortSignal) {
    if (!localListing) throw Error(unavailable);
    const r = await fetch('/api/corrections/' + id + '/photo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, photo }),
      signal,
    });
    if (!r.ok || r.headers.get('Content-Type') !== 'image/jpeg')
      throw Error('Unable to load the saved photos. Refresh your private link.');
    return r.blob();
  },
  async submit(
    data: unknown,
    key: string,
    session: string,
    edit?: Correction,
    draft?: { id: string; revision: number },
  ) {
    const turnstile = await challenge('submit_listing');
    const result = await post<{ reference: string }>(
      edit ? 'corrections/' + edit.id + '/submit' : draft ? 'admin/submit-draft' : 'listings',
      {
        data,
        turnstile,
        draft: draft && { id: draft.id, revision: draft.revision },
        ...(edit && { token: edit.token, revision: edit.revision }),
      },
      session,
      key,
    );
    if (typeof result.reference !== 'string' || !/^MOV-LST-\d+$/.test(result.reference)) {
      throw new Error('No submission reference received. Retry to check your request.');
    }
    return result.reference;
  },
};
