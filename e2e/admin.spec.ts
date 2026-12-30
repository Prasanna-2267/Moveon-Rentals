import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const sharp = require('../backend/node_modules/sharp');
test.use({ actionTimeout: 15_000 });

function istDate(offsetDays = 0) {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata' }).format(
    new Date(Date.now() + offsetDays * 86400000),
  );
}

function getMeta(): { origin: string; apiOrigin: string; adminCode: string } {
  return JSON.parse(readFileSync(join(tmpdir(), 'moveon-pw-meta.json'), 'utf8'));
}

async function mockTurnstile(page: Page) {
  await page.route('https://challenges.cloudflare.com/**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/javascript',
      body: `window.turnstile = {
        render: function(_el, params) {
          setTimeout(function() { params.callback('e2e-turnstile-token'); }, 0);
          return 'pw-turnstile-id';
        },
        remove: function() {}
      };`,
    });
  });
}

async function adminLogin(page: Page, username: string, code: string) {
  const session = await page.request.post('/api/local-login', { data: { name: username, password: code } });
  expect(session.ok()).toBeTruthy();
  await page.goto('/admin', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#page-heading')).toBeVisible();
}

async function selectAdmin(page: Page, name: string, option: string | RegExp) {
  await page.locator('label').filter({ has: page.locator(`input[name="${name}"]`) }).getByRole('button').click();
  await page.getByRole('option', { name: option, exact: typeof option === 'string' }).click();
}

test.describe.serial('Moveon Admin & Marketplace E2E', () => {
  let vehicleId = '';
  let bookingRef = '';

  test('1. Owner submits with custom grouped equipment -> Admin approves, prices (25%), publishes -> Public vehicle hides owner info & shows next available date', async ({
    page,
  }) => {
    const meta = getMeta();
    const tinyJpg = await sharp({
      create: { width: 480, height: 320, channels: 3, background: '#174c3c' },
    })
      .jpeg()
      .toBuffer();

    await mockTurnstile(page);

    // Seed one custom equipment item under 'electrical' group first via Super Admin login so wizard verifies grouping
    await adminLogin(page, 'review', meta.adminCode);
    await page.getByRole('button', { name: 'Categories & Equipment' }).click();
    await page.getByRole('button', { name: 'Add' }).click();
    await page.locator('input[name="name"]').fill('induction_hob');
    await page.locator('input[name="label"]').fill('Induction Hob');
    await selectAdmin(page, 'group', 'Electrical');
    await page.locator('input[name="position"]').fill('1');
    await selectAdmin(page, 'visible', 'Yes');
    await selectAdmin(page, 'status', 'Active');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('Saved')).toBeVisible();

    // Sign out admin so Owner flow starts fresh
    await page.getByRole('button', { name: 'Sign out' }).click();

    // Owner submits /list-vehicle
    await page.goto('/list-vehicle');
    await expect(page.getByRole('heading', { name: 'Owner Information' })).toBeVisible();

    // Step 1: Owner
    await page.locator('input[name="owner.full_name"]').fill('Vikram Foods');
    await page.locator('select[name="owner.owner_type"]').selectOption('individual');
    await page.locator('input[name="owner.mobile"]').fill('+919840012345');
    await page.locator('input[name="owner.whatsapp"]').fill('+919840012345');
    await page.locator('input[name="owner.email"]').fill('vikram-owner@example.com');
    await page.locator('select[name="owner.contact_preference"]').selectOption('phone');
    await page.locator('[name="owner.address"]').fill('42 Guindy Estate');
    await page.locator('input[name="owner.pin"]').fill('600032');
    await page.locator('input[name="owner.city"]').click();
    await page.getByRole('option', { name: 'Chennai', exact: true }).click();
    await expect(page.locator('input[name="owner.city"]')).toHaveValue('Chennai');
    await page.getByRole('button', { name: /Next Step/ }).click();

    // Step 2: Vehicle & size
    await page.locator('input[name="vehicle.title"]').fill('E2E Culinary Truck');
    await page.locator('select[name="vehicle.category"]').selectOption('truck');
    await page.locator('select[name="vehicle.condition"]').selectOption('excellent');
    await page.locator('textarea[name="vehicle.summary"]').fill('Custom built stainless steel food truck for events.');
    await page
      .locator('textarea[name="vehicle.description"]')
      .fill('Commercial mobile kitchen ready for daily rentals, weddings, and corporate popups across Chennai.');
    await expect(page.locator('select[name="vehicle.condition"] option[value="needs_repair"]')).toHaveCount(0);
    await expect(page.locator('[name="vehicle.ownership"]')).toHaveCount(0);
    await page.getByLabel('Manufacturing year').selectOption('2020');
    await page.locator('input[name="vehicle.length"]').fill('14');
    await page.locator('input[name="vehicle.width"]').fill('7');
    await page.locator('input[name="vehicle.height"]').fill('8');
    await page.locator('select[name="vehicle.dimension_unit"]').selectOption('ft');
    await page.getByRole('button', { name: /Next Step/ }).click();

    // Step 3: Equipment & utilities (verify custom equipment 'Induction Hob' sits directly under 'Electrical' heading!)
    const equipFieldset = page.locator('div[data-path="vehicle.equipment"] fieldset');
    await expect(equipFieldset.locator('strong', { hasText: 'Electrical' })).toBeVisible();
    await expect(page.getByLabel('Induction Hob')).toBeVisible();
    await page.getByLabel('Induction Hob').check();
    await page.locator('input[name="vehicle.exclusions"][value="no"]').check();
    await expect(page.locator('[name="vehicle.electrical"]')).toHaveCount(0);
    await page.getByRole('button', { name: /Next Step/ }).click();

    // Step 4: Enter rates for each selected rental type.
    await page.locator('input[name="vehicle.preferred_periods"][value="daily"]').check();
    await page.locator('input[name="vehicle.preferred_periods"][value="weekly"]').check();
    await page.locator('input[name="rates.daily"]').fill('8000');
    const availability = page.getByRole('button', { name: /^Available from/ });
    await availability.click();
    await page.getByRole('dialog', { name: 'Choose date' }).getByRole('button', { name: 'Today', exact: true }).click();
    await expect(page.locator('input[name="vehicle.available_from"]')).toHaveValue(istDate());
    await page.getByRole('button', { name: /Next Step/ }).click();
    await expect(page.getByText('A price greater than ₹0 is required.')).toBeVisible();
    await page.locator('input[name="rates.weekly"]').fill('40000');
    await page.getByRole('button', { name: /Next Step/ }).click();

    // Step 5: Photos & documents (upload 3 photos)
    const photoInput = page.locator('input[type="file"]').first();
    await photoInput.setInputFiles(Array.from({ length: 6 }, (_, i) => ({
      name: `extra${i}.jpg`, mimeType: 'image/jpeg', buffer: tinyJpg,
    })));
    await expect(page.getByRole('alert')).toContainText('Select up to 5 more photos');
    await photoInput.setInputFiles([
      { name: 'truck1.jpg', mimeType: 'image/jpeg', buffer: tinyJpg },
      { name: 'truck2.jpg', mimeType: 'image/jpeg', buffer: tinyJpg },
      { name: 'truck3.jpg', mimeType: 'image/jpeg', buffer: tinyJpg },
    ]);
    await expect(page.getByText('Ready · Cover photo')).toBeVisible();
    await expect(page.locator('.lv-file').filter({ hasText: 'Ready' })).toHaveCount(3);
    await expect(page.getByLabel('Document type').locator('option[value="masked_aadhaar"]')).toHaveText('Masked Aadhaar');
    await expect(page.getByLabel('Document type').locator('option[value="passport"]')).toHaveText('Passport');
    await page.getByLabel('Document type').selectOption('pan');
    await page.locator('[data-path="documents"] input[type="file"]').setInputFiles({
      name: 'sample-verification.jpg', mimeType: 'image/jpeg', buffer: tinyJpg,
    });
    await expect(page.locator('[data-path="documents"] .lv-file')).toContainText('Ready');

    // Step 6: Review, Defects already defaulted/Step 6 check? Step 5 -> Review? Wait: model has 6 steps if defects was on step 6 or step 5 — wait let's check defects on Step 6 or if we hit Submit!
    await page.getByRole('button', { name: 'Review listing', exact: true }).click();
    await expect(page.locator('[name="vehicle.defects"]')).toHaveCount(0);
    await expect(page.getByRole('checkbox', { name: /I take responsibility for it and confirm that I have authority/ })).toBeVisible();
    for (const name of ['terms', 'privacy', 'accuracy_authority', 'contact']) {
      await page.locator(`input[name="consents.${name}"]`).check();
    }
    const submitListing = page.getByRole('button', { name: 'Submit Vehicle for Verification' });
    await page.route('**/api/listings', async (route) => {
      const body = route.request().postDataJSON();
      body.data.owner.state = 'Kerala';
      await route.continue({ postData: JSON.stringify(body) });
    }, { times: 1 });
    await submitListing.click();
    await expect(page.getByRole('alert')).toContainText('The state must match the PIN code.');
    await submitListing.click();
    await expect(page.getByText(/Vehicle submitted for review/i)).toBeVisible();
    const refText = await page.locator('.lv-success strong').textContent();
    expect(refText).toMatch(/^MOV-LST-/);

    // Admin reviews, prices (+25% commission -> ₹10,000), approves photos & publishes
    await adminLogin(page, 'review', meta.adminCode);
    await page.getByRole('button', { name: 'Vehicle Listings' }).click();
    await page.getByRole('row', { name: /E2E Culinary Truck/ }).getByRole('button', { name: /Open request/ }).click();
    await expect(page.getByRole('tablist', { name: 'Vehicle listing views' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Location', exact: true })).toHaveCount(0);
    const listingTabs = page.getByRole('tablist', { name: 'Listing sections' });
    await expect(listingTabs.getByRole('tab', { name: 'Details' })).toHaveAttribute('aria-selected', 'true');
    await listingTabs.getByRole('tab', { name: 'Details' }).press('ArrowRight');
    await expect(page.getByRole('tabpanel', { name: 'Owner' })).toBeVisible();
    await expect(page.getByRole('tabpanel', { name: 'Details' })).toBeHidden();
    await listingTabs.getByRole('tab', { name: 'Documents' }).click();
    const documentPopup = page.waitForEvent('popup');
    await page.getByRole('button', { name: 'PAN · sample-verification.jpg' }).click();
    const document = await documentPopup;
    await document.waitForURL(/\/api\/admin\/documents\//);
    await document.close();
    await listingTabs.getByRole('tab', { name: 'Details' }).click();
    const dimensions = page.getByRole('region', { name: 'Dimensions and layout' });
    await dimensions.getByRole('button', { name: 'Edit Dimensions and layout' }).click();
    const dimensionsEditor = dimensions;
    await dimensionsEditor.locator('[name="vehicle.length"]').fill('15');
    await dimensionsEditor.getByLabel('Reason').fill('Measured the truck');
    await dimensionsEditor.getByRole('button', { name: 'Save changes' }).click();
    await expect(dimensions.getByText('15', { exact: true })).toBeVisible();
    await listingTabs.getByRole('tab', { name: 'Owner' }).click();
    const address = page.getByRole('region', { name: 'Address', exact: true });
    await address.getByRole('button', { name: 'Edit Address' }).click();
    const addressEditor = address;
    await addressEditor.locator('[name="owner.address"]').fill('42 Guindy Estate, Block A');
    await addressEditor.getByLabel('Reason').fill('Confirmed address with owner');
    await addressEditor.getByRole('button', { name: 'Save changes' }).click();
    await expect(address.getByText('42 Guindy Estate, Block A')).toBeVisible();
    await listingTabs.getByRole('tab', { name: 'Details' }).click();
    const description = page.getByRole('region', { name: 'Public description' });
    await description.getByRole('button', { name: 'Edit Public description' }).click();
    const descriptionEditor = description;
    await descriptionEditor.locator('[name="summary"]').fill('Verified stainless steel kitchen.');
    await descriptionEditor.getByRole('button', { name: 'Save details' }).click();
    await expect(description.getByText('Verified stainless steel kitchen.')).toBeVisible();
    await listingTabs.getByRole('tab', { name: 'Photos' }).click();
    await page.getByRole('button', { name: 'Add photos' }).click();
    await page.locator('input[type="file"]').setInputFiles({
      name: 'admin-photo.jpg', mimeType: 'image/jpeg', buffer: tinyJpg,
    });
    await page.getByLabel('Reason').fill('Add an exterior photo');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByRole('img', { name: 'admin-photo.jpg' })).toBeVisible();
    await page.getByRole('button', { name: 'Move photo up' }).last().click();
    await expect(page.getByRole('img', { name: 'admin-photo.jpg' })).toBeVisible();
    await listingTabs.getByRole('tab', { name: 'Public preview' }).click();
    const preview = page.getByRole('region', { name: 'Public listing preview' });
    await expect(preview.getByRole('heading', { name: 'Vehicle Overview' })).toBeVisible();
    await expect(preview.getByText('PAN · sample-verification.jpg')).toHaveCount(0);
    await listingTabs.getByRole('tab', { name: 'Details' }).click();
    const requests = await (await page.request.get('/api/admin/requests')).json();
    const listingId = requests.find((row: { reference: string }) => row.reference === refText).id;
    const specs = (await (await page.request.get('/api/admin/specifications/' + listingId)).json());
    const upload = await (await page.request.post('/api/upload-sessions', { data: { turnstile: 'test' } })).json();
    const adjustment = await page.request.post('/api/admin/requests/' + listingId, { data: {
      action: 'specifications', revision: specs.revision, reason: 'Admin-set rental deposit',
      session: upload.session, data: { vehicle: { ...specs.vehicle, deposit_paise: 500000 },
        rates: specs.rates, photos: specs.photos, documents: specs.documents },
    } });
    expect(adjustment.status(), await adjustment.text()).toBe(200);
    await page.getByRole('button', { name: 'Reload', exact: true }).click();
    await page.getByRole('button', { name: 'Start review', exact: true }).click();
    await listingTabs.getByRole('tab', { name: 'Photos' }).click();
    for (const photo of await page.getByRole('checkbox', { name: /Approve photo/ }).all()) await photo.check();
    await page.getByRole('button', { name: 'Approve', exact: true }).click();

    await page.getByRole('tab', { name: 'Pricing', exact: true }).click();
    await page.locator('input[aria-label="daily commission"]').fill('25');
    await page.getByLabel('weekly commission', { exact: true }).fill('25');
    await expect(page.getByText('₹10,000')).toBeVisible();
    await page.getByLabel('Pricing reason').fill('Approved 25% standard commission');
    await page.getByRole('button', { name: 'Save pricing', exact: true }).click();

    await page.getByRole('tab', { name: 'Details', exact: true }).click();
    const publication = page.waitForResponse((response) => response.url().includes('/api/admin/requests/') &&
      response.request().method() === 'POST' && response.request().postDataJSON().action === 'published');
    await page.getByRole('button', { name: 'Publish', exact: true }).click();
    await page.getByRole('button', { name: 'Confirm & Publish' }).click();
    expect((await publication).ok()).toBeTruthy();

    // Public Browse & VehicleDetailsPage verify public fields ONLY (no owner phone/email/₹8,000/commission)
    await page.goto('/browse', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText('E2E Culinary Truck')).toBeVisible();
    const detailsLink = page.locator('article', { hasText: 'E2E Culinary Truck' }).getByRole('link', { name: 'View Details' });
    const href = await detailsLink.getAttribute('href');
    expect(href).toBeTruthy();
    vehicleId = href!.split('/').pop()!;
    await detailsLink.click();
    await expect(page.getByRole('heading', { name: 'E2E Culinary Truck' })).toBeVisible();
    await expect(page.getByText('₹10,000', { exact: true }).first()).toBeVisible();
    const bodyText = await page.locator('main').textContent();
    expect(bodyText).not.toContain('vikram-owner@example.com');
    expect(bodyText).not.toContain('sample-verification.jpg');
    expect(bodyText).not.toContain('9840012345');
    expect(bodyText).not.toContain('₹8,000');
  });

  test('2. Full rental & Section 12 finance math (₹8,000 owner, 25% commission, ₹1,000 delivery, ₹5,000 deposit, ₹4,000 advance -> ₹11,000 total, ₹7,000 balance, ₹2,000 commission, ₹8,000 payout)', async ({
    page,
  }) => {
    const meta = getMeta();
    const proofJpg = await sharp({
      create: { width: 120, height: 120, channels: 3, background: '#f28c45' },
    })
      .jpeg()
      .toBuffer();

    const tomorrow = istDate(1);
    const enquiry = await page.request.post('/api/enquiries', {
      headers: { 'Idempotency-Key': crypto.randomUUID() },
      data: { turnstile: 'test', data: { source: 'vehicle', listing: vehicleId, period: 'daily',
        start: tomorrow, end: tomorrow, name: 'Karan Catering', phone: '9840055566', consent: 'yes' } },
    });
    expect(enquiry.ok()).toBeTruthy();
    const { reference: enquiryRef } = await enquiry.json();

    // Admin converts enquiry -> booking & confirms
    await adminLogin(page, 'review', meta.adminCode);
    await page.getByRole('button', { name: 'Customer Enquiries' }).click();
    await page.getByRole('row', { name: new RegExp(enquiryRef) }).getByRole('button', { name: 'Open' }).click();
    await expect(page.getByRole('region', { name: 'Rental request' })).toContainText('E2E Culinary Truck');
    await expect(page.getByRole('region', { name: 'Customer', exact: true })).toContainText('Karan Catering');
    await page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('button', { name: 'Enquiries' }).click();
    await page.getByRole('row', { name: new RegExp(enquiryRef) }).getByRole('button', { name: 'Open' }).click();
    await page.getByRole('tablist', { name: 'Enquiry sections' }).getByRole('tab', { name: 'Activity' }).click();
    await page.getByRole('button', { name: 'Follow up / assign' }).click();
    await selectAdmin(page, 'status', 'Contacted');
    await page.locator('[name="note"]').fill('Contacted customer');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await page.getByRole('tablist', { name: 'Enquiry sections' }).getByRole('tab', { name: 'Activity' }).click();
    await page.getByRole('button', { name: 'Proceed to book' }).click();
    await page.getByRole('button', { name: 'Save' }).click();
    const pending = page.getByRole('heading', { name: /MOV-BKG-.*Awaiting confirmation/i });
    await expect(pending).toBeVisible();
    bookingRef = (await pending.textContent())?.match(/MOV-BKG-\d+/)?.[0] || '';
    expect(bookingRef).toMatch(/^MOV-BKG-/);

    await page.getByRole('button', { name: 'Confirm', exact: true }).click();
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByRole('heading', { name: /MOV-BKG-.*Confirmed/i })).toBeVisible();

    // Check public page shows Unavailable today after reserving today OR verify tomorrow/next available when blocked today via Calendar
    const todayStr = istDate(0);
    const block = await page.request.post('/api/admin/ops/calendar', { data: {
      key: crypto.randomUUID(), action: 'block', listing_id: vehicleId, kind: 'owner',
      start: todayStr, end: todayStr, reason: 'Pre-rental prep',
    } });
    expect(block.ok()).toBeTruthy();

    // Verify public /vehicles/:id shows next available date when unavailable today (after tomorrow ends: today+2) without booking details
    const checkPage = await page.context().newPage();
    await checkPage.goto('/vehicles/' + vehicleId, { waitUntil: 'domcontentloaded' });
    await expect(checkPage.getByText(/Unavailable today · Next available/).first()).toBeVisible();
    const pubContent = await checkPage.locator('main').textContent();
    expect(pubContent).not.toContain('Karan Catering');
    expect(pubContent).not.toContain(bookingRef);
    await checkPage.close();

    const navigation = page.getByRole('navigation', { name: 'Admin Navigation' });
    async function openLedger() {
      await navigation.getByRole('button', { name: 'Payments & Finance', exact: true }).click();
      const ledgerTools = page.getByRole('button', { name: 'Ledger tools', exact: true });
      if (await ledgerTools.isVisible()) await ledgerTools.click();
      const workspace = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Payment workspace', exact: true }) }).last();
      await workspace.getByRole('button', { name: 'Customer', exact: true }).click();
      await page.getByRole('option', { name: 'Karan Catering', exact: true }).click();
      await workspace.getByRole('button', { name: 'Manage booking ledger', exact: true }).click();
      await workspace.getByRole('button', { name: 'Open full ledger form', exact: true }).click();
    }
    async function saveLedger() {
      await page.getByRole('button', { name: 'Save', exact: true }).click();
      await expect(page.getByRole('heading', { name: 'Payment workspace', exact: true })).toBeVisible();
      await navigation.getByRole('button', { name: 'Bookings', exact: true }).click();
      await page.getByRole('row').filter({ hasText: bookingRef }).getByRole('button', { name: 'Open', exact: true }).click();
    }

    // Record Moveon delivery charge ₹1,000
    await openLedger();
    await selectAdmin(page, 'kind', 'Charge');
    await page.locator('input[name="amount"]').fill('1000');
    await page.locator('input[name="payer"]').fill('Karan Catering');
    await selectAdmin(page, 'beneficiary', 'Moveon');
    await selectAdmin(page, 'type', 'Delivery');
    await page.locator('[name="reason"]').fill('Moveon delivery charge');
    await saveLedger();

    // Seed legacy receipts for the accounting assertions. The UI uses Razorpay for new customer payments.
    async function addLegacyReceipt(kind: string, amount: number, transaction: string) {
      const lookup = await page.request.get('/api/admin/ops/bookings?search=' + bookingRef);
      expect(lookup.ok()).toBeTruthy();
      const { rows: [booking] } = await lookup.json();
      const posted = await page.request.post('/api/admin/ops/finance', { data: {
        action: 'finance', key: crypto.randomUUID(), id: booking.id, revision: booking.revision,
        kind, amount, transaction, status: 'received', payer: 'Karan Catering', recipient: 'Moveon',
        method: 'UPI', date: istDate(), reason: 'Legacy receipt fixture', ...(kind === 'deposit' ? { holder: 'Moveon' } : {}),
      } });
      expect(posted.ok()).toBeTruthy();
      await page.getByRole('button', { name: 'Reload', exact: true }).click();
    }
    await addLegacyReceipt('deposit', 5000, 'DEP-E2E-1');
    await addLegacyReceipt('advance', 4000, 'ADV-E2E-1');

    // Verify the displayed balance and the total including delivery.
    const summary = page.getByRole('region', { name: 'Booking and financial summary' });
    await expect(summary).toContainText('₹4,000 paid · ₹7,000 due');
    await expect(summary).toContainText('₹2,000 comm · ₹8,000 owner');
    const response = await page.request.get('/api/admin/ops/bookings?search=' + bookingRef);
    expect(response.ok()).toBeTruthy();
    expect((await response.json()).rows[0].due).toBe(1100000);

    await addLegacyReceipt('balance', 7000, 'BAL-E2E-1');

    await expect(summary).toContainText('₹11,000 paid · ₹0 due');

    // Upload the agreement, then record handover and return.
    await page.getByRole('button', { name: 'Upload agreement' }).click();
    await page.locator('input[name="file"]').setInputFiles({ name: 'agreement.jpg', mimeType: 'image/jpeg', buffer: proofJpg });
    await page.getByRole('button', { name: 'Upload agreement' }).click();
    await expect(page.getByRole('button', { name: 'View agreement', exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Handover', exact: true }).click();
    await expect(page.getByRole('heading', { name: /MOV-BKG-.*Active/i })).toBeVisible();

    await page.getByRole('button', { name: 'Truck returned', exact: true }).click();
    await expect(page.getByRole('heading', { name: /MOV-BKG-.*Completed/i })).toBeVisible();

    // Deposit refund ₹5,000 + Payout ₹8,000
    await openLedger();
    await selectAdmin(page, 'kind', 'Deposit refund');
    await selectAdmin(page, 'original', /· deposit ·/);
    await page.locator('input[name="amount"]').fill('5000');
    await page.locator('input[name="payer"]').fill('Moveon');
    await page.locator('input[name="recipient"]').fill('Karan Catering');
    await page.locator('input[name="method"]').fill('Bank');
    await page.locator('input[name="transaction"]').fill('DEPREF-E2E-1');
    await page.locator('[name="reason"]').fill('Deposit refunded cleanly');
    await saveLedger();

    await openLedger();
    await selectAdmin(page, 'kind', 'Payout');
    await page.locator('input[name="amount"]').fill('8000');
    await page.locator('input[name="payer"]').fill('Moveon');
    await page.locator('input[name="recipient"]').fill('Vikram Foods');
    await page.locator('input[name="method"]').fill('Bank');
    await page.locator('input[name="transaction"]').fill('OUT-E2E-1');
    await selectAdmin(page, 'status', 'Paid');
    await page.locator('[name="reason"]').fill('Owner payout completed');
    await saveLedger();

    await expect(summary).toContainText('₹8,000 paid · ₹0 held');
  });

  test('3. Secondary Admin without finance never sees owner amount or commission in API responses or on screen', async ({
    page,
  }) => {
    const meta = getMeta();
    // Super Admin creates Secondary Admin without finance/pricing/recordFinance/documents
    await adminLogin(page, 'review', meta.adminCode);
    await page.getByRole('button', { name: 'Admin Users & Roles' }).click();
    await page.getByRole('button', { name: 'Add' }).click();
    await page.locator('input[name="name"]').fill('sec_e2e');
    await page.getByRole('button', { name: 'Save' }).click();
    const statusBox = page.locator('[role="status"]', { hasText: 'Copy this local login code' });
    await expect(statusBox).toBeVisible();
    const msg = (await statusBox.textContent()) || '';
    const secCode = msg.split(' ').pop()!.trim();
    expect(secCode.length).toBeGreaterThan(10);

    await page.getByRole('button', { name: 'Sign out' }).click();

    // Monitor all /api/admin/ responses while Secondary Admin browses
    const apiBodies: string[] = [];
    page.on('response', async (res) => {
      if (res.url().includes('/api/admin/') && res.headers()['content-type']?.includes('json')) {
        try {
          apiBodies.push(await res.text());
        } catch {
          // ignore
        }
      }
    });

    await adminLogin(page, 'sec_e2e', secCode);
    await page.getByRole('button', { name: 'Bookings' }).click();
    await page.getByRole('row', { name: new RegExp(bookingRef) }).getByRole('button', { name: 'Open' }).click();
    const bookingText = (await page.locator('main').textContent()) || '';
    expect(bookingText).not.toContain('₹8,000');
    expect(bookingText).not.toContain('₹2,000');
    expect(bookingText).not.toContain('Commission & Owner Payable');

    await page.getByRole('button', { name: 'Vehicle Listings' }).click();
    await page.getByRole('tab', { name: 'Published' }).click();
    await page.getByRole('row', { name: /E2E Culinary Truck/ }).getByRole('button', { name: 'Open', exact: true }).click();
    const reqText = (await page.locator('main').textContent()) || '';
    expect(reqText).not.toContain('₹8,000');
    expect(reqText).not.toContain('25%');

    await page.getByRole('button', { name: 'Owners' }).click();
    await page.getByRole('row', { name: /Vikram Foods/ }).getByRole('button', { name: 'Open' }).click();
    const ownerText = (await page.locator('main').textContent()) || '';
    expect(ownerText).not.toContain('₹8,000');
    expect(ownerText).not.toContain('₹2,000');

    for (const raw of apiBodies) {
      expect(raw).not.toContain('"owner_paise"');
      expect(raw).not.toContain('"unitOwner"');
      expect(raw).not.toContain('"commission"');
      expect(raw).not.toContain('"payable"');
      expect(raw).not.toContain('"payout"');
      expect(raw).not.toMatch(/"owner"\s*:\s*\d|"(unitOwner|commission|rule|payable|payout)"\s*:/);
    }
  });

  test('4. Main admin screens render cleanly at 375 px mobile viewport with zero horizontal overflow', async ({
    page,
  }) => {
    const meta = getMeta();
    const pageErrors: string[] = [];
    page.on('pageerror', (e) => pageErrors.push(e.message));

    await page.setViewportSize({ width: 375, height: 812 });
    await adminLogin(page, 'review', meta.adminCode);

    const tabs = [
      'Dashboard',
      'Vehicle Listings',
      'Customer Enquiries',
      'Bookings',
      'Owners',
      'Customers',
      'Availability Calendar',
      'Notifications',
      'Settings',
    ];
    for (const label of tabs) {
      await page.getByRole('button', { name: 'Open admin menu' }).click();
      await page
        .getByRole('navigation', { name: 'Admin Navigation' })
        .getByRole('button', { name: new RegExp(`^${label}(?:\\s+\\d+(?:\\s+unread)?)?$`) })
        .click();
      await expect(page.locator('#page-heading')).toHaveText(label);
      await expect(page.getByRole('status').filter({ hasText: /^Loading .+…$/ })).toHaveCount(0);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow, label + ' overflows horizontally at 375px').toBeLessThanOrEqual(1);
    }
    expect(pageErrors).toEqual([]);
  });
});
