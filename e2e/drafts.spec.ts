import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { submission } from '../backend/tests/fixture.mjs';
import { prefill } from '../frontend/src/components/listing/model';
import type { Detail } from '../frontend/src/services/admin';

const require = createRequire(import.meta.url);
const sharp = require('../backend/node_modules/sharp');

test('listing preview exposes all six steps and PIN lookup fills and clears the address selection', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/list-vehicle', { waitUntil: 'domcontentloaded' });
  const steps = page.getByRole('navigation', { name: 'Listing progress' });
  await page.getByRole('button', { name: 'Next Step' }).click();
  await expect(page.getByText('Full name is required.')).toBeVisible();
  await expect(page.locator('[name="owner.mobile"]')).toHaveValue('');
  await expect(page.locator('[id="owner.mobile-prefix"]')).toHaveText('+91');
  await expect(steps.getByText('Step 1 of 6')).toBeVisible();
  await expect(steps.getByRole('button', { name: 'Vehicle & size', exact: true })).toBeDisabled();
  const nameField = page.locator('[name="owner.full_name"]');
  await expect(nameField).toHaveValue('');
  expect((await nameField.boundingBox())?.height).toBeLessThanOrEqual(44);
  await expect(page.getByText(/All submitted listings require Moveon admin verification/)).toBeVisible();
  await page.getByRole('button', { name: 'Preview all 6 steps' }).click();
  await expect(page.getByText('Full name is required.')).toHaveCount(0);
  await page.getByRole('button', { name: 'Next Step' }).click();
  await expect(steps.getByText('Step 2 of 6')).toBeVisible();
  const names = ['Owner', 'Vehicle & size', 'Equipment & utilities', 'Price & availability', 'Photos & documents', 'Review & submit'];
  for (const [index, name] of names.entries()) {
    await steps.getByRole('button', { name, exact: true }).click();
    await expect(steps.getByText(`Step ${index + 1} of 6`)).toBeVisible();
  }
  await expect(page.getByRole('button', { name: 'Submit Vehicle for Verification' })).toBeDisabled();
  await steps.getByRole('button', { name: 'Price & availability', exact: true }).click();
  const availability = page.getByRole('button', { name: /^Available from/ });
  await availability.click();
  const calendar = page.getByRole('dialog', { name: 'Choose date' });
  await expect(calendar).toBeVisible();
  await expect(calendar.locator('[aria-current="date"]')).toHaveCSS('background-color', 'rgb(237, 246, 239)');
  const bounds = await calendar.boundingBox();
  expect(bounds).toBeTruthy();
  expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(390);
  await calendar.getByRole('button', { name: 'Previous', exact: true }).click();
  await expect(calendar.getByRole('button', { name: /^01\b/ })).toBeDisabled();
  await calendar.press('Escape');
  await expect(availability).toBeFocused();
  await expect(page.getByText(/saved in this browser only/i)).toHaveCount(0);
  await page.getByRole('button', { name: 'Exit preview' }).click();
  await expect(page.getByRole('heading', { name: 'Owner Information' })).toBeVisible();
  await expect(nameField).toHaveValue('');
  const pin = page.locator('[name="owner.pin"]');
  await pin.fill('600089');
  await expect(page.locator('[name="owner.city"]')).toHaveValue('');
  await expect(page.locator('[name="owner.state"]')).toHaveValue('Tamil Nadu');
  await expect(page.locator('[name="owner.city"]')).toBeEditable();
  await expect(page.locator('[name="owner.state"]')).toBeDisabled();
  await page.locator('[name="owner.city"]').click();
  await expect(page.getByRole('option', { name: 'Postal district outside the service directory' })).toHaveCount(0);
  await page.getByRole('option', { name: 'Chennai', exact: true }).click();
  await expect(page.locator('[name="owner.city"]')).toHaveValue('Chennai');
  await expect(page.locator('[name="owner.state"]')).toHaveValue('Tamil Nadu');
  await expect(page.locator('textarea[name="owner.address"]')).toBeVisible();
  await pin.fill('999999');
  await expect(page.getByText(/PIN code not found/)).toBeVisible();
  await expect(page.locator('[name="owner.city"]')).toHaveValue('');
});

async function signIn(page: Page) {
  const { adminCode } = JSON.parse(readFileSync(join(tmpdir(), 'moveon-pw-meta.json'), 'utf8'));
  const result = await page.request.post('/api/local-login', { data: { name: 'review', password: adminCode } });
  expect(result.ok()).toBeTruthy();
  await page.goto('/admin', { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'Vehicle Listings', exact: true }).click();
}

async function manualDrafts(page: Page) {
  await page.getByRole('button', { name: 'More views', exact: true }).click();
  await page.getByRole('menuitemradio', { name: 'Manual drafts', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Draft Listings' })).toBeVisible();
}

async function mockChallenge(page: Page) {
  await page.route('https://challenges.cloudflare.com/**', (route) => route.fulfill({
    contentType: 'application/javascript',
    body: `window.turnstile = {
      render(_, options) { setTimeout(() => options.callback('draft-qa'), 0); return 'draft-qa'; },
      remove() {}
    };`,
  }));
}

async function addPhotosAndReview(page: Page) {
  const buffer = await sharp({ create: { width: 240, height: 160, channels: 3, background: 'green' } }).jpeg().toBuffer();
  await page.locator('input[type=file]').first().setInputFiles(
    ['one.jpg', 'two.jpg', 'three.jpg'].map((name) => ({ name, mimeType: 'image/jpeg', buffer })),
  );
  const photos = page.locator('.lv-file');
  await expect(photos.filter({ hasText: 'Ready' })).toHaveCount(3);
  await photos.filter({ hasText: 'two.jpg' }).getByRole('button', { name: 'Move photo earlier' }).click();
  await expect(photos.first()).toContainText('two.jpg');
  await expect(photos.filter({ hasText: 'one.jpg' })).toContainText('Cover photo');
  await photos.first().getByRole('button', { name: 'Set cover' }).click();
  await expect(photos.first()).toContainText('Cover photo');
  await page.getByRole('button', { name: 'Review listing' }).click();
  for (const name of ['terms', 'privacy', 'accuracy_authority', 'contact']) {
    await page.locator(`input[name="consents.${name}"]`).check();
  }
}

test('manual draft validation, navigation, retry, duplication, and archive', async ({ page }) => {
  await mockChallenge(page);
  await signIn(page);
  await manualDrafts(page);

  let saves = 0;
  page.on('request', (request) => {
    if (request.method() === 'POST' && new URL(request.url()).pathname === '/api/admin/ops/drafts') saves++;
  });
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('Enter a draft name.');
  expect(saves).toBe(0);
  await page.locator('input[name=name]').fill('Manual QA truck');
  await page.locator('textarea[name=notes]').fill('QA draft notes');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  const originalRow = page.getByRole('row', { name: /Manual QA truck/ });
  await expect(originalRow).toBeVisible();
  await expect(page.getByRole('columnheader', { name: 'Notes' })).toBeVisible();
  await expect(originalRow.getByRole('cell', { name: 'QA draft notes' })).toBeVisible();

  const draft = (await (await page.request.get('/api/admin/ops/drafts')).json()).rows[0];
  const answers = prefill(submission());
  answers['vehicle.title'] = 'Manual QA truck';
  answers['vehicle.manufacture_year'] = '2020';
  answers['vehicle.deposit_paise'] = '8000';
  const seeded = await page.request.post('/api/admin/ops/drafts', {
    data: { action: 'answers', key: crypto.randomUUID(), id: draft.id, revision: draft.revision, answers },
  });
  expect(seeded.ok()).toBeTruthy();
  await manualDrafts(page);
  await expect(originalRow.getByRole('cell', { name: /Test Owner/ })).toBeVisible();
  await originalRow.getByRole('button', { name: 'Open' }).click();
  await expect(page.getByText(/Deposit ₹8,000/)).toBeVisible();
  await page.getByRole('button', { name: 'Continue registration' }).click();
  await expect(page.locator('input[name="owner.full_name"]')).toHaveValue('Test Owner');
  await manualDrafts(page);
  await originalRow.getByRole('button', { name: 'Open' }).click();
  await page.getByRole('button', { name: 'Continue registration' }).click();
  await page.getByRole('button', { name: 'Next Step' }).click();
  await page.locator('input[name="vehicle.title"]').fill('Saved QA title');
  await page.getByRole('button', { name: /Save answers and exit/ }).click();
  await page.getByRole('button', { name: 'Continue registration' }).click();
  await page.getByRole('button', { name: 'Next Step' }).click();
  await expect(page.locator('input[name="vehicle.title"]')).toHaveValue('Saved QA title');
  await page.locator('input[name="vehicle.title"]').fill('Final QA title');
  for (let step = 2; step <= 4; step++) await page.getByRole('button', { name: 'Next Step' }).click();
  await addPhotosAndReview(page);

  const requests: string[] = [];
  let failed = '';
  let committedReference = '';
  page.on('requestfailed', (request) => {
    if (new URL(request.url()).pathname === '/api/admin/submit-draft') failed = request.failure()?.errorText ?? '';
  });
  await page.route('**/api/admin/submit-draft', async (route) => {
    requests.push(route.request().headers()['idempotency-key']);
    if (requests.length === 1) {
      const response = await route.fetch();
      expect(response.ok()).toBeTruthy();
      committedReference = (await response.json()).reference;
      await route.abort('connectionreset');
      return;
    }
    await route.continue();
  });

  const submit = page.getByRole('button', { name: 'Submit Vehicle for Verification' });
  await submit.evaluate((button: HTMLButtonElement) => { button.click(); button.click(); });
  await expect(page.locator('.lv-error').last()).toBeVisible();
  expect(failed).toContain('ERR_CONNECTION_RESET');
  expect(requests).toHaveLength(1);
  expect(requests[0]).toMatch(/^[0-9a-f-]{36}$/);
  await submit.click();
  await expect(page.locator('.lv-success strong')).toHaveText(committedReference);
  expect(requests).toEqual([requests[0], requests[0]]);
  await page.getByRole('button', { name: 'Back to Manual drafts' }).click();
  await expect(page).toHaveURL(/\/admin$/);

  const submitted = page.getByRole('row', { name: /Final QA title/ });
  await expect(submitted).toContainText('Submitted');
  const records = await (await page.request.get('/api/admin/ops/fleet?search=Final%20QA%20title')).json();
  expect(records.count).toBe(1);
  await submitted.getByRole('button', { name: 'Open' }).click();
  await page.getByRole('button', { name: 'Activity history', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Activity Log' })).toBeVisible();
  await expect(page.getByRole('table', { name: 'Activity Log table' }).getByText('Submit draft', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await page.getByRole('button', { name: 'Vehicle', exact: true }).click();
  await expect(page.getByRole('heading', { name: /Final QA title/ })).toBeVisible();
  await expect(page.getByRole('tablist', { name: 'Vehicle listing views' })).toHaveCount(0);
  await page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('button', { name: /MOV-DFT-/ }).click();
  await manualDrafts(page);
  await submitted.getByRole('button', { name: 'Open' }).click();
  const duplicateRequests: string[] = [];
  let failedDuplicates = 0;
  const isDuplicate = (request: import('@playwright/test').Request) =>
    request.method() === 'POST' && new URL(request.url()).pathname === '/api/admin/ops/drafts' &&
    request.postDataJSON()?.action === 'duplicate';
  page.on('request', (request) => {
    if (isDuplicate(request)) duplicateRequests.push(request.headers()['idempotency-key']);
  });
  page.on('requestfailed', (request) => {
    if (isDuplicate(request)) failedDuplicates++;
  });
  await page.getByRole('button', { name: 'Duplicate as new draft' }).evaluate((button: HTMLButtonElement) => {
    button.click();
    button.click();
  });
  await page.getByRole('button', { name: 'Continue registration' }).click();
  expect(duplicateRequests).toHaveLength(1);
  expect(failedDuplicates).toBe(0);
  const ownerName = page.locator('input[name="owner.full_name"]');
  await expect(ownerName).toHaveValue('Test Owner');
  await expect(page.locator('[name="owner.mobile"]')).toHaveValue('9000000001');
  await expect(page.locator('[name="owner.email"]')).toHaveValue('owner@example.test');
  await expect(page.locator('[name="owner.address"]')).toHaveValue('Private Road');
  await ownerName.fill('Edited Owner');
  await expect(ownerName).toHaveValue('Edited Owner');
  const clones = await (await page.request.get('/api/admin/ops/drafts?status=draft&search=Final%20QA%20title')).json();
  expect(clones.count).toBe(1);
  expect(clones.rows[0].id).not.toBe(draft.id);
  expect(clones.rows[0].registration_seed.rates.daily).toBe(123456);
  expect(clones.rows[0].registration_seed.vehicle.registration_number).toBeUndefined();
  expect(clones.rows[0].registration_seed.vehicle.pickup_address).toBeUndefined();
  expect(clones.rows[0].listing_id).toBeNull();
  await page.getByRole('button', { name: /Save answers and exit/ }).click();
  await page.getByRole('button', { name: 'Continue registration' }).click();
  await expect(ownerName).toHaveValue('Edited Owner');
  await manualDrafts(page);
  const cloned = page.getByRole('row', { name: /Final QA title.*\bDraft\b/ });
  await expect(cloned).toBeVisible();
  await expect(cloned.getByRole('cell', { name: /Edited Owner/ })).toBeVisible();
  await cloned.getByRole('button', { name: 'Open' }).click();
  await page.getByRole('button', { name: 'Archive', exact: true }).click();
  await manualDrafts(page);
  await expect(page.getByRole('row', { name: /Final QA title/ })).toHaveCount(1);
  await page.getByRole('button', { name: 'Status', exact: true }).click();
  await page.getByRole('option', { name: 'Archived', exact: true }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  const mobileDrafts = page.getByRole('region', { name: 'Vehicle drafts', exact: true });
  await expect(mobileDrafts.getByText('Final QA title').filter({ visible: true })).toBeVisible();
  await expect(mobileDrafts.getByText('Archived', { exact: true }).filter({ visible: true })).toBeVisible();
});

test('owner submission saved draft reopens, prices, and publishes without duplicate keys', async ({ page }) => {
  test.setTimeout(150_000);
  const consoleErrors: string[] = [];
  page.on('console', (entry) => {
    if (entry.type() === 'error' && entry.text().includes('same key')) consoleErrors.push(entry.text());
  });
  const data = submission();
  data.vehicle.title = 'Owner QA truck';
  data.vehicle.manufacture_year = 2020;
  data.rates.daily = 350000;
  await page.addInitScript((answers) => {
    if (location.pathname === '/list-vehicle') localStorage.setItem('moveon.listing.v1', JSON.stringify(answers));
  }, prefill(data));
  await mockChallenge(page);
  await page.goto('/list-vehicle', { waitUntil: 'domcontentloaded', timeout: 10000 });
  await expect(page.getByRole('heading', { name: 'Owner Information' })).toBeVisible();
  const steps = page.getByRole('navigation', { name: 'Listing progress' });
  const next = page.getByRole('button', { name: 'Next Step' });
  await next.click();
  const title = page.locator('[name="vehicle.title"]');
  await title.fill('');
  await next.click();
  await expect(steps.getByText('Step 2 of 6')).toBeVisible();
  await expect(title).toBeFocused();
  await title.fill(data.vehicle.title);
  await next.click();
  const windows = page.locator('[name="vehicle.serving_windows"]');
  await windows.fill('');
  await next.click();
  await expect(steps.getByText('Step 3 of 6')).toBeVisible();
  await windows.fill(String(data.vehicle.serving_windows));
  await next.click();
  const dailyRate = page.locator('[name="rates.daily"]');
  await dailyRate.fill('');
  await next.click();
  await expect(page.getByText('A price greater than ₹0 is required.')).toBeVisible();
  await expect(steps.getByText('Step 4 of 6')).toBeVisible();
  await dailyRate.fill(String(data.rates.daily / 100));
  await next.click();
  await page.getByRole('button', { name: 'Review listing' }).click();
  await expect(steps.getByText('Step 5 of 6')).toBeVisible();
  await addPhotosAndReview(page);
  const submissions: string[] = [];
  page.on('request', (request) => {
    if (request.method() === 'POST' && new URL(request.url()).pathname === '/api/listings') submissions.push(request.url());
  });
  const submit = page.getByRole('button', { name: 'Submit Vehicle for Verification' });
  const terms = page.locator('[name="consents.terms"]');
  await terms.uncheck();
  await submit.click();
  await expect(page.getByText('Check this declaration before submitting.')).toBeVisible();
  expect(submissions).toHaveLength(0);
  await terms.check();
  await submit.click();
  await expect(page.getByText('Vehicle submitted for review')).toBeVisible();
  expect(submissions).toHaveLength(1);

  await signIn(page);
  await page.getByRole('row', { name: /Owner QA truck/ }).getByRole('button', { name: 'Open request' }).click();
  await expect(page.getByRole('region', { name: 'Dimensions and layout' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Kitchen and equipment' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Rental types and availability' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Electrical and water' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Start review', exact: true }).click();
  await page.getByRole('tab', { name: 'Photos' }).click();
  await page.getByRole('checkbox', { name: /Approve photo/ }).first().check();
  await page.getByRole('button', { name: 'Save as draft' }).click();
  await expect(page.getByText(/Draft saved/)).toBeVisible();
  await page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('button', { name: 'Listing Requests' }).click();
  await page.getByRole('tab', { name: 'Saved drafts' }).click();
  await page.getByRole('row', { name: /Owner QA truck/ }).getByRole('button', { name: 'Open', exact: true }).click();
  await page.getByRole('tab', { name: 'Photos' }).click();
  await expect(page.getByRole('checkbox', { name: /Approve photo/ }).first()).toBeChecked();
  await page.getByRole('button', { name: 'Approve', exact: true }).click();
  await page.getByRole('tab', { name: 'Pricing' }).click();
  await page.getByLabel('daily commission', { exact: true }).fill('10');
  await page.getByLabel('Pricing reason').fill('Approved rate');
  await page.getByRole('button', { name: 'Save pricing' }).click();
  await expect(page.getByLabel('Pricing reason')).toHaveValue('');
  const publication = page.waitForResponse((response) =>
    response.url().includes('/api/admin/requests/') && response.request().method() === 'POST' &&
    response.request().postDataJSON()?.action === 'published',
  );
  await page.getByRole('button', { name: 'Publish', exact: true }).click();
  await page.getByRole('button', { name: 'Confirm & Publish' }).click();
  expect((await publication).ok()).toBeTruthy();
  const catalogue = await (await page.request.get('/api/vehicles')).json();
  const vehicle = catalogue.find((row: { title: string }) => row.title === 'Owner QA truck');
  expect(vehicle.photos).toHaveLength(1);
  expect(vehicle.prices.find((rate: { period: string }) => rate.period === 'daily').customerPaise).toBe(385000);
  expect(JSON.stringify(vehicle)).not.toMatch(/owner@example\.test|PRIVATE_RC|Private location/);
  const image = await page.request.get('/api/vehicles/photos/' + vehicle.photos[0]);
  expect(image.ok()).toBeTruthy();
  await page.goto('/browse', { waitUntil: 'domcontentloaded' });
  await expect(page.getByText('Owner QA truck', { exact: true })).toBeVisible();
  await expect(page.getByText(/₹3,850/).first()).toBeVisible();
  expect(consoleErrors).toEqual([]);

  const day = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata' }).format(new Date());
  const enquiry = await page.request.post('/api/enquiries', {
    headers: { 'Idempotency-Key': crypto.randomUUID() },
    data: { turnstile: 'test', data: { source: 'vehicle', listing: vehicle.id, period: 'daily',
      start: day, end: day, name: 'Browser Booking QA', phone: '+919000000089', consent: 'yes' } },
  });
  expect(enquiry.ok()).toBeTruthy();
  const { reference: enquiryRef } = await enquiry.json();
  await page.goto('/admin', { waitUntil: 'domcontentloaded' });
  await page.getByRole('navigation', { name: 'Admin Navigation' }).getByRole('button', { name: /Notifications/ }).click();
  await page.getByRole('row', { name: new RegExp(enquiryRef) }).getByRole('button', { name: 'Open' }).click();
  await expect(page.getByRole('button', { name: 'Proceed to book' })).toHaveCount(0);
  await page.getByRole('tablist', { name: 'Enquiry sections' }).getByRole('tab', { name: 'Activity' }).click();
  await page.getByRole('button', { name: 'Follow up / assign' }).click();
  await page.locator('label').filter({ has: page.getByText('Status', { exact: true }) }).getByRole('button').click();
  await page.getByRole('option', { name: 'Availability confirmed', exact: true }).click();
  await page.locator('[name="note"]').fill('Spoke to the customer');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByRole('tablist', { name: 'Enquiry sections' }).getByRole('tab', { name: 'Activity' }).click();
  await page.getByRole('button', { name: 'Proceed to book' }).click();
  await expect(page.getByText(/Browser Booking QA.*Confirmation reserves the dates/)).toBeVisible();
  await expect(page.locator('input[name="start"]')).toHaveValue(day);
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  const pending = page.getByRole('heading', { name: /MOV-BKG-.*Awaiting confirmation/i });
  await expect(pending).toBeVisible();
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByLabel('Agreed advance (₹)').fill('2000');
  await page.getByLabel('Reason', { exact: true }).fill('Agreed with the customer');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(pending).toBeVisible();
  await expect(page.getByText('₹2,000', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Check availability' }).click();
  const calendarEntry = page.getByRole('button', { name: /Awaiting confirmation Owner QA truck/i });
  await expect(calendarEntry).toBeVisible();
  await calendarEntry.click();
  await page.getByRole('button', { name: 'Confirm', exact: true }).click();
  await expect(page.getByText(/Current customer rate is ₹3,850/)).toBeVisible();
  await expect(page.getByLabel('Agreed advance (₹)')).toHaveValue('2000');
  const listingPath = '/api/admin/requests/' + vehicle.id;
  const detail: Detail = await (await page.request.get(listingPath)).json();
  const updated = await page.request.post(listingPath, { data: {
    action: 'price', revision: detail.listing.revision, reason: 'Updated during booking review',
    rates: detail.rates.map((rate) => ({
      period: rate.period, type: 'percent', quote: rate.quote_required,
      commission: rate.period === 'daily' ? '20' : '0',
      override: rate.period === 'daily' || rate.customer_paise === null ? '' : String(rate.customer_paise / 100),
    })),
  } });
  expect(updated.ok()).toBeTruthy();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Booking refreshed');
  await expect(page.getByText(/Current customer rate is ₹4,200/)).toBeVisible();
  const bookingsPath = '/api/admin/ops/bookings';
  const { rows: [booking] } = await (await page.request.get(bookingsPath + '?search=Browser%20Booking%20QA')).json();
  const concurrentEdit = await page.request.post(bookingsPath, { data: {
    action: 'edit', key: crypto.randomUUID(), id: booking.id, revision: booking.revision,
    start: day, end: day, advance: '2200', reason: 'Customer revised the advance',
  } });
  expect(concurrentEdit.ok()).toBeTruthy();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByLabel('Agreed advance (₹)')).toHaveValue('2200');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  const confirmed = page.getByRole('heading', { name: /MOV-BKG-.*Confirmed/i });
  await expect(confirmed).toBeVisible();
  await page.getByRole('button', { name: 'Check availability' }).click();
  const dialog = page.getByRole('dialog', { name: /Mark booked/ });
  await page.getByRole('button', { name: 'Mark booked', exact: true }).click();
  await dialog.getByRole('button', { name: 'New customer', exact: true }).click();
  await dialog.getByLabel('Name', { exact: true }).fill('Calendar QA Customer');
  await dialog.getByLabel(/Phone/).fill('+919000000071');
  const attempts: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'POST' || !request.url().endsWith('/api/admin/ops/bookings')) return;
    const payload = request.postDataJSON();
    if (payload.confirmBooking) attempts.push(payload.key);
  });
  await dialog.getByRole('button', { name: 'Confirm booking' }).click();
  await expect(dialog.getByRole('alert')).toContainText(/Unavailable.*MOV-BKG/);
  await dialog.getByRole('button', { name: 'Confirm booking' }).click();
  await expect.poll(() => attempts.length).toBe(2);
  expect(attempts[1]).toBe(attempts[0]);
  await dialog.getByLabel('Name', { exact: true }).fill('Calendar QA Replacement');
  await dialog.getByRole('button', { name: 'Confirm booking' }).click();
  await expect.poll(() => attempts.length).toBe(3);
  expect(attempts[2]).not.toBe(attempts[1]);
  await expect(dialog.getByRole('alert')).toContainText(/Unavailable.*MOV-BKG/);
  await dialog.getByRole('button', { name: 'Full booking form' }).click();
  await expect(page.locator('[name="name"]')).toHaveValue('Calendar QA Replacement');
  await expect(page.locator('[name="listing_id"]')).toHaveValue(vehicle.id);
  await expect(page.locator('[name="start"]')).toHaveValue(day);
  await expect(page.locator('[name="end"]')).toHaveValue(day);
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.getByRole('button', { name: /Confirmed Owner QA truck/i }).click();
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.getByLabel('Reason', { exact: true }).fill('Testing reservation release');
  await page.getByLabel('Cancellation', { exact: true }).fill('No fees');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('heading', { name: /MOV-BKG-.*Cancelled/i })).toBeVisible();
  await page.getByRole('button', { name: 'Check availability' }).click();
  await page.getByRole('button', { name: 'Mark booked', exact: true }).click();
  await dialog.getByRole('button', { name: 'New customer', exact: true }).click();
  await dialog.getByLabel('Name', { exact: true }).fill('Calendar QA Replacement');
  await dialog.getByLabel(/Phone/).fill('+919000000071');
  await dialog.getByRole('button', { name: 'Confirm booking' }).click();
  await expect(page.getByText('Booking confirmed and dates reserved.')).toBeVisible();
  await expect(page.getByRole('button', { name: /Confirmed Owner QA truck/i })).toBeVisible();
});
