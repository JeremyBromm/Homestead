import { expect, test, type Page } from '@playwright/test';

/** Text that only three.js's own code contains. */
const THREE = 'THREE.WebGLRenderer';

/** The files kept for offline use that contain three.js. */
const cached3d = (page: Page) =>
  page.evaluate(async (marker) => {
    const found: string[] = [];
    for (const name of await caches.keys()) {
      const cache = await caches.open(name);
      for (const request of await cache.keys()) {
        const text = await (await cache.match(request))!.text();
        if (text.includes(marker)) found.push(request.url);
      }
    }
    return found;
  }, THREE);

test('downloads 3D only when opened, then keeps it for offline', async ({ page, context }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const scripts: Promise<string>[] = [];
  page.on('response', (r) => r.url().endsWith('.js') && scripts.push(r.text()));
  const downloaded3d = async () => (await Promise.all(scripts)).some((s) => s.includes(THREE));

  await page.goto('/?3d');
  await expect(page.locator('.map canvas')).toBeVisible();
  await page.evaluate(() => navigator.serviceWorker.ready);
  expect(await cached3d(page)).toEqual([]);
  expect(await downloaded3d()).toBe(false);

  await page.getByRole('button', { name: '3D' }).click();
  await expect(page.locator('.view3d canvas')).toBeVisible();
  await expect.poll(() => cached3d(page)).not.toEqual([]);
  expect(await downloaded3d()).toBe(true);

  await context.setOffline(true);
  await page.reload();
  await page.getByRole('button', { name: '3D' }).click();
  await expect(page.locator('.view3d canvas')).toBeVisible();

  await page.getByRole('button', { name: '2D' }).click();
  await expect(page.locator('.map canvas')).toBeVisible();
  expect(errors).toEqual([]);
});
