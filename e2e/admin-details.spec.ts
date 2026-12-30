import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('admin record tabs show applicable fields before editing at desktop, tablet, and mobile widths', async ({ page }) => {
  const { adminCode } = JSON.parse(readFileSync(join(tmpdir(), 'moveon-pw-meta.json'), 'utf8'));
  const login = await page.request.post('/api/local-login', { data: { name: 'review', password: adminCode } });
  expect(login.ok()).toBeTruthy();

  const owner = {
    id: 'owner-1', reference: 'MOV-OWN-000001', full_name: 'Detail QA Owner', city: 'Chennai',
    owner_type: 'individual', account: 'active', verification: 'new', mobile: '+919000000001',
  };
  const listing = {
    id: 'listing-1', reference: 'MOV-LST-000001', title: 'Detail QA Truck', category: 'truck',
    city: 'Chennai', status: 'submitted', submission_version: 1, revision: 1,
    condition: 'good', registration_applicable: false, operational: true,
    preferred_periods: ['daily'], deposit_paise: 800000,
  };
  const enquiry = {
    id: 'enquiry-1', reference: 'MOV-ENQ-000001', name: 'Detail QA Customer', phone: '+919000000002',
    source: 'vehicle', city: 'Chennai', status: 'new', listing_id: listing.id, listing_title: listing.title,
    start: '2027-02-10', end: '2027-02-12',
  };
  const customer = {
    id: 'customer-1', reference: 'MOV-CUS-000001', name: enquiry.name, phone: enquiry.phone,
    city: 'Chennai', account: 'active', contactHistory: [{ reason: 'Contact preferences reviewed' }],
  };
  const choices = { city: [{ id: 'Chennai', label: 'Chennai' }], category: [{ id: 'truck', label: 'Food truck' }] };
  const booking = {
    id: 'booking-1', reference: 'MOV-BKG-000001', status: 'confirmed', revision: 1,
    listing_id: listing.id, listing_title: listing.title, customer: customer.name,
    city: listing.city, start: enquiry.start, end: enquiry.end, period: 'daily',
    rent: 120000, paid: 120000, entries: [{ id: 'payment', reference: 'MOV-PAY-000001', status: 'received', kind: 'advance', amount: 120000 }],
    files: [] as { id: string; purpose: string }[],
  };

  for (const [section, row] of Object.entries({ fleet: listing, enquiries: enquiry, owners: owner, customers: customer, bookings: booking })) {
    await page.route(new RegExp(`/api/admin/ops/${section}\\?`), (route) =>
      route.fulfill({ json: { choices, rows: [row], count: 1 } }));
  }
  await page.route('**/api/admin/requests/listing-1', (route) => route.fulfill({
    json: { listing, owner, rates: [], notes: [], files: [], history: [], matches: [], transitions: [], hasDocuments: false },
  }));
  await page.route('**/api/admin/specifications/listing-1', (route) => route.fulfill({
    json: { vehicle: listing, owner, rates: {}, photos: [], documents: [], submissionVersion: 1 },
  }));
  await page.route('**/api/admin/ops/calendar?*', (route) => {
    const query = new URL(route.request().url()).searchParams;
    expect(query.get('listing_id')).toBe(listing.id);
    expect(query.get('window')).toBe(enquiry.start);
    return route.fulfill({ json: {
      calendar: [{
        id: 'booking-1', listing_id: listing.id, title: 'QA reservation',
        status: 'confirmed', start: enquiry.start, end: enquiry.start,
      }],
    } });
  });

  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/admin', { waitUntil: 'domcontentloaded' });

  async function openRecord(section: string, name: string) {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.getByRole('navigation', { name: 'Admin Navigation' })
      .getByRole('button', { name: section, exact: true }).click();
    await page.getByRole('row').filter({ hasText: name }).getByRole('button', { name: /^Open( request)?$/ }).click();
  }

  async function checkWidths(tablist: string) {
    for (const width of [1280, 768, 375]) {
      await page.setViewportSize({ width, height: 900 });
      await expect(page.getByRole('tablist', { name: tablist })).toBeVisible();
      await expect.poll(() => page.evaluate(() =>
        document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
      const panel = page.getByRole('tabpanel');
      await expect.poll(() => panel.evaluate((element) => element.scrollWidth - element.clientWidth))
        .toBeLessThanOrEqual(1);
    }
  }

  await openRecord('Vehicle Listings', listing.title);
  const overview = page.getByRole('region', { name: 'Vehicle overview' });
  await expect(overview.getByText('Manufacturing year')).toBeVisible();
  await expect(overview.getByText('Currently operational?')).toBeVisible();
  await expect(overview.getByText('Registration number (private)')).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Rental types and availability' }).getByText('₹8,000')).toBeVisible();
  await overview.getByRole('button', { name: 'Edit Vehicle overview' }).click();
  await expect(overview.locator('[name="vehicle.manufacture_year"]')).toBeVisible();
  await overview.getByRole('button', { name: 'Close Vehicle overview editor' }).click();
  await checkWidths('Listing sections');

  await openRecord('Customer Enquiries', enquiry.name);
  await expect(page.getByRole('region', { name: 'Customer', exact: true }).getByText('Not recorded')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Call customer' })).toHaveCount(0);
  const enquiryTabs = page.getByRole('tablist', { name: 'Enquiry sections' });
  await enquiryTabs.getByRole('tab', { name: 'Vehicle', exact: true }).click();
  await expect(page.getByRole('tabpanel', { name: 'Vehicle', exact: true }).getByText(listing.title)).toBeVisible();
  await enquiryTabs.getByRole('tab', { name: 'Availability calendar' }).click();
  await expect(page.getByRole('tabpanel', { name: 'Availability calendar' }).getByText('QA reservation')).toBeVisible();
  await checkWidths('Enquiry sections');
  await enquiryTabs.getByRole('tab', { name: 'Activity' }).click();
  await expect(page.getByRole('region', { name: 'Enquiry activity' }).getByText('Unassigned')).toBeVisible();
  await expect(page.getByText('Follow-up date')).toBeVisible();
  await page.getByRole('button', { name: 'Edit Enquiry activity' }).click();
  await expect(page.getByRole('button', { name: 'Close Enquiry activity editor' })).toBeVisible();
  await page.getByRole('button', { name: 'Close Enquiry activity editor' }).click();
  await checkWidths('Enquiry sections');

  await openRecord('Owners', owner.full_name);
  const ownerAccount = page.getByRole('region', { name: 'Account', exact: true });
  await expect(ownerAccount.getByText('Verification')).toBeVisible();
  const height = (await ownerAccount.boundingBox())?.height;
  await ownerAccount.getByRole('button', { name: 'Edit Account' }).click();
  await expect(ownerAccount.getByRole('button', { name: 'Close Account editor' })).toBeVisible();
  expect(Math.abs(((await ownerAccount.boundingBox())?.height ?? 0) - (height ?? 0))).toBeLessThanOrEqual(1);
  await ownerAccount.getByRole('button', { name: 'Close Account editor' }).click();
  await checkWidths('Owner sections');

  await openRecord('Customers', customer.name);
  const customerAccount = page.getByRole('region', { name: 'Account & preferences' });
  await expect(customerAccount.getByText('Preferences', { exact: true })).toBeVisible();
  await customerAccount.getByRole('button', { name: 'Edit Account & preferences' }).click();
  await expect(customerAccount.getByLabel('Preferences', { exact: true })).toBeVisible();
  await customerAccount.getByRole('button', { name: 'Close Account & preferences editor' }).click();
  await page.getByRole('tablist', { name: 'Customer sections' }).getByRole('tab', { name: 'Activity' }).click();
  await expect(page.getByText('Contact preferences reviewed')).toBeVisible();
  await checkWidths('Customer sections');

  await openRecord('Bookings', booking.reference);
  const bookingActions = page.getByRole('group', { name: 'Booking actions' });
  await expect(bookingActions.getByRole('button', { name: 'Handover' })).toBeVisible();
  await expect(bookingActions.getByRole('button', { name: 'Cancel booking' })).toBeVisible();
  for (const name of ['Edit', 'Condition', 'Record transaction', 'Dispute']) {
    await expect(bookingActions.getByRole('button', { name, exact: true })).toHaveCount(0);
  }
  const bookingTabs = page.getByRole('tablist', { name: 'Booking sections' });
  await bookingTabs.getByRole('tab', { name: 'Booking details' }).click();
  const schedule = page.getByRole('region', { name: 'Rental schedule' });
  const scheduleHeight = (await schedule.boundingBox())?.height ?? 0;
  await schedule.getByRole('button', { name: 'Edit Rental schedule' }).click();
  await expect(schedule.getByRole('button', { name: 'Close Rental schedule editor' })).toBeVisible();
  expect(Math.abs(((await schedule.boundingBox())?.height ?? 0) - scheduleHeight)).toBeLessThanOrEqual(1);
  await page.route('**/api/admin/ops/bookings', (route) => {
    const command = route.request().postDataJSON();
    if (command.action === 'handover' || command.action === 'return') {
      expect(command.time).toBeUndefined();
      booking.status = command.action === 'handover' ? 'active' : 'completed';
    } else if (command.action === 'agreement') {
      expect(command).toMatchObject({ action: 'agreement', id: booking.id, revision: 2, mime: 'application/pdf' });
      expect(command.file).toBeTruthy();
      expect(command.exempt).toBeUndefined();
      booking.files.push({ id: 'agreement-file', purpose: 'agreement' });
    } else {
      expect(command).toMatchObject({ action: 'edit', id: booking.id, revision: 1,
        start: booking.start, end: booking.end, reason: 'Confirmed booking window' });
    }
    booking.revision++;
    return route.fulfill({ json: { id: booking.id } });
  });
  await schedule.getByLabel('Reason for change').fill('Confirmed booking window');
  await schedule.getByRole('button', { name: 'Save' }).click();
  await expect(schedule.getByRole('button', { name: 'Edit Rental schedule' })).toBeVisible();
  await checkWidths('Booking sections');
  await bookingTabs.getByRole('tab', { name: 'Payments & finance' }).click();
  await expect(page.getByRole('tabpanel', { name: 'Payments & finance' }).getByText('MOV-PAY-000001', { exact: false })).toBeVisible();
  await bookingTabs.getByRole('tab', { name: 'Overview' }).click();
  await checkWidths('Booking sections');
  await bookingActions.getByRole('button', { name: 'Upload agreement', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Upload rental agreement' })).toBeVisible();
  await expect(page.getByRole('checkbox', { name: /agreement/i })).toHaveCount(0);
  await page.locator('input[name="file"]').setInputFiles({
    name: 'agreement.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-fixture'),
  });
  await page.getByRole('button', { name: 'Upload agreement', exact: true }).click();
  await expect(bookingActions.getByRole('button', { name: 'View agreement', exact: true })).toBeVisible();
  await page.route('**/api/admin/ops/proof', (route) => route.fulfill({ json: { url: '/api/admin/ops/view?key=agreement-proof' } }));
  await page.context().route('**/api/admin/ops/view?key=agreement-proof',
    (route) => route.fulfill({ contentType: 'text/plain', body: 'Private agreement preview' }));
  const [agreementTab] = await Promise.all([
    page.waitForEvent('popup'), bookingActions.getByRole('button', { name: 'View agreement', exact: true }).click(),
  ]);
  await expect(agreementTab.getByText('Private agreement preview')).toBeVisible();
  await agreementTab.close();
  await bookingActions.getByRole('button', { name: 'Extend rental', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Extend rental' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'New end date' })).toBeVisible();
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await bookingActions.getByRole('button', { name: 'Handover', exact: true }).click();
  await bookingActions.getByRole('button', { name: 'Truck returned', exact: true }).click();
  await expect(page.getByRole('heading', { name: /MOV-BKG-.*Completed/i })).toBeVisible();

  await page.route('**/api/admin/ops/finance?paymentChoices=1&*', (route) => route.fulfill({ json: [{
    ...booking, title: listing.title, customer_id: customer.id, owner_id: owner.id, owner_name: owner.full_name,
    balance: 0, payable: 0, ownerReceivable: 0, eligible: false, collectorReview: false,
  }] }));
  let captured = false;
  let paid = false;
  const ownerPayout = { id: booking.id, revision: 5, owner_name: owner.full_name, booking_reference: booking.reference,
    listing_title: listing.title, date: booking.end, amount: 125000, payable_now: 125000,
    ready: true, payout_kind: 'payout' };
  await page.route('**/api/admin/ops/finance', async (route) => {
    expect(route.request().postDataJSON()).toMatchObject({
      id: booking.id, kind: 'payout', status: 'paid', amount: '1250.00', transaction: 'QA-payout-1',
    });
    paid = true;
    return route.fulfill({ json: { id: 'payout', reference: 'MOV-OUT-000001' } });
  });
  await page.route(/\/api\/admin\/ops\/finance\?(?!paymentChoices=)/, (route) => {
    const query = new URL(route.request().url()).searchParams;
    const view = query.get('financeView');
    const rows = view === 'owner-pending' ? (paid ? [] : [ownerPayout])
      : view === 'owner-paid' ? (paid ? [{ ...ownerPayout, id: 'payout', kind: 'payout', status: 'paid',
        transaction: 'QA-payout-1', reference: 'MOV-OUT-000001' }] : [])
      : captured ? [{
      ...booking.entries[0], kind: 'balance', method: 'Razorpay', transaction: 'pay_test123',
      gateway_status: 'paid', booking_reference: booking.reference, listing_title: listing.title, customer: customer.name,
    }] : [];
    return route.fulfill({ json: { choices, count: rows.length, financeTotal: rows[0]?.amount ?? 0, rows } });
  });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.getByRole('navigation', { name: 'Admin Navigation' })
    .getByRole('button', { name: 'Payments & Finance', exact: true }).click();
  await expect(page.getByText('No verified customer payments')).toBeVisible();
  captured = true;
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  const receipt = page.getByRole('row').filter({ hasText: 'pay_test123' });
  await expect(receipt.getByText('Verified', { exact: true })).toBeVisible();
  await expect(receipt.getByText(booking.reference)).toBeVisible();
  const financeTabs = page.getByRole('tablist', { name: 'Payments and finance views' });
  await financeTabs.getByRole('tab', { name: 'Pending owner payouts' }).click();
  await page.getByRole('row').filter({ hasText: owner.full_name }).getByRole('button', { name: 'Mark completed' }).click();
  const payoutDialog = page.getByRole('dialog', { name: 'Mark payout completed' });
  await payoutDialog.getByLabel('Transfer reference').fill('QA-payout-1');
  await payoutDialog.getByRole('button', { name: 'Mark completed' }).click();
  await expect(page.getByText('No pending owner payouts')).toBeVisible();
  await financeTabs.getByRole('tab', { name: 'Paid owner payouts' }).click();
  await expect(page.getByRole('row').filter({ hasText: 'QA-payout-1' })).toBeVisible();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download as Excel' }).click()]);
  expect(download.suggestedFilename()).toBe('moveon-owner-paid.xlsx');
  const workbook = readFileSync(await download.path());
  expect(workbook.subarray(0, 4)).toEqual(Buffer.from([0x50, 0x4b, 0x03, 0x04]));
  expect(workbook.toString()).toContain('QA-payout-1');
  await page.getByRole('button', { name: 'Ledger tools', exact: true }).click();
  await page.getByRole('button', { name: 'Customer', exact: true }).click();
  await page.getByRole('option', { name: customer.name, exact: true }).click();
  await page.getByRole('button', { name: 'Manage booking ledger', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Review payment' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Open full ledger form', exact: true }).click();
  await expect(page.getByRole('heading', { name: /Finance · Finance/i })).toBeVisible();
  await expect(page.locator('input[name="kind"]')).toBeAttached();
  await page.locator('label').filter({ has: page.locator('input[name="kind"]') }).getByRole('button').click();
  for (const name of ['Advance', 'Balance', 'Deposit', 'Additional']) {
    await expect(page.getByRole('option', { name, exact: true })).toHaveCount(0);
  }
  expect(errors).toEqual([]);
});
