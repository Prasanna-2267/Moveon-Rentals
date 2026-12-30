import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('city switches update admin, public locations, and already-open catalogue pages', async ({ page, context }) => {
  const { adminCode } = JSON.parse(readFileSync(join(tmpdir(), 'moveon-pw-meta.json'), 'utf8'));
  const login = await context.request.post('/api/local-login', { data: { name: 'review', password: adminCode } });
  expect(login.ok()).toBeTruthy();
  await context.addInitScript(() => localStorage.setItem('mvm_geo_prompted', 'true'));
  await page.goto('/admin', { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'Locations / Cities', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Apply Filters' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Add location', exact: true }).click();
  const states = page.getByLabel('State or union territory');
  await expect(states.locator('option')).toHaveCount(37);
  await states.selectOption('Tamil Nadu');
  await expect(page.getByLabel('District').locator('option')).toHaveCount(39);
  await expect(page.getByLabel('Landing page icon')).toBeVisible();
  await page.getByLabel('District').selectOption('Madurai');
  await page.getByLabel('Landing page icon').selectOption('madurai');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('switch', { name: 'Serve Madurai', exact: true })).toHaveAttribute('aria-checked', 'true');
  const directory = await context.request.get('/api/directory');
  expect((await directory.json()).cities).toContainEqual(expect.objectContaining({ name: 'Madurai', district: 'Madurai', icon: 'madurai' }));
  const chennai = page.getByRole('switch', { name: 'Serve Chennai', exact: true });
  await expect(chennai).toHaveAttribute('aria-checked', 'true');

  const publicPage = await context.newPage();
  await publicPage.route('**/api/vehicles', (route) => route.fulfill({ json: [{
    id: 'city-qa', title: 'Chennai pickup QA', category: 'truck', city: 'Chennai',
    summary: 'A verified food truck.', description: 'A Chennai vehicle for service-area tests.',
    length: 18, width: 8, height: 9, dimension_unit: 'ft', condition: 'good', availability: 'now',
    equipment: [], photos: [], power_sources: [], water: false, electrical: false, event_use: true, business_use: true,
    deposit_paise: 0, unavailable: false, featured: 1, prices: [{ period: 'daily', quoteRequired: false, customerPaise: 350000 }],
  }] }));
  await publicPage.goto('/vehicles/city-qa', { waitUntil: 'domcontentloaded' });
  await expect(publicPage.getByRole('heading', { name: 'Chennai pickup QA' })).toBeVisible();
  await chennai.click();
  await expect(chennai).toHaveAttribute('aria-checked', 'false');
  await expect(publicPage.getByText('This vehicle is unavailable.')).toBeVisible();
  await publicPage.goto('/', { waitUntil: 'domcontentloaded' });
  await publicPage.getByRole('button', { name: 'Change selected city (currently Madurai)' }).first().click();
  const chooser = publicPage.getByRole('dialog', { name: 'Choose your city' });
  const madurai = chooser.getByRole('button', { name: /Madurai/ });
  await expect(madurai).toBeVisible();
  await expect(madurai.locator('svg')).toBeVisible();
  await expect(chooser.getByRole('button', { name: /Chennai|Bengaluru/ })).toHaveCount(0);

  await page.getByRole('button', { name: 'Bookings', exact: true }).click();
  await page.getByRole('button', { name: 'Location', exact: true }).click();
  await expect(page.getByRole('option', { name: 'Madurai', exact: true })).toBeVisible();
  await expect(page.getByRole('option', { name: 'Chennai', exact: true })).toHaveCount(0);
  await page.getByRole('option', { name: 'All locations', exact: true }).click();
  await page.getByRole('button', { name: 'Locations / Cities', exact: true }).click();
  await page.getByRole('switch', { name: 'Serve Madurai', exact: true }).click();
  await expect(chooser.getByText('No service cities are available right now.')).toBeVisible();
  await chennai.click();
  await expect(chooser.getByRole('button', { name: /Chennai/ })).toBeVisible();
});
