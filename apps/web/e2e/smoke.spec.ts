import { expect, test, type Page } from '@playwright/test';

const header = (page: Page) => page.getByRole('banner');

/** Advances one month, answering whatever comes up. */
async function nextMonth(page: Page) {
  await page.getByRole('button', { name: /next month/i }).click();
  const event = page.getByRole('dialog');
  if (await event.isVisible()) await event.getByRole('button', { disabled: false }).last().click();
}

test('plays a few months, then reopens offline with the same game', async ({ page, context }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

  await page.goto('/');
  await expect(header(page)).toContainText('Willow Creek');
  // The WebGL map, which the component tests leave out.
  await expect(page.locator('.map canvas')).toBeVisible();

  await page.getByRole('button', { name: /garden beds/i }).click();
  await expect(page.getByRole('status')).toContainText('Garden beds placed');
  for (let i = 0; i < 3; i++) await nextMonth(page);
  await expect(header(page)).toContainText('Apr 2027');

  for (const tab of ['Family', 'Money', 'Market', 'Log']) {
    await page.getByRole('tab', { name: tab }).click();
    await expect(page.getByRole('tabpanel')).not.toBeEmpty();
  }

  await page.evaluate(() => navigator.serviceWorker.ready);
  await context.setOffline(true);
  await page.reload();
  await expect(header(page)).toContainText('Apr 2027');
  await expect(page.locator('.map canvas')).toBeVisible();
  expect(errors).toEqual([]);
});

test('starts a new homestead', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'New', exact: true }).click();
  const form = page.getByRole('dialog', { name: 'New homestead' });
  await form.getByLabel('Homestead name').fill('Cedar Hollow');
  await form.getByLabel('Aerial photo (optional)').setInputFiles('public/icon-512.png');
  await form.getByRole('button', { name: 'Replace and start' }).click();

  await expect(header(page)).toContainText('Cedar Hollow');
  await expect(page.getByRole('button', { name: 'Change photo' })).toBeVisible();
  await page.reload();
  await expect(header(page)).toContainText('Cedar Hollow');
  await expect(page.getByRole('button', { name: 'Change photo' })).toBeVisible();
});
