import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('equipment visibility controls new listings while published vehicles keep their item icons', async ({ page }) => {
  const { adminCode } = JSON.parse(readFileSync(join(tmpdir(), 'moveon-pw-meta.json'), 'utf8'));
  const login = await page.request.post('/api/local-login', { data: { name: 'review', password: adminCode } });
  expect(login.ok()).toBeTruthy();

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/admin', { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'Categories & Equipment', exact: true }).click();
  const catalogue = page.getByRole('region', { name: 'Equipment', exact: true });
  const burner = catalogue.getByRole('switch', { name: 'Show Gas stove / burner on the listing form' });
  const burnerCard = catalogue.getByRole('listitem').filter({
    has: page.getByRole('switch', { name: 'Show Gas stove / burner on the listing form' }),
  });
  await expect(page.getByRole('button', { name: 'Apply Filters' })).toHaveCount(0);
  await expect(burnerCard.locator('svg')).toBeVisible();
  for (const width of [1280, 375]) {
    await page.setViewportSize({ width, height: 900 });
    await expect.poll(async () => {
      const card = await burnerCard.boundingBox();
      return card ? Math.abs(card.height - card.width) : Number.POSITIVE_INFINITY;
    }).toBeLessThanOrEqual(1);
  }
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(catalogue.getByRole('listitem')).toHaveCount(12);
  await catalogue.getByRole('button', { name: 'Next', exact: true }).press('Enter');
  await expect(burner).toHaveCount(0);
  await catalogue.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(catalogue.getByRole('switch', { name: 'Show Other safety on the listing form' })).toBeVisible();
  await expect(catalogue.getByRole('button', { name: 'Next', exact: true })).toBeDisabled();
  await catalogue.getByRole('button', { name: 'Previous', exact: true }).click();
  await catalogue.getByRole('button', { name: 'Previous', exact: true }).click();
  await expect(burner).toHaveAttribute('aria-checked', 'true');
  await burner.click();
  await expect(burner).toHaveAttribute('aria-checked', 'false');

  async function openEquipmentStep() {
    const directory = page.waitForResponse((response) => new URL(response.url()).pathname === '/api/directory' && response.ok());
    await page.goto('/list-vehicle', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Preview all 6 steps' }).click();
    await page.getByRole('button', { name: 'Equipment & utilities', exact: true }).click();
    await directory;
    await expect(page.getByRole('checkbox', { name: 'Oven', exact: true })).toBeVisible();
  }

  await openEquipmentStep();
  await expect(page.getByRole('checkbox', { name: 'Gas stove / burner', exact: true })).toHaveCount(0);

  await page.route('**/api/vehicles', (route) => route.fulfill({ json: [{
    id: 'equipment-qa', title: 'Equipment QA food truck', category: 'truck', city: 'Chennai',
    summary: 'A verified kitchen on wheels.', description: 'A food truck with cooking and storage equipment.',
    length: 18, width: 8, height: 9, dimension_unit: 'ft', condition: 'good', availability: 'now',
    equipment: ['burner', 'oven', 'refrigerator'], photos: [], power_sources: [],
    water: false, electrical: false, event_use: true, business_use: true, deposit_paise: 500000,
    unavailable: false, featured: null, prices: [{ period: 'daily', quoteRequired: false, customerPaise: 350000 }],
  }] }));
  await page.goto('/vehicles/equipment-qa', { waitUntil: 'domcontentloaded' });
  const equipment = page.getByRole('region', { name: 'Included equipment' });
  for (const item of ['Gas stove / burner', 'Oven', 'Refrigerator']) {
    await expect(equipment.getByRole('listitem').filter({ hasText: item }).locator('svg')).toBeVisible();
  }
  for (const width of [1280, 768, 375]) {
    await page.setViewportSize({ width, height: 900 });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
  }

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/admin', { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'Categories & Equipment', exact: true }).click();
  await burner.click();
  await expect(burner).toHaveAttribute('aria-checked', 'true');
  await openEquipmentStep();
  await expect(page.getByRole('checkbox', { name: 'Gas stove / burner', exact: true })).toBeVisible();
});
