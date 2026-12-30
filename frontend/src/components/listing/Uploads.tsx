import { useState } from 'react';
import { AlertCircle, Check, Eye, FileText, RotateCw, Trash2 } from 'lucide-react';
import { documentTypes, registrationDocumentTypes, uploads } from '../../../../shared/listingValidation';
import { ListingDropdown } from './ListingDropdown';
import { caption } from './model';
import type { Attachment, useAttachments } from './attachments';

function UploadedDocument({ item, files, errors, index, attempted, identityDocuments, showDocumentExpiry }: {
  item: Attachment;
  files: ReturnType<typeof useAttachments>;
  errors: Record<string, string>;
  index: number;
  attempted: boolean;
  identityDocuments: boolean;
  showDocumentExpiry: boolean;
}) {
  const key = 'documents.' + index;
  const invalid = Boolean(errors[key + '.type'] || errors[key + '.size']);
  const issue = invalid ? 'Unsupported format or file size. Remove and replace this file.' : item.error;
  const ready = Boolean(item.uploadId) && !issue;
  const title = item.document_type ? caption(item.document_type) : item.file.name;
  const labelId = 'document-name-' + item.id;

  return (
    <article className="lv-document-card" aria-labelledby={labelId}>
      <div className="lv-document-summary">
        <span className="lv-document-icon"><FileText size={19} aria-hidden="true" /></span>
        <div className="lv-document-name">
          <strong id={labelId}>{title}</strong>
          {item.document_type && <span>{item.file.name}</span>}
        </div>
        <span className="lv-document-status" data-status={issue ? 'error' : ready ? 'ready' : 'uploading'} role="status">
          {issue ? <><AlertCircle size={14} aria-hidden="true" /> Upload issue</>
            : ready ? <><Check size={14} aria-hidden="true" /> Ready</> : 'Uploading'}
        </span>
      </div>
      {issue && <p className="lv-error">{issue}</p>}
      {!issue && !ready && <progress max="100" value={item.percent} aria-label={'Uploading ' + item.file.name} />}
      {item.existing ? (
        <label className="lv-document-field">
          Replace document
          <input className="block max-w-full text-sm" type="file" accept={uploads.documents.types.join(',')}
            onChange={(e) => {
              const replacement = e.target.files?.[0];
              if (replacement) files.add('documents', [replacement], item);
            }} />
        </label>
      ) : (
        <>
          {(!identityDocuments || !item.document_type) && (
            <label className="lv-document-field">
              Document type
              <ListingDropdown field="document_type" placeholder="Select document type"
                options={identityDocuments ? registrationDocumentTypes : documentTypes} value={item.document_type}
                onChange={(e) => files.patch(item.id, { document_type: e.target.value })} />
            </label>
          )}
          {attempted && errors[key + '.document_type'] && <span className="lv-error">Choose a document type.</span>}
          {showDocumentExpiry && (
            <>
              <label className="lv-document-field">
                Expiry, if applicable
                <input type="date" value={item.expiry}
                  onChange={(e) => files.patch(item.id, { expiry: e.target.value })} />
              </label>
              {errors[key + '.expiry'] && <span className="lv-error">Check the expiry date.</span>}
            </>
          )}
        </>
      )}
      <div className="lv-document-actions">
        {!item.existing && !invalid && (
          <a data-clean="" href={item.url} target="_blank" rel="noopener noreferrer" aria-describedby={labelId}>
            <Eye size={16} aria-hidden="true" /> Preview document
          </a>
        )}
        {item.error && !invalid && (
          <button data-clean="" type="button" onClick={() => files.start(item)} aria-describedby={labelId}>
            <RotateCw size={15} aria-hidden="true" /> Retry
          </button>
        )}
        <button data-clean="" className="lv-document-remove" type="button" onClick={() => files.remove(item)}
          aria-describedby={labelId}>
          <Trash2 size={15} aria-hidden="true" /> Remove
        </button>
      </div>
    </article>
  );
}

export function Uploads({
  files,
  errors,
  attempted,
  minPhotos,
  maxPhotos,
  maxMB,
  identityDocuments = false,
  showDocumentExpiry = false,
  kinds = ['photos', 'documents'],
}: {
  files: ReturnType<typeof useAttachments>;
  errors: Record<string, string>;
  attempted: boolean;
  minPhotos?: number;
  maxPhotos?: number;
  maxMB?: number;
  identityDocuments?: boolean;
  showDocumentExpiry?: boolean;
  kinds?: ('photos' | 'documents')[];
}) {
  const [overLimit, setOverLimit] = useState('');
  const [documentType, setDocumentType] = useState('');
  const effectiveMaxMB = maxMB ?? uploads.maxBytes / 1048576;
  return (
    <>
      {kinds.map((kind) => {
        const photos = kind === 'photos';
        const list = files.items.filter((i) => i.kind === kind);
        const limit = photos
          ? {
              ...uploads.photos,
              min: minPhotos ?? uploads.photos.min,
              max: maxPhotos ?? uploads.photos.max,
            }
          : uploads.documents;
        return (
          <section className={identityDocuments ? 'lv-section lv-attachments' : 'lv-section'} key={kind} data-path={kind}>
            <h3>
              {photos ? 'Vehicle photos' : 'Verification documents'}{' '}
              <small>
                {list.length} / {limit.max}
              </small>
            </h3>
            <p>
              {photos
                ? 'Add clear photos of the exterior, kitchen and equipment. Choose a cover photo and arrange the display order.'
                : identityDocuments
                  ? 'Optional. Documents are private and used for verification.'
                  : 'Optional. Upload ownership or supporting documents for verification.'}
            </p>
            {identityDocuments && !photos && (
              <div className="lv-document-picker">
                <label htmlFor="listing-document-type">Document type</label>
                <ListingDropdown id="listing-document-type" field="document_type"
                  placeholder="Select document type" options={registrationDocumentTypes}
                  value={documentType} onChange={(e) => setDocumentType(e.target.value)} />
                {documentType === 'masked_aadhaar' && <p>Upload a copy with the first eight Aadhaar digits hidden.</p>}
              </div>
            )}
            <label className="lv-drop">
              <input
                type="file"
                className="sr-only"
                multiple={photos || !identityDocuments}
                accept={limit.types.join(',')}
                disabled={list.length >= limit.max || (identityDocuments && !photos && !documentType)}
                onChange={(e) => {
                  const selected = Array.from(e.target.files ?? []);
                  e.target.value = '';
                  if (selected.length + list.length > limit.max) {
                    setOverLimit(kind);
                    return;
                  }
                  setOverLimit('');
                  files.add(kind, selected, undefined, documentType);
                  if (identityDocuments && !photos && selected.length) setDocumentType('');
                }}
              />
              <svg
                width="26"
                height="26"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M12 16V3m-5 5 5-5 5 5M4 14v6h16v-6" />
              </svg>
              <strong>{photos ? 'Add photos' : identityDocuments ? 'Add document' : 'Add documents'}</strong>
              <span>
                {limit.min ? limit.min + '–' + limit.max : 'Up to ' + limit.max} files ·{' '}
                {limit.types.map((t) => t.split('/')[1].toUpperCase()).join(', ')} ·{' '}
                {effectiveMaxMB} MB each
              </span>
            </label>
            {overLimit === kind && (
              <p role="alert" className="lv-error">
                No files added. Select up to {limit.max - list.length} more {kind}.
              </p>
            )}
            {attempted && errors[kind] && (
              <p className="lv-error">
                Choose {limit.min}–{limit.max} {kind}.
              </p>
            )}
            <div className={!photos ? 'lv-document-list' : identityDocuments ? 'lv-photo-grid' : undefined}>
              {list.map((item, index) => {
                if (!photos) return <UploadedDocument key={item.id} item={item} files={files} errors={errors}
                  index={index} attempted={attempted} identityDocuments={identityDocuments} showDocumentExpiry={showDocumentExpiry} />;
                const key = kind + '.' + index;
                const invalid = errors[key + '.type'] || errors[key + '.size'];
                return (
                  <div className="lv-file" key={item.id}>
                    {!invalid && <img src={item.url} alt={'Vehicle photo ' + (index + 1)} />}
                    <div className="min-w-0 flex-1">
                      <strong>{item.file.name}</strong>
                      {invalid ? (
                        <p className="lv-error">
                          Unsupported format or file size. Remove and replace this file.
                        </p>
                      ) : item.error ? (
                        <p className="lv-error">
                          {item.error}{' '}
                          <button type="button" onClick={() => files.start(item)}>
                            Retry
                          </button>
                        </p>
                      ) : item.uploadId ? (
                        <p>Ready {item.cover ? '· Cover photo' : ''}</p>
                      ) : (
                        <progress max="100" value={item.percent} aria-label={'Uploading ' + item.file.name} />
                      )}
                      <div className="flex flex-wrap gap-x-3">
                          <button
                            type="button"
                            aria-label="Move photo earlier"
                            disabled={!index}
                            onClick={() => files.move(item, list[index - 1])}
                          >
                            ↑
                          </button>
                          <button
                            type="button"
                            aria-label="Move photo later"
                            disabled={index === list.length - 1}
                            onClick={() => files.move(item, list[index + 1])}
                          >
                            ↓
                          </button>
                          {!item.cover && (
                            <button type="button" onClick={() => files.cover(item)}>
                              Set cover
                            </button>
                          )}
                        <button type="button" onClick={() => files.remove(item)}>
                          Remove
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
    </>
  );
}
