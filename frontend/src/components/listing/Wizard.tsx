import { useDirectory } from '../../services/directory';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useLocationContext } from '../../context/locationContextStore';
import { listingService, type Correction } from '../../services/listingService';
import { localListing, unavailable } from '../../services/listingApi';
import { registrationPhotoLimits, validateSubmission } from '../../../../shared/listingValidation';
import { today } from '../../../../shared/enquiries';
import { answersWithDefaults, headings, normalize, registrationAnswers, registrationSections, sections, steps, type Answers } from './model';
import { ListingIcon } from './ListingIcon';
import { Fields } from './Fields';
import { Uploads } from './Uploads';
import { Review } from './Review';
import { metadata, useAttachments, type Attachment } from './attachments';

const stepIcons = ['person', 'truck', 'tools', 'calendar', 'photo', 'shield'] as const;
const contactFields = ['owner.full_name', 'owner.mobile', 'owner.whatsapp', 'owner.email'];

const storageKey = 'moveon.listing.v1';
const partnerUrl = (import.meta.env.VITE_PUBLIC_BASE_URL?.trim().replace(/\/+$/, '') || '') + '/partner';
function readDraft(): Answers {
  try {
    const draft = JSON.parse(localStorage.getItem(storageKey) ?? '{}');
    return Object.fromEntries(
      Object.entries(draft).filter(
        ([k, v]) =>
          !k.startsWith('consents.') &&
          (typeof v === 'string' || (Array.isArray(v) && v.every((x) => typeof x === 'string'))),
      ),
    ) as Answers;
  } catch {
    return {};
  }
}
export function Wizard({
  edit,
  initialFiles,
  initialAnswers,
  adminDraft,
}: {
  edit?: Correction;
  initialFiles?: Attachment[];
  initialAnswers?: Answers;
  adminDraft?: {
    id: string;
    revision: number;
    save: (answers: Answers) => Promise<void>;
    backToDrafts: () => void;
  };
}) {
  const simplified = !edit || edit.submissionVersion === 2;
  const [raw, setRaw] = useState(() => initialAnswers ?? readDraft());
  const [currentYear] = useState(() => new Date().getFullYear());
  const [registrationStep, setRegistrationStep] = useState(0);
  const [previewStep, setPreviewStep] = useState<number | null>(null);
  const [editing, setEditing] = useState(false);
  const [attempt, setAttempt] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [reference, setReference] = useState('');
  const form = useRef<HTMLFormElement>(null);
  const currentAnswers = useRef(raw);
  const [postal, setPostal] = useState<{ pin: string; state?: string; error?: string }>();
  const [retryPin, setRetryPin] = useState(0);
  const sending = useRef(false);
  const key = useRef('');
  const dir = useDirectory();
  const { serviceCities } = useLocationContext();
  const options = dir?.options.filter((o) => o.visible !== 'no');
  const categories = options?.filter((o) => o.group === 'category').map((o) => o.name);
  const equipment = options
    ? [...new Set([
      ...options.filter((o) => o.group !== 'category').map((o) => o.name),
      ...(Array.isArray(edit?.vehicle.equipment) ? edit.vehicle.equipment : []),
    ])]
    : undefined;
  const managed = serviceCities.filter((city) => city.accepts !== 'no');
  const available = [...new Set([
    ...managed.map((city) => city.name),
    ...(!simplified && edit ? [edit.owner.city, edit.vehicle.city].filter(Boolean).map(String) : []),
  ])];
  const states = [...new Set(['Tamil Nadu', ...managed.map((city) => city.state)])];
  const pin = String(raw['owner.pin'] ?? '');
  const validPin = /^[1-9]\d{5}$/.test(pin);
  const storedLocation: typeof postal = edit?.submissionVersion === 2 && pin === edit.owner.pin
    ? { pin, state: edit.owner.state } : undefined;
  const location = storedLocation ?? (postal?.pin === pin ? postal : undefined);
  const cityChoices = location?.state
    ? (dir?.cities ?? []).filter((city) =>
      city.active && city.accepts !== 'no' && city.state === location.state).map((city) => city.name)
    : [];
  const waitingForPin = simplified && validPin && !location;
  const rules = {
    simplified,
    categories,
    equipment,
    minPhotos: dir?.minPhotos,
    maxPhotos: dir?.maxPhotos,
    maxBytes: dir ? dir.fileMB * 1048576 : undefined,
    supportedLocation: (city: string, state = 'Tamil Nadu') => simplified
      ? state === location?.state && (cityChoices.includes(city) || Boolean(storedLocation && city === edit?.owner.city))
      : (!state || state === (managed.find((c) => c.name === city)?.state || 'Tamil Nadu')) &&
        available.some((c) => c.toLowerCase() === city.toLowerCase()),
    currentYear,
    earliestAvailability: simplified && !edit ? today() : undefined,
  };
  const files = useAttachments(initialFiles, dir ? dir.fileMB * 1048576 : undefined);
  const selectedEquipment = raw['vehicle.equipment'];
  const eligibleAnswers = equipment && Array.isArray(selectedEquipment)
    ? { ...raw, 'vehicle.equipment': selectedEquipment.filter((key) => equipment.includes(key)) }
    : raw;
  const answers = simplified
    ? registrationAnswers({
      ...eligibleAnswers,
      'owner.city': location?.state ? raw['owner.city'] ?? (storedLocation ? edit?.owner.city : '') ?? '' : '',
      'owner.state': location?.state ?? '',
    })
    : answersWithDefaults(eligibleAnswers);
  const pages = simplified ? registrationSections(answers, cityChoices, currentYear, categories, equipment, rules.earliestAvailability)
    : sections(answers, available, categories, equipment, states);
  const fields = pages.map((p) => p.flatMap((s) => s.fields));
  const values = normalize(fields.flat(), answers, simplified);
  const payload = {
    ...values,
    ...(simplified && !edit ? { submissionVersion: 2 } : {}),
    photos: files.items.filter((f) => f.kind === 'photos').map(metadata),
    documents: files.items.filter((f) => f.kind === 'documents').map(metadata),
  };
  const validation = validateSubmission(payload, rules);
  const preview = previewStep !== null;
  const step = previewStep ?? registrationStep;
  const lastStep = steps.length - 1;
  const unfinishedUploads = files.items.some((item) => !item.uploadId);
  const pendingPin = (i: number) => i === 0 && waitingForPin ? 'owner.pin' : undefined;
  const firstError = (i: number) => {
    const error = fields[i].find(({ path }) => validation[path])?.path ?? Object.keys(validation).find(
      (k) =>
        (i === 3 && k === 'rates') ||
        (i === 4 && /^(photos|documents)/.test(k)) ||
        (i === 5 && k.startsWith('consents.')),
    );
    return simplified && !location?.state && (error === 'owner.city' || error === 'owner.state') ? 'owner.pin'
      : simplified && error === 'rates' ? 'vehicle.preferred_periods' : error;
  };

  const useStoredLocation = Boolean(storedLocation);
  useEffect(() => {
    if (!simplified || !validPin || useStoredLocation) return;
    const controller = new AbortController();
    void listingService.postal(pin, controller.signal)
      .then((result) => { if (!controller.signal.aborted) setPostal({ pin, ...result }); })
      .catch((err: Error) => { if (!controller.signal.aborted) setPostal({ pin, error: err.message }); });
    return () => controller.abort();
  }, [pin, retryPin, simplified, useStoredLocation, validPin]);

  function storeAnswers(next: Answers) {
    currentAnswers.current = next;
    setRaw(next);
    if (adminDraft || edit) return;
    try {
      const draft = Object.fromEntries(Object.entries(next).filter(([k]) => !k.startsWith('consents.')));
      localStorage.setItem(storageKey, JSON.stringify(draft));
    } catch {
      // The current form remains usable if browser storage is disabled.
    }
  }

  function set(path: string, value: string | string[]) {
    const next = { ...currentAnswers.current, [path]: value };
    if (simplified && path === 'owner.pin' && value !== pin) {
      delete next['owner.city'];
      setPostal(undefined);
    }
    if (simplified && path === 'vehicle.preferred_periods') next.registration_periods = 'yes';
    storeAnswers(next);
    setError('');
  }
  function scroll(path?: string) {
    requestAnimationFrame(() => {
      const target = path ? form.current?.querySelector<HTMLElement>('[data-path="' + path + '"]') : null;
      const element = target ?? document.getElementById('listing');
      element?.scrollIntoView({ block: 'start' });
      if (target) target.querySelector<HTMLElement>('input:not([type="hidden"]):enabled,select:enabled,textarea:enabled,button:enabled')?.focus({ preventScroll: true });
      else element?.focus({ preventScroll: true });
    });
  }
  function validateBefore(index: number) {
    for (let i = 0; i < index; i++) {
      const waiting = pendingPin(i);
      const errorPath = waiting ?? firstError(i);
      if (errorPath || (i === 4 && unfinishedUploads)) {
        setRegistrationStep(i);
        setAttempt(!waiting);
        scroll(errorPath);
        return false;
      }
    }
    return true;
  }
  function go(index: number, fromReview = false) {
    if (preview) {
      setPreviewStep(index);
      scroll();
      return;
    }
    if (index > registrationStep && !validateBefore(index)) return;
    setRegistrationStep(index);
    setEditing(fromReview);
    setAttempt(false);
    setError('');
    scroll();
  }
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy || sending.current) return;
    if (step < lastStep) {
      go(!preview && editing ? lastStep : step + 1);
      return;
    }
    if (preview || !validateBefore(steps.length)) return;
    sending.current = true;
    setBusy(true);
    try {
      key.current ||= crypto.randomUUID();
      const result = await listingService.submit(
        payload,
        key.current,
        await files.session(),
        edit,
        adminDraft,
      );
      try {
        if (!edit && !adminDraft) localStorage.removeItem(storageKey);
      } catch {
        // A submitted request remains successful if draft storage is unavailable.
      }
      setReference(result);
      files.clear();
      currentAnswers.current = {};
      setRaw({});
      scroll();
    } catch (err) {
      setError(err instanceof Error ? err.message : unavailable);
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }
  const title = !edit && step === 0 ? 'Owner Information' : steps[step];
  const visibleSections = pages[step];
  const [contact, ...address] = visibleSections;
  const showOwner = !edit && step === 0;
  const showErrors = attempt && !preview;
  const props = {
    equipmentIcons: !adminDraft,
    correcting: !!edit, answers, set, errors: showErrors ? validation : {},
    fieldStatus: {
      'owner.pin': { text: waitingForPin ? 'Looking up state…' : location?.error ?? '' },
      'owner.city': { text: location?.state && dir && !cityChoices.length
        ? `Moveon isn’t accepting new listings in ${location.state} yet.` : '' },
    },
  };
  const photoLimits = simplified ? registrationPhotoLimits(dir?.minPhotos, dir?.maxPhotos) : undefined;
  return (
    <div id="listing" className="lv-wizard" tabIndex={-1}>
      {reference ? (
        <div className="lv-success">
          <div className="lv-tick">✓</div>
          <h2>Vehicle submitted for review</h2>
          <p role="status">Moveon admins can now review your request. Your reference is</p>
          <strong>{reference}</strong>
          <p>Your request stays private during review. Only approved vehicle details and photos can be published.</p>
          {adminDraft ? (
            <button type="button" className="lv-primary" onClick={adminDraft.backToDrafts}>
              Back to Manual drafts
            </button>
          ) : (
            <>
              <p>Sign in with the email you used for this listing to see its review status.</p>
              <a href={partnerUrl} className="lv-primary">Track your listing</a>
            </>
          )}
        </div>
      ) : (
        <>
          {adminDraft && (
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await adminDraft.save(
                    Object.fromEntries(Object.entries({ ...raw, 'owner.city': answers['owner.city'], 'owner.state': answers['owner.state'] })
                      .filter(([k, value]) => !k.startsWith('consents.') && value !== undefined)),
                  );
                } catch (e) {
                  setError((e as Error).message);
                } finally {
                  setBusy(false);
                }
              }}
            >
              Save answers and exit · Reattach files on return
            </button>
          )}
          <nav className="lv-stepper" aria-label="Listing progress">
            <div className="lv-stepper-heading">
              <p aria-live="polite">Step {step + 1} of {steps.length}</p>
              {localListing && !edit && (
                <button type="button" className="lv-preview-button" aria-pressed={preview} disabled={busy}
                  onClick={() => {
                    setPreviewStep(preview ? null : step);
                    scroll();
                  }}>
                  {preview ? 'Exit preview' : 'Preview all 6 steps'}
                </button>
              )}
            </div>
            <ol aria-label="Registration steps">
              {steps.map((name, i) => (
                <li key={name} aria-current={step === i ? 'step' : undefined}>
                  <button
                    type="button"
                    disabled={busy || (!preview && !edit && i >= step)}
                    onClick={() => go(i)}
                    aria-label={name}
                    title={name}
                  >
                    <span aria-hidden="true">{i + 1}</span>{name}
                  </button>
                </li>
              ))}
            </ol>
          </nav>
          <form className="lv-wizard-form" noValidate ref={form} onSubmit={submit}>
            {edit ? (
              <h2>{headings[step]}</h2>
            ) : (
              <div className="lv-step-title">
                <span className="lv-icon">
                  <ListingIcon name={stepIcons[step]} />
                </span>
                <div>
                  <h2>{title}</h2>
                  <p>{showOwner ? 'Tell us about yourself to get started.' : headings[step]}</p>
                </div>
              </div>
            )}
            {edit && (
              <p className="lv-notice" role="status">
                You can correct your rental rates. Deposits, taxes and other charges are locked.
              </p>
            )}
            {preview && <p className="lv-notice" role="status">Preview mode. You can explore each step. Exit preview to submit a listing.</p>}
            {!edit && (
              <aside className="lv-verification">
                <ListingIcon name="shield" />
                <p><strong>Admin Verification Notice:</strong> All submitted listings require Moveon admin verification of ownership and equipment before publication.</p>
              </aside>
            )}
            {edit && step !== 4 && <p className="lv-muted">* Required fields</p>}
            {step === 0 && location?.error && (
              <button type="button" onClick={() => { setPostal(undefined); setRetryPin((n) => n + 1); }}>
                Retry PIN lookup
              </button>
            )}
            <fieldset disabled={busy}>
              {showOwner ? (
                <>
                  <Fields
                    sections={[
                      { ...contact, fields: contact.fields.filter((f) => contactFields.includes(f.path)) },
                    ]}
                    {...props}
                  />
                  <Fields
                    sections={[
                      {
                        title: 'Owner details',
                        fields: contact.fields.filter((f) => !contactFields.includes(f.path)),
                      },
                      ...address,
                    ]}
                    {...props}
                  />
                </>
              ) : (
                <Fields sections={visibleSections} {...props} />
              )}
              {step === 4 && (
                <Uploads
                  files={files}
                  minPhotos={photoLimits?.min ?? dir?.minPhotos}
                  maxPhotos={photoLimits?.max ?? dir?.maxPhotos}
                  maxMB={dir?.fileMB}
                  identityDocuments={simplified}
                  errors={validation}
                  attempted={showErrors}
                />
              )}
              {step === 5 && (
                <Review
                  {...props}
                  pages={pages}
                  items={files.items}
                  values={values}
                  edit={(i) => go(i, true)}
                />
              )}
            </fieldset>
            {showErrors && firstError(step) && (
              <p role="alert" className="lv-error">
                Please check the highlighted fields above.
              </p>
            )}
            {showErrors && step === 4 && unfinishedUploads && (
              <p role="alert" className="lv-error">
                Finish all uploads or remove unsuccessful files before continuing.
              </p>
            )}
            {!preview && error && (
              <p role="alert" className="lv-error">
                {error}
              </p>
            )}
            <div className="lv-buttons">
              {step > 0 && (
                <button disabled={busy} type="button" onClick={() => go(step - 1)}>
                  Back
                </button>
              )}
              <button disabled={busy || (preview ? step === lastStep : !!pendingPin(step))} className="lv-primary" type="submit">
                {busy
                  ? 'Submitting…'
                  : step === 5
                    ? edit
                      ? 'Resubmit for review'
                      : 'Submit Vehicle for Verification'
                    : !preview && editing
                      ? 'Return to review'
                      : step === 4
                        ? 'Review listing'
                        : edit
                          ? 'Continue'
                          : 'Next Step'}{' '}
                <span aria-hidden="true">→</span>
              </button>
            </div>
          </form>
        </>
      )}
    </div>
  );
}
