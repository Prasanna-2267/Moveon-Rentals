import { expect, test } from '@playwright/test';
import type { DemoRental } from '../frontend/src/services/demoCheckout';
import { selectBookingDate } from './booking-dates';

test('vehicle page estimates the rental and completes the demo checkout', async ({ page }) => {
  const future = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
  const lastDay = new Date(Date.parse(future) + 2 * 86400000).toISOString().slice(0, 10);
  await page.route('**/api/vehicles', (route) => route.fulfill({ json: [{
    id: 'product-qa', title: 'Commercial Food Truck', category: 'truck', city: 'Chennai',
    summary: 'Mobile kitchen for outdoor events.', description: 'A verified truck with a commercial oven.',
    length: 20, width: 8, height: 9, dimension_unit: 'ft', condition: 'good',
    manufacture_year: 2021, serving_windows: 2, availability: 'now', month_days: 31, min_duration: 1, min_unit: 'days',
    equipment: ['oven'], photos: [], power_sources: [], unavailable: false, featured: null,
    business_use: true, event_use: true, deposit_paise: 800000, prices: [
      { period: 'daily', quoteRequired: false, customerPaise: 429000 },
      { period: 'weekly', quoteRequired: false, customerPaise: 1600000 },
      { period: 'event', quoteRequired: true, customerPaise: null },
    ],
  }] }));
  let submissions = 0;
  await page.route('**/api/enquiries', async (route) => {
    submissions++;
    await route.abort();
  });
  const summary = {
    dates: { vehicleId: 'product-qa', start: future, end: lastDay, period: 'daily' },
    vehicle: { title: 'Commercial Food Truck', city: 'Chennai', type: 'Food Truck' },
    rental: 1287000, deposit: 800000, total: 2087000,
  };
  const serverBookings: DemoRental[] = [];
  await page.route('**/api/checkout/blocked/*', (route) => route.fulfill({
    json: { bufferDays: 3, overdue: false, days: serverBookings.length ? [future, lastDay] : [] },
  }));
  await page.route('**/api/checkout/availability', (route) => {
    expect(route.request().postDataJSON()).toEqual(summary.dates);
    return route.fulfill({ json: summary });
  });
  await page.route('**/api/checkout/test-payment', (route) => {
    const body = route.request().postDataJSON();
    expect(body.dates).toEqual(summary.dates);
    expect(body.total).toBe(summary.total);
    const receipt: DemoRental = { reference: 'MOV-BKG-000001', summary, paidAt: new Date().toISOString(), status: 'confirmed' };
    serverBookings.push(receipt);
    return route.fulfill({ json: receipt });
  });
  await page.route('**/api/checkout/rentals', (route) => route.fulfill({ json: serverBookings }));
  await page.route('**/api/checkout/rentals/MOV-BKG-000001/agreement', (route) => {
    expect(route.request().headers().authorization).toMatch(/^Bearer [a-f0-9]{64}$/);
    return route.fulfill({ contentType: 'image/png',
      body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aR8kAAAAASUVORK5CYII=', 'base64') });
  });
  await page.goto('/vehicles/product-qa', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('heading', { name: 'Commercial Food Truck' })).toBeVisible();
  await expect(page.getByText('2021', { exact: true })).toBeVisible();
  const booking = page.getByRole('complementary', { name: 'Rental request' });
  await expect(booking.getByLabel('Your name')).toHaveCount(0);
  await booking.getByRole('button', { name: 'Continue with dates' }).click();
  await expect(booking.getByRole('alert')).toHaveText('Select a start date.');
  await expect(booking.getByRole('button', { name: 'Start date' })).toBeFocused();
  await page.setViewportSize({ width: 375, height: 650 });
  await booking.getByRole('button', { name: 'Start date' }).click();
  const calendar = page.getByRole('dialog', { name: 'Choose date' });
  await expect(calendar.locator('[aria-current="date"]')).toHaveCSS('background-color', 'rgb(237, 246, 239)');
  const bounds = await calendar.boundingBox();
  expect(bounds).not.toBeNull();
  expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(375);
  expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(650);
  await calendar.getByRole('button', { name: 'Previous' }).click();
  await expect(calendar.locator('[aria-pressed="false"]').first()).toBeDisabled();
  await page.keyboard.press('Escape');
  await selectBookingDate(page, 'Start date', future);
  await selectBookingDate(page, 'End date', lastDay);
  const prices = booking.getByRole('definition').filter({ hasText: '₹20,870' });
  await expect(prices).toBeVisible();
  await booking.getByLabel('Rental period').selectOption('weekly');
  await expect(booking.getByText('₹24,000', { exact: true })).toBeVisible();
  await booking.getByLabel('Rental period').selectOption('event');
  await expect(booking.getByText('On request', { exact: true })).toHaveCount(2);
  await booking.getByLabel('Rental period').selectOption('daily');

  for (const width of [1280, 768, 375]) {
    await page.setViewportSize({ width, height: 900 });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
  }
  await booking.getByRole('button', { name: 'Continue with dates' }).click();
  const review = page.getByRole('dialog', { name: 'Review your booking' });
  await expect(review.getByText('Commercial Food Truck')).toBeVisible();
  await expect(review.getByText('₹20,870')).toBeVisible();
  await expect(review.getByLabel('Your name')).toHaveCount(0);
  await review.getByRole('link', { name: 'Sign up', exact: true }).click();
  await page.getByLabel('Full name').fill('QA Customer');
  await page.getByLabel('Email Address').fill('customer@example.test');
  await page.getByLabel('Phone Number').fill('+919000000045');
  await page.getByRole('button', { name: 'Send OTP', exact: true }).click();
  await page.getByLabel('Phone OTP Verification').fill('123456');
  await page.getByRole('button', { name: 'Verify OTP', exact: true }).click();
  await expect(page.getByText('Enter the correct six-digit verification code.')).toBeVisible();
  await page.getByLabel('Phone OTP Verification').fill('000000');
  await page.getByRole('button', { name: 'Verify OTP', exact: true }).click();
  await page.getByLabel(/^Password \*/).fill('samplePassword22');
  await page.getByLabel(/Confirm Password/).fill('samplePassword22');
  await page.getByRole('button', { name: 'Create Account', exact: true }).click();
  await expect(review.getByText('QA Customer')).toBeVisible();
  await review.getByRole('link', { name: 'Switch account' }).click();
  await page.getByLabel('Email Address').fill('customer@example.test');
  await page.getByLabel('Password', { exact: true }).fill('samplePassword22');
  await page.getByRole('button', { name: 'Sign In', exact: true }).click();
  await expect(review.getByText('QA Customer')).toBeVisible();
  await expect(review.getByText('₹20,870')).toBeVisible();
  await review.getByRole('link', { name: 'Pay and confirm' }).click();
  await expect(page.getByRole('heading', { name: 'Razorpay payment preview' })).toBeVisible();
  await page.getByRole('button', { name: 'Simulate payment' }).click();
  await expect(page.getByRole('heading', { name: 'Demo booking confirmed' })).toBeVisible();
  const receipt = page.getByText(/^MOV-BKG-\d+$/);
  await expect(receipt).toBeVisible();
  const reference = await receipt.innerText();
  await expect(page.getByText('Refundable deposit')).toBeVisible();
  await expect(page.getByText('₹8,000', { exact: true })).toBeVisible();
  await expect(page.getByText('₹12,870', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Go to My Rentals' }).click();
  await expect(page.getByRole('heading', { name: 'My Rentals' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'View receipt ' + reference })).toBeVisible();
  const agreement = page.getByRole('button', { name: 'View agreement for ' + reference });
  await expect(agreement).toHaveCount(0);
  serverBookings[0].agreement = { uploadedAt: new Date().toISOString() };
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(agreement).toBeVisible();
  const [agreementTab] = await Promise.all([page.waitForEvent('popup'), agreement.click()]);
  await expect(agreementTab).toHaveURL(/^blob:/);
  await agreementTab.close();
  const extensionDate = new Date(Date.parse(lastDay) + 86400000);
  const newEnd = extensionDate.toISOString().slice(0, 10);
  const price = { revision: 2, end: newEnd, currentRent: 1287000, newRent: 1716000, amount: 429000 };
  const link = 'https://rzp.io/i/extensiontest';
  await page.route('**/api/checkout/rentals/*/extension/quote', (route) => {
    expect(route.request().postDataJSON()).toEqual({ end: newEnd });
    return route.fulfill({ json: price });
  });
  await page.route('**/api/checkout/rentals/*/extension/pay', (route) => {
    expect(route.request().postDataJSON()).toEqual({ end: newEnd, revision: price.revision, amount: price.amount });
    serverBookings[0].pendingExtension = { end: newEnd, amount: price.amount, url: link, expiresAt: new Date(Date.now() + 1800000).toISOString() };
    return route.fulfill({ json: serverBookings[0] });
  });
  await page.getByRole('button', { name: 'Extend rental' }).click();
  await page.getByRole('button', { name: 'New end date' }).click();
  const extensionCalendar = page.getByRole('dialog', { name: 'Choose date' });
  const month = extensionDate.toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  if (!(await extensionCalendar.getByRole('button', { name: month, exact: true }).isVisible())) {
    await extensionCalendar.getByRole('button', { name: 'Next', exact: true }).click();
  }
  await extensionCalendar.getByRole('button', { name: extensionDate.toLocaleDateString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC',
  }), exact: true }).click();
  await page.getByRole('button', { name: 'Review price' }).click();
  await expect(page.getByText('Additional rent', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Continue to payment' }).click();
  await expect(page.getByRole('link', { name: 'Pay with Razorpay' })).toHaveAttribute('href', link);
  serverBookings[0].pendingExtension = null;
  serverBookings[0].summary = { ...summary, dates: { ...summary.dates, end: newEnd }, rental: price.newRent, total: price.newRent + summary.deposit };
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(page.getByText(/Rental extended through/)).toBeVisible();
  const sections = page.getByRole('navigation', { name: 'My Rentals sections' });
  await sections.getByRole('link', { name: 'Previous rentals' }).click();
  await expect(page.getByText('No previous rentals')).toBeVisible();
  await sections.getByRole('link', { name: 'Payments' }).click();
  await expect(page.getByText('Test payment complete')).toBeVisible();
  await page.getByRole('link', { name: 'View receipt ' + reference }).click();
  await expect(page.getByRole('heading', { name: 'Payment breakdown' })).toBeVisible();
  await expect(agreement).toBeVisible();
  serverBookings[0].status = 'active';
  serverBookings[0].handedOverAt = new Date().toISOString();
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(page.getByRole('heading', { name: 'Truck handed over' })).toBeVisible();
  serverBookings[0].status = 'completed';
  serverBookings[0].returnedAt = new Date().toISOString();
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(page.getByRole('heading', { name: 'Truck returned' })).toBeVisible();
  serverBookings[0].status = 'cancelled';
  serverBookings[0].cancellation = { by: 'moveon', date: future, note: 'Vehicle maintenance',
    fee: 0, refunded: 0, refundPending: summary.total, balanceDue: 0 };
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(page.getByRole('heading', { name: 'Cancelled by Moveon' })).toBeVisible();
  await page.getByRole('link', { name: 'Go to My Rentals' }).click();
  await sections.getByRole('link', { name: 'Cancelled', exact: true }).click();
  await expect(page.getByText('Cancelled by Moveon')).toBeVisible();
  await expect(page.getByText('Vehicle maintenance')).toBeVisible();
  await expect(page.getByText(/refund pending/i)).toBeVisible();
  expect(serverBookings).toHaveLength(1);
  expect(submissions).toBe(0);
});
