import { ListingIcon } from './ListingIcon';
import { CityDropdown, ListingDropdown } from './ListingDropdown';
import { lockedField } from '../../../../shared/corrections';
import { caption, type Answers, type Field, type Section } from './model';
import { useDirectory } from '../../services/directory';
import { groupedEquipment } from '../../services/equipment';
import { AdminDatePicker } from '../admin/AdminDatePicker';
import { today } from '../../../../shared/enquiries';

export interface FieldProps {
  correcting?: boolean;
  equipmentIcons?: boolean;
  answers: Answers;
  set: (key: string, value: string | string[]) => void;
  errors: Record<string, string>;
  fieldStatus?: Record<string, { text: string }>;
}
const icons: Record<string, 'person' | 'mail' | 'phone' | 'chat' | undefined> = {
  'owner.full_name': 'person',
  'owner.email': 'mail',
  'owner.mobile': 'phone',
  'owner.whatsapp': 'chat',
} as const;
const measurementInput = /^\d*(?:\.\d*)?$/;

function errorMessage(field: Field, error: string, value: string | string[]) {
  const label = field.label.toLowerCase();
  if (field.path.endsWith('.pin')) return 'Use a six-digit Indian PIN code.';
  if (field.type === 'city') return 'Choose a supported city from the list.';
  if (field.type === 'tel') return field.indianMobile ? error : 'Use a valid phone number with its country code.';
  if (field.type === 'email') return value ? 'Use a valid email address.' : 'Email address is required.';
  if (field.path === 'owner.full_name') return value ? 'Name must be 200 characters or fewer.' : 'Full name is required.';
  if (field.type === 'measurement' && !value) return `${field.label} is required.`;
  if (error !== 'Required' && error !== 'Enter a valid value') return error;
  if (field.path === 'vehicle.max_duration') return 'Enter a maximum duration at least as long as the minimum.';
  if (field.type === 'money') return `Enter ${label} in rupees, with up to two decimal places.`;
  if (field.type === 'number') return `Enter a valid ${label}.`;
  if (field.path === 'vehicle.available_from') return 'Choose a valid start date.';
  if (field.type === 'date') return `Choose a valid ${label}.`;
  if (field.type === 'select' || field.type === 'multi') return `Choose an option for ${label}.`;
  if (field.type === 'yesno') return 'Choose Yes or No.';
  return `${field.label} is required.`;
}

function Control({ field, answers, set, errors, correcting, fieldStatus, equipmentIcons, dir }: FieldProps & {
  field: Field;
  dir: ReturnType<typeof useDirectory>;
}) {
  const { path, label, type, options = [], optional, hint, locked, indianMobile } = field;
  const labelFor = (key: string) => dir?.labels?.[key] || caption(key);
  const choices = path === 'vehicle.equipment'
    ? groupedEquipment(options, dir?.equipment).flatMap(({ title, items }) =>
      items.map(({ key, label, Icon }, index) => ({ key, label, Icon, heading: index === 0 ? title : undefined })),
    )
    : options.map((key) => ({ key, label: labelFor(key), Icon: undefined, heading: undefined }));
  const icon = !correcting && icons[path];
  const value = answers[path] ?? '';
  const error = errors[path];
  const status = fieldStatus?.[path];
  const check = path === 'owner.whatsapp' ? 'same' : path === 'rates.event' && optional ? 'quote' : null;
  const disabled = !!check && answers[check] === 'yes';
  const attr = {
    id: path,
    name: path,
    disabled: locked || disabled || (correcting && lockedField(path)),
    'aria-invalid': !!error,
    'aria-describedby': [indianMobile && path + '-prefix', error && path + '-error', status?.text && path + '-status'].filter(Boolean).join(' ') || undefined,
    value: indianMobile ? String(value).replace(/^\+91[\s()-]*/, '') : disabled && check === 'quote' ? '' : value,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
      const nextValue = e.target.value;
      if (type === 'measurement' && !measurementInput.test(nextValue.trim())) {
        const previous = String(value);
        // Let users erase an invalid value restored from an older draft.
        if (measurementInput.test(previous.trim()) || nextValue.length >= previous.length) return;
      }
      if (!indianMobile) {
        set(path, nextValue);
        return;
      }
      const digits = /^(?:\+91)?(\d{0,10})$/.exec(nextValue.replace(/[\s()-]/g, ''))?.[1];
      if (digits !== undefined) set(path, '+91' + digits);
    },
  };
  const multi = type === 'multi';
  const choice = multi || type === 'yesno';
  const title = (
    <>
      {label}
      {!optional && (
        <span aria-hidden="true" className="text-emerald">
          {' '}
          *
        </span>
      )}
    </>
  );
  const selected = Array.isArray(value) ? value : [];
  return (
    <div className={'lv-field ' + (multi || type === 'area' ? 'lv-wide' : '')} data-path={path}>
      {choice ? (
        <fieldset disabled={attr.disabled} aria-invalid={!!error} aria-describedby={attr['aria-describedby']}>
          <legend>{title}</legend>
          <div className={multi ? 'lv-multi' : 'lv-toggle'}>
            {choices.map(({ key, label: optionLabel, Icon, heading }) => {
              const checked = multi ? selected.includes(key) : value === key;
              return (
                <div key={key} className="contents">
                  {heading && <strong className="lv-wide">{heading}</strong>}
                  <label>
                    <input
                      type={multi ? 'checkbox' : 'radio'}
                      name={path}
                      value={key}
                      checked={checked}
                      onChange={() =>
                        set(
                          path,
                          multi ? (checked ? selected.filter((k) => k !== key) : [...selected, key]) : key,
                        )
                      }
                    />
                    {equipmentIcons && Icon && <Icon className="size-4 shrink-0 text-primary" aria-hidden="true" />}
                    <span>{optionLabel}</span>
                  </label>
                </div>
              );
            })}
          </div>
        </fieldset>
      ) : (
        <>
          <label htmlFor={path}>{title}</label>
          {type === 'select' ? (
            <ListingDropdown
              {...attr}
              field={path}
              options={options}
              placeholder={
                path === 'owner.owner_type'
                  ? 'Select owner type'
                  : path === 'owner.contact_preference'
                    ? 'Select contact method'
                    : path === 'vehicle.manufacture_year' ? 'Select year' : 'Select an option'
              }
            />
          ) : type === 'city' ? (
            <CityDropdown
              {...attr}
              value={String(value)}
              options={options}
              choose={(city) => set(path, city)}
            />
          ) : path === 'vehicle.available_from' ? (
            <AdminDatePicker id={path} name={path} variant="listing" value={String(value)}
              placeholder="Select a start date" ariaLabel={label} minDate={field.min} todayDate={today()}
              invalid={!!error} describedBy={attr['aria-describedby']} disabled={attr.disabled}
              onChange={(date) => set(path, date)} />
          ) : type === 'area' ? (
            <textarea {...attr} rows={path === 'vehicle.description' || /address$/.test(path) ? 3 : 2} placeholder={hint}
              autoComplete={path === 'owner.address' ? 'street-address' : undefined} />
          ) : (
            <>
              <div className={type === 'money' ? 'lv-money' : indianMobile ? 'lv-contact-input lv-indian-mobile' : icon ? 'lv-contact-input' : ''}>
                {icon && <ListingIcon name={icon} />}
                {indianMobile && <span id={path + '-prefix'} className="lv-phone-prefix">+91</span>}
                {type === 'money' && <span>₹</span>}
                <input
                  {...attr}
                  min={field.min}
                  type={type === 'money' || type === 'measurement' ? 'text' : type}
                  step={type === 'number' ? 'any' : undefined}
                  inputMode={type === 'money' || type === 'measurement' ? 'decimal' : indianMobile || path.endsWith('.pin') ? 'numeric' : undefined}
                  autoComplete={path === 'owner.pin' ? 'postal-code' : path === 'owner.full_name' ? 'name' : path === 'owner.email' ? 'email' : path === 'owner.mobile' ? indianMobile ? 'tel-national' : 'tel' : undefined}
                  maxLength={path.endsWith('.pin') ? 6 : undefined}
                  placeholder={
                    type === 'tel'
                      ? indianMobile ? '98765 43210' : '+91 98765 43210'
                      : type === 'money'
                        ? '0.00'
                        : icon === 'person'
                          ? undefined
                          : icon === 'mail'
                            ? 'owner@example.com'
                            : hint
                  }
                />
              </div>
            </>
          )}
        </>
      )}
      {check && (
        <label className="lv-check">
          <input
            type="checkbox"
            checked={disabled}
            disabled={correcting && lockedField(path)}
            onChange={(e) => set(check, e.target.checked ? 'yes' : 'no')}
          />
          {check === 'same' ? 'Same as mobile' : 'Quote required'}
        </label>
      )}
      {error && (
        <span id={path + '-error'} className="lv-error">
          {errorMessage(field, error, value)}
        </span>
      )}
      {status?.text && <span id={path + '-status'} role="status" className="lv-field-status">{status.text}</span>}
    </div>
  );
}

export function Fields({ sections, ...props }: FieldProps & { sections: Section[] }) {
  const dir = useDirectory();
  return sections.map((section) => (
    <section key={section.title} className="lv-section">
      <h3>{section.title}</h3>
      {section.hint && <p>{section.hint}</p>}
      <div className="lv-grid">
        {section.fields.map((field) => (
          <Control field={field} key={field.path} dir={dir} {...props} />
        ))}
      </div>
      {section.fields[0]?.path.startsWith('rates.') && (
        <>
          <p>This is the rate you want to receive. Moveon sets the final price shown to customers.</p>
          {props.errors.rates && (
            <p data-path="rates" className="lv-error">
              {props.errors.rates}
            </p>
          )}
        </>
      )}
      {section.fields[0]?.path === 'vehicle.preferred_periods' && props.errors.rates && !props.errors['vehicle.preferred_periods'] &&
        !section.fields.some((field) => props.errors[field.path]) && (
        <p className="lv-error">{props.errors.rates}</p>
      )}
    </section>
  ));
}
