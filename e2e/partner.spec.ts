import { expect, test } from '@playwright/test';
import type { PartnerDashboard } from '../frontend/src/services/partner';

test('partner dashboard connects the fleet, calendar, bookings, invoice submission, and payouts', async ({ page }) => {
  const date = '2026-12-26';
  const dashboard: PartnerDashboard = {
    owner: {
      id: 'owner-1', reference: 'MOV-OWN-000001', full_name: 'Karan Catering', owner_type: 'business',
      business_name: 'South Kitchen', business_contact: 'Karan', mobile: '+919000001000', whatsapp: '+919000001000',
      email: 'example@gmail.com', address: 'Mount Road', city: 'Chennai', state: 'Tamil Nadu', pin: '600001',
      contact_preference: 'whatsapp',
    },
    applications: [{
      id: 'application', reference: 'MOV-LST-000003', title: 'Application truck', city: 'Chennai',
      status: 'under_review', history: [{ id: 1, status: 'under_review', time: date, reason: null }],
    }],
    vehicles: [
      { id: 'first', title: 'Market Kitchen Truck', reference: 'MOV-LST-000001', category: 'truck', city: 'Chennai', summary: 'Commercial kitchen truck.', available_from: null },
      { id: 'other', title: 'Weekend Cart', reference: 'MOV-LST-000002', category: 'cart', city: 'Chennai', summary: 'Street food cart.', available_from: null },
    ],
    bookings: [
      { id: 'booking', reference: 'MOV-BKG-000001', status: 'completed', listing_id: 'first', vehicle: 'Market Kitchen Truck',
        start: '2026-12-20', end: '2026-12-22', period: 'daily', owner_amount: 1200000, paid_out: 400000, remaining: 800000, payout_ready: true, payout_status: 'pending_payout' },
      { id: 'booking-2', reference: 'MOV-BKG-000002', status: 'confirmed', listing_id: 'other', vehicle: 'Weekend Cart',
        start: '2026-12-27', end: '2026-12-30', period: 'daily', owner_amount: 300000, paid_out: 0, remaining: 300000, payout_ready: false, payout_status: null },
      { id: 'cancelled', reference: 'MOV-BKG-000003', status: 'cancelled', listing_id: 'first', vehicle: 'Market Kitchen Truck',
        start: '2026-12-27', end: '2026-12-30', period: 'daily', owner_amount: 0, paid_out: 0, remaining: 0, payout_ready: false,
        payout_status: 'settled', cancellation: { by: 'moveon', date, note: 'Vehicle maintenance' } },
    ],
    payments: [{ id: 'payment', reference: 'MOV-OUT-000001', booking_reference: 'MOV-BKG-000001', listing_id: 'first',
      vehicle: 'Market Kitchen Truck', status: 'paid', amount: 400000, kind: 'payout', date }],
    invoices: [],
    today: date,
  };
  let signedIn = false;
  await page.route('**/api/partner/dashboard', (route) => signedIn
    ? route.fulfill({ json: dashboard }) : route.fulfill({ status: 401, json: { message: 'Sign in' } }));
  await page.route('**/api/partner/auth/provider', (route) => route.fulfill({ json: { configured: true } }));
  await page.route('**/api/partner/listings/first', (route) => route.fulfill({ json: {
    ...dashboard.vehicles[0], status: 'published', condition: 'good', manufacture_year: 2023,
    description: 'Stainless steel kitchen with a serving window.', length: '12', width: '6', height: '7',
    dimension_unit: 'ft', weight_kg: null, equipment: ['sink'], equipment_other: null, serving_windows: 1,
    exclusions: false, excluded_appliances: null, preferred_periods: ['daily'], submitted_at: date,
    contact: { ...dashboard.owner, name: dashboard.owner.full_name, type: dashboard.owner.owner_type, business: dashboard.owner.business_name },
    rates: [{ period: 'daily', amount_paise: 120000 }], files: [
      { id: 'permit', kind: 'document', display_name: 'permit.pdf', document_type: 'permit', cover: false },
    ], history: [{ id: 1, status: 'published', time: date, reason: null }],
  } }));
  await page.route('**/api/partner/auth/google/start', (route) => {
    signedIn = true;
    return route.fulfill({ status: 302, headers: { Location: '/portal' } });
  });
  await page.route('**/api/partner/logout', (route) => {
    signedIn = false;
    return route.fulfill({ json: {} });
  });
  await page.route('**/api/partner/calendar?*', (route) => {
    const params = new URL(route.request().url()).searchParams;
    expect(params.get('vehicle')).toBe('first');
    return route.fulfill({ json: { available_from: null, overdue_from: null, days: [
      { day: '2026-12-25', reference: 'MOV-BKG-000001', status: 'dropoff_buffer' },
    ], cancellations: [{ reference: 'MOV-BKG-000003', start: '2026-12-27', end: '2026-12-30', by: 'moveon', date }] } });
  });
  let uploads = 0;
  await page.route('**/api/partner/invoices', (route) => {
    uploads++;
    expect(route.request().postDataJSON()).toMatchObject({
      booking: 'booking', number: 'INV-123', amount: '12000', date,
    });
    dashboard.invoices.push({ id: 'invoice-1', number: 'INV-123', status: 'submitted', amount: 1200000, date,
      booking_id: 'booking', booking_reference: 'MOV-BKG-000001', vehicle: 'Market Kitchen Truck', review_note: null });
    return route.fulfill({ json: { id: 'invoice-1' } });
  });

  await page.goto('/partner', { waitUntil: 'domcontentloaded' });
  await page.getByRole('link', { name: 'Continue with Google' }).click();
  await expect(page.getByRole('heading', { name: 'Dashboard', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'View my profile' }).click();
  await expect(page.getByText('Mount Road')).toBeVisible();
  const nav = page.getByRole('navigation', { name: 'Partner Portal navigation' });
  await nav.getByRole('button', { name: 'Listing applications' }).click();
  const application = page.locator('li').filter({ has: page.getByText('Application truck', { exact: true }) });
  await expect(application.getByText('Under review')).toBeVisible();
  dashboard.applications[0].status = 'rejected';
  dashboard.applications[0].history.unshift({ id: 2, status: 'rejected', time: date, reason: 'Please submit current ownership evidence.' });
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(application.getByText('Rejection reason')).toBeVisible();
  await application.getByText('Review history', { exact: true }).click();
  await expect(application.getByText('Review started')).toBeVisible();
  await nav.getByRole('button', { name: 'My vehicles' }).click();
  const truck = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Market Kitchen Truck' }) });
  await expect(page.getByRole('listitem').filter({ hasText: 'Application truck' }).getByRole('button', { name: 'View details' })).toBeVisible();
  await truck.getByRole('button', { name: 'View details' }).click();
  await expect(page.getByText('Manufacturing year')).toBeVisible();
  await page.context().route('**/api/partner/listings/first/attachments/permit', (route) =>
    route.fulfill({ contentType: 'text/plain', body: 'Attachment preview' }));
  const [attachment] = await Promise.all([
    page.waitForEvent('popup'),
    page.getByRole('link', { name: /permit\.pdf/ }).click(),
  ]);
  await expect(attachment.getByText('Attachment preview')).toBeVisible();
  await attachment.close();
  await expect(page.getByRole('heading', { name: 'Review history' })).toBeVisible();
  await page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('button', { name: 'My vehicles' }).click();
  await truck.getByRole('button', { name: 'Calendar' }).click();
  await expect(page.getByText('Cancelled by Moveon', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: /25 Dec.*dropoff buffer/i }).click();
  await expect(page.getByText('MOV-BKG-000001')).toBeVisible();
  await page.getByRole('tab', { name: 'Week', exact: true }).click();
  await expect(page.getByRole('button', { name: /25 Dec.*dropoff buffer/i })).toBeVisible();
  await page.getByRole('tab', { name: 'Day', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Previous day' })).toBeVisible();
  await nav.getByRole('button', { name: 'My vehicles' }).click();
  await truck.getByRole('button', { name: 'Bookings' }).click();
  await expect(page.getByRole('row').filter({ hasText: 'MOV-BKG-000001' })).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: 'MOV-BKG-000002' })).toHaveCount(0);
  await expect(page.getByRole('row').filter({ hasText: 'MOV-BKG-000003' }).getByText('Cancelled by Moveon')).toBeVisible();
  await page.getByRole('button', { name: 'Open booking MOV-BKG-000001' }).click();
  await expect(page.getByRole('heading', { name: 'Booking details' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Rental schedule' }).getByText('Start date')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Edit Rental schedule' })).toHaveCount(0);
  await page.getByRole('tablist', { name: 'Booking sections' }).getByRole('tab', { name: 'Payments' }).click();
  await expect(page.getByRole('tabpanel', { name: 'Payments' }).getByText('Outstanding payout')).toBeVisible();
  await page.getByRole('button', { name: 'Back to bookings' }).click();
  await nav.getByRole('button', { name: 'Invoices & payments' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: 'MOV-BKG-000003' }).getByText('Cancelled by Moveon')).toBeVisible();
  await expect(page.getByRole('table', { name: 'Outstanding payouts' }).getByText('₹8,000')).toBeVisible();
  await expect(page.getByText('MOV-OUT-000001', { exact: true })).toBeVisible();
  await page.getByRole('tab', { name: 'Invoices' }).click();
  await page.getByRole('button', { name: 'Submit invoice' }).click();
  await page.getByLabel('Completed booking').selectOption('booking');
  await page.getByLabel('Invoice number').fill('INV-123');
  await page.getByLabel('Invoice amount').fill('12000');
  await page.getByLabel('Invoice PDF').setInputFiles({ name: 'invoice.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-test') });
  await page.getByRole('button', { name: 'Send for review' }).click();
  await expect(page.getByText('Invoice submitted for review.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Download invoice INV-123' })).toBeVisible();
  expect(uploads).toBe(1);

  await page.setViewportSize({ width: 375, height: 812 });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  await page.getByRole('button', { name: 'Open partner menu' }).click();
  await expect(nav.getByRole('button', { name: 'Invoices & payments' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('link', { name: 'Continue with Google' })).toBeVisible();
});
