import { expect, type Page } from '@playwright/test';

export async function selectBookingDate(page: Page, field: 'Start date' | 'End date', iso: string) {
  const date = new Date(iso + 'T00:00:00Z');
  const month = date.toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const day = date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });
  const booking = page.getByRole('complementary', { name: 'Rental request' });
  await booking.getByRole('button', { name: new RegExp('^' + field) }).click();
  const calendar = page.getByRole('dialog', { name: 'Choose date' });
  await expect(calendar).toBeVisible();
  const targetMonth = calendar.getByRole('button', { name: month, exact: true });
  for (let attempt = 0; attempt < 3 && !(await targetMonth.isVisible()); attempt++) {
    await calendar.getByRole('button', { name: 'Next', exact: true }).click();
  }
  await expect(targetMonth).toBeVisible();
  await calendar.getByRole('button', { name: day, exact: true }).click();
}
