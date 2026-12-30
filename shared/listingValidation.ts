// Shared Phase 1 validation. Database checks remain authoritative for persisted records.
export const uploads = {
  maxBytes: 10 * 1024 * 1024,
  photos: { min: 3, max: 15, types: ['image/jpeg', 'image/png', 'image/webp'] },
  documents: { min: 0, max: 10, types: ['application/pdf', 'image/jpeg', 'image/png'] },
  requiredDocuments: { truck: [], cart: [], trailer: [] } as Record<string, string[]>,
};
const extensions: Record<string, string> = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', pdf: 'application/pdf',
};
export const documentTypes = ['identity','ownership','rc','insurance','business','authorization','permit','other'];
export const identityDocumentTypes = ['masked_aadhaar', 'pan', 'passport'];
export const registrationDocumentTypes = [...identityDocumentTypes, ...documentTypes.filter((type) => type !== 'identity')];
export const periods = ['daily','weekly','monthly','event'];
export const conditions = ['excellent','good','fair','needs_repair'];
export const registrationConditions = conditions.filter((condition) => condition !== 'needs_repair');
export const units = ['days','weeks','months'];
export const equipment = ['burner','range','fryer','griddle','grill','oven','microwave','other_cooking',
  'refrigerator','freezer','chiller','cabinets','other_storage','prep_counter','worktable',
  'serving_counter','serving_window','display_cabinet','exhaust','other_serving','sink',
  'handwashing','extinguisher','first_aid','waste_bin','other_safety'];

type Fields = Record<string, unknown>;
const record = (v: unknown): Fields =>
  v && typeof v === 'object' && !Array.isArray(v) ? v as Fields : {};
const text = (v: unknown) => typeof v === 'string' && !!v.trim();
const positive = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v > 0;
const money = (v: unknown) => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
const oneOf = (v: unknown, options: string[]) => typeof v === 'string' && options.includes(v);
const choices = (v: unknown, options: string[]) => Array.isArray(v) &&
  v.every(item => oneOf(item, options)) && new Set(v).size === v.length;
const validDate = (v: unknown) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) &&
  Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0,10) === v;

// Convert INR strings without floating-point arithmetic. Reject fractional paise.
export function parsePaise(input: string) {
  if (!/^\d+(\.\d{1,2})?$/.test(input)) return null;
  const [rupees, fraction = ''] = input.split('.');
  const paise = Number(rupees + fraction.padEnd(2,'0'));
  return money(paise) ? paise : null;
}

export interface ListingRules {
  supportedLocation: (city: string, state?: string) => boolean;
  currentYear: number;
  equipment?:string[];categories?:string[];minPhotos?:number;maxPhotos?:number;maxBytes?:number;
  allowZeroDeposit?: boolean;
  earliestAvailability?: string;
  simplified?: boolean;
  indianMobile?: boolean;
}

export const registrationVehicleFields = [
  'title', 'category', 'condition', 'summary', 'description', 'manufacture_year',
  'length', 'width', 'height', 'dimension_unit', 'weight_kg', 'equipment', 'equipment_other',
  'serving_windows', 'exclusions', 'excluded_appliances', 'preferred_periods', 'available_from',
];

export function registrationPhotoLimits(min = uploads.photos.min, max = uploads.photos.max) {
  const capped = Math.min(5, max);
  return { min: Math.min(min, capped), max: capped };
}

export const allowed = {
    category: ['truck','cart','trailer'], condition: conditions, dimension_unit: ['ft','m'],
    ownership: ['self','company','leased_authorized'], min_unit: units,
    taxes: ['included','excluded','unconfirmed'], delivery_charge: ['fixed','negotiable','unavailable'],
    availability: ['now','from_date','seasonal','contact'],
  };
export const ownerTypes = ['individual','business'];
export const preferences = ['phone','whatsapp','email'];
export const sources = ['external','generator','battery','inverter'];
export const consentKeys = ['terms','privacy','accuracy_authority','contact'];

export function validateFile(kind: 'photos' | 'documents', file: Fields) {
  const ext = typeof file.name === 'string' ? /\.([a-z]+)$/i.exec(file.name)?.[1].toLowerCase() : undefined;
  return {
    type: !!ext && oneOf(file.type, uploads[kind].types) && extensions[ext] === file.type,
    size: typeof file.size === 'number' && Number.isSafeInteger(file.size) && file.size > 0 && file.size <= uploads.maxBytes,
  };
}

export function validateSubmission(input: unknown, rules: ListingRules) {
  const data = record(input);
  const owner = record(data.owner);
  const v = record(data.vehicle);
  const errors: Record<string,string> = {};
  function check(ok: boolean, path: string, message = 'Enter a valid value') {
    if (!ok) errors[path] = message;
  }
  function required(group: Fields, prefix: string, fields: string[]) {
    for (const key of fields) check(text(group[key]), prefix + key, 'Required');
  }
  required(owner, 'owner.', ['full_name','address','city','state']);
  check(typeof owner.full_name === 'string' && owner.full_name.trim().length >= 1 &&
    owner.full_name.length <= 200, 'owner.full_name');
  check(oneOf(owner.owner_type,ownerTypes), 'owner.owner_type');
  if (owner.owner_type === 'business') required(owner, 'owner.', ['business_name','business_contact']);
  for (const key of ['mobile','whatsapp']) {
    const number = owner[key];
    if (rules.simplified || rules.indianMobile) {
      check(typeof number === 'string' && /^\+91[6-9]\d{9}$/.test(number),
        'owner.' + key, 'Use a 10-digit Indian mobile number starting with 6, 7, 8 or 9.');
    } else {
      check(typeof number === 'string' && /^\+[1-9]\d{7,14}$/.test(number), 'owner.' + key, 'Include country code');
    }
  }
  check(typeof owner.email === 'string' && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(owner.email),'owner.email');
  check(oneOf(owner.contact_preference,preferences),'owner.contact_preference');
  check(typeof owner.city === 'string' && typeof owner.state === 'string' &&
    rules.supportedLocation(owner.city, owner.state),'owner.city');
  if (!rules.simplified || v.city != null) check(typeof v.city === 'string' && rules.supportedLocation(v.city),'vehicle.city');
  for (const key of rules.simplified && v.pin == null ? ['owner'] : ['owner','vehicle']) {
    const pin = record(data[key]).pin;
    check(typeof pin === 'string' && /^[1-9]\d{5}$/.test(pin),key + '.pin');
  }

  required(v,'vehicle.', rules.simplified ? ['title','summary','description'] : ['title','summary','description','pickup_address','defects']);
  for (const [key, values] of Object.entries(allowed)) {
    if (rules.simplified && v[key] == null && !['category','condition','dimension_unit'].includes(key)) continue;
    check(oneOf(v[key], key === 'category' ? rules.categories ?? values
      : key === 'condition' && rules.simplified ? registrationConditions : values), 'vehicle.' + key);
  }
  for (const key of ['registration_applicable','operational','electrical','fresh_tank','waste_tank',
    'external_water','exclusions','negotiable','event_use','business_use','delivery','pickup','inspection']) {
    if (!rules.simplified || key === 'exclusions' || v[key] != null)
      check(typeof v[key] === 'boolean','vehicle.' + key);
  }
  if (v.registration_applicable) required(v,'vehicle.',['registration_number']);
  else check(v.registration_number == null, 'vehicle.registration_number');
  if (v.operational === false) required(v,'vehicle.',['operational_explanation']);
  if (v.exclusions) required(v,'vehicle.',['excluded_appliances']);
  if (v.inspection) required(v,'vehicle.',['inspection_locality']);
  if (rules.simplified || v.manufacture_year != null) check(typeof v.manufacture_year === 'number' &&
    Number.isInteger(v.manufacture_year) && v.manufacture_year > 0 && v.manufacture_year <= rules.currentYear,
    'vehicle.manufacture_year');
  for (const key of ['length','width','height','weight_kg']) {
    if (key !== 'weight_kg' || v[key] != null) {
      check(positive(v[key]), 'vehicle.' + key, 'Use a measurement greater than zero.');
    }
  }
  if (!rules.simplified || v.min_duration != null) check(positive(v.min_duration), 'vehicle.min_duration');
  if (v.voltage != null) check(positive(v.voltage), 'vehicle.voltage');
  if (v.outlets != null) check(money(v.outlets),'vehicle.outlets');
  if (v.equipment_condition != null) check(oneOf(v.equipment_condition,conditions),'vehicle.equipment_condition');
  check(choices(v.equipment,rules.equipment??equipment),'vehicle.equipment');
  if (!rules.simplified || v.power_sources != null)
    check(choices(v.power_sources,sources) &&
      Array.isArray(v.power_sources) && (v.power_sources.length > 0) === (rules.simplified ? v.electrical === true : v.electrical),'vehicle.power_sources');
  const conditional = {
    serving_windows: Array.isArray(v.equipment) && v.equipment.includes('serving_window'),
    generator_kva: Array.isArray(v.power_sources) && v.power_sources.includes('generator'),
    fresh_litres: v.fresh_tank, waste_litres: v.waste_tank, delivery_radius_km: v.delivery,
  };
  for (const [key, needed] of Object.entries(conditional)) {
    check(needed ? positive(v[key]) : v[key] == null, 'vehicle.' + key);
  }
  if (v.serving_windows != null) check(Number.isInteger(v.serving_windows),'vehicle.serving_windows');
  if (!rules.simplified || v.deposit_paise != null)
    check(money(v.deposit_paise) && (rules.allowZeroDeposit !== false || v.deposit_paise !== 0),'vehicle.deposit_paise');
  if (v.max_duration != null || v.max_unit != null) {
    check(oneOf(v.max_unit,units),'vehicle.max_unit');
    const unitDays: Record<string, number> = { days: 1, weeks: 7, months: 30 };
    check(
      positive(v.max_duration) &&
        (!positive(v.min_duration) ||
          !oneOf(v.min_unit, units) ||
          !oneOf(v.max_unit, units) ||
          Number(v.max_duration) * unitDays[String(v.max_unit)] >=
            Number(v.min_duration) * unitDays[String(v.min_unit)]),
      'vehicle.max_duration',
    );
  }
  if (!rules.simplified || v.delivery_charge != null)
    check(v.delivery === (v.delivery_charge !== 'unavailable'),'vehicle.delivery_charge');
  check(v.delivery_charge === 'fixed' ? money(v.delivery_paise) : v.delivery_paise == null,'vehicle.delivery_paise');
  if (v.setup_paise != null) check(money(v.setup_paise),'vehicle.setup_paise');
  check(choices(v.preferred_periods,periods) && Array.isArray(v.preferred_periods) &&
    v.preferred_periods.length > 0,'vehicle.preferred_periods');
  check((rules.simplified && v.availability == null) || v.availability === 'from_date' ? validDate(v.available_from) &&
    (!rules.earliestAvailability || String(v.available_from) >= rules.earliestAvailability) :
    v.available_from == null,'vehicle.available_from');

  const rates = record(data.rates);
  check(periods.some(period => money(rates[period])),'rates','Provide at least one numeric owner rate');
  if (rules.simplified && Array.isArray(v.preferred_periods)) {
    for (const period of periods) {
      if (v.preferred_periods.includes(period))
        check(money(rates[period]) && Number(rates[period]) > 0, 'rates.' + period, 'A price greater than ₹0 is required.');
      else check(!(period in rates), 'vehicle.preferred_periods', 'Select the rental types you priced.');
    }
  }
  for (const [key, amount] of Object.entries(rates)) {
    check(periods.includes(key) && (money(amount) || (key === 'event' && amount === 'quote')),'rates.' + key);
  }
  for (const kind of consentKeys) {
    check(record(data.consents)[kind] === true,'consents.' + kind,'Explicit agreement required');
  }
  for (const kind of ['photos','documents'] as const) {
    const files = data[kind] ?? (kind === 'documents' ? [] : undefined);
    const limits = kind === 'documents' ? uploads.documents : rules.simplified
      ? registrationPhotoLimits(rules.minPhotos, rules.maxPhotos)
      : { min: rules.minPhotos ?? uploads.photos.min, max: rules.maxPhotos ?? uploads.photos.max };
    check(Array.isArray(files) && files.length >= limits.min && files.length <= limits.max,kind);
    if (!Array.isArray(files)) continue;
    files.forEach((item, i) => {
      const file = record(item);
      const key = kind + '.' + i;
      const validity = validateFile(kind,file);
      check(validity.type,key + '.type');
      check(validity.size&&Number(file.size)<=(rules.maxBytes??uploads.maxBytes),key + '.size');
      if (kind === 'documents') {
        check(oneOf(file.document_type, [...documentTypes, ...identityDocumentTypes]),key + '.document_type');
        if (file.expiry != null) check(validDate(file.expiry),key + '.expiry');
      }
    });
    if (kind === 'photos') check(files.filter(item => record(item).cover === true).length === 1,'photos.cover');
    if (kind === 'documents' && typeof v.category === 'string' && Object.hasOwn(uploads.requiredDocuments,v.category)) {
      for (const type of uploads.requiredDocuments[v.category]) {
        check(files.some(file => record(file).document_type === type),'documents.' + type);
      }
    }
  }
  return errors;
}
